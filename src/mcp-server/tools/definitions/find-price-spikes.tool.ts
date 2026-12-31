/**
 * @fileoverview Finds when and where prices were most extreme in a market, with demand and generation
 * beside each event.
 * @module mcp-server/tools/definitions/find-price-spikes
 */

import { tool, z } from '@cyanheads/mcp-ts-core';
import { escapeMarkdownInline } from '@cyanheads/mcp-ts-core/utils';
import {
  ALL_SOURCES_UNAVAILABLE,
  describeFailures,
  INVALID_WINDOW,
} from '@/mcp-server/tools/shared/errors.js';
import {
  authorityOf,
  contextFields,
  type EventContext,
  readContext,
} from '@/mcp-server/tools/shared/event-context.js';
import {
  closeWindow,
  MARKET_TYPES,
  marketNotes,
  officialUrl,
  priceFields,
  priceOutcomeFields,
  priceSeriesOutcome,
  priceWindows,
  toPriceFields,
} from '@/mcp-server/tools/shared/prices.js';
import { foundFor } from '@/mcp-server/tools/shared/regions.js';
import { renderSections } from '@/mcp-server/tools/shared/render.js';
import {
  findTargets,
  type Requested,
  type Target,
} from '@/mcp-server/tools/shared/scan-targets.js';
import {
  checkWindow,
  clampLimit,
  gapOutput,
  itemsInput,
  locationOutput,
  outcomeOutput,
  regionOutput,
  reportsOf,
  roundMinutes,
  roundPrice,
  rowFields,
  sourceOutput,
  splitItems,
  toGaps,
  toLocation,
  toRegion,
  toStartTimes,
  toWindow,
  windowInputs,
  windowOutput,
} from '@/mcp-server/tools/shared/schemas.js';
import {
  enrichPages,
  outcomeDetails,
  type Pages,
  type Paging,
  pageFields,
  retryAfter,
  wordList,
} from '@/mcp-server/tools/shared/series-results.js';
import { createCallScope, splitRows } from '@/services/grid/call-scope.js';
import { addDays, localDate } from '@/services/grid/clock.js';
import { endOf, toSegments } from '@/services/grid/series.js';
import {
  coveredIn,
  type Direction,
  findSpikes,
  joinScans,
  lengthsOf,
  type MarketInterval,
  type PointPrice,
  type PriceScan,
  type SpikeEvent,
  type Spikes,
  scanPrices,
} from '@/services/grid/spikes.js';
import type {
  CallScope,
  LocationRecord,
  MarketType,
  OperatorId,
  OperatorModule,
  PriceRow,
  Segment,
  Span,
} from '@/services/grid/types.js';
import { OPERATOR_IDS } from '@/services/operators/operator-ids.js';
import { marketRegion, pointText } from '@/services/places/bundled-places.js';

const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;

/** Events per market. */
const EVENT_LIMIT_CAP = 50;

/** Without a window, today and the six days before it. Whole days keep the pages of a day alike. */
const DEFAULT_DAYS_BACK = 6;

/** Price rows of one market held at once, about 50 MB. A longer scan reads in parts. */
const ROWS_HELD = 500_000;

/** Time kept back from the scan, so that a long one still shows conditions beside its events. */
const CONTEXT_RESERVE_MS = 6_000;

/* ── Output ─────────────────────────────────────────────────────────── */

const locationId = z.string().describe('Location ID. Works as input.');

const peakOutput = (description: string) =>
  z
    .object({
      location_id: locationId,
      location_name: z.string().describe('Name of the location.'),
      interval_start: rowFields.interval_start,
      interval_start_local: rowFields.interval_start_local,
      minutes: z
        .number()
        .describe(
          "Length of that one interval. It is the source's own, or an hour where method.rule averages prices to clock hours.",
        ),
      ...priceFields,
    })
    .describe(description);

