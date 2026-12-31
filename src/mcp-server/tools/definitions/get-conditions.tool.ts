/**
 * @fileoverview Reports what the grid is doing now in each region: demand against forecast, today's
 * peak, generation by fuel, prices, and the operator's status, each with its own time and source.
 * @module mcp-server/tools/definitions/get-conditions
 */

import { tool, z } from '@cyanheads/mcp-ts-core';
import { McpError } from '@cyanheads/mcp-ts-core/errors';
import { eiaNotices } from '@/mcp-server/tools/shared/eia-notices.js';
import {
  ALL_SOURCES_UNAVAILABLE,
  describeFailures,
  type FailedItem,
} from '@/mcp-server/tools/shared/errors.js';
import {
  hiddenPeakGuidance,
  ISONE_ACCOUNT_TEXT,
  noMarketGuidance,
  notAskedGuidance,
  nothingNowGuidance,
  priceNotCoveredGuidance,
  type SeriesQuestion,
  upstreamUnavailableGuidance,
} from '@/mcp-server/tools/shared/guidance.js';
import { MARKET_TYPES } from '@/mcp-server/tools/shared/prices.js';
import {
  chargingNotices,
  eiaTotalNotices,
  foundFor,
  readByRegion,
  regionsIn,
  resolveRegions,
  wholeAuthorities,
} from '@/mcp-server/tools/shared/regions.js';
import { formatRegionResults } from '@/mcp-server/tools/shared/render.js';
import {
  dataEnrichment,
  eiaTotalOutput,
  fuelMwOutput,
  itemsInput,
  type Outcome,
  optionalNumber,
  outcomeFields,
  outcomeOutput,
  priceOutcome,
  regionOutput,
  roundMinutes,
  roundMw,
  roundPrice,
  roundShare,
  SOURCE_IDS,
  sourceOutput,
  splitItems,
  toRegion,
  toStartTimes,
} from '@/mcp-server/tools/shared/schemas.js';
import { outcomeDetails, pageFields } from '@/mcp-server/tools/shared/series-results.js';
import { GENERATION_ONLY_AUTHORITIES } from '@/services/eia/authorities.js';
import { createCallScope, splitRows } from '@/services/grid/call-scope.js';
import { dayBounds, localDate, localIso, utcIso } from '@/services/grid/clock.js';
import { FUELS } from '@/services/grid/fuels.js';
import { type GridService, getGridService } from '@/services/grid/grid-service.js';
import {
  forecastError,
  summarizeGeneration,
  summarizeLoad,
  totalMw,
} from '@/services/grid/intervals.js';
import { endOf, missingGaps } from '@/services/grid/series.js';
import type {
  CallScope,
  Fuel,
  GenerationRow,
  Interval,
  LoadRow,
  MarketType,
  OperatorId,
  OperatorStatus,
  PriceRow,
  Series,
  SourceId,
  SourceRef,
  Span,
  Window,
} from '@/services/grid/types.js';
import { type FailedRead, failedRead } from '@/services/net/fetch.js';
import { OPERATOR_IDS } from '@/services/operators/operator-ids.js';
import { pointsIn, pointText, regionText } from '@/services/places/bundled-places.js';
import type { RegionMatch, TradingPointRow } from '@/services/places/types.js';

const HOUR_MS = 3_600_000;
const LATEST: Window = { kind: 'latest' };

/* ── Output ─────────────────────────────────────────────────────────── */

const BLOCK_OUTCOMES = [
  'ok',
  'partial',
  'no_data',
  'not_published',
  'needs_eia_key',
  'price_not_covered',
  'no_market',
  'upstream_unavailable',
] as const satisfies readonly Outcome[];
type BlockOutcome = (typeof BLOCK_OUTCOMES)[number];

const BLOCKS = ['demand', 'peak', 'generation', 'prices', 'status'] as const;
type Block = (typeof BLOCKS)[number];

const blockFields = {
  outcome: z
    .enum(BLOCK_OUTCOMES)
    .describe(
      'What happened to this block. partial has a part missing, or time ran out before it was read; no_data means the source has nothing for it now; not_published means no source has it for this region; any other value but ok names why there is no data.',
    ),
  guidance: outcomeFields.guidance,
  available_through: outcomeFields.available_through,
  retry_after_seconds: outcomeFields.retry_after_seconds,
};

const publisherOutput = z
  .enum(SOURCE_IDS)
  .optional()
  .describe('Who published it. sources has the report.');

