/**
 * @fileoverview PJM's prices, against a made-up Data Miner 2. NO LIVE REPLY OF PJM'S HAS BEEN SEEN:
 * every reply here is built from the field names, filters, and limits that PJM's Data Miner API Guide
 * of 2026 publishes (`tests/helpers/pjm.ts`). What passes here shows that the module keeps to the
 * guide, and not that PJM does.
 *
 * Without a key there is no such module: `registry.test.ts` has that.
 * @module tests/services/operators/pjm
 */

import { logger } from '@cyanheads/mcp-ts-core/utils';
import { describe, expect, it, vi } from 'vitest';
import type { CallScope, OperatorModule, PriceRow, Series, Window } from '@/services/grid/types.js';
import { restoreClockAfterEach, startCall, utc } from '../../helpers/clock.js';
import {
  gapsOf,
  isoMinute,
  LATEST,
  type Market,
  range,
  rowsOf,
  settle,
  startsOf,
} from '../../helpers/market.js';
import {
  answer,
  askedFor,
  COMED_BUS,
  dayOf,
  daysOf,
  FIVE_MIN,
  HOUR,
  type Item,
  KEY,
  NODES,
  openPjm,
  POSTED,
  priceRow,
  pricesIn,
  readPrices,
} from '../../helpers/pjm.js';
import { dropped, rejection, silence, status } from '../../helpers/upstream.js';

restoreClockAfterEach();

/** Thursday 2026-12-24, 12:02 in Philadelphia. */
const NOON = '2026-12-24T17:02Z';
const YESTERDAY = dayOf('2026-12-23');

const wait = (seconds: number) =>
  settle(new Promise((resolve) => setTimeout(resolve, seconds * 1000)));

/** Segments as `seconds start count`. */
const kindsOf = ({ segments }: Series<PriceRow>): string[] =>
  segments.map(
    ({ nativeLengthSec, rows }) => `${nativeLengthSec} ${startsOf(rows)[0]} ${rows.length}`,
  );