const eventOutput = z
  .object({
    start: z.string().describe('Start of the first interval at the threshold, in UTC.'),
    end: z.string().describe('End of the last one, in UTC, exclusive.'),
    minutes: z
      .number()
      .describe('Minutes at the threshold. Calmer intervals inside the event are left out.'),
    peak: peakOutput('The most extreme price of the event, and the first interval that had it.'),
    prices_at_peak: z
      .array(
        z
          .object({
            location_id: locationId,
            ...priceFields,
            requested: z
              .literal(true)
              .optional()
              .describe('True when an entry in where named this location.'),
          })
          .describe('One location.'),
      )
      .describe('Every scanned location with a price in the peak interval, most extreme first.'),
    ...contextFields,
  })
  .describe('Intervals at the threshold with less than an hour between them.');

const marketOutput = z
  .object({
    requested: z
      .array(
        z
          .object({
            text: z.string().describe('The text sent.'),
            location: locationOutput
              .omit({ alternates: true })
              .optional()
              .describe('The price point the text resolved to.'),
            note: z
              .string()
              .optional()
              .describe(
                'What to know where the text names a whole market, such as what it leaves out.',
              ),
          })
          .describe(
            'One text. It has a location when it named one, and none for a market or a part of one.',
          ),
      )
      .describe('The entries of where that this result is for.'),
    outcome: outcomeOutput([
      'ok',
      'partial',
      'none_found',
      'no_data',
      'ambiguous',
      'not_found',
      'price_not_covered',
      'no_market',
      'upstream_unavailable',
    ]).describe(
      'What happened to this market. ok: everything published so far was scanned, with hours still to come in gaps. partial: a part is missing. none_found: all of it was scanned, and no price reached the threshold. Any other value names why there is no data. guidance says what to do next.',
    ),
    market: z.enum(OPERATOR_IDS).optional().describe('Grid operator whose prices were scanned.'),
    market_type: z.enum(MARKET_TYPES).optional().describe('The market these prices are from.'),
    unit: z.literal('USD/MWh').optional().describe('Unit of every price here.'),
    region: regionOutput.optional(),
    ...priceOutcomeFields,
    method: z
      .object({
        rule: z.string().describe('How the events were found.'),
        threshold_used: z
          .number()
          .optional()
          .describe('The price an interval had to reach, in USD/MWh.'),
        intervals_kept: z.number().int().describe('Intervals that reached it.'),
      })
      .optional()
      .describe('How the events were found.'),
    most_extreme: peakOutput(
      'The most extreme price of the whole scan, whether or not it reached the threshold.',
    ).optional(),
    scanned: z
      .object({
        ...windowOutput.shape,
        minutes_covered: z
          .number()
          .describe(
            'Minutes that were scanned, with a price at some location. Where method.rule averages prices to clock hours, only whole hours count.',
          ),
        minutes_expected: z.number().describe('Minutes in the window.'),
        locations: z
          .array(
            z
              .object({
                id: locationId,
                minutes_covered: z
                  .number()
                  .describe('Minutes that were scanned, with a price here. Counted the same way.'),
              })
              .describe('One location.'),
          )
          .describe('Every location scanned.'),
      })
      .optional()
      .describe('What was scanned.'),
    events: z
      .array(eventOutput)
      .optional()
      .describe('One page of events, the most extreme peak first.'),
    events_total: z.number().int().optional().describe('Events found, on this page or not.'),
    sources: z.array(sourceOutput).optional().describe('Where the prices came from.'),
    gaps: z
      .array(gapOutput)
      .optional()
      .describe('Every stretch of the window without prices, or with only part of them.'),
  })
  .describe('One market, or the part of it that was scanned.');

type MarketResult = z.infer<typeof marketOutput>;

/* ── The scan ───────────────────────────────────────────────────────── */

/** The same call with `ms` less time to start reads in. */
const holdBack = (call: CallScope, ms: number): CallScope => ({
  ...call,
  deadlineMs: call.deadlineMs - ms,
  remainingMs: () => Math.max(0, call.remainingMs() - ms),
});

/**
 * Reads a market in parts small enough to hold, and keeps of each only what events need. Without a
 * threshold, prices of several lengths are ranked by clock hour. The shorter ones are always the
 * newest, so a part that comes before them is by hour as it is, and parts end on whole hours there.
 */
