/**
 * @fileoverview Joins what was read from several SPP files into one series, and holds their numbers in
 * compact tables. The rules are those of `grid/series.ts` but for two things: a part can hold rows of
 * two lengths, and a row can be there without settling its time, as a forecast is for an hour gone by.
 * @module services/operators/spp-series
 */

import { holesIn } from '@/services/grid/intervals.js';
import { cut, endOf, inside, readable, type Why } from '@/services/grid/series.js';
import type {
  Basis,
  CallScope,
  Gap,
  Interval,
  Segment,
  Series,
  SourceRef,
  Span,
} from '@/services/grid/types.js';
import type { UnitResult } from '@/services/net/unit-cache.js';

export const NOT_YET: Why = { reason: 'not_published_yet' };
export const MISSING: Why = { reason: 'missing_upstream' };

/** `NOT_YET`, with the time that SPP should have it, unless that has passed. */
export const expectedAt = (ms: number): Why =>
  ms > Date.now() ? { ...NOT_YET, availableFromMs: ms } : NOT_YET;

/** A stretch of a series: its rows, and why the rest of it has none. */
export interface Part<Row> {
  rows: readonly Row[];
  sources: readonly SourceRef[];
  span: Span;
  why: Why;
}

export const emptyPart = (span: Span, why: Why): Part<never> => ({
  rows: [],
  sources: [],
  span,
  why,
});

/** One read, and the time it is for. */
export interface Unit<T> {
  read(): Promise<T>;
  span: Span;
}

export const isEmpty = ({ endMs, startMs }: Span): boolean => startMs >= endMs;

const isSameReason = (a: Why, b: Why): boolean =>
  a.reason === b.reason && a.retryAfterSec === b.retryAfterSec;

/** Splits rows wherever their length changes. */
function runsOfOneLength<Row extends Interval>(rows: readonly Row[]): Row[][] {
  const runs: Row[][] = [];
  for (const row of rows) {
    const run = runs.at(-1);
    if (run?.[0]?.lengthSec === row.lengthSec) run.push(row);
    else runs.push([row]);
  }
  return runs;
}

/** The reports of a segment. Reads of one report at different times are as old as the oldest. */
function joinSources(sources: readonly SourceRef[]): SourceRef[] {
  const joined = new Map<string, SourceRef>();
  for (const source of sources) {
    const key = `${source.url} ${source.supplies ?? ''}`;
    const known = joined.get(key);
    if (!known || source.retrievedAtMs < known.retrievedAtMs) joined.set(key, source);
  }
  return [...joined.values()];
}

/**
 * Joins parts, given in time order, into segments of one row length each, and lists the time in the
 * window that no row settles.
 */
export function toSeries<Row extends Interval>(
  basis: Basis,
  parts: readonly Part<Row>[],
  window: Span,
  settles: (row: Row) => boolean = () => true,
): Series<Row> {
  const segments: Segment<Row>[] = [];
  const gaps: Gap[] = [];
  for (const { rows: all, sources, span, why } of parts) {
    const within = cut(span, window);
    if (isEmpty(within)) continue;
    const rows = inside(all, within);
    for (const hole of holesIn(rows.filter(settles), within)) {
      const last = gaps.at(-1);
      if (last?.endMs === hole.startMs && isSameReason(last, why)) last.endMs = hole.endMs;
      else gaps.push({ ...why, ...hole });
    }
    for (const run of runsOfOneLength(rows)) {
      const [first] = run;
      const final = run.at(-1);
      if (!first || !final) continue;
      const last = segments.at(-1);
      if (last?.nativeLengthSec === first.lengthSec) {
        last.rows = [...last.rows, ...run];
        last.sources = joinSources([...last.sources, ...sources]);
        last.span = { startMs: last.span.startMs, endMs: endOf(final) };
      } else {
        segments.push({
          basis,
          nativeLengthSec: first.lengthSec,
          revision: 'not_stated',
          rows: run,
          sources: joinSources(sources),
          span: { startMs: first.startMs, endMs: endOf(final) },
        });
      }
    }
  }
  return { gaps, segments };
}

/**
 * The part of a window that is read, and the parts around it that are known to have no rows: time
 * before the source begins, and time past the series' share of the row ceiling.
 */
