/**
 * @fileoverview Returns demand, demand forecasts, and net interchange for grid regions over a window.
 * @module mcp-server/tools/definitions/get-load
 */

import { tool, z } from '@cyanheads/mcp-ts-core';
import { eiaNotices } from '@/mcp-server/tools/shared/eia-notices.js';
import { ALL_SOURCES_UNAVAILABLE, INVALID_WINDOW } from '@/mcp-server/tools/shared/errors.js';
import {
  FLOW_SIGNS,
  neighborFields,
  seriesToPage,
  toNeighborResult,
} from '@/mcp-server/tools/shared/neighbors.js';
import {
  allFailed,
  basisNotices,
  chargingNotices,
  type RegionRead,
  readRegions,
  readsIn,
  regionsIn,
  resolveRegions,
} from '@/mcp-server/tools/shared/regions.js';
import { formatRegionResults } from '@/mcp-server/tools/shared/render.js';
import {
  checkWindow,
  clampLimit,
  dataEnrichment,
  gapOutput,
  intervalInput,
  itemsInput,
  missingAuthoritiesOutput,
  optionalNumber,
  outcomeFields,
  outcomeOutput,
  ROW_LIMIT_CAP,
  regionOutput,
  resolveWindow,
  roundMinutes,
  roundMw,
  rowFields,
  rowLimitInput,
  rowOffsetInput,
  seriesOutcome,
  sourceInput,
  sourceOutput,
  splitItems,
  stageInput,
  toGaps,
  toRegion,
  toRowTimes,
  toSources,
  toStartTimes,
  toWindow,
  windowInputs,
  windowOutput,
} from '@/mcp-server/tools/shared/schemas.js';
import {
  atInterval,
  enrichPages,
  outcomeDetails,
  pageFields,
  pageOf,
  pagesOf,
} from '@/mcp-server/tools/shared/series-results.js';
import { getCanvasBridge } from '@/services/canvas-bridge/canvas-bridge.js';
import { byRespondent } from '@/services/eia/aggregates.js';
import { createCallScope, splitRows } from '@/services/grid/call-scope.js';
import { dayBounds, localDate } from '@/services/grid/clock.js';
import { getGridService } from '@/services/grid/grid-service.js';
import {
  forecastError,
  hourlyLoad,
  type LoadSummary,
  newestForecast,
  summarizeLoad,
} from '@/services/grid/intervals.js';
import { ownFeed, SPP_LOAD_DAYS } from '@/services/grid/planner.js';
import { hourOf } from '@/services/grid/series.js';
import type { LoadRow, Window } from '@/services/grid/types.js';
import { regionText } from '@/services/places/bundled-places.js';
import type { RegionMatch } from '@/services/places/types.js';

/** Past this share of mean demand, a mean absolute error says the forecast isn't a benchmark. */
const POOR_FORECAST_SHARE = 0.15;

const rowOutput = z
  .object({
    ...rowFields,
    missing_authorities: missingAuthoritiesOutput,
    demand_mw: optionalNumber(
      'Demand, in MW. Absent for hours without a usable figure, such as those still to come.',
    ),
    day_ahead_forecast_mw: optionalNumber('Demand forecast made the day before, in MW.'),
    latest_forecast_mw: optionalNumber("The operator's newest demand forecast, in MW."),
    error_mw: optionalNumber(
      'Demand minus the day-ahead forecast, in MW, or minus the latest forecast where there is no day-ahead one. Positive means demand came in above the forecast. Absent on an estimated row.',
    ),
    net_interchange_mw: optionalNumber(
      'Net interchange in MW, positive for exports. EIA reports it hourly. ISO-NE sums the actual flows at its external interfaces.',
    ),
    estimated: z
      .boolean()
      .optional()
      .describe('True when EIA filled in the demand or replaced an implausible value.'),
    reported_demand_mw: optionalNumber(
      'On an estimated row, the demand the authority itself reported, in MW, when it reported any.',
    ),
  })
  .describe('One interval.');

