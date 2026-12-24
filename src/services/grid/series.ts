/**
 * @fileoverview Builds a series the way every operator module returns one: its rows in segments of
 * one length and revision, and a gap with a reason for each part of the window that no row covers.
 * @module services/grid/series
 */

import { holesIn } from './intervals.js';
import type {
  Basis,
  CallScope,
  Gap,
  Interval,
  Revision,
  Segment,
  Series,
  SourceRef,
  Span,
} from './types.js';

const HOUR_MS = 3_600_000;

/** Why time has no rows: a gap without its span. */
export type Why = Omit<Gap, 'endMs' | 'startMs'>;

/** What decides why a part of a window has no rows. */
export interface Horizon {
  /** When the operator should have what starts at `ms`. */
  expectedAtMs?(ms: number): number;
  /** The operator keeps nothing older. */
  historyMs: number;
  /** The operator has published up to here, so a hole before it stays. Later data is still to come. */
  settledMs: number;
}

/** The part of `span` inside `limits`. It may end before it starts, which means there is none. */
export function cut(span: Span, limits: Span): Span {
  return {
    startMs: Math.max(span.startMs, limits.startMs),
    endMs: Math.min(span.endMs, limits.endMs),
  };
}

export function hourOf(ms: number): number {
  return Math.floor(ms / HOUR_MS) * HOUR_MS;
}

export function endOf(row: Interval): number {
  return row.startMs + row.lengthSec * 1000;
}

/** Whether reading ended at a gap, for the whole of the window that follows. */
export function isStop({ reason }: Pick<Gap, 'reason'>): boolean {
  return reason === 'time_budget' || reason === 'row_ceiling';
}

/** Adds a gap, joined to the one before it when both say the same. */
export function addGap(gaps: Gap[], { startMs, endMs }: Span, why: Why): void {
  if (endMs <= startMs) return;
  const last = gaps.at(-1);
  if (last?.endMs === startMs && last.reason === why.reason) {
    gaps[gaps.length - 1] = { ...why, ...last, endMs };
  } else {
    gaps.push({ startMs, endMs, ...why });
  }
}

/** Says why each part of `span` that no row covers is missing. */
export function explainHoles(
  gaps: Gap[],
  rows: readonly Interval[],
  span: Span,
  { expectedAtMs, historyMs, settledMs }: Horizon,
): void {
  for (const hole of holesIn(rows, span)) {
    addGap(gaps, cut(hole, { startMs: hole.startMs, endMs: historyMs }), {
      reason: 'before_history',
    });
    addGap(gaps, cut(hole, { startMs: historyMs, endMs: settledMs }), {
      reason: 'missing_upstream',
    });
    const ahead = cut(hole, { startMs: Math.max(historyMs, settledMs), endMs: hole.endMs });
    const expectedMs = expectedAtMs?.(ahead.startMs) ?? 0;
    addGap(gaps, ahead, {
      reason: 'not_published_yet',
      ...(expectedMs > Date.now() && { availableFromMs: expectedMs }),
    });
  }
}

/** Rows with any part in the span. */
export function inside<Row extends Interval>(rows: readonly Row[], span: Span): Row[] {
  return rows.filter((row) => row.startMs < span.endMs && endOf(row) > span.startMs);
}

/** One segment, or none when there are no rows. */
export function toSegments<Row extends Interval>(
  rows: readonly Row[],
  basis: Basis,
  nativeLengthSec: number,
  sources: readonly SourceRef[],
): Segment<Row>[] {
  const [first] = rows;
  const last = rows.at(-1);
  if (!first || !last) return [];
  const span = { startMs: first.startMs, endMs: endOf(last) };
  return [{ basis, nativeLengthSec, revision: 'not_stated', rows, sources, span }];
}

/** The interval in progress: what a request for the latest one is about when there is none. */
export function currentInterval(lengthMs: number): Span {
  const startMs = Math.floor(Date.now() / lengthMs) * lengthMs;
  return { startMs, endMs: startMs + lengthMs };
}

/** Part of a window and what was read for it. `why` is for its holes, else the horizon explains them. */
export interface Piece<Row> extends Span {
  rows?: readonly Row[];
  source?: SourceRef;
  why?: Why;
}

/** `explainHoles()`, or a rule of the operator's own. */
export type Explain<Row> = (
  gaps: Gap[],
  rows: readonly Row[],
  span: Span,
  horizon: Horizon,
) => void;

/** Joins what was read, oldest first, into one segment, and explains the rest of the window. */
export function toSeries<Row extends Interval>(
  pieces: readonly Piece<Row>[],
  window: Span,
  {
    basis,
    explain = explainHoles,
    lengthMs,
  }: { basis: Basis; explain?: Explain<Row>; lengthMs: number },
  horizon: Horizon,
): Series<Row> {
  const rows: Row[] = [];
  const gaps: Gap[] = [];
  const sources = new Map<string, SourceRef>();
  for (const piece of pieces) {
    const { source, why } = piece;
    const span = cut(piece, window);
    if (span.endMs <= span.startMs) continue;
    if (why && isStop(why)) {
      // Reading stopped here, whatever a later piece holds. The last row can reach past the stop, and
      // the next call would return it again if it started inside it.
      const last = rows.at(-1);
      const startMs = Math.max(span.startMs, last ? endOf(last) : span.startMs);
      addGap(gaps, { startMs, endMs: window.endMs }, why);
      break;
    }
    const found = inside(piece.rows ?? [], span);
    if (why) for (const hole of holesIn(found, span)) addGap(gaps, hole, why);
    else explain(gaps, found, span, horizon);
    if (found.length === 0) continue;
    rows.push(...found);
    if (!source) continue;
    // Days of one report that were read at different times are as old as the oldest.
    const retrievedAtMs = Math.min(
      source.retrievedAtMs,
      sources.get(source.url)?.retrievedAtMs ?? source.retrievedAtMs,
    );
    sources.set(source.url, { ...source, retrievedAtMs });
  }
  return { gaps, segments: toSegments(rows, basis, lengthMs / 1000, [...sources.values()]) };
}

