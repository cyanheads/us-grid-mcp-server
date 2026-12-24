/**
 * @fileoverview MISO's prices: 5-minute ones from the data API for today, and hourly ones from its
 * market reports for every other day.
 * @module services/operators/miso-prices
 */

import { z } from '@cyanheads/mcp-ts-core';
import { addDays, dayBounds, localDate, localDates } from '@/services/grid/clock.js';
import {
  type Block,
  currentInterval,
  cut,
  newestOnly,
  readable,
  toBlockSeries,
  toSegments,
  type Why,
} from '@/services/grid/series.js';
import type {
  CallScope,
  MarketType,
  PriceRow,
  Series,
  SourceRef,
  Span,
} from '@/services/grid/types.js';
import { findColumns, numberAt } from '@/services/net/csv.js';
import { failedRead, fetchFrom, lastModifiedMs, unexpectedReply } from '@/services/net/fetch.js';
import { readCached, readUnits, UnitCache, type UnitResult } from '@/services/net/unit-cache.js';
import { bundledPoints } from '@/services/places/bundled-places.js';
import {
  API,
  DAY_MS,
  FILE_COST_MS,
  FIVE_MIN_MS,
  FIVE_MIN_SEC,
  HOUR_MS,
  HOUR_SEC,
  MINUTE_MS,
  type MisoDeps,
  numberIn,
  parseJson,
  referenceMs,
  ZONE,
} from './miso-api.js';
import { createReports, FIRST_PRICE_DATE, hourEnding, toPriceRow } from './miso-reports.js';
import {
  lastEndMs,
  type PriceDay,
  type PriceDays,
  postedBeforeMs,
  priceBlock,
} from './price-days.js';
import { notATime, sourceRef } from './reply.js';

const FIVE_MIN_ROWS_A_DAY = DAY_MS / FIVE_MIN_MS;
const ROLLING_COST_MS = 3_000;
const ROLLING_TTL_MS = 5 * MINUTE_MS;
/** The list of the day's intervals has 39 MB by the end of the day, and is read as it comes. */
const MOST_ROLLING_BYTES = 128_000_000;

const priceBoard = z.object({
  HourAndMin: z.string(),
  PricingNode: z.array(
    z.object({ name: z.string(), LMP: z.string(), MLC: z.string(), MCC: z.string() }),
  ),
});
const ConsolidatedTable = z.object({
  LMPData: z.object({
    RefId: z.string(),
    FiveMinLMP: priceBoard,
    DayAheadExPostLMP: priceBoard,
  }),
});

/** The newest interval of each kind, by node. */
interface NewestPrices {
  rows: Record<MarketType, ReadonlyMap<string, PriceRow>>;
  source: SourceRef;
}

function parseTable(
  { LMPData }: z.infer<typeof ConsolidatedTable>,
  report: string,
): NewestPrices['rows'] {
  const { DayAheadExPostLMP, FiveMinLMP, RefId } = LMPData;
  const labelMs = referenceMs(RefId, report);
  const toRows = (
    { PricingNode }: z.infer<typeof priceBoard>,
    startMs: number,
    lengthSec: number,
  ): ReadonlyMap<string, PriceRow> =>
    new Map(
      PricingNode.flatMap(({ LMP, MCC, MLC, name }) => {
        const row = toPriceRow(startMs, lengthSec, numberIn(LMP), numberIn(MCC), numberIn(MLC));
        return row ? [[name, row] as const] : [];
      }),
    );
  const hour = hourEnding(DayAheadExPostLMP.HourAndMin);
  if (hour === undefined) throw notATime(DayAheadExPostLMP.HourAndMin, report);
  const { startMs: dayMs } = dayBounds(localDate(labelMs, ZONE), ZONE);
  const hourMs = dayMs + (hour - 1) * HOUR_MS;
  // At midnight the reply has the new date while the hour can still be the old day's last.
  const isOldDay = hourMs > labelMs + HOUR_MS;
  return {
    real_time: toRows(FiveMinLMP, labelMs - FIVE_MIN_MS, FIVE_MIN_SEC),
    day_ahead: toRows(DayAheadExPostLMP, isOldDay ? hourMs - DAY_MS : hourMs, HOUR_SEC),
  };
}

