/**
 * @fileoverview The bundled place tables, indexed by the forms a caller's text is compared in: exact
 * IDs, aliases, states, cities, and counties. Synchronous, and the same whatever is cached.
 * @module services/places/bundled-places
 */

import { AGGREGATES, byRespondent, LOWER_48 } from '@/services/eia/aggregates.js';
import type { LocationRecord, OperatorId } from '@/services/grid/types.js';
import { parseOperatorId } from '@/services/operators/operator-ids.js';
import { AMBIGUOUS_NAMES } from './data/ambiguous-names.data.js';
import { CITIES } from './data/cities.data.js';
import { countyRows, utilityRows } from './data/counties.data.js';
import { NAMED_AREAS } from './data/named-areas.data.js';
import { REGIONS } from './data/regions.data.js';
import { SUB_REGIONS } from './data/sub-regions.data.js';
import { townLines } from './data/towns.data.js';
import { TRADING_POINTS } from './data/trading-points.data.js';
import { compactName, normalizeName } from './normalize.js';
import type {
  AmbiguousNameRow,
  CityRow,
  CountyRow,
  NamedAreaRow,
  RegionMatch,
  RegionRow,
  SubRegionRow,
  TownRow,
  TradingPointRow,
  UtilityRow,
} from './types.js';

/** What a name can mean: somewhere with a price, or an area with demand. */
export type Place =
  { kind: 'point'; point: TradingPointRow } | { kind: 'region'; region: RegionMatch };

export interface NamedPlace {
  /** The entry that matched, as the table spells it. */
  matchedName: string;
  /** `utility` where the name is of a utility inside the place. */
  matchedOn: 'alias' | 'utility';
  place: Place;
}

/** The Lower 48 and the District of Columbia, by postal code. */
const STATE_NAMES: ReadonlyMap<string, string> = new Map([
  ['AL', 'Alabama'],
  ['AR', 'Arkansas'],
  ['AZ', 'Arizona'],
  ['CA', 'California'],
  ['CO', 'Colorado'],
  ['CT', 'Connecticut'],
  ['DC', 'District of Columbia'],
  ['DE', 'Delaware'],
  ['FL', 'Florida'],
  ['GA', 'Georgia'],
  ['IA', 'Iowa'],
  ['ID', 'Idaho'],
  ['IL', 'Illinois'],
  ['IN', 'Indiana'],
  ['KS', 'Kansas'],
  ['KY', 'Kentucky'],
  ['LA', 'Louisiana'],
  ['MA', 'Massachusetts'],
  ['MD', 'Maryland'],
  ['ME', 'Maine'],
  ['MI', 'Michigan'],
  ['MN', 'Minnesota'],
  ['MO', 'Missouri'],
  ['MS', 'Mississippi'],
  ['MT', 'Montana'],
  ['NC', 'North Carolina'],
  ['ND', 'North Dakota'],
  ['NE', 'Nebraska'],
  ['NH', 'New Hampshire'],
  ['NJ', 'New Jersey'],
  ['NM', 'New Mexico'],
  ['NV', 'Nevada'],
  ['NY', 'New York'],
  ['OH', 'Ohio'],
  ['OK', 'Oklahoma'],
  ['OR', 'Oregon'],
  ['PA', 'Pennsylvania'],
  ['RI', 'Rhode Island'],
  ['SC', 'South Carolina'],
  ['SD', 'South Dakota'],
  ['TN', 'Tennessee'],
  ['TX', 'Texas'],
  ['UT', 'Utah'],
  ['VA', 'Virginia'],
  ['VT', 'Vermont'],
  ['WA', 'Washington'],
  ['WI', 'Wisconsin'],
  ['WV', 'West Virginia'],
  ['WY', 'Wyoming'],
]);

/** Where no source has data, as a whole text or after a city. `CA` stays California. */
const OUTSIDE_NAMES = [
  ...['AK', 'Alaska', 'HI', 'Hawaii', 'PR', 'Puerto Rico', 'GU', 'Guam', 'American Samoa'],
  ...['VI', 'USVI', 'US Virgin Islands', 'Virgin Islands', 'Northern Mariana Islands'],
  ...['Canada', 'AB', 'Alberta', 'BC', 'British Columbia', 'MB', 'Manitoba', 'NB'],
  ...['New Brunswick', 'NL', 'Newfoundland', 'NS', 'Nova Scotia', 'Ontario', 'QC', 'Quebec'],
  ...['Prince Edward Island', 'SK', 'Saskatchewan', 'Yukon', 'Mexico', 'Baja California'],
];

/** The largest cities there, for a caller who gives no state or country. */
const OUTSIDE_CITIES: ReadonlySet<string> = new Set(
  [
    ...['Anchorage', 'Fairbanks', 'Juneau', 'Hilo', 'Honolulu', 'Kailua-Kona', 'Maui', 'Oahu'],
    ...['Bayamon', 'Ponce', 'San Juan', 'Calgary', 'Edmonton', 'Halifax', 'Montreal', 'Ottawa'],
    ...['Quebec City', 'Regina', 'Saskatoon', 'Toronto', 'Winnipeg', 'Ciudad Juarez', 'Ensenada'],
    ...['Guadalajara', 'Mexicali', 'Mexico City', 'Monterrey', 'Tijuana'],
  ].map(compactName),
);

export const isOutsideCity = (text: string): boolean => OUTSIDE_CITIES.has(compactName(text));