async function scanMarket(
  { extras, leads, operator }: Target,
  { direction, market_type: type, threshold }: Asked,
  window: Span,
  call: CallScope,
): Promise<PriceScan> {
  const points = [...leads, ...extras].map(({ id }) => id);
  const options = { direction, leads: leads.map(({ id }) => id) };
  let rowsLeft = call.rowsPerSeries;
  const read = async (
    span: Span,
    earlier: readonly Segment<PriceRow>[] = [],
  ): Promise<PriceScan> => {
    const rowsPerSeries = Math.min(rowsLeft, Math.floor(ROWS_HELD / points.length));
    rowsLeft -= rowsPerSeries;
    const scope = { ...call, rowsPerSeries };
    const found = await operator.prices(points, type, { kind: 'range', ...span }, scope);
    const segments = [...earlier, ...[...found.values()].flatMap((series) => series.segments)];
    const byHour = threshold === undefined && lengthsOf(segments).length > 1;
    return scanPrices(found, { ...options, byHour, window: span });
  };
  let scan = await read(window);
  for (;;) {
    const stop = scan.gaps.at(-1);
    if (stop?.reason !== 'row_ceiling' || rowsLeft === 0) return scan;
    const rest = { startMs: stop.startMs, endMs: window.endMs };
    scan = joinScans(scan, await read(rest, scan.segments));
  }
}

/* ── Results ────────────────────────────────────────────────────────── */

interface Asked {
  direction: Direction;
  end?: string | undefined;
  include_context: boolean;
  market_type: MarketType;
  only_named: boolean;
  start?: string | undefined;
  threshold?: number | undefined;
}

/** One market's result, and what the rest of the response has to know about it. */
interface Answer {
  notices: string[];
  result: MarketResult;
  scan?: PriceScan;
}

const JOINED = 'Intervals less than an hour apart are one event.';

function ruleText({ direction, threshold }: Asked, { byHour }: PriceScan): string {
  const [extreme, past] = direction === 'high' ? ['highest', 'above'] : ['lowest', 'below'];
  if (threshold !== undefined) {
    return `Took the ${extreme} price among the scanned locations in each interval, and kept the intervals where it was at or ${past} the threshold. ${JOINED}`;
  }
  return byHour
    ? `Averaged each location's prices to clock hours, and left out hours without all of their prices. Took the ${extreme} price among the scanned locations in each hour, and kept the 1% of hours where it was most extreme, at least 12, with ties. ${JOINED}`
    : `Took the ${extreme} price among the scanned locations in each interval, and kept the 1% of intervals where it was most extreme, at least 12, with ties. ${JOINED}`;
}

function noneFoundText({ direction, threshold }: Asked): string {
  const [past, change] = direction === 'high' ? ['above', 'lower'] : ['below', 'higher'];
  return `No interval was at or ${past} ${threshold} USD/MWh. most_extreme is the closest. Send a ${change} threshold, or omit it for the most extreme 1% of intervals, at least 12 when available, plus ties.`;
}

/** Names what a scan covers. It starts with a whole ID, which says how far back ERCOT goes. */
function scannedText(leads: readonly LocationRecord[]): string {
  const [first, ...others] = leads.map(pointText);
  return others.length === 0 ? `${first}` : `${first} and ${others.length} other locations`;
}

