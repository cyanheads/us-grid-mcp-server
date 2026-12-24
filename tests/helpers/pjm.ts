/**
 * @fileoverview PJM's Data Miner 2, made up. No live reply has been seen: nobody here has a key. The
 * feeds, their fields and filters, paging, and the form of times are those of PJM's Data Miner API
 * Guide of 2026, and the two members of a reply, `items` and `totalRows`, are the ones its public
 * clients read. A request that the guide doesn't allow is refused, so that no test passes on one.
 * @module tests/helpers/pjm
 */

import type { CallScope, MarketType, PriceRow, Series, Window } from '@/services/grid/types.js';
import { createPjm } from '@/services/operators/pjm.js';
import { utc } from './clock.js';
import { dateAfter, dayStart } from './local-time.js';
import { type Market, openMarket, range, type Site } from './market.js';

const MINUTE = 60_000;
export const FIVE_MIN = 5 * MINUTE;
export const HOUR = 60 * MINUTE;
const ZONE = 'America/New_York';

/** Made up, and unlike anything else in a request. */
export const KEY = 'made-up-key-6f1d2c';

/* ── Feeds ──────────────────────────────────────────────────────────── */

const priceFields = (suffix: string): string[] => [
  'datetime_beginning_utc',
  'datetime_beginning_ept',
  'pnode_id',
  'pnode_name',
  'type',
  ...['total_lmp', 'congestion_price', 'marginal_loss_price'].map((name) => `${name}_${suffix}`),
];
const checkedFields = (suffix: string): string[] => [
  ...priceFields(suffix),
  `system_energy_price_${suffix}`,
  'voltage',
  'equipment',
  'zone',
  'row_is_current',
  'version_nbr',
];

/** The fields that the guide lists for each feed. Every one but `fields` filters as well. */
const FIELDS = {
  da_hrl_lmps: checkedFields('da'),
  rt_hrl_lmps: checkedFields('rt'),
  rt_fivemin_hrl_lmps: checkedFields('rt'),
  rt_unverified_fivemin_lmps: priceFields('rt'),
  pnode: [
    'pnode_id',
    'pnode_name',
    'pnode_type',
    'pnode_subtype',
    'zone',
    'voltage_level',
    'effective_date',
    'termination_date',
  ],
};
export type Feed = keyof typeof FIELDS;

const PAGING = ['rowCount', 'startRow', 'sort', 'order', 'fields', 'download'];
const MAX_ROWS = 50_000;

/* ── The truth ──────────────────────────────────────────────────────── */

export const HUB = 'WESTERN HUB';

/** Two places share a name: a bus, listed first, and the zone. */
export const NODES = [
  { pnode_id: 51_288, pnode_name: HUB, pnode_subtype: 'HUB' },
  { pnode_id: 4_100, pnode_name: 'COMED', pnode_subtype: 'LOAD' },
  { pnode_id: 33_092_371, pnode_name: 'COMED', pnode_subtype: 'ZONE' },
  { pnode_id: 5_021_703, pnode_name: 'NYIS', pnode_subtype: 'INTERFACE' },
  { pnode_id: 48_592, pnode_name: 'ALDENE 230 KV', pnode_subtype: 'GEN' },
];
const COMED_BUS = 4_100;

/** To the cent. No two 5-minute intervals of a year share a price. */
export function priceAt(startMs: number, id: number, type: MarketType): number {
  const place = NODES.findIndex(({ pnode_id }) => pnode_id === id);
  return ((startMs / FIVE_MIN) % 105_121) / 100 + 2_000 * place + (type === 'day_ahead' ? 0.5 : 0);
}
const CONGESTION = 1.5;
const LOSS = -0.25;
const cents = (value: number): number => Number(value.toFixed(2));
const energyAt = (startMs: number, id: number, type: MarketType): number =>
  cents(priceAt(startMs, id, type) - CONGESTION - LOSS);

/** A row as the module should return it. The feed that PJM hasn't checked has no energy price. */
export const priceRow = (
  startMs: number,
  lengthMs: number,
  { id = 51_288, isChecked = true, type = 'real_time' as MarketType } = {},
): PriceRow => ({
  startMs,
  lengthSec: lengthMs / 1000,
  price: priceAt(startMs, id, type),
  ...(isChecked && { energy: energyAt(startMs, id, type) }),
  congestion: CONGESTION,
  loss: LOSS,
});

export const pricesIn = (
  start: string,
  end: string,
  lengthMs: number,
  options?: Parameters<typeof priceRow>[2],
): PriceRow[] =>
  Array.from({ length: (utc(end) - utc(start)) / lengthMs }, (_, step) =>
    priceRow(utc(start) + step * lengthMs, lengthMs, options),
  );

/* ── The service ────────────────────────────────────────────────────── */

export interface Item {
  [field: string]: boolean | number | string | null;
}

/** What Data Miner has, as UTC times. A price is there when its interval begins before this. */
export interface Posted {
  checked: string;
  dayAhead: string;
  hourly: string;
  unchecked: string;
}

export interface DataMiner {
  /** Changes the rows of a feed before they are paged. */
  edit?: (items: Item[], feed: Feed) => Item[];
  /** The most rows it puts on one page, whatever is asked for. */
  pageRows?: number;
  posted: Posted;
}

/** On 2026-12-24 at noon. PJM has checked the 5-minute prices of the day before. */
export const POSTED: Posted = {
  checked: '2026-12-24T05:00Z',
  dayAhead: '2026-12-25T05:00Z',
  hourly: '2026-12-24T05:00Z',
  unchecked: '2026-12-24T17:00Z',
};

