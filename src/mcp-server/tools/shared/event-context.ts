/**
 * @fileoverview The conditions beside a price event: demand and generation of the region that the
 * peak's location is in, in the hour before the peak's hour and in that hour.
 * @module mcp-server/tools/shared/event-context
 */

import { z } from '@cyanheads/mcp-ts-core';
import { getGridService } from '@/services/grid/grid-service.js';
import { forecastError, hourlyGeneration, hourlyLoad } from '@/services/grid/intervals.js';
import { cut, hourOf, inside } from '@/services/grid/series.js';
import type {
  CallScope,
  GenerationRow,
  Interval,
  LoadRow,
  LocationRecord,
  Series,
  Span,
} from '@/services/grid/types.js';
import { findPoint, marketRegion, regionOf, regionText } from '@/services/places/bundled-places.js';
import type { RegionMatch } from '@/services/places/types.js';
import { eiaNotices } from './eia-notices.js';
import { seriesGuidance } from './guidance.js';
import { foundFor } from './regions.js';
import {
  eiaTotalOutput,
  fuelMwOutput,
  outcomeOutput,
  reportsOf,
  roundMw,
  seriesOutcome,
  sourceOutput,
  toStartTimes,
} from './schemas.js';
import { atInterval } from './series-results.js';

const HOUR_MS = 3_600_000;

const conditionsOutput = z
  .object({
    interval_start: z.string().describe('Start of the hour, in UTC.'),
    interval_start_local: z.string().describe('Start of the hour on the local clock.'),
    outcome: outcomeOutput([
      'ok',
      'partial',
      'no_data',
      'needs_eia_key',
      'upstream_unavailable',
    ]).describe(
      'Whether demand and generation were read for this hour. partial: some of either is missing. Any other value names why there is neither. context_guidance says what to do.',
    ),
    demand_mw: z.number().optional().describe('Mean demand, in MW.'),
    day_ahead_forecast_mw: z
      .number()
      .optional()
      .describe('Demand forecast made the day before, in MW.'),
    latest_forecast_mw: z.number().optional().describe('Newest demand forecast, in MW.'),
    error_mw: z
      .number()
      .optional()
      .describe(
        'Demand minus the day-ahead forecast, or minus the latest one where there is no day-ahead forecast, in MW.',
      ),
    estimated: z
      .boolean()
      .optional()
      .describe('True when EIA filled in this demand, which then has no error.'),
    mw: fuelMwOutput.optional(),
    eia_total_mw: eiaTotalOutput,
    imports_mw: z
      .number()
      .optional()
      .describe('Imports that the source lists beside generation, in MW. Not part of mw.'),
  })
  .describe('One hour.');

/** Fields of the event itself, because an object of their own would nest the fuels a level deeper. */
export const contextFields = {
  context: z
    .array(conditionsOutput)
    .optional()
    .describe(
      "What the grid was doing in the hour before the peak's hour, then in the peak's hour. It does not say what caused the price.",
    ),
  context_region: z
    .string()
    .optional()
    .describe("ID of the grid region in context, which the peak's location is in."),
  context_region_name: z.string().optional().describe('Name of that region.'),
  context_guidance: z
    .string()
    .optional()
    .describe('Caveats on the figures and what to do about missing conditions.'),
  context_sources: z.array(sourceOutput).optional().describe('Where the conditions came from.'),
};

export type EventContext = z.infer<z.ZodObject<typeof contextFields>>;

type HourOutcome = z.infer<typeof conditionsOutput>['outcome'];

/** What to call an hour that has neither demand nor generation, the one to act on first. */
const EMPTY_ORDER = ['upstream_unavailable', 'partial', 'needs_eia_key', 'no_data'] as const;

function hourOutcome(load: Series<Interval>, generation: Series<Interval>): HourOutcome {
  const outcomes = [seriesOutcome(load), seriesOutcome(generation)];
  if (outcomes.every((outcome) => outcome === 'ok')) return 'ok';
  const hasRows = [load, generation].some(({ segments }) =>
    segments.some(({ rows }) => rows.length > 0),
  );
  if (hasRows) return 'partial';
  return EMPTY_ORDER.find((outcome) => outcomes.includes(outcome)) ?? 'no_data';
}