/** A code (`TX`), or `outside` for a place no source covers. */
export type StateKey = string | 'outside';

const STATE_BY_NAME: ReadonlyMap<string, StateKey> = new Map([
  ...OUTSIDE_NAMES.map((name) => [normalizeName(name), 'outside'] as const),
  ...[...STATE_NAMES].flatMap(([code, name]) => [
    [normalizeName(code), code] as const,
    [normalizeName(name), code] as const,
  ]),
]);

/** Words in the longest state name, `District of Columbia`. */
const MAX_STATE_WORDS = 3;

export function stateName(code: string): string {
  return STATE_NAMES.get(code) ?? code;
}

/** What people write around a state: `Washington State`, `State of Texas`, `US-WA`. */
const STATE_WORDS = / state$|^(?:the )?(?:state|commonwealth) of |^us (?=\w\w$)/;

/** The state a whole text names. `Washington State` counts, `Washington DC` doesn't. */
export function readState(text: string): StateKey | undefined {
  const name = normalizeName(text);
  return STATE_BY_NAME.get(name) ?? STATE_BY_NAME.get(name.replace(STATE_WORDS, ''));
}

const COUNTRY = /[\s,]+(?:u\.?\s?s\.?(?:\s?a\.?)?|(?:the )?united states(?: of america)?)\s*$/iu;

/** Whether a text is the whole country and nothing more. */
export function isCountry(text: string): boolean {
  if (text.trim() !== '' && ` ${text}`.replace(COUNTRY, '').trim() === '') return true;
  const normalized = normalizeName(text);
  return (
    ['whole us', 'the whole us', 'united states lower 48'].includes(normalized) ||
    /^(?:contiguous|continental|lower 48)(?: (?:us|states))?$/.test(normalized)
  );
}

/** `Western` for `the Western United States`: a text without the country at its end. */
export const withoutCountry = (text: string): string => text.replace(COUNTRY, '');

const CITY_OF = /^\s*(?:the\s+)?(?:city|town|township|village|borough)\s+of\s+/iu;
const TOWN_WORD = /\s+(?:(?:charter\s+)?township|twp\.?|borough|village)(?=\s*(?:,|$))/iu;
const ZIP_AT_END = /[\s,]+\d{5}(?:-\d{4})?\s*$/u;
const STATE_AT_END = /\s+state\s*$/iu;

/**
 * `Zone J` for `Zone J (NYC)`, and `PJM:CE` for `Commonwealth Edison (PJM:CE)`, as results write a
 * region. A state or a market in parentheses stays: `Portland (Maine)`, and `Western hub (PJM)`.
 */
function withoutAside(text: string): string {
  const at = text.lastIndexOf('(');
  if (at <= 0 || !text.endsWith(')') || isInState(text)) return text;
  const aside = text.slice(at + 1, -1).trim();
  if (parseOperatorId(aside) !== undefined) return text;
  return placeWithId(aside) === undefined ? text.slice(0, at).trim() : aside;
}

/**
 * `Houston, Texas` for `City of Houston, Texas 77002, USA`: a place without what people write around
 * its name. `undefined` when the text has none of that.
 */
export function withoutExtras(text: string): string | undefined {
  if (isCountry(text)) return;
  const local = withoutCountry(withoutAside(text));
  // Only after a state is a number a ZIP code, and `state` a word about it.
  const named =
    [ZIP_AT_END, STATE_AT_END].map((end) => local.replace(end, '')).find(isInState) ?? local;
  const name = named.replace(CITY_OF, '').replace(TOWN_WORD, '');
  return name === text || name.trim() === '' ? undefined : name;
}

const isInState = (text: string): boolean => splitState(text) !== undefined;

/** A name with its state split off. */
export interface NameInState {
  /** Whether a comma stood between them, so that they can't be one name: `West, Texas`. */
  hasComma: boolean;
  /** Whether the state is written out, and not as a code. */
  isInFull: boolean;
  name: string;
  state: StateKey;
}

const LAST_COMMA = /^(.*\S)\s*,([^,]+)$/su;

/**
 * Splits off a state at the end: what follows a comma, or without one the longest name that fits.
 * Between a name and a state, `Co.` is short for County.
 */
export function splitState(text: string): NameInState | undefined {
  const inState = (
    name: string,
    state: StateKey,
    { hasComma, stateText }: { hasComma: boolean; stateText: string },
  ): NameInState => ({
    hasComma,
    isInFull: stateText.length > 2,
    name: name.replace(/ co$/, ' county'),
    state,
  });
  const [, before = '', after = ''] = LAST_COMMA.exec(text.normalize('NFKC')) ?? [];
  const name = normalizeName(before);
  const stateAfter = normalizeName(after);
  const named = STATE_BY_NAME.get(stateAfter);
  if (name !== '' && named !== undefined) {
    return inState(name, named, { hasComma: true, stateText: stateAfter });
  }

  const words = normalizeName(text).split(' ');
  for (let count = Math.min(MAX_STATE_WORDS, words.length - 1); count > 0; count--) {
    const stateText = words.slice(-count).join(' ');
    const state = STATE_BY_NAME.get(stateText);
    if (state !== undefined) {
      return inState(words.slice(0, -count).join(' '), state, { hasComma: false, stateText });
    }
  }
  return;
}