const forecastKindOutput = z
  .enum(['day_ahead', 'latest'])
  .optional()
  .describe("day_ahead was made the day before; latest is the operator's newest one.");

const demandOutput = z
  .object({
    ...blockFields,
    demand_mw: optionalNumber('Demand in the newest interval measured, in MW.'),
    forecast_mw: optionalNumber('Demand forecast for that interval, in MW.'),
    forecast_kind: forecastKindOutput,
    error_mw: optionalNumber('Demand minus forecast, in MW. Positive means demand is above it.'),
    as_of: z.string().optional().describe('Start of that interval, in UTC.'),
    source: publisherOutput,
  })
  .describe('Demand now.');

const peakOutput = z
  .object({
    ...blockFields,
    forecast_peak_mw: optionalNumber('Highest demand forecast for today, in MW.'),
    forecast_kind: forecastKindOutput,
    interval_start: z.string().optional().describe('Start of the forecast peak, in UTC.'),
    interval_start_local: z.string().optional().describe('The same on the local clock.'),
    observed_peak_mw: optionalNumber('Highest demand measured so far today, in MW.'),
    observed_at: z.string().optional().describe('Start of that interval, in UTC.'),
    observed_at_local: z.string().optional().describe('The same on the local clock.'),
    source: publisherOutput,
  })
  .describe("Today's peak, by the region's local date.");

const sharesOutput = z
  .object(
    Object.fromEntries(
      FUELS.map((fuel) => [fuel, z.number().optional().describe(`Share of ${fuel}.`)]),
    ) as Record<Fuel, z.ZodOptional<z.ZodNumber>>,
  )
  .describe(
    "Each fuel's part of the sum of the positive ones, from 0 to 1. A fuel below zero, such as a charging battery, has none.",
  );

const generationOutput = z
  .object({
    ...blockFields,
    mw: fuelMwOutput.optional(),
    shares: sharesOutput.optional(),
    total_mw: optionalNumber('Sum of every fuel, storage included, in MW.'),
    eia_total_mw: eiaTotalOutput,
    imports_mw: optionalNumber(
      'Net imports the operator lists beside generation, in MW. Not in total_mw.',
    ),
    as_of: z.string().optional().describe('Start of the interval measured, in UTC.'),
    source: publisherOutput,
  })
  .describe('Generation by fuel now.');

const priceOutput = (description: string) =>
  z
    .object({
      price: z.number().describe('Price, in USD/MWh.'),
      interval_start: z.string().describe('Start of the interval it is for, in UTC.'),
      interval_start_local: z.string().describe('The same on the local clock.'),
      minutes: z.number().describe('Length of that interval, in minutes.'),
      source: z.enum(OPERATOR_IDS).describe('Who published it. sources has the report.'),
    })
    .optional()
    .describe(description);

const pricesOutput = z
  .object({
    ...blockFields,
    location_id: z
      .string()
      .optional()
      .describe('Id of the hub, zone, or load point. Send it to usgrid_get_prices for more.'),
    name: z.string().optional().describe('Its name.'),
    real_time: priceOutput('Newest real-time price.'),
    day_ahead: priceOutput('Day-ahead price for the hour in progress.'),
  })
  .describe('Prices at one location, or why the region has none.');

const statusOutput = z
  .object({
    ...blockFields,
    condition: z.string().optional().describe("The operator's own words for its state."),
    emergency_level: z
      .number()
      .optional()
      .describe('Energy emergency alert level, where the operator states one. 0 is none.'),
    as_of: z.string().optional().describe('When the operator posted it, in UTC.'),
    source: publisherOutput,
  })
  .describe(
    "The operator's stated condition. ERCOT, NYISO and the registered ISO-NE service publish one.",
  );

const reportOutput = sourceOutput
  .pick({ source: true, report: true, url: true, supplies: true })
  .extend({
    blocks: z.array(z.enum(BLOCKS)).describe('The blocks that use this report.'),
    published_at: sourceOutput.shape.published_at,
    retrieved_at: sourceOutput.shape.retrieved_at,
  })
  .describe('One report behind the blocks.');

const resultOutput = z
  .object({
    requested: z.string().describe('The entry in regions this answers.'),
    outcome: outcomeOutput([
      ...BLOCK_OUTCOMES.filter((outcome) => outcome !== 'not_published'),
      'ambiguous',
      'not_found',
    ]).describe(
      'ok when every block has what is published for this region, partial when only some have or time ran out, and otherwise why there is nothing. Each block has its own outcome and guidance.',
    ),
    region: regionOutput.optional(),
    demand: demandOutput.optional(),
    peak: peakOutput.optional(),
    generation: generationOutput.optional(),
    prices: z.array(pricesOutput).optional().describe("Prices at the region's main locations."),
    status: statusOutput.optional(),
    sources: z.array(reportOutput).optional().describe('The reports behind the blocks.'),
    ...outcomeFields,
  })
  .describe('One region.');