/** The part of a series in one hour. */
const inHour = <Row extends Interval>(
  { gaps, segments }: Series<Row>,
  hour: Span,
): Series<Row> => ({
  segments: segments.map((segment) => ({ ...segment, rows: inside(segment.rows, hour) })),
  gaps: gaps
    .map((gap) => ({ ...gap, ...cut(gap, hour) }))
    .filter(({ endMs, startMs }) => startMs < endMs),
});

function toConditions(
  load: Series<LoadRow>,
  generation: Series<GenerationRow>,
  hour: Span,
  timeZone: string,
): z.infer<typeof conditionsOutput> {
  const [demand, fuels] = [inHour(load, hour), inHour(generation, hour)];
  const row = atInterval(demand, 'hourly', hourlyLoad).segments[0]?.rows[0];
  const mix = atInterval(fuels, 'hourly', hourlyGeneration).segments[0]?.rows[0];
  const error = row && forecastError(row);
  return {
    ...toStartTimes(hour.startMs, timeZone),
    outcome: hourOutcome(demand, fuels),
    ...(row?.demandMw !== undefined && { demand_mw: roundMw(row.demandMw) }),
    ...(row?.dayAheadForecastMw !== undefined && {
      day_ahead_forecast_mw: roundMw(row.dayAheadForecastMw),
    }),
    ...(row?.latestForecastMw !== undefined && {
      latest_forecast_mw: roundMw(row.latestForecastMw),
    }),
    ...(error && { error_mw: roundMw(error.errorMw) }),
    ...(row?.estimated && { estimated: true }),
    ...(mix && {
      mw: Object.fromEntries(Object.entries(mix.mw).map(([fuel, mw]) => [fuel, roundMw(mw)])),
    }),
    ...(mix?.eiaTotalMw !== undefined && { eia_total_mw: roundMw(mix.eiaTotalMw) }),
    ...(mix?.importsMw !== undefined && { imports_mw: roundMw(mix.importsMw) }),
  };
}

/** The authority that a price point is in. A node's list doesn't say, so it gets its market's. */
export function authorityOf({ id, market }: LocationRecord): RegionMatch {
  const bundled = findPoint(id, market);
  return bundled ? regionOf(bundled.authority) : marketRegion(market);
}

export async function readContext(
  region: RegionMatch,
  peakMs: number,
  timeZone: string,
  call: CallScope,
): Promise<EventContext> {
  const { planner } = getGridService();
  const hourMs = hourOf(peakMs);
  const window = { kind: 'range', startMs: hourMs - HOUR_MS, endMs: hourMs + HOUR_MS } as const;
  const [loads, mixes] = await Promise.all([
    planner.load([region], window, 'auto', call),
    planner.generation([region], window, 'auto', call),
  ]);
  const load = foundFor(loads, region.key);
  const generation = foundFor(mixes, region.key);
  const guide = (asked: 'demand' | 'generation', series: Series<Interval>) =>
    // Every gap from the planner names its source, so this one is never quoted.
    seriesGuidance({ asked, gapsIn: 'none', id: region.key, series, source: 'EIA' });
  const [forLoad, forGeneration] = [guide('demand', load), guide('generation', generation)];
  // Past the end of EIA's files, what to do about generation repeats all there is to do about demand.
  const isRepeated = forLoad !== undefined && forGeneration?.startsWith(forLoad);
  const guidance = [
    isRepeated ? undefined : forLoad,
    forGeneration,
    ...eiaNotices([{ key: region.key, demandOnly: load, generation }]),
  ]
    .filter(Boolean)
    .join(' ');
  return {
    context: [hourMs - HOUR_MS, hourMs].map((startMs) =>
      toConditions(load, generation, { startMs, endMs: startMs + HOUR_MS }, timeZone),
    ),
    context_region: regionText(region),
    context_region_name: region.name,
    ...(guidance && { context_guidance: guidance }),
    context_sources: reportsOf([...load.segments, ...generation.segments]),
  };
}