const TUPLE_COLUMNS = {
  time: 'INTERVAL',
  node: 'CPNODE',
  price: 'LMP',
  loss: 'MLC',
  congestion: 'MCC',
} as const;

const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;

/**
 * Reads 5-minute prices as they arrive. The reply is one JSON object of `["<time>","<node>",…]` lists
 * that grows to 39 MB by the end of a day, so it is taken apart list by list and never held or parsed
 * whole. The first list names the columns. Labels are interval ends. Only the closing brace tells a
 * whole reply from one that broke off between two lists.
 */
async function readTuples(
  body: ReadableStream<Uint8Array>,
  report: string,
  isKept: (node: string) => boolean,
): Promise<Map<string, PriceRow[]>> {
  const rows = new Map<string, PriceRow[]>();
  let columns: Record<keyof typeof TUPLE_COLUMNS, number> | undefined;
  let label = '';
  let labelMs = 0;
  const take = (list: string): void => {
    const cells = list.slice(1, -1).split('","');
    if (!columns) {
      columns = findColumns(cells, report, TUPLE_COLUMNS);
      return;
    }
    const node = cells[columns.node] ?? '';
    if (!isKept(node)) return;
    const time = cells[columns.time] ?? '';
    if (time !== label) {
      if (!ISO_TIME.test(time)) throw notATime(time, report);
      label = time;
      labelMs = Date.parse(`${time}-05:00`);
    }
    const row = toPriceRow(
      labelMs - FIVE_MIN_MS,
      FIVE_MIN_SEC,
      numberAt(cells, columns.price),
      numberAt(cells, columns.congestion),
      numberAt(cells, columns.loss),
    );
    if (!row) return;
    const known = rows.get(node);
    if (known) known.push(row);
    else rows.set(node, [row]);
  };

  const decoder = new TextDecoder();
  let rest = '';
  for await (const chunk of body) {
    const text = rest + decoder.decode(chunk, { stream: true });
    let from = 0;
    for (let end = text.indexOf(']'); end >= 0; end = text.indexOf(']', from)) {
      const start = text.lastIndexOf('[', end);
      if (start >= from) take(text.slice(start + 1, end));
      from = end + 1;
    }
    rest = text.slice(from);
  }
  if (rest.trim() !== '}') throw unexpectedReply(report, 'the reply breaks off before its end');
  if (!columns) throw unexpectedReply(report, 'the reply holds no lists');
  return rows;
}

const EXPECTED_AT = {
  real_time: (ms: number): number => ms + 2 * FIVE_MIN_MS,
  /** The day before, in the early afternoon. */
  day_ahead: (ms: number): number => postedBeforeMs(ms, ZONE, 14 * 60),
} as const;