describe('a window of real-time prices', () => {
  it('is hourly for days gone by and every 5 minutes for today', async () => {
    const market = openPjm(NOON);
    const series = await readPrices(market, daysOf('2026-12-22', '2026-12-24'));
    expect(rowsOf(series)).toEqual([
      ...pricesIn('2026-12-22T05:00Z', '2026-12-24T05:00Z', HOUR),
      ...pricesIn('2026-12-24T05:00Z', '2026-12-24T17:00Z', FIVE_MIN, { isChecked: false }),
    ]);
    expect(kindsOf(series)).toEqual(['3600 2026-12-22T05:00Z 48', '300 2026-12-24T05:00Z 144']);
    expect(series.gaps).toEqual([
      {
        reason: 'not_published_yet',
        startMs: utc('2026-12-24T17:00Z'),
        endMs: utc('2026-12-25T05:00Z'),
        availableFromMs: utc('2026-12-24T17:10Z'),
      },
    ]);
    // Both ends of a range are included. PJM has checked none of today's prices by noon.
    expect(askedFor(market)).toEqual([
      'pnode',
      'rt_hrl_lmps 12/22/2026 05:00 to 12/24/2026 04:59 51288',
      'rt_fivemin_hrl_lmps 12/24/2026 05:00 to 12/25/2026 04:59 51288',
      'rt_unverified_fivemin_lmps 12/24/2026 05:00 to 12/25/2026 04:59 51288',
    ]);
  });

  it("takes today's checked prices once there are any, and asks for no others", async () => {
    const market = openPjm(NOON, { posted: { ...POSTED, checked: '2026-12-24T16:00Z' } });
    const series = await readPrices(market, dayOf('2026-12-24'));
    expect(rowsOf(series)).toEqual(pricesIn('2026-12-24T05:00Z', '2026-12-24T16:00Z', FIVE_MIN));
    expect(askedFor(market).join()).not.toContain('unverified');
  });

  it('says of every price that this was never tried against PJM', async () => {
    const market = openPjm(NOON);
    const { segments } = await readPrices(market, daysOf('2026-12-23', '2026-12-24'));
    expect(segments.map(({ sources }) => sources)).toEqual([
      [
        {
          source: 'PJM',
          report: 'PJM real-time hourly prices (unverified against the live API)',
          url: 'https://api.pjm.com/api/v1/rt_hrl_lmps',
          retrievedAtMs: utc(NOON),
        },
      ],
      [
        {
          source: 'PJM',
          report:
            'PJM real-time 5-minute prices, not yet checked by PJM (unverified against the live API)',
          url: 'https://api.pjm.com/api/v1/rt_unverified_fivemin_lmps',
          retrievedAtMs: utc(NOON),
        },
      ],
    ]);
  });

  it('asks for current versions where a feed keeps old ones', async () => {
    const market = openPjm(NOON);
    await readPrices(market, daysOf('2026-12-23', '2026-12-24'));
    await readPrices(market, YESTERDAY, { type: 'day_ahead' });
    const versions = market
      .asked()
      .map(({ pathname, searchParams }) => [pathname.slice(8), searchParams.get('row_is_current')]);
    expect(Object.fromEntries(versions)).toEqual({
      pnode: null,
      da_hrl_lmps: 'TRUE',
      rt_hrl_lmps: 'TRUE',
      rt_fivemin_hrl_lmps: 'TRUE',
      // It has no such column.
      rt_unverified_fivemin_lmps: null,
    });
  });

  it('can still get the hours of yesterday', async () => {
    const market = openPjm(NOON, { posted: { ...POSTED, hourly: '2026-12-23T05:00Z' } });
    const series = await readPrices(market, daysOf('2026-12-22', '2026-12-23'));
    expect(rowsOf(series)).toEqual(pricesIn('2026-12-22T05:00Z', '2026-12-23T05:00Z', HOUR));
    expect(gapsOf(series)).toEqual(['not_published_yet 2026-12-23T05:00Z..2026-12-24T05:00Z']);
  });
});

describe('a window of day-ahead prices', () => {
  const dayAhead = { type: 'day_ahead' } as const;

  it('is hourly, and tomorrow is expected in the early afternoon', async () => {
    const market = openPjm(NOON);
    const series = await readPrices(market, daysOf('2026-12-23', '2026-12-25'), dayAhead);
    expect(rowsOf(series)).toEqual(
      pricesIn('2026-12-23T05:00Z', '2026-12-25T05:00Z', HOUR, dayAhead),
    );
    expect(series.gaps).toEqual([
      {
        reason: 'not_published_yet',
        startMs: utc('2026-12-25T05:00Z'),
        endMs: utc('2026-12-26T05:00Z'),
        // 13:30 in Philadelphia.
        availableFromMs: utc('2026-12-24T18:30Z'),
      },
    ]);
  });
});

it.each([
  ['2026-11-01', '2026-11-01T04:00Z', '2026-11-02T05:00Z', 25],
  ['2026-03-08', '2026-03-08T05:00Z', '2026-03-09T04:00Z', 23],
])('has every hour of the day the clocks change, once: %s', async (date, start, end, count) => {
  const market = openPjm(NOON);
  for (const type of ['real_time', 'day_ahead'] as const) {
    const series = await readPrices(market, dayOf(date), { type });
    expect(rowsOf(series)).toEqual(pricesIn(start, end, HOUR, { type }));
    expect(rowsOf(series)).toHaveLength(count);
    expect(gapsOf(series)).toEqual([]);
  }
});