/** The form exact IDs are compared in. */
export function idForm(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/\p{Cf}/gu, '')
    .replace(/[\p{Pd}−]/gu, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

const regionsById: ReadonlyMap<string, RegionRow> = new Map(REGIONS.map((row) => [row.id, row]));

const aggregateIdsByName = new Map(AGGREGATES.map(({ name, id }) => [compactName(name), id]));

const subRegionsByKey: ReadonlyMap<string, SubRegionRow> = new Map(
  SUB_REGIONS.map((row) => [idForm(`${row.authority}:${row.id}`), row]),
);

const pointsById = Map.groupBy(TRADING_POINTS, (point) => idForm(point.id));

const ambiguousByName: ReadonlyMap<string, AmbiguousNameRow> = new Map(
  AMBIGUOUS_NAMES.map((row) => [compactName(row.text), row]),
);

function toMatch(row: RegionRow, sub?: SubRegionRow): RegionMatch {
  return {
    authority: row.id,
    key: sub ? `${row.id}:${sub.id}` : row.id,
    name: row.name,
    timeZone: row.timeZone,
    ...(row.market !== undefined && { market: row.market }),
    ...(sub && { subRegion: sub.id, subRegionName: sub.name }),
  };
}

/** What to know about an authority that was asked for by name. A city in it needs no such note. */
export function authorityNote({ authority, subRegion }: RegionMatch): string | undefined {
  return subRegion === undefined ? regionsById.get(authority)?.note : undefined;
}

/** A region from `SOCO`, or a sub-region from `PJM` and `CE`. */
export function findRegion(authority: string, subRegion?: string): RegionMatch | undefined {
  const row = regionsById.get(idForm(authority));
  if (!row) return;
  if (subRegion === undefined) return toMatch(row);
  const sub = subRegionsByKey.get(idForm(`${row.id}:${subRegion}`));
  return sub && toMatch(row, sub);
}

/** @throws {Error} When a bundled table names a region that isn't bundled. */
export function regionOf(authority: string, subRegion?: string): RegionMatch {
  const region = findRegion(authority, subRegion);
  if (!region) throw new Error(`No bundled region ${authority}:${subRegion ?? ''}`);
  return region;
}

/** The sub-region that is a whole state: ISO New England has five of them. */
export function stateSubRegion(state: string): RegionMatch | undefined {
  const row = SUB_REGIONS.find((candidate) => candidate.name === stateName(state));
  return row && regionOf(row.authority, row.id);
}

/** Sub-regions with this code. A code alone is no ID: `ME` is Maine, not Metropolitan Edison. */
export function subRegionsCoded(code: string): readonly RegionMatch[] {
  return SUB_REGIONS.filter((row) => idForm(row.id) === idForm(code)).map((row) =>
    regionOf(row.authority, row.id),
  );
}

/** What to know when the region of a price point is asked for, and is much more than the point. */
export function pointRegionNote(point: TradingPointRow): string | undefined {
  // A western load point is all of its authority.
  if (point.subRegion !== undefined || point.type === 'western_load_point') return;
  const parts = SUB_REGIONS.filter(({ authority }) => authority === point.authority);
  if (parts.length === 0) return;
  const named = parts.map(({ authority, id, name }) => `${authority}:${id} (${name})`);
  return `${point.name} is a price location. These figures are for all of ${regionOf(point.authority).name}. Its sub-regions are ${new Intl.ListFormat('en').format(named)}.`;
}

/** The main authority of a market. */
export function marketRegion(market: OperatorId): RegionMatch {
  const row = REGIONS.find((candidate) => candidate.market === market);
  if (!row) throw new Error(`No bundled region for ${market}`);
  return toMatch(row);
}

/**
 * Trading points with this exact ID. Without a market, one named after a neighbor is left out, since
 * `PJM` means PJM and not NYISO's border with it.
 */
export function findPoint(id: string, market?: OperatorId): TradingPointRow | undefined {
  return pointsById
    .get(idForm(id))
    ?.find((point) => (market ? point.market === market : point.type !== 'interface'));
}

/** @throws {Error} When a bundled table names a point that isn't bundled. */
export function pointOf(id: string): TradingPointRow {
  const point = findPoint(id);
  if (!point) throw new Error(`No bundled trading point ${id}`);
  return point;
}

/** The hubs and zones that price an area: a sub-region's own, or else its authority's. */
export function pointsIn(region: RegionMatch): readonly TradingPointRow[] {
  const inAuthority = TRADING_POINTS.filter(
    (point) => point.authority === region.authority && point.type !== 'interface',
  );
  const own = inAuthority.filter((point) => point.subRegion === region.subRegion);
  return region.subRegion !== undefined && own.length > 0 ? own : inAuthority;
}

/** The hub that has the name of a state: `MINN.HUB`, the Minnesota hub, for `MN`. */
const isHubOfState = (point: TradingPointRow, state: string): boolean =>
  point.type === 'hub' && point.name === `${stateName(state)} hub`;

/** Points with the hub of a state first, where there is one, and a sentence that says so. */
export function ownHubFirst(
  points: readonly TradingPointRow[],
  state: string | undefined,
): { note?: string; points: readonly TradingPointRow[] } {
  const own = state === undefined ? undefined : points.find((point) => isHubOfState(point, state));
  if (state === undefined || !own || points.length === 1) return { points };
  return {
    note: `${own.id} is ${stateName(state)}'s hub.`,
    points: [own, ...points.filter((point) => point !== own)],
  };
}

/** A market's own hubs and zones, over every authority it runs. */
export function pointsOfMarket(market: OperatorId): readonly TradingPointRow[] {
  return TRADING_POINTS.filter(
    (point) =>
      point.type !== 'interface' &&
      point.market === market &&
      regionsById.get(point.authority)?.market === market,
  );
}

export function bundledPoints(market: OperatorId): readonly TradingPointRow[] {
  return TRADING_POINTS.filter((point) => point.market === market);
}

/** Every name a bundled point or region answers to beside its exact ID, by {@link compactName}. */
function indexNames(
  entries: Iterable<[names: readonly string[], place: Place, matchedOn?: NamedPlace['matchedOn']]>,
) {
  const index = new Map<string, NamedPlace[]>();
  for (const [names, place, matchedOn = 'alias'] of entries) {
    for (const matchedName of names) {
      const key = compactName(matchedName);
      const places = index.get(key) ?? [];
      if (!places.some((known) => known.place === place))
        places.push({ matchedName, matchedOn, place });
      index.set(key, places);
    }
  }
  return index;
}

const pointNames = indexNames(
  TRADING_POINTS.filter((point) => point.type !== 'interface').map((point) => {
    const names = [...point.aliases, point.name, point.id];
    if (point.authority === 'NYIS' && point.subRegion) {
      const zone = regionOf(point.authority, point.subRegion).subRegionName;
      if (zone) names.push(zone);
    }
    return [names, { kind: 'point', point }];
  }),
);

const regionNames = indexNames([
  ...REGIONS.flatMap((row): [readonly string[], Place, NamedPlace['matchedOn']][] => {
    const place: Place = { kind: 'region', region: toMatch(row) };
    return [
      [[...row.aliases, row.name, row.id], place, 'alias'],
      [row.utilities ?? [], place, 'utility'],
    ];
  }),
  ...SUB_REGIONS.map((row): [readonly string[], Place] => [
    // New York labels include the zone letter. Other labels can be whole states or directions.
    row.authority === 'NYIS' ? [...row.aliases, row.name] : row.aliases,
    { kind: 'region', region: regionOf(row.authority, row.id) },
  ]),
]);

/** Trading points that answer to a name. More than one is a mistake in the tables. */
export function pointsNamed(text: string): readonly NamedPlace[] {
  return pointNames.get(compactName(text)) ?? [];
}

/** Regions and sub-regions that answer to a name. More than one is a mistake in the tables. */
export function regionsNamed(text: string): readonly NamedPlace[] {
  return regionNames.get(compactName(text)) ?? [];
}

/** The keys behind {@link pointsNamed} and {@link regionsNamed}, for checking them. */
export function bundledNames(): ReadonlyMap<string, readonly NamedPlace[]>[] {
  return [pointNames, regionNames];
}

/** An underscore, a digit, or a period inside a word: an ID more likely than a place. */
const ID_MARKS = /[_\d]|\.\S/;

export function looksLikeId(text: string): boolean {
  return ID_MARKS.test(text);
}

/** `Texas hub` is ambiguous. `TEXAS.HUB` is an exact ID that no one types for anything else. */
export function findAmbiguousName(text: string): AmbiguousNameRow | undefined {
  return looksLikeId(text) && findPoint(text) ? undefined : ambiguousByName.get(compactName(text));
}

/** A listed area, by the name of it that a text gave. */
export interface NamedArea {
  area: NamedAreaRow;
  name: string;
}

/** `Western New York`, and `Western NY` for it. */
function areaKeys(name: string): string[] {
  const split = splitState(name);
  return [name, ...(split ? [`${split.name} ${split.state}`] : [])].map(compactName);
}

const areasByName: ReadonlyMap<string, NamedArea> = new Map(
  NAMED_AREAS.flatMap((area) =>
    area.names.flatMap((name) => areaKeys(name).map((key) => [key, { area, name }] as const)),
  ),
);

const DIRECTIONS: ReadonlyMap<string, string> = new Map([
  ['n', 'north'],
  ['s', 'south'],
  ['e', 'east'],
  ['w', 'west'],
  ['ne', 'northeast'],
  ['nw', 'northwest'],
  ['se', 'southeast'],
  ['sw', 'southwest'],
]);

/** Words for where in a state or in the country something is. */
const PART_WORDS = new Set([
  ...[...DIRECTIONS.values()].flatMap((word) => [word, `${word}ern`]),
  ...['central', 'coastal', 'downeast', 'downstate', 'far', 'greater', 'inland', 'interior'],
  ...['lower', 'metro', 'metropolitan', 'mid', 'middle', 'rural', 'upper', 'upstate'],
]);

/** Words that only join those: `the southern half of Illinois`. */
const PART_FILLERS = new Set([
  'and',
  'corner',
  'end',
  'half',
  'of',
  'part',
  'parts',
  'side',
  'the',
]);

/** `Northeast` for `NE`, when a text says where in an area something is and nothing more. */
export function readPart(text: string): string | undefined {
  const words = normalizeName(withoutThe(text))
    .split(' ')
    .map((word) => DIRECTIONS.get(word) ?? word);
  if (!words.some((word) => PART_WORDS.has(word))) return;
  if (!words.every((word) => PART_WORDS.has(word) || PART_FILLERS.has(word))) return;
  const [first = '', ...rest] = words.join(' ');
  return `${first.toUpperCase()}${rest.join('')}`;
}

/** A text without the `the` in front of it. */
export const withoutThe = (text: string): string => text.replace(/^\s*the\s+/iu, '');

/**
 * An area that no source reports by its name. `state` is the one the name was given with, and has to be
 * one of the area's own. A comma before a state is for a town: `West, Texas` isn't West Texas.
 */
export function findNamedArea(text: string, state?: string): NamedArea | undefined {
  if (state === undefined && splitState(text)?.hasComma) return;
  const [first = '', ...rest] = normalizeName(withoutThe(text)).split(' ');
  // NE alone is Nebraska. In NE Texas it still means Northeast.
  const direction =
    rest.length === 0 && STATE_BY_NAME.has(first) ? undefined : DIRECTIONS.get(first);
  const found =
    areasByName.get(compactName([first, ...rest].join(' '))) ??
    (direction && areasByName.get(compactName([direction, ...rest].join(' '))));
  return found && (state === undefined || found.area.states?.includes(state)) ? found : undefined;
}

/** Splits `NYISO:WEST` at its colon. `undefined` when there is none, or nothing on one side of it. */
export function splitPrefix(text: string): { prefix: string; rest: string } | undefined {
  const at = text.search(/[:\uff1a]/);
  const prefix = text.slice(0, Math.max(at, 0)).trim();
  const rest = text.slice(at + 1).trim();
  return prefix === '' || rest === '' ? undefined : { prefix, rest };
}

/** A national name or an explicit EIA region ID, never a bare two-letter state. */
export function aggregateId(text: string): RegionMatch | undefined {
  // Resolve a display label before reading its prefix or the state abbreviation inside it.
  const local = withoutCountry(text);
  const at = local.endsWith(')') ? local.lastIndexOf('(') : -1;
  const id = at < 0 ? local : local.slice(at + 1, -1);
  const split = splitPrefix(id);
  const code = split && idForm(split.prefix) === 'EIA' ? idForm(split.rest) : idForm(id);
  const row = code === 'US48' || isCountry(text) ? LOWER_48 : split && byRespondent.get(code);
  if (!row) return;
  if (at > 0 && compactName(local.slice(0, at)) !== compactName(row.name)) return;
  return {
    ...toMatch(row),
    authority: row.id.replace('EIA:', ''),
    ...(row.note && { note: row.note }),
  };
}

/** Existing names stay first-class. Only an ambiguous answer gains a choice. */
export function aggregateNamed(text: string): RegionMatch | undefined {
  const state = readState(text);
  const name =
    state && state !== 'outside' ? stateName(state) : (findNamedArea(text)?.name ?? text);
  const id = aggregateIdsByName.get(compactName(name));
  return id === undefined ? undefined : aggregateId(id);
}

/** An authority, sub-region or point. Aggregates go through aggregateId for tool-specific coverage. */
export function placeWithId(id: string): Place | undefined {
  const split = splitPrefix(id);
  if (!split) {
    const point = findPoint(id);
    if (point) return { kind: 'point', point };
    const region = findRegion(id);
    return region && { kind: 'region', region };
  }
  const { prefix, rest } = split;
  if (idForm(prefix) === 'EIA') {
    const inner = splitPrefix(rest);
    const region = inner ? findRegion(inner.prefix, inner.rest) : findRegion(rest);
    return region && { kind: 'region', region };
  }
  const market = parseOperatorId(prefix);
  const point = market && findPoint(rest, market);
  if (point) return { kind: 'point', point };
  const region = findRegion(prefix, rest);
  return region && { kind: 'region', region };
}

const citiesByName = new Map<string, CityRow[]>();
for (const row of CITIES) {
  for (const key of new Set([row.city, ...row.aliases].map(compactName))) {
    citiesByName.set(key, [...(citiesByName.get(key) ?? []), row]);
  }
}

/** Cities, and areas listed like one, with this name in any state. */
export function citiesNamed(name: string): readonly CityRow[] {
  return citiesByName.get(compactName(name)) ?? [];
}

/** The hub beside a zone, where every city the zone prices has the same one. */
const hubByZone: ReadonlyMap<string, string | undefined> = new Map(
  [
    ...Map.groupBy(
      CITIES.flatMap(({ candidates }) => (candidates.length === 1 ? candidates : [])),
      (candidate) => candidate.pointId,
    ),
  ].flatMap(([pointId, candidates]) => {
    const hubs = new Set(candidates.map((candidate) => candidate.hubId));
    return pointId !== undefined && hubs.size === 1 ? [[pointId, [...hubs][0]] as const] : [];
  }),
);

export function hubBeside(zoneId: string): TradingPointRow | undefined {
  const hubId = hubByZone.get(zoneId);
  return hubId === undefined ? undefined : pointOf(hubId);
}

/** `Norfolk City`, a city outside any county, against `James City`, a county that ends the same. */
const COUNTIES_NAMED_CITY = new Set(['VA|James City', 'VA|Charles City']);

const isIndependentCity = ({ county, state }: CountyRow): boolean =>
  county.endsWith(' City') && !COUNTIES_NAMED_CITY.has(`${state}|${county}`);

interface CountyIndex {
  byBareCityName: ReadonlyMap<string, readonly CountyRow[]>;
  byName: ReadonlyMap<string, readonly CountyRow[]>;
  byState: ReadonlyMap<string, readonly CountyRow[]>;
}

let countyIndex: CountyIndex | undefined;

/** Built on first use: most calls name a hub or a city and never need 3,100 counties. */
function counties(): CountyIndex {
  const rows = countyRows();
  countyIndex ??= {
    byBareCityName: Map.groupBy(rows.filter(isIndependentCity), ({ county }) =>
      compactName(county.slice(0, -' City'.length)),
    ),
    byName: Map.groupBy(rows, ({ county }) => compactName(county)),
    byState: Map.groupBy(rows, ({ state }) => state),
  };
  return countyIndex;
}

export function countiesIn(state: string): readonly CountyRow[] {
  return counties().byState.get(state) ?? [];
}

const COUNTY_WORD = /^(?:(.*) )?(county|parish)$/;

/** A name with `County` or `Parish` at its end. `name` is empty when nothing comes before it. */
export function readCountyName(text: string): { isParish: boolean; name: string } | undefined {
  const match = COUNTY_WORD.exec(normalizeName(text));
  return match ? { name: match[1] ?? '', isParish: match[2] === 'parish' } : undefined;
}

/**
 * Counties by name. `Roanoke, VA` is the city, since a county would be called `Roanoke County`.
 * Without a state or the word County, only a full `Norfolk City` counts: a bare town name would
 * otherwise land in Virginia.
 */
export function countiesNamed(text: string, state?: string): readonly CountyRow[] {
  const named = readCountyName(text);
  const inState = (rows: readonly CountyRow[] = []) =>
    rows.filter((row) => state === undefined || row.state === state);
  const { byBareCityName, byName } = counties();
  if (named) {
    const rows = inState(byName.get(compactName(named.name)));
    const sameWord = rows.filter((row) => (row.state === 'LA') === named.isParish);
    return state !== undefined || sameWord.length === 0 ? rows : sameWord;
  }
  const key = compactName(text);
  if (state === undefined) {
    return inState(byName.get(key)).filter((row) => row.county.endsWith(' City'));
  }
  const cities = inState(byBareCityName.get(key));
  return cities.length > 0 ? cities : inState(byName.get(key));
}

/** Counties of a bare name, `Loudoun`, in any state. */
export const countiesCalled = (name: string): readonly CountyRow[] =>
  counties().byName.get(compactName(name)) ?? [];

/** `Cook County, IL`, `Orleans Parish, LA`, or `Norfolk City, VA`: text that gives this county again. */
export function countyLabel(row: CountyRow): string {
  const { county, state } = row;
  if (state === 'DC') return county;
  if (isIndependentCity(row)) return `${county}, ${state}`;
  return `${county} ${state === 'LA' ? 'Parish' : 'County'}, ${state}`;
}

const townsByState = new Map<string, ReadonlyMap<string, readonly TownRow[]>>();

/** The towns of a state by {@link compactName}. Built when a state is first asked for. */
function townsIn(state: string): ReadonlyMap<string, readonly TownRow[]> {
  let towns = townsByState.get(state);
  if (!towns) {
    const rows = countiesIn(state);
    const read = townLines(state).flatMap((line): TownRow[] => {
      const [, positions = '', names = ''] = line.split('|');
      const inTown = positions.split('+').flatMap((position) => rows[Number(position)] ?? []);
      return names.split(';').map((name) => ({ counties: inTown, name, state }));
    });
    towns = Map.groupBy(read, ({ name }) => compactName(name));
    townsByState.set(state, towns);
  }
  return towns;
}

/** Every town of this name, in one state or in all of them. Those of one state differ by county. */
export function townsNamed(name: string, state?: string): readonly TownRow[] {
  const key = compactName(name);
  const states = state === undefined ? [...STATE_NAMES.keys()] : [state];
  return states.flatMap((code) => townsIn(code).get(key) ?? []);
}

/** `Akron, OH`: text that gives this town again, and any other of its name in the state. */
export const townLabel = ({ name, state }: Pick<TownRow, 'name' | 'state'>): string =>
  `${name}, ${state}`;

/** `Wilmington, Will County, IL`: text that gives this one alone of several towns in a state. */
export function townInCountyLabel(town: TownRow, towns: readonly TownRow[]): string {
  const isOwn = (county: CountyRow) =>
    !towns.some((other) => other !== town && other.counties.includes(county));
  const county = town.counties.find(isOwn) ?? town.counties[0];
  return county ? `${town.name}, ${countyLabel(county)}` : townLabel(town);
}

/** What a text with a town, its county, and its state names. */
export interface TownInCounty {
  /** The bundled city, when the town is that one. */
  city?: CityRow | undefined;
  county: CountyRow;
  /** Missing when no town of the name is known there. */
  town?: TownRow | undefined;
}

const TOWN_AND_COUNTY = /^([^,]*[^\s,][^,]*),([^,]+,[^,]+)$/su;

/** Reads `Wilmington, Will County, IL`. */
export function readTownInCounty(text: string): TownInCounty | undefined {
  const [, before = '', after = ''] = TOWN_AND_COUNTY.exec(text.normalize('NFKC')) ?? [];
  const inState = splitState(after);
  if (!inState?.hasComma || readCountyName(inState.name) === undefined) return;
  const [county] = countiesNamed(inState.name, inState.state);
  if (!county) return;
  const { state } = county;
  const written = townsNamed(before, state);
  const name = written.length > 0 ? before : (withoutExtras(before) ?? before);
  const towns = written.length > 0 ? written : townsNamed(name, state);
  const [town] = towns
    .filter(({ counties }) => counties.includes(county))
    .sort((a, b) => a.counties.length - b.counties.length);
  // A listed city that is no town by itself, such as Brooklyn, can be there. One elsewhere can't.
  const isCityHere = town !== undefined || towns.length === 0;
  const city = isCityHere ? citiesNamed(name).find((row) => row.state === state) : undefined;
  return { city, county, town };
}

/** Letters to add, drop, change, or swap with their neighbor to make one text of the other. */
function typosBetween(a: string, b: string, most: number): number {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let [before, last]: number[][] = [[], Array.from({ length: b.length + 1 }, (_, at) => at)];
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const isSame = a[i - 1] === b[j - 1];
      const isSwap = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1];
      row[j] = Math.min(
        (last?.[j] ?? 0) + 1,
        (row[j - 1] ?? 0) + 1,
        (last?.[j - 1] ?? 0) + (isSame ? 0 : 1),
        isSwap ? (before?.[j - 2] ?? 0) + 1 : Number.POSITIVE_INFINITY,
      );
    }
    [before, last] = [last, row];
  }
  return last?.[b.length] ?? most + 1;
}