type Result = z.infer<typeof resultOutput>;
type Report = z.infer<typeof reportOutput>;

/* ── Reading ────────────────────────────────────────────────────────── */

/** NYISO has no hub. These are western New York, the Hudson Valley, and New York City. */
const NYISO_ZONES: ReadonlySet<string> = new Set(['ZONA', 'ZONG', 'ZONJ']);

/** Where a region is priced: its hubs, or the one point a western utility has. */
function pricePoints(region: RegionMatch): readonly TradingPointRow[] {
  const points = pointsIn(region);
  const main = points.filter(({ type }) => type === 'hub' || type === 'western_load_point');
  if (main.length > 0) return main;
  return points.filter(({ subRegion }) => subRegion !== undefined && NYISO_ZONES.has(subRegion));
}

const priceKey = ({ id, market }: TradingPointRow, type: MarketType) => `${market}|${id}|${type}`;

/** The newest price of every point the regions need, by `priceKey()`. One request serves a market. */
async function readPrices(
  { operators }: GridService,
  regions: readonly RegionMatch[],
  call: CallScope,
): Promise<ReadonlyMap<string, Series<PriceRow>>> {
  const points = new Map(regions.flatMap(pricePoints).map((point) => [pointText(point), point]));
  const byMarket = Map.groupBy(points.values(), ({ market }) => market);
  const found = await Promise.all(
    Array.from(byMarket).flatMap(([market, own]) =>
      MARKET_TYPES.map(async (type) => {
        const asked = own.filter(({ marketTypes }) => marketTypes.includes(type));
        const operator = operators.get(market);
        if (!operator || asked.length === 0) return [];
        const ids = asked.map(({ id }) => id);
        const series = await operator.prices(ids, type, LATEST, call);
        return asked.map((point) => [priceKey(point, type), foundFor(series, point.id)] as const);
      }),
    ),
  );
  return new Map(found.flat());
}

type StatusRead = { failed: FailedRead; refused: boolean } | { status: OperatorStatus };

/** Each operator's status. One that publishes none, or isn't in use, has no entry. */
async function readStatuses(
  { operators }: GridService,
  regions: readonly RegionMatch[],
  call: CallScope,
): Promise<ReadonlyMap<OperatorId, StatusRead>> {
  const markets = [...new Set(regions.flatMap(({ market }) => market ?? []))];
  const found = await Promise.all(
    markets.map(async (market): Promise<[OperatorId, StatusRead][]> => {
      const reading = operators.get(market)?.status?.(call);
      if (!reading) return [];
      try {
        return [[market, { status: await reading }]];
      } catch (error) {
        return [
          [
            market,
            {
              failed: failedRead(error, call),
              refused: error instanceof McpError && error.data?.reason === 'key_rejected',
            },
          ],
        ];
      }
    }),
  );
  return new Map(found.flat());
}

/* ── Blocks ─────────────────────────────────────────────────────────── */

interface BlockHead {
  available_through?: string;
  guidance?: string;
  outcome: BlockOutcome;
  retry_after_seconds?: number;
}