describe('a place', () => {
  it('is asked for by its number, and a zone wins its name from a bus', async () => {
    const market = openPjm(NOON);
    const found = await market.call((module, call) =>
      module.prices(['COMED', 'NO.SUCH.PLACE', 'NYIS'], 'real_time', YESTERDAY, call),
    );
    expect(askedFor(market)).toEqual([
      'pnode',
      'rt_hrl_lmps 12/23/2026 05:00 to 12/24/2026 04:59 5021703;33092371',
    ]);
    const [zone, unknown, neighbor] = ['COMED', 'NO.SUCH.PLACE', 'NYIS'].map((name) =>
      found.get(name),
    );
    const hours = ['2026-12-23T05:00Z', '2026-12-24T05:00Z', HOUR] as const;
    expect(zone && rowsOf(zone)).toEqual(pricesIn(...hours, { id: 33_092_371 }));
    expect(neighbor && rowsOf(neighbor)).toEqual(pricesIn(...hours, { id: 5_021_703 }));
    expect(unknown?.segments).toEqual([]);
    expect(unknown && gapsOf(unknown)).toEqual([
      'missing_upstream 2026-12-23T05:00Z..2026-12-24T05:00Z',
    ]);
  });

  it('that PJM never heard of costs no request for prices', async () => {
    const market = openPjm(NOON);
    const series = await readPrices(market, YESTERDAY, { node: 'NO.SUCH.PLACE' });
    expect(series.segments).toEqual([]);
    expect(askedFor(market)).toEqual(['pnode']);
  });

  it("that PJM never heard of has no prices to wait for, yesterday's included", async () => {
    const series = await readPrices(openPjm(NOON), YESTERDAY, { node: 'NO.SUCH.PLACE' });
    expect(gapsOf(series)).toEqual(['missing_upstream 2026-12-23T05:00Z..2026-12-24T05:00Z']);
  });

  it('is listed once, with its type, from the places still in service', async () => {
    const market = openPjm(NOON);
    const list = await market.call((module, call) => module.locations(call));
    expect(list.map(({ id, type }) => [id, type])).toEqual([
      ['WESTERN HUB', 'hub'],
      ['COMED', 'load_zone'],
      ['NYIS', 'interface'],
      ['ALDENE 230 KV', 'node'],
    ]);
    expect(list[0]).toEqual({
      id: 'WESTERN HUB',
      name: 'WESTERN HUB',
      type: 'hub',
      market: 'PJM',
      marketTypes: ['real_time', 'day_ahead'],
    });
    const [{ searchParams } = new URL('https://api.pjm.com/')] = market.asked();
    expect(searchParams.get('termination_date')).toBe('12/31/9999exact');
    expect(NODES.some(({ pnode_id }) => pnode_id === COMED_BUS)).toBe(true);
  });
});

describe('the latest price', () => {
  it('is the newest 5 minutes in real time', async () => {
    const series = await readPrices(openPjm(NOON), LATEST);
    expect(rowsOf(series)).toEqual([
      priceRow(utc('2026-12-24T16:55Z'), FIVE_MIN, { isChecked: false }),
    ]);
    expect(series.gaps).toEqual([]);
  });

  it('is the hour in progress day-ahead', async () => {
    const series = await readPrices(openPjm(NOON), LATEST, { type: 'day_ahead' });
    expect(rowsOf(series)).toEqual([
      priceRow(utc('2026-12-24T17:00Z'), HOUR, { type: 'day_ahead' }),
    ]);
  });
});

describe('the last 731 days', () => {
  it('are all that is asked for, since older prices cannot be had for one place', async () => {
    const market = openPjm(NOON);
    const series = await readPrices(market, range('2024-12-01T05:00Z', '2024-12-28T05:00Z'));
    // 2024-12-24 is the 731st day, counting today.
    expect(rowsOf(series)).toEqual(pricesIn('2024-12-24T05:00Z', '2024-12-28T05:00Z', HOUR));
    expect(gapsOf(series)).toEqual(['before_history 2024-12-01T05:00Z..2024-12-24T05:00Z']);
    expect(askedFor(market)).toEqual([
      'pnode',
      'rt_hrl_lmps 12/24/2024 05:00 to 12/28/2024 04:59 51288',
    ]);
  });

  it('leave nothing to ask for in a window before them', async () => {
    const market = openPjm(NOON);
    const series = await readPrices(market, dayOf('2022-01-01'), { type: 'day_ahead' });
    expect(series.segments).toEqual([]);
    expect(gapsOf(series)).toEqual(['before_history 2022-01-01T05:00Z..2022-01-02T05:00Z']);
    expect(askedFor(market)).toEqual([]);
  });
});

