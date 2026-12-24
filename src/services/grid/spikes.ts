/**
 * @fileoverview Finds when and where a market's prices were most extreme: reduces the price series of
 * its locations to one price an interval, and joins the most extreme intervals into events.
 * @module services/grid/spikes
 */

import { holesIn, wholeHourPrices } from './intervals.js';
import { addGap, cut, endOf, isStop } from './series.js';
import type { Gap, Interval, PriceRow, Segment, Series, Span } from './types.js';

/** Kept intervals closer together than this are one event. */
const JOIN_MS = 3_600_000;

/** Without a threshold, one interval in this many is kept, and never fewer than the minimum. */
const KEEP_ONE_IN = 100;
const MIN_KEPT = 12;

export type Direction = 'high' | 'low';

/** The price of one location in one interval. */
export interface PointPrice {
  /** The operator's own ID. */
  point: string;
  row: PriceRow;
}

/** One interval of a market. */
export interface MarketInterval extends Interval {
  /**
   * The most extreme price first, and on a tie the location read first. The other locations follow
   * only where an event can peak, so that a year of intervals stays small.
   */
  prices: readonly [extreme: PointPrice, ...others: PointPrice[]];
}

/** What was read of a market over a window. */
export interface PriceScan {
  /** The intervals are clock hours, and each price in them is its location's mean over the hour. */
  byHour: boolean;
  /** How much time of each location is in `intervals`, by ID. */
  coveredMs: ReadonlyMap<string, number>;
  /** What the source lacks. An hour that `byHour` leaves out is no gap. */
  gaps: readonly Gap[];
  /** In time order. */
  intervals: readonly MarketInterval[];
  /** The last interval read with a price, whether or not `intervals` has its hour. */
  newest?: Interval;
  /** Where the prices came from: the segments of every location, without their rows. */
  segments: readonly Segment<PriceRow>[];
}

export interface ScanOptions {
  /** Average each location's prices to clock hours, and leave out hours without all of theirs. */
  byHour?: boolean;
  direction: Direction;
  /**
   * The locations whose gaps are the market's. Any other is an extra: what it lacks shows only in
   * `coveredMs`, and running out of time for it doesn't end the scan.
   */
  leads: readonly string[];
  window: Span;
}

/**
 * The nominal lengths of what was read, in seconds, each once and the longest first. MISO and PJM
 * have hourly prices for past days and 5-minute ones for today. NYISO breaks intervals early, and all
 * of them have one nominal length.
 */
export const lengthsOf = (segments: readonly Segment<Interval>[]): number[] =>
  [...new Set(segments.map(({ nativeLengthSec }) => nativeLengthSec))].sort((a, b) => b - a);

/** How extreme a price is: the larger, the more so, whichever way the scan looks. */
const extremity = (price: number, direction: Direction): number =>
  direction === 'high' ? price : -price;

/** How extreme an interval's most extreme price is. */
const levelOf = ({ prices: [{ row }] }: MarketInterval, direction: Direction): number =>
  extremity(row.price, direction);

const spanMs = ({ endMs, startMs }: Span): number => endMs - startMs;

/** How much of the window has a row, in milliseconds. */
export const coveredIn = (rows: readonly Interval[], window: Span): number =>
  spanMs(window) - holesIn(rows, window).reduce((sum, hole) => sum + spanMs(hole), 0);

/** Every interval in which some location has a price, with all of its prices, most extreme first. */
function marketIntervals(
  rowsByPoint: ReadonlyMap<string, readonly PriceRow[]>,
  direction: Direction,
): MarketInterval[] {
  const byStart = new Map<number, PointPrice[]>();
  for (const [point, rows] of rowsByPoint) {
    for (const row of rows) {
      const prices = byStart.get(row.startMs);
      if (prices) prices.push({ point, row });
      else byStart.set(row.startMs, [{ point, row }]);
    }
  }
  const level = ({ row }: PointPrice) => extremity(row.price, direction);
  return [...byStart]
    .sort(([a], [b]) => a - b)
    .flatMap(([startMs, prices]): MarketInterval[] => {
      const [extreme, ...others] = prices.sort((a, b) => level(b) - level(a));
      if (!extreme) return [];
      return [{ startMs, lengthSec: extreme.row.lengthSec, prices: [extreme, ...others] }];
    });
}

