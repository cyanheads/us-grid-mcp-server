/**
 * @fileoverview The location search: every place that a text could mean, from the bundled tables and
 * the operators' location lists, the surest first.
 * @module services/places/search
 */

import type { CallScope, LocationRecord, OperatorId } from '@/services/grid/types.js';
import { OPERATOR_IDS } from '@/services/operators/operator-ids.js';
import {
  aggregateId,
  aggregateNamed,
  authorityNote,
  citiesNamed,
  countiesNamed,
  countyLabel,
  findAmbiguousName,
  findNamedArea,
  findPoint,
  findRegion,
  looksLikeId,
  type NamedArea,
  type NamedPlace,
  type NameInState,
  type Place,
  placeWithId,
  pointOf,
  pointsIn,
  pointsNamed,
  readState,
  readTownInCounty,
  regionOf,
  regionsNamed,
  splitState,
  stateName,
  stateSubRegion,
  subRegionsCoded,
  townsNamed,
  utilitiesNamed,
  withoutCompany,
} from './bundled-places.js';
import {
  placeCandidate,
  placesWithIds,
  pointCandidate,
  regionCandidate,
  regionOfPoint,
  withNote,
} from './candidates.js';
import { TRADING_POINTS } from './data/trading-points.data.js';
import type { NodeIndex } from './node-index.js';
import { compactName, tidyText } from './normalize.js';
import { isTooShort, type Reading } from './reading.js';
import {
  authoritiesIn,
  list,
  localZone,
  marketsIn,
  matchedTown,
  readCounties,
  readUtilities,
  type Served,
} from './served.js';
import type {
  AmbiguousNameRow,
  CityRow,
  CountyRow,
  Matched,
  PlaceMatch,
  PlaceResolver,
  RegionMatch,
  TownRow,
  UtilityRow,
} from './types.js';

export interface PlaceSearchDeps {
  readonly nodes: NodeIndex;
  /** The one location that prices a name, in one market or in any, by the bundled tables. */
  readonly pointFor: (
    name: string,
    market?: OperatorId,
  ) => { matched: Matched; point: LocationRecord } | undefined;
  /** Reads a tidy text the way the resolver does. */
  readonly read: (text: string) => Reading;
}

type Filter = Parameters<PlaceResolver['search']>[1];
type Found = Awaited<ReturnType<PlaceResolver['search']>>;

/** These lists also have nodes in other authorities' areas, and don't say which. */
const LISTS_ACROSS_AREAS: ReadonlySet<OperatorId> = new Set(['CAISO', 'SPP']);

/** A neighboring market can be part of a point's own name, as in NYISO's PJM interface. */
const pointsByName = Map.groupBy(TRADING_POINTS, (point) => compactName(point.name));

/** The area to show beside a location, when it is known. */
function knownRegionOf(point: LocationRecord): RegionMatch | undefined {
  const isUnsure =
    LISTS_ACROSS_AREAS.has(point.market) && findPoint(point.id, point.market) === undefined;
  return isUnsure ? undefined : regionOfPoint(point);
}

function pointMatch(point: LocationRecord, matched: Matched): PlaceMatch {
  const { id, market, name } = pointCandidate(point);
  const region = knownRegionOf(point);
  return {
    id,
    name,
    marketTypes: point.marketTypes,
    type: point.type,
    ...matched,
    ...(region && { region }),
    ...(market !== undefined && { market }),
  };
}

function regionMatch(
  region: RegionMatch,
  matched: Matched,
  utilities: readonly string[] = [],
): PlaceMatch {
  const { id, market, name } = regionCandidate(region);
  return {
    id,
    name,
    marketTypes: [],
    region,
    ...matched,
    ...(market !== undefined && { market }),
    ...(utilities.length > 0 && { utilities }),
  };
}

/** A place matched by its own name or ID, with what there is to know about an authority. */
const ownMatch = (place: Place, matched: Matched): PlaceMatch =>
  place.kind === 'point'
    ? pointMatch(place.point, matched)
    : regionMatch(withNote(place.region, authorityNote(place.region)), matched);

const idMatch = (place: Place): PlaceMatch =>
  ownMatch(place, { matchedName: placeCandidate(place).id, matchedOn: 'id' });

const namedMatch = ({ matchedName, matchedOn, place }: NamedPlace): PlaceMatch =>
  ownMatch(place, { matchedName, matchedOn });

const nodeMatches = (
  records: readonly LocationRecord[],
  matchedOn: 'id' | 'node_name',
): PlaceMatch[] =>
  records.map((record) => pointMatch(record, { matchedName: record.name, matchedOn }));

function idMatches(text: string): PlaceMatch[] {
  const points = OPERATOR_IDS.flatMap((market) => findPoint(text, market) ?? []);
  const regions = [findRegion(text) ?? [], ...subRegionsCoded(text)].flat();
  return [
    ...points.map((point): Place => ({ kind: 'point', point })),
    ...regions.map((region): Place => ({ kind: 'region', region })),
  ].map(idMatch);
}

