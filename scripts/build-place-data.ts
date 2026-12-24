#!/usr/bin/env node
/**
 * @fileoverview Writes the county and town tables and checks every bundled place table against its
 * source.
 *
 * Source of the county table: the yearly Form EIA-861 zip. Each utility's counties are joined to the
 * balancing authority it reports for that state. Source of the town table: the Census Bureau's lists
 * of places and county subdivisions, with the counties they are in.
 *
 * The checks:
 *   - regions and sub-regions: the codes are those in EIA's reference tables, and each clock gives
 *     the local times in EIA's hourly file
 *   - trading points and cities: every id and code they name exists
 *   - cities: `sameNameIn` is what the Census Bureau's population estimates give
 *   - names: no ID, alias, or state has a second meaning that `ambiguous-names.data.ts` doesn't list
 *   - ids: every id a result can hold resolves to the same place
 *
 * Modes:
 *   - default    write `counties.data.ts` and `towns.data.ts`, then check
 *   - `--check`  write nothing; also compare both tables with the ones on disk
 *   - `--prices` also ask every operator for a price at each trading point, which takes some minutes
 *
 * Exits with 1 when anything differs. Reads about 60 MB from EIA and the Census Bureau, so run it by
 * hand when EIA posts a new year (set `DATA_YEAR`) or a table changes.
 *
 * @module scripts/build-place-data
 */

import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { setTimeout } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createMockContext } from '@cyanheads/mcp-ts-core/testing';
import { createCallScope } from '@/services/grid/call-scope.js';
import { utcIso, wallAt, wallTime } from '@/services/grid/clock.js';
import type {
  LocationRecord,
  MarketType,
  OperatorId,
  OperatorModule,
} from '@/services/grid/types.js';
import { eachLine, findColumns, readLines, splitCells } from '@/services/net/csv.js';
import { openZip } from '@/services/net/zip.js';
import { OPERATOR_IDS } from '@/services/operators/operator-ids.js';
import {
  bundledNames,
  findPoint,
  findRegion,
  type Place,
  pointText,
  readState,
  regionText,
  stateName,
  UTILITY_BRANDS,
} from '@/services/places/bundled-places.js';
import { AMBIGUOUS_NAMES } from '@/services/places/data/ambiguous-names.data.js';
import { CITIES } from '@/services/places/data/cities.data.js';
import { utilityRows } from '@/services/places/data/counties.data.js';
import { NAMED_AREAS } from '@/services/places/data/named-areas.data.js';
import { REGIONS } from '@/services/places/data/regions.data.js';
import { SUB_REGIONS } from '@/services/places/data/sub-regions.data.js';
import { TRADING_POINTS } from '@/services/places/data/trading-points.data.js';
import { compactName } from '@/services/places/normalize.js';
import { createPlaceResolver } from '@/services/places/resolver.js';

const DATA_YEAR = 2025;
const EIA = 'https://www.eia.gov/electricity';
const FORM_861_URL = `${EIA}/data/eia861/zip/f861${DATA_YEAR}.zip`;
const REFERENCE_TABLES_URL = `${EIA}/930-content/EIA930_Reference_Tables.xlsx`;
const CITY_ESTIMATES_URL = `https://www2.census.gov/programs-surveys/popest/datasets/2020-${DATA_YEAR}/cities/totals/sub-est${DATA_YEAR}.csv`;
const CENSUS_CODES = 'https://www2.census.gov/geo/docs/reference/codes2020';
const PLACES_URL = `${CENSUS_CODES}/national_place_by_county2020.txt`;
const SUBDIVISIONS_URL = `${CENSUS_CODES}/national_cousub2020.txt`;
const dataPath = (name: string): string =>
  fileURLToPath(new URL(`../src/services/places/data/${name}`, import.meta.url));

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

const problems: string[] = [];

async function download(url: string): Promise<Response> {
  console.log(`Reading ${url}`);
  const reply = await fetch(url, { signal: AbortSignal.timeout(5 * MINUTE_MS) });
  if (!reply.ok || !reply.body) throw new Error(`${url} answered ${reply.status}.`);
  return reply;
}

// ---- Workbooks ----

const ENTITIES: ReadonlyMap<string, string> = new Map([
  ['amp', '&'],
  ['apos', "'"],
  ['gt', '>'],
  ['lt', '<'],
  ['quot', '"'],
]);

function decodeXml(text: string): string {
  return text.replace(/&(#x?)?(\w+);/g, (whole, numeric: string | undefined, body: string) =>
    numeric
      ? String.fromCodePoint(Number.parseInt(body, numeric === '#x' ? 16 : 10))
      : (ENTITIES.get(body) ?? whole),
  );
}

interface XmlTag {
  attributes: ReadonlyMap<string, string>;
  isClose: boolean;
  isEmpty: boolean;
  name: string;
  /** What follows, up to the next tag. */
  text: string;
}

/** The tags of a document in order. Enough for workbooks, which hold no CDATA. */
function* xmlTags(xml: string): Generator<XmlTag> {
  for (const [, inside = '', text = ''] of xml.matchAll(/<([^<>]*)>([^<]*)/g)) {
    yield {
      attributes: new Map(
        [...inside.matchAll(/([\w:]+)="([^"]*)"/g)].map(([, key = '', value = '']) => [
          key,
          decodeXml(value),
        ]),
      ),
      isClose: inside.startsWith('/'),
      isEmpty: inside.endsWith('/'),
      name: /^\/?([\w:]+)/.exec(inside)?.[1] ?? '',
      text: decodeXml(text),
    };
  }
}

/** 0 for `A7`, 26 for `AA7`. */
function columnOf(cellRef: string): number {
  let column = 0;
  for (const letter of cellRef) {
    const digit = letter.charCodeAt(0) - 64;
    if (digit < 1) break;
    column = column * 26 + digit;
  }
  return column - 1;
}

