/**
 * @fileoverview PJM: prices from Data Miner 2, with the key of whoever runs this server. Built from
 * PJM's Data Miner API Guide of 2026 and unverified against the live API.
 * @module services/operators/pjm
 */

import { z } from '@cyanheads/mcp-ts-core';
import { serviceUnavailable } from '@cyanheads/mcp-ts-core/errors';
import { logger, withExtra } from '@cyanheads/mcp-ts-core/utils';
import {
  addDays,
  dayBounds,
  localDate,
  localDates,
  wallOnDate,
  wallToUtc,
} from '@/services/grid/clock.js';
import {
  type Block,
  currentInterval,
  cut,
  endOf,
  newestOnly,
  readable,
  toBlockSeries,
} from '@/services/grid/series.js';
import type {
  CallScope,
  LocationRecord,
  LocationType,
  MarketType,
  OperatorModule,
  PriceRow,
  Series,
  Span,
} from '@/services/grid/types.js';
import { fetchFrom, type ReadScope, unexpectedReply } from '@/services/net/fetch.js';
import type { Pacers } from '@/services/net/pacers.js';
import { readUnits, UnitCache } from '@/services/net/unit-cache.js';
import type { OperatorBudgets } from './operator-deps.js';
import { type PriceDay, priceBlock } from './price-days.js';

export interface PjmDeps {
  readonly apiKey: string;
  readonly budgets: OperatorBudgets;
  readonly pacers: Pick<Pacers, 'pjm'>;
}

const ZONE = 'America/New_York';
const API = 'https://api.pjm.com/api/v1/';

const MINUTE_MS = 60_000;
const FIVE_MIN_MS = 5 * MINUTE_MS;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const FIVE_MIN_ROWS_A_DAY = DAY_MS / FIVE_MIN_MS;

const PAGE_COST_MS = 3_000;
/** The most rows PJM returns at once. */
const PAGE_ROWS = 50_000;
/** Days in one read. More would leave a call that runs out of time with nothing. */
const MAX_DAYS = 31;
/** Hourly prices older than this are archived, and the archive can't be filtered by node. */
const ARCHIVE_DAYS = 731;

/** The feeds, and the ending of their price columns. */
const FEEDS = {
  dayAhead: {
    path: 'da_hrl_lmps',
    name: 'day-ahead hourly prices',
    suffix: 'da',
    lengthMs: HOUR_MS,
  },
  hourly: { path: 'rt_hrl_lmps', name: 'real-time hourly prices', suffix: 'rt', lengthMs: HOUR_MS },
  fiveMinute: {
    path: 'rt_fivemin_hrl_lmps',
    name: 'real-time 5-minute prices',
    suffix: 'rt',
    lengthMs: FIVE_MIN_MS,
  },
  /** Written every 5 minutes, before PJM has checked the prices. It has no energy or version column. */
  unchecked: {
    path: 'rt_unverified_fivemin_lmps',
    name: 'real-time 5-minute prices, not yet checked by PJM',
    suffix: 'rt',
    lengthMs: FIVE_MIN_MS,
  },
} as const;
type Feed = (typeof FEEDS)[keyof typeof FEEDS];

const reportOf = (name: string): string => `PJM ${name} (unverified against the live API)`;

/** Text that isn't JSON has no shape to check. A body that breaks off is thrown, and read again. */
function notJson(error: unknown): undefined {
  if (!(error instanceof SyntaxError)) throw error;
}

const Page = z.object({ items: z.array(z.record(z.string(), z.unknown())), totalRows: z.number() });
type Item = z.infer<typeof Page>['items'][number];

const PriceKeys = z.object({ datetime_beginning_utc: z.string(), pnode_id: z.number() });
const Dollars = z.number().nullish();
const Node = z.object({
  pnode_id: z.number(),
  pnode_name: z.string(),
  pnode_subtype: z.string().nullish(),
});

/** What a refused key gives in place of data. */
const REFUSED = 'refused';

const LOCATION_TYPES: ReadonlyMap<string, LocationType> = new Map([
  ['HUB', 'hub'],
  ['ZONE', 'load_zone'],
  ['INTERFACE', 'interface'],
]);

interface NodeList {
  idByName: ReadonlyMap<string, number>;
  records: readonly LocationRecord[];
}

