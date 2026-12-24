/**
 * @fileoverview Finds when and where prices were most extreme in a market, with demand and generation
 * beside each event.
 * @module mcp-server/tools/definitions/find-price-spikes
 */

import { tool, z } from '@cyanheads/mcp-ts-core';
import { escapeMarkdownInline, markdown } from '@cyanheads/mcp-ts-core/utils';
import {
  ALL_SOURCES_UNAVAILABLE,
  describeFailures,
  INVALID_WINDOW,
} from '@/mcp-server/tools/shared/errors.js';
import { realTimeOnlyGuidance, seriesGuidance } from '@/mcp-server/tools/shared/guidance.js';
import {
  closeWindow,
  MARKET_TYPES,
  marketNotes,
  officialUrl,
  operatorOf,
  type PricedPlace,
  priceFields,
  priceSeriesOutcome,
  priceWindows,
  toPriceFields,
  withoutPrice,
} from '@/mcp-server/tools/shared/prices.js';
import { renderFields } from '@/mcp-server/tools/shared/render.js';
import {
  checkWindow,
  clampLimit,
  fuelMwOutput,
  gapOutput,
  locationOutput,
  outcomeFields,
  outcomeOutput,
  regionOutput,
  roundMinutes,
  roundMw,
  roundPrice,
  rowFields,
  seriesOutcome,
  sourceOutput,
  splitItems,
  toGaps,
  toLocation,
  toRegion,
  toSources,
  toWindow,
  windowInputs,
} from '@/mcp-server/tools/shared/schemas.js';
import {
  atInterval,
  enrichPages,
  outcomeDetails,
  type Pages,
  type Paging,
  retryAfter,
  wordList,
} from '@/mcp-server/tools/shared/series-results.js';
import { createCallScope, splitRows } from '@/services/grid/call-scope.js';
import { addDays, localDate, localIso, utcIso } from '@/services/grid/clock.js';
import { getGridService } from '@/services/grid/grid-service.js';
import { forecastError, holesIn, hourlyGeneration, hourlyLoad } from '@/services/grid/intervals.js';
import { cut, endOf, hourOf, inside, toSegments } from '@/services/grid/series.js';
import {
  type Direction,
  findSpikes,
  joinScans,
  type MarketInterval,
  type PointPrice,
  type PriceScan,
  type SpikeEvent,
  type Spikes,
  scanPrices,
} from '@/services/grid/spikes.js';
import type {
  CallScope,
  GenerationRow,
  Interval,
  LoadRow,
  LocationRecord,
  MarketType,
  OperatorId,
  OperatorModule,
  Segment,
  Series,
  SourceRef,
  Span,
} from '@/services/grid/types.js';
import {
  bundledPoints,
  findPoint,
  marketRegion,
  pointText,
  regionOf,
  regionText,
} from '@/services/places/bundled-places.js';
import type { RegionMatch, Resolution } from '@/services/places/types.js';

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
      ...priceFields,
    })
    .describe(description);

const conditionsOutput = z
  .object({
    interval_start: z.string().describe('Start of the hour, in UTC.'),
    interval_start_local: z.string().describe('Start of the hour on the local clock.'),
    outcome: outcomeOutput(['ok', 'partial', 'no_data', 'needs_eia_key', 'upstream_unavailable']),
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
    imports_mw: z
      .number()
      .optional()
      .describe('Imports that the source lists beside generation, in MW. Not part of mw.'),
  })
  .describe('One hour.');

/** Fields of the event itself, because an object of their own would nest the fuels a level deeper. */
const contextFields = {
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
  context_guidance: z.string().optional().describe('What to do about conditions that are missing.'),
  context_sources: z.array(sourceOutput).optional().describe('Where the conditions came from.'),
};

type EventContext = z.infer<z.ZodObject<typeof contextFields>>;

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