/** One sheet of an `.xlsx` file as text cells, a blank one for each that is missing. */
function readSheet(workbook: Uint8Array, sheetName: string): string[][] {
  const parts = new Map(openZip(workbook).map((entry) => [entry.name, entry]));
  const readPart = (name: string): string => {
    const part = parts.get(name);
    if (!part) throw new Error(`The workbook has no ${name}.`);
    return new TextDecoder().decode(part.read());
  };

  const sheet = [...xmlTags(readPart('xl/workbook.xml'))].find(
    (tag) => tag.name === 'sheet' && tag.attributes.get('name') === sheetName,
  );
  const relation = [...xmlTags(readPart('xl/_rels/workbook.xml.rels'))].find(
    (tag) => tag.attributes.get('Id') === sheet?.attributes.get('r:id'),
  );
  const target = relation?.attributes.get('Target');
  if (!sheet || !target) throw new Error(`The workbook has no sheet "${sheetName}".`);

  const strings: string[] = [];
  if (parts.has('xl/sharedStrings.xml')) {
    for (const tag of xmlTags(readPart('xl/sharedStrings.xml'))) {
      if (tag.name === 'si' && !tag.isClose) strings.push('');
      if (tag.name === 't' && !tag.isClose) strings.push((strings.pop() ?? '') + tag.text);
    }
  }

  const rows: string[][] = [];
  let column = 0;
  let isShared = false;
  for (const tag of xmlTags(readPart(`xl/${target}`))) {
    if (tag.isClose) continue;
    const row = rows.at(-1);
    if (tag.name === 'row') rows.push([]);
    else if (tag.name === 'c') {
      column = columnOf(tag.attributes.get('r') ?? '');
      isShared = tag.attributes.get('t') === 's';
    } else if ((tag.name === 'v' || tag.name === 't') && row) {
      while (row.length < column) row.push('');
      row[column] = isShared ? (strings[Number(tag.text)] ?? '') : tag.text;
    }
  }
  return rows;
}

/** The rows under a sheet's header, which is the first row that has `Utility Number` or `BA Code`. */
function readTable<Column extends string>(
  workbook: Uint8Array,
  sheetName: string,
  columns: Readonly<Record<Column, string>>,
): Record<Column, string>[] {
  const rows = readSheet(workbook, sheetName);
  const headerAt = rows.findIndex(
    (row) => row.includes('Utility Number') || row.includes('BA Code'),
  );
  const at = findColumns(rows[headerAt] ?? [], sheetName, columns);
  const names = Object.keys(columns) as Column[];
  return rows
    .slice(headerAt + 1)
    .map(
      (row) =>
        Object.fromEntries(names.map((name) => [name, (row[at[name]] ?? '').trim()])) as Record<
          Column,
          string
        >,
    );
}

// ---- Counties ----

interface AuthorityOverride {
  /** Only these, where a utility has areas on several systems. The form gives one code for them all. */
  counties?: readonly string[];
  /** What the form says. An override whose code has changed there no longer applies. */
  from: readonly string[];
  states?: readonly string[];
  /** What takes its place. Nothing drops the utility's rows. */
  to: readonly string[];
  utilities: readonly { name: string; number: string }[];
  /** Where that is shown. */
  why: string;
}

const PLANTS_URL = `${EIA}/data/eia860m/archive/xls/october_generator2026.xlsx`;

const NORTHERN_MAINE_URL = 'https://lldc.mainelegislature.org/Open/Rpts/hd9685_z99b26_2022.pdf';

