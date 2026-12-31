/**
 * @fileoverview Returns generation by fuel for grid regions over a window, with wind and solar
 * forecasts where an operator publishes them.
 * @module mcp-server/tools/definitions/get-generation
 */

import { tool, z } from '@cyanheads/mcp-ts-core';
import { eiaNotices } from '@/mcp-server/tools/shared/eia-notices.js';
import { ALL_SOURCES_UNAVAILABLE, INVALID_WINDOW } from '@/mcp-server/tools/shared/errors.js';
import {
  forecastNotPublishedGuidance,
  seriesGuidance,
} from '@/mcp-server/tools/shared/guidance.js';
import {
  allFailed,
  basisNotices,
  eiaTotalNotices,
  type RegionRead,
  readRegions,
  readsIn,
  regionsIn,
  resolveRegions,
  wholeAuthorities,
} from '@/mcp-server/tools/shared/regions.js';
import { formatRegionResults } from '@/mcp-server/tools/shared/render.js';
import {
  checkWindow,
  clampLimit,
  dataEnrichment,
  eiaTotalOutput,
  fuelMwOutput,
  gapOutput,
  intervalInput,
  isStuck,
  itemsInput,
  missingAuthoritiesOutput,
  nextStart,
  optionalNumber,
  outcomeFields,
  outcomeOutput,
  ROW_LIMIT_CAP,
  regionOutput,
  resolveWindow,
  roundMinutes,
  roundMw,
  roundShare,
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
  retryAfter,
  sourcesOf,
  wordList,
} from '@/mcp-server/tools/shared/series-results.js';
import { getCanvasBridge } from '@/services/canvas-bridge/canvas-bridge.js';
import { createCallScope, splitRows } from '@/services/grid/call-scope.js';
import { addDays, dayBounds, localDate } from '@/services/grid/clock.js';
import { type Emissions, emissionValues, withEmissions } from '@/services/grid/emissions.js';
import { FUELS, nativeFuelLabels } from '@/services/grid/fuels.js';
import { getGridService } from '@/services/grid/grid-service.js';
import {
  type GenerationSummary,
  hourlyGeneration,
  summarizeGeneration,
  totalMw,
} from '@/services/grid/intervals.js';
import { ownFeed } from '@/services/grid/planner.js';
import type {
  CallScope,
  Fuel,
  GenerationRow,
  RenewableForecastRow,
  Series,
  Span,
  Window,
} from '@/services/grid/types.js';
import { regionText } from '@/services/places/bundled-places.js';
import type { RegionMatch } from '@/services/places/types.js';

/** The day EIA's files gained columns for storage and geothermal, and split pumped storage off. */
const EIA_COLUMNS_CHANGED = '2024-07-01';

const fuelName = z.enum(FUELS);

/** `Natural Gas` and `natural gas` are `natural_gas`. */
const fuelInput = z.preprocess(
  (value) =>
    typeof value === 'string'
      ? value
          .trim()
          .toLowerCase()
          .replace(/[\s-]+/g, '_')
      : value,
  fuelName,
);

const emissionFields = {
  co2_tonnes: optionalNumber(
    'Estimated tonnes of CO2 from local generation, excluding imports. Absent for unknown fuel, missing factors or incomplete window totals.',
  ),
  co2_lb_per_mwh: optionalNumber(
    'Estimated pounds of CO2 per MWh of positive generation. Absent without an estimate or positive generation.',
  ),
};

function toEmissions(emissions: Emissions | undefined) {
  const { co2_tonnes, co2_lb_per_mwh } = emissionValues(emissions);
  return {
    ...(co2_tonnes !== undefined && { co2_tonnes: roundMw(co2_tonnes) }),
    ...(co2_lb_per_mwh !== undefined && { co2_lb_per_mwh: roundMw(co2_lb_per_mwh) }),
  };
}