function pageResult(
  { extras, leads, operator, requested }: Target,
  asked: Asked,
  { found, scan, shown, window }: { found: Spikes; scan: PriceScan; shown: Shown[]; window: Span },
): MarketResult {
  const { timeZone } = operator;
  const points = new Map([...leads, ...extras].map((point) => [point.id, point]));
  const named = new Set(requested.flatMap(({ place }) => place?.point.id ?? []));
  const idOf = (id: string) => pointText({ id, market: operator.id });
  const toPeak = ({ lengthSec, prices: [{ point, row }], startMs }: MarketInterval) => ({
    location_id: idOf(point),
    location_name: points.get(point)?.name ?? point,
    ...toStartTimes(startMs, timeZone),
    minutes: roundMinutes(lengthSec / 60),
    ...toPriceFields(row),
  });
  const toPrice = ({ point, row }: PointPrice) => ({
    location_id: idOf(point),
    ...toPriceFields(row),
    ...(named.has(point) && { requested: true as const }),
  });
  // How the scan went depends on what was read, whether or not its hour was ranked.
  const series = {
    gaps: scan.gaps.map((gap) => ({ ...gap, source: operator.id })),
    segments: toSegments(scan.newest ? [scan.newest] : [], 'market_result', 0, []),
  };
  const outcome = priceSeriesOutcome(series);
  const isNoneFound = outcome === 'ok' && found.events.length === 0;
  const { next_start, ...details } = outcomeDetails({
    asked: asked.market_type,
    id: scannedText(leads),
    confirmed: leads.every((point) => !point.unconfirmed),
    isScan: true,
    series,
    source: operator.id,
  });
  // After running out of time, the same call goes on. A new start would draw a line of its own.
  const isFull = scan.gaps.at(-1)?.reason === 'row_ceiling';
  const { intervalsKept, mostExtreme, threshold } = found;
  return {
    ...toHead(requested, operator, asked.market_type),
    outcome: isNoneFound ? 'none_found' : outcome,
    // The operator refused this server's key.
    ...(outcome === 'price_not_covered' && {
      region: toRegion({
        matchedName: operator.id,
        matchedOn: 'alias',
        region: marketRegion(operator.id),
      }),
      official_url: officialUrl(operator.id),
    }),
    ...(isNoneFound && { guidance: noneFoundText(asked) }),
    ...details,
    ...(isFull && next_start !== undefined && { next_start }),
    method: {
      rule: ruleText(asked, scan),
      ...(threshold !== undefined && { threshold_used: roundPrice(threshold) }),
      intervals_kept: intervalsKept,
    },
    ...(mostExtreme && { most_extreme: toPeak(mostExtreme) }),
    scanned: {
      ...toWindow(window),
      minutes_covered: roundMinutes(coveredIn(scan.intervals, window) / MINUTE_MS),
      minutes_expected: roundMinutes((window.endMs - window.startMs) / MINUTE_MS),
      locations: [...points.keys()].map((id) => ({
        id: idOf(id),
        minutes_covered: roundMinutes((scan.coveredMs.get(id) ?? 0) / MINUTE_MS),
      })),
    },
    events: shown.map(({ context, event }) => ({
      ...toWindow(event),
      minutes: roundMinutes(event.keptSec / 60),
      peak: toPeak(event.peak),
      prices_at_peak: event.peak.prices.map(toPrice),
      ...context,
    })),
    events_total: found.events.length,
    sources: reportsOf(scan.segments),
    gaps: toGaps(scan.gaps),
  };
}

/** An event on the page. */
interface Shown {
  context?: EventContext;
  event: SpikeEvent;
}

const toHead = (requested: readonly Requested[], operator: OperatorModule, type: MarketType) =>
  ({
    requested: requested.map(({ note, place, text }) => {
      if (!place) return { text, ...(note !== undefined && { note }) };
      // The other points for the place are in the same scan.
      const { alternates: _alternates, ...location } = toLocation(place, operator.timeZone);
      return { text, location };
    }),
    market: operator.id,
    market_type: type,
    unit: 'USD/MWh',
  }) as const;

/** `hourly and 5-minute`. */
const lengthsText = (lengthsSec: readonly number[]): string =>
  wordList(lengthsSec.map((sec) => (sec === HOUR_MS / 1000 ? 'hourly' : `${sec / 60}-minute`)));

/** What to know about the prices ranked where a source has them in several lengths. */
function lengthNotices(market: OperatorId, { byHour, segments }: PriceScan): string[] {
  const lengths = lengthsOf(segments);
  if (lengths.length < 2) return [];
  const mix = `${market} has ${lengthsText(lengths)} prices in this window`;
  return [
    byHour
      ? `${mix}, so they were ranked by clock hour. Only whole hours count, and an hour still running is left out. For current prices, call usgrid_get_prices.`
      : `${mix}, and the threshold was held against each as it is. A price past it for only part of an hour can be missing where prices are hourly.`,
  ];
}