/** Codes on the form that are wrong today. */
const OVERRIDES: readonly AuthorityOverride[] = [
  {
    utilities: [
      { number: '3461', name: 'Cheyenne Light Fuel & Power' },
      { number: '19545', name: 'Black Hills Power, Inc.' },
    ],
    from: ['WACM'],
    to: ['BHBA'],
    why: `Moved on 2026-04-01: sub-regions BHBA:WYE and BHBA:SDE in ${REFERENCE_TABLES_URL}`,
  },
  {
    // Basin Electric's member cooperatives, from https://www.basinelectric.com/About-Us/Members/index.
    // EIA names the sub-region and not its members, and Basin Electric also joined SPP's western area
    // the same day, so both authorities stay possible.
    utilities: [
      { number: '2655', name: 'Butte Electric Coop, Inc' },
      { number: '10558', name: 'LaCreek Electric Assn, Inc' },
      { number: '19156', name: 'Powder River Energy Corp' },
    ],
    from: ['WACM'],
    to: ['BHBA', 'SWPW'],
    why: `Moved on 2026-04-01: sub-region BHBA:BASI in ${REFERENCE_TABLES_URL}, and https://www.rtoinsider.com/wp-content/uploads/2026/04/First-RTOE-Entities.pdf`,
  },
  {
    utilities: [
      { number: '5997', name: 'Town of Estes Park' },
      { number: '6604', name: 'City of Fort Collins - (CO)' },
      { number: '11187', name: 'City of Longmont' },
      { number: '11256', name: 'City of Loveland - (CO)' },
    ],
    from: ['PSCO'],
    to: ['SWPW'],
    why: `Moved on 2026-04-01: sub-region SWPW:PRPA in ${REFERENCE_TABLES_URL}, and its four owners at https://prpa.org/about-prpa/`,
  },
  {
    utilities: [{ number: '19840', name: 'Valley Electric Assn, Inc' }],
    from: ['NEVP'],
    to: ['CISO'],
    why: `Sub-region CISO:VEA in ${REFERENCE_TABLES_URL}`,
  },
  {
    // SWPW lies wholly in the Western Interconnection.
    utilities: [
      { number: '2285', name: 'City of Brookings - (SD)' },
      { number: '3236', name: 'Central Electric Coop, Inc - (SD)' },
      { number: '4720', name: 'Dakota Energy Coop Inc' },
      { number: '11272', name: 'Lower Yellowstone R E A, Inc' },
      { number: '12539', name: 'Midwest Electric Member Corp - (NE)' },
    ],
    from: ['WACM', 'WAUW'],
    to: ['SWPP'],
    why: "Eastern Interconnection: the form's Utility_Data sheet puts them in NERC region MRO or SPP, not WECC",
  },
  {
    utilities: [
      { number: '5350', name: 'Village of Dorchester - (NE)' },
      { number: '10632', name: 'Lake Region Electric Assn, Inc - (SD)' },
      { number: '12896', name: 'City of Morrill - (KS)' },
      { number: '15134', name: 'City of Plankinton - (SD)' },
      { number: '16778', name: 'City of Schuyler - (NE)' },
      { number: '40440', name: 'City of Stanton - (ND)' },
    ],
    from: ['WACM'],
    to: ['SWPP'],
    why: "Eastern Interconnection: the form's Service_Territory sheet has only SWPP and MISO utilities around them",
  },
  {
    // The form's counties for Duke Energy Progress fall in two blocks, with Duke Energy Carolinas
    // between them. This is the western one. French Broad has no county outside it in the state.
    utilities: [
      { number: '3046', name: 'Duke Energy Progress - (NC)' },
      { number: '6784', name: 'French Broad Elec Member Corp' },
    ],
    states: ['NC'],
    counties: [
      ...['Avery', 'Buncombe', 'Haywood', 'Henderson', 'Jackson', 'Madison', 'McDowell'],
      ...['Mitchell', 'Rutherford', 'Yancey'],
    ],
    from: ['CPLE'],
    to: ['CPLW'],
    why: `Duke's batteries and solar plants in Buncombe and Madison are in CPLW in ${PLANTS_URL}, and https://energy.sc.gov/sites/energy/files/Documents/IRPs/PROGRESS2014IRP.pdf section 2 has the area around Asheville as one of its own`,
  },
  {
    utilities: [{ number: '57483', name: 'Liberty Utilities' }],
    states: ['CA'],
    from: ['CISO'],
    to: ['NEVP'],
    why: `"Liberty's service area falls within NV Energy's Balancing Authority Area": https://california.libertyutilities.com/uploads/CalPeco%20ALs/Liberty%20AL%20287-E%20Liberty%20Energy%20Supply%20RFP%20Public%20Version.pdf, and its plant at Kings Beach is in NEVP in ${PLANTS_URL}`,
  },
  {
    utilities: [{ number: '12199', name: 'Montana-Dakota Utilities Co' }],
    states: ['MT'],
    from: ['SWPP'],
    to: ['MISO'],
    why: `A local balancing authority within MISO that uses SPP's lines: https://mylrc.sdlegislature.gov/api/Documents/Required%20Report/267888.pdf, and all its plants in Montana are in MISO in ${PLANTS_URL}`,
  },
  {
    // Its two districts are on two systems. Penobscot has some of each, and keeps both codes.
    utilities: [{ number: '1179', name: 'Versant Power' }],
    counties: ['Aroostook'],
    from: ['ISNE'],
    to: ['NBSO'],
    why: `Its Maine Public District is on New Brunswick's system, and not connected to New England's: ${NORTHERN_MAINE_URL}`,
  },
  {
    utilities: [{ number: '1179', name: 'Versant Power' }],
    counties: ['Hancock', 'Piscataquis', 'Waldo', 'Washington'],
    from: ['NBSO'],
    to: ['ISNE'],
    why: `New Brunswick's system reaches only Aroostook, Penobscot, and in Washington the customers of Eastern Maine Electric: ${NORTHERN_MAINE_URL}`,
  },
  {
    // It sells to federal sites and irrigators, and gives one code for each state.
    utilities: [{ number: '27000', name: 'WAPA-- Western Area Power Administration' }],
    states: ['KS', 'MT', 'NE', 'SD'],
    from: ['SWPP', 'WACM'],
    to: [],
    why: "These states have counties on both sides of SPP, so the form's one code is wrong in many",
  },
];

/** Codes that EIA's hourly files replaced on 2026-04-01. */
const RENAMED: ReadonlyMap<string, string> = new Map([
  ['WACM', 'SWPW'],
  ['WAUW', 'SWPW'],
]);

/** Authorities with no EIA data: New Brunswick's system operator serves part of northern Maine. */
const OUTSIDE_COVERAGE: ReadonlySet<string> = new Set(['NBSO']);

const NOT_COVERED_STATES: ReadonlySet<string> = new Set(['AK', 'HI']);

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** The utility's name without the state some carry: `City of Brookings - (SD)`. */
const cleanUtility = (name: string): string =>
  name
    .replace(/ ?- ?\([A-Z]{2}\)$/, '')
    .replace(/^WAPA-- ?/, '')
    .replace(/\s+/g, ' ');