const refuse = (message: string, code = 400): Response =>
  Response.json({ errors: [{ message }] }, { status: code });

/** `12/23/2026 05:00` */
function parseFilterTime(text: string): number {
  const match = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}:\d{2})$/.exec(text);
  if (!match) throw new Error(`Not a time that the guide shows: ${text}`);
  const [, month, day, year, time] = match;
  return utc(`${year}-${month}-${day}T${time}Z`);
}

function priceItems(feed: Feed, query: URLSearchParams, posted: Posted): Item[] {
  const [from = '', to = ''] = query.get('datetime_beginning_utc')?.split(' to ') ?? [];
  const [startMs, lastMs] = [parseFilterTime(from), parseFilterTime(to)];
  if (lastMs - startMs > 366 * 24 * HOUR) throw new Error('Date range cannot exceed 366 days.');
  const isDayAhead = feed === 'da_hrl_lmps';
  const lengthMs = feed.includes('fivemin') ? FIVE_MIN : HOUR;
  const endMs = utc(
    {
      da_hrl_lmps: posted.dayAhead,
      rt_hrl_lmps: posted.hourly,
      rt_fivemin_hrl_lmps: posted.checked,
      rt_unverified_fivemin_lmps: posted.unchecked,
      pnode: '',
    }[feed],
  );
  const ids = query.get('pnode_id')?.split(';').map(Number) ?? [];
  const suffix = isDayAhead ? 'da' : 'rt';
  const type = isDayAhead ? 'day_ahead' : 'real_time';
  const items: Item[] = [];
  // Both ends are included.
  for (let ms = startMs; ms <= lastMs && ms < endMs; ms += lengthMs) {
    for (const id of ids) {
      items.push({
        datetime_beginning_utc: new Date(ms).toISOString().slice(0, 19),
        pnode_id: id,
        [`total_lmp_${suffix}`]: priceAt(ms, id, type),
        ...(feed !== 'rt_unverified_fivemin_lmps' && {
          [`system_energy_price_${suffix}`]: energyAt(ms, id, type),
        }),
        [`congestion_price_${suffix}`]: CONGESTION,
        [`marginal_loss_price_${suffix}`]: LOSS,
      });
    }
  }
  return items;
}

/** Answers a request as the guide says Data Miner does. */
export function answer(
  { pathname, searchParams }: URL,
  { headers }: Request,
  { edit = (items) => items, pageRows = MAX_ROWS, posted }: DataMiner,
): Response {
  if (headers.get('Ocp-Apim-Subscription-Key') !== KEY) return refuse('Access denied', 401);
  const feed = pathname.replace('/api/v1/', '') as Feed;
  const allowed = FIELDS[feed];
  if (!allowed) return refuse('Resource not found', 404);
  const unknown = [
    ...[...searchParams.keys()].filter((name) => !allowed.includes(name) && !PAGING.includes(name)),
    ...(searchParams.get('fields')?.split(',') ?? []).filter((name) => !allowed.includes(name)),
  ];
  if (unknown.length > 0) return refuse(`Unknown: ${unknown.join(', ')}`);
  const [rowCount, startRow] = [
    Number(searchParams.get('rowCount')),
    Number(searchParams.get('startRow')),
  ];
  if (!(rowCount >= 1 && rowCount <= MAX_ROWS) || startRow < 1) return refuse('Paging');

  const all = edit(feed === 'pnode' ? [...NODES] : priceItems(feed, searchParams, posted), feed);
  const wanted = searchParams.get('fields')?.split(',') ?? allowed;
  const page = all.slice(startRow - 1, startRow - 1 + Math.min(rowCount, pageRows));
  const items = page.map((item) =>
    Object.fromEntries(
      Object.entries(item).filter(([name]) => wanted.includes(name) || !allowed.includes(name)),
    ),
  );
  return Response.json({ items, totalRows: all.length });
}

/* ── Asking ─────────────────────────────────────────────────────────── */

/** Data Miner with these rows, or whatever a test puts in its place. */
export const openPjm = (
  at: string,
  { site, ...miner }: Partial<DataMiner> & { site?: Site } = {},
): Market =>
  openMarket(
    (deps) => createPjm({ ...deps, apiKey: KEY }),
    at,
    site ?? ((url, request) => answer(url, request, { posted: POSTED, ...miner })),
  );

/** What was asked for since the last look: the feed, and for prices the times and the places. */
export const askedFor = (market: Market): string[] =>
  market
    .asked()
    .map(({ pathname, searchParams }) =>
      [
        pathname.replace('/api/v1/', ''),
        searchParams.get('datetime_beginning_utc'),
        searchParams.get('pnode_id'),
      ]
        .filter((part) => part !== null)
        .join(' '),
    );

/** Days on Eastern clocks. */
export const daysOf = (first: string, last: string): Window =>
  range(
    new Date(dayStart(first, ZONE)).toISOString(),
    new Date(dayStart(dateAfter(last, 1), ZONE)).toISOString(),
  );
export const dayOf = (date: string): Window => daysOf(date, date);

/** The prices of one place, the Western Hub's in real time unless told otherwise. */
export async function readPrices(
  market: Market,
  window: Window,
  {
    changes,
    node = HUB,
    type = 'real_time',
  }: { changes?: Partial<CallScope>; node?: string; type?: MarketType } = {},
): Promise<Series<PriceRow>> {
  const found = await market.call(
    (module, call) => module.prices([node], type, window, call),
    changes,
  );
  const series = found.get(node);
  if (!series) throw new Error(`No series for ${node}.`);
  return series;
}

export { COMED_BUS };