/** A shorter name is one typo from too many others. */
const SHORTEST_GUESS = 5;
const LONG_NAME = 9;

/**
 * `Phoenix, AZ` for `Pheonix`: cities and states with one typo between, or two in a long name. With a
 * state, its cities and towns. Only the closest.
 */
export function spelledLike(text: string): string[] {
  const split = splitState(text);
  const name = compactName(split?.name ?? text);
  if (name.length < SHORTEST_GUESS || split?.state === 'outside' || looksLikeId(text)) return [];
  const most = name.length >= LONG_NAME ? 2 : 1;
  const typosIn = (other: string) => typosBetween(name, compactName(other), most);
  const cities = CITIES.filter(({ state }) => split === undefined || state === split.state).map(
    ({ city, state }) => ({ label: `${city}, ${state}`, typos: typosIn(city) }),
  );
  const others = split
    ? [...townsIn(split.state).values()].flat().map((town) => ({
        label: townLabel(town),
        typos: typosIn(town.name),
      }))
    : Array.from(STATE_NAMES.values(), (label) => ({ label, typos: typosIn(label) }));
  const named = [...cities, ...others];
  const closest = Math.min(most, ...named.map(({ typos }) => typos));
  return [...new Set(named.filter(({ typos }) => typos <= closest).map(({ label }) => label))];
}