/** Every place that a listed area or an ambiguous name takes in. */
const listedMatches = (
  matchedName: string,
  { price, region }: Pick<AmbiguousNameRow, 'price' | 'region'>,
): PlaceMatch[] =>
  placesWithIds([...new Set([...price, ...region])]).map((place) =>
    namedMatch({ matchedName, matchedOn: 'alias', place }),
  );

const areaMatches = (found: NamedArea | undefined): PlaceMatch[] =>
  found ? listedMatches(found.name, found.area) : [];

function nameMatches(text: string): PlaceMatch[] {
  const area = findNamedArea(text);
  const ambiguousName = area ? undefined : findAmbiguousName(text);
  return [
    ...areaMatches(area),
    ...(ambiguousName ? listedMatches(ambiguousName.text, ambiguousName) : []),
    ...[...pointsNamed(text), ...regionsNamed(text)].map(namedMatch),
  ];
}

/** `Finger Lakes, NY`, and `Northeast, TX` for Northeast Texas. */
const areaIn = ({ name, state }: NameInState): NamedArea | undefined =>
  state === 'outside'
    ? undefined
    : (findNamedArea(name, state) ?? findNamedArea(`${name} ${stateName(state)}`));

function stateMatches(text: string): PlaceMatch[] {
  const code = readState(text);
  if (code === undefined || code === 'outside') return [];
  const matched: Matched = { matchedName: stateName(code), matchedOn: 'county' };
  const own = stateSubRegion(code);
  return [
    ...(own ? pointsIn(own) : []).map((point) => pointMatch(point, matched)),
    ...(own ? [own] : []).map((region) => regionMatch(region, matched)),
    ...authoritiesIn(code).map((region) => regionMatch(region, matched)),
  ];
}

const matchedCity = ({ city, state }: CityRow): Matched => ({
  matchedName: `${city}, ${state}`,
  matchedOn: 'city',
});

const cityMatches = (rows: readonly CityRow[]): PlaceMatch[] =>
  rows.flatMap((row) =>
    row.candidates.map(({ authority, pointId, subRegion }) =>
      pointId === undefined
        ? regionMatch(regionOf(authority, subRegion), matchedCity(row))
        : pointMatch(pointOf(pointId), matchedCity(row)),
    ),
  );

/** The areas whose demand cities are in, where the zone that prices them isn't in one: ERCOT's. */
const cityAreaMatches = (rows: readonly CityRow[]): PlaceMatch[] =>
  rows.flatMap((row) =>
    row.candidates.flatMap(({ authority, pointId, subRegion }) => {
      const area = regionOf(authority, subRegion);
      const isShown = pointId === undefined || regionOfPoint(pointOf(pointId)).key === area.key;
      return isShown ? [] : [regionMatch(area, matchedCity(row))];
    }),
  );

const servedMatches = (served: readonly Served[], matched: Matched): PlaceMatch[] =>
  served.map(({ region, utilities }) => regionMatch(region, matched, utilities));

function localMatches(rows: readonly CountyRow[], state: string, matched: Matched): PlaceMatch[] {
  const { served, note } = readCounties(rows);
  const zone = localZone(served, state);
  const areas = servedMatches(served, matched);
  if (!zone) return areas;
  const region = withNote(zone, note);
  return [
    ...pointsIn(zone).map((point) => ({ ...pointMatch(point, matched), region })),
    regionMatch(region, matched),
    ...areas,
  ];
}

const countyMatches = (rows: readonly CountyRow[]): PlaceMatch[] =>
  rows.flatMap((row) =>
    localMatches([row], row.state, {
      matchedName: countyLabel(row),
      matchedOn: 'county',
    }),
  );

/** Towns that aren't among the cities, which have better answers of their own. */
const townMatches = (rows: readonly TownRow[]): PlaceMatch[] =>
  rows
    .filter(({ name, state }) => !citiesNamed(name).some((city) => city.state === state))
    .flatMap((town) => localMatches(town.counties, town.state, matchedTown(town)));

const utilityMatches = (rows: readonly UtilityRow[]): PlaceMatch[] =>
  readUtilities(rows).flatMap((served) =>
    servedMatches([served], { matchedName: list(served.utilities), matchedOn: 'utility' }),
  );

const sortById = (matches: PlaceMatch[]): PlaceMatch[] =>
  matches.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

/** What passes the filter, each place once. */
function keep(
  matches: readonly PlaceMatch[],
  market: OperatorId | undefined,
  types: Filter['types'],
): PlaceMatch[] {
  const kept: PlaceMatch[] = [];
  const seen = new Set<string>();
  for (const match of matches) {
    if (market !== undefined && match.market !== market) continue;
    if (types && !(match.type && types.includes(match.type))) continue;
    // One authority serves many places of a name, and each of those is a match of its own.
    const isOfPlace = match.type === undefined && ['city', 'county'].includes(match.matchedOn);
    const key = isOfPlace ? `${match.id}|${match.matchedName}` : match.id;
    if (seen.has(key)) continue;
    seen.add(key).add(match.id);
    kept.push(match);
  }
  return kept;
}

