/**
 * @fileoverview The bundled place tables, indexed by the forms a caller's text is compared in: exact
 * IDs, aliases, states, cities, and counties. Synchronous, and the same whatever is cached.
 * @module services/places/bundled-places
 */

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
export const isCountry = (text: string): boolean =>
  (text.trim() !== '' && ` ${text}`.replace(COUNTRY, '').trim() === '') ||
  /^(?:contiguous|continental|lower 48)(?: (?:us|states))?$/.test(normalizeName(text));

/** `Western` for `the Western United States`: a text without the country at its end. */
export const withoutCountry = (text: string): string => text.replace(COUNTRY, '');

const CITY_OF = /^\s*(?:the\s+)?(?:city|town|township|village|borough)\s+of\s+/iu;
const TOWN_WORD = /\s+(?:(?:charter\s+)?township|twp\.?|borough|village)(?=\s*(?:,|$))/iu;
const ZIP_AT_END = /[\s,]+\d{5}(?:-\d{4})?\s*$/u;
const STATE_AT_END = /\s+state\s*$/iu;

/**
 * `Houston, Texas` for `City of Houston, Texas 77002, USA`: a place without what people write around
 * its name. `undefined` when the text has none of that.
 */
export function withoutExtras(text: string): string | undefined {
  if (isCountry(text)) return;
  const local = withoutCountry(text);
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
function indexNames(entries: Iterable<[names: readonly string[], place: Place]>) {
  const index = new Map<string, NamedPlace[]>();
  for (const [names, place] of entries) {
    for (const matchedName of names) {
      const key = compactName(matchedName);
      const places = index.get(key) ?? [];
      if (!places.some((known) => known.place === place)) places.push({ matchedName, place });
      index.set(key, places);
    }
  }
  return index;
}

const pointNames = indexNames(
  TRADING_POINTS.filter((point) => point.type !== 'interface').map((point) => [
    [...point.aliases, point.name, point.id],
    { kind: 'point', point },
  ]),
);

const regionNames = indexNames([
  ...REGIONS.map((row): [string[], Place] => [
    [...row.aliases, row.name, row.id],
    { kind: 'region', region: toMatch(row) },
  ]),
  ...SUB_REGIONS.map((row): [readonly string[], Place] => [
    row.aliases,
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
  const direction = rest.length > 0 ? DIRECTIONS.get(first) : undefined;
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

/** What an exact ID means, with or without its prefix. */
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

/** `Cook County, IL`, `Orleans Parish, LA`, or `Norfolk City, VA`: text that gives this county again. */
export function countyLabel(row: CountyRow): string {
  const { county, state } = row;
  if (state === 'DC') return county;
  if (isIndependentCity(row)) return `${county}, ${state}`;
  return `${county} ${state === 'LA' ? 'Parish' : 'County'}, ${state}`;
}

const townsByState = new Map<string, ReadonlyMap<string, TownRow>>();

/** The towns of a state by {@link compactName}. Built when a state is first asked for. */
function townsIn(state: string): ReadonlyMap<string, TownRow> {
  let towns = townsByState.get(state);
  if (!towns) {
    const rows = countiesIn(state);
    towns = new Map(
      townLines(state).flatMap((line) => {
        const [, positions = '', names = ''] = line.split('|');
        const inTown = positions.split('+').flatMap((position) => rows[Number(position)] ?? []);
        return names
          .split(';')
          .map((name) => [compactName(name), { counties: inTown, name, state }] as const);
      }),
    );
    townsByState.set(state, towns);
  }
  return towns;
}

/** Every town of this name, in one state or in all of them. */
export function townsNamed(name: string, state?: string): readonly TownRow[] {
  const key = compactName(name);
  const states = state === undefined ? [...STATE_NAMES.keys()] : [state];
  return states.flatMap((code) => townsIn(code).get(key) ?? []);
}

/** `Akron, OH`: text that gives this town again. */
export const townLabel = ({ name, state }: Pick<TownRow, 'name' | 'state'>): string =>
  `${name}, ${state}`;

/** Names on a bill that aren't the ones their utilities report under. */
export const UTILITY_BRANDS: ReadonlyMap<string, readonly string[]> = new Map([
  ['Ameren Missouri', ['Union Electric Co']],
  ['Alliant', ['Interstate Power and Light Co', 'Wisconsin Power & Light Co']],
  ['CMP', ['Central Maine Power Co']],
  ['Con Ed', ['Consolidated Edison Co-NY Inc']],
  ['Con Edison', ['Consolidated Edison Co-NY Inc']],
  [
    'Eversource',
    ['Connecticut Light & Power Co', 'NSTAR Electric Company', 'Public Service Co of NH'],
  ],
  ['National Grid', ['Massachusetts Electric Co', 'Niagara Mohawk Power Corp.']],
  ['NYSEG', ['New York State Elec & Gas Corp']],
  ['SWEPCO', ['Southwestern Electric Power Co']],
  ['TNMP', ['Texas-New Mexico Power Co']],
  ['We', ['Wisconsin Electric Power Co']],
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
  'and assn association authority board city co company coop cooperative corp corporation county dba department dept district electric energies energy inc light lighting llc municipal of power public pud service services system the town utilities utility village water works'.split(
    ' ',
  ),
);

const ownWords = (name: string): string[] =>
  normalizeName(name)
    .split(' ')
    .filter((word) => word !== '' && !UTILITY_WORDS.has(word));

interface UtilityIndex {
  /** By the words of the brand, run together. */
  brands: ReadonlyMap<string, readonly string[]>;
  words: readonly { row: UtilityRow; words: ReadonlySet<string> }[];
}

let utilityIndex: UtilityIndex | undefined;

/** `Village of Akron` is the town's own, and `Duke Energy Carolinas` isn't Duke, Oklahoma's. */
export const isLocalUtility = ({ name }: UtilityRow): boolean =>
  /\b(?:assn|board|borough|city|comm|coop|cooperative|corp|county|dept|district|member|muni|municipal|pud|rural|town|utilities|village)\b/.test(
    normalizeName(name),
  );

/** Utilities with every word of this name, leaving out words like `Electric` and `Company`. */
export function utilitiesNamed(text: string): readonly UtilityRow[] {
  const asked = ownWords(text);
  if (asked.length === 0) return [];
  utilityIndex ??= {
    brands: new Map([...UTILITY_BRANDS].map(([brand, names]) => [ownWords(brand).join(''), names])),
    words: utilityRows().map((row) => ({ row, words: new Set(ownWords(row.name)) })),
  };
  const branded = utilityIndex.brands.get(asked.join(''));
  return utilityIndex.words.flatMap(({ row, words }) =>
    (branded ? branded.includes(row.name) : asked.every((word) => words.has(word))) ? [row] : [],
  );
}

/** Whether a text is a brand, or all that sets a utility's name apart: `Portland General`. */
export function isUtilityInFull(text: string, rows: readonly UtilityRow[]): boolean {
  const asked = new Set(ownWords(text));
  return (
    rows.length > 0 &&
    (utilityIndex?.brands.has(ownWords(text).join('')) === true ||
      rows.some(({ name }) => new Set(ownWords(name)).symmetricDifference(asked).size === 0))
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