/** Names on a bill that aren't the ones their utilities report under, and that aren't one zone's. */
export const UTILITY_BRANDS: ReadonlyMap<string, readonly string[]> = new Map([
  ['CalPeco', ['Liberty Utilities']],
  ['CoServ', ['Denton County Elec Coop, Inc']],
  [
    'Eversource',
    ['Connecticut Light & Power Co', 'NSTAR Electric Company', 'Public Service Co of NH'],
  ],
  ['GVEC', ['Guadalupe Valley Elec Coop Inc']],
  ['LCEC', ['Lee County Electric Coop, Inc']],
  ['Liberty Utilities CalPeco', ['Liberty Utilities']],
  ['MDU', ['Montana-Dakota Utilities Co']],
  ['National Grid', ['Massachusetts Electric Co', 'Niagara Mohawk Power Corp.']],
  ['NYSEG', ['New York State Elec & Gas Corp']],
  ['SECO', ['Sumter Electric Coop, Inc']],
  ['TNMP', ['Texas-New Mexico Power Co']],
  [
    'Xcel',
    [
      'Northern States Power Co',
      'Northern States Power Co - Minnesota',
      'Public Service Co of Colorado',
      'Southwestern Public Service Co',
    ],
  ],
]);

/** Words that say what a utility is, and not which one. */
const UTILITY_WORDS = new Set(
  'and association authority board city co commission company cooperative corp corporation county dba department district electric energies energy inc light lighting llc member municipal of power public pud rural service services system the town utilities utility village water works'.split(
    ' ',
  ),
);

