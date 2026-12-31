/**
 * @fileoverview New England telemetry, the latest load forecast, and current system conditions.
 * @module services/operators/isone-regional
 */
import { z } from '@cyanheads/mcp-ts-core';
import { addDays, dayBounds, localDate, localDates } from '@/services/grid/clock.js';
import { fuelForLabel, isFuel, warnOfFuels } from '@/services/grid/fuels.js';
import {
  type Block,
  currentInterval,
  cut,
  endOf,
  hourOf,
  inside,
  newestOnly,
  toBlockSeries,
  toSegments,
} from '@/services/grid/series.js';
import type {
  CallScope,
  GenerationRow,
  LoadRow,
  OperatorModule,
  SourceRef,
  Span,
  Window,
} from '@/services/grid/types.js';
import { unexpectedReply } from '@/services/net/fetch.js';
import { readUnits } from '@/services/net/unit-cache.js';
import {
  begin,
  dayPath,
  EASTERN,
  FIVE_MIN_MS,
  historyStart,
  timestamp,
  type WebService,
  webScope,
} from './isone-web.js';
import { type LoadForecast, withGapForecasts } from './load-rows.js';
import type { OperatorBudgets } from './operator-deps.js';
import { tryRead } from './reply.js';

const HOUR_MS = 3600000;
const demand = z.object({ BeginDate: timestamp, LoadMw: z.number() });
const flow = z.object({
  BeginDate: timestamp,
  ActualFlow: z.number().nullable(),
  Location: z.object({ '@LocId': z.coerce.string() }),
});
const fuel = z.object({ BeginDate: timestamp, GenMw: z.number(), FuelCategory: z.string().min(1) });
const condition = z.object({ ReportedArea: z.string(), SystemCondition: z.string().trim().min(1) });

/** The three Quebec, three New York and one New Brunswick interfaces. */
const TIES = new Set(['4010', '4011', '4012', '4013', '4014', '4017', '4018']);

function netFlows(date: string, rows: z.infer<typeof flow>[], report: string) {
  const totals = new Map<number, number>();
  for (const [stamp, group] of Map.groupBy(rows, (row) => row.BeginDate)) {
    const ms = begin(date, stamp, report, FIVE_MIN_MS);
    if (
      group.length !== TIES.size ||
      new Set(group.map((row) => row.Location['@LocId'])).size !== TIES.size
    )
      continue;
    let total = 0;
    for (const { Location, ActualFlow } of group) {
      if (!TIES.has(Location['@LocId']) || ActualFlow === null) {
        total = Number.NaN;
        break;
      }
      total += ActualFlow;
    }
    if (Number.isFinite(total)) totals.set(ms, total);
  }
  return totals;
}

function timeSeries(date: string, rows: z.infer<typeof demand>[], report: string, stepMs: number) {
  const values = new Map<number, number>();
  for (const row of rows) {
    const ms = begin(date, row.BeginDate, report, stepMs);
    if (values.has(ms)) throw unexpectedReply(report, 'duplicate interval');
    values.set(ms, row.LoadMw);
  }
  return values;
}

function regionSpan(kind: 'load' | 'generation', now: number): Span {
  const today = localDate(now, EASTERN);
  return {
    startMs: historyStart(now),
    endMs: dayBounds(kind === 'load' ? addDays(today, 2) : today, EASTERN).endMs,
  };
}

/** A failure of the optional service still leaves time for the planner to read EIA. */
function failed(service: WebService) {
  return { reason: service.refused() ? 'key_rejected' : 'upstream_unavailable' } as const;
}

/** The last hour spans midnight while the first readings of the new day are still to come. */
function requested(window: Window, now: number) {
  return window.kind === 'range' ? window : { startMs: now - HOUR_MS, endMs: now + 1 };
}

