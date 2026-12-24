/**
 * @fileoverview ERCOT: dashboards, daily price pages, yearly price workbooks, and node price reports.
 * @module services/operators/ercot
 */

import { setImmediate as nextTurn } from 'node:timers/promises';
import { z } from '@cyanheads/mcp-ts-core';
import { internalError } from '@cyanheads/mcp-ts-core/errors';
import { logger, withExtra } from '@cyanheads/mcp-ts-core/utils';
import {
  addDays,
  dayBounds,
  localDate,
  localDates,
  wallOnDate,
  wallTime,
  wallToUtc,
} from '@/services/grid/clock.js';
import { fuelForLabel } from '@/services/grid/fuels.js';
import { holesIn } from '@/services/grid/intervals.js';
import {
  addGap,
  currentInterval,
  cut,
  explainHoles,
  type Horizon,
  hourOf,
  inside,
  newestOnly,
  readable,
  toSegments,
  type Why,
} from '@/services/grid/series.js';
import type {
  Basis,
  CallScope,
  Fuel,
  Gap,
  GenerationRow,
  Interval,
  LoadRow,
  LocationRecord,
  MarketType,
  OperatorModule,
  OperatorStatus,
  PriceRow,
  RegionRef,
  RenewableForecastRow,
  Segment,
  Series,
  SourceRef,
  Span,
  Window,
} from '@/services/grid/types.js';
import { eachLine, findColumns, numberAt, splitCells } from '@/services/net/csv.js';
import { fetchFrom, lastModifiedMs, outOfTime, unexpectedReply } from '@/services/net/fetch.js';
import type { Pacers } from '@/services/net/pacers.js';
import {
  type CacheBudget,
  readCached,
  readUnits,
  UnitCache,
  type UnitResult,
} from '@/services/net/unit-cache.js';
import { openMonthWorkbook } from '@/services/net/xlsx-month.js';
import { openZip } from '@/services/net/zip.js';
import { ERCOT_ZONE, ercotWall, readPricePage } from './ercot-page.js';
import type { OperatorBudgets } from './operator-deps.js';

const SITE = 'https://www.ercot.com/';
/** The one region ERCOT has feeds for, by its EIA code. */
const REGION = 'ERCO';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const SAMPLE_SEC = 300;
const HOUR_SEC = 3600;

/** The nodal market's first day, and the first in the oldest workbooks. */
export const FIRST_PRICE_DATE = '2010-12-01';
/** Past days a window needs in one month before a workbook is read instead of a page for each. */
const WORKBOOK_DAYS = 8;
/** Real-time node files downloaded in one call, each a quarter of an hour. */
const MAX_NODE_FILES = 8;
/** Days of demand forecast after today. */
const FORECAST_DAYS = 6;

const SMALL_FILE_COST_MS = 1_000;
const LIVE_TTL_MS = MINUTE_MS;
const RECENT_TTL_MS = 5 * MINUTE_MS;
const SETTLED_TTL_MS = 7 * DAY_MS;

/** One read, with a failure turned into the reason a gap gives. */
async function attempt<T>(call: CallScope, read: () => Promise<T>): Promise<UnitResult<T>> {
  const [result] = await readUnits(call, [read], 1, (run) => run());
  if (!result) throw internalError('A read ended without a result.');
  return result;
}

/* ── Price grids ────────────────────────────────────────────────────── */

const MARKETS = {
  real_time: {
    lengthMs: 15 * MINUTE_MS,
    page: 'real_time_spp',
    pageReport: 'Real-time settlement point prices',
    workbookId: 13061,
    workbookReport: 'Historical real-time load zone and hub prices',
    nodeId: 12301,
    nodeReport: 'Real-time prices at resource nodes, hubs, and load zones',
  },
  day_ahead: {
    lengthMs: HOUR_MS,
    page: 'dam_spp',
    pageReport: 'Day-ahead settlement point prices',
    workbookId: 13060,
    workbookReport: 'Historical day-ahead load zone and hub prices',
    nodeId: 12331,
    nodeReport: 'Day-ahead prices at all settlement points',
  },
} as const satisfies Record<MarketType, unknown>;

/** Even intervals over a span, and the prices of every point at them. */
interface PriceGrid extends Span {
  readonly lengthMs: number;
  /** USD/MWh by point, one value per interval, `NaN` where the source gives none. */
  readonly prices: ReadonlyMap<string, Float64Array>;
  readonly source: SourceRef;
}

class GridBuilder {
  #hasOthers = false;
  readonly #lengthMs: number;
  readonly #prices = new Map<string, Float64Array>();
  readonly #report: string;
  readonly #span: Span;

  constructor(span: Span, lengthMs: number, report: string) {
    this.#span = { startMs: span.startMs, endMs: span.endMs };
    this.#lengthMs = lengthMs;
    this.#report = report;
  }