/** The ones that can also tell a place apart: `Garden City` isn't Garden Grove. */
const PLACE_WORDS = new Set(['city', 'county', 'town', 'village']);

/** Words that utilities, and people who name them, write in more than one way. */
const UTILITY_FORMS: ReadonlyMap<string, string> = new Map([
  ['assn', 'association'],
  ['comm', 'commission'],
  ['coop', 'cooperative'],
  ['dept', 'department'],
  ['elec', 'electric'],
  ['emc', 'electric member'],
  ['membership', 'member'],
  ['pub', 'public'],
  ['serv', 'service'],
  ['util', 'utility'],
  ['utils', 'utilities'],
]);

const COMPANY_AT_END = /(?: (?:co|company|corp|corporation|inc|llc))+$/;

/** `jackson electric member` for `Jackson EMC` and for `Jackson Electric Membership Corporation`. */
const utilityForm = (name: string): string[] =>
  normalizeName(name)
    .replace(/\be m c\b/, 'emc')
    .replace(COMPANY_AT_END, '')
    .split(' ')
    .flatMap((word) => (UTILITY_FORMS.get(word) ?? word).split(' '));

/** `Georgia Power` for `Georgia Power Company`. `undefined` when the text has no such end. */
export function withoutCompany(text: string): string | undefined {
  const name = normalizeName(text);
  const bare = name.replace(COMPANY_AT_END, '');
  return bare === name || bare === '' ? undefined : bare;
}

