/**
 * @fileoverview How far one call to ISO New England gets: the time and the rows it may spend, the
 * files it has under way at once, and those it needn't ask for again.
 * @module tests/services/operators/isone-limits
 */

import { describe, expect, it } from 'vitest';
import type {
  CallScope,
  MarketType,
  OperatorModule,
  PriceRow,
  Series,
  Window,
} from '@/services/grid/types.js';
import { createIsone } from '@/services/operators/isone.js';
import { restoreClockAfterEach, startCall } from '../../helpers/clock.js';
import {
  dayOf,
  daysOf,
  HUB,
  openIsone,
  POSTED,
  pricesIn,
  readPrices,
  siteWith,
} from '../../helpers/isone.js';
import {
  after,
  gapsOf,
  isoMinute,
  LATEST,
  openMarket,
  range,
  rowsOf,
  settle,
} from '../../helpers/market.js';
import { askedFiles } from '../../helpers/nyiso.js';
import { rejection, silence } from '../../helpers/upstream.js';

restoreClockAfterEach();

/** Thursday 2026-12-24, 12:30 in Boston. */
const NOON = '2026-12-24T17:30Z';

const wait = (minutes: number) =>
  settle(new Promise((resolve) => setTimeout(resolve, minutes * 60_000)));

/** Asks for a window, and again from where the reading stopped until nothing is left. */
async function readOn(
  [start, end]: readonly [string, string],
  read: (window: Window) => Promise<Series<PriceRow>>,
): Promise<{ gaps: string[]; rows: PriceRow[] }[]> {
  const calls: { gaps: string[]; rows: PriceRow[] }[] = [];
  for (let from: string | undefined = start; from && calls.length < 9; ) {
    const series = await read(range(from, end));
    calls.push({ gaps: gapsOf(series), rows: rowsOf(series) });
    const stop = series.gaps.at(-1);
    from = stop && isoMinute(stop.startMs);
  }
  return calls;
}

describe('a call that runs out of time', () => {
  it.each(['real_time', 'day_ahead'] as const)(
    'ends at a whole day, and the next one gives the rest: %s',
    async (type: MarketType) => {
      // Three files at a time, 14 seconds each: three rounds fit in 45 seconds.
      const site = siteWith();
      const market = openMarket(createIsone, NOON, async (url, request) =>
        after(14_000, await site(url, request), request),
      );
      // With the hour that comes twice on the first day.
      const window = ['2026-11-01T04:00Z', '2026-11-15T05:00Z'] as const;
      const calls = await readOn(window, (part) => readPrices(market, part, { type }));
      expect(calls.map(({ gaps }) => gaps)).toEqual([
        ['time_budget 2026-11-10T05:00Z..2026-11-15T05:00Z'],
        [],
      ]);
      expect(calls.flatMap(({ rows }) => rows)).toEqual(pricesIn(...window, HUB, type));
    },
  );

  it("doesn't start a read that wouldn't end in time", async () => {
    const market = openIsone(NOON);
    const changes = { remainingMs: () => 900 };
    const series = await readPrices(market, dayOf('2026-12-21'), { changes });
    expect(gapsOf(series)).toEqual(['time_budget 2026-12-21T05:00Z..2026-12-22T05:00Z']);
    const latest = await readPrices(market, LATEST, { changes });
    expect(gapsOf(latest)).toEqual(['time_budget 2026-12-24T17:00Z..2026-12-24T18:00Z']);
    expect(askedFiles(market)).toEqual([]);
  });
});

it('stops at the row ceiling, and the next call gives the rest', async () => {
  const market = openIsone(NOON);
  const window = ['2026-10-31T04:00Z', '2026-11-04T05:00Z'] as const;
  const changes = { rowsPerSeries: 40 };
  const calls = await readOn(window, (part) => readPrices(market, part, { changes }));
  expect(calls.map(({ gaps }) => gaps)).toEqual([
    ['row_ceiling 2026-11-01T20:00Z..2026-11-04T05:00Z'],
    ['row_ceiling 2026-11-03T12:00Z..2026-11-04T05:00Z'],
    [],
  ]);
  expect(calls.flatMap(({ rows }) => rows)).toEqual(pricesIn(...window));
});

