/**
 * @fileoverview Turns a caller's text into a trading point or a grid region. Bundled tables answer
 * first and without waiting; only a price for a name that could be a node's reads the operators' node
 * lists. A name with several real matches returns them all.
 * @module services/places/resolver
 */

import type { CallScope, LocationRecord, OperatorId } from '@/services/grid/types.js';
import { OPERATOR_IDS, parseOperatorId } from '@/services/operators/operator-ids.js';
import type { OperatorRegistry } from '@/services/operators/registry.js';
import {
  authorityNote,
  citiesNamed,
  countiesIn,
  countiesNamed,
  countyLabel,
  findAmbiguousName,
  findNamedArea,
  findPoint,
  findRegion,
  hubBeside,
  idForm,
  isCountry,
  isLocalUtility,
  isOutsideCity,
  isUtilityInFull,
  looksLikeId,
  marketOfShape,
  marketRegion,
  type NamedArea,
  type NamedPlace,
  type NameInState,
  ownHubFirst,
  type Place,
  placeWithId,
  pointOf,
  pointRegionNote,
  pointsIn,
  pointsNamed,
  pointsOfMarket,
  pointText,
  readCountyName,
  readPart,
  readState,
  regionOf,
  regionsNamed,
  regionText,
  splitPrefix,
  splitState,
  stateName,
  stateSubRegion,
  subRegionsCoded,
  townLabel,
  townsNamed,
  utilitiesNamed,
  withoutCountry,
  withoutExtras,
  withoutThe,
} from './bundled-places.js';
import { createNodeIndex } from './node-index.js';
import { compactName } from './normalize.js';
import type {
  Candidate,
  CityCandidate,
  CityRow,
  CountyRow,
  Matched,
  NotFoundWhy,
  PlaceMatch,
  PlaceResolver,
  RegionMatch,
  Resolution,
  TownRow,
  UtilityRow,
} from './types.js';

export interface PlaceResolverDeps {
  /** Location lists are read through it. A market with no entry has prices this server can't give. */
  readonly operators: OperatorRegistry;
}

type Want = 'price' | 'region';

const MAX_CANDIDATES = 50;
const MIN_LENGTH = 2;
const PICK_ONE = 'Call again with the id of one candidate in place of this text.';

const WORD_LIST = new Intl.ListFormat('en');
const list = (items: Iterable<string>): string => WORD_LIST.format(items);

const sentences = (...parts: (string | undefined)[]): string =>
  parts.filter((part) => part !== undefined).join(' ');

function toRecord({ id, market, marketTypes, name, type }: LocationRecord): LocationRecord {
  return { id, market, marketTypes, name, type };
}

const regionName = ({ name, subRegionName }: RegionMatch): string =>
  subRegionName === undefined ? name : `${name}, ${subRegionName}`;

/** A region with one more thing to know about it. */
function withNote(region: RegionMatch, note: string | undefined): RegionMatch {
  if (note === undefined) return region;
  return { ...region, note: region.note === undefined ? note : `${region.note} ${note}` };
}

/** An answer that a location list might have changed, had it loaded. */
function withUnchecked(answer: Resolution, note: string | undefined): Resolution {
  if (note === undefined) return answer;
  switch (answer.kind) {
    case 'ambiguous':
    case 'not_found':
      return { ...answer, guidance: sentences(answer.guidance, note) };
    case 'point':
      return { ...answer, note: sentences(answer.note, note) };
    case 'no_market':
    case 'price_not_covered':
    case 'region':
      return { ...answer, region: withNote(answer.region, note) };
  }
}

function pointCandidate(point: LocationRecord): Candidate {
  return { id: pointText(point), market: point.market, name: point.name, type: point.type };
}

/** A town, for a caller who didn't give its state. */
function townCandidate(town: TownRow): Candidate {
  const markets = new Set(readCounties(town.counties).served.map(({ region }) => region.market));
  const [market] = markets;
  const label = townLabel(town);
  return {
    id: label,
    name: label,
    type: 'region',
    ...(markets.size === 1 && market !== undefined && { market }),
  };
}

function regionCandidate(region: RegionMatch, utilities: readonly string[] = []): Candidate {
  return {
    id: regionText(region),
    name: regionName(region),
    type: 'region',
    ...(region.market !== undefined && { market: region.market }),
    ...(utilities.length > 0 && { utilities }),
  };
}

const placeCandidate = (place: Place): Candidate =>
  place.kind === 'point' ? pointCandidate(place.point) : regionCandidate(place.region);

/** The area a place is, or is in. */
const regionOfPlace = (place: Place): RegionMatch =>
  place.kind === 'point' ? regionOfPoint(place.point) : place.region;

/** Whether an area has no hub or zone, in this server's markets or in any other. */
const isUnpriced = (place: Place): boolean =>
  place.kind === 'region' && pointsIn(place.region).length === 0;

/** The area a location is in. A node's list doesn't say, so it gets its market's main authority. */
function regionOfPoint(point: LocationRecord): RegionMatch {
  const bundled = findPoint(point.id, point.market);
  return bundled ? regionOf(bundled.authority, bundled.subRegion) : marketRegion(point.market);
}

/** These lists also have nodes in other authorities' areas, and don't say which. */
const LISTS_ACROSS_AREAS: ReadonlySet<OperatorId> = new Set(['CAISO', 'SPP']);

/** The area to show beside a search match, when it is known. */
function knownRegionOf(point: LocationRecord): RegionMatch | undefined {
  const isUnsure =
    LISTS_ACROSS_AREAS.has(point.market) && findPoint(point.id, point.market) === undefined;
  return isUnsure ? undefined : regionOfPoint(point);
}

function ambiguous(candidates: readonly Candidate[], guidance: string): Resolution {
  const distinct = [...new Map(candidates.map((candidate) => [candidate.id, candidate])).values()];
  return {
    kind: 'ambiguous',
    candidates: distinct.slice(0, MAX_CANDIDATES),
    total: distinct.length,
    guidance,
  };
}