export function createPlaceSearch({
  nodes,
  pointFor,
  read,
}: PlaceSearchDeps): PlaceResolver['search'] {
  async function find(
    { name, prefix }: Pick<Reading, 'name' | 'prefix'>,
    { market, types }: Filter,
    call: CallScope,
  ): Promise<Found> {
    const exact = prefix === undefined ? undefined : placeWithId(`${prefix}:${name}`);
    // `West Virginia` is a state, not `West` in Virginia.
    const split = readState(name) === undefined ? splitState(name) : undefined;
    const inCounty = readTownInCounty(name);
    const inState = split && split.state !== 'outside' && !inCounty ? split : undefined;
    // `Victor, IA` isn't Victoria.
    const isOneName = !split?.hasComma;
    const isId = looksLikeId(name);
    const {
      exact: ids,
      notChecked,
      worded,
    } = await nodes.find(
      { id: name, words: isId ? name : (inState?.name ?? name) },
      market ? [market] : OPERATOR_IDS,
      call,
    );
    // `Lincoln, NE` has no nodes in New England.
    const markets = inState && !isId ? marketsIn(inState.state) : undefined;
    const served = worded.filter((record) => markets?.has(record.market) ?? true);
    const { inside, named } = utilitiesNamed(name);
    const priced = pointFor(name, market);
    const cities = [
      ...(inCounty?.city ? [inCounty.city] : []),
      ...(inState ? citiesNamed(inState.name).filter(({ state }) => state === inState.state) : []),
      ...(isOneName ? citiesNamed(name) : []),
    ];
    const { borders = [], own = [] } = Object.groupBy(
      [...idMatches(name), ...nodeMatches(ids, 'id')],
      ({ type }) => (type === 'interface' ? 'borders' : 'own'),
    );
    const steps = [
      exact ? [idMatch(exact)] : [],
      // `PJM` before `NYISO:PJM`, New York's border with it.
      own,
      borders,
      // `Dairyland Power Company` is listed as Dairyland Power.
      [name, withoutCompany(name) ?? []].flat().flatMap(nameMatches),
      stateMatches(name),
      cityMatches(cities),
      // `Sherman, TX` before Sherman County.
      townMatches([
        ...(inCounty?.town ? [inCounty.town] : []),
        ...(inState ? townsNamed(inState.name, inState.state) : []),
      ]),
      countyMatches([
        ...(inCounty ? [inCounty.county] : []),
        ...(inState ? countiesNamed(inState.name, inState.state) : []),
        ...(isOneName ? countiesNamed(name) : []),
      ]),
      areaMatches(inState && areaIn(inState)),
      // `NV Energy` names an area, and CAISO's load point for it has another name.
      priced ? [pointMatch(priced.point, priced.matched)] : [],
      // `Houston hub` before the Houstons of other states.
      nodeMatches(
        served.filter(({ type }) => type !== 'node'),
        'node_name',
      ),
      cityAreaMatches(cities),
      townMatches(isOneName ? townsNamed(name) : []),
      utilityMatches([...named, ...inside]),
      nodeMatches(served, 'node_name'),
    ];
    return { matches: keep(steps.flatMap(sortById), market, types), notChecked };
  }

  return async (typed, filter, call) => {
    const tidy = tidyText(typed);
    const aggregate = aggregateId(tidy);
    if (aggregate) {
      const matched = regionMatch(aggregate, {
        matchedName: tidy,
        matchedOn: tidy.toUpperCase() === aggregate.key ? 'id' : 'alias',
      });
      return { matches: keep([matched], filter.market, filter.types), notChecked: [] };
    }
    const { market, name, prefix, text } = read(tidy);
    if (isTooShort(text)) return { matches: [], notChecked: [] };
    const found = await find(
      { name, ...(prefix !== undefined && { prefix }) },
      { ...(market !== undefined && { market }), ...filter },
      call,
    );
    if (!prefix && !market && !filter.market && !filter.types) {
      const area = aggregateNamed(name);
      if (area) {
        const extra = regionMatch(area, { matchedName: name, matchedOn: 'alias' });
        const first = ['FLA', 'TEN', 'NW', 'MIDW', 'CAR', 'SE', 'SW'].includes(area.authority);
        return { ...found, matches: first ? [extra, ...found.matches] : [...found.matches, extra] };
      }
    }
    // `SPP South Hub Gen` can be all of a node's name.
    if (prefix !== undefined || market === undefined) return found;
    const full = pointsByName.get(compactName(text));
    if (full) {
      const matches = keep(
        [...nodeMatches(full, 'node_name'), ...found.matches],
        filter.market,
        filter.types,
      );
      if (matches.length > 0) return { ...found, matches };
    }
    return found.matches.length > 0 ? found : find({ name: text }, filter, call);
  };
}
