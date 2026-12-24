/**
 * @fileoverview Returns wholesale prices at places, hubs, zones, and nodes: the latest interval, or a
 * summary and a page of rows over a window.
 * @module mcp-server/tools/definitions/get-prices
 */

import { tool, z } from '@cyanheads/mcp-ts-core';
import { escapeMarkdownInline } from '@cyanheads/mcp-ts-core/utils';
import {
  ALL_SOURCES_UNAVAILABLE,
  describeFailures,
  type FailedItem,
  INVALID_WINDOW,
} from '@/mcp-server/tools/shared/errors.js';
import { realTimeOnlyGuidance } from '@/mcp-server/tools/shared/guidance.js';
import {
  closeWindow,
  MARKET_TYPES,
  marketNotes,
  officialUrl,
  operatorOf,
  type PricedPlace,
  priceFields,
  priceOutcomeFields,
  priceSeriesOutcome,
  priceWindows,
  toPriceFields,
  withoutPrice,
} from '@/mcp-server/tools/shared/prices.js';
import { foundFor } from '@/mcp-server/tools/shared/regions.js';
import { renderSections } from '@/mcp-server/tools/shared/render.js';
import {
  checkWindow,
  clampLimit,
  dataEnrichment,
  gapOutput,
  intervalInput,
  itemsInput,
  locationOutput,
  optionalNumber,
  outcomeOutput,
  ROW_LIMIT_CAP,
  regionOutput,
  roundMinutes,
  roundPrice,
  rowFields,
  rowLimitInput,
  rowOffsetInput,
  sourceOutput,
  splitItems,
  stageInput,
  toGaps,
  toLocation,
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
  retryAfter,
} from '@/mcp-server/tools/shared/series-results.js';
import { getCanvasBridge } from '@/services/canvas-bridge/canvas-bridge.js';
import { createCallScope, splitRows } from '@/services/grid/call-scope.js';
import { localIso } from '@/services/grid/clock.js';
import { dailyPrices, type PriceDay } from '@/services/grid/daily-prices.js';
import { getGridService } from '@/services/grid/grid-service.js';
import { hourlyPrices, type PriceSummary, summarizePrices } from '@/services/grid/intervals.js';
import type {
  CallScope,
  MarketType,
  OperatorModule,
  PriceRow,
  Series,
  Span,
  Window,
} from '@/services/grid/types.js';
import { pointText } from '@/services/places/bundled-places.js';

/* ── Output ─────────────────────────────────────────────────────────── */

const extremeOutput = (description: string) =>
  z
    .object({
      ...priceFields,
      interval_start: rowFields.interval_start,
      interval_start_local: rowFields.interval_start_local,
      minutes: z
        .number()
        .describe("Length of that one interval, which is the source's own and not an hour's mean."),
    })
    .describe(description);

const meanOf = (component: string) => optionalNumber(`Mean ${component} component, in USD/MWh.`);

const summaryOutput = z
  .object({
    intervals: z.number().int().describe('Intervals with a price.'),
    minutes_covered: z.number().describe('Minutes of the window that have a price.'),
    minutes_expected: z.number().describe('Minutes in the window.'),
    mean: z.number().describe('Mean price, weighted by time, in USD/MWh.'),
    mean_energy: meanOf('energy'),
    mean_congestion: meanOf('congestion'),
    mean_loss: meanOf('loss'),
    mean_ghg: meanOf('greenhouse gas'),
    min: extremeOutput('The lowest price, and the first interval that had it.'),
    max: extremeOutput('The highest price, and the first interval that had it.'),
    negative_intervals: z.number().int().describe('Intervals with a price below zero.'),
    negative_minutes: z.number().describe('Minutes with a price below zero.'),
  })
  .describe(
    "Summary of every row read, at the source's own interval, whatever interval or page the rows have. Absent when the window is one interval, since its row says it all.",
  );

const dayExtremeOutput = (which: 'highest' | 'lowest') =>
  z
    .object({
      price: priceFields.price,
      interval_start_local: rowFields.interval_start_local,
    })
    .describe(`The ${which} price of the day, and the first interval that had it.`);

