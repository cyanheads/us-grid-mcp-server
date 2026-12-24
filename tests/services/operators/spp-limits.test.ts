/**
 * @fileoverview What SPP's reads do when time, rows, or the caller run out, and when replies to reads
 * that go side by side come back in any order.
 * @module tests/services/operators/spp-limits
 */

import { describe, expect, it } from 'vitest';
import type {
  CallScope,
  Interval,
  OperatorModule,
  Series,
  Span,
  Window,
} from '@/services/grid/types.js';
import { restoreClockAfterEach, startCall, utc } from '../../helpers/clock.js';
import {
  gapsOf,
  isoMinute,
  range,
  rowsOf,
  after as sendAfter,
  settle,
  startsOf,
  steps,
} from '../../helpers/market.js';
import {
  DAY_AHEAD,
  demandAt,
  FIVE_MIN,
  forecastAt,
  fuelsAt,
  HOUR,
  instants,
  MIX,
  openSpp,
  type Portal,
  priceRow,
  REAL_TIME,
  realTimeDay,
  realTimeFile,
} from '../../helpers/spp-portal.js';
import { rejection } from '../../helpers/upstream.js';

restoreClockAfterEach();

const NOW = '2026-12-24T05:02:30Z';
const NORTH = 'SPPNORTH_HUB';
const SPP = { authority: 'SWPP', key: 'SWPP' };
const NOTHING: Series<Interval> = { gaps: [], segments: [] };

type Ask = (module: OperatorModule, call: CallScope, window: Window) => Promise<Series<Interval>>;

const dayAhead: Ask = async (module, call, window) =>
  (await module.prices([NORTH], 'day_ahead', window, call)).get(NORTH) ?? NOTHING;
const realTime: Ask = async (module, call, window) =>
  (await module.prices([NORTH], 'real_time', window, call)).get(NORTH) ?? NOTHING;
const generation: Ask = async (module, call, window) =>
  (await module.generation?.(SPP, window, call)) ?? NOTHING;
const load: Ask = async (module, call, window) =>
  (await module.load?.(SPP, window, call)) ?? NOTHING;
const renewables: Ask = async (module, call, window) =>
  (await module.renewableForecast?.(SPP, window, call)) ?? NOTHING;

/** Makes every reply for files under `share` take a while. */
function slow(portal: Portal, share: string, delayOf: (count: number) => number): void {
  const { site } = portal;
  let count = 0;
  portal.site = async (url, request) => {
    const reply = await site(url, request);
    if (!url.pathname.endsWith(share)) return reply;
    return sendAfter(delayOf(count++), reply, request);
  };
}

const priceTruth = (start: string, end: string, lengthMs: number) =>
  instants(utc(start), utc(end), lengthMs).map((ms) => priceRow(ms, lengthMs));
const mixTruth = (start: string, end: string) =>
  instants(utc(start), utc(end), FIVE_MIN).map((startMs) => ({
    startMs,
    lengthSec: 300,
    mw: fuelsAt(startMs),
  }));

const CASES: [
  name: string,
  ask: Ask,
  share: string,
  delayMs: number,
  window: [string, string],
  truth: () => object[],
][] = [
  [
    'day-ahead days',
    dayAhead,
    DAY_AHEAD,
    7_000,
    ['2026-10-01T05:00Z', '2026-12-01T06:00Z'],
    () => priceTruth('2026-10-01T05:00Z', '2026-12-01T06:00Z', HOUR),
  ],
  [
    'real-time days',
    realTime,
    REAL_TIME,
    12_000,
    ['2026-12-10T06:00Z', '2026-12-14T06:00Z'],
    () => priceTruth('2026-12-10T06:00Z', '2026-12-14T06:00Z', FIVE_MIN),
  ],
  [
    'months of generation',
    generation,
    MIX,
    15_000,
    ['2021-01-01T06:00Z', '2021-08-01T05:00Z'],
    () => mixTruth('2021-01-01T06:00Z', '2021-08-01T05:00Z'),
  ],
];

/** Writing and reading some 100 MB of files takes real time on a busy machine. */
const HEAVY = { timeout: 30_000 };