const rowOutput = z
  .object({
    ...rowFields,
    ...emissionFields,
    missing_authorities: missingAuthoritiesOutput,
    mw: fuelMwOutput,
    imports_mw: z
      .number()
      .optional()
      .describe('Net imports the operator lists beside generation, in MW. Not in total_mw.'),
    total_mw: z
      .number()
      .describe('Sum of every fuel the source reports, storage included, whatever fuels asks for.'),
    eia_total_mw: eiaTotalOutput,
    estimated_fuels: z
      .array(fuelName)
      .optional()
      .describe('Fuels EIA filled in or replaced in this interval.'),
  })
  .describe('One interval.');

const forecastRowOutput = z
  .object({
    ...rowFields,
    forecast: z
      .enum(['day_ahead', 'latest'])
      .describe('day_ahead was made the day before; latest is the newest one.'),
    wind_mw: z.number().optional().describe('Forecast wind generation, in MW.'),
    solar_mw: z.number().optional().describe('Forecast solar generation, in MW.'),
  })
  .describe('One forecast for one hour.');

const summaryOutput = z
  .object({
    ...emissionFields,
    average_total_mw: z.number().describe('Average generation of all fuels, in MW.'),
    average_imports_mw: optionalNumber(
      'Average net imports the operator lists beside generation, in MW. Not in average_total_mw or the shares. Absent unless every interval lists them.',
    ),
    fuels: z
      .array(
        z
          .object({
            fuel: fuelName.describe('The fuel.'),
            average_mw: z
              .number()
              .describe(
                'Its average over all of minutes_covered, in MW. Time in which the source lists none of it counts as zero, so the fuels add up to average_total_mw.',
              ),
            share: z
              .number()
              .optional()
              .describe(
                'Its part of the sum of positive averages, from 0 to 1. Imports are not counted. Absent for a fuel whose average is negative.',
              ),
          })
          .describe('One fuel.'),
      )
      .describe('Each fuel over the window, largest first.'),
    minutes_covered: z.number().describe('Minutes of the window with data.'),
    minutes_expected: z.number().describe('Minutes in the window.'),
  })
  .describe('The whole window, from native intervals, whatever the page.');

const FORECAST_OUTCOMES = [
  'ok',
  'partial',
  'no_data',
  'forecast_not_published',
  'upstream_unavailable',
] as const;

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
    fuel_labels: z
      .array(
        z
          .object({
            fuel: fuelName.describe('The fuel, as named here.'),
            native_labels: z
              .array(z.string())
              .describe('Each source, then its own labels for this fuel, added together.'),
          })
          .describe('One fuel.'),
      )
      .optional()
      .describe('What the sources behind the rows call each fuel.'),
    sources: z.array(sourceOutput).optional().describe('The reports behind the rows.'),
    gaps: z.array(gapOutput).optional().describe('Every stretch of the window without data.'),
    forecast_outcome: outcomeOutput(FORECAST_OUTCOMES)
      .optional()
      .describe('The same for the wind and solar forecast. Present with include_forecast.'),
    forecast_rows: z
      .array(forecastRowOutput)
      .optional()
      .describe('One page of wind and solar forecasts, by the same limit and offset.'),
    forecast_rows_total: z.number().int().optional().describe('Forecast rows read, on every page.'),
    forecast_sources: z
      .array(sourceOutput)
      .optional()
      .describe('The reports behind the forecast rows.'),
    forecast_gaps: z
      .array(gapOutput)
      .optional()
      .describe(
        'Every stretch of the window without a wind and solar forecast, or where one of the two could not be read.',
      ),
    ...outcomeFields,
  })
  .describe('One region.');

type Result = z.infer<typeof resultOutput>;

/* ── Wind and solar forecasts ───────────────────────────────────────── */

/** Each region's forecast from its operator. A region whose operator publishes none has no entry. */
async function readForecasts(
  regions: readonly RegionMatch[],
  windowOf: (region: RegionMatch) => Window,
  call: CallScope,
): Promise<ReadonlyMap<string, Series<RenewableForecastRow>>> {
  const { operators } = getGridService();
  const nowMs = Date.now();
  const found = await Promise.all(
    regions.map(async (region) => {
      const operator = ownFeed(operators, 'generation', region, nowMs)?.operator;
      const series = await operator?.renewableForecast?.(region, windowOf(region), call);
      if (!operator || !series) return [];
      const gaps = series.gaps.map((gap) => ({ ...gap, source: operator.id }));
      return [[region.key, { ...series, gaps }] as const];
    }),
  );
  return new Map(found.flat());
}