function notFound(why: NotFoundWhy, guidance: string): Resolution {
  return { kind: 'not_found', why, guidance };
}

const tooShort = (): Resolution => notFound('too_short', 'Give at least two letters or digits.');

function noMatch(want: Want, more?: string): Resolution {
  const guidance =
    want === 'price'
      ? 'No hub, zone, city, county, or node matches this name. Call usgrid_find_locations with a shorter name, or usgrid_list_reference with topic "trading_points".'
      : 'No region, city, or county matches this name. Call usgrid_find_locations with a shorter name, or usgrid_list_reference with topic "regions".';
  return notFound('no_match', sentences(guidance, more));
}

/** `East Tennessee`, or `Western US`: a part of something that no listed area is. */
function explainPart(text: string): Resolution | undefined {
  const split = splitState(text);
  if (split) {
    if (split.hasComma || split.state === 'outside') return;
    const part = readPart(split.name);
    const state = stateName(split.state);
    if (part === undefined) return;
    const [town] = townsNamed(split.name, split.state);
    return notFound(
      'no_bounds',
      sentences(
        `${part} ${state} is a part of ${state} with no bounds of its own here. Send a city or county in it with the state, or "${state}" for all of it.`,
        town && `For the town, send "${townLabel(town)}".`,
      ),
    );
  }
  const local = withoutCountry(text);
  if (local === text || findNamedArea(local) || readPart(local) === undefined) return;
  return notFound(
    'no_bounds',
    'There is no figure for this part of the country. Ask for regions in it, such as "Pacific Northwest", "PJM", and "Texas". usgrid_list_reference with topic "regions" lists them all.',
  );
}

const uncheckedNote = (markets: readonly OperatorId[]): string | undefined =>
  markets.length === 0
    ? undefined
    : `The location list of ${list(markets)} couldn't be loaded, so nodes there weren't checked.`;

/** A state's authorities, the one in most counties first, and utilities on no covered system. */
function authoritiesIn(state: string): RegionMatch[] {
  const counted = new Map<string, number>();
  for (const { authorities } of countiesIn(state)) {
    for (const { authority } of authorities) {
      counted.set(authority, (counted.get(authority) ?? 0) + 1);
    }
  }
  return [...counted]
    .sort(([a, countA], [b, countB]) => countB - countA || (a < b ? -1 : 1))
    .flatMap(([authority]) => findRegion(authority) ?? []);
}

/** The markets with nodes in a state. CAISO's list has those of the western authorities. */
function marketsIn(state: string): ReadonlySet<OperatorId> {
  const authorities = authoritiesIn(state);
  return new Set([
    ...authorities.flatMap(({ market }) => market ?? []),
    ...authorities.flatMap(pointsIn).map(({ market }) => market),
  ]);
}

interface Served {
  region: RegionMatch;
  utilities: readonly string[];
}

/** The covered authorities of some counties, and a note on parts on another country's system. */
function readCounties(rows: readonly CountyRow[]): { note?: string; served: Served[] } {
  const served = new Map<string, { region: RegionMatch; utilities: Set<string> }>();
  const notes: string[] = [];
  for (const row of rows) {
    const outside = new Set<string>();
    for (const { authority, utilities } of row.authorities) {
      const region = findRegion(authority);
      const known = served.get(authority)?.utilities ?? (region ? new Set<string>() : outside);
      for (const utility of utilities) known.add(utility);
      if (region) served.set(authority, { region, utilities: known });
    }
    if (outside.size > 0) {
      notes.push(
        `Part of ${countyLabel(row)} is on New Brunswick's system, which isn't covered: customers there of ${list(outside)}.`,
      );
    }
  }
  return {
    served: Array.from(served.values(), ({ region, utilities }) => ({
      region,
      utilities: [...utilities],
    })),
    ...(notes.length > 0 && { note: notes.join(' ') }),
  };
}

/** The counties a town is in: `Summit County`, or `Collin, Dallas, and Rockwall Counties`. */
function countiesOf({ counties }: TownRow): string {
  const labels = counties.map((row) => countyLabel(row).split(',')[0] ?? '');
  const isOneKind = labels.length > 1 && labels.every((label) => label.endsWith(' County'));
  return isOneKind
    ? `${list(labels.map((label) => label.replace(/ County$/, '')))} Counties`
    : list(labels);
}

/** `Akron, OH (Summit County)`: the answer rests on the county, so it is named. */
const matchedTown = (town: TownRow): Matched => ({
  matchedName: `${townLabel(town)} (${countiesOf(town)})`,
  matchedOn: 'city',
});

/** The authorities of some utilities, each with those of them it has. */
function readUtilities(rows: readonly UtilityRow[]): Served[] {
  const byAuthority = new Map<string, string[]>();
  for (const { authorities, name } of rows) {
    for (const authority of authorities) {
      byAuthority.set(authority, [...(byAuthority.get(authority) ?? []), name]);
    }
  }
  return [...byAuthority].flatMap(([authority, utilities]) => {
    const region = findRegion(authority);
    return region ? [{ region, utilities }] : [];
  });
}

const outsideLower48 = (): Resolution =>
  notFound(
    'outside_lower_48',
    'Alaska, Hawaii, US territories, Canada, and Mexico are not covered.',
  );

const ZIP_CODE = /^\s*\d{5}(?:-\d{4})?\s*$/;
/** Two numbers, each with or without a sign, a degree mark, or a compass letter. */
const COORDINATES =
  /^\s*\(?\s*[-−+]?\d{1,3}(?:\.\d+)?\s*°?\s*[NS]?[\s,;]+[-−+]?\d{1,3}(?:\.\d+)?\s*°?\s*[EW]?\s*\)?\s*$/i;

