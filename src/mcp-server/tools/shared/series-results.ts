/**
 * @fileoverview Turns the series a call read into what its result shows: rows at the interval asked
 * for, one page of them, where the next page starts, and the fields that go with an outcome.
 * @module mcp-server/tools/shared/series-results
 */

import { type Context, z } from '@cyanheads/mcp-ts-core';
import { utcIso } from '@/services/grid/clock.js';
import { hourOf } from '@/services/grid/series.js';
import type { Gap, Interval, Segment, Series, SourceId } from '@/services/grid/types.js';
import { type SeriesQuestion, seriesGuidance } from './guidance.js';
import { datasetOutput, isStuck, nextStart } from './schemas.js';

const HOUR_MS = 3_600_000;

const WORD_LIST = new Intl.ListFormat('en');

/** `CAISO, ERCOT, and EIA`. */
export const wordList = (items: Iterable<string>): string => WORD_LIST.format(items);

/** Every source behind the rows, in the order they appear. */
export function sourcesOf(all: Iterable<Series<Interval>>): SourceId[] {
  const sources = new Set<SourceId>();
  for (const { segments } of all) {
    for (const { source } of segments.flatMap((segment) => segment.sources)) sources.add(source);
  }
  return [...sources];
}

/* ── Rows ───────────────────────────────────────────────────────────── */

/**
 * A series at the interval asked for. `toHourly` is the aggregation in `intervals.ts` for its rows.
 * An hour that two segments share, such as one under way with a forecast for the rest of it, becomes
 * one row of the first.
 */
export function atInterval<Row extends Interval>(
  series: Series<Row>,
  interval: 'hourly' | 'native',
  toHourly: (rows: readonly Row[]) => Row[],
): Series<Row> {
  if (interval === 'native') return series;
  const segments: Segment<Row>[] = [];
  let takenToMs = Number.NEGATIVE_INFINITY;
  for (const [index, segment] of series.segments.entries()) {
    const own = segment.rows.filter(({ startMs }) => startMs >= takenToMs);
    const last = own.at(-1);
    if (!last) continue;
    takenToMs = hourOf(last.startMs) + HOUR_MS;
    const rest = series.segments
      .slice(index + 1)
      .flatMap(({ rows }) => rows.filter(({ startMs }) => startMs < takenToMs));
    segments.push({ ...segment, rows: toHourly([...own, ...rest]) });
  }
  return { gaps: series.gaps, segments };
}

export interface Paging {
  limit: number;
  offset: number;
}

/** One page of a series, each row with the index of its segment when there are several. */
export function pageOf<Row extends Interval>(
  { segments }: Series<Row>,
  { limit, offset }: Paging,
): { rows: { row: Row; segment?: number }[]; total: number } {
  const rows: { row: Row; segment?: number }[] = [];
  let total = 0;
  for (const [segment, { rows: all }] of segments.entries()) {
    const from = Math.max(0, offset - total);
    const page = all.slice(from, Math.max(from, offset + limit - total));
    rows.push(...page.map((row) => (segments.length > 1 ? { row, segment } : { row })));
    total += all.length;
  }
  return { rows, total };
}

/** The top-level fields of a tool that pages through series. Spread it into the output object. */
export const pageFields = {
  next_offset: z
    .number()
    .int()
    .optional()
    .describe('Send as offset for the next page of every series. Absent on the last page.'),
  deferred: z
    .array(z.string())
    .optional()
    .describe('Entries past the first 10, not read. Send them in another call.'),
  dataset: datasetOutput.optional(),
};

/** What a page was cut from: a series' rows at the interval asked for, and its gaps. */
export interface Paged {
  gaps: readonly Gap[];
  total: number;
}

export interface Pages {
  hasMore: boolean;
  nextOffset?: number;
  notice?: string;
}

/**
 * Where the next page starts, and what to say about the pages. A gap that the source may still fill
 * would put rows in the middle and shift every later page, so beside one no next page is offered.
 */
export function pagesOf(all: readonly Paged[], { limit, offset }: Paging): Pages {
  const longest = Math.max(0, ...all.map(({ total }) => total));
  if (offset >= longest) {
    const isPast = offset > 0 && longest > 0;
    const notice = `There are no rows at offset ${offset}: the longest series has ${longest}. Send a lower offset.`;
    return { hasMore: false, ...(isPast && { notice }) };
  }
  if (longest <= offset + limit) return { hasMore: false };
  const unsettled = new Set(
    all.flatMap(({ gaps }) =>
      gaps.flatMap(({ reason, source }) =>
        reason === 'upstream_unavailable' ? (source ?? 'a source') : [],
      ),
    ),
  );
  if (unsettled.size > 0) {
    return {
      hasMore: true,
      notice: `Pages are off while ${wordList(unsettled)} has a gap that may fill. Raise limit, up to 1,000, or ask for the times before and after the gap separately.`,
    };
  }
  return { hasMore: true, nextOffset: offset + limit };
}

/** Says that rows were left off the page, and joins every notice into the one a result has. */
export function enrichPages(
  ctx: Context,
  {
    cap,
    notices,
    pages,
    shown,
  }: {
    cap: number;
    notices: readonly (string | undefined)[];
    pages: Pages;
    shown: number;
  },
): void {
  if (pages.hasMore) ctx.enrich({ truncated: true, shown, cap });
  const all = [...notices, pages.notice].filter((notice) => notice !== undefined);
  if (all.length > 0) ctx.enrich.notice(all.join(' '));
}

/* ── Outcomes ───────────────────────────────────────────────────────── */

/** The outcome fields of a series that was read. The outcome itself is `seriesOutcome()`'s. */
export function outcomeDetails(question: SeriesQuestion): {
  available_through?: string;
  guidance?: string;
  next_start?: string;
  retry_after_seconds?: number;
} {
  const { gaps } = question.series;
  const guidance = seriesGuidance(question);
  const throughMs = gaps.find((gap) => gap.availableThroughMs !== undefined)?.availableThroughMs;
  const retryAfterSec = retryAfter(gaps);
  const from = isStuck(question.series) ? undefined : nextStart(gaps);
  return {
    ...(guidance !== undefined && { guidance }),
    ...(throughMs !== undefined && { available_through: utcIso(throughMs) }),
    ...(retryAfterSec !== undefined && { retry_after_seconds: retryAfterSec }),
    ...(from !== undefined && { next_start: from }),
  };
}

/** Seconds until every source that named a wait should answer. */
export function retryAfter(gaps: readonly Gap[]): number | undefined {
  const waits = gaps.flatMap(({ filledBy, retryAfterSec }) =>
    filledBy === undefined ? (retryAfterSec ?? []) : [],
  );
  return waits.length > 0 ? Math.max(...waits) : undefined;
}