/** `counties` has the counties of each state in the order of the table. */
function buildCounties(form: Uint8Array): { counties: Map<string, string[]>; text: string } {
  const workbooks = new Map(openZip(form).map((entry) => [entry.name, entry]));
  const open = (name: string): Uint8Array => {
    const workbook = workbooks.get(`${name}_${DATA_YEAR}.xlsx`);
    if (!workbook) throw new Error(`The Form EIA-861 zip has no ${name}_${DATA_YEAR}.xlsx.`);
    return workbook.read();
  };

  const columns = { authority: 'BA Code', state: 'State', utility: 'Utility Number' };
  const authorities = new Map<string, Set<string>>();
  for (const [workbook, sheet] of [
    ['Sales_Ult_Cust', 'States'],
    ['Delivery_Companies', 'Delivery Companies'],
    ['Short_Form', '861S'],
  ] as const) {
    for (const { authority, state, utility } of readTable(open(workbook), sheet, columns)) {
      if (authority === '' || authority === 'NA' || authority === '.') continue;
      const key = `${utility}|${state}`;
      authorities.set(key, (authorities.get(key) ?? new Set()).add(authority));
    }
  }

  const overrides = OVERRIDES.flatMap((override) =>
    override.utilities.map((utility) => ({ ...override, ...utility, usedIn: new Set<string>() })),
  );
  const overridesOf = Map.groupBy(overrides, ({ number }) => number);
  const territory = readTable(open('Service_Territory'), 'Counties_States', {
    county: 'County',
    name: 'Utility Name',
    state: 'State',
    utility: 'Utility Number',
  });

  const counties = new Map<string, Map<string, Set<string>>>();
  let withoutCode = 0;
  let rowCount = 0;
  for (const { county, name, state, utility } of territory) {
    if (county === '') continue;
    rowCount++;
    const codes = authorities.get(`${utility}|${state}`) ?? new Set();
    if (codes.size === 0) withoutCode++;
    if (NOT_COVERED_STATES.has(state)) continue;
    const key = `${state}|${county.replace(/\s+/g, ' ')}`;
    const inCounty = counties.get(key) ?? new Map<string, Set<string>>();
    counties.set(key, inCounty);
    for (const code of codes) {
      const applies = overridesOf
        .get(utility)
        ?.find(
          (override) =>
            override.from.includes(code) &&
            (override.states?.includes(state) ?? true) &&
            (override.counties?.includes(county) ?? true),
        );
      if (applies && applies.name !== name) {
        problems.push(
          `override: utility ${utility} is "${name}" on the form, not "${applies.name}"`,
        );
      }
      applies?.usedIn.add(county);
      for (const authority of applies ? applies.to : [RENAMED.get(code) ?? code]) {
        inCounty.set(authority, (inCounty.get(authority) ?? new Set()).add(cleanUtility(name)));
      }
    }
  }
  for (const { from, name, number, usedIn } of overrides) {
    if (usedIn.size === 0) {
      problems.push(
        `override: ${name} (${number}) no longer reports ${from.join(' or ')}; remove it`,
      );
    }
  }
  for (const { counties = [], utilities } of OVERRIDES) {
    const numbers = new Set(utilities.map(({ number }) => number));
    const unused = counties.filter(
      (county) =>
        !overrides.some(({ number, usedIn }) => numbers.has(number) && usedIn.has(county)),
    );
    if (unused.length > 0) {
      problems.push(`override: ${utilities[0]?.name} no longer serves ${unused.join(', ')}`);
    }
  }

  const known = new Set([...REGIONS.map((row) => row.id), ...OUTSIDE_COVERAGE]);
  const authoritiesOf = new Map<string, Set<string>>();
  const byState = new Map<string, string[]>();
  const lines: { key: string; served: [string, string[]][] }[] = [];
  const seen = new Map<string, string>();
  for (const key of [...counties.keys()].sort(byText)) {
    const served = [...(counties.get(key) ?? [])]
      .map(([authority, utilities]): [string, string[]] => [authority, [...utilities].sort(byText)])
      .sort(([a], [b]) => byText(a, b));
    if (served.length === 0) problems.push(`counties: no utility in ${key} gives an authority`);
    for (const [authority] of served) {
      if (!known.has(authority)) problems.push(`counties: ${key} has unknown code ${authority}`);
    }
    const [state = '', county = ''] = key.split('|');
    const compared = `${state}|${compactName(county)}`;
    const other = seen.get(compared);
    if (other) problems.push(`counties: ${key} and ${other} are one name once normalized`);
    seen.set(compared, key);
    for (const [authority, utilities] of served) {
      for (const utility of utilities) {
        authoritiesOf.set(
          utility,
          (authoritiesOf.get(utility) ?? new Set<string>()).add(authority),
        );
      }
    }
    byState.set(state, [...(byState.get(state) ?? []), county]);
    lines.push({ key, served });
  }

  const utilities = [...authoritiesOf.keys()].sort(byText);
  const position = new Map(utilities.map((name, index) => [name, index]));
  const text = lines.map(({ key, served }) => {
    const authoritiesText = served.map(([authority, own]) =>
      served.length > 1
        ? `${authority}:${own.map((name) => position.get(name)).join(',')}`
        : authority,
    );
    return `${key}|${authoritiesText.join(';')}`;
  });
  const several = lines.filter(({ served }) => served.length > 1).length;
  console.log(
    `Counties: ${lines.length}, ${several} with several authorities. ${withoutCode} of ${rowCount} utility rows have no code.`,
  );
  const utilityLines = utilities.map(
    (name) => `${name}|${[...(authoritiesOf.get(name) ?? [])].sort(byText).join(',')}`,
  );
  return { counties: byState, text: renderCounties(utilityLines, text) };
}

