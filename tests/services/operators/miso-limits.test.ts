/**
 * @fileoverview How far one call to MISO gets: its one request a minute for each link of the data API,
 * the time and the rows a call may spend, and the replies it needn't ask for again.
 * @module tests/services/operators/miso-limits
 */

import { describe, expect, it } from 'vitest';
import type {
  CallScope,
  Interval,
  MarketType,
  OperatorModule,
  Series,
  Window,
} from '@/services/grid/types.js';
import { createMiso } from '@/services/operators/miso.js';
import { restoreClockAfterEach, startCall, utc } from '../../helpers/clock.js';
import {
  after,
  gapsOf,
  isoMinute,
  LATEST,
  type Market,
  openMarket,
  range,
  rowsOf,
  settle,
} from '../../helpers/market.js';
import {
  askedFor,
  datesOf,
  dayOf,
  daysOf,
  demandAt,
  FIVE_MIN,
  fuelMix,
  HOUR,
  instants,
  openMiso,
  POSTED,
  pricesIn,
  readGeneration,
  readLoad,
  readPrices,
  replyOf,
  sentJson,
  TURNS,
} from '../../helpers/miso.js';
import { fileName } from '../../helpers/nyiso.js';
import { rejection, silence } from '../../helpers/upstream.js';

restoreClockAfterEach();

/** Thursday 2026-12-24, 12:02 on MISO's clock. */
const NOON = '2026-12-24T17:02Z';
const TODAY = dayOf('2026-12-24');

const wait = (minutes: number) =>
  settle(new Promise((resolve) => setTimeout(resolve, minutes * 60_000)));

/** MISO, with every reply taking this long. */
const openSlowly = (ms: number): Market =>
  openMarket(
    createMiso,
    NOON,
    async (url, request) => after(ms, await replyOf(fileName(url), POSTED)(request), request),
    TURNS,
  );

const isStop = (reason: string): boolean => reason === 'time_budget' || reason === 'row_ceiling';

/** Asks for a window, and again from where the reading stopped until it stops no more. */
async function readOn<Row extends Interval>(
  [start, end]: readonly [string, string],
  read: (window: Window) => Promise<Series<Row>>,
): Promise<{ gaps: string[]; rows: Row[] }[]> {
  const calls: { gaps: string[]; rows: Row[] }[] = [];
  for (let from: string | undefined = start; from && calls.length < 9; ) {
    const series = await read(range(from, end));
    calls.push({ gaps: gapsOf(series), rows: rowsOf(series) });
    const stop = series.gaps.find(({ reason }) => isStop(reason));
    from = stop && isoMinute(stop.startMs);
  }
  return calls;
}

