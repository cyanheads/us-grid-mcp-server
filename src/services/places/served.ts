/**
 * @fileoverview Which authorities serve a state, a county, a town, or a utility, from the bundled
 * county records.
 * @module services/places/served
 */

import type { OperatorId } from '@/services/grid/types.js';
import {
  countiesIn,
  countyLabel,
  findRegion,
  pointsIn,
  regionOf,
  stateSubRegion,
  townLabel,
} from './bundled-places.js';
import type { CountyRow, Matched, RegionMatch, TownRow, UtilityRow } from './types.js';

/** An authority, and those of its utilities that a place or a name is about. */
export interface Served {
  region: RegionMatch;
  utilities: readonly string[];
}

/** A town or county identifies its zone only where one zone covers the state. */
export function localZone(
  served: readonly Served[],
  state: string | undefined,
): RegionMatch | undefined {
  return state && served.length === 1 && served[0]?.region.authority === 'ISNE'
    ? stateSubRegion(state)
    : undefined;
}

const WORD_LIST = new Intl.ListFormat('en');
export const list = (items: Iterable<string>): string => WORD_LIST.format(items);

/** A state's authorities, the one in most counties first, and utilities on no covered system. */
export function authoritiesIn(state: string): RegionMatch[] {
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
export function marketsIn(state: string): ReadonlySet<OperatorId> {
  const authorities = authoritiesIn(state);
  return new Set([
    ...authorities.flatMap(({ market }) => market ?? []),
    ...authorities.flatMap(pointsIn).map(({ market }) => market),
  ]);
}

export const ON_NEW_BRUNSWICK = "on New Brunswick's system, which isn't covered";

/** The covered authorities of some counties, and a note on parts on another country's system. */
export function readCounties(rows: readonly CountyRow[]): { note?: string; served: Served[] } {
  const served = new Map<string, { region: RegionMatch; utilities: Set<string> }>();
  const notes: string[] = [];
  for (const row of rows) {
    const { covered = [], outside = [] } = Object.groupBy(row.authorities, ({ authority }) =>
      findRegion(authority) ? 'covered' : 'outside',
    );
    for (const { authority, utilities } of covered) {
      const known = served.get(authority)?.utilities ?? new Set<string>();
      for (const utility of utilities) known.add(utility);
      served.set(authority, { region: regionOf(authority), utilities: known });
    }
    if (outside.length === 0) continue;
    const customersOf = list(outside.flatMap(({ utilities }) => utilities));
    notes.push(
      covered.length === 0
        ? `${countyLabel(row)} is ${ON_NEW_BRUNSWICK}.`
        : `Part of ${countyLabel(row)} is ${ON_NEW_BRUNSWICK}: customers there of ${customersOf}.`,
    );
  }
  return {
    served: Array.from(served.values(), ({ region, utilities }) => ({
      region,
      utilities: [...utilities],
    })),
    ...(notes.length > 0 && { note: notes.join(' ') }),
  };
}

export const readTowns = (towns: readonly TownRow[]): { note?: string; served: Served[] } =>
  readCounties([...new Set(towns.flatMap(({ counties }) => counties))]);

/** The names of counties, without the word where all of them have it. */
export function countyNames(counties: Iterable<CountyRow>): { hasWord: boolean; names: string[] } {
  const labels = Array.from(counties, (row) => countyLabel(row).split(',')[0] ?? '');
  const hasWord = !labels.every((label) => label.endsWith(' County'));
  return {
    hasWord,
    names: hasWord ? labels : labels.map((label) => label.replace(/ County$/, '')),
  };
}

/** The counties a town is in: `Summit County`, or `Collin, Dallas, and Rockwall Counties`. */
export function countiesOf({ counties }: TownRow): string {
  const { hasWord, names } = countyNames(counties);
  if (hasWord) return list(names);
  return `${list(names)} ${names.length > 1 ? 'Counties' : 'County'}`;
}

/** `Akron, OH (Summit County)`: the answer rests on the county, so it is named. */
export const matchedTown = (town: TownRow): Matched => ({
  matchedName: `${townLabel(town)} (${countiesOf(town)})`,
  matchedOn: 'city',
});

/** The authorities of some utilities, each with those of them it has. */
export function readUtilities(rows: readonly UtilityRow[]): Served[] {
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
