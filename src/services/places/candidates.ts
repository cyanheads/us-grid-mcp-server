/**
 * @fileoverview Candidates: what a place offers a caller who has to choose, each with an id that the
 * next call takes. And the area that a place is in.
 * @module services/places/candidates
 */

import type { LocationRecord } from '@/services/grid/types.js';
import {
  countyLabel,
  findPoint,
  marketRegion,
  type Place,
  placeWithId,
  pointsIn,
  pointText,
  regionOf,
  regionText,
  townLabel,
} from './bundled-places.js';
import { readTowns } from './served.js';
import type { Candidate, CountyRow, RegionMatch, TownRow } from './types.js';

export const regionName = ({ name, subRegionName }: RegionMatch): string =>
  subRegionName === undefined ? name : `${name}, ${subRegionName}`;

/** A region with one more thing to know about it. */
export function withNote(region: RegionMatch, note: string | undefined): RegionMatch {
  if (note === undefined) return region;
  return { ...region, note: region.note === undefined ? note : `${region.note} ${note}` };
}

/** The area a location is in. A node's list doesn't say, so it gets its market's main authority. */
export function regionOfPoint(point: LocationRecord): RegionMatch {
  const bundled = findPoint(point.id, point.market);
  return bundled ? regionOf(bundled.authority, bundled.subRegion) : marketRegion(point.market);
}

/** The area a place is, or is in. */
export const regionOfPlace = (place: Place): RegionMatch =>
  place.kind === 'point' ? regionOfPoint(place.point) : place.region;

export function pointCandidate(point: LocationRecord): Candidate {
  return { id: pointText(point), market: point.market, name: point.name, type: point.type };
}

export function regionCandidate(region: RegionMatch, utilities: readonly string[] = []): Candidate {
  return {
    id: regionText(region),
    name: regionName(region),
    type: 'region',
    ...(region.market !== undefined && { market: region.market }),
    ...(utilities.length > 0 && { utilities }),
  };
}

export const placeCandidate = (place: Place): Candidate =>
  place.kind === 'point' ? pointCandidate(place.point) : regionCandidate(place.region);

/** Some towns as one candidate, with their market when it is the same for all. */
export function townCandidate(towns: readonly TownRow[], id: string, name = id): Candidate {
  const markets = new Set(readTowns(towns).served.map(({ region }) => region.market));
  const [market] = markets;
  return {
    id,
    name,
    type: 'region',
    ...(markets.size === 1 && market !== undefined && { market }),
  };
}

/** One candidate for each state with a town of a name, for a caller who gave no state. */
export const townCandidates = (towns: readonly TownRow[]): Candidate[] =>
  [...Map.groupBy(towns, ({ state }) => state).values()].flatMap((own) =>
    own[0] ? [townCandidate(own, townLabel(own[0]))] : [],
  );

/** A county, for a caller who didn't say that it is one, or in which state. */
export function countyCandidate(row: CountyRow): Candidate {
  const label = countyLabel(row);
  return { id: label, name: label, type: 'region' };
}

/** The places that a bundled row's ids name. */
export const placesWithIds = (ids: readonly string[]): Place[] =>
  ids.flatMap((id) => placeWithId(id) ?? []);

/** Whether a candidate is an area with no hub or zone, in this server's markets or in any other. */
export function isUnpriced({ id, type }: Candidate): boolean {
  const place = type === 'region' ? placeWithId(id) : undefined;
  return place?.kind === 'region' && pointsIn(place.region).length === 0;
}