/** The registered service covers the whole balancing authority only. */
export function createRegionalFeeds(
  service: WebService,
  { latest, loadAndGeneration: budget }: OperatorBudgets,
): Pick<OperatorModule, 'coverage' | 'load' | 'generation' | 'status'> {
  const load = service.resource(
    budget,
    'five-minute system load',
    'FiveMinSystemLoads',
    'FiveMinSystemLoad',
    demand,
  );
  const forecasts = service.resource(
    budget,
    'hourly load forecast',
    'HourlyLoadForecasts',
    'HourlyLoadForecast',
    demand,
  );
  const flows = service.resource(
    budget,
    'five-minute external flows',
    'ExternalFlows',
    'ExternalFlow',
    flow,
  );
  const mix = service.resource(budget, 'generation by fuel', 'GenFuelMixes', 'GenFuelMix', fuel);
  const status = service.resource(
    latest,
    'power system conditions',
    'PowerSystemConditions',
    'PowerSystemCondition',
    condition,
  );

  async function loadDay(
    date: string,
    scope: CallScope,
    now: number,
    latestOnly: boolean,
    predictionsByHour: Map<number, LoadForecast>,
  ): Promise<Block<LoadRow>[]> {
    const day = dayBounds(date, EASTERN);
    const path = dayPath(date);
    const future = day.startMs > now;
    const [actual, forecast, external] = await Promise.all([
      future
        ? undefined
        : tryRead(scope, (call) => load(call, `/fiveminutesystemload/day/${path}`)),
      tryRead(scope, async (call) => {
        const data = await forecasts(call, `/hourlyloadforecast/day/${path}`);
        return {
          source: data.source,
          values: timeSeries(date, data.rows, data.source.report, HOUR_MS),
        };
      }),
      future
        ? undefined
        : tryRead(scope, async (call) => {
            const data = await flows(call, `/fiveminuteexternalflow/day/${path}`);
            return { source: data.source, values: netFlows(date, data.rows, data.source.report) };
          }),
    ]);
    const predictions = forecast.ok ? forecast.value.values : new Map<number, number>();
    const ties = external?.ok ? external.value.values : undefined;
    const forecastSources: SourceRef[] =
      forecast.ok && predictions.size
        ? [{ ...forecast.value.source, basis: 'forecast', supplies: 'latest forecast' }]
        : [];
    const sources: SourceRef[] = [];
    const rows: LoadRow[] = [];
    if (!latestOnly) {
      for (const [ms, latestForecastMw] of predictions) {
        predictionsByHour.set(ms, { latestForecastMw, sources: forecastSources });
      }
    }
    if (actual?.ok) {
      const values = timeSeries(date, actual.value.rows, actual.value.source.report, FIVE_MIN_MS);
      for (const [startMs, demandMw] of values) {
        const latestForecastMw = predictions.get(hourOf(startMs));
        const netInterchangeMw = ties?.get(startMs);
        rows.push({
          startMs,
          demandMw,
          lengthSec: 300,
          ...(latestForecastMw !== undefined && { latestForecastMw }),
          ...(netInterchangeMw !== undefined && { netInterchangeMw }),
        });
      }
      rows.sort((a, b) => a.startMs - b.startMs);
      const unavailable = service.refused()
        ? ' (ISO-NE refused the ISO Express account for a related feed)'
        : '';
      sources.push({
        ...actual.value.source,
        report: actual.value.source.report + unavailable,
        supplies: 'demand',
      });
      if (external?.ok && rows.some((r) => r.netInterchangeMw !== undefined))
        sources.push({ ...external.value.source, supplies: 'net interchange' });
      if (rows.some((r) => r.latestForecastMw !== undefined)) sources.push(...forecastSources);
    }
    const last = rows.at(-1);
    const until = latestOnly
      ? day.endMs
      : Math.min(day.endMs, Math.max(day.startMs, hourOf(now), last ? endOf(last) : 0));
    const blocks: Block<LoadRow>[] = [
      {
        ...day,
        endMs: until,
        rows,
        sources,
        lengthSec: 300,
        ...(actual && !actual.ok && { why: failed(service) }),
      },
    ];
    if (until < day.endMs) {
      const ahead: LoadRow[] = [];
      for (const [t, latestForecastMw] of predictions) {
        const startMs = Math.max(t, until);
        if (startMs < t + HOUR_MS)
          ahead.push({ startMs, lengthSec: (t + HOUR_MS - startMs) / 1000, latestForecastMw });
      }
      blocks.push({
        ...day,
        startMs: until,
        lengthSec: 3600,
        rows: ahead.sort((a, b) => a.startMs - b.startMs),
        sources: forecastSources,
        ...(!forecast.ok && { why: failed(service) }),
      });
    }
    return blocks;
  }

  async function samples(date: string, scope: CallScope) {
    const { source, rows } = await mix(scope, `/genfuelmix/day/${dayPath(date)}`);
    const unknown = new Set<string>();
    const byTime = new Map<number, GenerationRow['mw']>();
    for (const row of rows) {
      const ms = begin(date, row.BeginDate, source.report, 1000);
      const mw = byTime.get(ms) ?? {};
      const label = fuelForLabel('ISO-NE', row.FuelCategory);
      if (!label) unknown.add(row.FuelCategory);
      const key = label && isFuel(label) ? label : 'unknown';
      mw[key] = (mw[key] ?? 0) + row.GenMw;
      byTime.set(ms, mw);
    }
    warnOfFuels(scope, source.report, unknown);
    return {
      source,
      points: Array.from(byTime, ([startMs, mw]) => ({ startMs, mw })).sort(
        (a, b) => a.startMs - b.startMs,
      ),
    };
  }

  return {
    coverage(kind, region, now) {
      return region.key === 'ISNE' ? regionSpan(kind, now) : undefined;
    },
    async status(call) {
      const { source, rows } = await status(webScope(call), '/powersystemconditions/current');
      const found = rows.find((r) => r.ReportedArea === 'New England');
      if (!found) throw unexpectedReply(source.report, 'no New England condition');
      return { condition: found.SystemCondition, source };
    },
    async load(_region, window, call) {
      const scope = webScope(call);
      const now = Date.now();
      const span = requested(window, now);
      const coverage = regionSpan('load', now);
      const read = cut(span, coverage);
      const dates = localDates(read, EASTERN);
      const predictions = new Map<number, LoadForecast>();
      const replies = await readUnits(scope, dates, 1, (date) =>
        loadDay(date, scope, now, window.kind === 'latest', predictions),
      );
      const blocks = dates.flatMap((date, i): Block<LoadRow>[] => {
        const response = replies[i];
        return response?.ok
          ? response.value
          : [{ ...dayBounds(date, EASTERN), lengthSec: 300, why: failed(service) }];
      });
      if (read.endMs < span.endMs)
        blocks.push({
          startMs: Math.max(read.endMs, span.startMs),
          endMs: span.endMs,
          lengthSec: 3600,
        });
      const series = toBlockSeries(
        blocks,
        span,
        { basis: 'telemetry' },
        { historyMs: coverage.startMs, settledMs: hourOf(now) },
      );
      if (window.kind === 'latest') return newestOnly(series, currentInterval(FIVE_MIN_MS));
      // Count both the five-minute observations and the hours with forecasts alone.
      const load = withGapForecasts(series, (ms) => predictions.get(ms), now);
      const over = load.segments.flatMap(({ rows }) => rows)[call.rowsPerSeries];
      if (!over) return load;
      const kept = { ...span, endMs: over.startMs };
      return {
        segments: load.segments.flatMap(({ rows, basis, nativeLengthSec, sources }) =>
          toSegments(inside(rows, kept), basis, nativeLengthSec, sources),
        ),
        gaps: [
          ...load.gaps
            .filter((gap) => gap.startMs < kept.endMs)
            .map((gap) => ({ ...gap, ...cut(gap, kept) })),
          { startMs: kept.endMs, endMs: span.endMs, reason: 'row_ceiling' },
        ],
      };
    },
    async generation(_region, window, call) {
      const scope = webScope(call);
      const now = Date.now();
      const span = requested(window, now);
      const coverage = regionSpan('generation', now);
      const read = cut(span, coverage);
      const dates = localDates(read, EASTERN);
      const first = dates[0];
      const before = first && addDays(first, -1);
      const days =
        before && dayBounds(before, EASTERN).startMs >= coverage.startMs
          ? [before, ...dates]
          : dates;
      const replies = await readUnits(scope, days, 3, (date) => samples(date, scope));
      const blocks: Block<GenerationRow>[] = [];
      let left = call.rowsPerSeries;
      for (const [index, date] of days.entries()) {
        const day = dayBounds(date, EASTERN);
        if (day.endMs <= read.startMs) continue;
        const response = replies[index];
        if (!response?.ok) {
          blocks.push({ ...day, lengthSec: 300, why: failed(service) });
          continue;
        }
        const { points, source } = response.value;
        const previous = replies[index - 1];
        const prior = previous?.ok ? previous.value.points.at(-1) : undefined;
        const sources = [source];
        const rows: GenerationRow[] = [];
        if (prior && previous?.ok && points[0] && points[0].startMs > day.startMs) {
          sources.push(previous.value.source);
          rows.push({
            startMs: day.startMs,
            lengthSec: (points[0].startMs - day.startMs) / 1000,
            mw: prior.mw,
          });
        }
        for (const [i, point] of points.entries()) {
          const endMs = points[i + 1]?.startMs ?? Math.min(day.endMs, now);
          if (endMs > point.startMs)
            rows.push({ ...point, lengthSec: (endMs - point.startMs) / 1000 });
        }
        const own = inside(rows, read);
        const over = own[left];
        blocks.push({
          ...day,
          endMs: over?.startMs ?? day.endMs,
          lengthSec: 300,
          rows: own.slice(0, left),
          sources,
        });
        if (over) {
          blocks.push({
            startMs: over.startMs,
            endMs: span.endMs,
            lengthSec: 300,
            why: { reason: 'row_ceiling' },
          });
          break;
        }
        left -= own.length;
      }
      if (read.endMs < span.endMs)
        blocks.push({
          startMs: Math.max(read.endMs, span.startMs),
          endMs: span.endMs,
          lengthSec: 300,
        });
      const series = toBlockSeries(
        blocks,
        span,
        { basis: 'telemetry' },
        { historyMs: coverage.startMs, settledMs: hourOf(now) },
      );
      return window.kind === 'latest' ? newestOnly(series, currentInterval(FIVE_MIN_MS)) : series;
    },
  };
}