/** Fails on text that would end a template literal, or mean something in one. */
function checkLiterals(lines: readonly string[]): void {
  const literal = lines.find((line) => /[`\\$\n]/.test(line));
  if (literal !== undefined)
    throw new Error(`"${literal}" can't go in a template literal as it is.`);
}

function renderCounties(utilities: readonly string[], counties: readonly string[]): string {
  checkLiterals([...utilities, ...counties]);
  return `/**
 * @fileoverview The balancing authorities that serve each county of the Lower 48 and the District of
 * Columbia, from Form EIA-861. Written by \`scripts/build-place-data.ts\`: change that, not this file.
 * @module services/places/data/counties.data
 */

import type { CountyRow, UtilityRow } from '@/services/places/types.js';

/** The year the utilities reported for. */
export const COUNTY_DATA_YEAR = ${DATA_YEAR};

/** \`name|AUTHORITY,AUTHORITY\`: every authority a utility has in the counties below. */
const UTILITIES = \`
${utilities.join('\n')}
\`;

/**
 * \`state|county|AUTHORITY:utility,utility;AUTHORITY:…\`. A utility is the position of its name above,
 * from 0. A county with one authority has no utilities listed.
 */
const COUNTIES = \`
${counties.join('\n')}
\`;

let utilities: readonly UtilityRow[] | undefined;

/** Every utility. Parsed on the first call. */
export function utilityRows(): readonly UtilityRow[] {
  utilities ??= UTILITIES.trim()
    .split('\\n')
    .map((line) => {
      const [name = '', authorities = ''] = line.split('|');
      return { name, authorities: authorities.split(',') };
    });
  return utilities;
}

let rows: readonly CountyRow[] | undefined;

/** Every county. Parsed on the first call. */
export function countyRows(): readonly CountyRow[] {
  if (rows) return rows;
  const names = utilityRows().map(({ name }) => name);
  rows = COUNTIES.trim()
    .split('\\n')
    .map((line) => {
      const [state = '', county = '', authorities = ''] = line.split('|');
      return {
        state,
        county,
        authorities: authorities.split(';').map((entry) => {
          const [authority = '', utilities] = entry.split(':');
          return {
            authority,
            utilities: utilities?.split(',').map((position) => names[Number(position)] ?? '') ?? [],
          };
        }),
      };
    });
  return rows;
}
`;
}

// ---- Towns ----

/** Cities outside any county that the form leaves out, with the county around each. */
const CITY_COUNTIES: ReadonlyMap<string, string> = new Map([
  ['VA|Galax city', 'Grayson'],
  ['VA|Lynchburg city', 'Campbell'],
  ['VA|Roanoke city', 'Roanoke'],
]);

interface CensusTown {
  /** The Census Bureau's code for it, which is its own in the state. */
  code: string;
  counties: Set<number>;
  /** Whether it has a government. */
  isIncorporated: boolean;
  isTownship: boolean;
  name: string;
}

/** By state and then by normalized name, which several towns of a state can have. */
type CensusTowns = Map<string, Map<string, CensusTown[]>>;

/** The towns that a name in a state stands for: those with a government, or else all of them. */
function townsMeant(towns: readonly CensusTown[]): CensusTown[] {
  const incorporated = towns.filter((town) => town.isIncorporated);
  return incorporated.length > 0 ? incorporated : [...towns];
}

/** The table's name for a county, which leaves out the word: `Autauga`, `Norfolk City`. */
const countyKey = (censusName: string): string =>
  compactName(censusName.replace(/ (?:County|Parish)$/, ''));

/**
 * Every place the Census Bureau lists, incorporated or not, and the towns and townships of the states
 * where those are municipalities, with their counties by position in the county table. Two of one name
 * in a state stay two, unless only one of them has a government.
 */
function buildTowns(
  places: string,
  subdivisions: string,
  counties: ReadonlyMap<string, readonly string[]>,
): string {
  const positions = new Map(
    [...counties].map(([state, names]) => [
      state,
      new Map(names.map((name, index) => [compactName(name), index])),
    ]),
  );
  const readList = (
    text: string,
    { code, name }: { code: string; name: string },
    isTown: (kind: string, state: string) => boolean,
  ): CensusTowns => {
    const [header = '', ...lines] = text.trim().split(/\r?\n/);
    const at = findColumns(header.split('|'), 'Census codes', {
      code,
      county: 'COUNTYNAME',
      kind: 'CLASSFP',
      name,
      state: 'STATE',
    });
    const byState: CensusTowns = new Map(
      Array.from(counties.keys(), (state) => [state, new Map()]),
    );
    for (const line of lines) {
      const cells = line.split('|');
      const state = cells[at.state] ?? '';
      const inState = byState.get(state);
      const kind = cells[at.kind] ?? '';
      if (!inState || !isTown(kind, state)) continue;
      const county = cells[at.county] ?? '';
      const listed = CITY_COUNTIES.get(`${state}|${county}`) ?? county;
      const position = positions.get(state)?.get(countyKey(listed));
      if (position === undefined) {
        problems.push(`towns: ${county}, ${state} isn't in the county table`);
        continue;
      }
      // Massachusetts has cities called towns: `Amherst Town city`.
      const censusName = (cells[at.name] ?? '').replace(state === 'MA' ? / Town city$/ : '', '');
      for (const name of placeNames(censusName)) {
        const key = compactName(name);
        const ofName = inState.get(key) ?? [];
        const known = ofName.find((town) => town.code === cells[at.code]);
        if (known) known.counties.add(position);
        else {
          ofName.push({
            code: cells[at.code] ?? '',
            counties: new Set([position]),
            isIncorporated: kind.startsWith('C'),
            isTownship: / township$/.test(censusName),
            name,
          });
        }
        inState.set(key, ofName);
      }
    }
    return byState;
  };
  const towns = readList(places, { code: 'PLACEFP', name: 'PLACENAME' }, () => true);
  for (const inState of towns.values()) {
    for (const [key, ofName] of inState) inState.set(key, townsMeant(ofName));
  }
  // T: a government. The rest are statistical areas, water, or places already read.
  const townships = readList(
    subdivisions,
    { code: 'COUSUBFP', name: 'COUSUBNAME' },
    (kind, state) => TOWNSHIP_STATES.has(state) && kind.startsWith('T'),
  );
  // A place comes before a township of its name. In another county, that one keeps the word.
  for (const [state, inState] of townships) {
    for (const [key, ofName] of inState) {
      const placed = towns.get(state)?.get(key);
      if (!placed) {
        towns.get(state)?.set(key, ofName);
        continue;
      }
      const around = new Set(placed.flatMap((place) => [...place.counties]));
      const named = ofName.filter((town) => town.isTownship);
      if (named.every((town) => town.counties.isSubsetOf(around))) continue;
      const whole = named.map((town) => ({ ...town, name: `${town.name} Township` }));
      towns.get(state)?.set(compactName(whole[0]?.name ?? ''), whole);
    }
  }

  const firstCounty = (line: string): number => Number.parseInt(line.split('|')[1] ?? '', 10);
  const lines = [...towns]
    .sort(([a], [b]) => byText(a, b))
    .flatMap(([state, inState]) => {
      const byCounties = Map.groupBy([...inState.values()].flat(), (town) =>
        [...town.counties].sort((a, b) => a - b).join('+'),
      );
      return [...byCounties]
        .map(
          ([where, own]) =>
            // Two of one name in the same counties can't be told apart here.
            `${state}|${where}|${[
              ...new Map(own.map(({ name }) => [compactName(name), name])).values(),
            ]
              .sort(byText)
              .join(';')}`,
        )
        .sort((a, b) => firstCounty(a) - firstCounty(b) || byText(a, b));
    });
  const named = [...towns.values()].flatMap((inState) => [...inState.values()]);
  const shared = named.filter((ofName) => ofName.length > 1).length;
  console.log(`Towns: ${named.length} names in ${towns.size} states, ${shared} of several towns.`);
  checkLiterals(lines);
  return `/**
 * @fileoverview The counties of every town in the Lower 48 and the District of Columbia, from the
 * Census Bureau's lists of places and county subdivisions. Written by \`scripts/build-place-data.ts\`:
 * change that, not this file.
 * @module services/places/data/towns.data
 */

/**
 * \`state|county+county|name;name\`. A county is its position, from 0, among its state's rows in
 * \`counties.data.ts\`. A name can be in several lines of a state, for a town each.
 */
const TOWNS = \`
${lines.join('\n')}
\`;

let byState: ReadonlyMap<string, readonly string[]> | undefined;

/** The lines of one state, as above. */
export function townLines(state: string): readonly string[] {
  byState ??= Map.groupBy(TOWNS.trim().split('\\n'), (line) => line.slice(0, 2));
  return byState.get(state) ?? [];
}
`;
}

// ---- Checks ----

function compareSets(what: string, ours: Iterable<string>, theirs: Iterable<string>): void {
  const mine = new Set(ours);
  const source = new Set(theirs);
  for (const item of source.difference(mine)) problems.push(`${what}: ${item} is missing`);
  for (const item of mine.difference(source)) problems.push(`${what}: ${item} isn't in the source`);
}

function checkRegions(referenceTables: Uint8Array): void {
  const authorities = readTable(referenceTables, 'BAs', {
    code: 'BA Code',
    isUs: 'U.S. BA',
  }).filter((row) => row.isUs === 'Yes');
  compareSets(
    'regions.data.ts',
    REGIONS.map((row) => row.id),
    authorities.map((row) => row.code),
  );
  const subRegions = readTable(referenceTables, 'BA Subregions', {
    authority: 'BA Code',
    code: 'BA Subregion Code',
    isActive: 'Active Subregion',
  }).filter((row) => row.isActive === 'Yes');
  compareSets(
    'sub-regions.data.ts',
    SUB_REGIONS.map((row) => `${row.authority}:${row.id}`),
    subRegions.map((row) => `${row.authority}:${row.code}`),
  );
}

/**
 * The half-year file to check clocks against: the newest that has both summer and winter hours, so
 * at least 20 weeks into its half.
 */
function hourlyFileUrl(): string {
  const date = new Date(Date.now() - 135 * DAY_MS);
  const half = date.getUTCMonth() < 6 ? 'Jan_Jun' : 'Jul_Dec';
  return `${EIA}/gridmonitor/sixMonthFiles/EIA930_BALANCE_${date.getUTCFullYear()}_${half}.csv`;
}

/** Epoch milliseconds the digits of `07/01/2026 1:00:00 AM` would have in UTC. */
function readStamp(text: string): number {
  const [, month, day, year, hour, minute, second, half] =
    /^(\d+)\/(\d+)\/(\d+) (\d+):(\d+):(\d+) ([AP])M$/.exec(text) ?? [];
  if (half === undefined) throw new Error(`"${text}" isn't a time EIA's hourly file has used.`);
  const hour24 = (Number(hour) % 12) + (half === 'P' ? 12 : 0);
  return wallTime(Number(year), Number(month), Number(day), hour24, Number(minute), Number(second));
}

async function checkClocks(): Promise<void> {
  const url = hourlyFileUrl();
  const { body } = await download(url);
  if (!body) return;
  const zones = new Map(REGIONS.map((row) => [row.id, row.timeZone]));
  const offsets = new Map<string, Set<number>>();
  const wrong = new Map<string, string>();
  const stamps = new Map<string, number>();
  const read = (text: string): number => {
    const known = stamps.get(text) ?? readStamp(text);
    stamps.set(text, known);
    return known;
  };
  let columns: Record<'authority' | 'local' | 'utc', number> | undefined;
  await readLines(body, (line) => {
    const cells = splitCells(line);
    if (!columns) {
      columns = findColumns(cells, 'EIA930_BALANCE', {
        authority: 'Balancing Authority',
        local: 'Local Time at End of Hour',
        utc: 'UTC Time at End of Hour',
      });
      return;
    }
    const authority = cells[columns.authority] ?? '';
    const zone = zones.get(authority);
    if (zone === undefined) {
      wrong.set(
        authority,
        `regions.data.ts: ${authority} is in the hourly file and not in the table`,
      );
      return;
    }
    const local = read(cells[columns.local] ?? '');
    const utcMs = read(cells[columns.utc] ?? '');
    offsets.set(authority, (offsets.get(authority) ?? new Set()).add(local - utcMs));
    if (wallAt(utcMs, zone) !== local && !wrong.has(authority)) {
      wrong.set(
        authority,
        `regions.data.ts: ${authority} is ${(local - utcMs) / (60 * MINUTE_MS)} hours from UTC at ${utcIso(utcMs)}, which ${zone} isn't`,
      );
    }
  });
  problems.push(...wrong.values());
  const changing = [...offsets.values()].filter((seen) => seen.size > 1).length;
  console.log(
    `Clocks: ${offsets.size} authorities, ${changing} of them with summer and winter hours in the file.`,
  );
}

/** Every `authority`, `pointId`, and `hubId` in the hand-kept tables is a row somewhere. */
function checkReferences(): void {
  const checkRegion = (where: string, authority: string, subRegion?: string): void => {
    if (!findRegion(authority, subRegion)) {
      problems.push(`${where}: no region ${authority}${subRegion ? `:${subRegion}` : ''}`);
    }
  };
  for (const point of TRADING_POINTS) {
    checkRegion(
      `trading-points.data.ts ${point.market}:${point.id}`,
      point.authority,
      point.subRegion,
    );
  }
  for (const { candidates, city, state } of CITIES) {
    const where = `cities.data.ts ${city}, ${state}`;
    for (const { authority, hubId, pointId, subRegion } of candidates) {
      checkRegion(where, authority, subRegion);
      for (const id of [pointId, hubId]) {
        if (id === undefined) continue;
        const point = findPoint(id);
        if (!point) problems.push(`${where}: no trading point ${id}`);
        else if (point.authority !== authority) {
          problems.push(`${where}: ${id} is in ${point.authority}, not ${authority}`);
        }
      }
    }
  }
  const covered = new Set(TRADING_POINTS.map((point) => point.authority));
  for (const { id, market } of REGIONS) {
    if (market && !covered.has(id)) {
      problems.push(`trading-points.data.ts: ${id} is in ${market} and has no point`);
    }
  }
}

/** `Nashville-Davidson metropolitan government (balance)` and `Cary town` as people write them. */
function placeNames(censusName: string): string[] {
  const name = censusName.replace(/ \(balance\)$/, '');
  const merged = /^(.+?)[-/].* (?:government|urban county|County|Silver Bow)$/.exec(name);
  if (merged?.[1]) return [merged[1]];
  const plain = name.replace(
    / (?:borough|CDP|city|municipality|town|(?:charter )?township|village)$/,
    '',
  );
  const former = /^(.+) \((.+)\)$/.exec(plain);
  return former?.[1] && former[2] ? [former[1], former[2]] : [plain];
}

/** Where towns and townships are municipalities that people name like cities. */
const TOWN_STATES = new Set(['CT', 'MA', 'ME', 'NH', 'NJ', 'NY', 'PA', 'RI', 'VT']);
/** Where some large suburbs are townships, too: Canton in Michigan. No one means those by `Miami`. */
const TOWNSHIP_STATES = new Set([...TOWN_STATES, 'MI', 'OH']);
const INCORPORATED_PLACE = '162';
const MINOR_CIVIL_DIVISION = '061';
const LARGE_CITY = 50_000;

async function checkSameNames(): Promise<void> {
  const reply = await download(CITY_ESTIMATES_URL);
  const statesByCity = new Map<string, Set<string>>();
  let columns: Record<'level' | 'name' | 'people' | 'state', number> | undefined;
  // The file is Latin-1: `Cañon City` is one byte short of UTF-8.
  const text = new TextDecoder('latin1').decode(await reply.arrayBuffer());
  eachLine(text, (line) => {
    const cells = splitCells(line);
    if (!columns) {
      columns = findColumns(cells, 'sub-est', {
        level: 'SUMLEV',
        name: 'NAME',
        people: `POPESTIMATE${DATA_YEAR}`,
        state: 'STNAME',
      });
      return;
    }
    const level = cells[columns.level];
    const state = readState(cells[columns.state] ?? '') ?? '';
    const isCity =
      level === INCORPORATED_PLACE || (level === MINOR_CIVIL_DIVISION && TOWN_STATES.has(state));
    if (!isCity || Number(cells[columns.people]) < LARGE_CITY || state === 'outside') return;
    for (const name of placeNames(cells[columns.name] ?? '')) {
      const key = compactName(name);
      statesByCity.set(key, (statesByCity.get(key) ?? new Set()).add(state));
    }
  });

  const listed = new Map<string, Set<string>>();
  for (const { city, state } of CITIES) {
    const key = compactName(city);
    listed.set(key, (listed.get(key) ?? new Set()).add(state));
  }
  for (const { city, sameNameIn, state } of CITIES) {
    const key = compactName(city);
    const others = statesByCity.get(key)?.difference(listed.get(key) ?? new Set()) ?? new Set();
    const expected = [...others].sort(byText);
    if (expected.join() !== [...sameNameIn].sort(byText).join()) {
      const literal = `[${expected.map((code) => `'${code}'`).join(', ')}]`;
      problems.push(`cities.data.ts ${city}, ${state}: set sameNameIn to ${literal}`);
    }
  }
}

const textOf = (place: Place): string =>
  place.kind === 'point' ? pointText(place.point) : regionText(place.region);

/** A point and the area it prices are one meaning: `Zone J` names both. */
function isSameMeaning(a: Place, b: Place): boolean {
  if (a.kind === b.kind) return textOf(a) === textOf(b);
  const [point, region] = a.kind === 'point' ? [a.point, b] : [b as typeof a & Place, a];
  if (!('authority' in point) || region.kind !== 'region') return false;
  return (
    point.authority === region.region.authority &&
    (region.region.subRegion ?? point.subRegion) === point.subRegion
  );
}

function checkNames(): void {
  const utilities = new Set(utilityRows().map(({ name }) => name));
  for (const name of [...UTILITY_BRANDS.values()].flat()) {
    if (!utilities.has(name)) problems.push(`bundled-places.ts: no utility reports as "${name}"`);
  }
  const listed = new Set(AMBIGUOUS_NAMES.map((row) => compactName(row.text)));
  for (const { names } of NAMED_AREAS) {
    for (const name of names) {
      // The named areas come first in the lookup, so a name in both tables hides the other row.
      if (listed.has(compactName(name))) {
        problems.push(`named-areas.data.ts: "${name}" is in ambiguous-names.data.ts too`);
      }
      listed.add(compactName(name));
    }
  }
  const meanings = new Map<string, { matchedName: string; place: Place }[]>();
  for (const names of bundledNames()) {
    for (const [key, places] of names) {
      meanings.set(key, [...(meanings.get(key) ?? []), ...places]);
    }
  }
  for (const [key, places] of meanings) {
    if (listed.has(key)) continue;
    const [first, ...rest] = places;
    const other = first && rest.find(({ place }) => !isSameMeaning(first.place, place));
    if (first && other) {
      problems.push(
        `names: "${first.matchedName}" is ${textOf(first.place)} and ${textOf(other.place)}, and isn't in ambiguous-names.data.ts`,
      );
    }
    const state = first && readState(first.matchedName);
    // California, New York, and Texas name their markets on purpose.
    const isMarketState = places.some(
      ({ place }) => place.kind === 'region' && place.region.market !== undefined,
    );
    if (first && state !== undefined && state !== 'outside' && !isMarketState) {
      problems.push(
        `names: "${first.matchedName}" is ${textOf(first.place)} and also the state ${stateName(state)}, and isn't in ambiguous-names.data.ts`,
      );
    }
  }
}

/** Sends every id a result can hold back through the resolver. */
async function checkIds(): Promise<void> {
  // Bundled ids resolve without asking an operator, so these only have to be there.
  const operators = new Map(
    OPERATOR_IDS.map((id): [OperatorId, OperatorModule] => [
      id,
      {
        id,
        timeZone: 'UTC',
        coverage: () => undefined,
        locations: () => Promise.resolve([]),
        prices: () => Promise.resolve(new Map()),
      },
    ]),
  );
  const resolver = createPlaceResolver({ operators });
  const call = createCallScope(createMockContext());
  for (const point of TRADING_POINTS) {
    const text = pointText(point);
    const answer = await resolver.resolve(text, 'price', call);
    if (
      answer.kind !== 'point' ||
      answer.point.id !== point.id ||
      answer.point.market !== point.market
    ) {
      problems.push(`ids: ${text} doesn't resolve to ${point.market}:${point.id} (${answer.kind})`);
    }
  }
  const regions = [
    ...REGIONS.map((row) => findRegion(row.id)),
    ...SUB_REGIONS.map((row) => findRegion(row.authority, row.id)),
  ];
  for (const region of regions) {
    if (!region) continue;
    const text = regionText(region);
    const answer = await resolver.resolve(text, 'region', call);
    if (answer.kind !== 'region' || answer.region.key !== region.key) {
      problems.push(`ids: ${text} doesn't resolve to region ${region.key} (${answer.kind})`);
    }
  }
  const candidateRows = [
    ...AMBIGUOUS_NAMES.map((row) => ({ ...row, where: `ambiguous-names.data.ts ${row.text}` })),
    ...NAMED_AREAS.map((row) => ({ ...row, where: `named-areas.data.ts ${row.names[0]}` })),
  ];
  for (const { price, region, where } of candidateRows) {
    for (const [want, ids] of [
      ['price', price],
      ['region', region],
    ] as const) {
      for (const id of ids) {
        const { kind } = await resolver.resolve(id, want, call);
        if (kind === 'not_found') problems.push(`${where}: candidate ${id} matches nothing`);
      }
    }
  }
}

/** Being in an operator's list isn't enough: some listed points never return a price. */
async function checkPrices(): Promise<void> {
  const { createPacers } = await import('@/services/net/pacers.js');
  const { createOperatorBudgets } = await import('@/services/operators/operator-deps.js');
  const { createOperatorRegistry } = await import('@/services/operators/registry.js');
  using pacers = createPacers();
  const operators = createOperatorRegistry(
    { disabledMarkets: new Set(), pjmApiKey: process.env.PJM_API_KEY },
    { budgets: createOperatorBudgets(), pacers },
  );
  // A week back, every operator has posted its final files.
  const endMs = Math.floor(Date.now() / DAY_MS) * DAY_MS - 7 * DAY_MS;
  const window = { kind: 'range', startMs: endMs - 60 * MINUTE_MS, endMs } as const;

  /** The points without a price, each with the reason. Goes on where a call runs out of time. */
  const withoutPrice = async (
    operator: OperatorModule,
    ids: readonly string[],
    type: MarketType,
  ) => {
    const missing = new Map<string, string>();
    for (let left = ids; left.length > 0; ) {
      const call = createCallScope(createMockContext());
      const found = await operator.prices(left, type, window, call);
      const unread: string[] = [];
      let waitSec = 0;
      for (const id of left) {
        const { gaps = [], segments = [] } = found.get(id) ?? {};
        if (segments.some((segment) => segment.rows.length > 0)) continue;
        const cut = gaps.find(({ reason }) => reason === 'time_budget');
        if (cut) unread.push(id);
        else missing.set(id, gaps.map(({ reason }) => reason).join(', '));
        waitSec = Math.max(waitSec, cut?.retryAfterSec ?? 0);
      }
      if (unread.length === left.length && waitSec === 0) {
        for (const id of unread) missing.set(id, 'time_budget');
        break;
      }
      if (waitSec > 0) await setTimeout(waitSec * 1000);
      left = unread;
    }
    return missing;
  };

  const byMarket = Map.groupBy<OperatorId, LocationRecord>(TRADING_POINTS, (point) => point.market);
  for (const [market, points] of byMarket) {
    const operator = operators.get(market);
    if (!operator) {
      console.log(`Prices: ${market} not checked, no key.`);
      continue;
    }
    for (const type of ['real_time', 'day_ahead'] satisfies MarketType[]) {
      const ids = points.flatMap(({ id, marketTypes }) => (marketTypes.includes(type) ? [id] : []));
      for (const [id, why] of await withoutPrice(operator, ids, type)) {
        problems.push(`trading-points.data.ts ${market}:${id}: no ${type} price (${why})`);
      }
    }
    console.log(`Prices: ${market} checked.`);
  }
}

// ---- Main ----

// A flag it doesn't know stops the run, since a run without `--check` writes.
const { check: isCheck, prices: withPrices } = parseArgs({
  options: {
    check: { type: 'boolean', default: false },
    prices: { type: 'boolean', default: false },
  },
}).values;

const form = await download(FORM_861_URL);
const { counties, text: countiesText } = buildCounties(new Uint8Array(await form.arrayBuffer()));
const [places, subdivisions] = [
  await (await download(PLACES_URL)).text(),
  await (await download(SUBDIVISIONS_URL)).text(),
];
for (const [name, text] of [
  ['counties.data.ts', countiesText],
  ['towns.data.ts', buildTowns(places, subdivisions, counties)],
] as const) {
  if (!isCheck) writeFileSync(dataPath(name), text);
  else if (readFileSync(dataPath(name), 'utf8') !== text) {
    problems.push(`${name}: differs from a new build; run this script without --check`);
  }
}

const referenceTables = await download(REFERENCE_TABLES_URL);
checkRegions(new Uint8Array(await referenceTables.arrayBuffer()));
await checkClocks();
checkReferences();
await checkSameNames();
checkNames();
await checkIds();
if (withPrices) await checkPrices();

for (const problem of problems) console.error(problem);
console.log(problems.length === 0 ? 'Every table agrees.' : `${problems.length} to fix.`);
process.exitCode = problems.length === 0 ? 0 : 1;
