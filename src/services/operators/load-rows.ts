/**
 * @fileoverview What operators have in common about demand, whose rows hold a measured value, or
 * forecasts, or both: which time counts as missing, and what a report of forecasts alone is.
 * @module services/operators/load-rows
 */

import { holesIn } from '@/services/grid/intervals.js';
import { type Explain, endOf, explainHoles, hourOf } from '@/services/grid/series.js';
import type { LoadRow, SourceRef, Span } from '@/services/grid/types.js';

const HOUR_MS = 3_600_000;

export const isMeasured = ({ demandMw }: LoadRow): boolean => demandMw !== undefined;

/** A report as some rows that it gave cite it: a forecast where none of them was measured. */
export const loadSource = (source: SourceRef, rows: readonly LoadRow[]): SourceRef =>
  rows.some(isMeasured) ? source : { ...source, basis: 'forecast' };

/** `explainHoles()` for demand: a forecast answers for time to come, and only demand for time gone by. */
export const explainLoadHoles =
  (nowMs: number): Explain<LoadRow> =>
  (gaps, rows, span, horizon) =>
    explainHoles(
      gaps,
      rows.filter((row) => isMeasured(row) || endOf(row) > nowMs),
      span,
      horizon,
    );

/**
 * The same time without demand or a forecast, where forecasts come in rows of 5 minutes, too. Demand
 * trails the clock by minutes, so the end of the past counts only once it is an hour behind.
 */
export function holesInLoad(rows: readonly LoadRow[], span: Span, nowMs: number): Span[] {
  const hourMs = hourOf(nowMs);
  const past = { startMs: span.startMs, endMs: Math.min(span.endMs, hourMs) };
  const ahead = { startMs: Math.max(span.startMs, hourMs), endMs: span.endMs };
  return [...holesIn(rows.filter(isMeasured), past), ...holesIn(rows, ahead)].filter(
    ({ endMs, startMs }) => endMs !== hourMs || endMs - startMs >= HOUR_MS,
  );
}