export function createPrices(deps: MisoDeps) {
  const { heavyParse, misoApi, misoFiles } = deps.pacers;
  const newest = new UnitCache<NewestPrices>(deps.budgets.latest);
  const todays = new UnitCache<PriceDay | undefined>(deps.budgets.priceDays);
  const { groupDates, locations, readDates } = createReports(deps);
  const hubs = bundledPoints('MISO').map(({ id }) => id);

  const fiveMinutePrices = (which: 'Current' | 'Rolling', costMs: number) => {
    const link = `MarketPricing/GetRealTimeFiveMinExPost/${which}`;
    return {
      upstream: misoApi(link),
      report: `MISO real-time 5-minute ex-post prices, ${which === 'Current' ? 'latest interval' : 'today'}`,
      url: `${API}${link}`,
      costMs,
    };
  };

  /** The hubs and about 300 other nodes. */
  const readTable = (call: CallScope): Promise<NewestPrices> => {
    const link = 'MarketPricing/GetLmpConsolidatedTable';
    const unit = {
      key: 'MISO:table',
      report: 'MISO consolidated price table',
      url: `${API}${link}`,
      costMs: FILE_COST_MS,
      ttlMs: MINUTE_MS,
      bytes: () => 100_000,
    };
    return readCached(call, newest, misoApi(link), unit, async (reply) => {
      const table = await parseJson(reply, ConsolidatedTable, unit.report);
      const rows = parseTable(table, unit.report);
      return { rows, source: sourceRef('MISO', unit, lastModifiedMs(reply)) };
    });
  };

  /** Every node, real-time only. */
  const readCurrent = (call: CallScope): Promise<NewestPrices> => {
    const { upstream, ...request } = fiveMinutePrices('Current', FILE_COST_MS);
    const unit = {
      ...request,
      key: 'MISO:current',
      ttlMs: MINUTE_MS,
      bytes: ({ rows }: NewestPrices) => 1_000 + rows.real_time.size * 200,
    };
    return readCached(call, newest, upstream, unit, async (reply) => {
      if (!reply.body) throw unexpectedReply(unit.report, 'the reply is empty');
      const lists = await readTuples(reply.body, unit.report, () => true);
      const real_time = new Map<string, PriceRow>();
      for (const [node, rows] of lists) {
        const row = rows.at(-1);
        if (row) real_time.set(node, row);
      }
      const source = sourceRef('MISO', unit, lastModifiedMs(reply));
      return { rows: { real_time, day_ahead: new Map() }, source };
    });
  };

  /** Every 5-minute interval whose label is today's, for the nodes asked for. */
  const readRolling = (
    call: CallScope,
    points: readonly string[],
  ): Promise<PriceDay | undefined> => {
    const { upstream, ...request } = fiveMinutePrices('Rolling', ROLLING_COST_MS);
    return todays.read(call, {
      key: 'MISO:rolling',
      costMs: request.costMs,
      ttlMs: ROLLING_TTL_MS,
      bytes: (day) => 1_000 + (day?.rows.size ?? 0) * FIVE_MIN_ROWS_A_DAY * 120,
      covers: (day) => points.every((point) => day?.asked.has(point)),
      load: (scope, held) =>
        fetchFrom(
          upstream,
          scope,
          { ...request, maxBytes: MOST_ROLLING_BYTES },
          async (reply): Promise<PriceDay> => {
            const { body } = reply;
            if (!body) throw unexpectedReply(request.report, 'the reply is empty');
            const known = (held?.isFresh && held.value?.asked) || [];
            const asked = new Set([...hubs, ...points, ...known]);
            const rows = await heavyParse.run(
              () => readTuples(body, request.report, (node) => asked.has(node)),
              { signal: scope.signal, maxWaitMs: scope.remainingMs() },
            );
            return {
              asked,
              endMs: lastEndMs(rows),
              revision: 'not_stated',
              rows,
              source: sourceRef('MISO', request, lastModifiedMs(reply)),
            };
          },
        ),
    });
  };

  /**
   * The same, and when the one request a minute is spent, the nodes that the last one was for. The
   * others are `missed`.
   */
  const readToday = async (
    call: CallScope,
    points: readonly string[],
  ): Promise<PriceDay | undefined> => {
    try {
      return await readRolling(call, points);
    } catch (error) {
      const missed = failedRead(error, call);
      if (missed.reason !== 'time_budget') throw error;
      const held = await readRolling(call, []);
      return held && { ...held, missed };
    }
  };

  /** Days from their best source: 5-minute prices for today, and hourly ones for the others. */
  const readGroup = async (
    call: CallScope,
    type: MarketType,
    dates: readonly string[],
    points: readonly string[],
  ): Promise<PriceDays['days']> => {
    const today = localDate(Date.now(), ZONE);
    if (type === 'day_ahead' || dates[0] !== today) return readDates(call, type, dates, points);
    const day = await readToday(call, points);
    return new Map(day && [[today, { ok: true, value: day }]]);
  };

  const readRange = async (
    points: readonly string[],
    type: MarketType,
    window: Span,
    call: CallScope,
  ): Promise<Map<string, Series<PriceRow>>> => {
    const today = localDate(Date.now(), ZONE);
    const yesterday = addDays(today, -1);
    const isRealTime = type === 'real_time';
    const historyMs = dayBounds(FIRST_PRICE_DATE, ZONE).startMs;
    const { endMs } = dayBounds(isRealTime ? today : addDays(today, 1), ZONE);
    // Today's rows are twelve an hour, and count against the same share.
    const hasFiveMinRows = isRealTime && window.endMs > dayBounds(today, ZONE).startMs;
    const rowsPerSeries = Math.max(
      24,
      call.rowsPerSeries - (hasFiveMinRows ? FIVE_MIN_ROWS_A_DAY : 0),
    );
    const published = { startMs: historyMs, endMs };
    const { read, rest } = readable(window, published, HOUR_MS, { ...call, rowsPerSeries });
    const groups = groupDates(type, localDates(read, ZONE));
    const results = await readUnits(call, groups, misoFiles.atOnce, (dates) =>
      readGroup(call, type, dates, points),
    );
    const days = groups.flatMap((dates, index) =>
      dates.map((date): { date: string; result: UnitResult<PriceDay | undefined> | undefined } => {
        const result = results[index];
        if (!result?.ok) return { date, result };
        return { date, result: result.value.get(date) ?? { ok: true, value: undefined } };
      }),
    );
    const settledMs = Math.max(
      dayBounds(yesterday, ZONE).startMs,
      ...days.map(({ result }) => (result?.ok && result.value ? result.value.endMs : 0)),
    );
    const horizon = { historyMs, settledMs, expectedAtMs: EXPECTED_AT[type] };
    return new Map(
      points.map((point) => {
        const blocks = [
          { startMs: window.startMs, endMs: read.startMs, lengthSec: HOUR_SEC },
          ...days.map(({ date, result }): Block<PriceRow> => {
            const span = cut(dayBounds(date, ZONE), read);
            // Yesterday's report can still come, though today's prices are there.
            const whyAbsent: Why | undefined =
              date === yesterday ? { reason: 'not_published_yet' } : undefined;
            const block = priceBlock(result, point, span, whyAbsent);
            const isFiveMinute = isRealTime && date === today;
            return isFiveMinute ? { ...block, lengthSec: FIVE_MIN_SEC } : block;
          }),
          { ...rest, lengthSec: HOUR_SEC },
        ];
        return [point, toBlockSeries(blocks, window, { basis: 'market_result' }, horizon)];
      }),
    );
  };

  /** From the table, and for nodes it lacks or when it fails, from the reply that has them all. */
  const readNewest = async (
    points: readonly string[],
    type: MarketType,
    call: CallScope,
  ): Promise<Map<string, Series<PriceRow>>> => {
    const lengthMs = type === 'real_time' ? FIVE_MIN_MS : HOUR_MS;
    const current = currentInterval(lengthMs);
    const series = new Map<string, Series<PriceRow>>();
    const addFrom = async (read: (call: CallScope) => Promise<NewestPrices>): Promise<void> => {
      const [result] = await readUnits(call, [read], 1, (run) => run(call));
      for (const point of points) {
        if (series.get(point)?.segments.length) continue;
        const row = result?.ok ? result.value.rows[type].get(point) : undefined;
        const segments =
          result?.ok && row
            ? toSegments([row], 'market_result', lengthMs / 1000, [result.value.source])
            : [];
        const why: Why = result && !result.ok ? result.failed : { reason: 'missing_upstream' };
        series.set(point, { segments, gaps: segments.length > 0 ? [] : [{ ...current, ...why }] });
      }
    };
    await addFrom(readTable);
    const missing = points.filter((point) => !series.get(point)?.segments.length);
    if (missing.length === 0) return series;
    if (type === 'real_time') {
      await addFrom(readCurrent);
      return series;
    }
    for (const [point, found] of await readRange(missing, type, current, call)) {
      series.set(point, newestOnly(found, current));
    }
    return series;
  };

  return { locations, readNewest, readRange };
}