const summaryOutput = z
  .object({
    peak: z
      .object({
        mw: z.number().describe('Highest demand, in MW.'),
        interval_start: z.string().describe('Start of that interval, in UTC.'),
        interval_start_local: z.string().describe('The same on the local clock.'),
        day_ahead_forecast_mw: optionalNumber('Day-ahead forecast for that interval, in MW.'),
        error_mw: optionalNumber('Demand minus forecast for that interval, in MW.'),
        net_interchange_mw: optionalNumber('Net interchange in that interval, in MW.'),
        estimated: z.boolean().optional().describe('True when EIA filled in this demand.'),
      })
      .optional()
      .describe('The interval with the highest demand, the earliest on a tie.'),
    forecast_peak: z
      .object({
        mw: z.number().describe('Highest forecast demand, in MW.'),
        interval_start: z.string().describe('Start of that interval, in UTC.'),
        interval_start_local: z.string().describe('The same on the local clock.'),
        forecast_kind: z
          .enum(['day_ahead', 'latest'])
          .describe('Which forecast it is. The latest is used where there is one.'),
      })
      .optional()
      .describe('The interval with the highest forecast, past or ahead.'),
    mean_demand_mw: optionalNumber('Mean demand, in MW.'),
    mean_error_mw: optionalNumber('Mean of demand minus forecast, in MW. Its sign shows a lean.'),
    mean_absolute_error_mw: optionalNumber(
      'Mean size of the forecast error, in MW, whatever its sign.',
    ),
    error_rows: z
      .number()
      .int()
      .describe('Native intervals with both measured demand and a forecast.'),
    error_forecast_kind: z
      .enum(['day_ahead', 'latest', 'mixed'])
      .optional()
      .describe('Forecast the errors are against. mixed means some intervals had only the latest.'),
    estimated_rows: z.number().int().describe('Native intervals whose demand EIA estimated.'),
    minutes_covered: z
      .number()
      .describe('Minutes of the window with demand, or with a forecast where still to come.'),
    minutes_expected: z.number().describe('Minutes in the window.'),
  })
  .describe('The whole window, from native intervals, whatever the page.');

const resultOutput = z
  .object({
    requested: z.string().describe('The entry in regions this answers.'),
    outcome: outcomeOutput([
      'ok',
      'partial',
      'no_data',
      'ambiguous',
      'not_found',
      'needs_eia_key',
      'upstream_unavailable',
    ]),
    region: regionOutput.optional(),
    window: windowOutput.optional(),
    summary: summaryOutput.optional(),
    rows: z.array(rowOutput).optional().describe('One page of intervals, oldest first.'),
    rows_total: z.number().int().optional().describe('Rows read for this region, on every page.'),
    sources: z.array(sourceOutput).optional().describe('The reports behind the rows.'),
    gaps: z.array(gapOutput).optional().describe('Every stretch of the window without data.'),
    ...outcomeFields,
    ...neighborFields,
  })
  .describe('One region.');

type Result = z.infer<typeof resultOutput>;

/* ── Windows ────────────────────────────────────────────────────────── */

/** The end of the last hour with a forecast: as far as the operator's feed reaches, else today. */
function forecastEndMs(region: RegionMatch, source: 'auto' | 'eia', nowMs: number): number {
  const { operators } = getGridService();
  const feed = source === 'auto' ? ownFeed(operators, 'load', region, nowMs) : undefined;
  const { timeZone } = region;
  return feed?.covered.endMs ?? dayBounds(localDate(nowMs, timeZone), timeZone).endMs;
}

/** Finds a region's window. Without `end` it runs to the region's own last forecast hour. */
function windowFinder(
  regions: readonly RegionMatch[],
  input: { end?: string | undefined; source: 'auto' | 'eia'; start?: string | undefined },
  nowMs: number,
): (region: RegionMatch) => Extract<Window, { kind: 'range' }> {
  const lastMs = Math.max(...regions.map((region) => forecastEndMs(region, input.source, nowMs)));
  return (region) => {
    const { timeZone } = region;
    const window = resolveWindow(input, timeZone, lastMs);
    const endMs = forecastEndMs(region, input.source, nowMs);
    if (window.kind === 'latest') {
      const { startMs } = dayBounds(localDate(nowMs, timeZone), timeZone);
      return { kind: 'range', startMs, endMs };
    }
    // A start past this region's forecasts can still be inside another's.
    const isOpen = input.end === undefined && window.startMs < endMs;
    return isOpen ? { ...window, endMs } : window;
  };
}

/* ── Results ────────────────────────────────────────────────────────── */