describe('pages', () => {
  it('are all read, however few rows PJM puts on one', async () => {
    const market = openPjm(NOON, { pageRows: 20 });
    const series = await readPrices(market, daysOf('2026-12-22', '2026-12-23'));
    expect(rowsOf(series)).toEqual(pricesIn('2026-12-22T05:00Z', '2026-12-24T05:00Z', HOUR));
    const pages = market
      .asked()
      .map(({ pathname, searchParams }) => [
        pathname.slice(8),
        searchParams.get('startRow'),
        searchParams.get('rowCount'),
      ]);
    expect(pages).toEqual([
      ['pnode', '1', '50000'],
      ['rt_hrl_lmps', '1', '50000'],
      ['rt_hrl_lmps', '21', '50000'],
      ['rt_hrl_lmps', '41', '50000'],
    ]);
  });

  it('that stop short of the rows PJM counts are no whole answer', async () => {
    const market = openPjm(NOON, {
      site: async (url, request) => {
        const reply = answer(url, request, { posted: POSTED, pageRows: 24 });
        if (url.searchParams.get('startRow') !== '25') return reply;
        const { totalRows } = (await reply.json()) as { totalRows: number };
        return Response.json({ items: [], totalRows });
      },
    });
    const series = await readPrices(market, daysOf('2026-12-22', '2026-12-23'));
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-22T05:00Z..2026-12-24T05:00Z']);
  });

  it('come in any order', async () => {
    const market = openPjm(NOON, { edit: (items) => items.toReversed(), pageRows: 20 });
    const series = await readPrices(market, YESTERDAY);
    expect(rowsOf(series)).toEqual(pricesIn('2026-12-23T05:00Z', '2026-12-24T05:00Z', HOUR));
  });
});

/* ── The key ────────────────────────────────────────────────────────── */

/** Everything in a value that a log or a client could show, errors and their causes included. */
function textIn(value: unknown, seen = new Set<unknown>()): string {
  if (typeof value !== 'object' || value === null) return String(value);
  if (seen.has(value)) return '';
  seen.add(value);
  if (value instanceof Map) return textIn([...value], seen);
  const own = Object.getOwnPropertyNames(value).filter((name) => name !== 'signal');
  return own
    .map((name) => `${name}: ${textIn((value as Record<string, unknown>)[name], seen)}`)
    .join('\n');
}

/** Collects what is logged from now on. */
function watchLogs() {
  const levels = ['debug', 'info', 'notice', 'warning', 'error', 'crit', 'alert', 'emerg'] as const;
  const spies = levels.map((level) => [level, vi.spyOn(logger, level)] as const);
  const callsAt = (wanted: string) =>
    spies.flatMap(([level, { mock }]) => (level === wanted ? mock.calls : []));
  return {
    errors: () => callsAt('error').map((parts) => textIn(parts)),
    all: () =>
      levels
        .flatMap(callsAt)
        .map((parts) => textIn(parts))
        .join('\n'),
  };
}