describe('a caller who leaves', () => {
  const reads: Record<string, (module: OperatorModule, call: CallScope) => Promise<unknown>> = {
    'the latest price': (module, call) =>
      Promise.resolve(module.prices([HUB], 'real_time', LATEST, call)),
    'three weeks of prices': (module, call) =>
      Promise.resolve(module.prices([HUB], 'real_time', daysOf('2026-12-01', '2026-12-21'), call)),
    'the list of locations': (module, call) => Promise.resolve(module.locations(call)),
  };

  it.each(Object.entries(reads))("ends %s with the caller's own reason", async (_, read) => {
    const reason = new Error('The user pressed stop.');
    const market = openMarket(createIsone, NOON, (_url, request) => {
      caller.leave(reason);
      return silence(request);
    });
    const caller = startCall();
    expect(await rejection(settle(read(market.module, caller.call)))).toBe(reason);
  });
});

it('has three requests under way at most', async () => {
  let active = 0;
  let most = 0;
  const site = siteWith();
  const market = openMarket(createIsone, NOON, async (url, request) => {
    active += 1;
    most = Math.max(most, active);
    const reply = await after(100, await site(url, request), request);
    active -= 1;
    return reply;
  });
  const series = await readPrices(market, daysOf('2026-12-01', '2026-12-10'));
  expect(rowsOf(series)).toHaveLength(240);
  expect(most).toBe(3);
});

describe('a file that was read', () => {
  it('is kept: a final one for a week, and a preliminary one for 5 minutes', async () => {
    const market = openIsone(NOON);
    const read = async () => {
      await readPrices(market, daysOf('2026-12-21', '2026-12-22'));
      return askedFiles(market).toSorted();
    };
    const preliminary = ['lmp_rt_final_20261222.csv', 'lmp_rt_prelim_20261222.csv'];
    expect(await read()).toEqual(['lmp_rt_final_20261221.csv', ...preliminary]);
    await wait(4);
    expect(await read()).toEqual([]);
    await wait(2);
    expect(await read()).toEqual(preliminary);
    await wait(6.9 * 24 * 60);
    expect(await read()).toEqual(preliminary);
    await wait(0.2 * 24 * 60);
    expect(await read()).toEqual(['lmp_rt_final_20261221.csv', ...preliminary]);
  });

  it('gives way to the final one once that is there', async () => {
    const posted = { ...POSTED };
    const market = openIsone(NOON, {}, posted);
    const window = dayOf('2026-12-22');
    expect((await readPrices(market, window)).segments[0]?.revision).toBe('preliminary');
    posted.final = '2026-12-22';
    await wait(6);
    const { segments } = await readPrices(market, window);
    expect(segments.map(({ revision, rows }) => [revision, rows.length])).toEqual([['final', 24]]);
  });

  it('is kept for a week when it is day-ahead', async () => {
    const market = openIsone(NOON);
    const read = async () => {
      await readPrices(market, dayOf('2026-12-24'), { type: 'day_ahead' });
      return askedFiles(market).length;
    };
    expect(await read()).toBe(1);
    await wait(6.9 * 24 * 60);
    expect(await read()).toBe(0);
  });

  it('holds the hub and the zones, and is read again for another place without losing any', async () => {
    const market = openIsone(NOON);
    const read = async (node: 'UN.FRNKLNSQ13.810CC' | '.Z.MAINE' | 'LD.JEPSON  69  ') => {
      const series = await readPrices(market, dayOf('2026-12-21'), { node });
      expect(rowsOf(series)).toEqual(pricesIn('2026-12-21T05:00Z', '2026-12-22T05:00Z', node));
      return askedFiles(market).length;
    };
    expect(await read('UN.FRNKLNSQ13.810CC')).toBe(1);
    expect(await read('.Z.MAINE')).toBe(0);
    expect(await read('LD.JEPSON  69  ')).toBe(1);
    expect(await read('UN.FRNKLNSQ13.810CC')).toBe(0);
  });

  it('is asked for once more after 5 minutes when it was not there', async () => {
    const posted = { ...POSTED };
    const market = openIsone('2026-12-24T18:08Z', {}, posted);
    const read = async () =>
      rowsOf(await readPrices(market, dayOf('2026-12-25'), { type: 'day_ahead' })).length;
    expect(await read()).toBe(0);
    posted.dayahead = '2026-12-25';
    await wait(4);
    expect(await read()).toBe(0);
    await wait(2);
    expect(await read()).toBe(24);
    expect(askedFiles(market)).toHaveLength(2);
  });

  it('is kept for a day when it is the list of locations', async () => {
    const market = openIsone(NOON);
    const list = () => market.call((module, call) => module.locations(call));
    await list();
    await wait(9 * 60);
    await list();
    expect(askedFiles(market)).toEqual(['WW_DALMP_ISO_20261224.csv']);
  });
});
