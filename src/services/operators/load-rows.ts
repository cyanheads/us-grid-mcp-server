/**
 * @fileoverview What operators have in common about demand, whose rows hold a measured value, or
 * forecasts, or both: which time counts as missing, and what a report of forecasts alone is.
 * @module services/operators/load-rows
 */

import { holesIn } from '@/services/grid/intervals.js';
import {
  type Explain,
  endOf,
  explainHoles,
  hourOf,
  isStop,
  toSegments,
} from '@/services/grid/series.js';
import type { LoadRow, Segment, Series, SourceRef, Span } from '@/services/grid/types.js';

const HOUR_MS = 3_600_000;

export const isMeasured = ({ demandMw }: LoadRow): boolean => demandMw !== undefined;

/** An hourly forecast with the reports that published it, independent of any demand samples. */
export interface LoadForecast {
  dayAheadForecastMw?: number;
  latestForecastMw?: number;
  sources: readonly SourceRef[];
}

/**
 * Keep a past forecast beside its demand gap. A partial hour already carries the forecast on its
 * samples, and a lagging feed can already have forecast-only rows after its final sample.
 */
export function withGapForecasts(
  series: Series<LoadRow>,
  forecastAt: (startMs: number) => LoadForecast | undefined,
  nowMs: number,
): Series<LoadRow> {
  if (!series.gaps.length) return series;
  const existing = series.segments.flatMap(({ rows }) => rows);
  const stop = series.gaps.find(isStop);
  const untilMs = hourOf(Math.min(nowMs, stop?.startMs ?? nowMs));
  const additions: Segment<LoadRow>[] = [];
  let at = 0;
  let run: LoadRow[] = [];
  for (const gap of series.gaps) {
    if (isStop(gap) || gap.reason === 'before_history') continue;
    const endMs = Math.min(untilMs, gap.endMs);
    for (let ms = hourOf(gap.startMs); ms < endMs; ms += HOUR_MS) {
      const forecast = forecastAt(ms);
      if (!forecast) continue;
      let next = existing[at];
      while (next && endOf(next) <= ms) next = existing[++at];
      if (next && next.startMs < ms + HOUR_MS) continue;
      const last = additions.at(-1);
      if (last && ms < last.span.endMs) continue;
      const { sources, ...values } = forecast;
      const row = { startMs: ms, lengthSec: 3600, ...values };
      if (
        last?.span.endMs === ms &&
        last.sources.length === sources.length &&
        sources.every((s, i) => s === last.sources[i])
      ) {
        run.push(row);
        last.span.endMs = ms + HOUR_MS;
      } else {
        run = [row];
        additions.push(...toSegments(run, 'telemetry', 3600, sources));
      }
    }
  }
  if (!additions.length) return series;
  const segments: Segment<LoadRow>[] = [];
  let i = 0;
  for (const { rows, basis, nativeLengthSec, sources, span } of series.segments) {
    let from = 0;
    let addition = additions[i];
    while (addition && addition.span.startMs < span.endMs) {
      let to = from;
      while ((rows[to]?.startMs ?? span.endMs) < addition.span.startMs) to++;
      if (to > from)
        segments.push(...toSegments(rows.slice(from, to), basis, nativeLengthSec, sources));
      segments.push(addition);
      from = to;
      addition = additions[++i];
    }
    segments.push(...toSegments(rows.slice(from), basis, nativeLengthSec, sources));
  }
  segments.push(...additions.slice(i));
  return { gaps: series.gaps, segments };
}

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