/**
 * Whether an event could peak here: no interval that it could share an event with has a more extreme
 * price, or the same one earlier.
 */
function canPeak(intervals: readonly MarketInterval[], at: number, direction: Direction): boolean {
  const own = intervals[at];
  if (!own) return false;
  const level = levelOf(own, direction);
  for (let index = at - 1; ; index--) {
    const earlier = intervals[index];
    if (!earlier || own.startMs - endOf(earlier) >= JOIN_MS) break;
    if (levelOf(earlier, direction) >= level) return false;
  }
  for (let index = at + 1; ; index++) {
    const later = intervals[index];
    if (!later || later.startMs - endOf(own) >= JOIN_MS) break;
    if (levelOf(later, direction) > level) return false;
  }
  return true;
}

/** The time that some lead's source failed to answer for. Overlapping failures become one. */
function failuresOf(leads: readonly Series<PriceRow>[]): Gap[] {
  const failed = leads
    .flatMap(({ gaps }) => gaps.filter(({ reason }) => reason === 'upstream_unavailable'))
    .sort((a, b) => a.startMs - b.startMs);
  const joined: Gap[] = [];
  for (const gap of failed) {
    const last = joined.at(-1);
    if (!last || gap.startMs > last.endMs) joined.push(gap);
    else if (gap.endMs > last.endMs) joined[joined.length - 1] = { ...last, endMs: gap.endMs };
  }
  return joined;
}

/**
 * The market's gaps: time in which no lead has a price, for the reason the first one gives, and time
 * in which some lead's source failed, since a price that wasn't read could be the extreme one.
 */
function marketGaps(
  leads: readonly Series<PriceRow>[],
  priced: readonly Interval[],
  read: Span,
): Gap[] {
  const gaps = failuresOf(leads);
  const explained = (leads[0]?.gaps ?? []).filter(
    (gap) => gap.reason !== 'upstream_unavailable' && !isStop(gap),
  );
  for (const hole of holesIn(priced, read)) {
    const parts: Gap[] = [];
    for (const { endMs, startMs, ...why } of explained) {
      addGap(parts, cut({ startMs, endMs }, hole), why);
    }
    gaps.push(...parts);
  }
  return gaps.sort((a, b) => a.startMs - b.startMs);
}

/**
 * Reduces one read of a market. Reading stops for the whole market where it stopped for any lead, so
 * every interval that counts was looked at in the same places.
 */
export function scanPrices(
  found: ReadonlyMap<string, Series<PriceRow>>,
  { byHour = false, direction, leads, window }: ScanOptions,
): PriceScan {
  const leadSeries = leads.flatMap((point) => found.get(point) ?? []);
  const [stop] = leadSeries
    .flatMap(({ gaps }) => gaps.filter(isStop))
    .sort((a, b) => a.startMs - b.startMs);
  const read = { startMs: window.startMs, endMs: stop?.startMs ?? window.endMs };

  const rowsRead = new Map(
    Array.from(found, ([point, { segments }]) => [
      point,
      segments.flatMap(({ rows }) => rows.filter(({ startMs }) => startMs < read.endMs)),
    ]),
  );
  const intervalsRead = marketIntervals(rowsRead, direction);
  // Each location is averaged by itself: the mean of a market's extremes is the price of no place.
  const rowsRanked = byHour
    ? new Map(Array.from(rowsRead, ([point, rows]) => [point, wholeHourPrices(rows)]))
    : rowsRead;
  const ranked = byHour ? marketIntervals(rowsRanked, direction) : intervalsRead;

  const isLead = new Set(leads);
  const ofLeads = intervalsRead.filter(({ prices }) =>
    prices.some(({ point }) => isLead.has(point)),
  );
  const newest = intervalsRead.at(-1);

  return {
    byHour,
    coveredMs: new Map(Array.from(rowsRanked, ([point, rows]) => [point, coveredIn(rows, read)])),
    gaps: [
      ...marketGaps(leadSeries, ofLeads, read),
      ...(stop ? [{ ...stop, endMs: window.endMs }] : []),
    ],
    intervals: ranked.map((interval, at) =>
      canPeak(ranked, at, direction) ? interval : { ...interval, prices: [interval.prices[0]] },
    ),
    ...(newest && { newest: { startMs: newest.startMs, lengthSec: newest.lengthSec } }),
    segments: Array.from(found.values(), ({ segments }) =>
      segments.map((segment) => ({ ...segment, rows: [] })),
    ).flat(),
  };
}