describe('the key', () => {
  /** An error page that repeats the request, as some gateways do. */
  const echo = (code: number) => () =>
    new Response(`{"message":"Access denied for subscription key ${KEY}"}`, {
      status: code,
      headers: { 'content-type': 'application/json', 'x-key': KEY },
    });

  it('goes in its header with every request, and in no address or result', async () => {
    const headers: (string | null)[] = [];
    const logs = watchLogs();
    const market = openPjm(NOON, {
      site: (url, request) => {
        headers.push(request.headers.get('Ocp-Apim-Subscription-Key'));
        return answer(url, request, { posted: POSTED });
      },
    });
    const found = await market.call((module, call) =>
      module.prices(
        [...new Set(NODES.map((node) => node.pnode_name))],
        'real_time',
        YESTERDAY,
        call,
      ),
    );
    expect(headers).toEqual([KEY, KEY]);
    expect(market.asked().map(String).join()).not.toContain(KEY);
    expect(textIn(found)).toContain('api.pjm.com');
    expect(textIn(found)).not.toContain(KEY);
    expect(logs.all()).not.toContain(KEY);
  });

  it.each([401, 403])('is refused with %i: asked for once, and said so once', async (code) => {
    const logs = watchLogs();
    const market = openPjm(NOON, { site: echo(code) });
    const window = daysOf('2026-12-22', '2026-12-24');
    const series = await readPrices(market, window);
    expect(series.segments).toEqual([]);
    expect(gapsOf(series)).toEqual(['key_rejected 2026-12-22T05:00Z..2026-12-25T05:00Z']);
    expect(gapsOf(await readPrices(market, LATEST))).toEqual([
      'key_rejected 2026-12-24T17:00Z..2026-12-24T17:05Z',
    ]);
    expect(askedFor(market)).toEqual(['pnode']);

    await wait(301);
    expect(gapsOf(await readPrices(market, window, { type: 'day_ahead' }))).toEqual([
      'key_rejected 2026-12-22T05:00Z..2026-12-25T05:00Z',
    ]);
    expect(askedFor(market)).toEqual(['pnode']);

    const named = logs.errors().filter((text) => text.includes('PJM_API_KEY'));
    expect(named).toHaveLength(1);
    expect(logs.all()).not.toContain(KEY);
  });

  it.each([301, 302, 307, 308])(
    'stays with PJM when a reply of %i names another host',
    async (code) => {
      const hosts: string[] = [];
      const market = openPjm(NOON, {
        site: (url) => {
          hosts.push(url.host);
          return status(code, { location: 'https://elsewhere.example/api/v1/pnode' })();
        },
      });
      const series = await readPrices(market, YESTERDAY);
      expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-23T05:00Z..2026-12-24T05:00Z']);
      expect(hosts).toEqual(['api.pjm.com']);
    },
  );

  it('can be refused for prices after it was taken for the list of places', async () => {
    const market = openPjm(NOON, {
      site: (url, request) =>
        url.pathname.endsWith('pnode') ? answer(url, request, { posted: POSTED }) : echo(403)(),
    });
    const series = await readPrices(market, daysOf('2026-12-23', '2026-12-24'));
    expect(gapsOf(series)).toEqual(['key_rejected 2026-12-23T05:00Z..2026-12-25T05:00Z']);
  });

  it('is tried again after 5 minutes', async () => {
    const market = openPjm(NOON, { site: echo(401) });
    await readPrices(market, YESTERDAY);
    market.site = (url, request) => answer(url, request, { posted: POSTED });
    expect(gapsOf(await readPrices(market, YESTERDAY))).toHaveLength(1);
    await wait(301);
    expect(gapsOf(await readPrices(market, YESTERDAY))).toEqual([]);
  });

  it.each([400, 401, 403, 404, 429, 500])(
    'is in no error or log when status %i repeats it',
    async (code) => {
      const logs = watchLogs();
      const market = openPjm(NOON, { site: echo(code) });
      const failure = await rejection(market.call((module, call) => module.locations(call)));
      expect(textIn(failure)).toContain('PJM');
      expect(textIn(failure)).not.toContain(KEY);
      expect(textIn(await readPrices(market, YESTERDAY))).not.toContain(KEY);
      expect(logs.all()).not.toContain(KEY);
    },
  );
});