  /** A price outside the span is left out. */
  readonly add = (point: string, startMs: number, price: number): void => {
    const slots = (this.#span.endMs - this.#span.startMs) / this.#lengthMs;
    const slot = (startMs - this.#span.startMs) / this.#lengthMs;
    if (!Number.isInteger(slot)) {
      throw unexpectedReply(this.#report, 'a row is not on an interval of this market');
    }
    if (slot < 0 || slot >= slots) {
      this.#hasOthers = true;
      return;
    }
    let values = this.#prices.get(point);
    if (!values) {
      values = new Float64Array(slots).fill(Number.NaN);
      this.#prices.set(point, values);
    }
    values[slot] = price;
  };

  /** @throws {McpError} `reason: 'unexpected_reply'` when every price was for some other time. */
  build(source: SourceRef): PriceGrid {
    if (this.#hasOthers && this.#prices.size === 0) {
      throw unexpectedReply(this.#report, 'the prices are for another time');
    }
    return { ...this.#span, lengthMs: this.#lengthMs, prices: this.#prices, source };
  }
}

function gridBytes(grid: PriceGrid | undefined): number {
  let bytes = 1_000;
  for (const values of grid?.prices.values() ?? []) bytes += 200 + values.byteLength;
  return bytes;
}

function gridRows(grid: PriceGrid, point: string, span: Span): PriceRow[] {
  const rows: PriceRow[] = [];
  const values = grid.prices.get(point);
  const { startMs, endMs } = cut(span, grid);
  if (!values || endMs <= startMs) return rows;
  const lengthSec = grid.lengthMs / 1000;
  const lastSlot = Math.ceil((endMs - grid.startMs) / grid.lengthMs) - 1;
  for (let slot = Math.floor((startMs - grid.startMs) / grid.lengthMs); slot <= lastSlot; slot++) {
    const price = values[slot];
    if (price === undefined || Number.isNaN(price)) continue;
    rows.push({ startMs: grid.startMs + slot * grid.lengthMs, lengthSec, price });
  }
  return rows;
}

/** The end of the last interval in the span that has a price at any point. */
function pricedToMs(grid: PriceGrid, span: Span): number | undefined {
  let endMs: number | undefined;
  for (const point of grid.prices.keys()) {
    const last = gridRows(grid, point, span).at(-1);
    if (last) endMs = Math.max(endMs ?? 0, last.startMs + grid.lengthMs);
  }
  return endMs;
}

function isFull(grid: PriceGrid): boolean {
  return Array.from(grid.prices.values()).every((values) => !values.includes(Number.NaN));
}

/** Part of a window and what was read for it. With neither a grid nor a reason, it is a hole. */
interface Piece extends Span {
  grid?: PriceGrid | undefined;
  why?: Why;
}

function toPiece(
  { startMs, endMs }: Span,
  result: UnitResult<PriceGrid | undefined> | undefined,
): Piece {
  if (!result) return { startMs, endMs };
  return { startMs, endMs, ...(result.ok ? { grid: result.value } : { why: result.failed }) };
}

function priceSeries(
  point: string,
  pieces: readonly Piece[],
  window: Span,
  horizon: Horizon,
  lengthMs: number,
): Series<PriceRow> {
  const rows: PriceRow[] = [];
  const gaps: Gap[] = [];
  const used = new Map<string, { firstMs: number; lastMs: number; source: SourceRef }>();
  for (const { grid, why, ...whole } of pieces) {
    const span = cut(whole, window);
    if (span.endMs <= span.startMs) continue;
    if (why?.reason === 'time_budget' || why?.reason === 'row_ceiling') {
      // Reading stopped here, whatever a later piece holds.
      addGap(gaps, { startMs: span.startMs, endMs: window.endMs }, why);
      break;
    }
    if (why) {
      addGap(gaps, span, why);
      continue;
    }
    const found = grid ? gridRows(grid, point, span) : [];
    explainHoles(gaps, found, span, horizon);
    const [first] = found;
    const last = found.at(-1);
    if (!grid || !first || !last) continue;
    const { source } = grid;
    const firstMs = used.get(source.url)?.firstMs ?? first.startMs;
    used.set(source.url, { firstMs, lastMs: last.startMs, source });
    rows.push(...found);
  }
  const sources = Array.from(used.values(), ({ firstMs, lastMs, source }) => {
    const dates = new Set([localDate(firstMs, ERCOT_ZONE), localDate(lastMs, ERCOT_ZONE)]);
    return { ...source, report: `${source.report}, ${[...dates].join(' to ')}` };
  });
  return { gaps, segments: toSegments(rows, 'market_result', lengthMs / 1000, sources) };
}

/** An interval is posted about two minutes after it ends. */
function realTimeExpectedAtMs(ms: number): number {
  return ms + MARKETS.real_time.lengthMs + 2 * MINUTE_MS;
}

/** ERCOT's page says to look after 14:00 on the day before. */
function dayAheadExpectedAtMs(ms: number): number {
  const dayBefore = addDays(localDate(ms, ERCOT_ZONE), -1);
  return wallToUtc(wallOnDate(dayBefore, 14 * 60), ERCOT_ZONE);
}

const EXPECTED_AT = { real_time: realTimeExpectedAtMs, day_ahead: dayAheadExpectedAtMs } as const;

/* ── Price files ────────────────────────────────────────────────────── */

const PRICE_COLUMNS = {
  date: ['Delivery Date', 'DeliveryDate'],
  hour: ['Delivery Hour', 'DeliveryHour', 'Hour Ending', 'HourEnding'],
  point: ['Settlement Point Name', 'SettlementPointName', 'Settlement Point', 'SettlementPoint'],
  price: ['Settlement Point Price', 'SettlementPointPrice'],
  repeated: ['Repeated Hour Flag', 'DSTFlag'],
} as const;

const REAL_TIME_COLUMNS = {
  quarter: ['Delivery Interval', 'DeliveryInterval'],
  type: ['Settlement Point Type', 'SettlementPointType'],
} as const;

/** These types price a load zone or a tie a second time, weighted another way. */
const SECOND_PRICES: ReadonlySet<string> = new Set(['LZEW', 'LZ_DCEW']);

/** Takes the rows of a workbook sheet or a node file, header first. Only their headers differ. */
function priceRowReader(
  report: string,
  onPrice: GridBuilder['add'],
): (cells: readonly string[]) => void {
  const locate = (cells: readonly string[]) => {
    const columns = findColumns(cells, report, PRICE_COLUMNS, REAL_TIME_COLUMNS);
    return { ...columns, dateHeader: cells[columns.date] };
  };
  let columns: ReturnType<typeof locate> | undefined;
  return (cells) => {
    // A month on several sheets repeats its header.
    if (!columns || cells[columns.date] === columns.dateHeader) {
      columns = locate(cells);
      return;
    }
    const { date, hour, point, quarter, repeated, type } = columns;
    if (type !== undefined && SECOND_PRICES.has(cells[type] ?? '')) return;
    const price = numberAt(cells, columns.price);
    if (price === undefined) return;
    // `Delivery Hour` runs from 1 to 24, `Hour Ending` from 01:00 to 24:00.
    const hoursBefore = Number.parseInt(cells[hour] ?? '', 10) - 1;
    const quartersBefore = quarter === undefined ? 0 : Number(cells[quarter]) - 1;
    const wall = ercotWall(cells[date] ?? '', hoursBefore * 60 + quartersBefore * 15, report);
    const pass = cells[repeated] === 'Y' ? 'second' : 'first';
    onPrice(cells[point] ?? '', wallToUtc(wall, ERCOT_ZONE, pass), price);
  };
}

/** What was read of one year's workbook, by month. */
interface YearBook {
  readonly months: ReadonlyMap<number, PriceGrid>;
  readonly publishedAtMs: number;
}

/** Takes `2026-12-22` or `2026-12`. */
function yearOf(date: string): number {
  return Number(date.slice(0, 4));
}

function monthOf(date: string): number {
  return Number(date.slice(5, 7));
}

function monthBounds(year: number, month: number): Span {
  return {
    startMs: wallToUtc(wallTime(year, month, 1), ERCOT_ZONE),
    endMs: wallToUtc(wallTime(year, month + 1, 1), ERCOT_ZONE),
  };
}

/** One file of a public report. */
interface ReportFile {
  readonly id: string;
  readonly name: string;
  readonly publishedAtMs: number;
}

interface NodeFile extends ReportFile, Span {}

const NODE_FILE_END = /SPPHLZNP6905_(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})/;

/** A real-time node file is named for the local time its interval ends. */
function realTimeFileSpan({ name, publishedAtMs }: ReportFile): Span | undefined {
  const [, ...digits] = NODE_FILE_END.exec(name) ?? [];
  const [year, month, day, hour, minute] = digits.map(Number);
  if (year === undefined || month === undefined || day === undefined) return;
  const wall = wallTime(year, month, day, hour, minute);
  // In the repeated hour, only the first pass has ended when its file is posted.
  const secondMs = wallToUtc(wall, ERCOT_ZONE, 'second');
  const endMs = secondMs <= publishedAtMs ? secondMs : wallToUtc(wall, ERCOT_ZONE);
  return { startMs: endMs - MARKETS.real_time.lengthMs, endMs };
}

/** Day-ahead results are posted around noon for the next day. */
function dayAheadFileSpan({ publishedAtMs }: ReportFile): Span {
  return dayBounds(addDays(localDate(publishedAtMs, ERCOT_ZONE), 1), ERCOT_ZONE);
}

const MODEL_DATE = /_(\d{2})(\d{2})(\d{4})_SP_List/;

/** The day the network model behind a settlement point list takes effect, `YYYY-MM-DD`. */
function modelDate({ name }: ReportFile): string {
  const [, month, day, year] = MODEL_DATE.exec(name) ?? [];
  return year === undefined ? '' : `${year}-${month}-${day}`;
}

/** The files in a settlement point list, and their columns of points that have prices. */
const POINT_FILES = [
  { file: 'Settlement_Points', columns: ['RESOURCE_NODE', 'SETTLEMENT_LOAD_ZONE'] },
  // The header is misspelled.
  {
    file: 'CCP_Resource_Names',
    columns: [['LOGICALREOURCENODENAME', 'LOGICALRESOURCENODENAME']],
  },
  { file: 'Hub_Name_AND_DC_Ties', columns: ['NAME'] },
  { file: 'NOIE_Mapping', columns: ['NOIE'] },
] as const;

function locationType(id: string): LocationRecord['type'] {
  if (id.startsWith('HB_')) return 'hub';
  if (id.startsWith('LZ_')) return 'load_zone';
  // Ties to neighboring grids.
  return id.startsWith('DC_') ? 'interface' : 'node';
}

function parseLocations(zip: Uint8Array, report: string): LocationRecord[] {
  const entries = openZip(zip);
  const ids = new Set<string>();
  for (const { columns, file } of POINT_FILES) {
    const entry = entries.find(({ name }) =>
      name.slice(name.lastIndexOf('/') + 1).startsWith(file),
    );
    if (!entry) throw unexpectedReply(report, `the archive has no ${file} file`);
    let found: number[] | undefined;
    eachLine(entry.read(), (line) => {
      const cells = splitCells(line);
      if (!found) {
        found = columns.map((column) => findColumns(cells, report, { id: column }).id);
        return;
      }
      for (const column of found) {
        const id = cells[column]?.trim();
        if (id) ids.add(id);
      }
    });
  }
  return Array.from(ids, (id) => ({
    id,
    name: id,
    type: locationType(id),
    market: 'ERCOT',
    marketTypes: ['real_time', 'day_ahead'],
  }));
}

/* ── JSON replies ───────────────────────────────────────────────────── */

const mw = z.number().nullish();
const lastUpdated = z.string();

const pricedInterval = z.looseObject({ interval: z.number() });
const SystemPrices = z.object({
  lastUpdated,
  rtSppData: z.array(pricedInterval),
  damSppData: z.array(pricedInterval),
});

const fuelsByTime = z.record(z.string(), z.record(z.string(), z.object({ gen: mw })));
const FuelMix = z.object({ lastUpdated, data: z.record(z.string(), fuelsByTime) });

const SupplyDemand = z.object({
  lastUpdated,
  data: z.array(z.object({ epoch: z.number(), demand: mw, forecast: z.literal([0, 1]) })),
  forecast: z.array(z.object({ epoch: z.number(), forecastedDemand: mw })),
});

const demandHour = z.object({
  epoch: z.number(),
  currentLoadForecast: mw,
  dayAheadForecast: mw,
  systemLoad: mw,
});
const demandDay = z.object({ data: z.array(demandHour) }).nullish();
const SystemDemand = z.object({
  lastUpdated,
  previousDay: demandDay,
  currentDay: demandDay,
  nextDay: demandDay,
});

const windSolarHour = z.object({
  epoch: z.number(),
  stppf: mw,
  stppfDayAhead: mw,
  stwpf: mw,
  stwpfDayAhead: mw,
});
const windSolarDay = z.object({ data: z.record(z.string(), windSolarHour) }).nullish();
const WindSolar = z.object({ lastUpdated, currentDay: windSolarDay, nextDay: windSolarDay });

const GridCondition = z.object({
  lastUpdated,
  current_condition: z.object({
    condition_note: z.string().nullish(),
    /** Epoch seconds. */
    datetime: z.number(),
    eea_level: z.number().nullish(),
    title: z.string(),
  }),
});

const reportDocument = z.object({
  ConstructedName: z.string(),
  DocID: z.string().regex(/^\d+$/),
  PublishDate: z.iso.datetime({ offset: true }),
});
const ReportDocuments = z.object({
  ListDocsByRptTypeRes: z.object({
    DocumentList: z.array(z.object({ Document: reportDocument })),
  }),
});

function parseJson<T>(text: string, schema: z.ZodType<T>, report: string): T {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw unexpectedReply(report, 'the reply is not JSON');
  }
  const parsed = schema.safeParse(value);
  if (parsed.success) return parsed.data;
  const path = parsed.error.issues[0]?.path.join('.') ?? '';
  throw unexpectedReply(report, `the reply is not as expected at "${path}"`);
}

const DASHBOARD_TIME = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})([+-]\d{2})(\d{2})$/;

/** `2026-12-23 22:47:00-0600`. */
function dashboardTime(text: string, report: string): number {
  const [, date, time, hours, minutes] = DASHBOARD_TIME.exec(text) ?? [];
  if (date === undefined) throw unexpectedReply(report, `"${text.slice(0, 40)}" is not a time`);
  return Date.parse(`${date}T${time}${hours}:${minutes}`);
}

/**
 * A renamed value field passes the schema, because the values themselves can be blank.
 * @throws {McpError} `reason: 'unexpected_reply'` when a reply has rows and none of them has a value.
 */
function requireValues(report: string, rowCount: number, valueCount: number): void {
  if (rowCount > 0 && valueCount === 0)
    throw unexpectedReply(report, 'none of its rows has a value');
}

/** `hbHouston` is `HB_HOUSTON`. */
const POINT_KEY = /^(hb|lz)([A-Z]\w*)$/;

function dashboardGrid(
  rows: readonly z.infer<typeof pricedInterval>[],
  lengthMs: number,
  source: SourceRef,
): PriceGrid | undefined {
  const [first] = rows;
  const last = rows.at(-1);
  if (!first || !last) return;
  // `interval` is when the interval ends.
  const dayOf = ({ interval }: typeof first) =>
    dayBounds(localDate(interval - lengthMs, ERCOT_ZONE), ERCOT_ZONE);
  const span = { startMs: dayOf(first).startMs, endMs: dayOf(last).endMs };
  const grid = new GridBuilder(span, lengthMs, source.report);
  let valueCount = 0;
  for (const row of rows) {
    for (const [key, value] of Object.entries(row)) {
      const [, kind, name] = POINT_KEY.exec(key) ?? [];
      if (name === undefined || typeof value !== 'number') continue;
      grid.add(`${kind}_${name}`.toUpperCase(), row.interval - lengthMs, value);
      valueCount += 1;
    }
  }
  requireValues(source.report, rows.length, valueCount);
  return grid.build(source);
}

type LoadValues = Pick<LoadRow, 'dayAheadForecastMw' | 'demandMw' | 'latestForecastMw'>;
type LoadsByStart = ReadonlyMap<number, LoadValues>;

/** Leaves out what the source leaves blank. */
function loadValues(values: Record<keyof LoadValues, number | null | undefined>): LoadValues {
  const { dayAheadForecastMw, demandMw, latestForecastMw } = values;
  return {
    ...(demandMw != null && { demandMw }),
    ...(dayAheadForecastMw != null && { dayAheadForecastMw }),
    ...(latestForecastMw != null && { latestForecastMw }),
  };
}

function loadRows(loads: LoadsByStart, lengthSec: number, span: Span): LoadRow[] {
  const rows = Array.from(loads, ([startMs, values]) => ({ startMs, lengthSec, ...values }));
  return inside(rows, span).filter(
    (row) =>
      row.demandMw !== undefined ||
      row.dayAheadForecastMw !== undefined ||
      row.latestForecastMw !== undefined,
  );
}

/** Hours from yesterday through tomorrow. */
interface HourlyLoad {
  readonly hours: LoadsByStart;
  readonly source: SourceRef;
}

/** One day in 5-minute steps, and the hourly forecast of the days after it. */
interface DayLoad {
  readonly ahead: LoadsByStart;
  readonly day: Span;
  readonly samples: LoadsByStart;
  readonly source: SourceRef;
}

/**
 * Adds the gaps of a load series: past time without demand, and time ahead without a forecast.
 * Demand trails the clock by minutes, so the end of the past counts only once it is an hour behind.
 */
function withLoadGaps(
  segments: readonly Segment<LoadRow>[],
  window: Span,
  known: Span,
  nowMs: number,
  failed: Why | undefined,
): Series<LoadRow> {
  const rows = segments.flatMap((segment) => segment.rows);
  const measured = rows.filter((row) => row.demandMw !== undefined);
  const hourMs = hourOf(nowMs);
  const past = { startMs: window.startMs, endMs: Math.min(window.endMs, hourMs) };
  const ahead = { startMs: Math.max(window.startMs, hourMs), endMs: window.endMs };
  const gaps: Gap[] = [];
  for (const hole of [...holesIn(measured, past), ...holesIn(rows, ahead)]) {
    if (hole.endMs === hourMs && hole.endMs - hole.startMs < HOUR_MS) continue;
    const inReach = cut(hole, known);
    addGap(gaps, cut(hole, { startMs: hole.startMs, endMs: known.startMs }), {
      reason: 'before_history',
    });
    if (failed?.reason === 'time_budget' && inReach.startMs < inReach.endMs) {
      const stopMs = inReach.startMs;
      addGap(gaps, { startMs: stopMs, endMs: window.endMs }, failed);
      const kept = segments.flatMap(({ basis, nativeLengthSec, rows: all, sources }) =>
        toSegments(
          all.filter((row) => row.startMs < stopMs),
          basis,
          nativeLengthSec,
          sources,
        ),
      );
      return { gaps, segments: kept };
    }
    const isRecent = hole.endMs >= hourMs;
    addGap(
      gaps,
      inReach,
      failed ?? { reason: isRecent ? 'not_published_yet' : 'missing_upstream' },
    );
    addGap(gaps, cut(hole, { startMs: known.endMs, endMs: hole.endMs }), {
      reason: 'not_published_yet',
    });
  }
  return { gaps, segments };
}

interface SourcedRows<Row> {
  readonly rows: readonly Row[];
  readonly source: SourceRef;
}

/* ── The module ─────────────────────────────────────────────────────── */

export interface ErcotDeps {
  readonly budgets: OperatorBudgets;
  readonly pacers: Pick<Pacers, 'ercot' | 'heavyParse'>;
}

export function createErcot({ budgets, pacers }: ErcotDeps): OperatorModule {
  const upstream = pacers.ercot;

  /** A dashboard, read at most once a minute. `bytes` is about what the parsed value takes. */
  const dashboard = <Reply extends { lastUpdated: string }, T>(
    {
      budget,
      bytes,
      name,
      report,
    }: { budget: CacheBudget; bytes: number } & {
      name: string;
      report: string;
    },
    schema: z.ZodType<Reply>,
    parse: (reply: Reply, source: SourceRef, call: CallScope) => T,
  ): ((call: CallScope) => Promise<T>) => {
    const cache = new UnitCache<T>(budget);
    const url = `${SITE}api/1/services/read/dashboards/${name}.json`;
    const unit = {
      key: `ERCOT:${name}`,
      url,
      report,
      costMs: SMALL_FILE_COST_MS,
      ttlMs: LIVE_TTL_MS,
      bytes: () => bytes,
    };
    return (call) =>
      readCached(call, cache, upstream, unit, async (reply) => {
        const data = parseJson(await reply.text(), schema, report);
        const source: SourceRef = {
          source: 'ERCOT',
          report,
          url,
          publishedAtMs: dashboardTime(data.lastUpdated, report),
          retrievedAtMs: Date.now(),
        };
        return parse(data, source, call);
      });
  };

  const systemPrices = dashboard(
    {
      budget: budgets.latest,
      bytes: 50_000,
      name: 'system-wide-prices',
      report: 'System-wide prices',
    },
    SystemPrices,
    ({ damSppData, rtSppData }, source): Record<MarketType, PriceGrid | undefined> => ({
      real_time: dashboardGrid(rtSppData, MARKETS.real_time.lengthMs, source),
      day_ahead: dashboardGrid(damSppData, MARKETS.day_ahead.lengthMs, source),
    }),
  );

  const hourlyLoad = dashboard(
    {
      budget: budgets.loadAndGeneration,
      bytes: 20_000,
      name: 'system-wide-demand',
      report: 'System-wide demand',
    },
    SystemDemand,
    ({ currentDay, nextDay, previousDay }, source): HourlyLoad => {
      const hours = [previousDay, currentDay, nextDay].flatMap((day) => day?.data ?? []);
      // Only a day that is over has demand in every hour.
      const past = previousDay?.data ?? [];
      const measured = past.filter(({ systemLoad }) => systemLoad != null);
      requireValues(source.report, past.length, measured.length);
      return {
        source,
        hours: new Map(
          hours.map(({ currentLoadForecast, dayAheadForecast, epoch, systemLoad }) => [
            // Hours are stamped with their end.
            epoch - HOUR_MS,
            loadValues({
              demandMw: systemLoad,
              dayAheadForecastMw: dayAheadForecast,
              latestForecastMw: currentLoadForecast,
            }),
          ]),
        ),
      };
    },
  );

  const dayLoad = dashboard(
    {
      budget: budgets.loadAndGeneration,
      bytes: 60_000,
      name: 'supply-demand',
      report: 'Supply and demand',
    },
    SupplyDemand,
    ({ data, forecast }, source): DayLoad => {
      const [first] = data;
      if (!first) throw unexpectedReply(source.report, 'it lists no intervals');
      const valued = data.filter(({ demand }) => demand != null);
      requireValues(source.report, data.length, valued.length);
      const day = dayBounds(localDate(first.epoch, ERCOT_ZONE), ERCOT_ZONE);
      const values = (demandMw: LoadRow['demandMw'] | null, latestForecastMw: typeof demandMw) =>
        loadValues({ demandMw, latestForecastMw, dayAheadForecastMw: undefined });
      return {
        source,
        day,
        samples: new Map(
          data
            // The list ends with the next day's first interval.
            .filter(({ epoch }) => epoch < day.endMs)
            .map(({ demand, epoch, forecast: isForecast }) => [
              epoch,
              isForecast ? values(null, demand) : values(demand, null),
            ]),
        ),
        ahead: new Map(
          // Hours are stamped with their end.
          forecast.map(({ epoch, forecastedDemand }) => [
            epoch - HOUR_MS,
            values(null, forecastedDemand),
          ]),
        ),
      };
    },
  );

  const fuelMix = dashboard(
    { budget: budgets.loadAndGeneration, bytes: 200_000, name: 'fuel-mix', report: 'Fuel mix' },
    FuelMix,
    ({ data }, source, call): SourcedRows<GenerationRow> => {
      const { report } = source;
      const unknown = new Set<string>();
      const toRow = ([time, fuels]: [string, z.infer<typeof fuelsByTime>[string]]) => {
        const byFuel: Partial<Record<Fuel, number>> = {};
        for (const [label, { gen }] of Object.entries(fuels)) {
          const meaning = fuelForLabel('ERCOT', label);
          if (!meaning) unknown.add(label);
          const fuel = meaning ?? 'unknown';
          if (gen == null || fuel === 'counted_elsewhere' || fuel === 'imports') continue;
          byFuel[fuel] = (byFuel[fuel] ?? 0) + gen;
        }
        return { startMs: dashboardTime(time, report), lengthSec: SAMPLE_SEC, mw: byFuel };
      };
      const read = Object.values(data).flatMap((day) => Object.entries(day).map(toRow));
      const rows = read
        .filter((row) => Object.keys(row.mw).length > 0)
        .sort((a, b) => a.startMs - b.startMs);
      requireValues(report, read.length, rows.length);
      if (unknown.size > 0) {
        logger.warning(
          `${report}: fuels not recognized, counted as unknown: ${[...unknown].join(', ')}.`,
          withExtra(call.ctx, { report }),
        );
      }
      return { rows, source };
    },
  );

  const windSolar = dashboard(
    {
      budget: budgets.loadAndGeneration,
      bytes: 20_000,
      name: 'combine-wind-solar',
      report: 'Combined wind and solar',
    },
    WindSolar,
    ({ currentDay, nextDay }, source): SourcedRows<RenewableForecastRow> => {
      const hours = [currentDay, nextDay].flatMap((day) => Object.values(day?.data ?? {}));
      const rows = hours
        .sort((a, b) => a.epoch - b.epoch)
        .flatMap((hour) => {
          const kinds = [
            { forecast: 'day_ahead', solarMw: hour.stppfDayAhead, windMw: hour.stwpfDayAhead },
            { forecast: 'latest', solarMw: hour.stppf, windMw: hour.stwpf },
          ] as const;
          return kinds.flatMap(({ forecast, solarMw, windMw }): RenewableForecastRow[] => {
            if (solarMw == null && windMw == null) return [];
            return [
              {
                // Hours are stamped with their end.
                startMs: hour.epoch - HOUR_MS,
                lengthSec: HOUR_SEC,
                forecast,
                ...(solarMw != null && { solarMw }),
                ...(windMw != null && { windMw }),
              },
            ];
          });
        });
      requireValues(source.report, hours.length, rows.length);
      return { rows, source };
    },
  );

  const status = dashboard(
    { budget: budgets.latest, bytes: 1_000, name: 'daily-prc', report: 'Grid conditions' },
    GridCondition,
    ({ current_condition: now }, source): OperatorStatus => ({
      asOfMs: now.datetime * 1000,
      condition: now.condition_note ? `${now.title}: ${now.condition_note}` : now.title,
      source,
      ...(now.eea_level != null && { emergencyLevel: now.eea_level }),
    }),
  );

  /* ── Report files ── */

  const reportLists = new UnitCache<readonly ReportFile[]>(budgets.latest);

  /** The files of a public report, newest first. ERCOT posts some as XML too, which are left out. */
  const listFiles = (reportId: number, reportName: string, call: CallScope) => {
    const report = `${reportName}, list of files`;
    return readCached(
      call,
      reportLists,
      upstream,
      {
        key: `ERCOT:list:${reportId}`,
        url: `${SITE}misapp/servlets/IceDocListJsonWS?reportTypeId=${reportId}`,
        report,
        costMs: SMALL_FILE_COST_MS,
        ttlMs: LIVE_TTL_MS,
        bytes: (files) => 1_000 + files.length * 300,
      },
      async (reply): Promise<readonly ReportFile[]> => {
        const { ListDocsByRptTypeRes } = parseJson(await reply.text(), ReportDocuments, report);
        return ListDocsByRptTypeRes.DocumentList.map(({ Document }) => ({
          id: Document.DocID,
          name: Document.ConstructedName,
          publishedAtMs: Date.parse(Document.PublishDate),
        }))
          .filter(({ name }) => !name.endsWith('_xml.zip'))
          .sort((a, b) => b.publishedAtMs - a.publishedAtMs);
      },
    );
  };

  const fileUrl = ({ id }: ReportFile) =>
    `${SITE}misdownload/servlets/mirDownload?doclookupId=${id}`;

  const fileSource = (file: ReportFile, report: string): SourceRef => ({
    source: 'ERCOT',
    report,
    url: fileUrl(file),
    publishedAtMs: file.publishedAtMs,
    retrievedAtMs: Date.now(),
  });

  /* ── Hubs and load zones ── */

  const pages = new UnitCache<{ readonly grid?: PriceGrid }>(budgets.priceDays);

  /** One day's page. It has no grid when ERCOT has no page for the day, or one without prices. */
  const readPage = (type: MarketType, date: string, call: CallScope) => {
    const { lengthMs, page, pageReport: report } = MARKETS[type];
    const url = `${SITE}content/cdr/html/${date.replaceAll('-', '')}_${page}.html`;
    const day = dayBounds(date, ERCOT_ZONE);
    return readCached(
      call,
      pages,
      upstream,
      {
        key: `ERCOT:${type}:${date}`,
        url,
        report,
        acceptsHtml: true,
        expect: [404],
        costMs: 500,
        bytes: ({ grid }) => gridBytes(grid),
        ttlMs: ({ grid }) => {
          if (grid) return isFull(grid) ? SETTLED_TTL_MS : RECENT_TTL_MS;
          // A page that isn't there two days on won't come.
          return day.endMs + DAY_MS < Date.now() ? DAY_MS : RECENT_TTL_MS;
        },
      },
      async (reply) => {
        if (!reply.ok) return {};
        const builder = new GridBuilder(day, lengthMs, report);
        readPricePage(await reply.text(), report, builder.add);
        const publishedAtMs = lastModifiedMs(reply);
        const grid = builder.build({
          source: 'ERCOT',
          report,
          url,
          retrievedAtMs: Date.now(),
          ...(publishedAtMs !== undefined && { publishedAtMs }),
        });
        return grid.prices.size > 0 ? { grid } : {};
      },
    );
  };

  const yearBooks = new UnitCache<YearBook>(budgets.priceDays);

  /** A year's workbook with at least the months asked for, or `undefined` when ERCOT has none. */
  const readYear = async (
    type: MarketType,
    year: number,
    months: readonly number[],
    call: CallScope,
  ): Promise<YearBook | undefined> => {
    const { lengthMs, workbookId, workbookReport } = MARKETS[type];
    const files = await listFiles(workbookId, workbookReport, call);
    const file = files.find(({ name }) => name.endsWith(`_${year}.zip`));
    if (!file) return;
    const report = `${workbookReport}, ${year}`;
    const costMs = 4_000 + 500 * (months.length - 1);
    return yearBooks.read(call, {
      key: `ERCOT:${type}:${year}`,
      costMs,
      covers: (book) => months.every((month) => book.months.has(month)),
      bytes: (book) =>
        Array.from(book.months.values()).reduce((total, grid) => total + gridBytes(grid), 0),
      // Until the year is complete, ERCOT replaces its workbook every few days.
      ttlMs: ({ publishedAtMs }) =>
        publishedAtMs < monthBounds(year, 12).endMs ? DAY_MS : SETTLED_TTL_MS,
      load: (scope, held) =>
        fetchFrom(upstream, scope, { url: fileUrl(file), report, costMs }, async (reply) => {
          const zip = await reply.bytes();
          const parse = async (signal: AbortSignal): Promise<YearBook> => {
            const [entry] = openZip(zip);
            if (!entry) throw unexpectedReply(report, 'the archive is empty');
            const book = openMonthWorkbook(entry.read());
            const source = fileSource(file, report);
            const read = new Map(held?.isFresh ? held.value.months : []);
            for (const month of months) {
              if (read.has(month)) continue;
              // A month takes a tenth of a second or more. Other calls get a turn in between.
              await nextTurn();
              signal.throwIfAborted();
              const grid = new GridBuilder(monthBounds(year, month), lengthMs, report);
              book.readMonth(month, priceRowReader(report, grid.add));
              read.set(month, grid.build(source));
            }
            return { months: read, publishedAtMs: file.publishedAtMs };
          };
          return pacers.heavyParse.run(parse, {
            signal: scope.signal,
            maxWaitMs: scope.remainingMs(),
          });
        }),
    });
  };

  /** Finds the grid that holds a day: the dashboard, the day's page, or the year's workbook. */
  const dayReader = (
    type: MarketType,
    dates: readonly string[],
    today: string,
    call: CallScope,
  ) => {
    const isRealTime = type === 'real_time';
    const pastDays = new Map<string, number>();
    for (const date of dates) {
      const month = date.slice(0, 7);
      if (date < today) pastDays.set(month, (pastDays.get(month) ?? 0) + 1);
    }
    const workbookYears = new Set(
      [...pastDays].flatMap(([month, days]) => (days >= WORKBOOK_DAYS ? yearOf(month) : [])),
    );
    const books = new Map<number, Promise<YearBook | undefined>>();
    const onDay = (grid: PriceGrid | undefined, date: string) =>
      grid && pricedToMs(grid, dayBounds(date, ERCOT_ZONE)) !== undefined ? grid : undefined;

    const fromWorkbook = async (date: string): Promise<PriceGrid | undefined> => {
      const year = yearOf(date);
      let book = books.get(year);
      if (!book) {
        const months = [...pastDays.keys()].filter((month) => yearOf(month) === year).map(monthOf);
        book = readYear(type, year, months, call);
        books.set(year, book);
      }
      return onDay((await book)?.months.get(monthOf(date)), date);
    };

    return async (date: string): Promise<PriceGrid | undefined> => {
      if (date === today) {
        const grid = onDay((await systemPrices(call))[type], date);
        // Just after midnight the dashboard may still show yesterday.
        if (grid || isRealTime) return grid;
      }
      const isPast = date < today;
      const isWorkbookFirst = isPast && workbookYears.has(yearOf(date));
      const held = isWorkbookFirst ? await fromWorkbook(date) : undefined;
      const grid = held ?? (await readPage(type, date, call)).grid;
      return grid || !isPast || isWorkbookFirst ? grid : fromWorkbook(date);
    };
  };

  const zonePrices = async (
    points: readonly string[],
    type: MarketType,
    window: Span,
    call: CallScope,
  ): Promise<ReadonlyMap<string, Series<PriceRow>>> => {
    const { lengthMs } = MARKETS[type];
    const isRealTime = type === 'real_time';
    const nowMs = Date.now();
    const today = localDate(nowMs, ERCOT_ZONE);
    const historyMs = dayBounds(FIRST_PRICE_DATE, ERCOT_ZONE).startMs;
    const published = {
      startMs: historyMs,
      endMs: isRealTime ? nowMs : dayBounds(addDays(today, 1), ERCOT_ZONE).endMs,
    };
    const { read, rest } = readable(window, published, lengthMs, call);
    const dates = localDates(read, ERCOT_ZONE);
    const readDay = dayReader(type, dates, today, call);
    const results = await readUnits(call, dates, upstream.atOnce, readDay);

    const pieces: Piece[] = [{ startMs: window.startMs, endMs: read.startMs }];
    // An hour is far longer than an interval takes to be posted.
    let settledMs = isRealTime ? hourOf(nowMs) - HOUR_MS : dayBounds(today, ERCOT_ZONE).startMs;
    for (const [index, date] of dates.entries()) {
      const piece = toPiece(cut(dayBounds(date, ERCOT_ZONE), read), results[index]);
      pieces.push(piece);
      if (piece.grid) settledMs = Math.max(settledMs, pricedToMs(piece.grid, piece) ?? 0);
    }
    pieces.push(rest);
    const horizon = { historyMs, settledMs, expectedAtMs: EXPECTED_AT[type] };
    return new Map(
      points.map((point) => [point, priceSeries(point, pieces, window, horizon, lengthMs)]),
    );
  };

  const latestZonePrices = async (
    points: readonly string[],
    type: MarketType,
    call: CallScope,
  ): Promise<ReadonlyMap<string, Series<PriceRow>>> => {
    const current = currentInterval(MARKETS[type].lengthMs);
    // The hour in progress was priced the day before.
    if (type === 'day_ahead') return zonePrices(points, type, current, call);
    const nowMs = Date.now();
    const today = localDate(nowMs, ERCOT_ZONE);
    const { startMs } = dayBounds(today, ERCOT_ZONE);
    let found = await zonePrices(points, type, { startMs, endMs: nowMs }, call);
    const isBeforeFirst = [...found.values()].every(
      ({ gaps, segments }) =>
        segments.length === 0 &&
        gaps.every(({ reason }) => reason === 'missing_upstream' || reason === 'not_published_yet'),
    );
    // Today's first interval is posted about 17 minutes after midnight.
    if (isBeforeFirst) {
      const yesterday = dayBounds(addDays(today, -1), ERCOT_ZONE);
      found = await zonePrices(points, type, yesterday, call);
    }
    return new Map([...found].map(([point, series]) => [point, newestOnly(series, current)]));
  };

  /* ── Other settlement points ── */

  const nodeFiles = new UnitCache<PriceGrid>(budgets.priceDays);

  const readNodeFile = (
    file: NodeFile,
    type: MarketType,
    call: CallScope,
    onDownload: () => void,
  ): Promise<PriceGrid> => {
    const { lengthMs, nodeReport: report } = MARKETS[type];
    const request = { url: fileUrl(file), report, costMs: SMALL_FILE_COST_MS };
    return nodeFiles.read(call, {
      key: `ERCOT:file:${file.id}`,
      costMs: SMALL_FILE_COST_MS,
      ttlMs: SETTLED_TTL_MS,
      bytes: gridBytes,
      load: (scope) => {
        onDownload();
        return fetchFrom(upstream, scope, request, async (reply) => {
          const [entry] = openZip(await reply.bytes());
          if (!entry) throw unexpectedReply(report, 'the archive is empty');
          const grid = new GridBuilder(file, lengthMs, report);
          const onRow = priceRowReader(report, grid.add);
          eachLine(entry.read(), (line) => onRow(splitCells(line)));
          return grid.build(fileSource(file, report));
        });
      },
    });
  };

  /** The files of a node report with the time each one holds, oldest first. */
  const listNodeFiles = async (type: MarketType, call: CallScope): Promise<NodeFile[]> => {
    const { nodeId, nodeReport } = MARKETS[type];
    const files = new Map<number, NodeFile>();
    for (const file of await listFiles(nodeId, nodeReport, call)) {
      const span = type === 'real_time' ? realTimeFileSpan(file) : dayAheadFileSpan(file);
      // The newest comes first, and stands for any earlier version.
      if (span && !files.has(span.startMs)) files.set(span.startMs, { ...file, ...span });
    }
    if (files.size === 0) throw unexpectedReply(nodeReport, 'the list has no files');
    return [...files.values()].sort((a, b) => a.startMs - b.startMs);
  };

  /** Without a window, the prices of the newest file. */
  const nodePrices = async (
    points: readonly string[],
    type: MarketType,
    asked: Span | undefined,
    call: CallScope,
  ): Promise<ReadonlyMap<string, Series<PriceRow>>> => {
    const { lengthMs } = MARKETS[type];
    const listed = await attempt(call, () => listNodeFiles(type, call));
    if (!listed.ok) {
      const gaps = [{ ...(asked ?? currentInterval(lengthMs)), ...listed.failed }];
      return new Map(points.map((point) => [point, { gaps, segments: [] }]));
    }
    const files = listed.value;
    const newest = files.at(-1);
    const published = { startMs: files[0]?.startMs ?? 0, endMs: newest?.endMs ?? 0 };
    const window = asked ?? cut(newest ?? published, published);
    const { read, rest } = readable(window, published, lengthMs, call);
    const wanted = files.filter((file) => file.startMs < read.endMs && file.endMs > read.startMs);
    let downloads = 0;
    const results = await readUnits(call, wanted, upstream.atOnce, (file) =>
      readNodeFile(file, type, call, () => {
        downloads++;
        if (type === 'real_time' && downloads > MAX_NODE_FILES) throw outOfTime();
      }),
    );
    // Time between two files is one that ERCOT doesn't list.
    const pieces: Piece[] = [];
    let coveredToMs = window.startMs;
    for (const [index, file] of wanted.entries()) {
      pieces.push({ startMs: coveredToMs, endMs: file.startMs }, toPiece(file, results[index]));
      coveredToMs = file.endMs;
    }
    pieces.push({ startMs: coveredToMs, endMs: rest.startMs }, rest);
    const horizon = {
      historyMs: published.startMs,
      settledMs: published.endMs,
      expectedAtMs: EXPECTED_AT[type],
    };
    return new Map(
      points.map((point) => [point, priceSeries(point, pieces, window, horizon, lengthMs)]),
    );
  };

  /* ── Demand, generation, and forecasts ── */

  /** What the dashboards hold, by the clock. */
  const coverage = (kind: 'generation' | 'load', nowMs: number): Span => {
    const today = localDate(nowMs, ERCOT_ZONE);
    const last = kind === 'load' ? addDays(today, FORECAST_DAYS) : today;
    return {
      startMs: dayBounds(addDays(today, -1), ERCOT_ZONE).startMs,
      endMs: dayBounds(last, ERCOT_ZONE).endMs,
    };
  };

  const readLoad = async (window: Window, call: CallScope): Promise<Series<LoadRow>> => {
    const nowMs = Date.now();
    const known = coverage('load', nowMs);
    const isLatest = window.kind === 'latest';
    const span = isLatest ? { startMs: known.startMs, endMs: nowMs } : cut(window, window);
    const todayMs = dayBounds(localDate(nowMs, ERCOT_ZONE), ERCOT_ZONE).startMs;
    const [hourly, daily] = await Promise.all([
      attempt(call, () => hourlyLoad(call)),
      span.endMs > todayMs ? attempt(call, () => dayLoad(call)) : undefined,
    ]);
    const near = hourly.ok ? hourly.value : undefined;
    const day = daily?.ok ? daily.value : undefined;

    const hourlySegments = (part: Span): Segment<LoadRow>[] => {
      const nearRows = near ? loadRows(near.hours, HOUR_SEC, part) : [];
      // Both dashboards have tomorrow, but only one has its day-ahead forecast.
      const farRows = day
        ? loadRows(day.ahead, HOUR_SEC, part).filter(({ startMs }) => !near?.hours.has(startMs))
        : [];
      const sources = [
        ...(near && nearRows.length > 0
          ? [{ ...near.source, ...(farRows.length > 0 && { supplies: 'hours through tomorrow' }) }]
          : []),
        ...(day && farRows.length > 0
          ? [{ ...day.source, ...(nearRows.length > 0 && { supplies: 'hours after tomorrow' }) }]
          : []),
      ];
      const rows = [...nearRows, ...farRows].sort((a, b) => a.startMs - b.startMs);
      return toSegments(rows, 'telemetry', HOUR_SEC, sources);
    };
    const daySegments = ({ day: whole, samples, source }: DayLoad): Segment<LoadRow>[] => {
      const rows = loadRows(samples, SAMPLE_SEC, cut(span, whole)).map((row) => {
        const { demandMw: _, ...forecasts } = near?.hours.get(hourOf(row.startMs)) ?? {};
        return { ...forecasts, ...row };
      });
      const sources = near
        ? [
            { ...source, supplies: 'demand' },
            { ...near.source, supplies: 'forecast' },
          ]
        : [source];
      return toSegments(rows, 'telemetry', SAMPLE_SEC, sources);
    };
    const segments = day
      ? [
          ...hourlySegments({
            startMs: span.startMs,
            endMs: Math.min(span.endMs, day.day.startMs),
          }),
          ...daySegments(day),
          ...hourlySegments({ startMs: Math.max(span.startMs, day.day.endMs), endMs: span.endMs }),
        ]
      : hourlySegments(span);

    const failed = [hourly, daily].find((result) => result?.ok === false);
    const why = failed?.ok === false ? failed.failed : undefined;
    if (!isLatest) return withLoadGaps(segments, span, known, nowMs, why);
    const measured = segments.flatMap((segment) =>
      toSegments(
        segment.rows.filter((row) => row.demandMw !== undefined),
        segment.basis,
        segment.nativeLengthSec,
        segment.sources,
      ),
    );
    const current = currentInterval(SAMPLE_SEC * 1000);
    return newestOnly({ segments: measured, gaps: why ? [{ ...current, ...why }] : [] }, current);
  };

  /** A dashboard's rows over a window. For the latest, every row of the newest interval begun. */
  const readRows = async <Row extends Interval>(
    dashboardRows: (call: CallScope) => Promise<SourcedRows<Row>>,
    window: Window,
    basis: Basis,
    lengthSec: number,
    call: CallScope,
  ): Promise<Series<Row>> => {
    const span = window.kind === 'latest' ? currentInterval(lengthSec * 1000) : cut(window, window);
    const result = await attempt(call, () => dashboardRows(call));
    if (!result.ok) return { gaps: [{ ...span, ...result.failed }], segments: [] };
    const { rows, source } = result.value;
    if (window.kind === 'latest') {
      const nowMs = Date.now();
      const newestMs = rows.findLast((row) => row.startMs <= nowMs)?.startMs;
      const newest = rows.filter((row) => row.startMs === newestMs);
      return {
        gaps: newestMs === undefined ? [{ ...span, reason: 'not_published_yet' }] : [],
        segments: toSegments(newest, basis, lengthSec, [source]),
      };
    }
    const kept = inside(rows, span);
    const gaps: Gap[] = [];
    const last = rows.at(-1);
    explainHoles(gaps, kept, span, {
      historyMs: rows[0]?.startMs ?? 0,
      settledMs: last ? last.startMs + last.lengthSec * 1000 : 0,
    });
    return { gaps, segments: toSegments(kept, basis, lengthSec, [source]) };
  };

  /** @throws {McpError} `InternalError` for a region `coverage` doesn't answer for. */
  const requireErcot = ({ key }: RegionRef): void => {
    if (key !== REGION) throw internalError(`ERCOT has no feed for ${key}.`);
  };

  const locationLists = new UnitCache<readonly LocationRecord[]>(budgets.locations);

  return {
    id: 'ERCOT',
    timeZone: ERCOT_ZONE,
    status,

    coverage: (kind, { key }, nowMs) => (key === REGION ? coverage(kind, nowMs) : undefined),

    async locations(call) {
      const report = 'Settlement points list';
      const files = await listFiles(10008, report, call);
      const today = localDate(Date.now(), ERCOT_ZONE);
      // Lists are posted weeks before the network model they describe takes effect.
      const file = files.find((candidate) => modelDate(candidate) <= today) ?? files[0];
      if (!file) throw unexpectedReply(report, 'there is none');
      return readCached(
        call,
        locationLists,
        upstream,
        {
          key: 'ERCOT:locations',
          url: fileUrl(file),
          report,
          costMs: SMALL_FILE_COST_MS,
          ttlMs: DAY_MS,
          bytes: (records) => records.length * 200,
        },
        async (reply) => parseLocations(await reply.bytes(), report),
      );
    },

    async prices(points, type, window, call) {
      // Pages, dashboards, and workbooks hold the hubs and load zones. Node files hold the rest.
      const isZone = (point: string) => point.startsWith('HB_') || point.startsWith('LZ_');
      const zones = points.filter(isZone);
      const nodes = points.filter((point) => !isZone(point));
      const isLatest = window.kind === 'latest';
      const readZones = () =>
        isLatest
          ? latestZonePrices(zones, type, call)
          : zonePrices(zones, type, cut(window, window), call);
      const readNodes = () => {
        if (!isLatest) return nodePrices(nodes, type, cut(window, window), call);
        // The newest day-ahead file is for tomorrow.
        const hour = type === 'day_ahead' ? currentInterval(HOUR_MS) : undefined;
        return nodePrices(nodes, type, hour, call);
      };
      const found = await Promise.all([
        ...(zones.length > 0 ? [readZones()] : []),
        ...(nodes.length > 0 ? [readNodes()] : []),
      ]);
      return new Map(found.flatMap((series) => [...series]));
    },

    load(region, window, call) {
      requireErcot(region);
      return readLoad(window, call);
    },

    generation(region, window, call) {
      requireErcot(region);
      return readRows(fuelMix, window, 'telemetry', SAMPLE_SEC, call);
    },

    renewableForecast(region, window, call) {
      requireErcot(region);
      return readRows(windSolar, window, 'forecast', HOUR_SEC, call);
    },
  };
}