/** What a scan covers beyond the places asked for, or doesn't cover. */
function scanNotices(
  { isWider, leads, named, operator, requested }: Target,
  { only_named }: Asked,
  scan: PriceScan,
  window: Span,
): string[] {
  const names = new Set(
    requested.flatMap(({ partOf, place, text }) => {
      if (place) return pointText(place.point);
      return partOf === undefined ? [] : `"${text}"`;
    }),
  );
  const coveredMs = ({ id }: LocationRecord): number => scan.coveredMs.get(id) ?? 0;
  const scannedMs = coveredIn(scan.intervals, window);
  const without = leads.some((point) => coveredMs(point) > 0)
    ? leads.filter((point) => coveredMs(point) === 0)
    : [];
  const inPart = named.filter(
    (point) => coveredMs(point) < scannedMs && !without.some(({ id }) => id === point.id),
  );
  const minutes = (ms: number): number => roundMinutes(ms / MINUTE_MS);
  return [
    ...(names.size > 0 && leads.length > 1 && !only_named
      ? [
          `where named ${wordList(names)}, and a scan covers all of ${operator.id}, so events can be anywhere in it. ${
            isWider
              ? 'To scan only what where names, set only_named to true. For every price at one location, call usgrid_get_prices.'
              : 'For one location alone, call usgrid_get_prices.'
          }`,
        ]
      : []),
    ...(only_named
      ? requested.flatMap(({ partOf = 0, text }) =>
          partOf > 1
            ? `"${text}" stands for ${partOf} hubs or zones, and all of them were scanned. To scan one alone, send its id.`
            : [],
        )
      : []),
    ...lengthNotices(operator.id, scan),
    ...(without.length > 0
      ? [
          `${wordList(without.map(pointText))} ${without.length === 1 ? 'has' : 'have'} no ${scan.byHour ? 'whole hour of prices' : 'price'} in this window.`,
        ]
      : []),
    ...inPart.map(
      (point) =>
        `${pointText(point)} has ${scan.byHour ? 'whole hours of prices' : 'prices'} for ${minutes(coveredMs(point))} of the ${minutes(scannedMs)} minutes scanned, so an event there can be missing.`,
    ),
  ];
}

async function answer(
  target: Target,
  asked: Asked,
  { limit, offset }: Paging,
  call: CallScope,
  western: { ids: string[]; read?: ReturnType<OperatorModule['prices']> },
): Promise<Answer> {
  const { extras, leads, operator } = target;
  const { include_context, market_type: type } = asked;
  const { timeZone } = operator;
  const { end } = asked;
  const isDefault = asked.start === undefined && end === undefined;
  const start = isDefault
    ? addDays(localDate(Date.now(), timeZone), -DEFAULT_DAYS_BACK)
    : asked.start;
  const open = priceWindows({ end, start }, [type], timeZone).get(type);
  if (open?.kind !== 'range') throw new Error('A scan needs a window.');

  const scope = include_context ? holdBack(call, CONTEXT_RESERVE_MS) : call;
  /**
   * Western points have separate rankings and can share a day-ahead request for up to 31 days.
   * Each scan has just one lead, so its row share fits in memory without a split.
   */
  const [point] = leads;
  let read: PriceScan;
  if (type === 'day_ahead' && point?.type === 'western_load_point') {
    western.read ??= operator.prices(western.ids, type, open, scope);
    const series = foundFor(await western.read, point.id);
    read = scanPrices(new Map([[point.id, series]]), {
      direction: asked.direction,
      leads: [point.id],
      window: open,
    });
  } else {
    read = await scanMarket(target, asked, open, scope);
  }
  const last = read.intervals.at(-1);
  const { gaps, window } =
    type === 'day_ahead' && end === undefined
      ? closeWindow(open, read.gaps, last && endOf(last))
      : { gaps: read.gaps, window: open };
  const scan = { ...read, gaps };
  const found = findSpikes(scan.intervals, asked);
  const shown = await Promise.all(
    found.events.slice(offset, offset + limit).map(async (event): Promise<Shown> => {
      const [{ point }] = event.peak.prices;
      const record = [...leads, ...extras].find(({ id }) => id === point);
      if (!include_context || !record) return { event };
      const region = authorityOf(record);
      return { event, context: await readContext(region, event.peak.startMs, timeZone, call) };
    }),
  );
  return {
    notices: scanNotices(target, asked, scan, window),
    result: pageResult(target, asked, { found, scan, shown, window }),
    scan,
  };
}