function toNodeList(items: readonly Item[], report: string): NodeList {
  const nodes = new Map<string, { id: number; type: LocationType }>();
  for (const item of items) {
    const { data } = Node.safeParse(item);
    if (!data) throw unexpectedReply(report, 'a node has another shape');
    const name = data.pnode_name.trim();
    const type = LOCATION_TYPES.get(data.pnode_subtype?.trim() ?? '') ?? 'node';
    const known = nodes.get(name);
    // A zone or hub wins its name from a bus that shares it.
    if (!known || (known.type === 'node' && type !== 'node')) {
      nodes.set(name, { id: data.pnode_id, type });
    }
  }
  return {
    idByName: new Map(Array.from(nodes, ([name, { id }]) => [name, id])),
    records: Array.from(nodes, ([name, { type }]) => ({
      id: name,
      name,
      type,
      market: 'PJM',
      marketTypes: ['real_time', 'day_ahead'],
    })),
  };
}

const UTC_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;

/** `MM/DD/YYYY HH:mm`, as PJM's date filters take it. */
function filterTime(ms: number): string {
  const [date = '', time = ''] = new Date(ms).toISOString().split('T');
  const [year, month, day] = date.split('-');
  return `${month}/${day}/${year} ${time.slice(0, 5)}`;
}

function toPriceRows(
  items: readonly Item[],
  { lengthMs, suffix }: Feed,
  nameById: ReadonlyMap<number, string>,
  report: string,
): Map<string, PriceRow[]> {
  const rows = new Map(Array.from(nameById.values(), (name): [string, PriceRow[]] => [name, []]));
  const priceColumn = `total_lmp_${suffix}`;
  if (items.length > 0 && !items.some((item) => Object.hasOwn(item, priceColumn))) {
    throw unexpectedReply(report, `no row has ${priceColumn}`);
  }
  const dollarsIn = (item: Item, column: string): number | undefined => {
    const { data, success } = Dollars.safeParse(item[`${column}_${suffix}`]);
    if (!success) throw unexpectedReply(report, `${column}_${suffix} is not a number`);
    return data ?? undefined;
  };
  for (const item of items) {
    const { data } = PriceKeys.safeParse(item);
    if (!data || !UTC_TIME.test(data.datetime_beginning_utc)) {
      throw unexpectedReply(report, 'a price has another shape');
    }
    const price = dollarsIn(item, 'total_lmp');
    const list = rows.get(nameById.get(data.pnode_id) ?? '');
    if (price === undefined || !list) continue;
    const energy = dollarsIn(item, 'system_energy_price');
    const congestion = dollarsIn(item, 'congestion_price');
    const loss = dollarsIn(item, 'marginal_loss_price');
    list.push({
      startMs: Date.parse(`${data.datetime_beginning_utc}Z`),
      lengthSec: lengthMs / 1000,
      price,
      ...(energy !== undefined && { energy }),
      ...(congestion !== undefined && { congestion }),
      ...(loss !== undefined && { loss }),
    });
  }
  for (const list of rows.values()) list.sort((a, b) => a.startMs - b.startMs);
  return rows;
}

const EXPECTED_AT = {
  real_time: (ms: number): number => ms + 2 * FIVE_MIN_MS,
  /** The day before, about 13:30 Eastern. */
  day_ahead: (ms: number): number =>
    wallToUtc(wallOnDate(addDays(localDate(ms, ZONE), -1), 13 * 60 + 30), ZONE),
} as const;

/** One read, and the part of the window it is for. */
interface PriceUnit {
  /** The first that has any rows is used. */
  feeds: readonly Feed[];
  span: Span;
}

