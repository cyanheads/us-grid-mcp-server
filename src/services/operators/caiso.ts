/**
 * @fileoverview CAISO: prices and renewable forecasts from OASIS, demand and generation from Outlook.
 * @module services/operators/caiso
 */

import { internalError, McpError } from '@cyanheads/mcp-ts-core/errors';
import { logger, withExtra } from '@cyanheads/mcp-ts-core/utils';
import {
  addDays,
  dayBounds,
  localDate,
  localDates,
  wallAt,
  wallOnDate,
  wallTime,
  wallToUtc,
} from '@/services/grid/clock.js';
import { type FuelLabelMeaning, fuelForLabel, warnOfFuels } from '@/services/grid/fuels.js';
import {
  addGap,
  currentInterval,
  cut,
  type Explain,
  endOf,
  explainHoles,
  type Horizon,
  hourOf,
  inside,
  newestOnly,
  type Piece,
  readable,
  toSeries,
} from '@/services/grid/series.js';
import type {
  CallScope,
  Fuel,
  Gap,
  GenerationRow,
  Interval,
  LoadRow,
  LocationRecord,
  MarketType,
  OperatorModule,
  PriceCoverage,
  PriceRow,
  RegionRef,
  RenewableForecastRow,
  Series,
  SourceRef,
  Span,
  Window,
} from '@/services/grid/types.js';
import {
  checkLastBreak,
  eachLine,
  findColumns,
  numberAt,
  splitCells,
  splitRow,
} from '@/services/net/csv.js';
import {
  type FailedRead,
  failedRead,
  fetchFrom,
  lastModifiedMs,
  parseReply,
  type ReadScope,
  unexpectedReply,
} from '@/services/net/fetch.js';
import type { Pacers } from '@/services/net/pacers.js';
import { readCached, readUnits, UnitCache, type UnitResult } from '@/services/net/unit-cache.js';
import { openZip } from '@/services/net/zip.js';
import { pricedIds } from './caiso-coverage.js';
import { holesInLoad, isMeasured } from './load-rows.js';
import { noFeed, type OperatorBudgets } from './operator-deps.js';
import { postedBeforeMs, readNewestPrices } from './price-days.js';
import { notATime, sourceRef } from './reply.js';

const ZONE = 'America/Los_Angeles';
/** The one region CAISO has feeds for, by its EIA code. */
const REGION = 'CISO';

const OASIS = 'https://oasis.caiso.com/oasisapi/SingleZip?resultformat=6';
const OUTLOOK = 'https://www.caiso.com/outlook/';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const SAMPLE_MS = 5 * MINUTE_MS;
const SAMPLE_SEC = SAMPLE_MS / 1000;
const HOUR_SEC = HOUR_MS / 1000;

/** How far back OASIS goes. */
const OASIS_MONTHS = 39;
/** The first day Outlook has files for demand and generation. */
const FIRST_OUTLOOK_DATE = '2018-06-01';
/** Locations in one OASIS request. */
const MAX_POINTS = 10;
/** The longest span of one OASIS request. The autumn clock change makes 31 days an hour longer. */
const MAX_REQUEST_MS = 31 * DAY_MS;
/** How far back the latest real-time price is looked for. */
const LATEST_REACH_MS = 30 * MINUTE_MS;

const OUTLOOK_COST_MS = 1_000;
const LIVE_TTL_MS = MINUTE_MS;
const RECENT_TTL_MS = 5 * MINUTE_MS;
const DONE_TTL_MS = DAY_MS;
const SETTLED_TTL_MS = 7 * DAY_MS;

/** Says why demand is missing, in place of `explainHoles()`. */
function explainDemandHoles(
  gaps: Gap[],
  rows: readonly LoadRow[],
  span: Span,
  { historyMs }: Horizon,
): void {
  const nowMs = Date.now();
  for (const hole of holesInLoad(rows, span, nowMs)) {
    addGap(gaps, cut(hole, { startMs: hole.startMs, endMs: historyMs }), {
      reason: 'before_history',
    });
    addGap(gaps, cut(hole, { startMs: historyMs, endMs: hole.endMs }), {
      reason: hole.endMs >= hourOf(nowMs) ? 'not_published_yet' : 'missing_upstream',
    });
  }
}

function groupsOf<T>(items: readonly T[], size: number): T[][] {
  const groups: T[][] = [];
  for (let at = 0; at < items.length; at += size) groups.push(items.slice(at, at + size));
  return groups;
}

/* ── OASIS ──────────────────────────────────────────────────────────── */

interface OasisReport {
  /** Name, version, and market: everything but the time and the locations. */
  readonly query: string;
  readonly report: string;
}

interface OasisRequest extends OasisReport, Span {
  readonly costMs: number;
  readonly points?: readonly string[];
}

/** `20261222T08:00-0000`, in UTC. */
function oasisTime(ms: number): string {
  return `${new Date(ms).toISOString().slice(0, 16).replaceAll('-', '')}-0000`;
}

/** What a result cites: the report's address, without the window or the locations. */
function oasisSource({ query, report }: OasisReport, retrievedAtMs: number): SourceRef {
  return { source: 'CAISO', report, url: `${OASIS}&${query}`, retrievedAtMs };
}

const ERROR_CODE = /ERR_CODE>(\d{1,6})</;
const NO_DATA = '1000';
/** A bad parameter, and a span over 31 days. */
const BAD_REQUEST: ReadonlySet<string> = new Set(['1001', '1004']);

function startsAsXml(bytes: Uint8Array): boolean {
  return new TextDecoder().decode(bytes.subarray(0, 5)) === '<?xml';
}

/**
 * Sends one OASIS request and gives each line of the reply to `onLine`, header first. Returns false
 * when OASIS has no data for any of it. OASIS answers 200 either way, and may name an error file
 * `.csv`, so only the content tells.
 */