/* ── Failures ───────────────────────────────────────────────────────── */

describe('what is no answer', () => {
  const FAILED = ['upstream_unavailable 2026-12-23T05:00Z..2026-12-24T05:00Z'];
  /** Data Miner, with something else in place of prices. */
  const openWith = (prices: () => Promise<Response> | Response) =>
    openPjm(NOON, {
      site: (url, request) =>
        url.pathname.endsWith('pnode') ? answer(url, request, { posted: POSTED }) : prices(),
    });

  it.each<[string, () => Promise<Response> | Response, number]>([
    ['a server error', status(500), 3],
    ['a dropped connection', dropped, 3],
    ['a request it refuses', status(400), 1],
    ['a feed that is gone', status(404), 1],
  ])('is unavailable: %s', async (_, prices, times) => {
    const market = openWith(prices);
    const series = await readPrices(market, YESTERDAY);
    expect(series.segments).toEqual([]);
    expect(gapsOf(series)).toEqual(FAILED);
    expect(askedFor(market)).toHaveLength(1 + times);
  });

  it('is unavailable for as long as a rate limit lasts', async () => {
    const market = openWith(status(429, { 'retry-after': '120' }));
    const { gaps } = await readPrices(market, YESTERDAY);
    expect(gaps).toMatchObject([{ reason: 'upstream_unavailable', retryAfterSec: 120 }]);
    expect(askedFor(market)).toHaveLength(2);
  });

  const json = (body: string) => () =>
    new Response(body, { headers: { 'content-type': 'application/json' } });

  it.each<[string, () => Response]>([
    ['a page', () => new Response('<html></html>', { headers: { 'content-type': 'text/html' } })],
    ['a page sent as JSON', json('<html></html>')],
    ['an empty reply', json('')],
    ['half a reply', json('{"items":[{"datetime_beginning_utc":"2026-12-23T05:')],
    ['a list alone', json('[]')],
    ['no count of rows', json('{"items":[]}')],
    ['an error in JSON', json('{"errors":[{"message":"Try again later."}]}')],
  ])('is unavailable: %s', async (_, prices) => {
    const series = await readPrices(openWith(prices), YESTERDAY);
    expect(series.segments).toEqual([]);
    expect(gapsOf(series)).toEqual(FAILED);
  });

  const renamed = (from: string, to: string) => (items: Item[]) =>
    items.map((item) =>
      Object.fromEntries(
        Object.entries(item).map(([name, value]) => [name === from ? to : name, value]),
      ),
    );
  const changed = (field: string, value: Item[string]) => (items: Item[]) =>
    items.map((item) => (field in item ? { ...item, [field]: value } : item));

  it.each<[string, (items: Item[]) => Item[]]>([
    ['a price under another name', renamed('total_lmp_rt', 'lmp_rt')],
    ['a time under another name', renamed('datetime_beginning_utc', 'datetime_utc')],
    ['a time in another form', changed('datetime_beginning_utc', '12/23/2026 5:00:00 AM')],
    ['a time with an offset', changed('datetime_beginning_utc', '2026-12-23T00:00:00-05:00')],
    ['a word for a price', changed('total_lmp_rt', 'N/A')],
    ['a price as text', changed('congestion_price_rt', '1.5')],
    ['a place without a number', changed('pnode_id', 'WESTERN HUB')],
  ])('is unavailable: %s', async (_, edit) => {
    const market = openPjm(NOON, {
      edit: (items, feed) => (feed === 'pnode' ? items : edit(items)),
    });
    const series = await readPrices(market, YESTERDAY);
    expect(rowsOf(series)).toEqual([]);
    expect(gapsOf(series)).toEqual(FAILED);
  });

  it('is unavailable: a list of places that cannot be read', async () => {
    const market = openPjm(NOON, {
      edit: (items, feed) => (feed === 'pnode' ? renamed('pnode_name', 'name')(items) : items),
    });
    expect(gapsOf(await readPrices(market, YESTERDAY))).toEqual(FAILED);
  });

  it('is unavailable, and not out of time, when PJM never answers', async () => {
    const market = openPjm(NOON, { site: (_, request) => silence(request) });
    expect(gapsOf(await readPrices(market, YESTERDAY))).toEqual(FAILED);
  });
});