function toSummary(summary: LoadSummary, timeZone: string): z.infer<typeof summaryOutput> {
  const { errorBasis, forecastPeak, peak } = summary;
  const { meanAbsoluteErrorMw, meanDemandMw, meanErrorMw } = summary;
  return {
    ...(peak && {
      peak: {
        mw: roundMw(peak.mw),
        ...toStartTimes(peak.startMs, timeZone),
        ...(peak.dayAheadForecastMw !== undefined && {
          day_ahead_forecast_mw: roundMw(peak.dayAheadForecastMw),
        }),
        ...(peak.errorMw !== undefined && { error_mw: roundMw(peak.errorMw) }),
        ...(peak.netInterchangeMw !== undefined && {
          net_interchange_mw: roundMw(peak.netInterchangeMw),
        }),
        ...(peak.estimated && { estimated: true }),
      },
    }),
    ...(forecastPeak && {
      forecast_peak: {
        mw: roundMw(forecastPeak.mw),
        ...toStartTimes(forecastPeak.startMs, timeZone),
        forecast_kind: forecastPeak.basis,
      },
    }),
    ...(meanDemandMw !== undefined && { mean_demand_mw: roundMw(meanDemandMw) }),
    ...(meanErrorMw !== undefined && { mean_error_mw: roundMw(meanErrorMw) }),
    ...(meanAbsoluteErrorMw !== undefined && {
      mean_absolute_error_mw: roundMw(meanAbsoluteErrorMw),
    }),
    error_rows: summary.errorRows,
    ...(errorBasis && { error_forecast_kind: errorBasis }),
    estimated_rows: summary.estimatedRows,
    minutes_covered: roundMinutes(summary.minutesCovered),
    minutes_expected: roundMinutes(summary.minutesExpected),
  };
}

function toRow(row: LoadRow, timeZone: string, segment?: number): z.infer<typeof rowOutput> {
  const { dayAheadForecastMw, demandMw, latestForecastMw, netInterchangeMw, reportedDemandMw } =
    row;
  const error = forecastError(row);
  return {
    ...toRowTimes(row, timeZone, segment),
    ...(row.missingAuthorities && { missing_authorities: row.missingAuthorities }),
    ...(demandMw !== undefined && { demand_mw: roundMw(demandMw) }),
    ...(dayAheadForecastMw !== undefined && {
      day_ahead_forecast_mw: roundMw(dayAheadForecastMw),
    }),
    ...(latestForecastMw !== undefined && { latest_forecast_mw: roundMw(latestForecastMw) }),
    ...(error && { error_mw: roundMw(error.errorMw) }),
    ...(netInterchangeMw !== undefined && { net_interchange_mw: roundMw(netInterchangeMw) }),
    ...(row.estimated && { estimated: true }),
    ...(reportedDemandMw !== undefined && { reported_demand_mw: roundMw(reportedDemandMw) }),
  };
}

/** A region that was read, with its rows at the interval asked for. */
type LoadRead = RegionRead<LoadRow> & { summary?: LoadSummary | undefined };

/** SPP's regions, whose day-ahead forecast at EIA isn't the one SPP works with. */
const SPP_AUTHORITIES: ReadonlySet<string> = new Set(['SWPP', 'SWPW']);

const usesEiaForecast = ({ match, series }: LoadRead): boolean =>
  SPP_AUTHORITIES.has(match.region.authority) &&
  series.segments.some(
    ({ rows, sources }) =>
      sources.some(({ source, supplies }) => source === 'EIA' && supplies !== 'demand') &&
      rows.some(({ dayAheadForecastMw }) => dayAheadForecastMw !== undefined),
  );

/** An area whose source lacks some of its forecasts, and not all. */
function forecastHoles({ match, series }: LoadRead): string[] {
  const hours = new Map<number, boolean>();
  for (const row of series.segments.flatMap(({ rows }) => rows)) {
    if (row.demandMw === undefined) continue;
    const hour = hourOf(row.startMs);
    hours.set(hour, hours.get(hour) || newestForecast(row) !== undefined);
  }
  const without = [...hours.values()].filter((hasForecast) => !hasForecast).length;
  return without === 0 || without === hours.size
    ? []
    : [
        `${regionText(match.region)} has no forecast for ${without} of its ${hours.size} hours with demand, so the errors leave those out.`,
      ];
}

/** An area with hours whose demand EIA filled in, though both numbers are there to compare. */
function filledHours({ match, summary }: LoadRead): string[] {
  const hours = summary?.estimatedRows ?? 0;
  return hours === 0
    ? []
    : [
        `EIA filled in the demand of ${regionText(match.region)} for ${hours} ${hours === 1 ? 'hour' : 'hours'}, often with the forecast itself, so those hours have no error.`,
      ];
}

