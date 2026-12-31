/**
 * @fileoverview What the load, generation, and conditions tools do with `regions`: resolve each text
 * to a grid region, and read every region once, over the window its own local dates make.
 * @module mcp-server/tools/shared/regions
 */

import type { z } from '@cyanheads/mcp-ts-core';
import { internalError } from '@cyanheads/mcp-ts-core/errors';
import { getGridService } from '@/services/grid/grid-service.js';
import type {
  CallScope,
  GenerationRow,
  Interval,
  LoadRow,
  Series,
  Window,
} from '@/services/grid/types.js';
import { authorityNote, regionOf, regionText } from '@/services/places/bundled-places.js';
import type { Matched, RegionMatch } from '@/services/places/types.js';
import { describeFailures, type FailureReport } from './errors.js';
import { type Outcome, type outcomeFields, seriesOutcome, toCandidates } from './schemas.js';
import { retryAfter, wordList } from './series-results.js';

type MatchedRegion = Matched & { region: RegionMatch; utilities?: readonly string[] };

/** Text that names no single region, as the result it becomes. */
type UnresolvedResult = z.infer<z.ZodObject<typeof outcomeFields>> & {
  outcome: Extract<Outcome, 'ambiguous' | 'not_found'>;
  requested: string;
};

/** One entry of `regions`. */
export type RegionItem =
  | { match: MatchedRegion; requested: string; unresolved?: undefined }
  | { requested: string; unresolved: UnresolvedResult };

/** Resolves each text. The bundled tables answer for every region, so this makes no request. */
export function resolveRegions(
  texts: readonly string[],
  call: CallScope,
  target: 'region' | 'conditions' = 'region',
): Promise<RegionItem[]> {
  const { places } = getGridService();
  return Promise.all(
    texts.map(async (requested): Promise<RegionItem> => {
      const found = await places.resolve(requested, target, call);
      if (found.kind === 'ambiguous') {
        const candidates = toCandidates(found.candidates);
        const { guidance, total } = found;
        return {
          requested,
          unresolved: {
            requested,
            outcome: found.kind,
            candidates,
            candidates_total: total,
            guidance,
          },
        };
      }
      if (found.kind === 'not_found') {
        const { guidance, why } = found;
        return { requested, unresolved: { requested, outcome: found.kind, why, guidance } };
      }
      return { requested, match: found };
    }),
  );
}

/**
 * The items with each sub-region replaced by its whole authority. `noteFor` says why, from the
 * authority's name and the sub-region's, such as `Commonwealth Edison (PJM:CE)`. Around it stand the
 * notes on what the text was taken for, and on what the authority leaves out.
 */
export function wholeAuthorities(
  items: readonly RegionItem[],
  noteFor: (whole: string, part: string) => string,
): RegionItem[] {
  return items.map((item) => {
    if (item.unresolved) return item;
    const { authority, note, subRegion, subRegionName } = item.match.region;
    if (subRegion === undefined) return item;
    const whole = regionOf(authority);
    const part = `${subRegionName ?? subRegion} (${regionText(item.match.region)})`;
    const notes = [note, noteFor(whole.name, part), authorityNote(whole)];
    const region = { ...whole, note: notes.filter((text) => text !== undefined).join(' ') };
    return { ...item, match: { ...item.match, region } };
  });
}

/** Every region the items name, once each. */
export function regionsIn(items: readonly RegionItem[]): RegionMatch[] {
  const byKey = new Map<string, RegionMatch>();
  for (const item of items) {
    if (!item.unresolved) byKey.set(item.match.region.key, item.match.region);
  }
  return [...byKey.values()];
}

/** What was read for a region, and the window it was read over. */
export interface RegionSeries<Row extends Interval> {
  series: Series<Row>;
  window: Window;
}

type WindowOf = (region: RegionMatch) => Window;

type SeriesRead<Row extends Interval> = (
  regions: readonly RegionMatch[],
  window: Window,
) => Promise<ReadonlyMap<string, Series<Row>>>;

/**
 * Reads each region over its own window, by `RegionRef.key`. The same dates are other instants in
 * each time zone, so regions are read together where their windows agree, and all groups at once.
 */
export async function readByRegion<Row extends Interval>(
  regions: readonly RegionMatch[],
  windowOf: WindowOf,
  read: SeriesRead<Row>,
): Promise<ReadonlyMap<string, RegionSeries<Row>>> {
  const asked = regions.map((region) => ({ region, window: windowOf(region) }));
  const groups = Map.groupBy(asked, ({ window }) =>
    window.kind === 'latest' ? window.kind : `${window.startMs}-${window.endMs}`,
  );
  const found = await Promise.all(
    Array.from(groups.values(), async (members) => {
      const [first] = members;
      if (!first) return [];
      const { window } = first;
      const series = await read(
        members.map(({ region }) => region),
        window,
      );
      return Array.from(series, ([key, own]) => [key, { series: own, window }] as const);
    }),
  );
  return new Map(found.flat());
}