const { available_through: _, ...priceOutcomeFields } = outcomeFields;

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
          .describe('One text. It has a location when it named one, and none for a whole market.'),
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
    ]),
    market: z
      .enum(['CAISO', 'ERCOT', 'MISO', 'NYISO', 'ISO-NE', 'SPP', 'PJM'])
      .optional()
      .describe('Grid operator whose prices were scanned.'),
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
        start: z.string().describe('Start of the window, in UTC.'),
        end: z.string().describe('End of the window, in UTC, exclusive.'),
        minutes_covered: z.number().describe('Minutes in which some location has a price.'),
        minutes_expected: z.number().describe('Minutes in the window.'),
        locations: z
          .array(
            z
              .object({
                id: locationId,
                minutes_covered: z.number().describe('Minutes in which it has a price.'),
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
  .describe('One market, or one western load point.');

type MarketResult = z.infer<typeof marketOutput>;

/* ── What to scan ───────────────────────────────────────────────────── */

/** A text of `where`, and the location it named, if it named one. */
interface Requested {
  /** What the text covers beside the market, or doesn't. */
  note?: string | undefined;
  place?: PricedPlace;
  text: string;
}

interface Target {
  /** Locations scanned because `where` named them, beside the market's own. */
  extras: LocationRecord[];
  /** The market's hubs and zones, or the one western load point asked for. */
  leads: readonly LocationRecord[];
  operator: OperatorModule;
  requested: Requested[];
  unpriced?: never;
}

/** One entry of the result: a scan, or the whole result of a text that can't be scanned. */
type Entry = Target | { unpriced: MarketResult };

/**
 * The market that every candidate is a hub or zone of. `Texas` and `Massachusetts` are ambiguous for
 * one price, and clear for a scan of the market.
 */
function wholeMarket(found: Resolution): OperatorId | undefined {
  if (found.kind !== 'ambiguous' || found.total > found.candidates.length) return;
  const [market, ...others] = new Set(found.candidates.map((candidate) => candidate.market));
  const isWhole = found.candidates.every(({ type }) => type === 'hub' || type === 'load_zone');
  return isWhole && others.length === 0 ? market : undefined;
}

/** One entry for each market, in the order `where` first names them. */
async function findTargets(texts: readonly string[], call: CallScope): Promise<Entry[]> {
  const { config, operators, places } = getGridService();
  const found = await Promise.all(
    texts.map(async (text) => ({ found: await places.resolve(text, 'price', call), text })),
  );
  const entries = new Map<string, Entry>();
  const add = (key: string, market: OperatorId, alone: LocationRecord[], item: Requested) => {
    const known = entries.get(key);
    const target: Target =
      known && !known.unpriced
        ? known
        : {
            extras: [],
            leads: alone.length > 0 ? alone : bundledPoints(market).filter(({ scan }) => scan),
            operator: operatorOf(operators, market),
            requested: [],
          };
    entries.set(key, target);
    target.requested.push(item);
    const point = item.place?.point;
    const isScanned = [...target.leads, ...target.extras].some(({ id }) => id === point?.id);
    if (point && !isScanned) target.extras.push(point);
  };
  for (const { found: place, text } of found) {
    if (place.kind === 'point') {
      const { point } = place;
      const isAlone = point.type === 'western_load_point';
      add(isAlone ? pointText(point) : point.market, point.market, isAlone ? [point] : [], {
        place,
        text,
      });
      continue;
    }
    const market = wholeMarket(place);
    if (market) {
      // Texas is more than ERCOT, which the region of the same name says.
      const region = await places.resolve(text, 'region', call);
      const isSame = region.kind === 'region' && region.region.key === marketRegion(market).key;
      add(market, market, [], { note: isSame ? region.region.note : undefined, text });
    } else {
      entries.set(`"${text}"`, {
        unpriced: { requested: [{ text }], ...withoutPrice(place, config) },
      });
    }
  }
  return [...entries.values()];
}

/* ── The scan ───────────────────────────────────────────────────────── */

/** The same call with `ms` less time to start reads in. */
const holdBack = (call: CallScope, ms: number): CallScope => ({
  ...call,
  deadlineMs: call.deadlineMs - ms,
  remainingMs: () => Math.max(0, call.remainingMs() - ms),
});

/** Reads a market in parts small enough to hold, and keeps of each only what events need. */
async function scanMarket(
  { extras, leads, operator }: Target,
  type: MarketType,
  { direction, window }: { direction: Direction; window: Span },
  call: CallScope,
): Promise<PriceScan> {
  const points = [...leads, ...extras].map(({ id }) => id);
  const options = { direction, leads: leads.map(({ id }) => id) };
  let rowsLeft = call.rowsPerSeries;
  const read = async (span: Span): Promise<PriceScan> => {
    const rowsPerSeries = Math.min(rowsLeft, Math.floor(ROWS_HELD / points.length));
    rowsLeft -= rowsPerSeries;
    const scope = { ...call, rowsPerSeries };
    const found = await operator.prices(points, type, { kind: 'range', ...span }, scope);
    return scanPrices(found, { ...options, window: span });
  };
  let scan = await read(window);
  for (;;) {
    const stop = scan.gaps.at(-1);
    if (stop?.reason !== 'row_ceiling' || rowsLeft === 0) return scan;
    scan = joinScans(scan, await read({ startMs: stop.startMs, endMs: window.endMs }));
  }
}

/**
 * The reports behind the segments of many locations. Segments with the same kind of number are listed
 * as one, over the whole time that any location had it.
 */
function reportsOf(segments: readonly Segment<Interval>[]): z.infer<typeof sourceOutput>[] {
  const kinds = Map.groupBy(
    segments.toSorted((a, b) => a.span.startMs - b.span.startMs),
    ({ basis, nativeLengthSec, revision }) => `${basis} ${revision} ${nativeLengthSec}`,
  );
  return [...kinds.values()].flatMap((alike) => {
    const [first] = alike;
    if (!first) return [];
    const reports = new Map<string, SourceRef>();
    for (const ref of alike.flatMap(({ sources }) => sources)) {
      const key = `${ref.url} ${ref.supplies ?? ''}`;
      const { retrievedAtMs } = reports.get(key) ?? ref;
      const readAtMs = Math.min(retrievedAtMs, ref.retrievedAtMs);
      reports.set(key, { ...ref, retrievedAtMs: readAtMs });
    }
    const endMs = Math.max(...alike.map(({ span }) => span.endMs));
    const span = { startMs: first.span.startMs, endMs };
    return toSources([{ ...first, sources: [...reports.values()], span }]);
  });
}

/* ── Conditions beside an event ─────────────────────────────────────── */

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
    interval_start: utcIso(hour.startMs),
    interval_start_local: localIso(hour.startMs, timeZone),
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
    ...(mix?.importsMw !== undefined && { imports_mw: roundMw(mix.importsMw) }),
  };
}

/** The authority that a price point is in. A node's list doesn't say, so it gets its market's. */
function authorityOf({ id, market }: LocationRecord): RegionMatch {
  const bundled = findPoint(id, market);
  return bundled ? regionOf(bundled.authority) : marketRegion(market);
}

async function readContext(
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
  const load = loads.get(region.key) ?? { gaps: [], segments: [] };
  const generation = mixes.get(region.key) ?? { gaps: [], segments: [] };
  const guide = (asked: 'demand' | 'generation', series: Series<Interval>) =>
    // Every gap from the planner names its source, so this one is never quoted.
    seriesGuidance({ asked, gapsIn: 'none', id: region.key, series, source: 'EIA' });
  const [forLoad, forGeneration] = [guide('demand', load), guide('generation', generation)];
  // Past the end of EIA's files, what to do about generation repeats all there is to do about demand.
  const isRepeated = forLoad !== undefined && forGeneration?.startsWith(forLoad);
  const guidance = [isRepeated ? undefined : forLoad, forGeneration].filter(Boolean).join(' ');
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

/* ── Results ────────────────────────────────────────────────────────── */

interface Asked {
  direction: Direction;
  end?: string | undefined;
  include_context: boolean;
  market_type: MarketType;
  start?: string | undefined;
  threshold?: number | undefined;
}

/** One market's result, and what the rest of the response has to know about it. */
interface Answer {
  /** What the scan covers beyond the places asked for, or doesn't cover. */
  notices: string[];
  result: MarketResult;
  scan?: PriceScan;
}

const JOINED = 'Intervals less than an hour apart are one event.';

function ruleText({ direction, threshold }: Asked): string {
  const [extreme, past] = direction === 'high' ? ['highest', 'above'] : ['lowest', 'below'];
  return threshold === undefined
    ? `Took the ${extreme} price among the scanned locations in each interval, and kept the 1% of intervals where it was most extreme, at least 12, with ties. ${JOINED}`
    : `Took the ${extreme} price among the scanned locations in each interval, and kept the intervals where it was at or ${past} the threshold. ${JOINED}`;
}

function noneFoundText({ direction, threshold }: Asked): string {
  const [past, change] = direction === 'high' ? ['above', 'lower'] : ['below', 'higher'];
  return `No interval was at or ${past} ${threshold} USD/MWh. most_extreme is the closest. Send a ${change} threshold, or none for the most extreme 1% of intervals.`;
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
  const toPeak = ({ prices: [{ point, row }], startMs }: MarketInterval) => ({
    location_id: idOf(point),
    location_name: points.get(point)?.name ?? point,
    interval_start: utcIso(startMs),
    interval_start_local: localIso(startMs, timeZone),
    ...toPriceFields(row),
  });
  const toPrice = ({ point, row }: PointPrice) => ({
    location_id: idOf(point),
    ...toPriceFields(row),
    ...(named.has(point) && { requested: true as const }),
  });
  const series = {
    gaps: scan.gaps.map((gap) => ({ ...gap, source: operator.id })),
    segments: toSegments(scan.intervals, 'market_result', 0, []),
  };
  const outcome = priceSeriesOutcome(series);
  const isNoneFound = outcome === 'ok' && found.events.length === 0;
  const { next_start, ...details } = outcomeDetails({
    asked: asked.market_type,
    id: scannedText(leads),
    isScan: true,
    series,
    source: operator.id,
  });
  // After running out of time, the same call goes on. A new start would draw a line of its own.
  const isFull = scan.gaps.at(-1)?.reason === 'row_ceiling';
  const missedMs = holesIn(scan.intervals, window).reduce(
    (sum, { endMs, startMs }) => sum + endMs - startMs,
    0,
  );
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
      rule: ruleText(asked),
      ...(threshold !== undefined && { threshold_used: roundPrice(threshold) }),
      intervals_kept: intervalsKept,
    },
    ...(mostExtreme && { most_extreme: toPeak(mostExtreme) }),
    scanned: {
      ...toWindow(window),
      minutes_covered: roundMinutes((window.endMs - window.startMs - missedMs) / MINUTE_MS),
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

async function answer(
  target: Target,
  asked: Asked,
  { limit, offset }: Paging,
  call: CallScope,
): Promise<Answer> {
  const { extras, leads, operator, requested } = target;
  const { direction, include_context, market_type: type } = asked;
  const { timeZone } = operator;
  if (!leads.some(({ marketTypes }) => marketTypes.includes(type))) {
    const head = toHead(requested, operator, type);
    return {
      notices: [],
      result: { ...head, outcome: 'no_data', guidance: realTimeOnlyGuidance() },
    };
  }
  const { end } = asked;
  const isDefault = asked.start === undefined && end === undefined;
  const start = isDefault
    ? addDays(localDate(Date.now(), timeZone), -DEFAULT_DAYS_BACK)
    : asked.start;
  const open = priceWindows({ end, start }, [type], timeZone).get(type);
  if (open?.kind !== 'range') throw new Error('A scan needs a window.');

  const scope = include_context ? holdBack(call, CONTEXT_RESERVE_MS) : call;
  const read = await scanMarket(target, type, { direction, window: open }, scope);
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
  const mostMs = Math.max(0, ...leads.map(({ id }) => scan.coveredMs.get(id) ?? 0));
  const asPoints = new Set(requested.flatMap(({ place }) => (place ? pointText(place.point) : [])));
  const without = mostMs > 0 ? leads.filter(({ id }) => !scan.coveredMs.get(id)) : [];
  return {
    notices: [
      ...(asPoints.size > 0 && leads.length > 1
        ? [
            `where named ${wordList(asPoints)}, and a scan covers all of ${operator.id}, so events can be anywhere in it. For one location alone, call usgrid_get_prices.`,
          ]
        : []),
      ...(without.length > 0
        ? [
            `${wordList(without.map(pointText))} ${without.length === 1 ? 'has' : 'have'} no price in this window.`,
          ]
        : []),
      ...extras
        .filter(({ id }) => (scan.coveredMs.get(id) ?? 0) < mostMs)
        .map(
          (point) =>
            `${pointText(point)} has prices for ${roundMinutes((scan.coveredMs.get(point.id) ?? 0) / MINUTE_MS)} of the ${roundMinutes(mostMs / MINUTE_MS)} minutes scanned, so an event there can be missing.`,
        ),
    ],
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
    'Find when and where wholesale prices were most extreme, without naming an hour or a location. Scans the main hubs and load zones of each market over a window and returns events with their peak price, every scanned location\'s price at that moment, and demand and generation for that hour and the hour before. Without a threshold the events are the most extreme 1% of the window\'s own intervals, so a calm window has them too. Set direction to "low" for the lowest prices; for time spent below zero at one location, usgrid_get_prices has it in its summary.',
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
    where: z
      .array(z.string())
      .min(1)
      .max(10)
      .describe(
        'Markets or places, such as "ERCOT", "New England", or "Houston". A place scans its whole market, with the place added when it is not a main hub or zone. A place in the West outside California\'s market, such as "Seattle", is scanned alone, at its one load point.',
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
        'Price in USD/MWh that an interval has to reach: at least this for high, at most this for low. Without it, the most extreme 1% of intervals are kept, and never fewer than 12.',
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
  }),

  async handler(input, ctx) {
    checkWindow(input);
    const call = createCallScope(ctx);
    const { limit, notice: clamped } = clampLimit(input.limit, EVENT_LIMIT_CAP);
    const paging = { limit, offset: input.offset };
    const entries = await findTargets(splitItems(input.where).processed, call);
    const scope = splitRows(call, entries.filter(({ unpriced }) => !unpriced).length);
    const answers = await Promise.all(
      entries.map(
        async (entry): Promise<Answer> =>
          entry.unpriced
            ? { notices: [], result: entry.unpriced }
            : answer(entry, input, paging, scope),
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
    };
  },

  format: ({ markets, ...rest }) => {
    const text = markdown();
    for (const market of markets) {
      text.h2(
        escapeMarkdownInline(market.market ?? market.requested.map(({ text }) => text).join(', ')),
      );
      renderFields(text, market);
    }
    renderFields(text, rest);
    return [{ type: 'text', text: text.build() }];
  },
});