describe('one request a minute for each link', () => {
  const readBoth = (market: Market, window: Window) =>
    market.call((module, call) =>
      module.prices(['MINN.HUB', 'ZION.LONE'], 'real_time', window, call),
    );

  it('leaves a node that the last reply was not read for to a later call', async () => {
    const market = openMiso(NOON);
    await readPrices(market, TODAY);
    expect(askedFor(market)).toEqual(['Rolling']);
    const found = await readBoth(market, daysOf('2026-12-22', '2026-12-24'));
    expect(askedFor(market)).not.toContain('Rolling');
    // The hubs are kept from every reply, whoever asked for it.
    const [hub, node] = [found.get('MINN.HUB'), found.get('ZION.LONE')];
    expect(hub && rowsOf(hub)).toEqual([
      ...pricesIn('2026-12-22T05:00Z', '2026-12-23T05:00Z', HOUR),
      ...pricesIn('2026-12-24T05:00Z', '2026-12-24T17:00Z', FIVE_MIN),
    ]);
    // Its hourly prices are there all the same.
    expect(node && rowsOf(node)).toEqual(
      pricesIn('2026-12-22T05:00Z', '2026-12-23T05:00Z', HOUR, 'ZION.LONE'),
    );
    const stop = node?.gaps.at(-1);
    expect(stop).toMatchObject({
      reason: 'time_budget',
      startMs: utc('2026-12-24T05:00Z'),
      endMs: utc('2026-12-25T05:00Z'),
    });
    expect(stop?.retryAfterSec).toBeGreaterThan(40);
    expect(stop?.retryAfterSec).toBeLessThanOrEqual(60);

    await wait((stop?.retryAfterSec ?? 0) / 60);
    const later = (await readBoth(market, TODAY)).get('ZION.LONE');
    expect(later && rowsOf(later)[0]).toMatchObject({ startMs: utc('2026-12-24T05:00Z') });
    expect(askedFor(market)).toEqual(['Rolling']);
  });

  it('is waited for when the call has the time', async () => {
    const market = openMiso(NOON);
    await readPrices(market, TODAY);
    await wait(0.5);
    const before = Date.now();
    const series = await readPrices(market, TODAY, { node: 'ZION.LONE' });
    expect(rowsOf(series)).toEqual(
      pricesIn('2026-12-24T05:00Z', '2026-12-24T17:00Z', FIVE_MIN, 'ZION.LONE'),
    );
    // The minute began with the first call.
    expect(utc(NOON) + 60_000 - before).toBeGreaterThan(20_000);
    expect(Date.now()).toBeGreaterThanOrEqual(utc(NOON) + 60_000);
    expect(askedFor(market)).toEqual(['Rolling', 'Rolling']);
  });

  it('is counted for each link by itself', async () => {
    const market = openMiso(NOON);
    const answers = [
      await readPrices(market, TODAY),
      await readPrices(market, LATEST, { node: 'ZION.LONE' }),
      await readLoad(market, LATEST),
      await readGeneration(market, daysOf('2026-12-23', '2026-12-24')),
    ];
    for (const series of answers) {
      expect(rowsOf<Interval>(series)).not.toEqual([]);
      expect(series.gaps.filter(({ reason }) => isStop(reason))).toEqual([]);
    }
    expect(askedFor(market).toSorted()).toEqual([
      'Current',
      'GetLmpConsolidatedTable',
      'RealTimeTotalLoad',
      'Rolling',
      'Today',
      'Yesterday',
    ]);
    expect(Date.now() - utc(NOON)).toBeLessThan(60_000);
  });

  it('is enough for the latest prices, demand, and generation, each kept for that minute', async () => {
    const market = openMiso(NOON);
    const readAll = async () => {
      await readPrices(market, LATEST);
      await readPrices(market, LATEST, { node: 'TEXAS.HUB', type: 'day_ahead' });
      const demand = await readLoad(market, LATEST);
      await readGeneration(market, LATEST);
      return rowsOf(demand);
    };
    const links = ['GetLmpConsolidatedTable', 'RealTimeTotalLoad', 'Today'];
    await readAll();
    expect(askedFor(market)).toEqual(links);
    await wait(0.9);
    await readAll();
    expect(askedFor(market)).toEqual([]);
    await wait(4.1);
    expect(await readAll()).toMatchObject([
      { startMs: utc('2026-12-24T17:00Z'), demandMw: demandAt(utc('2026-12-24T17:00Z')) },
    ]);
    expect(askedFor(market)).toEqual(links);
  });

  it('serves every caller who asks at the same time', async () => {
    const market = openMiso(NOON);
    const ask = (node: string) =>
      market.module.prices([node], 'real_time', TODAY, startCall().call);
    const found = await settle(Promise.all(['MINN.HUB', 'TEXAS.HUB', 'MINN.HUB'].map(ask)), TURNS);
    expect(found.map((series) => series.values().next().value?.segments[0]?.rows.length)).toEqual([
      144, 144, 144,
    ]);
    expect(askedFor(market)).toEqual(['Rolling']);
  });
});

describe('a call that runs out of time', () => {
  it('ends at a whole day, and the next call gives the rest', async () => {
    // Four files at a time, 14 seconds each: three rounds fit in 45 seconds.
    const market = openSlowly(14_000);
    const window = ['2026-11-25T05:00Z', '2026-12-15T05:00Z'] as const;
    const calls = await readOn(window, (part) => readPrices(market, part));
    expect(calls.map(({ gaps }) => gaps)).toEqual([
      ['time_budget 2026-12-07T05:00Z..2026-12-15T05:00Z'],
      [],
    ]);
    expect(calls.flatMap(({ rows }) => rows)).toEqual(pricesIn(...window, HOUR));
  });

  it('ends at a whole month where months are zipped', async () => {
    const market = openSlowly(14_000);
    const window = ['2021-05-10T05:00Z', '2022-07-10T05:00Z'] as const;
    const calls = await readOn(window, (part) => readPrices(market, part));
    expect(calls.map(({ gaps }) => gaps)).toEqual([
      ['time_budget 2022-05-01T05:00Z..2022-07-10T05:00Z'],
      [],
    ]);
    expect(calls.flatMap(({ rows }) => rows)).toEqual(pricesIn(...window, HOUR));
  });

  it("doesn't start a read that wouldn't end in time", async () => {
    const market = openMiso(NOON);
    const late = (ms: number) => ({ changes: { remainingMs: () => ms } });
    // A daily file takes a second, and a month or today's prices take three.
    const daily = await readPrices(market, dayOf('2026-12-18'), late(900));
    expect(gapsOf(daily)).toEqual(['time_budget 2026-12-18T05:00Z..2026-12-19T05:00Z']);
    const zipped = await readPrices(market, dayOf('2021-02-15'), late(2_900));
    expect(gapsOf(zipped)).toEqual(['time_budget 2021-02-15T05:00Z..2021-02-16T05:00Z']);
    const today = await readPrices(market, TODAY, late(2_900));
    expect(gapsOf(today)).toEqual(['time_budget 2026-12-24T05:00Z..2026-12-25T05:00Z']);
    expect(askedFor(market)).toEqual([]);
  });
});