const dayOutput = z
  .object({
    date: z.string().describe("The day on the market's clock, as YYYY-MM-DD."),
    minutes_covered: z.number().describe('Minutes of the day that have a price here.'),
    minutes_in_day: z
      .number()
      .describe(
        'Minutes in the whole day: 1440, or 1380 or 1500 when clocks change. With fewer in minutes_covered, the figures are for part of the day.',
      ),
    mean: z.number().describe('Mean price, weighted by time, in USD/MWh.'),
    min: dayExtremeOutput('lowest'),
    max: dayExtremeOutput('highest'),
    mean_spread: optionalNumber(
      'Mean of the real-time price minus the day-ahead price, in USD/MWh, over spread_minutes. Only on real_time results with market_type both, and absent where no minute of the day has both prices.',
    ),
    spread_minutes: optionalNumber('Minutes of the day that have a price in both markets.'),
  })
  .describe('The prices of one local day.');

const resultOutput = z
  .object({
    requested: z.string().describe('The text this result is for.'),
    outcome: outcomeOutput([
      'ok',
      'partial',
      'no_data',
      'ambiguous',
      'not_found',
      'price_not_covered',
      'no_market',
      'upstream_unavailable',
    ]),
    market_type: z
      .enum(MARKET_TYPES)
      .optional()
      .describe('The market these prices are from. Absent when the text gave no price point.'),
    unit: z.literal('USD/MWh').optional().describe('Unit of every price here.'),
    location: locationOutput.optional(),
    region: regionOutput.optional(),
    window: windowOutput.optional(),
    summary: summaryOutput.optional(),
    days: z
      .array(dayOutput)
      .optional()
      .describe(
        "With include_days: one entry for each local day that has a price among the rows read, oldest first. Like summary, it uses the source's own intervals, whatever interval or page the rows have. gaps says why time is missing.",
      ),
    ...priceOutcomeFields,
    rows: z
      .array(z.object({ ...rowFields, ...priceFields }).describe('The price in one interval.'))
      .optional()
      .describe('One page of prices, oldest first.'),
    rows_total: z.number().int().optional().describe('Rows read so far, on this page or not.'),
    sources: z.array(sourceOutput).optional().describe('Where the rows came from.'),
    gaps: z.array(gapOutput).optional().describe('Every stretch of the window without a price.'),
  })
  .describe('One location in one market.');

type Result = z.infer<typeof resultOutput>;

/* ── Reading ────────────────────────────────────────────────────────── */

/** A text that names a price point. */
interface PricedItem {
  operator: OperatorModule;
  place: PricedPlace;
  requested: string;
  unpriced?: never;
}

/** A text, or the whole result of one that names no price point. */
type Item = PricedItem | { requested: string; unpriced: Result };

function resolvePlaces(texts: readonly string[], call: CallScope): Promise<Item[]> {
  const { config, operators, places } = getGridService();
  return Promise.all(
    texts.map(async (requested): Promise<Item> => {
      const place = await places.resolve(requested, 'price', call);
      return place.kind === 'point'
        ? { operator: operatorOf(operators, place.point.market), place, requested }
        : { requested, unpriced: { requested, ...withoutPrice(place, config) } };
    }),
  );
}

interface PriceRead {
  /** As the source has it. Every gap names its market. */
  series: Series<PriceRow>;
  /** Absent for a latest interval that nothing dates. */
  window: Span | undefined;
}

const readKey = ({ point }: PricedPlace, type: MarketType): string => `${pointText(point)} ${type}`;

/**
 * Reads each point once for each market type it has, however many texts named it, with the markets
 * side by side. Keyed by `readKey()`.
 */