/** A block's outcome, and what to do about any but `ok`. This tool takes no window of its own. */
function toHead(question: SeriesQuestion): BlockHead {
  const { asked, id, series } = question;
  const gaps = missingGaps(series);
  const hasRows = series.segments.length > 0;
  if (hasRows && gaps.length === 0) return { outcome: 'ok' };
  const { guidance, next_start: _, ...details } = outcomeDetails(question);
  const stop = gaps.find(({ reason }) => reason === 'time_budget');
  if (stop) {
    const guidance = notAskedGuidance(stop.source ?? question.source, stop.retryAfterSec);
    return { outcome: 'partial', ...details, guidance };
  }
  const failed = gaps.find(({ reason }) => reason === 'upstream_unavailable');
  if (failed) {
    return {
      outcome: hasRows ? 'partial' : 'upstream_unavailable',
      ...details,
      guidance: upstreamUnavailableGuidance(failed.source ?? question.source),
    };
  }
  const source = gaps[0]?.source ?? question.source;
  const outcome = priceOutcome(series);
  if (outcome === 'partial') {
    // Only today's peak is read over more than one interval. Demand moves too slowly for a shorter hole
    // to hide one.
    const holes = gaps.filter(({ endMs, startMs }) => endMs - startMs >= HOUR_MS);
    if (holes.length === 0) return { outcome: 'ok' };
    return { outcome, ...details, guidance: hiddenPeakGuidance(holes, source) };
  }
  if (outcome === 'needs_eia_key') {
    const withWindow = asked === 'generation' ? 'usgrid_get_generation' : 'usgrid_get_load';
    return {
      outcome,
      ...details,
      guidance: `${guidance} To send a window, call ${withWindow} with regions ["${id}"], start, and end.`,
    };
  }
  if (outcome === 'price_not_covered') return { outcome, ...(guidance && { guidance }) };
  const isNever = asked === 'demand' && GENERATION_ONLY_AUTHORITIES.has(id);
  return isNever
    ? { outcome: 'not_published', ...(guidance && { guidance }) }
    : { outcome: 'no_data', guidance: nothingNowGuidance(question, source) };
}

const lastRow = <Row extends Interval>({ segments }: Series<Row>): Row | undefined =>
  segments.at(-1)?.rows.at(-1);

/** The primary publisher comes before supplemental forecasts. */
const publisherOf = ({ segments }: Series<Interval>): SourceId | undefined =>
  segments.at(-1)?.sources[0]?.source;

function toDemand(region: RegionMatch, series: Series<LoadRow>): Result['demand'] {
  const row = lastRow(series);
  const error = row && forecastError(row);
  const source = publisherOf(series);
  return {
    ...toHead({ asked: 'demand', id: region.key, series, source: 'EIA' }),
    ...(row?.demandMw !== undefined && { demand_mw: roundMw(row.demandMw) }),
    ...(row?.demandMw !== undefined &&
      error && {
        forecast_mw: roundMw(row.demandMw - error.errorMw),
        forecast_kind: error.basis,
        error_mw: roundMw(error.errorMw),
      }),
    ...(row && { as_of: utcIso(row.startMs) }),
    ...(source && { source }),
  };
}

function toPeak(
  { key, timeZone }: RegionMatch,
  series: Series<LoadRow>,
  day: Span,
  nowMs: number,
): Result['peak'] {
  const { forecastPeak, peak } = summarizeLoad(series, day, nowMs) ?? {};
  const source = publisherOf(series);
  return {
    ...toHead({ asked: 'demand', id: key, series, source: 'EIA' }),
    ...(forecastPeak && {
      forecast_peak_mw: roundMw(forecastPeak.mw),
      forecast_kind: forecastPeak.basis,
      ...toStartTimes(forecastPeak.startMs, timeZone),
    }),
    ...(peak && {
      observed_peak_mw: roundMw(peak.mw),
      observed_at: utcIso(peak.startMs),
      observed_at_local: localIso(peak.startMs, timeZone),
    }),
    ...(source && { source }),
  };
}

function toGeneration({ key }: RegionMatch, series: Series<GenerationRow>): Result['generation'] {
  const head = toHead({ asked: 'generation', id: key, series, source: 'EIA' });
  const row = lastRow(series);
  const source = publisherOf(series);
  if (!row) return head;
  const newest = { startMs: row.startMs, endMs: endOf(row) };
  const { fuels = [] } = summarizeGeneration(series, newest) ?? {};
  return {
    ...head,
    mw: Object.fromEntries(fuels.map(({ averageMw, fuel }) => [fuel, roundMw(averageMw)])),
    shares: Object.fromEntries(
      fuels.flatMap(({ fuel, share }) =>
        share === undefined ? [] : [[fuel, roundShare(share)] as const],
      ),
    ),
    total_mw: roundMw(totalMw(row)),
    ...(row.eiaTotalMw !== undefined && { eia_total_mw: roundMw(row.eiaTotalMw) }),
    ...(row.importsMw !== undefined && { imports_mw: roundMw(row.importsMw) }),
    as_of: utcIso(row.startMs),
    ...(source && { source }),
  };
}

type PriceBlock = z.infer<typeof pricesOutput>;