const ownWords = (name: string): string[] =>
  utilityForm(name).filter((word) => word !== '' && !UTILITY_WORDS.has(word));

interface IndexedUtility {
  /** Its name up to the end of each word. The last one is all of it. */
  beginnings: readonly string[];
  own: readonly string[];
  row: UtilityRow;
}

interface UtilityIndex {
  /** By the name, run together. */
  brands: ReadonlyMap<string, readonly string[]>;
  utilities: readonly IndexedUtility[];
}

let utilityIndex: UtilityIndex | undefined;

function utilities(): UtilityIndex {
  utilityIndex ??= {
    brands: new Map([...UTILITY_BRANDS].map(([brand, names]) => [ownWords(brand).join(''), names])),
    utilities: utilityRows().map((row) => {
      const words = utilityForm(row.name.replace(/^the /i, ''));
      return {
        beginnings: words.map((_, index) => words.slice(0, index + 1).join(' ')),
        own: ownWords(row.name),
        row,
      };
    }),
  };
  return utilityIndex;
}

/** `Village of Akron` is the town's own, and `Duke Energy Carolinas` isn't Duke, Oklahoma's. */
export const isLocalUtility = ({ name }: UtilityRow): boolean =>
  /\b(?:assn|board|borough|city|comm|coop|cooperative|corp|county|dept|district|member|muni|municipal|pud|rural|town|utilities|village)\b/.test(
    normalizeName(name),
  );