/** Why a text that matched nothing couldn't have, when that is known. */
function explainMiss(text: string): Resolution | undefined {
  if (ZIP_CODE.test(text) || COORDINATES.test(text)) {
    return notFound(
      'not_a_name',
      'ZIP codes and coordinates can\'t be looked up. Send a city or county with its state, such as "Seattle, WA" or "King County, WA".',
    );
  }
  const split = splitState(text);
  const county = readCountyName(split?.name ?? text);
  if (county?.name === '') {
    return notFound(
      'county_needs_name',
      'Counties need a name and a state, such as "Cook County, IL".',
    );
  }
  if (split?.state === 'outside' || readState(text) === 'outside') {
    return outsideLower48();
  }
  // Before the utilities, one of which is New Mexico's.
  if (isOutsideCity(text) && townsNamed(text).length === 0) return outsideLower48();
  if (!split) return;
  if (county) {
    const [first, ...others] = countiesNamed(split.name);
    if (!first) return;
    const states = [first, ...others].map((row) => row.state);
    const [label = ''] = countyLabel(first).split(',');
    return notFound(
      'state_mismatch',
      `${label} is in ${list(states)}, not ${split.state}. Use one of those.`,
    );
  }
  const [city] = citiesNamed(split.name);
  const towns = townsNamed(split.name);
  const name = city?.city ?? towns[0]?.name;
  if (name === undefined) return;
  const states = new Set([...citiesNamed(split.name), ...towns].map(({ state }) => state));
  return notFound(
    'state_mismatch',
    `${name} is in ${list([...states].sort())}, not ${split.state}. Use one of those, or add "County" to search counties.`,
  );
}