function forecastOutcome(
  series: Series<RenewableForecastRow> | undefined,
): (typeof FORECAST_OUTCOMES)[number] {
  if (!series) return 'forecast_not_published';
  const outcome = seriesOutcome(series);
  // Forecasts never come from EIA.
  return outcome === 'needs_eia_key' ? 'no_data' : outcome;
}

function forecastGuidance(
  region: RegionMatch,
  series: Series<RenewableForecastRow> | undefined,
): string | undefined {
  if (!series) return forecastNotPublishedGuidance(region, getGridService().config);
  const text = seriesGuidance({
    asked: 'generation',
    gapsIn: 'forecast_gaps',
    id: region.key,
    series,
    source: 'EIA',
  });
  return text && `Wind and solar forecast: ${text}`;
}

/* ── Results ────────────────────────────────────────────────────────── */

/** For a window after now whose forecast was read: calling again later isn't what's left to do. */
const AHEAD_GUIDANCE =
  'This window is still to come, so nothing in it has been generated yet. forecast_rows has the wind and solar forecast for it.';

type Wanted = (fuel: Fuel) => boolean;

/** The window as applied. For the latest interval, it is that interval, or the one that is missing. */
const appliedSpan = ({ series, window }: RegionRead<GenerationRow>): Span | undefined =>
  window.kind === 'range' ? window : (series.segments[0]?.span ?? series.gaps[0]);

function toSummary(
  {
    averageImportsMw,
    averageTotalMw,
    emissions,
    fuels,
    minutesCovered,
    minutesExpected,
  }: GenerationSummary,
  isWanted: Wanted,
): z.infer<typeof summaryOutput> {
  return {
    average_total_mw: roundMw(averageTotalMw),
    ...toEmissions(emissions),
    ...(averageImportsMw !== undefined && { average_imports_mw: roundMw(averageImportsMw) }),
    fuels: fuels
      .filter(({ fuel }) => isWanted(fuel))
      .map(({ averageMw, fuel, share }) => ({
        fuel,
        average_mw: roundMw(averageMw),
        ...(share !== undefined && { share: roundShare(share) }),
      })),
    minutes_covered: roundMinutes(minutesCovered),
    minutes_expected: roundMinutes(minutesExpected),
  };
}

function toRow(
  row: GenerationRow,
  isWanted: Wanted,
  timeZone: string,
  segment?: number,
): z.infer<typeof rowOutput> {
  const estimated = row.estimatedFuels?.filter(isWanted) ?? [];
  const mw: z.infer<typeof fuelMwOutput> = {};
  for (const fuel of FUELS) {
    const value = row.mw[fuel];
    if (value !== undefined && isWanted(fuel)) mw[fuel] = roundMw(value);
  }
  return {
    ...toRowTimes(row, timeZone, segment),
    ...(row.missingAuthorities && { missing_authorities: row.missingAuthorities }),
    mw,
    ...(row.importsMw !== undefined && { imports_mw: roundMw(row.importsMw) }),
    total_mw: roundMw(totalMw(row)),
    ...toEmissions(row.emissions),
    ...(row.eiaTotalMw !== undefined && { eia_total_mw: roundMw(row.eiaTotalMw) }),
    ...(estimated.length > 0 && { estimated_fuels: estimated }),
  };
}

const fuelsIn = ({ segments }: Series<GenerationRow>): ReadonlySet<Fuel> =>
  new Set(
    segments.flatMap(({ rows }) => {
      const found = new Set<Fuel>();
      for (const { mw } of rows) for (const fuel of FUELS) if (fuel in mw) found.add(fuel);
      return [...found];
    }),
  );