function readOasis(
  { caisoOasis }: Pick<Pacers, 'caisoOasis'>,
  scope: ReadScope,
  { costMs, endMs, points, query, report, startMs }: OasisRequest,
  onLine: (cells: readonly string[]) => void,
): Promise<boolean> {
  const window = `startdatetime=${oasisTime(startMs)}&enddatetime=${oasisTime(endMs)}`;
  const nodes = points ? `&node=${points.map(encodeURIComponent).join(',')}` : '';
  const url = `${OASIS}&${query}&${window}${nodes}`;
  return fetchFrom(caisoOasis, scope, { url, report, costMs }, async (reply) => {
    const files = openZip(await reply.bytes()).map((entry) => entry.read());
    const [first] = files;
    if (!first) throw unexpectedReply(report, 'the archive is empty');
    if (!files.every(startsAsXml)) {
      for (const file of files) eachLine(file, (line) => onLine(splitCells(line)));
      return true;
    }
    const [, code = 'unknown'] = ERROR_CODE.exec(new TextDecoder().decode(first)) ?? [];
    if (code === NO_DATA) return false;
    if (BAD_REQUEST.has(code)) {
      logger.error(
        `${report}: OASIS refused the query with error ${code}.`,
        withExtra(scope.ctx, { report, query, window, points: points?.length ?? 0 }),
      );
      throw internalError(`${report}: OASIS refused the query.`, { reason: 'bad_query', code });
    }
    throw unexpectedReply(report, `OASIS answered with error ${code}`);
  });
}

function utcTime(text: string, report: string): number {
  const ms = Date.parse(text);
  if (Number.isNaN(ms)) throw notATime(text, report);
  return ms;
}

/* ── Prices ─────────────────────────────────────────────────────────── */

const MARKETS = {
  real_time: {
    lengthMs: SAMPLE_MS,
    query: 'queryname=PRC_INTVL_LMP&version=3&market_run_id=RTM',
    report: 'Real-time 5-minute prices (PRC_INTVL_LMP)',
    valueColumn: 'VALUE',
    maxDays: 7,
    maxPointDays: 21,
    /** 10 seconds for a full request. */
    costMs: (pointDays: number) => 2_000 + (8_000 * pointDays) / 21,
  },
  day_ahead: {
    lengthMs: HOUR_MS,
    query: 'queryname=PRC_LMP&version=12&market_run_id=DAM',
    report: 'Day-ahead hourly prices (PRC_LMP)',
    valueColumn: 'MW',
    maxDays: 31,
    maxPointDays: 310,
    /** 8 seconds for a full request. */
    costMs: (pointDays: number) => 2_000 + (6_000 * pointDays) / 310,
  },
} as const satisfies Record<MarketType, unknown>;

type Component = 'congestion' | 'energy' | 'ghg' | 'loss' | 'price';

const COMPONENTS: ReadonlyMap<string, Component> = new Map([
  ['LMP', 'price'],
  ['MCE', 'energy'],
  ['MCC', 'congestion'],
  ['MCL', 'loss'],
  ['MGHG', 'ghg'],
]);

/** One value per interval of a local day, `NaN` where OASIS gives none. */
type PointDay = Partial<Record<Component, Float64Array>>;

/** One local day of prices. */
interface PriceDay {
  /** Why the points that aren't in `points` couldn't be added to a day that was held. */
  readonly missed?: FailedRead;
  /** Every point that was asked for. One without prices that day has an empty entry. */
  readonly points: ReadonlyMap<string, PointDay>;
  readonly retrievedAtMs: number;
}

function priceDayBytes({ points }: PriceDay): number {
  let bytes = 500;
  for (const point of points.values()) {
    bytes += 300;
    for (const values of Object.values(point)) bytes += 100 + values.byteLength;
  }
  return bytes;
}

/** A day with every price in place doesn't change. */
function priceDayTtlMs({ points }: PriceDay): number {
  const isFull = [...points.values()].every(
    ({ price }) => price !== undefined && !price.includes(Number.NaN),
  );
  return isFull ? SETTLED_TTL_MS : RECENT_TTL_MS;
}

function priceRows(point: PointDay | undefined, startMs: number, lengthMs: number): PriceRow[] {
  const rows: PriceRow[] = [];
  for (const [slot, price] of point?.price?.entries() ?? []) {
    if (Number.isNaN(price)) continue;
    const row: PriceRow = { startMs: startMs + slot * lengthMs, lengthSec: lengthMs / 1000, price };
    for (const component of ['energy', 'congestion', 'loss', 'ghg'] as const) {
      const value = point?.[component]?.[slot];
      if (value !== undefined && !Number.isNaN(value)) row[component] = value;
    }
    rows.push(row);
  }
  return rows;
}

const PRICE_COLUMNS = { start: 'INTERVALSTARTTIME_GMT', node: 'NODE', component: 'LMP_TYPE' };

/** Collects the rows of a price reply, one per component and in no fixed order, into days. */
class PriceDays {
  #columns: Record<keyof typeof PRICE_COLUMNS | 'value', number> | undefined;
  #hasOtherDays = false;
  #hasPrices = false;
  readonly #days: { points: Map<string, PointDay>; span: Span }[];
  readonly #lengthMs: number;
  readonly #report: string;
  /** A time appears on five rows for every point. */
  readonly #slots = new Map<
    string,
    { points: Map<string, PointDay>; slot: number; slots: number }
  >();
  readonly #valueColumn: string;