async function readPrices(
  items: readonly PricedItem[],
  types: readonly MarketType[],
  input: Parameters<typeof priceWindows>[0],
  call: CallScope,
): Promise<ReadonlyMap<string, PriceRead>> {
  const distinct = new Map(items.map((item) => [pointText(item.place.point), item])).values();
  const plans = [...Map.groupBy(distinct, ({ operator }) => operator)].flatMap(([operator, own]) =>
    [...priceWindows(input, types, operator.timeZone)].flatMap(([type, window]) => {
      const places = own
        .map(({ place }) => place)
        .filter(({ point }) => point.marketTypes.includes(type));
      return places.length > 0 ? [{ operator, places, type, window }] : [];
    }),
  );
  const scope = splitRows(
    call,
    plans.reduce((sum, { places }) => sum + places.length, 0),
  );
  const reads = await Promise.all(
    plans.map(async ({ operator, places, type, window }) => {
      const ids = places.map(({ point }) => point.id);
      const found = await operator.prices(ids, type, window, scope);
      return places.map((place): [string, PriceRead] => {
        const { gaps, segments } = foundFor(found, place.point.id);
        const series = { segments, gaps: gaps.map((gap) => ({ ...gap, source: operator.id })) };
        const isOpen = type === 'day_ahead' && input.end === undefined;
        return [readKey(place, type), windowOf(series, window, isOpen)];
      });
    }),
  );
  return new Map(reads.flat());
}

/** The window a series answers for: the interval itself when the latest one was asked for. */
function windowOf(series: Series<PriceRow>, window: Window, isOpen: boolean): PriceRead {
  const { gaps, segments } = series;
  const read = segments.at(-1)?.span;
  if (window.kind === 'latest') return { series, window: read ?? gaps[0] };
  if (!isOpen) return { series, window };
  const closed = closeWindow(window, gaps, read?.endMs);
  return { series: { gaps: closed.gaps, segments }, window: closed.window };
}

/* ── Results ────────────────────────────────────────────────────────── */

/** One text in one market. */
interface Answer extends PricedItem {
  /** Set when the call asked for them. */
  days?: readonly PriceDay[] | undefined;
  /** The call asked for real-time prices, alone or beside these. */
  hasRealTime: boolean;
  /** Absent when the point has no prices of this type. */
  read?: ShownRead | undefined;
  type: MarketType;
}

interface ShownRead extends PriceRead {
  outcome: ReturnType<typeof priceSeriesOutcome>;
  page: ReturnType<typeof pageOf<PriceRow>>;
  /** Every row, at the interval asked for. */
  rows: Series<PriceRow>;
}

function toResult({ days, hasRealTime, operator, place, read, requested, type }: Answer): Result {
  const { timeZone } = operator;
  const location = toLocation(place, timeZone);
  const item = { requested, market_type: type, unit: 'USD/MWh', location } as const;
  if (!read) {
    return { ...item, outcome: 'no_data', guidance: realTimeOnlyGuidance({ hasRealTime }) };
  }
  const { outcome, page, rows, series, window } = read;
  const whole = window && summarizePrices(series, window);
  const isOneRow = whole?.intervals === 1 && whole.minutesCovered === whole.minutesExpected;
  const summary = isOneRow ? undefined : whole;
  return {
    ...item,
    outcome,
    // The operator refused this server's key.
    ...(outcome === 'price_not_covered' && {
      region: toRegion(place),
      official_url: officialUrl(operator.id),
    }),
    ...(window && { window: toWindow(window) }),
    ...(summary && { summary: toSummary(summary, timeZone) }),
    ...(days && { days: days.map((day) => toDay(day, timeZone)) }),
    ...outcomeDetails({ asked: type, id: location.id, series, source: operator.id }),
    rows: page.rows.map(({ row, segment }) => ({
      ...toRowTimes(row, timeZone, segment),
      ...toPriceFields(row),
    })),
    rows_total: page.total,
    sources: toSources(rows.segments),
    gaps: toGaps(series.gaps),
  };
}

