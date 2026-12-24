/**
 * @fileoverview Summarizes prices by local day, and compares real-time prices with day-ahead ones
 * over the time that both have. Weighted by time, as in `intervals.ts`, and not rounded.
 * @module services/grid/daily-prices
 */

import { dayBounds, localDate } from './clock.js';
import { type PriceSummary, summarizePrices } from './intervals.js';
import { cut, endOf, toSegments } from './series.js';
import type { PriceRow, Series, Span } from './types.js';

const MINUTE_MS = 60_000;

/** The real-time price minus the day-ahead price. */
export interface PriceSpread {
  mean: number;
  /** Minutes that have both prices. */
  minutes: number;
}

export interface PriceDay extends Pick<PriceSummary, 'max' | 'mean' | 'min' | 'minutesCovered'> {
  /** `YYYY-MM-DD` on the market's clock. */
  date: string;
  /** Length of the whole day, however much of it the window has: 23, 24, or 25 hours. */
  minutesInDay: number;
  /** Absent where no minute has both prices. */
  spread?: PriceSpread;
}

interface DayRows {
  date: string;
  /** The whole day. */
  day: Span;
  rows: PriceRow[];
}

/** Groups rows by local day, oldest first. A row that crosses midnight is in both days. */
function toDays({ segments }: Series<PriceRow>, window: Span, zone: string): DayRows[] {
  const days: DayRows[] = [];
  for (const row of segments.flatMap(({ rows }) => rows)) {
    const part = cut({ startMs: row.startMs, endMs: endOf(row) }, window);
    for (let atMs = part.startMs; atMs < part.endMs; ) {
      let last = days.at(-1);
      if (!last || atMs >= last.day.endMs) {
        const date = localDate(atMs, zone);
        last = { date, day: dayBounds(date, zone), rows: [] };
        days.push(last);
      }
      last.rows.push(row);
      atMs = last.day.endMs;
    }
  }
  return days;
}

/** Walks both lists once. Either can have the longer intervals, or a hole that the other lacks. */
function spreadIn(
  realTime: readonly PriceRow[],
  dayAhead: readonly PriceRow[],
  span: Span,
): PriceSpread | undefined {
  let sum = 0;
  let sharedMs = 0;
  for (let at = 0, aheadAt = 0; ; ) {
    const row = realTime[at];
    const ahead = dayAhead[aheadAt];
    if (!row || !ahead) break;
    const [endMs, aheadEndMs] = [endOf(row), endOf(ahead)];
    const shared = cut(
      {
        startMs: Math.max(row.startMs, ahead.startMs),
        endMs: Math.min(endMs, aheadEndMs),
      },
      span,
    );
    const ms = Math.max(0, shared.endMs - shared.startMs);
    sum += (row.price - ahead.price) * ms;
    sharedMs += ms;
    if (endMs <= aheadEndMs) at++;
    else aheadAt++;
  }
  return sharedMs > 0 ? { mean: sum / sharedMs, minutes: sharedMs / MINUTE_MS } : undefined;
}

/**
 * One entry for each local day in the window that has a price, oldest first. With `dayAhead`, the
 * prices of the same place, each day also has how far `series` is above or below them.
 */
export function dailyPrices(
  series: Series<PriceRow>,
  window: Span,
  zone: string,
  dayAhead?: Series<PriceRow>,
): PriceDay[] {
  const aheadByDate = new Map(
    (dayAhead ? toDays(dayAhead, window, zone) : []).map(({ date, rows }) => [date, rows]),
  );
  return toDays(series, window, zone).flatMap(({ date, day, rows }) => {
    const span = cut(day, window);
    // A summary reads nothing of a segment but its rows.
    const ofDay = { gaps: [], segments: toSegments(rows, 'market_result', 0, []) };
    const summary = summarizePrices(ofDay, span);
    if (!summary) return [];
    const { max, mean, min, minutesCovered } = summary;
    const spread = spreadIn(rows, aheadByDate.get(date) ?? [], span);
    const minutesInDay = (day.endMs - day.startMs) / MINUTE_MS;
    return [{ date, max, mean, min, minutesCovered, minutesInDay, ...(spread && { spread }) }];
  });
}