describe('a call that reaches its row ceiling', () => {
  it.each(['real_time', 'day_ahead'] as const)(
    'stops there, and the next one gives the rest: %s',
    async (type: MarketType) => {
      const market = openMiso(NOON);
      const window = ['2026-12-11T05:00Z', '2026-12-18T05:00Z'] as const;
      const share = { type, changes: { rowsPerSeries: 100 } };
      const calls = await readOn(window, (part) => readPrices(market, part, share));
      expect(calls.map(({ gaps }) => gaps)).toEqual([
        ['row_ceiling 2026-12-15T09:00Z..2026-12-18T05:00Z'],
        [],
      ]);
      expect(calls.flatMap(({ rows }) => rows)).toEqual(
        pricesIn(...window, HOUR, 'MINN.HUB', type),
      );
    },
  );

  it("leaves room for today's 5-minute prices", async () => {
    const market = openMiso(NOON);
    const window = ['2026-12-19T05:00Z', '2026-12-25T05:00Z'] as const;
    // 288 rows of today, and 48 hours.
    const share = { changes: { rowsPerSeries: 336 } };
    const calls = await readOn(window, (part) => readPrices(market, part, share));
    expect(calls.map(({ rows }) => rows.length)).toEqual([48, 48, 144]);
    expect(calls.flatMap(({ rows }) => rows)).toEqual([
      ...pricesIn('2026-12-19T05:00Z', '2026-12-23T05:00Z', HOUR),
      ...pricesIn('2026-12-24T05:00Z', '2026-12-24T17:00Z', FIVE_MIN),
    ]);
  });
});

describe('a caller who leaves', () => {
  const region = { authority: 'MISO', key: 'MISO' };
  const reads: Record<string, (module: OperatorModule, call: CallScope) => Promise<unknown>> = {
    'the latest price': (module, call) =>
      Promise.resolve(module.prices(['MINN.HUB'], 'real_time', LATEST, call)),
    "today's prices": (module, call) =>
      Promise.resolve(module.prices(['MINN.HUB'], 'real_time', TODAY, call)),
    'three weeks of prices': (module, call) =>
      Promise.resolve(
        module.prices(['MINN.HUB'], 'real_time', daysOf('2026-12-01', '2026-12-21'), call),
      ),
    'a zipped month': (module, call) =>
      Promise.resolve(module.prices(['MINN.HUB'], 'day_ahead', dayOf('2021-02-15'), call)),
    'the latest demand': (module, call) => Promise.resolve(module.load?.(region, LATEST, call)),
    'the latest generation': (module, call) =>
      Promise.resolve(module.generation?.(region, LATEST, call)),
    'the list of locations': (module, call) => Promise.resolve(module.locations(call)),
  };

  it.each(Object.entries(reads))("ends %s with the caller's own reason", async (_, read) => {
    const reason = new Error('The user pressed stop.');
    const market = openMarket(createMiso, NOON, (_url, request) => {
      caller.leave(reason);
      return silence(request);
    });
    const caller = startCall();
    expect(await rejection(settle(read(market.module, caller.call)))).toBe(reason);
  });
});

it('has four files under way at most', async () => {
  let active = 0;
  let most = 0;
  const market = openMarket(
    createMiso,
    NOON,
    async (url, request) => {
      active += 1;
      most = Math.max(most, active);
      const reply = await after(100, await replyOf(fileName(url), POSTED)(request), request);
      active -= 1;
      return reply;
    },
    TURNS,
  );
  const series = await readPrices(market, daysOf('2026-12-01', '2026-12-18'));
  expect(rowsOf(series)).toHaveLength(18 * 24);
  expect(most).toBe(4);
});