export function createPjm({ apiKey, budgets, pacers: { pjm } }: PjmDeps): OperatorModule {
  const nodeLists = new UnitCache<NodeList | typeof REFUSED>(budgets.locations);
  const prices = new UnitCache<PriceDay | typeof REFUSED>(budgets.priceDays);
  let hasLoggedRefusal = false;

  /** Every row of a query, page by page. The key travels only in the request header. */
  const readFeed = async (
    scope: ReadScope,
    feed: string,
    report: string,
    query: Readonly<Record<string, string>>,
  ): Promise<Item[] | typeof REFUSED> => {
    const items: Item[] = [];
    for (let totalRows = 1; items.length < totalRows; ) {
      const search = new URLSearchParams({
        ...query,
        rowCount: String(PAGE_ROWS),
        startRow: String(items.length + 1),
      });
      const page = await fetchFrom(
        pjm,
        scope,
        {
          report,
          url: `${API}${feed}?${search}`,
          costMs: PAGE_COST_MS,
          headers: { 'Ocp-Apim-Subscription-Key': apiKey },
          expect: [401, 403],
          omitErrorBody: true,
        },
        async (reply) => {
          if (!reply.ok) return REFUSED;
          const { data } = Page.safeParse(await reply.json().catch(notJson));
          if (!data) throw unexpectedReply(report, 'the reply has another shape');
          return data;
        },
      );
      if (page === REFUSED) {
        if (!hasLoggedRefusal) {
          logger.error('PJM refused the key in PJM_API_KEY.', withExtra(scope.ctx, { report }));
        }
        hasLoggedRefusal = true;
        return REFUSED;
      }
      items.push(...page.items);
      totalRows = page.totalRows;
      if (page.items.length === 0 && items.length < totalRows) {
        throw unexpectedReply(report, `${items.length} of ${totalRows} rows came`);
      }
    }
    return items;
  };

  /** The nodes in service, with the number that prices are filtered by. */
  const readNodes = (call: CallScope): Promise<NodeList | typeof REFUSED> => {
    const report = reportOf('pricing nodes');
    return nodeLists.read(call, {
      key: 'PJM:nodes',
      costMs: PAGE_COST_MS,
      ttlMs: (list) => (list === REFUSED ? FIVE_MIN_MS : DAY_MS),
      bytes: (list) => 1_000 + (list === REFUSED ? 0 : list.records.length * 300),
      load: async (scope) => {
        const items = await readFeed(scope, 'pnode', report, {
          fields: 'pnode_id,pnode_name,pnode_subtype',
          termination_date: '12/31/9999exact',
        });
        return items === REFUSED ? items : toNodeList(items, report);
      },
    });
  };

  const readPrices = async (
    call: CallScope,
    { feeds, span }: PriceUnit,
    ids: ReadonlyMap<number, string>,
  ): Promise<PriceDay | typeof REFUSED> => {
    const { startMs, endMs } = span;
    const nodeIds = [...ids.keys()].sort((a, b) => a - b).join(';');
    let day: PriceDay | typeof REFUSED = REFUSED;
    for (const feed of feeds) {
      const { path, suffix } = feed;
      const report = reportOf(feed.name);
      const isChecked = feed !== FEEDS.unchecked;
      const columns = ['total_lmp', 'congestion_price', 'marginal_loss_price'];
      if (isChecked) columns.push('system_energy_price');
      day = await prices.read(call, {
        key: `PJM:${path}:${startMs}:${endMs}:${nodeIds}`,
        costMs: PAGE_COST_MS,
        ttlMs: (found) =>
          found !== REFUSED && endMs < Date.now() - 7 * DAY_MS ? DAY_MS : FIVE_MIN_MS,
        bytes: (found) =>
          found === REFUSED
            ? 1_000
            : Array.from(found.rows.values()).reduce((sum, list) => sum + list.length * 120, 1_000),
        load: async (scope) => {
          const items = await readFeed(scope, path, report, {
            fields: [
              'datetime_beginning_utc',
              'pnode_id',
              ...columns.map((column) => `${column}_${suffix}`),
            ].join(','),
            // Both ends are included.
            datetime_beginning_utc: `${filterTime(startMs)} to ${filterTime(endMs - MINUTE_MS)}`,
            pnode_id: nodeIds,
            ...(isChecked && { row_is_current: 'TRUE' }),
          });
          if (items === REFUSED) return items;
          const rows = toPriceRows(items, feed, ids, report);
          const ends = Array.from(rows.values(), (list) => list.at(-1)).map((row) =>
            row ? endOf(row) : 0,
          );
          return {
            asked: new Set(ids.values()),
            endMs: Math.max(0, ...ends),
            revision: 'not_stated',
            rows,
            source: { source: 'PJM', report, url: `${API}${path}`, retrievedAtMs: Date.now() },
          };
        },
      });
      if (day === REFUSED || day.endMs > 0) break;
    }
    return day;
  };

  /** Hourly prices in runs of days, and today's every 5 minutes. */
  const planUnits = (type: MarketType, read: Span, pointCount: number): PriceUnit[] => {
    const today = localDate(Date.now(), ZONE);
    const isRealTime = type === 'real_time';
    const dates = localDates(read, ZONE);
    const hourly = isRealTime ? dates.filter((date) => date < today) : dates;
    const runDays = Math.max(1, Math.min(MAX_DAYS, Math.floor(PAGE_ROWS / (25 * pointCount))));
    const units: PriceUnit[] = [];
    for (let at = 0; at < hourly.length; at += runDays) {
      const run = hourly.slice(at, at + runDays);
      const startMs = dayBounds(run[0] ?? today, ZONE).startMs;
      const endMs = dayBounds(run.at(-1) ?? today, ZONE).endMs;
      units.push({ feeds: [isRealTime ? FEEDS.hourly : FEEDS.dayAhead], span: { startMs, endMs } });
    }
    if (isRealTime && dates.includes(today)) {
      const span = dayBounds(today, ZONE);
      units.push({ feeds: [FEEDS.fiveMinute, FEEDS.unchecked], span });
    }
    return units;
  };

  const readSeries = async (
    points: readonly string[],
    type: MarketType,
    window: Span,
    call: CallScope,
  ): Promise<Map<string, Series<PriceRow>>> => {
    const today = localDate(Date.now(), ZONE);
    const isRealTime = type === 'real_time';
    const historyMs = dayBounds(addDays(today, 1 - ARCHIVE_DAYS), ZONE).startMs;
    const { endMs } = dayBounds(isRealTime ? today : addDays(today, 1), ZONE);
    const hasFiveMinRows = isRealTime && window.endMs > dayBounds(today, ZONE).startMs;
    const rowsPerSeries = Math.max(
      24,
      call.rowsPerSeries - (hasFiveMinRows ? FIVE_MIN_ROWS_A_DAY : 0),
    );
    const published = { startMs: historyMs, endMs };
    const { read, rest } = readable(window, published, HOUR_MS, { ...call, rowsPerSeries });

    const units = planUnits(type, read, points.length);
    const results = await readUnits(call, units, pjm.atOnce, async (unit) => {
      const nodes = await readNodes(call);
      if (nodes === REFUSED) return nodes;
      const ids = new Map(
        points.flatMap((point) => {
          const id = nodes.idByName.get(point);
          return id === undefined ? [] : [[id, point] as const];
        }),
      );
      return ids.size > 0 ? readPrices(call, unit, ids) : undefined;
    });

    const ends = results.map((result) =>
      result.ok && result.value && result.value !== REFUSED ? result.value.endMs : 0,
    );
    // Yesterday's hours can still come.
    const settledMs = Math.max(dayBounds(addDays(today, -1), ZONE).startMs, ...ends);
    const horizon = { historyMs, settledMs, expectedAtMs: EXPECTED_AT[type] };
    const lengthSec = HOUR_MS / 1000;
    return new Map(
      points.map((point) => {
        const blocks = units.map(({ feeds, span }, index): Block<PriceRow> => {
          const within = cut(span, read);
          const nominalSec = (feeds[0]?.lengthMs ?? HOUR_MS) / 1000;
          const result = results[index];
          if (!result?.ok) {
            return { ...priceBlock(result, point, within), lengthSec: nominalSec };
          }
          const { value } = result;
          if (value === REFUSED) {
            return { ...within, lengthSec: nominalSec, why: { reason: 'key_rejected' } };
          }
          // PJM's list of places doesn't have it, so no rows are on their way.
          if (!value?.asked.has(point)) {
            return { ...within, lengthSec: nominalSec, why: { reason: 'missing_upstream' } };
          }
          return { ...priceBlock({ ok: true, value }, point, within), lengthSec: nominalSec };
        });
        const all = [
          { startMs: window.startMs, endMs: read.startMs, lengthSec },
          ...blocks,
          { ...rest, lengthSec },
        ];
        return [point, toBlockSeries(all, window, { basis: 'market_result' }, horizon)];
      }),
    );
  };

  return {
    id: 'PJM',
    timeZone: ZONE,

    /** Demand and generation come from EIA. */
    coverage: () => undefined,

    async locations(call) {
      const nodes = await readNodes(call);
      if (nodes === REFUSED) {
        const report = reportOf('pricing nodes');
        throw serviceUnavailable(`${report}: PJM refused the key.`, {
          reason: 'key_rejected',
          report,
        });
      }
      return nodes.records;
    },

    async prices(points, type, window, call) {
      if (window.kind === 'range') return readSeries(points, type, cut(window, window), call);
      const current = currentInterval(type === 'real_time' ? FIVE_MIN_MS : HOUR_MS);
      const today = dayBounds(localDate(Date.now(), ZONE), ZONE);
      const asked = type === 'real_time' ? { ...today, endMs: current.endMs } : current;
      const found = await readSeries(points, type, asked, call);
      return new Map(Array.from(found, ([point, series]) => [point, newestOnly(series, current)]));
    },
  };
}