/**
 * The part of a window worth reading: what the operator can have, up to the series' share of rows.
 * `rest` is the time after it.
 */
export function readable(
  window: Span,
  published: Span,
  lengthMs: number,
  call: CallScope,
): { read: Span; rest: Piece<never> } {
  const { startMs, endMs } = cut(window, published);
  const ceilingMs = (Math.floor(startMs / lengthMs) + call.rowsPerSeries) * lengthMs;
  const isCeiling = ceilingMs < endMs;
  const stopMs = isCeiling ? ceilingMs : Math.max(startMs, endMs);
  return {
    read: { startMs, endMs: stopMs },
    rest: {
      startMs: stopMs,
      endMs: window.endMs,
      ...(isCeiling && { why: { reason: 'row_ceiling' } }),
    },
  };
}

/** Reduces a series to its newest row, or to why there is none. */
export function newestOnly<Row extends Interval>(series: Series<Row>, current: Span): Series<Row> {
  const segment = series.segments.at(-1);
  const row = segment?.rows.at(-1);
  if (segment && row) {
    const span = { startMs: row.startMs, endMs: endOf(row) };
    return { gaps: [], segments: [{ ...segment, rows: [row], span }] };
  }
  const why: Why = series.gaps[0] ?? { reason: 'not_published_yet' };
  return { gaps: [{ ...why, ...current }], segments: [] };
}

/** A piece whose rows have one nominal length and one revision. Rows never cross into the next. */
export interface Block<Row> extends Omit<Piece<Row>, 'source'> {
  lengthSec: number;
  /** `not_stated` unless given. */
  revision?: Revision;
  sources?: readonly SourceRef[];
}

/** Adds sources to a list, each report once and as old as its oldest read. */
export function mergeSources(
  known: readonly SourceRef[],
  added: readonly SourceRef[],
): SourceRef[] {
  const merged = new Map<string, SourceRef>();
  for (const source of [...known, ...added]) {
    const key = `${source.url} ${source.supplies ?? ''}`;
    const earlierMs = merged.get(key)?.retrievedAtMs ?? source.retrievedAtMs;
    merged.set(key, { ...source, retrievedAtMs: Math.min(source.retrievedAtMs, earlierMs) });
  }
  return [...merged.values()];
}

/** As `toSeries()`, with a new segment wherever the nominal length or the revision changes. */
export function toBlockSeries<Row extends Interval>(
  blocks: readonly Block<Row>[],
  window: Span,
  { basis, explain }: { basis: Basis; explain?: Explain<Row> },
  horizon: Horizon,
): Series<Row> {
  const { gaps, segments: joined } = toSeries(
    blocks,
    window,
    // The nominal length only labels the joined segment, which is taken apart again below.
    { basis, lengthMs: 0, ...(explain && { explain }) },
    horizon,
  );
  const rows = joined.flatMap((segment) => segment.rows);
  const segments: Segment<Row>[] = [];
  let at = 0;
  for (const { endMs, lengthSec, revision = 'not_stated', sources = [] } of blocks) {
    const from = at;
    while ((rows[at]?.startMs ?? endMs) < endMs) at++;
    if (at === from) continue;
    const last = segments.at(-1);
    const isSameKind = last?.nativeLengthSec === lengthSec && last.revision === revision;
    const [segment] = toSegments(
      isSameKind ? [...last.rows, ...rows.slice(from, at)] : rows.slice(from, at),
      basis,
      lengthSec,
      mergeSources(isSameKind ? last.sources : [], sources),
    );
    if (!segment) continue;
    if (isSameKind) segments.pop();
    segments.push({ ...segment, revision });
  }
  return { gaps, segments };
}

/** Rows without values from one instant to another, broken at each clock hour. */
export function hoursIn({ endMs, startMs }: Span): Interval[] {
  const hours: Interval[] = [];
  for (let ms = startMs; ms < endMs; ) {
    const nextMs = Math.min(hourOf(ms) + HOUR_MS, endMs);
    hours.push({ startMs: ms, lengthSec: (nextMs - ms) / 1000 });
    ms = nextMs;
  }
  return hours;
}

/** False for a row of demand that holds forecasts alone. */
const isMeasured = (row: Interval): boolean =>
  'demandMw' in row || !('dayAheadForecastMw' in row || 'latestForecastMw' in row);

/**
 * The gaps that leave a series short of what its source has published. Two kinds don't: a gap that
 * EIA filled, and hours after the last one measured that aren't published yet. Counting the second
 * would call every window that reaches the present incomplete.
 */
export function missingGaps({ gaps, segments }: Series<Interval>): Gap[] {
  const lastRow =
    segments.flatMap(({ rows }) => rows.findLast(isMeasured) ?? []).at(-1) ??
    segments.findLast(({ rows }) => rows.length > 0)?.rows.at(-1);
  return gaps.filter(({ filledBy, reason, startMs }) => {
    const isAhead = lastRow && reason === 'not_published_yet' && startMs > lastRow.startMs;
    return filledBy === undefined && !isAhead;
  });
}