it('leaves out an hour whose price is null, and a part that is', async () => {
  const market = openPjm(NOON, {
    edit: (items) =>
      items.map((item, hour) => {
        if (hour === 3) return { ...item, total_lmp_rt: null };
        return hour === 5 ? { ...item, congestion_price_rt: null } : item;
      }),
  });
  const series = await readPrices(market, YESTERDAY);
  expect(gapsOf(series)).toEqual(['missing_upstream 2026-12-23T08:00Z..2026-12-23T09:00Z']);
  const { congestion: _, ...rest } = priceRow(utc('2026-12-23T10:00Z'), HOUR);
  expect(rowsOf(series)[4]).toEqual(rest);
});

/* ── Limits ─────────────────────────────────────────────────────────── */

describe('six requests a minute', () => {
  /** Asks again from where the reading stopped, once PJM can be asked again. */
  async function readOn(market: Market, [start, end]: readonly [string, string]) {
    const calls: { gaps: string[]; rows: PriceRow[] }[] = [];
    for (let from: string | undefined = start; from && calls.length < 9; ) {
      const series = await readPrices(market, range(from, end));
      calls.push({ gaps: gapsOf(series), rows: rowsOf(series) });
      const stop = series.gaps.at(-1);
      if (stop) {
        expect(stop.retryAfterSec).toBeGreaterThan(0);
        expect(stop.retryAfterSec).toBeLessThanOrEqual(60);
        await wait(stop.retryAfterSec ?? 0);
      }
      from = stop && isoMinute(stop.startMs);
    }
    return calls;
  }

  it('end a long window at a whole run of days, and the next calls give the rest', async () => {
    const market = openPjm(NOON);
    const window = ['2026-01-01T05:00Z', '2026-12-24T05:00Z'] as const;
    const calls = await readOn(market, window);
    // The list of places and five runs of 31 days, then six runs, then the last.
    expect(calls.map(({ gaps }) => gaps)).toEqual([
      ['time_budget 2026-06-05T04:00Z..2026-12-24T05:00Z'],
      ['time_budget 2026-12-08T05:00Z..2026-12-24T05:00Z'],
      [],
    ]);
    expect(calls.flatMap(({ rows }) => rows)).toEqual(pricesIn(...window, HOUR));
    const [, first, second] = askedFor(market);
    expect(first).toBe('rt_hrl_lmps 01/01/2026 05:00 to 02/01/2026 04:59 51288');
    expect(second).toBe('rt_hrl_lmps 02/01/2026 05:00 to 03/04/2026 04:59 51288');
  });

  it('are spent on runs that fit on one page, however many places are asked for', async () => {
    const places = Array.from({ length: 200 }, (_, index) => ({
      pnode_id: 700_000 + index,
      pnode_name: `BUS ${index}`,
      pnode_subtype: 'GEN',
    }));
    const market = openPjm(NOON, {
      site: ({ pathname }) => {
        const items = pathname.endsWith('pnode') ? places : [];
        return Response.json({ items, totalRows: items.length });
      },
    });
    await market.call((module, call) =>
      module.prices(
        places.map(({ pnode_name }) => pnode_name),
        'day_ahead',
        daysOf('2026-12-01', '2026-12-20'),
        call,
      ),
    );
    // Ten days of 200 places are 48,000 rows, and 50,000 fit.
    expect(askedFor(market).map((text) => text.split(' ').slice(0, 6).join(' '))).toEqual([
      'pnode',
      'da_hrl_lmps 12/01/2026 05:00 to 12/11/2026 04:59',
      'da_hrl_lmps 12/11/2026 05:00 to 12/21/2026 04:59',
    ]);
  });
});