/**
 * Utilities by a name people use. `named` ones begin with it, as written or without words such as
 * `Electric` and `Company`. `inside` ones only have it somewhere: `Loudoun` in `Fort Loudoun Electric`.
 */
export function utilitiesNamed(text: string): { inside: UtilityRow[]; named: UtilityRow[] } {
  const asked = ownWords(text);
  if (asked.length === 0) return { inside: [], named: [] };
  const index = utilities();
  const rowsOf = (entries: readonly IndexedUtility[]) => entries.map(({ row }) => row);
  const branded = index.brands.get(asked.join(''));
  if (branded) {
    const own = index.utilities.filter(({ row }) => branded.includes(row.name));
    return { inside: [], named: rowsOf(own) };
  }
  const written = utilityForm(text).join(' ');
  const begun = index.utilities.filter(({ beginnings }) => beginnings.includes(written));
  if (begun.length > 0) return { inside: [], named: rowsOf(begun) };

  const phrase = ` ${normalizeName(text)} `;
  const hasPlaceWord = phrase.split(' ').some((word) => PLACE_WORDS.has(word));
  const worded = index.utilities.filter(
    ({ own, row }) =>
      asked.every((word) => own.includes(word)) &&
      (!hasPlaceWord || ` ${normalizeName(row.name)} `.includes(phrase)),
  );
  const { inside = [], named = [] } = Object.groupBy(worded, ({ own }) =>
    asked.every((word, index) => own[index] === word) ? 'named' : 'inside',
  );
  return { inside: rowsOf(inside), named: rowsOf(named) };
}

/** Whether a text is a brand, or all that sets a utility's name apart: `Portland General`. */
export function isUtilityInFull(text: string): boolean {
  const asked = ownWords(text);
  if (asked.length === 0) return false;
  const written = utilityForm(text).join(' ');
  const index = utilities();
  return (
    index.brands.has(asked.join('')) ||
    index.utilities.some(
      ({ beginnings, own }) =>
        beginnings.at(-1) === written ||
        new Set(own).symmetricDifference(new Set(asked)).size === 0,
    )
  );
}

/** Whether a bare ID or code could also be read as a state or a listed ambiguous name. */
function hasOtherReading(id: string): boolean {
  return findAmbiguousName(id) !== undefined || readState(id) !== undefined;
}

/** What an ID looks like in the operators that give theirs a form of their own. */
const ID_SHAPES: readonly (readonly [RegExp, OperatorId])[] = [
  [/^(?:LZ|HB)_/, 'ERCOT'],
  [/-APND$/, 'CAISO'],
  [/^\.[ZH]\./, 'ISO-NE'],
];

/** The operator whose IDs look like this one, if any does. */
export function marketOfShape(text: string): OperatorId | undefined {
  const id = idForm(text);
  return ID_SHAPES.find(([shape]) => shape.test(id))?.[1];
}

/**
 * Text the resolver turns back into this point. A bundled point goes by its bare ID unless that has
 * another reading. Any other node has its market in front, since whether another market uses the same
 * ID depends on lists that change, except where the ID's shape names its market.
 */
export function pointText({ id, market }: Pick<LocationRecord, 'id' | 'market'>): string {
  const bundled = findPoint(id);
  const isBare = bundled
    ? bundled.market === market && !hasOtherReading(id) && !regionsById.has(idForm(id))
    : marketOfShape(id) === market;
  return isBare ? id : `${market}:${id}`;
}

/** Text the resolver turns back into this region. `SC` alone is a state, so it comes as `EIA:SC`. */
export function regionText({ key }: Pick<RegionMatch, 'key'>): string {
  // A sub-region's key has a prefix of its own.
  const isBare = key.includes(':') || (!hasOtherReading(key) && !findPoint(key));
  return isBare ? key : `EIA:${key}`;
}