/** As `pagesOf()`, for events. They can still change while part of the window may yet be read. */
function eventPages(answers: readonly Answer[], { limit, offset }: Paging): Pages {
  const longest = Math.max(0, ...answers.map(({ result }) => result.events_total ?? 0));
  if (offset >= longest) {
    const isPast = offset > 0 && longest > 0;
    const notice = `There are no events at offset ${offset}: the longest list has ${longest}. Send a lower offset.`;
    return { hasMore: false, ...(isPast && { notice }) };
  }
  if (longest <= offset + limit) return { hasMore: false };
  const unsettled = answers.flatMap(({ result: { market }, scan }) => {
    const isOpen = scan?.gaps.some(
      ({ reason }) => reason === 'time_budget' || reason === 'upstream_unavailable',
    );
    return isOpen && market ? [market] : [];
  });
  return unsettled.length === 0
    ? { hasMore: true, nextOffset: offset + limit }
    : {
        hasMore: true,
        notice: `Pages are off until the scan of ${wordList(new Set(unsettled))} is complete, because its events can still change. Send the same call again, or raise limit, up to ${EVENT_LIMIT_CAP}.`,
      };
}

/* ── The tool ───────────────────────────────────────────────────────── */

export const findPriceSpikesTool = tool('usgrid_find_price_spikes', {
  description:
    'Find when and where wholesale prices were most extreme, without naming an hour or a location. Scans the main hubs and load zones of each market over a window and returns events with their peak price, every scanned location\'s price at that moment, and demand and generation for that hour and the hour before. Without a threshold the scan keeps the most extreme 1% of intervals, at least 12 when available, plus ties. Even a calm window can have events. Set only_named to true to scan only the places in where. Set direction to "low" for the lowest prices; for time spent below zero at one location, usgrid_get_prices has it in its summary.',
  annotations: { readOnlyHint: true, openWorldHint: true },
  enrichment: {
    notice: z.string().optional().describe('What to know before using these events.'),
    truncated: z
      .boolean()
      .optional()
      .describe('True when some market has more events than this page holds.'),
    shown: z.number().optional().describe('Events on this page, in all markets together.'),
    cap: z.number().optional().describe('The event limit applied to each market.'),
  },
  errors: [INVALID_WINDOW, ALL_SOURCES_UNAVAILABLE],

  input: z.object({
    where: itemsInput(
      'Markets or places, such as "ERCOT", "New England", or "Houston". A place scans its whole market unless only_named is true, with the place added when it is not a main hub or zone. A place in the West outside California\'s market, such as "Seattle", is scanned alone, at its one load point. One call reads the first 10 and returns the rest in deferred.',
    ),
    only_named: z
      .boolean()
      .default(false)
      .describe(
        'Scan only the hubs, zones, and nodes that where names, and not the rest of their market. A name with several hubs or zones, such as "Con Edison", scans those. The name of a market still scans all of it.',
      ),
    ...windowInputs(
      'today and the six days before it, with tomorrow for day_ahead once it is published',
    ),
    market_type: z
      .enum(MARKET_TYPES)
      .default('real_time')
      .describe(
        'real_time prices are set every 5 to 60 minutes as the grid runs; day_ahead prices are set for each hour on the day before. For SPP one call reads about three real_time days, or one of the last five, so a longer window takes several calls; its day_ahead prices are quicker.',
      ),
    direction: z
      .enum(['high', 'low'])
      .default('high')
      .describe('high finds the highest prices; low finds the lowest, negative ones included.'),
    threshold: z
      .number()
      .optional()
      .describe(
        "Price in USD/MWh that an interval has to reach: at least this for high, at most this for low. Without it, the scan keeps the most extreme 1% of intervals, at least 12 when available, plus ties. Where a window has hourly prices and shorter ones, as MISO's does up to today, they are then ranked by clock hour.",
      ),
    include_context: z
      .boolean()
      .default(true)
      .describe('Add demand and generation around the peak of each event.'),
    limit: z
      .number()
      .int()
      .min(1)
      .default(5)
      .describe(
        'Events to return for each market, most extreme first and not by date. A value over 50 is served as 50.',
      ),
    offset: z
      .number()
      .int()
      .min(0)
      .default(0)
      .describe('Events to skip in every market. Send the next_offset of the page before.'),
  }),

  output: z.object({
    markets: z
      .array(marketOutput)
      .describe(
        'One entry for each market, in the order asked. Prices are not ranked across them.',
      ),
    next_offset: z
      .number()
      .int()
      .optional()
      .describe(
        'Send as offset for the next page, with the rest of the call unchanged. When start or end was left out, send the dates in scanned, so that the events stay the same. Absent on the last page.',
      ),
    deferred: pageFields.deferred,
  }),

  async handler(input, ctx) {
    checkWindow(input);
    const call = createCallScope(ctx);
    const { limit, notice: clamped } = clampLimit(input.limit, EVENT_LIMIT_CAP);
    const paging = { limit, offset: input.offset };
    const { deferred, processed } = splitItems(input.where);
    const entries = await findTargets(processed, input.only_named, call);
    const scope = splitRows(call, entries.filter(({ unpriced }) => !unpriced).length);
    const western = {
      ids: entries.flatMap((entry) =>
        entry.unpriced
          ? []
          : entry.leads
              .filter((point) => point.type === 'western_load_point')
              .map((point) => point.id),
      ),
    };
    const answers = await Promise.all(
      entries.map(
        async (entry): Promise<Answer> =>
          entry.unpriced
            ? { notices: [], result: entry.unpriced }
            : answer(entry, input, paging, scope, western),
      ),
    );

    const failed = answers.flatMap(({ result, scan }) =>
      result.outcome === 'upstream_unavailable' && result.market
        ? [{ market: result.market, retryAfterSec: retryAfter(scan?.gaps ?? []), result }]
        : [],
    );
    if (failed.length > 0 && failed.length === answers.length) {
      const { data, literals, message } = describeFailures(
        failed.flatMap(({ market, result, retryAfterSec }) =>
          result.requested.map(({ location, text }) => ({
            requested: text,
            id: location?.id ?? market,
            source: market,
            retryAfterSec,
          })),
        ),
      );
      throw ctx.fail('all_sources_unavailable', message, data, { literals });
    }

    const events = answers.flatMap(({ result }) => result.events ?? []);
    const markets = answers.flatMap(({ result: { market, most_extreme } }) =>
      market && most_extreme ? [market] : [],
    );
    const pages = eventPages(answers, paging);
    enrichPages(ctx, {
      cap: limit,
      pages,
      shown: events.length,
      notices: [
        clamped,
        ...answers.flatMap(({ notices }) => notices),
        events.some(({ context }) => context)
          ? 'Conditions are shown beside a price and are not its cause.'
          : undefined,
        ...marketNotes(new Set(markets)),
      ],
    });
    return {
      markets: answers.map(({ result }) => result),
      ...(pages.nextOffset !== undefined && { next_offset: pages.nextOffset }),
      ...(deferred.length > 0 && { deferred }),
    };
  },

  format: ({ markets, ...rest }) =>
    renderSections(
      markets,
      ({ market, requested }) =>
        escapeMarkdownInline(market ?? requested.map(({ text }) => text).join(', ')),
      rest,
    ),
});