/** Which way the signs point, for a reader who has only the numbers. */
function signNotices(reads: readonly LoadRead[]): string[] {
  const hasInterchange = reads.some(({ series }) =>
    series.segments.some(({ rows }) => rows.some((row) => row.netInterchangeMw !== undefined)),
  );
  return [
    ...(reads.some(({ summary }) => summary && summary.errorRows > 0)
      ? ['error_mw is demand minus forecast.']
      : []),
    ...(hasInterchange
      ? ['net_interchange_mw is generation minus demand: above zero is a net export.']
      : []),
  ];
}

/** What to know about the numbers before using them. */
function dataNotices(reads: readonly LoadRead[]): string[] {
  const charging = chargingNotices(
    reads.map(({ match, series }) => ({ region: match.region, series })),
  );
  // EIA has none for a sub-region either.
  const lacksInterchange = reads.some(
    ({ match, series: { segments } }) =>
      match.region.subRegion === undefined &&
      segments.some(({ sources }) =>
        sources.some(({ source, basis }) => source !== 'EIA' && basis !== 'forecast'),
      ) &&
      !segments.some(({ rows }) => rows.some((row) => row.netInterchangeMw !== undefined)),
  );
  const poorForecasts = new Map(
    reads.flatMap(({ match, summary }): [string, string][] => {
      const { meanAbsoluteErrorMw = 0, meanDemandMw = 0 } = summary ?? {};
      if (meanAbsoluteErrorMw <= POOR_FORECAST_SHARE * meanDemandMw) return [];
      const id = regionText(match.region);
      return [
        [
          id,
          `The forecast for ${id} missed demand by ${Math.round(meanAbsoluteErrorMw)} MW on average, against a mean demand of ${Math.round(meanDemandMw)} MW, so it may not be a usable benchmark.`,
        ],
      ];
    }),
  );
  return [
    ...basisNotices(reads.map(({ series }) => series)),
    ...(lacksInterchange
      ? [
          getGridService().operators.get('ISO-NE')?.load
            ? 'For regions without an operator interchange figure, set source to "eia" for hourly net interchange.'
            : 'Net interchange comes only from EIA. Set source to "eia" to get it.',
        ]
      : []),
    ...(reads.some(usesEiaForecast)
      ? [
          `EIA's day-ahead forecast for SPP's regions is a poor benchmark: it tends to run well above demand. SPP's own forecast is used with source "auto", for up to ${SPP_LOAD_DAYS} days at a time, back to January 1 of last year.`,
        ]
      : []),
    ...charging,
    ...(charging.length > 0 &&
    reads.some(({ match }) => match.region.authority === 'CISO') &&
    getGridService().operators.has('CAISO')
      ? ['CAISO\'s own demand for CISO leaves charging out too, and source "auto" reads it.']
      : []),
    ...poorForecasts.values(),
    ...new Set([...reads.flatMap(forecastHoles), ...reads.flatMap(filledHours)]),
    ...signNotices(reads),
  ];
}

/* ── The tool ───────────────────────────────────────────────────────── */