export function readableSpan(
  window: Span,
  historyMs: number,
  rowMs: number,
  call: CallScope,
): { after: Part<never>; before: Part<never>; span: Span } {
  const { read, rest } = readable(
    window,
    { startMs: historyMs, endMs: Number.POSITIVE_INFINITY },
    rowMs,
    call,
  );
  return {
    before: emptyPart({ startMs: window.startMs, endMs: historyMs }, { reason: 'before_history' }),
    span: read,
    after: emptyPart({ startMs: rest.startMs, endMs: rest.endMs }, { reason: 'row_ceiling' }),
  };
}

/** Where reading stopped for lack of time, and what the gap from there on says. */
export function stoppedAt(
  units: readonly Unit<unknown>[],
  results: readonly UnitResult<unknown>[],
): Part<never> | undefined {
  for (const [index, result] of results.entries()) {
    const unit = units[index];
    if (unit && !result.ok && result.failed.reason === 'time_budget') {
      return emptyPart({ ...unit.span, endMs: Number.POSITIVE_INFINITY }, result.failed);
    }
  }
  return;
}

/** Ends a series where reading stopped. What was read past it is left for the next call. */
export function endParts<Row>(
  parts: readonly Part<Row>[],
  stop: Part<never> | undefined,
): readonly Part<Row>[] {
  if (!stop) return parts;
  const before = { startMs: Number.NEGATIVE_INFINITY, endMs: stop.span.startMs };
  return [...parts.map((part) => ({ ...part, span: cut(part.span, before) })), stop];
}

/** Marks an empty slot of a table. No price or MW comes near it. */
const NO_VALUE = -(2 ** 31);

/**
 * Columns of numbers on an even grid of time. Values are kept as whole fractions of a unit, which
 * holds the decimals SPP publishes exactly in 4 bytes, and adds them without stray digits.
 */
export class TimeTable<Column> {
  readonly columns = new Map<Column, Int32Array>();
  /** The end of the last interval with a value. */
  endMs: number;
  readonly lengthMs: number;
  readonly span: Span;
  readonly #scale: number;

  constructor(span: Span, lengthMs: number, scale: number) {
    this.span = span;
    this.lengthMs = lengthMs;
    this.#scale = scale;
    this.endMs = span.startMs;
  }

  get bytes(): number {
    let bytes = 1_000;
    for (const values of this.columns.values()) bytes += 100 + values.byteLength;
    return bytes;
  }

  /** `undefined` outside the table's time, or off its grid. */
  slotAt(startMs: number): number | undefined {
    const slot = (startMs - this.span.startMs) / this.lengthMs;
    const isInside = startMs >= this.span.startMs && startMs < this.span.endMs;
    return isInside && Number.isInteger(slot) ? slot : undefined;
  }

  set(column: Column, slot: number, value: number): void {
    let values = this.columns.get(column);
    if (!values) {
      const slots = Math.ceil((this.span.endMs - this.span.startMs) / this.lengthMs);
      values = new Int32Array(slots).fill(NO_VALUE);
      this.columns.set(column, values);
    }
    values[slot] = Math.round(value * this.#scale);
    this.endMs = Math.max(this.endMs, this.span.startMs + (slot + 1) * this.lengthMs);
  }

  at(column: Column, slot: number): number | undefined {
    const value = this.columns.get(column)?.[slot];
    return value === undefined || value === NO_VALUE ? undefined : value / this.#scale;
  }

  /** A copy to add to. The original may be in use by other callers. */
  copy(): TimeTable<Column> {
    const table = new TimeTable<Column>(this.span, this.lengthMs, this.#scale);
    for (const [column, values] of this.columns) table.columns.set(column, values.slice());
    table.endMs = this.endMs;
    return table;
  }

  /** The slots that begin in a span, with their start. */
  *slotsIn(span: Span): Generator<{ slot: number; startMs: number }> {
    const { endMs, startMs } = cut(this.span, span);
    let slot = Math.ceil((startMs - this.span.startMs) / this.lengthMs);
    for (; this.span.startMs + slot * this.lengthMs < endMs; slot++) {
      yield { slot, startMs: this.span.startMs + slot * this.lengthMs };
    }
  }
}