describe('a window that takes longer than a call has', HEAVY, () => {
  it.each(CASES)(
    'ends early for %s, and the next call has exactly the rest',
    async (_, ask, share, delayMs, [start, end], truth) => {
      const portal = openSpp(NOW);
      slow(portal, share, () => delayMs);
      const window = { startMs: utc(start), endMs: utc(end) };
      const read = (span: Span) =>
        portal.call((module, call) => ask(module, call, { kind: 'range', ...span }));

      const startedMs = Date.now();
      const first = await read(window);
      expect(Date.now() - startedMs).toBeLessThanOrEqual(45_000);
      const stopMs = first.gaps[0]?.startMs ?? 0;
      expect(gapsOf(first)).toEqual([`time_budget ${isoMinute(stopMs)}..${end}`]);
      expect(rowsOf(first).length).toBeGreaterThan(0);

      const parts = [first];
      for (let fromMs = stopMs; fromMs < window.endMs && parts.length < 5; ) {
        const next = await read({ startMs: fromMs, endMs: window.endMs });
        expect(rowsOf(next).length).toBeGreaterThan(0);
        parts.push(next);
        fromMs = next.gaps[0]?.startMs ?? window.endMs;
      }
      expect(parts.at(-1)?.gaps).toEqual([]);
      expect(parts.flatMap((part) => rowsOf(part))).toEqual(truth());
    },
  );

  it('gets further when the same call is made again', async () => {
    const portal = openSpp(NOW);
    slow(portal, DAY_AHEAD, () => 7_000);
    const window = range('2026-10-01T05:00Z', '2026-12-01T06:00Z');
    const first = await portal.call((module, call) => dayAhead(module, call, window));
    const second = await portal.call((module, call) => dayAhead(module, call, window));
    expect(rowsOf(second).length).toBeGreaterThan(rowsOf(first).length);
    expect(gapsOf(second)).toEqual([]);
    expect(rowsOf(second)).toEqual(priceTruth('2026-10-01T05:00Z', '2026-12-01T06:00Z', HOUR));
  });

  it.each([
    ['day-ahead prices', dayAhead],
    ['real-time prices', realTime],
    ['generation', generation],
    ['demand', load],
    ['wind and solar forecasts', renewables],
  ])('starts nothing for %s with half a second left', async (_, ask) => {
    const portal = openSpp(NOW);
    const window = range('2026-12-10T06:00Z', '2026-12-12T06:00Z');
    const series = await portal.call((module, call) => ask(module, call, window), {
      remainingMs: () => 500,
    });
    expect(gapsOf(series)).toEqual(['time_budget 2026-12-10T06:00Z..2026-12-12T06:00Z']);
    expect(rowsOf(series)).toEqual([]);
    expect(portal.reads()).toEqual([]);
  });

  it('says that time ran out, and not that hours ahead have no forecast', async () => {
    const portal = openSpp(NOW);
    const window = range('2026-12-22T06:00Z', '2027-01-02T06:00Z');
    const series = await portal.call((module, call) => load(module, call, window), {
      remainingMs: () => 500,
    });
    expect(gapsOf(series)).toEqual(['time_budget 2026-12-22T06:00Z..2027-01-02T06:00Z']);
  });

  it('does not begin a full real-time day with less time than it takes', async () => {
    const portal = openSpp(NOW);
    const window = range('2026-12-10T06:00Z', '2026-12-11T06:00Z');
    const series = await portal.call((module, call) => realTime(module, call, window), {
      remainingMs: () => 14_000,
    });
    expect(gapsOf(series)).toEqual(['time_budget 2026-12-10T06:00Z..2026-12-11T06:00Z']);
    expect(portal.reads()).toEqual([`list ${REAL_TIME}/2026`]);
  });
});

describe('a series that reaches its share of the row ceiling', HEAVY, () => {
  it.each([
    ['day-ahead prices', dayAhead, 60, '2026-10-05T09:00Z'],
    ['generation', generation, 5, '2026-10-01T13:20Z'],
    ['demand', load, 5, '2026-10-01T13:20Z'],
  ] as const)('ends there for %s, and goes on from there', async (_, ask, minutes, stop) => {
    const portal = openSpp(NOW);
    const [start, end] = ['2026-10-01T05:00Z', '2026-10-06T05:00Z'];
    const first = await portal.call((module, call) => ask(module, call, range(start, end)), {
      rowsPerSeries: 100,
    });
    expect(gapsOf(first)).toEqual([`row_ceiling ${stop}..${end}`]);
    expect(startsOf(rowsOf(first))).toEqual(steps(start, stop, minutes));
    const rest = await portal.call((module, call) => ask(module, call, range(stop, end)));
    expect(gapsOf(rest)).toEqual([]);
    expect(startsOf(rowsOf(rest))).toEqual(steps(stop, end, minutes));
  });

  it('counts both forecasts of an hour', async () => {
    const portal = openSpp(NOW);
    const [start, end] = ['2026-12-24T06:00Z', '2026-12-28T06:00Z'];
    const series = await portal.call(
      (module, call) => renewables(module, call, range(start, end)),
      { rowsPerSeries: 20 },
    );
    expect(gapsOf(series)).toEqual([`row_ceiling 2026-12-24T16:00Z..${end}`]);
    expect(rowsOf(series).length).toBeLessThanOrEqual(20);
  });
});