function toSummary(summary: PriceSummary, timeZone: string): z.infer<typeof summaryOutput> {
  const { meanCongestion, meanEnergy, meanGhg, meanLoss } = summary;
  const toExtreme = (row: PriceRow) => ({
    ...toPriceFields(row),
    ...toStartTimes(row.startMs, timeZone),
    minutes: roundMinutes(row.lengthSec / 60),
  });
  return {
    intervals: summary.intervals,
    minutes_covered: roundMinutes(summary.minutesCovered),
    minutes_expected: roundMinutes(summary.minutesExpected),
    mean: roundPrice(summary.mean),
    ...(meanEnergy !== undefined && { mean_energy: roundPrice(meanEnergy) }),
    ...(meanCongestion !== undefined && { mean_congestion: roundPrice(meanCongestion) }),
    ...(meanLoss !== undefined && { mean_loss: roundPrice(meanLoss) }),
    ...(meanGhg !== undefined && { mean_ghg: roundPrice(meanGhg) }),
    min: toExtreme(summary.min),
    max: toExtreme(summary.max),
    negative_intervals: summary.negativeIntervals,
    negative_minutes: roundMinutes(summary.negativeMinutes),
  };
}

function toDay(day: PriceDay, timeZone: string): z.infer<typeof dayOutput> {
  const { spread } = day;
  const toExtreme = ({ price, startMs }: PriceRow) => ({
    price: roundPrice(price),
    interval_start_local: localIso(startMs, timeZone),
  });
  return {
    date: day.date,
    minutes_covered: roundMinutes(day.minutesCovered),
    minutes_in_day: day.minutesInDay,
    mean: roundPrice(day.mean),
    min: toExtreme(day.min),
    max: toExtreme(day.max),
    ...(spread && {
      mean_spread: roundPrice(spread.mean),
      spread_minutes: roundMinutes(spread.minutes),
    }),
  };
}

/** What to know about the days shown, one sentence each. */
function dayNotes(days: readonly z.infer<typeof dayOutput>[]): string[] {
  return [
    ...(days.some(({ mean_spread }) => mean_spread !== undefined)
      ? ['mean_spread is the real-time price minus the day-ahead price.']
      : []),
    ...(days.some(({ minutes_covered, minutes_in_day }) => minutes_covered < minutes_in_day)
      ? ['A day with fewer minutes_covered than minutes_in_day is only part of that day.']
      : []),
  ];
}

/** One entry for each text, which can have failed in both markets. */
function toFailedItems(failed: readonly (PricedItem & { read: PriceRead })[]): FailedItem[] {
  return [...Map.groupBy(failed, ({ requested }) => requested).values()].flatMap((answers) =>
    answers.slice(0, 1).map(({ operator, place, requested }) => ({
      requested,
      id: pointText(place.point),
      source: operator.id,
      retryAfterSec: retryAfter(answers.flatMap(({ read }) => read.series.gaps)),
    })),
  );
}

/* ── The tool ───────────────────────────────────────────────────────── */