function toPrices(
  { config, operators }: GridService,
  region: RegionMatch,
  prices: ReadonlyMap<string, Series<PriceRow>>,
): PriceBlock[] {
  const points = pricePoints(region);
  const [first] = points;
  if (!first) return [{ outcome: 'no_market', guidance: noMarketGuidance(region) }];
  if (!operators.has(first.market)) {
    return [
      { outcome: 'price_not_covered', guidance: priceNotCoveredGuidance(first.market, config) },
    ];
  }
  return points.map((point): PriceBlock => {
    const id = pointText(point);
    const reads = MARKET_TYPES.filter((type) => point.marketTypes.includes(type)).map((type) => {
      const series = foundFor(prices, priceKey(point, type));
      const row = lastRow(series);
      return {
        head: toHead({ asked: type, id, series, source: point.market }),
        ...(row && {
          price: {
            [type]: {
              price: roundPrice(row.price),
              ...toStartTimes(row.startMs, region.timeZone),
              minutes: roundMinutes(row.lengthSec / 60),
              source: point.market,
            },
          },
        }),
      };
    });
    const missing = reads.find(({ head }) => head.outcome !== 'ok')?.head;
    const hasPrice = reads.some(({ price }) => price !== undefined);
    return {
      ...(missing ?? { outcome: 'ok' }),
      ...(missing && hasPrice && { outcome: 'partial' }),
      location_id: id,
      name: point.name,
      ...reads[0]?.price,
      ...reads[1]?.price,
    };
  });
}

function toStatus(market: OperatorId | undefined, read: StatusRead | undefined): Result['status'] {
  if (!market || !read) return { outcome: 'not_published' };
  if ('failed' in read) {
    const { reason, retryAfterSec } = read.failed;
    const isLate = reason === 'time_budget';
    return {
      outcome: isLate ? 'partial' : 'upstream_unavailable',
      guidance: read.refused
        ? ISONE_ACCOUNT_TEXT
        : isLate
          ? notAskedGuidance(market, retryAfterSec)
          : upstreamUnavailableGuidance(market),
      ...(retryAfterSec !== undefined && { retry_after_seconds: retryAfterSec }),
    };
  }
  const { asOfMs, condition, emergencyLevel } = read.status;
  return {
    outcome: 'ok',
    condition,
    ...(emergencyLevel !== undefined && { emergency_level: emergencyLevel }),
    ...(asOfMs !== undefined && { as_of: utcIso(asOfMs) }),
    source: market,
  };
}

/** Each report once, with every block that draws on it. */
function toReports(used: readonly (readonly [Block, readonly SourceRef[]])[]): Report[] {
  const reports = new Map<string, Report>();
  for (const [block, refs] of used) {
    for (const { publishedAtMs, report, retrievedAtMs, source, supplies, url } of refs) {
      const key = `${url} ${supplies ?? ''}`;
      const known = reports.get(key);
      if (known) {
        if (!known.blocks.includes(block)) known.blocks.push(block);
        continue;
      }
      reports.set(key, {
        source,
        report,
        url,
        ...(supplies !== undefined && { supplies }),
        blocks: [block],
        ...(publishedAtMs !== undefined && { published_at: utcIso(publishedAtMs) }),
        retrieved_at: utcIso(retrievedAtMs),
      });
    }
  }
  return [...reports.values()];
}

const refsOf = ({ segments }: Series<Interval>): SourceRef[] =>
  segments.flatMap(({ sources }) => sources);

/** Why a region has nothing at all, in the order a caller can act on it. */
const REASON_ORDER = [
  'needs_eia_key',
  'upstream_unavailable',
  'no_data',
  'price_not_covered',
  'no_market',
] as const satisfies readonly BlockOutcome[];

function regionOutcome(outcomes: readonly BlockOutcome[]): Exclude<BlockOutcome, 'not_published'> {
  // Nobody publishes a price where there is no market, as nobody publishes a status for most areas.
  const published = outcomes.filter(
    (outcome) => outcome !== 'not_published' && outcome !== 'no_market',
  );
  if (published.every((outcome) => outcome === 'ok')) return 'ok';
  if (outcomes.some((outcome) => outcome === 'ok' || outcome === 'partial')) return 'partial';
  return REASON_ORDER.find((reason) => outcomes.includes(reason)) ?? 'partial';
}

/* ── The tool ───────────────────────────────────────────────────────── */