describe('a caller who leaves', HEAVY, () => {
  it.each([
    ['day-ahead prices', dayAhead, ['2026-10-01T05:00Z', '2026-12-01T06:00Z']],
    ['a real-time day in ranges', realTime, ['2026-12-15T06:00Z', '2026-12-17T06:00Z']],
    ['interval files', realTime, ['2026-12-20T06:00Z', '2026-12-20T08:00Z']],
    ['generation', generation, ['2021-01-01T06:00Z', '2021-10-01T05:00Z']],
    ['demand', load, ['2026-12-20T06:00Z', '2026-12-24T08:00Z']],
    ['wind and solar forecasts', renewables, ['2026-12-10T06:00Z', '2026-12-24T08:00Z']],
  ] as const)(
    'gets their own reason back from %s, and nothing more is asked for',
    async (_, ask, [start, end]) => {
      const portal = openSpp(NOW);
      const { call, leave } = startCall();
      const reason = new Error('The user closed the window.');
      const { site } = portal;
      let count = 0;
      portal.site = async (url, request) => {
        const index = count++;
        const reply = await site(url, request);
        if (index === 1) setTimeout(() => leave(reason), 50);
        return index < 1 ? reply : sendAfter(1_000, reply, request);
      };
      const failure = rejection(ask(portal.module, call, range(start, end)));
      expect(await settle(failure)).toBe(reason);
      const asked = portal.reads().length;
      expect(asked).toBeLessThanOrEqual(9);
      // A minute later, still nothing.
      await settle(new Promise((resolve) => setTimeout(resolve, 60_000)));
      expect(portal.reads()).toEqual([]);
    },
  );
});

describe('reads that go side by side', HEAVY, () => {
  const ORDERS: [string, (count: number) => number][] = [
    ['in order', (count) => count + 1],
    ['last first', (count) => 500 - count],
    ['shuffled', (count) => ((count * 37) % 101) + 1],
  ];

  it.each(ORDERS)('give the same demand when their replies come %s', async (_, delayOf) => {
    const portal = openSpp(NOW);
    for (const share of [MIX, 'mtlf-vs-actual']) slow(portal, share, delayOf);
    const series = await portal.call((module, call) =>
      load(module, call, range('2026-12-19T06:00Z', '2026-12-23T20:00Z')),
    );
    expect(gapsOf(series)).toEqual([]);
    expect(rowsOf(series)).toEqual(
      instants(utc('2026-12-19T06:00Z'), utc('2026-12-23T20:00Z'), FIVE_MIN).map((startMs) => {
        const hourMs = Math.floor(startMs / HOUR) * HOUR;
        // Days start at 06:00. The forecast for one was made at 16:00 the day before.
        const dayMs = Math.floor((startMs - 6 * HOUR) / (24 * HOUR)) * 24 * HOUR;
        return {
          startMs,
          lengthSec: 300,
          demandMw: demandAt(startMs),
          dayAheadForecastMw: forecastAt(hourMs, dayMs - 8 * HOUR),
          ...(startMs >= utc('2026-12-23T04:00Z') && {
            latestForecastMw: forecastAt(hourMs, utc('2026-12-24T04:00Z')),
          }),
        };
      }),
    );
  });

  it.each(ORDERS)('give the same prices when interval files come %s', async (_, delayOf) => {
    const portal = openSpp(NOW);
    slow(portal, REAL_TIME, delayOf);
    const series = await portal.call((module, call) =>
      realTime(module, call, range('2026-12-20T06:00Z', '2026-12-20T08:00Z')),
    );
    expect(gapsOf(series)).toEqual([]);
    expect(rowsOf(series)).toEqual(priceTruth('2026-12-20T06:00Z', '2026-12-20T08:00Z', FIVE_MIN));
  });

  it('serve two calls for one day with one read', async () => {
    const file = realTimeFile('2026-12-15');
    const portal = openSpp(NOW, { [file]: realTimeDay('2026-12-15') });
    slow(portal, REAL_TIME, () => 500);
    const window = range('2026-12-15T06:00Z', '2026-12-16T06:00Z');
    const [one, two] = await settle(
      Promise.all([
        realTime(portal.module, startCall().call, window),
        realTime(portal.module, startCall().call, window),
      ]),
    );
    expect(rowsOf(one)).toEqual(priceTruth('2026-12-15T06:00Z', '2026-12-16T06:00Z', FIVE_MIN));
    expect(rowsOf(two)).toEqual(rowsOf(one));
    const reads = portal.reads();
    expect(new Set(reads).size).toBe(reads.length);
  });
});