export const getPricesTool = tool('usgrid_get_prices', {
  description:
    'Get wholesale electricity prices in USD/MWh at places, hubs, zones, or exact node IDs, now or over a window. Omit start and end for the latest interval. Each location returns a summary of the whole window (mean, minimum, maximum, time below zero) and a page of rows with energy, congestion, and loss where the operator publishes them. A place name resolves to the zone its load pays; a name with several real matches returns candidates.',
  annotations: { readOnlyHint: true, openWorldHint: true },
  enrichment: dataEnrichment,
  errors: [INVALID_WINDOW, ALL_SOURCES_UNAVAILABLE],

  input: z.object({
    locations: itemsInput(
      'Places, hubs, zones, or node IDs, such as "Houston", "SP15", "Zone J", or "LZ_WEST". One call reads the first 10 and returns the rest in deferred.',
    ),
    market_type: z
      .enum([...MARKET_TYPES, 'both'])
      .default('both')
      .describe(
        'real_time prices are set every 5 to 60 minutes as the grid runs; day_ahead prices are set for each hour on the day before. both returns a result for each.',
      ),
    ...windowInputs('the latest interval'),
    interval: intervalInput,
    include_days: z
      .boolean()
      .default(false)
      .describe(
        'Add a summary of each local day to each result: its mean, lowest, and highest price. With market_type both, real_time results also say how far each day came in above or below day_ahead. Needs start. Leave it out on later pages, which would repeat it.',
      ),
    limit: rowLimitInput,
    offset: rowOffsetInput,
    stage: stageInput,
  }),

  output: z.object({
    results: z
      .array(resultOutput)
      .describe('One entry for each location and market type, in the order asked.'),
    ...pageFields,
  }),

  async handler(input, ctx) {
    checkWindow(input);
    const call = createCallScope(ctx);
    const { deferred, processed } = splitItems(input.locations);
    const { limit, notice: clamped } = clampLimit(input.limit, ROW_LIMIT_CAP);
    const paging = { limit, offset: input.offset };
    const types = input.market_type === 'both' ? MARKET_TYPES : [input.market_type];
    // The latest interval is shown at the length it was priced for.
    const interval = input.start === undefined ? 'native' : input.interval;

    const items = await resolvePlaces(processed, call);
    const priced = items.flatMap((item) => (item.unpriced ? [] : item));
    const found = await readPrices(priced, types, input, call);
    const show = (read: PriceRead): ShownRead => {
      const rows = atInterval(read.series, interval, hourlyPrices);
      return {
        ...read,
        outcome: priceSeriesOutcome(read.series),
        page: pageOf(rows, paging),
        rows,
      };
    };
    const shown = new Map(Array.from(found, ([key, read]) => [key, show(read)]));
    const hasRealTime = types.includes('real_time');
    const hasDays = input.include_days && input.start !== undefined;
    const answers = items.flatMap((item): (Answer | Exclude<Item, PricedItem>)[] => {
      if (item.unpriced) return [item];
      const { operator, place } = item;
      const dayAhead = shown.get(readKey(place, 'day_ahead'));
      return types.map((type) => {
        const read = shown.get(readKey(place, type));
        const days =
          hasDays && read?.window
            ? dailyPrices(
                read.series,
                read.window,
                operator.timeZone,
                type === 'real_time' ? dayAhead?.series : undefined,
              )
            : undefined;
        return { ...item, days, hasRealTime, read, type };
      });
    });
    const reads = answers.flatMap((answer) =>
      !answer.unpriced && answer.read ? { ...answer, read: answer.read } : [],
    );

    const failed = reads.filter(({ read }) => read.outcome === 'upstream_unavailable');
    if (failed.length > 0 && failed.length === answers.length) {
      const { data, literals, message } = describeFailures(toFailedItems(failed));
      throw ctx.fail('all_sources_unavailable', message, data, { literals });
    }

    const pages = pagesOf(
      reads.map(({ read: { page, series } }) => ({ gaps: series.gaps, total: page.total })),
      paging,
    );
    const staged = input.stage
      ? await getCanvasBridge().stage(ctx, {
          kind: 'prices',
          queryParams: input,
          items: reads.map(({ operator, place, read, type }) => ({
            location: place.point,
            marketType: type,
            series: read.rows,
            timeZone: operator.timeZone,
          })),
        })
      : undefined;
    const withRows = reads.filter(({ read }) => read.page.total > 0);
    const results = answers.map((answer) => answer.unpriced ?? toResult(answer));
    enrichPages(ctx, {
      cap: limit,
      pages,
      shown: reads.reduce((sum, { read }) => sum + read.page.rows.length, 0),
      notices: [
        clamped,
        input.include_days && !hasDays
          ? 'include_days needs start, so there are no days here.'
          : undefined,
        reads.some(({ read }) => read.series.segments.some(({ rows }) => rows.length > 1))
          ? 'Means are weighted by time, not by load.'
          : undefined,
        ...dayNotes(results.flatMap(({ days = [] }) => days)),
        ...marketNotes(new Set(withRows.map(({ operator }) => operator.id))),
        staged?.stored === false ? staged.notice : undefined,
      ],
    });
    return {
      results,
      ...(pages.nextOffset !== undefined && { next_offset: pages.nextOffset }),
      ...(deferred.length > 0 && { deferred }),
      ...(staged?.stored && { dataset: staged.dataset }),
    };
  },

  format: ({ results, ...rest }) =>
    renderSections(
      results,
      ({ location, market_type, requested }) => {
        const name = escapeMarkdownInline(location?.name ?? requested);
        return market_type ? `${name}, ${market_type}` : name;
      },
      rest,
    ),
});