/** What was read under a key that was asked for. */
export function foundFor<T>(found: ReadonlyMap<string, T>, key: string): T {
  const own = found.get(key);
  if (own === undefined) throw internalError(`Nothing was returned for ${key}.`);
  return own;
}

/** An item with what was read for its region. */
export interface RegionRead<Row extends Interval> extends RegionSeries<Row> {
  match: MatchedRegion;
  requested: string;
  unresolved?: undefined;
}

type ReadItem<Row extends Interval> =
  RegionRead<Row> | { requested: string; unresolved: UnresolvedResult };

/** `readByRegion()` for every region the items name. */
export async function readRegions<Row extends Interval>(
  items: readonly RegionItem[],
  windowOf: WindowOf,
  read: SeriesRead<Row>,
): Promise<ReadItem<Row>[]> {
  const found = await readByRegion(regionsIn(items), windowOf, read);
  return items.map((item) =>
    item.unresolved ? item : { ...item, ...foundFor(found, item.match.region.key) },
  );
}

/** The items that were read. */
export const readsIn = <Item extends { unresolved?: unknown }>(items: readonly Item[]) =>
  items.filter(
    (item): item is Exclude<Item, { unresolved: UnresolvedResult }> =>
      item.unresolved === undefined,
  );

/**
 * What `all_sources_unavailable` says, when no source answered for any item. `undefined` while one
 * item has another outcome.
 */
export function allFailed(items: readonly ReadItem<Interval>[]): FailureReport | undefined {
  const failed = readsIn(items).filter(
    ({ series }) => seriesOutcome(series) === 'upstream_unavailable',
  );
  if (failed.length === 0 || failed.length < items.length) return;
  return describeFailures(
    failed.map(({ match, requested, series: { gaps } }) => ({
      requested,
      id: regionText(match.region),
      source: gaps.find(({ reason }) => reason === 'upstream_unavailable')?.source ?? 'EIA',
      retryAfterSec: retryAfter(gaps),
    })),
  );
}

/** What to know about EIA's demand for California, where any of these series has it. */
export function chargingNotices(
  loads: readonly { region: RegionMatch; series: Series<LoadRow> }[],
): string[] {
  const countsCharging = loads.some(
    ({ region, series }) =>
      (region.authority === 'CISO' || region.key === 'EIA:CAL' || region.key === 'US48') &&
      series.segments.some(
        ({ rows, sources }) =>
          sources.some(({ source }) => source === 'EIA') &&
          rows.some(
            ({ demandMw, missingAuthorities }) =>
              demandMw !== undefined && !missingAuthorities?.includes('CISO'),
          ),
      ),
  );
  return countsCharging
    ? [
        "EIA's demand for CISO and its sub-regions counts batteries as they charge, which can add about 10,000 MW around midday. The day-ahead forecast leaves charging out, so midday errors run high.",
      ]
    : [];
}

/** How many of EIA's hours have fuels far from its own total, for each region that has any. */
export function eiaTotalNotices(
  mixes: readonly { region: RegionMatch; series: Series<GenerationRow> }[],
): string[] {
  const notices = mixes.flatMap(({ region, series: { segments } }) => {
    const hours = segments
      .filter(({ sources }) => sources.some(({ source }) => source === 'EIA'))
      .flatMap(({ rows }) => rows);
    const apart = hours.filter(({ eiaTotalMw }) => eiaTotalMw !== undefined).length;
    if (apart === 0) return [];
    const where = hours.length === 1 ? 'the hour' : `${apart} of ${hours.length} hours`;
    return `In ${where} from EIA for ${regionText(region)}, the fuels add up to something other than EIA's own total, by more than 100 MW and 10% of it. eia_total_mw has EIA's total there; total_mw and every average and share come from the fuels.`;
  });
  return [...new Set(notices)];
}

/** What to say when the rows of a result hold more than one kind of number. */
export function basisNotices(all: readonly Series<Interval>[]): string[] {
  const sources = [
    ...new Set(
      all.flatMap(({ segments }) =>
        segments.flatMap(({ sources }) =>
          sources.flatMap(({ source, basis }) => (basis === 'forecast' ? [] : [source])),
        ),
      ),
    ),
  ];
  const isRawAfterFiles = all.some(({ segments }) => {
    const bases = new Set(segments.map(({ basis }) => basis));
    return bases.has('eia_adjusted') && bases.has('eia_as_reported');
  });
  return [
    ...(sources.length > 1
      ? [
          `These rows come from ${wordList(sources)}, which measure on different bases. Set source to "eia" to put them on one.`,
        ]
      : []),
    ...(isRawAfterFiles
      ? [
          "EIA's newest hours are as each authority reported them, without EIA's corrections. sources gives the basis of each segment.",
        ]
      : []),
  ];
}