function toFuelLabels(series: Series<GenerationRow>, isWanted: Wanted): Result['fuel_labels'] {
  const present = fuelsIn(series);
  const sources = sourcesOf([series]);
  return FUELS.filter((fuel) => present.has(fuel) && isWanted(fuel)).map((fuel) => ({
    fuel,
    native_labels: sources.flatMap((source) => {
      const labels = nativeFuelLabels(source, fuel);
      return labels.length > 0 ? `${source}: ${labels.join(', ')}` : [];
    }),
  }));
}

/* ── Notices ────────────────────────────────────────────────────────── */

const EITHER = new Intl.ListFormat('en', { type: 'disjunction' });

/** The fuels that one of a region's sources lists and another doesn't. */
function partlyListed(
  { match, series }: RegionRead<GenerationRow>,
  fuels: readonly Fuel[],
): string[] {
  const all = fuelsIn(series);
  const bySource = Map.groupBy(series.segments, ({ sources }) => sources[0]?.source);
  return Array.from(bySource).flatMap(([source, segments]) => {
    const own = fuelsIn({ gaps: [], segments });
    const missing = FUELS.filter(
      (fuel) => all.has(fuel) && !own.has(fuel) && (fuels.length === 0 || fuels.includes(fuel)),
    );
    if (missing.length === 0) return [];
    const theirs = missing.length > 1 ? 'their averages and shares' : 'its average and share';
    return `${source} lists no ${EITHER.format(missing)} for ${regionText(match.region)} here, so ${theirs} over the window run low.`;
  });
}

/** What to know about the numbers before using them. */
function dataNotices(
  reads: readonly RegionRead<GenerationRow>[],
  fuels: readonly Fuel[],
): string[] {
  const fromEia = reads.flatMap(({ match, series: { segments } }) =>
    segments
      .filter(({ sources }) => sources.some(({ source }) => source === 'EIA'))
      .map(({ span }) => ({ region: match.region, span })),
  );
  const crossesChange = fromEia.some(({ region, span }) => {
    const { startMs } = dayBounds(EIA_COLUMNS_CHANGED, region.timeZone);
    return span.startMs < startMs && span.endMs > startMs;
  });
  const unreported = reads.flatMap(({ match, series }) => {
    const present = fuelsIn(series);
    const missing = present.size > 0 ? fuels.filter((fuel) => !present.has(fuel)) : [];
    return missing.length > 0
      ? `${wordList(sourcesOf([series]))} reports no ${wordList(missing)} for ${regionText(match.region)} here.`
      : [];
  });
  return [
    ...basisNotices(reads.map(({ series }) => series)),
    ...eiaNotices(
      reads.map(({ match, series }) => ({ key: match.region.key, generation: series })),
    ),
    ...(reads.some(({ series }) => series.segments.some(({ rows }) => rows.length > 0))
      ? [
          "CO2 estimates cover local production from coal, gas and oil using EIA's annual average factors. They exclude other fuels, storage and imports. Unknown fuel or missing factors leave estimates blank. A window total requires an estimate for every interval.",
        ]
      : []),
    ...eiaTotalNotices(reads.map(({ match, series }) => ({ region: match.region, series }))),
    ...new Set(reads.flatMap((read) => partlyListed(read, fuels))),
    ...(fromEia.some(({ region }) => ['CISO', 'US48', 'EIA:CAL'].includes(region.key))
      ? [
          "In EIA's data for CISO, other appears to include batteries: battery is empty, and other runs strongly negative around midday.",
        ]
      : []),
    ...(reads.some(({ series }) => fuelsIn(series).has('dual_fuel'))
      ? [
          'NYISO counts units that can burn gas or oil as dual_fuel. EIA counts most of their output as natural_gas, so add the two to compare. CO2 estimates count dual_fuel as gas.',
        ]
      : []),
    ...(crossesChange
      ? [
          `EIA's fuel columns changed on ${EIA_COLUMNS_CHANGED}. Before that day, storage and geothermal have no column of their own, and pumped storage is inside hydro.`,
        ]
      : []),
    ...(unreported.length > 0
      ? [
          `${[...new Set(unreported)].join(' ')} usgrid_list_reference with topic "fuels" lists what each source reports.`,
        ]
      : []),
  ];
}