export function createPlaceResolver({ operators }: PlaceResolverDeps): PlaceResolver {
  const nodes = createNodeIndex(operators);

  const isUncovered = (market: OperatorId | undefined): market is OperatorId =>
    market !== undefined && !operators.has(market);

  // ---- What a place answers ----

  function answerPoint(
    point: LocationRecord,
    matched: Matched,
    {
      alternates = [],
      note,
      region = regionOfPoint(point),
    }: { alternates?: readonly Candidate[]; note?: string | undefined; region?: RegionMatch } = {},
  ): Resolution {
    if (isUncovered(point.market)) {
      return { kind: 'price_not_covered', market: point.market, region, ...matched };
    }
    return {
      kind: 'point',
      point: toRecord(point),
      region,
      alternates,
      ...matched,
      ...(note !== undefined && { note }),
    };
  }

  /** Several places, or `price_not_covered` when none of them has a price this server gives. */
  function answerSeveral(
    candidates: readonly Candidate[],
    want: Want,
    { guidance, matched, region }: { guidance: string; matched: Matched; region: RegionMatch },
  ): Resolution {
    const market = candidates[0]?.market;
    if (
      want === 'price' &&
      isUncovered(market) &&
      candidates.every((candidate) => isUncovered(candidate.market))
    ) {
      return { kind: 'price_not_covered', market, region, ...matched };
    }
    return ambiguous(candidates, guidance);
  }

  /**
   * An area asked for a price gives its trading point, if it has exactly one. `state` is where the
   * place that was asked for is.
   */
  function answerRegion(
    region: RegionMatch,
    matched: Matched,
    want: Want,
    {
      note,
      state,
      utilities = [],
    }: {
      note?: string | undefined;
      state?: string | undefined;
      utilities?: readonly string[];
    } = {},
  ): Resolution {
    if (want === 'region') {
      return { kind: 'region', region, ...matched, ...(utilities.length > 0 && { utilities }) };
    }
    const { note: hubNote, points } = ownHubFirst(pointsIn(region), state);
    const [point] = points;
    if (!point) {
      return isUncovered(region.market)
        ? { kind: 'price_not_covered', market: region.market, region, ...matched }
        : { kind: 'no_market', region, ...matched };
    }
    if (points.length === 1) {
      const hub = hubBeside(point.id);
      return answerPoint(point, matched, {
        alternates: hub ? [pointCandidate(hub)] : [],
        note,
        region,
      });
    }
    return answerSeveral(points.map(pointCandidate), want, {
      guidance: sentences(
        `${regionName(region)} has several hubs and zones.`,
        region.note,
        hubNote,
        PICK_ONE,
      ),
      matched,
      region,
    });
  }

  /** `note` is about the text, and comes before what there is to know about the place. */
  function answerPlace(place: Place, matched: Matched, want: Want, note?: string): Resolution {
    if (place.kind === 'region') {
      const region = withNote(withNote(place.region, note), authorityNote(place.region));
      return answerRegion(region, matched, want, { note });
    }
    const { point } = place;
    const region = withNote(regionOfPoint(point), note);
    if (want === 'region') {
      return answerRegion(withNote(region, pointRegionNote(point)), matched, want);
    }
    const hub = matched.matchedOn === 'id' ? undefined : hubBeside(point.id);
    return answerPoint(point, matched, {
      alternates: hub ? [pointCandidate(hub)] : [],
      note,
      region: isUncovered(point.market) ? region : regionOfPoint(point),
    });
  }

  // ---- The steps over bundled tables ----

  /** What to send for a town that has the name of an area: `Southeast, NY`, or `Western, NY`. */
  function townBeside(text: string): string | undefined {
    const split = splitState(text);
    const [first, ...others] = [
      ...townsNamed(withoutThe(text)),
      ...(split && split.state !== 'outside' ? townsNamed(split.name, split.state) : []),
    ];
    if (!first) return;
    return others.length === 0
      ? `For the town, send "${townLabel(first)}".`
      : `Towns have this name too. Add the state, such as "${townLabel(first)}".`;
  }

  /** One candidate answers, with a note on what the text was taken for. Several go to the caller. */
  function answerArea(
    { area, name }: NamedArea,
    want: Want,
    town: string | undefined,
  ): Resolution | undefined {
    const matched: Matched = { matchedName: name, matchedOn: 'alias' };
    const places = area[want].flatMap((id) => placeWithId(id) ?? []);
    const [first, ...others] = places;
    if (!first) return;
    if (others.length === 0) {
      const taken = first.kind === 'point' ? first.point.name : regionName(first.region);
      return answerPlace(
        first,
        matched,
        want,
        sentences(`"${name}" was taken for ${taken}.`, area.note, town),
      );
    }
    const candidates = places.map(placeCandidate);
    const region = regionOfPlace(first);
    if (want === 'price' && places.every(isUnpriced)) {
      const names = list(candidates.map(({ id }) => id));
      const note = `"${name}" takes in ${names}, and none of them has a market price.`;
      return { kind: 'no_market', region: withNote(region, note), ...matched };
    }
    const listed = new Set(candidates.map(({ id }) => id));
    const unpriced = area.region
      .flatMap((id) => placeWithId(id) ?? [])
      .filter(isUnpriced)
      .map((place) => placeCandidate(place).id)
      .filter((id) => !listed.has(id));
    const guidance = sentences(
      `"${name}" takes in several ${want === 'price' ? 'hubs and zones' : 'regions'}.`,
      area.note,
      want === 'price' && unpriced.length > 0
        ? `The parts served by ${list(unpriced)} have no market price.`
        : undefined,
      town,
      PICK_ONE,
    );
    return answerSeveral(candidates, want, { guidance, matched, region });
  }

  function byNamedArea(text: string, want: Want): Resolution | undefined {
    const found = findNamedArea(text);
    return found && answerArea(found, want, townBeside(text));
  }

  function byAmbiguousName(text: string, want: Want): Resolution | undefined {
    const row = findAmbiguousName(text);
    if (!row) return;
    const places = row[want].flatMap((id) => placeWithId(id) ?? []);
    return ambiguous(places.map(placeCandidate), `"${row.text}" has several meanings. ${PICK_ONE}`);
  }

  function byState(text: string, want: Want): Resolution | undefined {
    const code = readState(text);
    if (code === undefined || code === 'outside') return;
    const matchedName = stateName(code);
    // California, New York, and Texas are also what people call a whole market.
    const [market] = regionsNamed(matchedName);
    if (market) return answerPlace(market.place, { matchedName, matchedOn: 'alias' }, want);
    const own = stateSubRegion(code);
    if (own && want === 'price') {
      return answerRegion(own, { matchedName, matchedOn: 'alias' }, want);
    }

    const regions = authoritiesIn(code);
    const [main, ...others] = regions;
    if (!main) return;
    const matched: Matched = { matchedName, matchedOn: 'county' };
    if (others.length === 0) {
      const isPartOutside = countiesIn(code).some((row) => readCounties([row]).note !== undefined);
      const alone = own && `${matchedName} alone is ${regionText(own)}.`;
      const outside = isPartOutside
        ? `Part of ${matchedName} is on New Brunswick's system, which isn't covered.`
        : undefined;
      return answerRegion(withNote(withNote(main, alone), outside), matched, want);
    }
    const city = citiesNamed(matchedName)[0];
    const cityHint = city && `For the city, send "${city.city}, ${city.state}".`;
    const guide = (...more: (string | undefined)[]) =>
      sentences(`Several authorities serve ${matchedName}.`, ...more, cityHint, PICK_ONE);
    if (want === 'region')
      return ambiguous(
        regions.map((r) => regionCandidate(r)),
        guide(),
      );

    const unpriced = regions.filter((region) => pointsIn(region).length === 0);
    if (unpriced.length === regions.length) {
      const names = list(others.map(regionText));
      const note = `${matchedName} is also served by ${names}, with no market price either.`;
      return answerRegion(withNote(main, note), matched, want);
    }
    const note =
      unpriced.length === 0
        ? undefined
        : `The parts served by ${list(unpriced.map(regionText))} have no market price.`;
    const { note: hubNote, points } = ownHubFirst(regions.flatMap(pointsIn), code);
    return answerSeveral(points.map(pointCandidate), want, {
      guidance: guide(note, hubNote),
      matched,
      region: withNote(main, note),
    });
  }

  function byId(text: string, want: Want): Resolution | undefined {
    const point = findPoint(text);
    const region = findRegion(text);
    const place: Place | undefined =
      point && (want === 'price' || !region)
        ? { kind: 'point', point }
        : region && { kind: 'region', region };
    if (!place) return;
    const matchedName = placeCandidate(place).id;
    return answerPlace(place, { matchedName, matchedOn: 'id' }, want);
  }

  function byAlias(text: string, want: Want): Resolution | undefined {
    const market = parseOperatorId(text);
    if (market && want === 'price') {
      // SPP runs two authorities, so its name covers more points than either code.
      const region = marketRegion(market);
      const points = pointsOfMarket(market);
      if (points.length > 0) {
        return answerSeveral(points.map(pointCandidate), want, {
          guidance: `${market} has several hubs and zones. ${PICK_ONE}`,
          matched: { matchedName: market, matchedOn: 'alias' },
          region,
        });
      }
    }
    const lookups = [pointsNamed, regionsNamed];
    if (want === 'region') lookups.reverse();
    for (const lookup of lookups) {
      const [first, ...others] = lookup(text);
      if (!first) continue;
      const { matchedName, place } = first;
      return others.length === 0
        ? answerPlace(place, { matchedName, matchedOn: 'alias' }, want)
        : ambiguous(
            [first, ...others].map((named) => placeCandidate(named.place)),
            PICK_ONE,
          );
    }
    return;
  }

  /** What one of a city's utilities offers as a candidate. */
  function cityCandidate({ authority, pointId, subRegion }: CityCandidate, want: Want): Candidate {
    const region = regionOf(authority, subRegion);
    if (want === 'region') return regionCandidate(region);
    if (pointId !== undefined) return pointCandidate(pointOf(pointId));
    const [point, ...others] = pointsIn(region);
    return point && others.length === 0 ? pointCandidate(point) : regionCandidate(region);
  }

  function answerCity({ candidates, city, state }: CityRow, want: Want): Resolution | undefined {
    const matchedName = `${city}, ${state}`;
    const matched: Matched = { matchedName, matchedOn: 'city' };
    const [only, ...others] = candidates;
    if (!only) return;
    const region = regionOf(only.authority, only.subRegion);
    if (others.length > 0) {
      const choices = candidates.map((candidate) => cityCandidate(candidate, want));
      const guidance = `Several utilities serve ${matchedName}. ${PICK_ONE}`;
      return answerSeveral(choices, want, { guidance, matched, region });
    }
    if (want === 'region') return answerRegion(region, matched, want);
    if (only.pointId !== undefined) {
      const alternates = only.hubId === undefined ? [] : [pointCandidate(pointOf(only.hubId))];
      return answerPoint(pointOf(only.pointId), matched, { alternates, region });
    }
    const points = pointsIn(region);
    const [point] = points;
    if (points.length <= 1) {
      const isOwn = region.subRegion !== undefined && point?.subRegion === region.subRegion;
      const note = isOwn
        ? undefined
        : `${matchedName} has no price zone of its own. This is the only price point in ${region.name}.`;
      return answerRegion(region, matched, want, { note });
    }
    const hubs = points.filter((candidate) => candidate.type === 'hub');
    const own = ownHubFirst(hubs.length > 0 ? hubs : points, state);
    return answerSeveral(own.points.map(pointCandidate), want, {
      guidance: sentences(
        `No single price point represents ${matchedName}. These are the hubs of ${region.name}.`,
        own.note,
        PICK_ONE,
      ),
      matched,
      region,
    });
  }

  function byCity(name: string, want: Want, state?: string): Resolution | undefined {
    const rows = citiesNamed(name).filter((row) => state === undefined || row.state === state);
    const [first, ...others] = rows;
    if (!first) return;
    const listed = new Set(rows.map((row) => row.state));
    // `sameNameIn` is about the city's own name. `Brooklyn` isn't one of New York's.
    const isOwnName = (row: CityRow) => compactName(row.city) === compactName(name);
    const elsewhere =
      state === undefined
        ? new Set(rows.filter(isOwnName).flatMap((row) => row.sameNameIn)).difference(listed)
        : new Set<string>();
    if (others.length === 0 && elsewhere.size === 0) return answerCity(first, want);
    const towns = [...elsewhere].flatMap((code) => townsNamed(first.city, code));
    const states = [...listed, ...towns.map((town) => town.state)];
    return ambiguous(
      [
        ...rows.flatMap((row) => row.candidates.map((candidate) => cityCandidate(candidate, want))),
        ...towns.map(townCandidate),
      ],
      `These candidates are for ${first.city} in ${list(states)}. Add the state, such as "${first.city}, ${first.state}", or call again with the id of one candidate.`,
    );
  }

  /** One authority answers. Several are candidates, and `why` begins their guidance. */
  function answerServed(
    { note, served }: { note?: string; served: readonly Served[] },
    matched: Matched,
    want: Want,
    why: string,
    state?: string,
  ): Resolution | undefined {
    const [only, ...others] = served;
    if (!only) return;
    const region = withNote(only.region, note);
    if (others.length === 0) {
      return answerRegion(region, matched, want, { state, utilities: only.utilities });
    }
    return answerSeveral(
      served.map((entry) => regionCandidate(entry.region, entry.utilities)),
      want,
      { guidance: sentences(why, note), matched, region },
    );
  }

  const BILL_SETTLES =
    'The utility on an electricity bill there settles which: call again with the id of the candidate that lists it.';

  function answerCounty(row: CountyRow, want: Want): Resolution | undefined {
    const label = countyLabel(row);
    const matched: Matched = { matchedName: label, matchedOn: 'county' };
    const why = `Several authorities serve ${label}. ${BILL_SETTLES}`;
    return answerServed(readCounties([row]), matched, want, why, row.state);
  }

  function answerTown(town: TownRow, want: Want): Resolution | undefined {
    const why = `${townLabel(town)} is in ${countiesOf(town)}, which several authorities serve. ${BILL_SETTLES}`;
    return answerServed(readCounties(town.counties), matchedTown(town), want, why, town.state);
  }

  function byTown(name: string, want: Want, state?: string): Resolution | undefined {
    const [first, ...others] = townsNamed(name, state);
    if (!first) return;
    if (others.length === 0) return answerTown(first, want);
    return ambiguous(
      [first, ...others].map(townCandidate),
      `${others.length + 1} states have a town called ${first.name}. Add the state, such as "${townLabel(first)}", or call again with the id of one candidate.`,
    );
  }

  function byUtility(rows: readonly UtilityRow[], want: Want): Resolution | undefined {
    const names = list(rows.map(({ name }) => name));
    return answerServed(
      { served: readUtilities(rows) },
      { matchedName: names, matchedOn: 'utility' },
      want,
      `These utilities are in several authorities. ${PICK_ONE}`,
    );
  }

  function byCounty(text: string, want: Want, state?: string): Resolution | undefined {
    const [first, ...others] = countiesNamed(text, state);
    if (!first) return;
    if (others.length === 0) return answerCounty(first, want);
    const labels = [first, ...others].map(countyLabel);
    return ambiguous(
      labels.map((label) => ({ id: label, name: label, type: 'region' })),
      `Several states have this county. Add the state, such as "${labels[0]}", or call again with the id of one candidate.`,
    );
  }

  function byPlaceInState({ name, state }: NameInState, want: Want): Resolution | undefined {
    if (state === 'outside') return;
    // A town before a county: `Sherman, TX` isn't in Sherman County.
    const place =
      byCity(name, want, state) ?? byTown(name, want, state) ?? byCounty(name, want, state);
    if (place) return place;
    const area = findNamedArea(name, state) ?? findNamedArea(`${name} ${stateName(state)}`);
    return area && answerArea(area, want, undefined);
  }

  /** `the Twin Cities`. Only listed names, since `The Dalles` is a town and `Dalles` is none. */
  function byNameAfterThe(text: string, want: Want): Resolution | undefined {
    const name = withoutThe(text);
    return name === text ? undefined : (byAlias(name, want) ?? byCity(name, want));
  }

  /** The first step that matches wins. */
  function resolveBundled(text: string, want: Want): Resolution | undefined {
    const known = byNamedArea(text, want) ?? byAmbiguousName(text, want) ?? byState(text, want);
    if (known) return known;
    const split = splitState(text);
    // `West, Texas` is a town, and `West Texas` a zone.
    const inState = split?.hasComma ? byPlaceInState(split, want) : undefined;
    if (inState) return inState;
    return (
      byId(text, want) ??
      byAlias(text, want) ??
      // `Central Louisiana` isn't the town of Central, and `Central LA` can be.
      (split?.isInFull ? explainPart(text) : undefined) ??
      // With its state before without: run together, `Victor IA` is Victoria.
      (split && byPlaceInState(split, want)) ??
      byCity(text, want) ??
      byCounty(text, want) ??
      // `Cook Co.` is in Colorado only if Colorado has one.
      (split && /\sco\.\s*$/i.test(text) ? byCounty(`${split.name} county`, want) : undefined) ??
      byNameAfterThe(text, want)
    );
  }

  /** Towns with no state given, and utilities. Beside a town, not the utility it runs itself. */
  function looseMatches(text: string): { towns: readonly TownRow[]; utilities: UtilityRow[] } {
    const towns = townsNamed(text);
    const utilities = utilitiesNamed(text).filter(
      (row) => towns.length === 0 || !isLocalUtility(row),
    );
    return { towns, utilities };
  }

  const looseCandidates = ({ towns, utilities }: ReturnType<typeof looseMatches>): Candidate[] => [
    ...readUtilities(utilities).map((entry) => regionCandidate(entry.region, entry.utilities)),
    ...towns.map(townCandidate),
  ];

  /** A node can have the name of a town or utility, so for a price the lists are asked first. */
  function resolveLoose(text: string, want: Want): Resolution | undefined {
    const matches = looseMatches(text);
    if (matches.utilities.length === 0) return byTown(text, want);
    if (matches.towns.length === 0) return byUtility(matches.utilities, want);
    return ambiguous(
      looseCandidates(matches),
      `This is the name of a utility and of a town. ${PICK_ONE}`,
    );
  }

  /** `NYISO Zone J`: a market in front without its colon, and a name that means something in it. */
  function byMarketWord(text: string, want: Want): Resolution | undefined {
    const words = text.trim().split(/\s+/);
    for (let count = Math.min(3, words.length - 1); count > 0; count--) {
      const market = parseOperatorId(words.slice(0, count).join(' '));
      if (market) return resolveInMarket(words.slice(count).join(' '), market, want).answer;
    }
    return;
  }

  // ---- Nodes ----

  /** An ID no list has. The operator may still know it, and answers with nothing if not. */
  function passOn(text: string, market: OperatorId, unchecked?: string): Resolution {
    const id = idForm(text);
    const point: LocationRecord = {
      id,
      market,
      marketTypes: ['real_time', 'day_ahead'],
      name: id,
      type: 'node',
    };
    const note = unchecked ?? `${market}'s location list has no such id.`;
    return answerPoint(point, { matchedName: id, matchedOn: 'id' }, { note });
  }

  /** `prefix` is the market the caller named: then a border point counts as its ID. */
  async function byNode(
    text: string,
    { markets, prefix }: { markets: readonly OperatorId[]; prefix?: OperatorId },
    call: CallScope,
  ): Promise<{ answer?: Resolution; unchecked?: string }> {
    const matches = looseMatches(text);
    const isNamed = matches.towns.length > 0 || matches.utilities.length > 0;
    // A state sets nodes apart by their market, unless it belongs to a name: `Duke Energy Indiana`.
    const split = looksLikeId(text) || isNamed ? undefined : splitState(text);
    const served = split && split.state !== 'outside' ? marketsIn(split.state) : undefined;
    const hits = await nodes.find(
      { id: text, words: split?.name ?? text },
      markets.filter((market) => served?.has(market) ?? true),
      call,
    );
    const note = uncheckedNote(hits.notChecked);
    const unchecked = note === undefined ? {} : { unchecked: note };
    const [only, ...others] = hits.exact;
    // `MHEB` is Manitoba's border with MISO and with SPP, so neither is picked for the caller.
    if (only && others.length === 0 && (prefix || only.type !== 'interface')) {
      const matched: Matched = { matchedName: only.id, matchedOn: 'id' };
      return { answer: answerPoint(only, matched, { note }), ...unchecked };
    }
    const named = [
      ...hits.exact.map(pointCandidate),
      ...(prefix ? [] : subRegionsCoded(text)).map((region) => regionCandidate(region)),
    ];
    if (named.length > 0) {
      const several = 'This id has several meanings, or needs its market in front.';
      return { answer: ambiguous(named, sentences(several, note, PICK_ONE)), ...unchecked };
    }
    const worded = hits.worded.map(pointCandidate);
    if (worded.length === 0) {
      const loose = prefix ? undefined : resolveLoose(text, 'price');
      return { ...(loose && { answer: withUnchecked(loose, note) }), ...unchecked };
    }
    const loose = prefix ? [] : looseCandidates(matches);
    const guidance = sentences(
      loose.length > 0
        ? 'This is the name of a town or utility, and part of the name or ID of some locations, which may be anywhere in their market.'
        : 'No hub, zone, city, or county has this name. These locations have it in their name or ID, and may be anywhere in their market.',
      note,
      PICK_ONE,
    );
    return { answer: ambiguous([...loose, ...worded], guidance), ...unchecked };
  }

  // ---- With a prefix ----

  /** `WEST` in `SPP:WEST`: what the bundled tables make of it, kept to one market. */
  function resolveInMarket(
    text: string,
    market: OperatorId,
    want: Want,
  ): { answer?: Resolution; elsewhere?: string } {
    // For a price, `SPP:LINCOLN` is a node before it is a town, and only a list can say.
    const loose = want === 'region' ? resolveLoose(text, want) : undefined;
    const answer = resolveBundled(text, want) ?? loose;
    if (!answer || answer.kind === 'not_found') return {};
    if (answer.kind === 'ambiguous') {
      const here = answer.candidates.filter((candidate) => candidate.market === market);
      const [only, ...others] = here;
      if (only && others.length === 0) {
        // `Akron, OH` is no ID, and still the text that gives that candidate.
        const named = placeWithId(only.id) ? undefined : resolveBundled(only.id, want);
        return { answer: named ?? resolveBundledId(only.id, want) };
      }
      if (only) return { answer: ambiguous(here, PICK_ONE) };
      const elsewhere = new Set(answer.candidates.flatMap((candidate) => candidate.market ?? []));
      return elsewhere.size === 0 ? {} : { elsewhere: list(elsewhere) };
    }
    const found = answer.kind === 'point' ? answer.point.market : answer.region.market;
    if (found === market) return { answer };
    return { elsewhere: found ?? answer.region.name };
  }

  function resolveBundledId(id: string, want: Want): Resolution {
    const place = placeWithId(id);
    const matched: Matched = { matchedName: id, matchedOn: 'id' };
    return place ? answerPlace(place, matched, want) : noMatch(want);
  }

  async function resolvePrefixed(
    { prefix, rest }: { prefix: string; rest: string },
    want: Want,
    call: CallScope,
  ): Promise<Resolution> {
    const place = placeWithId(`${prefix}:${rest}`);
    if (place) {
      const matchedName = placeCandidate(place).id;
      return answerPlace(place, { matchedName, matchedOn: 'id' }, want);
    }
    const market = parseOperatorId(prefix);
    if (!market) return noMatch(want);
    const { answer, elsewhere } = resolveInMarket(rest, market, want);
    if (answer) return answer;
    if (want === 'price' && isUncovered(market)) return passOn(rest, market);
    const node =
      want === 'price' ? await byNode(rest, { markets: [market], prefix: market }, call) : {};
    if (node.answer) return node.answer;
    if (elsewhere !== undefined) {
      return notFound(
        'market_mismatch',
        `This name exists in ${elsewhere}, not ${market}. Drop the market or change it.`,
      );
    }
    return want === 'price' ? passOn(rest, market, node.unchecked) : noMatch(want);
  }

  const isPrefix = (prefix: string): boolean =>
    idForm(prefix) === 'EIA' ||
    parseOperatorId(prefix) !== undefined ||
    findRegion(prefix) !== undefined;

  // ---- Search ----

  function placeMatch(
    place: { kind: 'point'; point: LocationRecord } | (Place & { kind: 'region' }),
    matched: Matched,
    utilities: readonly string[] = [],
  ): PlaceMatch {
    const isPoint = place.kind === 'point';
    const { id, market, name } = isPoint
      ? pointCandidate(place.point)
      : regionCandidate(place.region);
    const region = isPoint ? knownRegionOf(place.point) : place.region;
    return {
      id,
      name,
      marketTypes: isPoint ? place.point.marketTypes : [],
      ...matched,
      ...(region && { region }),
      ...(market !== undefined && { market }),
      ...(isPoint && { type: place.point.type }),
      ...(utilities.length > 0 && { utilities }),
    };
  }

  /** A place matched by its own name or ID, with what there is to know about an authority. */
  function ownMatch(place: Place, matched: Matched): PlaceMatch {
    if (place.kind === 'point') return placeMatch(place, matched);
    const region = withNote(place.region, authorityNote(place.region));
    return placeMatch({ kind: 'region', region }, matched);
  }

  const namedMatch = ({ matchedName, place }: NamedPlace): PlaceMatch =>
    ownMatch(place, { matchedName, matchedOn: 'alias' });

  function idMatches(text: string): PlaceMatch[] {
    const points = OPERATOR_IDS.flatMap((market) => findPoint(text, market) ?? []);
    const regions = [findRegion(text) ?? [], ...subRegionsCoded(text)].flat();
    return [
      ...points.map((point): Place => ({ kind: 'point', point })),
      ...regions.map((region): Place => ({ kind: 'region', region })),
    ].map((place) => ownMatch(place, { matchedName: placeCandidate(place).id, matchedOn: 'id' }));
  }

  function nameMatches(text: string): PlaceMatch[] {
    const found = findNamedArea(text);
    const row = found?.area ?? findAmbiguousName(text);
    const matchedName = found?.name ?? findAmbiguousName(text)?.text ?? text;
    const listed = [...new Set([...(row?.price ?? []), ...(row?.region ?? [])])]
      .flatMap((id) => placeWithId(id) ?? [])
      .map((place) => namedMatch({ matchedName, place }));
    return [...listed, ...[...pointsNamed(text), ...regionsNamed(text)].map(namedMatch)];
  }

  function cityMatches(rows: readonly CityRow[]): PlaceMatch[] {
    return rows.flatMap(({ candidates, city, state }) =>
      candidates.map(({ authority, pointId, subRegion }) =>
        placeMatch(
          pointId === undefined
            ? { kind: 'region', region: regionOf(authority, subRegion) }
            : { kind: 'point', point: pointOf(pointId) },
          { matchedName: `${city}, ${state}`, matchedOn: 'city' },
        ),
      ),
    );
  }

  function countyMatches(rows: readonly CountyRow[]): PlaceMatch[] {
    return rows.flatMap((row) =>
      servedMatches(readCounties([row]).served, {
        matchedName: countyLabel(row),
        matchedOn: 'county',
      }),
    );
  }

  const servedMatches = (served: readonly Served[], matched: Matched): PlaceMatch[] =>
    served.map(({ region, utilities }) =>
      placeMatch({ kind: 'region', region }, matched, utilities),
    );

  /** Towns that aren't among the cities, which have better answers of their own. */
  const townMatches = (rows: readonly TownRow[]): PlaceMatch[] =>
    rows
      .filter(({ name, state }) => !citiesNamed(name).some((city) => city.state === state))
      .flatMap((town) => servedMatches(readCounties(town.counties).served, matchedTown(town)));

  const utilityMatches = (rows: readonly UtilityRow[]): PlaceMatch[] =>
    readUtilities(rows).flatMap((served) =>
      servedMatches([served], { matchedName: list(served.utilities), matchedOn: 'utility' }),
    );

  function stateMatches(text: string): PlaceMatch[] {
    const code = readState(text);
    if (code === undefined || code === 'outside') return [];
    const matched: Matched = { matchedName: stateName(code), matchedOn: 'county' };
    const own = stateSubRegion(code);
    return [
      ...(own ? pointsIn(own) : []).map((point) => placeMatch({ kind: 'point', point }, matched)),
      ...(own ? [own] : []).map((region) => placeMatch({ kind: 'region', region }, matched)),
      ...authoritiesIn(code).map((region) => placeMatch({ kind: 'region', region }, matched)),
    ];
  }

  const sortById = (matches: PlaceMatch[]): PlaceMatch[] =>
    matches.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  return {
    async resolve(text, want, call) {
      if (compactName(text).length < MIN_LENGTH) return tooShort();
      const prefixed = splitPrefix(text);
      if (prefixed && isPrefix(prefixed.prefix)) return resolvePrefixed(prefixed, want, call);
      const bundled = resolveBundled(text, want);
      if (bundled) return bundled;
      if (isCountry(text)) {
        return notFound(
          'whole_country',
          'There is no figure for the whole country. Ask for regions, such as "PJM", "MISO", and "Texas". usgrid_list_reference with topic "regions" lists them all.',
        );
      }
      const part = explainPart(text);
      if (part) return part;
      const local = withoutExtras(text);
      if (local !== undefined && !looksLikeId(local)) return this.resolve(local, want, call);
      const inMarket = byMarketWord(text, want);
      if (inMarket) return inMarket;
      const miss = explainMiss(text);
      if (miss && !looksLikeId(text)) return miss;
      if (want === 'region') {
        const coded = subRegionsCoded(text).map((region) => regionCandidate(region));
        if (coded.length === 0) return resolveLoose(text, want) ?? miss ?? noMatch(want);
        return ambiguous(coded, `A sub-region needs its authority in front. ${PICK_ONE}`);
      }
      const { towns, utilities } = looseMatches(text);
      const utility =
        towns.length === 0 && isUtilityInFull(text, utilities)
          ? byUtility(utilities, want)
          : undefined;
      if (utility) return utility;
      const shape = marketOfShape(text);
      if (isUncovered(shape)) return passOn(text, shape);
      const { answer, unchecked } = await byNode(
        text,
        { markets: shape ? [shape] : OPERATOR_IDS },
        call,
      );
      if (answer) return answer;
      return miss ?? (shape ? passOn(text, shape, unchecked) : noMatch(want, unchecked));
    },

    async search(text, filter, call) {
      const prefixed = splitPrefix(text);
      const isPrefixed = prefixed !== undefined && isPrefix(prefixed.prefix);
      const asked = isPrefixed ? prefixed.rest : text;
      const query = nameMatches(asked).length > 0 ? asked : (withoutExtras(asked) ?? asked);
      const market = filter.market ?? (isPrefixed ? parseOperatorId(prefixed.prefix) : undefined);
      if (compactName(text).length < MIN_LENGTH) return { matches: [], notChecked: [] };

      const exact = isPrefixed ? placeWithId(text) : undefined;
      // `West Virginia` is a state, not `West` in Virginia.
      const split = readState(query) === undefined ? splitState(query) : undefined;
      const inState = split && split.state !== 'outside' ? split : undefined;
      // `Victor, IA` isn't Victoria.
      const isOneName = !split?.hasComma;
      const {
        exact: ids,
        notChecked,
        worded,
      } = await nodes.find(
        { id: query, words: looksLikeId(query) ? query : (inState?.name ?? query) },
        market ? [market] : OPERATOR_IDS,
        call,
      );
      const nodeMatches = (records: readonly LocationRecord[], matchedOn: 'id' | 'node_name') =>
        records.map((point) =>
          placeMatch({ kind: 'point', point }, { matchedName: point.name, matchedOn }),
        );
      const steps = [
        exact ? [ownMatch(exact, { matchedName: placeCandidate(exact).id, matchedOn: 'id' })] : [],
        [...idMatches(query), ...nodeMatches(ids, 'id')],
        nameMatches(query),
        stateMatches(query),
        cityMatches([
          ...(inState ? citiesNamed(inState.name) : []).filter(
            ({ state }) => state === inState?.state,
          ),
          ...(isOneName ? citiesNamed(query) : []),
        ]),
        // `Sherman, TX` before Sherman County.
        townMatches(inState ? townsNamed(inState.name, inState.state) : []),
        countyMatches([
          ...(inState ? countiesNamed(inState.name, inState.state) : []),
          ...(isOneName ? countiesNamed(query) : []),
        ]),
        // `Houston hub` before the Houstons of other states.
        nodeMatches(
          worded.filter(({ type }) => type !== 'node'),
          'node_name',
        ),
        townMatches(isOneName ? townsNamed(query) : []),
        utilityMatches(utilitiesNamed(query)),
        nodeMatches(worded, 'node_name'),
      ];

      const matches: PlaceMatch[] = [];
      const seen = new Set<string>();
      for (const match of steps.flatMap(sortById)) {
        if (market !== undefined && match.market !== market) continue;
        if (filter.types && !(match.type && filter.types.includes(match.type))) continue;
        // One authority serves many places of a name, and each of those is a match of its own.
        const isOfPlace = match.type === undefined && ['city', 'county'].includes(match.matchedOn);
        const key = isOfPlace ? `${match.id}|${match.matchedName}` : match.id;
        if (seen.has(key)) continue;
        seen.add(key).add(match.id);
        matches.push(match);
      }
      return { matches, notChecked };
    },
  };
}