describe('a file that was read', () => {
  it('is kept: final prices for a week, and preliminary ones for 5 minutes', async () => {
    const market = openMiso(NOON);
    const window = ['2026-12-18', '2026-12-22'] as const;
    const read = async () => {
      await readPrices(market, daysOf(...window));
      return askedFor(market)
        .filter((name) => /^202612(18|22)/.test(name))
        .toSorted();
    };
    const preliminary = ['20261222_rt_lmp_final.csv', '20261222_rt_lmp_prelim.csv'];
    expect(await read()).toEqual(['20261218_rt_lmp_final.csv', ...preliminary]);
    await wait(4);
    expect(await read()).toEqual([]);
    await wait(2);
    // The final prices may have come by now.
    expect(await read()).toEqual(preliminary);
    await wait(6.9 * 24 * 60);
    expect(await read()).toEqual(preliminary);
    await wait(0.2 * 24 * 60);
    expect(await read()).toEqual(['20261218_rt_lmp_final.csv', ...preliminary]);
  });

  it('gives way to the final prices once they are there', async () => {
    const posted = { ...POSTED };
    const market = openMiso(NOON, {}, posted);
    const window = dayOf('2026-12-22');
    expect((await readPrices(market, window)).segments[0]?.revision).toBe('preliminary');
    posted.final = '2026-12-22';
    await wait(6);
    const { segments } = await readPrices(market, window);
    expect(segments.map(({ revision, rows }) => [revision, rows.length])).toEqual([['final', 24]]);
  });

  it("is kept for a week when it is a month's zip, with all its days", async () => {
    const market = openMiso(NOON);
    await readPrices(market, dayOf('2021-02-15'));
    await wait(6 * 24 * 60);
    const series = await readPrices(market, daysOf('2021-02-01', '2021-02-28'));
    expect(rowsOf(series)).toHaveLength(datesOf('2021-02').length * 24);
    expect(askedFor(market)).toEqual(['202102_rt_lmp_final_csv.zip']);
  });

  it('holds the hubs, and is read again for another node without losing what it had', async () => {
    const market = openMiso(NOON);
    const window = dayOf('2026-12-18');
    const read = async (node: string) => {
      const series = await readPrices(market, window, { node });
      expect(rowsOf(series)).toEqual(
        pricesIn('2026-12-18T05:00Z', '2026-12-19T05:00Z', HOUR, node),
      );
      return askedFor(market).length;
    };
    expect(await read('AECI')).toBe(1);
    expect(await read('MINN.HUB')).toBe(0);
    expect(await read('ZION.LONE')).toBe(1);
    expect(await read('AECI')).toBe(0);
  });

  it("keeps today's prices of every node it was read for", async () => {
    const market = openMiso(NOON);
    const read = async (node: string) => {
      expect(rowsOf(await readPrices(market, TODAY, { node })).length).toBeGreaterThanOrEqual(144);
      return askedFor(market);
    };
    expect(await read('AECI')).toEqual(['Rolling']);
    await wait(1.1);
    expect(await read('ZION.LONE')).toEqual(['Rolling']);
    expect(await read('AECI')).toEqual([]);
  });

  it('is asked for once more after 5 minutes when it was not there', async () => {
    const posted = { ...POSTED };
    const market = openMiso(NOON, {}, posted);
    const window = dayOf('2026-12-23');
    const read = async () => rowsOf(await readPrices(market, window)).length;
    expect(await read()).toBe(0);
    posted.preliminary = '2026-12-23';
    await wait(4);
    expect(await read()).toBe(0);
    await wait(2);
    expect(await read()).toBe(24);
    expect(askedFor(market)).toEqual(['20261223_rt_lmp_prelim.csv', '20261223_rt_lmp_prelim.csv']);
  });

  it("is kept for 5 minutes when it has today's prices", async () => {
    const market = openMiso(NOON);
    await readPrices(market, TODAY);
    await wait(4);
    await readPrices(market, TODAY);
    expect(askedFor(market)).toEqual(['Rolling']);
    await wait(2);
    expect(rowsOf(await readPrices(market, TODAY)).at(-1)?.startMs).toBe(utc('2026-12-24T17:00Z'));
    expect(askedFor(market)).toEqual(['Rolling']);
  });

  it("is kept for a day when it has yesterday's generation, and for a minute until it has", async () => {
    const market = openMiso(NOON);
    const yesterday = dayOf('2026-12-23');
    await readGeneration(market, yesterday);
    await wait(10 * 60);
    await readGeneration(market, yesterday);
    expect(askedFor(market)).toEqual(['Yesterday']);

    // Just after midnight, the reply for yesterday can still be the one for the day before.
    const midnight = utc('2026-12-24T05:00Z');
    const early = openMiso('2026-12-24T05:02Z', {
      Yesterday: (request) => {
        const endMs = Date.now() < midnight + 4 * 60_000 ? midnight - 24 * HOUR : midnight;
        return sentJson(fuelMix(instants(endMs - 24 * HOUR, endMs, FIVE_MIN)))(request);
      },
    });
    expect(rowsOf(await readGeneration(early, yesterday))).toEqual([]);
    await wait(3);
    expect(rowsOf(await readGeneration(early, yesterday))).toHaveLength(288);
  });

  it('is kept for a day when it is the list of locations', async () => {
    const market = openMiso(NOON);
    const list = () => market.call((module, call) => module.locations(call));
    await list();
    await wait(10 * 60);
    await list();
    expect(askedFor(market)).toEqual(['20261224_da_expost_lmp.csv']);
  });
});