/* ── The tool ───────────────────────────────────────────────────────── */

export const getGenerationTool = tool('usgrid_get_generation', {
  description:
    'Get electricity generation by fuel for grid regions over a window, with each fuel\'s average and share, estimated CO2 emissions and pounds per MWh. Storage is negative while charging. Set include_forecast for wind and solar forecasts where the operator publishes them. Use source "eia" to compare regions on one basis.',
  annotations: { readOnlyHint: true, openWorldHint: true },
  enrichment: dataEnrichment,
  errors: [INVALID_WINDOW, ALL_SOURCES_UNAVAILABLE],

  input: z.object({
    regions: itemsInput(
      'Grid operator ("ERCOT"), state ("Texas"), city ("Chicago"), county ("Cook County, IL"), EIA code ("PJM"), EIA region ("EIA:FLA") or Lower 48 ("US48"). A place inside a region gets the whole region\'s generation. The first 10 distinct entries are read.',
    ),
    ...windowInputs('the latest interval'),
    interval: intervalInput,
    fuels: z
      .array(fuelInput)
      .optional()
      .describe('Keep only these fuels in rows and averages. Totals still count every fuel.'),
    include_forecast: z
      .boolean()
      .default(false)
      .describe(
        'Also return wind and solar forecasts, which CAISO, ERCOT, and SPP publish. Send start for the hours ahead: without it, only the hour in progress has a forecast. With start and no end, the window then runs through tomorrow.',
      ),
    source: sourceInput,
    limit: rowLimitInput,
    offset: rowOffsetInput,
    stage: stageInput.describe(
      'Also store every row of generation read, at the chosen interval and with every fuel, as one table for SQL. Forecast rows are not stored.',
    ),
  }),

  output: z.object({
    results: z.array(resultOutput).describe('One entry per region, in the order given.'),
    ...pageFields,
  }),

  async handler(input, ctx) {
    checkWindow(input);
    const call = createCallScope(ctx);
    const { planner } = getGridService();
    const nowMs = Date.now();
    const { deferred, processed } = splitItems(input.regions);
    const { limit, notice: clamped } = clampLimit(input.limit, ROW_LIMIT_CAP);
    const paging = { limit, offset: input.offset };
    const fuels = input.fuels ?? [];
    const isWanted: Wanted = (fuel) => fuels.length === 0 || fuels.includes(fuel);

    const items = wholeAuthorities(
      await resolveRegions(processed, call),
      (whole, part) =>
        `No source publishes generation below a balancing authority, so this is all of ${whole}. usgrid_get_load has demand for ${part}.`,
    );
    const windowOf = ({ timeZone }: RegionMatch): Window => {
      const tomorrow = addDays(localDate(nowMs, timeZone), 1);
      const openEndMs = input.include_forecast ? dayBounds(tomorrow, timeZone).endMs : nowMs;
      return resolveWindow(input, timeZone, openEndMs);
    };
    const regions = regionsIn(items);
    const scope = splitRows(call, regions.length * (input.include_forecast ? 2 : 1));
    const [found, forecasts] = await Promise.all([
      readRegions(items, windowOf, (together, window) =>
        planner.generation(together, window, input.source, scope),
      ),
      input.include_forecast ? readForecasts(regions, windowOf, scope) : undefined,
    ]);
    const hasForecast = [...(forecasts?.values() ?? [])].some(
      ({ segments }) => segments.length > 0,
    );
    const failure = hasForecast ? undefined : allFailed(found);
    if (failure) {
      const { data, literals, message } = failure;
      throw ctx.fail('all_sources_unavailable', message, data, { literals });
    }

    const answers = found.map((item) => {
      if (item.unresolved) return item;
      const { match, window } = item;
      const series = withEmissions(match.region.authority, item.series);
      // The latest interval is shown as it is, not as an hour with a few minutes in it.
      const interval = window.kind === 'latest' ? 'native' : input.interval;
      const rows = atInterval(series, interval, hourlyGeneration);
      const forecast = forecasts?.get(match.region.key);
      return {
        ...item,
        series,
        forecast,
        forecastPage: forecast && pageOf(forecast, paging),
        page: pageOf(rows, paging),
        rows,
      };
    });
    const reads = readsIn(answers);
    const pages = pagesOf(
      reads.flatMap(({ forecast, forecastPage, page, series }) => [
        { gaps: series.gaps, total: page.total },
        ...(forecast && forecastPage ? [{ gaps: forecast.gaps, total: forecastPage.total }] : []),
      ]),
      paging,
    );
    const staged = input.stage
      ? await getCanvasBridge().stage(ctx, {
          kind: 'generation',
          queryParams: input,
          items: reads.map(({ match, rows }) => ({ region: match.region, series: rows })),
        })
      : undefined;
    enrichPages(ctx, {
      cap: limit,
      pages,
      shown: reads.reduce(
        (sum, { forecastPage, page }) => sum + page.rows.length + (forecastPage?.rows.length ?? 0),
        0,
      ),
      notices: [
        clamped,
        ...dataNotices(reads, fuels),
        staged?.stored === false ? staged.notice : undefined,
      ],
    });

    return {
      results: answers.map((answer): Result => {
        if (answer.unresolved) return answer.unresolved;
        const { forecast, forecastPage, match, page, requested, rows, series } = answer;
        const { region } = match;
        const span = appliedSpan(answer);
        const summary = span && summarizeGeneration(series, span);
        const details = outcomeDetails({
          asked: 'generation',
          id: region.key,
          series,
          // Every gap from the planner names its source, so this one is never quoted.
          source: 'EIA',
        });
        const stops = [series, forecast].map((read) =>
          read && !isStuck(read) ? nextStart(read.gaps) : undefined,
        );
        const [stop] = stops.filter((time) => time !== undefined).sort();
        const wait = retryAfter([...series.gaps, ...(forecast?.gaps ?? [])]);
        const outcome = seriesOutcome(series);
        const isForecastAlone =
          outcome === 'no_data' && span && span.startMs >= nowMs && forecastPage?.total;
        const guidance = [
          isForecastAlone ? AHEAD_GUIDANCE : details.guidance,
          input.include_forecast ? forecastGuidance(region, forecast) : undefined,
        ].filter((text) => text !== undefined);
        return {
          requested,
          outcome,
          region: toRegion(match),
          ...(span && { window: toWindow(span) }),
          ...(summary && { summary: toSummary(summary, isWanted) }),
          rows: page.rows.map(({ row, segment }) => toRow(row, isWanted, region.timeZone, segment)),
          rows_total: page.total,
          fuel_labels: toFuelLabels(series, isWanted),
          sources: toSources(rows.segments),
          gaps: toGaps(series.gaps),
          ...(input.include_forecast && { forecast_outcome: forecastOutcome(forecast) }),
          ...(forecast &&
            forecastPage && {
              forecast_rows: forecastPage.rows.map(({ row, segment }) => ({
                ...toRowTimes(row, region.timeZone, segment),
                forecast: row.forecast,
                ...(row.windMw !== undefined && { wind_mw: roundMw(row.windMw) }),
                ...(row.solarMw !== undefined && { solar_mw: roundMw(row.solarMw) }),
              })),
              forecast_rows_total: forecastPage.total,
              forecast_sources: toSources(forecast.segments),
              forecast_gaps: toGaps(forecast.gaps),
            }),
          ...details,
          ...(guidance.length > 0 && { guidance: guidance.join(' ') }),
          ...(stop !== undefined && { next_start: stop }),
          ...(wait !== undefined && { retry_after_seconds: wait }),
        };
      }),
      ...(pages.nextOffset !== undefined && { next_offset: pages.nextOffset }),
      ...(deferred.length > 0 && { deferred }),
      ...(staged?.stored && { dataset: staged.dataset }),
    };
  },

  format: formatRegionResults,
});