export const getConditionsTool = tool('usgrid_get_conditions', {
  description:
    "Report current grid conditions for one or more regions: latest demand against forecast, today's expected peak, generation by fuel, latest real-time and day-ahead hub prices, and the operator's status where published. Check the source and time of each block. One can be older than another, and a status may have no posting time.",
  annotations: { readOnlyHint: true, openWorldHint: true },
  enrichment: { notice: dataEnrichment.notice },
  errors: [ALL_SOURCES_UNAVAILABLE],

  input: z.object({
    regions: itemsInput(
      'Grid regions by name or id: a grid operator ("ERCOT"), a state ("Texas"), a city ("Seattle"), a county ("Cook County, IL"), or an EIA code ("PJM"). A place inside a region gets the whole region\'s conditions. The first 10 distinct entries are read.',
    ),
  }),

  output: z.object({
    results: z.array(resultOutput).describe('One entry per region, in the order given.'),
    deferred: pageFields.deferred,
  }),

  async handler(input, ctx) {
    const call = createCallScope(ctx);
    const grid = getGridService();
    const { planner } = grid;
    const nowMs = Date.now();
    const { deferred, processed } = splitItems(input.regions);
    const items = wholeAuthorities(
      await resolveRegions(processed, call, 'conditions'),
      (whole, part) =>
        `Conditions are for all of ${whole}. usgrid_get_load has demand for ${part}.`,
    );
    const regions = regionsIn(items);
    const scope = splitRows(call, regions.length);
    const today = ({ timeZone }: RegionMatch) => dayBounds(localDate(nowMs, timeZone), timeZone);
    const [demand, days, generation, prices, statuses] = await Promise.all([
      readByRegion(
        regions,
        () => LATEST,
        (together, window) => planner.load(together, window, 'auto', scope),
      ),
      readByRegion(
        regions,
        (region) => ({ kind: 'range', ...today(region) }),
        (together, window) => planner.load(together, window, 'auto', scope),
      ),
      readByRegion(
        regions,
        () => LATEST,
        (together, window) => planner.generation(together, window, 'auto', scope),
      ),
      readPrices(grid, regions, scope),
      readStatuses(grid, regions, scope),
    ]);

    const failed: FailedItem[] = [];
    const results = items.map((item): Result => {
      if (item.unresolved) return item.unresolved;
      const { match, requested } = item;
      const { region } = match;
      const dayLoad = foundFor(days, region.key).series;
      const load = foundFor(demand, region.key).series;
      const mix = foundFor(generation, region.key).series;
      const status = region.market && statuses.get(region.market);
      const blocks = {
        demand: toDemand(region, load),
        peak: toPeak(region, dayLoad, today(region), nowMs),
        generation: toGeneration(region, mix),
        prices: toPrices(grid, region, prices),
        status: toStatus(region.market, status),
      };
      const outcomes = Object.values(blocks)
        .flat()
        .flatMap((block) => block?.outcome ?? []);
      const outcome = regionOutcome(outcomes);
      if (outcome === 'upstream_unavailable') {
        const gap = [...load.gaps, ...mix.gaps].find(({ reason }) => reason === outcome);
        failed.push({
          requested,
          id: regionText(region),
          source: gap?.source ?? region.market ?? 'EIA',
          retryAfterSec: gap?.retryAfterSec,
        });
      }
      return {
        requested,
        outcome,
        region: toRegion(match),
        ...blocks,
        sources: toReports([
          ['demand', refsOf(load)],
          ['peak', refsOf(dayLoad)],
          ['generation', refsOf(mix)],
          ...pricePoints(region).flatMap((point) =>
            MARKET_TYPES.flatMap((type): [Block, SourceRef[]][] => {
              const series = prices.get(priceKey(point, type));
              return series ? [['prices', refsOf(series)]] : [];
            }),
          ),
          ...(status && 'status' in status ? [['status', [status.status.source]] as const] : []),
        ]),
      };
    });
    if (failed.length > 0 && failed.length === items.length) {
      const { data, literals, message } = describeFailures(failed);
      throw ctx.fail('all_sources_unavailable', message, data, { literals });
    }
    const notices = [
      ...eiaNotices(
        regions.flatMap(({ key }) => [
          {
            key,
            demandOnly: foundFor(demand, key).series,
            generation: foundFor(generation, key).series,
          },
          { key, demandOnly: foundFor(days, key).series },
        ]),
      ),
      ...chargingNotices(
        regions.flatMap((region) =>
          [demand, days].map((found) => ({ region, series: foundFor(found, region.key).series })),
        ),
      ),
      ...eiaTotalNotices(
        regions.map((region) => ({ region, series: foundFor(generation, region.key).series })),
      ),
    ];
    if (notices.length > 0) ctx.enrich.notice(notices.join(' '));
    return { results, ...(deferred.length > 0 && { deferred }) };
  },

  format: formatRegionResults,
});