  constructor(dates: readonly string[], points: readonly string[], type: MarketType) {
    const { lengthMs, report, valueColumn } = MARKETS[type];
    this.#days = dates.map((date) => ({
      span: dayBounds(date, ZONE),
      points: new Map(points.map((point) => [point, {}])),
    }));
    this.#lengthMs = lengthMs;
    this.#report = report;
    this.#valueColumn = valueColumn;
  }

  readonly add = (cells: readonly string[]): void => {
    if (!this.#columns) {
      const columns = { ...PRICE_COLUMNS, value: this.#valueColumn };
      this.#columns = findColumns(cells, this.#report, columns);
      return;
    }
    const component = COMPONENTS.get(cells[this.#columns.component] ?? '');
    const value = numberAt(cells, this.#columns.value);
    if (!component || value === undefined) return;
    const place = this.#placeOf(cells[this.#columns.start] ?? '');
    const point = place?.points.get(cells[this.#columns.node] ?? '');
    if (!place || !point) return;
    point[component] ??= new Float64Array(place.slots).fill(Number.NaN);
    point[component][place.slot] = value;
    this.#hasPrices = true;
  };

  #placeOf(time: string) {
    let place = this.#slots.get(time);
    if (!place) {
      const ms = utcTime(time, this.#report);
      const day = this.#days.find(({ span }) => ms >= span.startMs && ms < span.endMs);
      if (!day) {
        // A reply can end with the interval after the last one asked for.
        if (!this.#days.some(({ span }) => ms === span.endMs)) this.#hasOtherDays = true;
        return;
      }
      const slots = (day.span.endMs - day.span.startMs) / this.#lengthMs;
      const slot = (ms - day.span.startMs) / this.#lengthMs;
      if (!Number.isInteger(slot)) {
        throw unexpectedReply(this.#report, 'a row is not on an interval of this market');
      }
      place = { points: day.points, slot, slots };
      this.#slots.set(time, place);
    }
    return place;
  }

  /** @throws {McpError} `reason: 'unexpected_reply'` when every price was for some other day. */
  build(): PriceDay[] {
    if (this.#hasOtherDays && !this.#hasPrices) {
      throw unexpectedReply(this.#report, 'the prices are for another day');
    }
    const retrievedAtMs = Date.now();
    return this.#days.map(({ points }) => ({ points, retrievedAtMs }));
  }
}

/** Days of prices to ask for together. */
interface PriceRequest {
  readonly dates: string[];
  readonly points: readonly string[];
}

/** CAISO posts its day-ahead results by 13:00 on the day before. */
function dayAheadExpectedAtMs(ms: number): number {
  return postedBeforeMs(ms, ZONE, 13 * 60);
}

/** An interval's price is out by the time the interval ends. */
function realTimeExpectedAtMs(ms: number): number {
  return ms + SAMPLE_MS;
}

/** The oldest day OASIS still has. */
function oasisStartMs(nowMs: number): number {
  const [year = 0, month = 0, day = 0] = localDate(nowMs, ZONE).split('-').map(Number);
  return wallToUtc(wallTime(year, month - OASIS_MONTHS, day), ZONE);
}

/* ── Renewable forecast and locations ───────────────────────────────── */

const RENEWABLE_FORECAST: OasisReport = {
  query: 'queryname=SLD_REN_FCST&version=1',
  report: 'Wind and solar forecast (SLD_REN_FCST)',
};

const FORECAST_COLUMNS = {
  start: 'INTERVALSTARTTIME_GMT',
  hub: 'TRADING_HUB',
  kind: 'RENEWABLE_TYPE',
  run: 'MARKET_RUN_ID',
  value: 'MW',
};
/** CAISO's own hubs. The file has western utilities beside them. */
const FORECAST_HUBS: ReadonlySet<string> = new Set(['NP15', 'SP15', 'ZP26']);
const FORECAST_KINDS: ReadonlyMap<string, 'solarMw' | 'windMw'> = new Map([
  ['Solar', 'solarMw'],
  ['Wind', 'windMw'],
]);

/** Adds the hubs of each hour. An hour that lacks a hub the file has elsewhere has no total. */
class ForecastHours {
  #columns: Record<keyof typeof FORECAST_COLUMNS, number> | undefined;
  readonly #hubs = { solarMw: new Set<string>(), windMw: new Set<string>() };
  readonly #values = new Map<
    number,
    { solarMw: Map<string, number>; windMw: Map<string, number> }
  >();

  readonly add = (cells: readonly string[]): void => {
    const { report } = RENEWABLE_FORECAST;
    if (!this.#columns) {
      this.#columns = findColumns(cells, report, FORECAST_COLUMNS);
      return;
    }
    const { hub: hubAt, kind: kindAt, run, start, value } = this.#columns;
    const hub = cells[hubAt] ?? '';
    const kind = FORECAST_KINDS.get(cells[kindAt] ?? '');
    const mw = numberAt(cells, value);
    if (!kind || mw === undefined || cells[run] !== 'DAM' || !FORECAST_HUBS.has(hub)) return;
    const startMs = utcTime(cells[start] ?? '', report);
    const hour = this.#values.get(startMs) ?? { solarMw: new Map(), windMw: new Map() };
    hour[kind].set(hub, mw);
    this.#hubs[kind].add(hub);
    this.#values.set(startMs, hour);
  };

  build(): RenewableForecastRow[] {
    const total = (kind: 'solarMw' | 'windMw', byHub: ReadonlyMap<string, number>) =>
      byHub.size > 0 && byHub.size === this.#hubs[kind].size
        ? [...byHub.values()].reduce((sum, mw) => sum + mw, 0)
        : undefined;
    return [...this.#values]
      .sort(([a], [b]) => a - b)
      .flatMap(([startMs, hour]): RenewableForecastRow[] => {
        const solarMw = total('solarMw', hour.solarMw);
        const windMw = total('windMw', hour.windMw);
        if (solarMw === undefined && windMw === undefined) return [];
        return [
          {
            startMs,
            lengthSec: HOUR_SEC,
            forecast: 'day_ahead',
            ...(solarMw !== undefined && { solarMw }),
            ...(windMw !== undefined && { windMw }),
          },
        ];
      });
  }
}

const NODE_COLUMNS = { name: 'DESCRIPTION', from: 'EFF_START_DT_GMT', to: 'EFF_END_DT_GMT' };

/** Hubs, zones, and other groups of nodes are in one report, the 22,000 single nodes in another. */
const LOCATION_REPORTS = [
  {
    query: 'queryname=ATL_APNODE&version=1&APnode_type=ALL',
    report: 'Aggregated pricing nodes (ATL_APNODE)',
    columns: { ...NODE_COLUMNS, id: 'APNODE_ID', type: 'APNODE_TYPE' },
  },
  {
    query: 'queryname=ATL_PNODE&version=1&Pnode_type=ALL',
    report: 'Pricing nodes (ATL_PNODE)',
    columns: { ...NODE_COLUMNS, id: 'PNODE_ID', type: 'PNODE_TYPE' },
  },
] as const satisfies readonly (OasisReport & { columns: Record<string, string> })[];

interface ListedNode {
  id: string;
  name: string;
  type: string;
}

const WESTERN_POINT = 'ELAP_';

function locationType(id: string, apnodeType: string): LocationRecord['type'] {
  if (id.startsWith(WESTERN_POINT)) return 'western_load_point';
  if (apnodeType === 'TH') return 'hub';
  return id.startsWith('DLAP_') ? 'load_zone' : 'node';
}

/* ── Outlook ────────────────────────────────────────────────────────── */

const SAMPLE_TIME = /^(\d{1,2}):(\d{2})$/;
const MINUTES_IN_DAY = 1440;

/** Turns the cells of one interval into a row, or into nothing when they are all blank. */
type SampleReader<Row> = (cells: readonly string[], startMs: number) => Row | undefined;

interface OutlookReport<Row> {
  readonly file: 'demand' | 'fuelsource';
  /** Whether the row holds a measured value, and not only a forecast. */
  isMeasured(row: Row): boolean;
  reader(header: readonly string[], call: CallScope): SampleReader<Row>;
  readonly report: string;
}

/**
 * Reads an Outlook file: 5-minute values, each labeled with the Pacific time its interval ends and
 * no date. The first row, 00:00, is the last interval of the day before. A second 00:00 at the end
 * is the day's own last one. In autumn the file has the repeated hour once, which is taken as its
 * first pass. In spring it has blank rows for the hour that is skipped.
 */
function readSamples<Row>(
  text: string,
  date: string,
  report: string,
  begin: (header: readonly string[]) => SampleReader<Row>,
): Row[] {
  const rows: Row[] = [];
  let header: string[] | undefined;
  let read: SampleReader<Row> | undefined;
  let timeColumn = 0;
  let previousMinute = -1;
  checkLastBreak(text, report);
  eachLine(text, (line) => {
    if (!header || !read) {
      header = splitCells(line);
      timeColumn = findColumns(header, report, { time: 'Time' }).time;
      read = begin(header);
      return;
    }
    const cells = splitRow(line, header, report);
    const label = cells[timeColumn] ?? '';
    const [, hour, minute] = SAMPLE_TIME.exec(label.trim()) ?? [];
    if (hour === undefined) {
      throw unexpectedReply(report, `"${label.slice(0, 40)}" is not a time of day`);
    }
    const labeled = Number(hour) * 60 + Number(minute);
    const minuteOfDay = labeled === 0 && previousMinute > 0 ? MINUTES_IN_DAY : labeled;
    if (minuteOfDay <= previousMinute) return;
    previousMinute = minuteOfDay;
    const wall = wallOnDate(date, minuteOfDay);
    const endMs = wallToUtc(wall, ZONE);
    if (wallAt(endMs, ZONE) !== wall) return;
    const row = read(cells, endMs - SAMPLE_MS);
    if (row) rows.push(row);
  });
  return rows;
}

const DEMAND: OutlookReport<LoadRow> = {
  file: 'demand',
  report: 'Outlook demand',
  isMeasured,
  reader(header) {
    const columns = findColumns(header, DEMAND.report, {
      dayAhead: 'Day ahead forecast',
      demand: 'Current demand',
      hourAhead: 'Hour ahead forecast',
    });
    return (cells, startMs) => {
      const demandMw = numberAt(cells, columns.demand);
      const dayAheadForecastMw = numberAt(cells, columns.dayAhead);
      const latestForecastMw = numberAt(cells, columns.hourAhead);
      if ((demandMw ?? dayAheadForecastMw ?? latestForecastMw) === undefined) return;
      return {
        startMs,
        lengthSec: SAMPLE_SEC,
        ...(demandMw !== undefined && { demandMw }),
        ...(dayAheadForecastMw !== undefined && { dayAheadForecastMw }),
        ...(latestForecastMw !== undefined && { latestForecastMw }),
      };
    };
  },
};

const FUEL: OutlookReport<GenerationRow> = {
  file: 'fuelsource',
  report: 'Outlook supply by fuel',
  isMeasured: () => true,
  reader(header, call) {
    const { report } = FUEL;
    const fuels: { column: number; meaning: FuelLabelMeaning }[] = [];
    const unknown = new Set<string>();
    for (const [column, label] of header.entries()) {
      if (label.trim() === 'Time') continue;
      const meaning = fuelForLabel('CAISO', label);
      if (!meaning) unknown.add(label);
      fuels.push({ column, meaning: meaning ?? 'unknown' });
    }
    if (unknown.size === fuels.length) throw unexpectedReply(report, 'no column is a known fuel');
    warnOfFuels(call, report, unknown);
    return (cells, startMs) => {
      const mw: Partial<Record<Fuel, number>> = {};
      let importsMw: number | undefined;
      for (const { column, meaning } of fuels) {
        const value = numberAt(cells, column);
        if (value === undefined || meaning === 'counted_elsewhere') continue;
        if (meaning === 'imports') importsMw = value;
        else mw[meaning] = (mw[meaning] ?? 0) + value;
      }
      if (Object.keys(mw).length === 0) return;
      return {
        startMs,
        lengthSec: SAMPLE_SEC,
        mw,
        ...(importsMw !== undefined && { importsMw }),
      };
    };
  },
};

/** One local day of an Outlook file. It has no source when CAISO has no file for the day. */
interface OutlookDay<Row> {
  readonly rows: readonly Row[];
  readonly source?: SourceRef;
}

/* ── The module ─────────────────────────────────────────────────────── */

export interface CaisoDeps {
  readonly budgets: OperatorBudgets;
  readonly pacers: Pick<Pacers, 'caisoOasis' | 'caisoOutlook'>;
}

export function createCaiso({ budgets, pacers }: CaisoDeps): OperatorModule {
  const priceDays = new UnitCache<PriceDay>(budgets.priceDays);
  /** Replies in progress, so that equal requests made at once are sent once. Nothing stays in it. */
  const priceReplies = new UnitCache<readonly PriceDay[]>(budgets.priceDays);

  /** A day that is held and current, with whatever points it has. Never sends a request. */
  const heldDay = async (key: string, call: CallScope): Promise<PriceDay | undefined> => {
    try {
      return await priceDays.read(call, {
        key,
        bytes: priceDayBytes,
        ttlMs: priceDayTtlMs,
        // No call has this much time, so a day that isn't held is never read here.
        costMs: Number.POSITIVE_INFINITY,
        load: () => Promise.reject(internalError('A lookup started a read.')),
      });
    } catch (error) {
      if (error instanceof McpError && error.data?.reason === 'out_of_time') return;
      throw error;
    }
  };

  /** Keeps a day that arrived with others, added to the points already held. */
  const keepDay = (key: string, day: PriceDay, call: CallScope): Promise<PriceDay> =>
    priceDays.read(call, {
      key,
      bytes: priceDayBytes,
      ttlMs: priceDayTtlMs,
      costMs: 0,
      covers: ({ points }) => [...day.points.keys()].every((point) => points.has(point)),
      load: (_scope, held) =>
        Promise.resolve(
          held?.isFresh
            ? {
                points: new Map([...held.value.points, ...day.points]),
                retrievedAtMs: Math.min(held.value.retrievedAtMs, day.retrievedAtMs),
              }
            : day,
        ),
    });

  const requestPrices = async (
    { dates, points }: PriceRequest,
    type: MarketType,
    publishedToMs: number,
    call: CallScope,
  ): Promise<readonly PriceDay[]> => {
    const { costMs: costOf, query, report } = MARKETS[type];
    const [first = '', last = first] = [dates[0], dates.at(-1)];
    const costMs = costOf(dates.length * points.length);
    const request: OasisRequest = {
      query,
      report,
      points,
      costMs,
      startMs: dayBounds(first, ZONE).startMs,
      endMs: Math.min(dayBounds(last, ZONE).endMs, publishedToMs),
    };
    const days = await priceReplies.read(call, {
      key: `CAISO:${type}:${first}:${last}:${points.join()}`,
      costMs,
      bytes: () => 0,
      ttlMs: 0,
      load: async (scope) => {
        const collected = new PriceDays(dates, points, type);
        await readOasis(pacers, scope, request, collected.add);
        return parseReply(scope, report, () => collected.build());
      },
    });
    await Promise.all(
      dates.map((date, index) => {
        const day = days[index];
        return day && keepDay(`CAISO:${type}:${date}`, day, call);
      }),
    );
    return days;
  };

  /** Up to ten points over whole local days: held days first, then as few requests as will do. */
  const readPriceDays = async (
    points: readonly string[],
    type: MarketType,
    dates: readonly string[],
    publishedToMs: number,
    call: CallScope,
  ): Promise<ReadonlyMap<string, UnitResult<PriceDay>>> => {
    const { maxDays, maxPointDays } = MARKETS[type];
    const results = new Map<string, UnitResult<PriceDay>>();
    const requests: PriceRequest[] = [];
    for (const date of dates) {
      const held = await heldDay(`CAISO:${type}:${date}`, call);
      if (held) results.set(date, { ok: true, value: held });
      const missing = points.filter((point) => !held?.points.has(point));
      if (missing.length === 0) continue;
      const open = requests.at(-1);
      const [first = date, last = date] = [open?.dates[0], open?.dates.at(-1)];
      const spanMs = dayBounds(date, ZONE).endMs - dayBounds(first, ZONE).startMs;
      const isRoom =
        open &&
        addDays(last, 1) === date &&
        open.points.join() === missing.join() &&
        open.dates.length < Math.min(maxDays, Math.floor(maxPointDays / missing.length)) &&
        spanMs <= MAX_REQUEST_MS;
      if (isRoom) open.dates.push(date);
      else requests.push({ dates: [date], points: missing });
    }
    const replies = await readUnits(call, requests, pacers.caisoOasis.atOnce, (request) =>
      requestPrices(request, type, publishedToMs, call),
    );
    for (const [index, { dates: asked }] of requests.entries()) {
      const reply = replies[index];
      for (const [at, date] of asked.entries()) {
        if (!reply) continue;
        const known = results.get(date);
        const held = known?.ok ? known.value : undefined;
        if (!reply.ok) {
          const { failed } = reply;
          results.set(date, held ? { ok: true, value: { ...held, missed: failed } } : reply);
          continue;
        }
        const day = reply.value[at];
        if (!day) continue;
        const value = held ? { ...day, points: new Map([...held.points, ...day.points]) } : day;
        results.set(date, { ok: true, value });
      }
    }
    return results;
  };

  const rangePrices = async (
    points: readonly string[],
    type: MarketType,
    window: Span,
    call: CallScope,
  ): Promise<ReadonlyMap<string, Series<PriceRow>>> => {
    const { lengthMs } = MARKETS[type];
    const isRealTime = type === 'real_time';
    const nowMs = Date.now();
    const today = localDate(nowMs, ZONE);
    const historyMs = oasisStartMs(nowMs);
    const publishedToMs = isRealTime
      ? currentInterval(lengthMs).endMs
      : dayBounds(addDays(today, 1), ZONE).endMs;
    const published = { startMs: historyMs, endMs: publishedToMs };
    const { read, rest } = readable(window, published, lengthMs, call);
    const dates = localDates(read, ZONE);

    const readGroup = async (group: readonly string[]) => {
      const days = await readPriceDays(group, type, dates, publishedToMs, call);
      const pieces = new Map(
        group.map((point) => [
          point,
          dates.map((date): Piece<PriceRow> => {
            const { startMs, endMs } = dayBounds(date, ZONE);
            const span = cut({ startMs, endMs }, read);
            const day = days.get(date);
            if (!day) return span;
            if (!day.ok) return { ...span, why: day.failed };
            const { missed, points: found, retrievedAtMs } = day.value;
            if (missed && !found.has(point)) return { ...span, why: missed };
            return {
              ...span,
              rows: priceRows(found.get(point), startMs, lengthMs),
              source: oasisSource(MARKETS[type], retrievedAtMs),
            };
          }),
        ]),
      );
      // Today's day-ahead prices were posted yesterday. An hour is ample for a real-time one.
      let settledMs = isRealTime ? hourOf(nowMs) - HOUR_MS : dayBounds(today, ZONE).endMs;
      for (const { rows } of [...pieces.values()].flat()) {
        const last = rows?.at(-1);
        if (last) settledMs = Math.max(settledMs, endOf(last));
      }
      const horizon: Horizon = {
        historyMs,
        settledMs,
        expectedAtMs: isRealTime ? realTimeExpectedAtMs : dayAheadExpectedAtMs,
      };
      const shape = { basis: 'market_result', lengthMs } as const;
      const before = { startMs: window.startMs, endMs: read.startMs };
      return Array.from(pieces, ([point, days]): [string, Series<PriceRow>] => [
        point,
        toSeries<PriceRow>([before, ...days, rest], window, shape, horizon),
      ]);
    };
    const groups = await Promise.all(groupsOf(points, MAX_POINTS).map(readGroup));
    return new Map(groups.flat());
  };

  const latestPrices = new UnitCache<{
    readonly retrievedAtMs: number;
    /** Every point that was asked for, with nothing under one without prices. */
    readonly rows: ReadonlyMap<string, PriceRow | undefined>;
  }>(budgets.latest);

  /** The newest real-time price that has started, over the last half hour. */
  const latestRealTime = (
    points: readonly string[],
    call: CallScope,
  ): Promise<ReadonlyMap<string, Series<PriceRow>>> => {
    const { costMs: costOf, lengthMs, query, report } = MARKETS.real_time;
    const current = currentInterval(lengthMs);
    const groups = Math.ceil(points.length / MAX_POINTS);
    const costMs = costOf(1);
    return readNewestPrices(call, points, current, async () => {
      const newest = await latestPrices.read(call, {
        key: 'CAISO:latest:real_time',
        costMs: groups * costMs,
        bytes: ({ rows }) => 500 + rows.size * 200,
        ttlMs: RECENT_TTL_MS,
        covers: ({ rows }) => points.every((point) => rows.has(point)),
        load: async (scope, held) => {
          const rows = new Map(held?.isFresh ? held.value.rows : []);
          const missing = points.filter((point) => !rows.has(point));
          const span = { startMs: current.startMs - LATEST_REACH_MS, endMs: current.endMs };
          const dates = localDates(span, ZONE);
          for (const group of groupsOf(missing, MAX_POINTS)) {
            const collected = new PriceDays(dates, group, 'real_time');
            const request = { ...span, query, report, costMs, points: group };
            await readOasis(pacers, scope, request, collected.add);
            const days = await parseReply(scope, report, () => collected.build());
            for (const point of group) {
              const newest = dates
                .flatMap((date, index) =>
                  priceRows(
                    days[index]?.points.get(point),
                    dayBounds(date, ZONE).startMs,
                    lengthMs,
                  ),
                )
                .findLast((row) => row.startMs <= Date.now());
              rows.set(point, newest);
            }
          }
          return { retrievedAtMs: held?.isFresh ? held.value.retrievedAtMs : Date.now(), rows };
        },
      });
      return {
        rowAt: (point) => newest.rows.get(point),
        source: oasisSource(MARKETS.real_time, newest.retrievedAtMs),
      };
    });
  };

  /* ── Outlook files ── */

  /** Reads and charts one kind of Outlook file. */
  const outlook = <Row extends Interval>(
    kind: OutlookReport<Row>,
    explain: Explain<Row>,
  ): ((window: Window, call: CallScope) => Promise<Series<Row>>) => {
    const { file, isMeasured, report } = kind;
    const cache = new UnitCache<OutlookDay<Row>>(budgets.loadAndGeneration);
    const shape = { basis: 'telemetry', explain, lengthMs: SAMPLE_MS } as const;

    /**
     * The time a day's file is read for. A past day's last interval comes from the first row of the
     * next day's file: generation files end without it, and older demand files leave it blank.
     */
    const spanOf = (date: string, today: string): Span => {
      const { startMs, endMs } = dayBounds(date, ZONE);
      return { startMs: startMs - SAMPLE_MS, endMs: date === today ? endMs : endMs - SAMPLE_MS };
    };

    const readDay = (date: string, today: string, call: CallScope): Promise<OutlookDay<Row>> => {
      const isToday = date === today;
      const folder = isToday ? 'current' : `history/${date.replaceAll('-', '')}`;
      const url = `${OUTLOOK}${folder}/${file}.csv`;
      return readCached(
        call,
        cache,
        pacers.caisoOutlook,
        {
          key: `CAISO:${file}:${date}`,
          url,
          report,
          expect: [404],
          costMs: OUTLOOK_COST_MS,
          bytes: ({ rows }) => 500 + rows.length * 250,
          ttlMs: ({ rows }) => {
            if (isToday) return LIVE_TTL_MS;
            const last = rows.findLast(isMeasured);
            const isDone = last && endOf(last) >= spanOf(date, today).endMs;
            return isDone ? DONE_TTL_MS : RECENT_TTL_MS;
          },
        },
        async (reply) => {
          if (!reply.ok) return { rows: [] };
          const text = await reply.text();
          const rows = readSamples(text, date, report, (header) => kind.reader(header, call));
          // The current file has no date. Just after midnight it can still be yesterday's, which
          // shows in measured values for hours that haven't come.
          const newest = rows.findLast(isMeasured);
          if (isToday && newest && newest.startMs > Date.now()) return { rows: [] };
          return { rows, source: sourceRef('CAISO', { report, url }, lastModifiedMs(reply)) };
        },
      );
    };

    const readRange = async (window: Span, call: CallScope): Promise<Series<Row>> => {
      const nowMs = Date.now();
      const today = localDate(nowMs, ZONE);
      const historyMs = dayBounds(FIRST_OUTLOOK_DATE, ZONE).startMs;
      const published = { startMs: historyMs, endMs: dayBounds(today, ZONE).endMs };
      const { read, rest } = readable(window, published, SAMPLE_MS, call);
      const dates = localDates(
        { startMs: read.startMs + SAMPLE_MS, endMs: read.endMs + SAMPLE_MS },
        ZONE,
      ).filter((date) => date <= today);
      const results = await readUnits(call, dates, pacers.caisoOutlook.atOnce, (date) =>
        readDay(date, today, call),
      );
      let settledMs = hourOf(nowMs) - HOUR_MS;
      const pieces = dates.map((date, index): Piece<Row> => {
        const span = cut(spanOf(date, today), read);
        const result = results[index];
        if (!result) return span;
        if (!result.ok) return { ...span, why: result.failed };
        const { rows, source } = result.value;
        const last = rows.at(-1);
        if (last) settledMs = Math.max(settledMs, endOf(last));
        // The rest of today has only forecasts.
        const isForecast = !inside(rows, span).some(isMeasured);
        return {
          ...span,
          rows,
          ...(source && {
            source: {
              ...source,
              report: `${source.report}, ${date}`,
              ...(isForecast && { basis: 'forecast' }),
            },
          }),
        };
      });
      const before = { startMs: window.startMs, endMs: read.startMs };
      return toSeries([before, ...pieces, rest], window, shape, { historyMs, settledMs });
    };

    return async (window, call) => {
      if (window.kind === 'range') return readRange(cut(window, window), call);
      const current = currentInterval(SAMPLE_MS);
      const today = localDate(Date.now(), ZONE);
      // Just after midnight, the newest sample may be yesterday's last.
      for (const date of [today, addDays(today, -1)]) {
        const series = await readRange(dayBounds(date, ZONE), call);
        const [segment] = series.segments;
        const rows = segment?.rows.filter((row) => isMeasured(row) && row.startMs <= Date.now());
        if (segment && rows && rows.length > 0) {
          return newestOnly({ gaps: [], segments: [{ ...segment, rows }] }, current);
        }
        const failed = series.gaps.find(
          ({ reason }) => reason === 'upstream_unavailable' || reason === 'time_budget',
        );
        if (failed) return { gaps: [{ ...failed, ...current }], segments: [] };
      }
      return { gaps: [{ ...current, reason: 'not_published_yet' }], segments: [] };
    };
  };

  const readLoad = outlook(DEMAND, explainDemandHoles);
  const readGeneration = outlook(FUEL, explainHoles);

  /* ── Renewable forecast ── */

  const forecasts = new UnitCache<{
    readonly retrievedAtMs: number;
    readonly rows: readonly RenewableForecastRow[];
  }>(budgets.loadAndGeneration);

  const readForecast = async (
    window: Span,
    call: CallScope,
  ): Promise<Series<RenewableForecastRow>> => {
    const nowMs = Date.now();
    const today = localDate(nowMs, ZONE);
    const historyMs = oasisStartMs(nowMs);
    const published = { startMs: historyMs, endMs: dayBounds(addDays(today, 1), ZONE).endMs };
    const { read, rest } = readable(window, published, HOUR_MS, call);
    // Thirty days stay within one request whatever the clock does.
    const groups = groupsOf(localDates(read, ZONE), 30);
    const spans = groups.map((dates) => ({
      startMs: dayBounds(dates[0] ?? today, ZONE).startMs,
      endMs: dayBounds(dates.at(-1) ?? today, ZONE).endMs,
    }));
    const results = await readUnits(call, spans, pacers.caisoOasis.atOnce, (span) =>
      forecasts.read(call, {
        key: `CAISO:renewables:${span.startMs}:${span.endMs}`,
        costMs: 2_000,
        bytes: ({ rows }) => 500 + rows.length * 150,
        ttlMs: span.endMs <= nowMs ? DONE_TTL_MS : RECENT_TTL_MS,
        load: async (scope) => {
          const hours = new ForecastHours();
          const request = { ...RENEWABLE_FORECAST, ...span, costMs: 2_000 };
          await readOasis(pacers, scope, request, hours.add);
          return { retrievedAtMs: Date.now(), rows: hours.build() };
        },
      }),
    );
    let settledMs = dayBounds(today, ZONE).endMs;
    const pieces = spans.map((whole, index): Piece<RenewableForecastRow> => {
      const span = cut(whole, read);
      const result = results[index];
      if (!result) return span;
      if (!result.ok) return { ...span, why: result.failed };
      const { retrievedAtMs, rows } = result.value;
      const last = rows.at(-1);
      if (last) settledMs = Math.max(settledMs, endOf(last));
      return { ...span, rows, source: oasisSource(RENEWABLE_FORECAST, retrievedAtMs) };
    });
    const before = { startMs: window.startMs, endMs: read.startMs };
    const shape = { basis: 'forecast', lengthMs: HOUR_MS } as const;
    return toSeries<RenewableForecastRow>([before, ...pieces, rest], window, shape, {
      historyMs,
      settledMs,
    });
  };

  /* ── Locations ── */

  const locationLists = new UnitCache<readonly LocationRecord[]>(budgets.locations);

  /** The points of one report that are in effect now. */
  async function listNodes(
    { columns, ...asked }: (typeof LOCATION_REPORTS)[number],
    call: ReadScope,
  ): Promise<ListedNode[]> {
    const { report } = asked;
    const nowMs = Date.now();
    const request = { ...asked, ...dayBounds(localDate(nowMs, ZONE), ZONE), costMs: 2_000 };
    let found: Record<keyof typeof columns, number> | undefined;
    const nodes: ListedNode[] = [];
    await readOasis(pacers, call, request, (cells) => {
      if (!found) {
        found = findColumns(cells, report, columns);
        return;
      }
      const [id = '', name = '', type = ''] = [found.id, found.name, found.type].map((column) =>
        cells[column]?.trim(),
      );
      const isInEffect =
        utcTime(cells[found.from] ?? '', report) <= nowMs &&
        utcTime(cells[found.to] ?? '', report) >= nowMs;
      if (id && isInEffect) nodes.push({ id, name: name || id, type });
    });
    return parseReply(call, report, () => {
      if (nodes.length === 0) throw unexpectedReply(report, 'it lists no locations');
      return nodes;
    });
  }

  const readLocations = (call: CallScope): Promise<readonly LocationRecord[]> =>
    locationLists.read(call, {
      key: 'CAISO:locations',
      costMs: 2_000 * LOCATION_REPORTS.length,
      ttlMs: DAY_MS,
      bytes: (records) => records.length * 250,
      load: async (scope) => {
        const lists = await Promise.all(LOCATION_REPORTS.map((asked) => listNodes(asked, scope)));
        return lists.flat().map(
          ({ id, name, type }): LocationRecord => ({
            id,
            name,
            type: locationType(id, type),
            market: 'CAISO',
            marketTypes: ['real_time', 'day_ahead'],
          }),
        );
      },
    });

  const samples = new UnitCache<ReadonlySet<string>>(budgets.locations);

  /** Only discovery needs these files. Price reads always use the dates requested. */
  const priceCoverage = async (call: CallScope): Promise<PriceCoverage> => {
    const now = Date.now();
    const today = localDate(now, ZONE);
    const tomorrow = dayBounds(addDays(today, 1), ZONE);
    const dam = now >= dayAheadExpectedAtMs(tomorrow.startMs) ? tomorrow : dayBounds(today, ZONE);
    const rtEnd = hourOf(now);
    const samplesFor = [
      {
        type: 'day_ahead',
        ...dam,
        address:
          'https://oasis.caiso.com/oasisapi/GroupZip?resultformat=6&groupid=DAM_LMP_GRP&version=12',
      },
      {
        type: 'real_time',
        startMs: rtEnd - HOUR_MS,
        endMs: rtEnd,
        address: `${OASIS}&${MARKETS.real_time.query}&grp_type=ALL`,
      },
    ] as const;
    const coverage: PriceCoverage = {};
    for (const { type, startMs, endMs, address } of samplesFor) {
      const url = `${address}&startdatetime=${oasisTime(startMs)}&enddatetime=${oasisTime(endMs)}`;
      const report = `CAISO all-node ${type} prices`;
      const costMs = 5_000;
      try {
        const ids = await samples.read(call, {
          key: `CAISO:coverage:${type}:${startMs}`,
          costMs,
          bytes: (ids) => ids.size * 100,
          ttlMs: type === 'day_ahead' ? DAY_MS : HOUR_MS,
          load: (scope) =>
            fetchFrom(pacers.caisoOasis, scope, { url, report, costMs }, async (reply) =>
              pricedIds(
                await reply.bytes(),
                { ...MARKETS[type], type, report, startMs, endMs },
                scope.signal,
              ),
            ),
        });
        coverage[type] = { startMs, ids };
      } catch (error) {
        failedRead(error, call);
      }
    }
    return coverage;
  };

  const requireCaiso = (region: RegionRef): void => {
    if (region.key !== REGION) throw noFeed('CAISO', region);
  };

  return {
    id: 'CAISO',
    timeZone: ZONE,
    locations: readLocations,
    priceCoverage,

    coverage(_kind, { key }, nowMs) {
      if (key !== REGION) return;
      return {
        startMs: dayBounds(FIRST_OUTLOOK_DATE, ZONE).startMs,
        endMs: dayBounds(localDate(nowMs, ZONE), ZONE).endMs,
      };
    },

    prices(points, type, window, call) {
      if (window.kind === 'range') return rangePrices(points, type, cut(window, window), call);
      if (type === 'real_time') return latestRealTime(points, call);
      // The hour in progress was priced the day before.
      return rangePrices(points, type, currentInterval(HOUR_MS), call);
    },

    load(region, window, call) {
      requireCaiso(region);
      return readLoad(window, call);
    },

    generation(region, window, call) {
      requireCaiso(region);
      return readGeneration(window, call);
    },

    renewableForecast(region, window, call) {
      requireCaiso(region);
      const isLatest = window.kind === 'latest';
      return readForecast(isLatest ? currentInterval(HOUR_MS) : cut(window, window), call);
    },
  };
}