export const getLoadTool = tool('usgrid_get_load', {
  description:
    'Get electricity demand, day-ahead and latest forecasts, forecast error, and net interchange for grid regions, past or ahead. Covers every balancing authority in the Lower 48 that serves demand, and sub-regions such as Chicago or New York City. Recent hours for areas without a public operator feed need an EIA key on the server; the result says how far the keyless data runs. Set include_neighbors for the flows to and from each neighbor. Use source "eia" to compare regions on one basis.',
  annotations: { readOnlyHint: true, openWorldHint: true },
  enrichment: dataEnrichment,
  errors: [INVALID_WINDOW, ALL_SOURCES_UNAVAILABLE],

  input: z.object({
    regions: itemsInput(
      'Grid operator ("ERCOT"), state ("Texas"), city ("Chicago"), county ("Cook County, IL"), EIA code ("PJM", "PJM:CE"), EIA region ("EIA:FLA") or Lower 48 ("US48"). The first 10 distinct entries are read.',
    ),
    ...windowInputs('today through the last forecast hour'),
    interval: intervalInput,
    include_neighbors: z
      .boolean()
      .default(false)
      .describe(
        "Also return each region's hourly imports from and exports to its neighbors, which EIA has for every whole balancing authority since 2015-07-01. They run to a day or two ago, so send start and end: today has none yet.",
      ),
    source: sourceInput,
    limit: rowLimitInput,
    offset: rowOffsetInput,
    stage: stageInput.describe(
      'Also store every row read, at the chosen interval, as one table for SQL. Flows to neighbors are not stored.',
    ),
  }),

  output: z.object({
    results: z.array(resultOutput).describe('One entry per region, in the order given.'),
    ...pageFields,
  }),

  async handler(input, ctx) {
    checkWindow(input);
    const call = createCallScope(ctx);
    const { eia, planner } = getGridService();
    const nowMs = Date.now();
    const { deferred, processed } = splitItems(input.regions);
    const { limit, notice: clamped } = clampLimit(input.limit, ROW_LIMIT_CAP);
    const paging = { limit, offset: input.offset };

    const items = await resolveRegions(processed, call);
    const regions = regionsIn(items);
    const scope = splitRows(call, regions.length);
    const windowOf = windowFinder(regions, input, nowMs);
    const found = await readRegions(items, windowOf, (together, window) =>
      planner.load(together, window, input.source, scope),
    );
    // After the demand, whose reads then have the call's time to themselves.
    const flows = input.include_neighbors
      ? await eia.flows(
          regions
            .filter(
              ({ subRegion, authority }) => subRegion === undefined && !byRespondent.has(authority),
            )
            .map((region) => ({ ...region, ...windowOf(region) })),
          scope,
        )
      : undefined;
    const hasFlows = [...(flows?.values() ?? [])].some(({ segments }) =>
      segments.some(({ rows }) => rows.length > 0),
    );
    const failure = hasFlows ? undefined : allFailed(found);
    if (failure) {
      const { data, literals, message } = failure;
      throw ctx.fail('all_sources_unavailable', message, data, { literals });
    }

    const answers = found.map((item) => {
      if (item.unresolved) return item;
      const { match, series } = item;
      const rows = atInterval(series, input.interval, hourlyLoad);
      const window = windowOf(match.region);
      const summary = summarizeLoad(series, window, nowMs);
      const toPage = seriesToPage(rows, flows?.get(match.region.key));
      const shown = pageOf(toPage, paging);
      return { ...item, page: pageOf(rows, paging), rows, shown, summary, toPage, window };
    });
    const reads = readsIn(answers);
    const pages = pagesOf(
      reads.map(({ shown, toPage }) => ({ gaps: toPage.gaps, total: shown.total })),
      paging,
    );
    const staged = input.stage
      ? await getCanvasBridge().stage(ctx, {
          kind: 'load',
          queryParams: input,
          items: reads.map(({ match, rows }) => ({ region: match.region, series: rows })),
        })
      : undefined;

    enrichPages(ctx, {
      cap: limit,
      pages,
      shown: reads.reduce((sum, { shown }) => sum + shown.rows.length, 0),
      notices: [
        clamped,
        ...dataNotices(reads),
        ...eiaNotices(
          reads.map(({ match, series }) => ({
            key: match.region.key,
            load: series,
            flows: flows?.get(match.region.key),
          })),
        ),
        hasFlows ? FLOW_SIGNS : undefined,
        staged?.stored === false ? staged.notice : undefined,
      ],
    });
    return {
      results: answers.map((answer): Result => {
        if (answer.unresolved) return answer.unresolved;
        const { match, page, requested, rows, series, shown, summary, window } = answer;
        const { key, timeZone } = match.region;
        return {
          requested,
          outcome: seriesOutcome(series),
          region: toRegion(match),
          window: toWindow(window),
          ...(summary && { summary: toSummary(summary, timeZone) }),
          rows: page.rows.map(({ row, segment }) => toRow(row, timeZone, segment)),
          rows_total: page.total,
          sources: toSources(rows.segments),
          gaps: toGaps(series.gaps),
          // Every gap from the planner names its source, so this one is never quoted.
          ...outcomeDetails({ asked: 'demand', id: key, series, source: 'EIA' }),
          ...(flows &&
            toNeighborResult(match.region, flows.get(key), {
              loads: series.segments.flatMap((segment) => segment.rows),
              page: shown.rows.map(({ row }) => row),
            })),
        };
      }),
      ...(pages.nextOffset !== undefined && { next_offset: pages.nextOffset }),
      ...(deferred.length > 0 && { deferred }),
      ...(staged?.stored && { dataset: staged.dataset }),
    };
  },

  format: formatRegionResults,
});