/**
 * Two scans of one market, the second starting where the first stopped. A first one of hourly prices
 * alone is by hour already.
 */
export function joinScans(earlier: PriceScan, later: PriceScan): PriceScan {
  const gaps = earlier.gaps.filter((gap) => !isStop(gap));
  for (const { endMs, startMs, ...why } of later.gaps) addGap(gaps, { startMs, endMs }, why);
  const coveredMs = new Map(earlier.coveredMs);
  for (const [point, ms] of later.coveredMs) coveredMs.set(point, (coveredMs.get(point) ?? 0) + ms);
  const newest = later.newest ?? earlier.newest;
  return {
    byHour: earlier.byHour || later.byHour,
    coveredMs,
    gaps,
    intervals: [...earlier.intervals, ...later.intervals],
    ...(newest && { newest }),
    segments: [...earlier.segments, ...later.segments],
  };
}

/** Kept intervals less than an hour apart. */
export interface SpikeEvent extends Span {
  /** Time in kept intervals, which leaves out calmer minutes between them. */
  keptSec: number;
  /** The most extreme interval, the earliest on a tie, with every location's price. */
  peak: MarketInterval;
}

export interface Spikes {
  /** Most extreme peak first, and the earlier on a tie. */
  events: readonly SpikeEvent[];
  intervalsKept: number;
  /** The most extreme interval of all, whether or not it was kept. Absent when nothing was read. */
  mostExtreme?: MarketInterval;
  /** The price an interval had to reach. Absent when nothing was read and none was given. */
  threshold?: number;
}

/** The price that the most extreme intervals reach. Every interval tied with the last one does too. */
function lineOf(levels: readonly number[]): number | undefined {
  const count = Math.max(MIN_KEPT, Math.ceil(levels.length / KEEP_ONE_IN));
  return levels.toSorted((a, b) => b - a)[Math.min(count, levels.length) - 1];
}

/**
 * The events in a scan. Without a threshold, the line is set by the intervals themselves, so it moves
 * when more of the window is read.
 */
export function findSpikes(
  intervals: readonly MarketInterval[],
  { direction, threshold }: { direction: Direction; threshold?: number | undefined },
): Spikes {
  const level = (interval: MarketInterval) => levelOf(interval, direction);
  const line =
    threshold === undefined ? lineOf(intervals.map(level)) : extremity(threshold, direction);
  if (line === undefined) return { events: [], intervalsKept: 0 };

  const kept = intervals.filter((interval) => level(interval) >= line);
  const events: SpikeEvent[] = [];
  for (const interval of kept) {
    const { lengthSec, startMs } = interval;
    const open = events.at(-1);
    if (!open || startMs - open.endMs >= JOIN_MS) {
      events.push({ startMs, endMs: endOf(interval), keptSec: lengthSec, peak: interval });
      continue;
    }
    open.endMs = endOf(interval);
    open.keptSec += lengthSec;
    if (level(interval) > level(open.peak)) open.peak = interval;
  }

  let [mostExtreme] = intervals;
  for (const interval of intervals) {
    if (mostExtreme && level(interval) > level(mostExtreme)) mostExtreme = interval;
  }
  return {
    events: events.sort((a, b) => level(b.peak) - level(a.peak)),
    intervalsKept: kept.length,
    // `+ 0` turns the negative zero of a zero line into zero.
    threshold: extremity(line, direction) + 0,
    ...(mostExtreme && { mostExtreme }),
  };
}