describe('what a call may spend', () => {
  it('ends at the row ceiling, and the next call gives the rest', async () => {
    const market = openPjm(NOON);
    const changes = { rowsPerSeries: 40 };
    const first = await readPrices(market, daysOf('2026-12-22', '2026-12-23'), { changes });
    expect(gapsOf(first)).toEqual(['row_ceiling 2026-12-23T21:00Z..2026-12-24T05:00Z']);
    const rest = await readPrices(market, range('2026-12-23T21:00Z', '2026-12-24T05:00Z'));
    expect([...rowsOf(first), ...rowsOf(rest)]).toEqual(
      pricesIn('2026-12-22T05:00Z', '2026-12-24T05:00Z', HOUR),
    );
  });

  it("leaves room for today's 5-minute prices", async () => {
    const market = openPjm(NOON);
    const changes = { rowsPerSeries: 288 + 24 };
    const series = await readPrices(market, daysOf('2026-12-22', '2026-12-24'), { changes });
    expect(gapsOf(series)).toEqual(['row_ceiling 2026-12-23T05:00Z..2026-12-25T05:00Z']);
  });

  it("starts no read that wouldn't end in time", async () => {
    const market = openPjm(NOON);
    const changes = { remainingMs: () => 2_900 };
    expect(gapsOf(await readPrices(market, YESTERDAY, { changes }))).toEqual([
      'time_budget 2026-12-23T05:00Z..2026-12-24T05:00Z',
    ]);
    expect(askedFor(market)).toEqual([]);
  });

  const reads: Record<string, (module: OperatorModule, call: CallScope) => Promise<unknown>> = {
    'the latest price': (module, call) =>
      Promise.resolve(module.prices(['COMED'], 'real_time', LATEST, call)),
    'a month of prices': (module, call) =>
      Promise.resolve(
        module.prices(['COMED'], 'day_ahead', daysOf('2026-11-01', '2026-11-30') as Window, call),
      ),
    'the list of places': (module, call) => Promise.resolve(module.locations(call)),
  };

  it.each(Object.entries(reads))("ends %s with the caller's own reason", async (_, read) => {
    const reason = new Error('The user pressed stop.');
    const market = openPjm(NOON, {
      site: (_url, request) => {
        caller.leave(reason);
        return silence(request);
      },
    });
    const caller = startCall();
    expect(await rejection(settle(read(market.module, caller.call)))).toBe(reason);
  });
});

describe('what was read', () => {
  it('is kept: places for a day, new prices for 5 minutes, and old ones for a day', async () => {
    const market = openPjm(NOON);
    const read = async (date: string) => {
      await readPrices(market, dayOf(date));
      return askedFor(market).map((text) => text.split(' ')[0]);
    };
    expect(await read('2026-12-23')).toEqual(['pnode', 'rt_hrl_lmps']);
    expect(await read('2026-11-10')).toEqual(['rt_hrl_lmps']);
    await wait(240);
    expect(await read('2026-12-23')).toEqual([]);
    await wait(120);
    expect(await read('2026-12-23')).toEqual(['rt_hrl_lmps']);
    expect(await read('2026-11-10')).toEqual([]);
    await wait(23 * 3600);
    expect(await read('2026-11-10')).toEqual([]);
    await wait(2 * 3600);
    expect(await read('2026-11-10')).toEqual(['pnode', 'rt_hrl_lmps']);
  });
});

it('has prices alone, on Eastern clocks', () => {
  const { module } = openPjm(NOON);
  const region = { authority: 'PJM', key: 'PJM' };
  expect([module.id, module.timeZone]).toEqual(['PJM', 'America/New_York']);
  expect(module.coverage('load', region, utc(NOON))).toBeUndefined();
  expect(module.coverage('generation', region, utc(NOON))).toBeUndefined();
});
