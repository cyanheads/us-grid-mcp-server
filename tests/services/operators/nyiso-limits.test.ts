/**
 * @fileoverview How far one call to NYISO gets: the time and the rows it may spend, the requests it has
 * under way at once, and the files it needn't ask for again.
 * @module tests/services/operators/nyiso-limits
 */

import { describe, expect, it } from 'vitest';
import type {
  CallScope,
  Interval,
  LoadRow,
  OperatorModule,
  Series,
  Window,
} from '@/services/grid/types.js';
import { createNyiso } from '@/services/operators/nyiso.js';
import { restoreClockAfterEach, startCall } from '../../helpers/clock.js';
import {
  after,
  gapsOf,
  isoMinute,
  LATEST,
  openMarket,
  range,
  rowsOf,
  settle,
  startsOf,
  steps,
} from '../../helpers/market.js';
import {
  type Answer,
  archiveOf,
  askedFiles,
  compact,
  datesFrom,
  dayAheadDay,
  dayOf,
  endsIn,
  forecastFile,
  loadFile,
  morningBefore,
  openNyiso,
  readLoad,
  readPrices,
  realTimeDay,
  realTimeFile,
  sent,
  sentFixture,
  siteWith,
  startsIn,
  wholeDay,
} from '../../helpers/nyiso.js';
import { rejection, silence } from '../../helpers/upstream.js';

restoreClockAfterEach();

/** Sunday noon in New York. */
const NOON = '2026-12-20T17:00Z';
const NYIS = { authority: 'NYIS', key: 'NYIS' };
const NEW_YORK_CITY = { authority: 'NYIS', key: 'NYIS:ZONJ', subRegion: 'ZONJ' };

/** Asks for a window, and again from where the reading stopped until nothing is left. */
async function readOn<Row extends Interval>(
  [start, end]: readonly [string, string],
  read: (window: Window) => Promise<Series<Row>>,
): Promise<{ gaps: string[]; rows: Row[] }[]> {
  const calls: { gaps: string[]; rows: Row[] }[] = [];
  for (let from: string | undefined = start; from && calls.length < 9; ) {
    const series = await read(range(from, end));
    calls.push({ gaps: gapsOf(series), rows: rowsOf(series) });
    const stop = series.gaps.at(-1);
    from = stop && isoMinute(stop.startMs);
  }
  return calls;
}

const startsOver = (calls: readonly { rows: Interval[] }[]): string[] =>
  startsOf(calls.flatMap(({ rows }) => rows));

/** NYISO with these files, each of which takes 14 seconds: three at a time, nine fit in a call. */
function openSlowly(files: Readonly<Record<string, Answer>>) {
  const site = siteWith(files);
  return openMarket(createNyiso, NOON, async (url, request) =>
    after(14_000, await site(url, request), request),
  );
}

describe('a call that runs out of time', () => {
  it('ends a year of prices at a whole month, and the next call gives the rest', async () => {
    const window = ['2026-01-01T05:00Z', '2026-12-20T05:00Z'] as const;
    const months = Map.groupBy(datesFrom('2026-01-01', 353), (date) => date.slice(0, 7));
    const market = openSlowly(
      Object.fromEntries(
        Array.from(months, ([month, dates]) => [
          `${compact(month)}01damlbmp_zone_csv.zip`,
          archiveOf(dates, 'damlbmp_zone', dayAheadDay, morningBefore),
        ]),
      ),
    );
    const calls = await readOn(window, (part) => readPrices(market, part, { type: 'day_ahead' }));
    expect(calls.map(({ gaps }) => gaps)).toEqual([
      ['time_budget 2026-10-01T04:00Z..2026-12-20T05:00Z'],
      [],
    ]);
    expect(startsOver(calls)).toEqual(steps(...window, 60));
  });

  it('ends demand the same way, with its forecasts', async () => {
    const window = ['2026-05-28T04:00Z', '2026-08-05T04:00Z'] as const;
    const demandOf = (date: string) =>
      loadFile(startsIn(...dayOf(date), 5), () => 5000, ['N.Y.C.']);
    const forecastOf = (date: string) => forecastFile(startsIn(...dayOf(date), 60), () => 4900);
    const months = Map.groupBy(datesFrom('2026-05-28', 69), (date) => date.slice(0, 7));
    const market = openSlowly({
      ...Object.fromEntries(
        Array.from(months).flatMap(([month, dates]) => [
          [`${compact(month)}01pal_csv.zip`, archiveOf(dates, 'pal', demandOf)],
          [`${compact(month)}01isolf_csv.zip`, archiveOf(dates, 'isolf', forecastOf)],
        ]),
      ),
      // The first row of each belongs to the day before it.
      ...Object.fromEntries(
        ['2026-06-01', '2026-07-01', '2026-08-01', '2026-08-05'].map((date) => [
          `${compact(date)}pal.csv`,
          sent(demandOf(date)),
        ]),
      ),
    });
    // Each month is three files here, so three of the four fit.
    const calls = await readOn<LoadRow>(window, (part) => readLoad(market, part, NEW_YORK_CITY));
    expect(calls.map(({ gaps }) => gaps)).toEqual([
      ['time_budget 2026-08-01T04:00Z..2026-08-05T04:00Z'],
      [],
    ]);
    expect(startsOver(calls)).toEqual(steps(...window, 5));
    const whole = { demandMw: 5000, dayAheadForecastMw: 4900, latestForecastMw: 4900 };
    for (const { rows } of calls) expect(rows.at(-1)).toMatchObject(whole);
  });

  it('gives no demand without its forecast when only the forecast is late', async () => {
    const [start, end] = dayOf('2026-12-19');
    const site = siteWith({
      '20261219pal.csv': sent(loadFile(startsIn(start, end, 5), () => 1000)),
      '20261219isolf.csv': sent(forecastFile(startsIn(start, end, 60), () => 11_000)),
    });
    const market = openMarket(createNyiso, NOON, async (url, request) =>
      after(url.href.includes('isolf') ? 12_000 : 100, await site(url, request), request),
    );
    const endsAtMs = Date.now() + 10_000;
    const series = await readLoad(market, range(start, end), NYIS, {
      remainingMs: () => endsAtMs - Date.now(),
      signal: AbortSignal.timeout(10_000),
    });
    expect(rowsOf(series)).toEqual([]);
    expect(gapsOf(series)).toEqual(['time_budget 2026-12-19T05:00Z..2026-12-20T05:00Z']);
  });

  it("doesn't start a read that wouldn't end in time", async () => {
    const market = openNyiso(NOON, {
      '20261219realtime_zone.csv': sent(realTimeDay('2026-12-19')),
    });
    const late = { remainingMs: () => 900 };
    const series = await readPrices(market, wholeDay('2026-12-19'), {}, late);
    expect(gapsOf(series)).toEqual(['time_budget 2026-12-19T05:00Z..2026-12-20T05:00Z']);
    expect(askedFiles(market)).toEqual([]);
  });
});

describe('a call that reaches its row ceiling', () => {
  it.each([
    ['real_time', 5, [500, 364]],
    ['day_ahead', 60, [50, 22]],
  ] as const)('stops there, and the next one gives the rest, %s', async (type, minutes, counts) => {
    const market = openNyiso(
      NOON,
      Object.fromEntries(
        datesFrom('2026-12-17', 3).flatMap((date) => [
          [`${compact(date)}realtime_zone.csv`, sent(realTimeDay(date))],
          [`${compact(date)}damlbmp_zone.csv`, sent(dayAheadDay(date))],
        ]),
      ),
    );
    const window = ['2026-12-17T05:00Z', '2026-12-20T05:00Z'] as const;
    const share = { rowsPerSeries: counts[0] };
    const calls = await readOn(window, (part) => readPrices(market, part, { type }, share));
    expect(calls.map(({ rows }) => rows.length)).toEqual(counts);
    expect(calls[0]?.gaps).toHaveLength(1);
    expect(calls[0]?.gaps[0]).toMatch(/^row_ceiling /);
    expect(startsOver(calls)).toEqual(steps(...window, minutes));
  });

  it('stops after a whole interval, wherever that ends', async () => {
    const market = openNyiso(NOON, {
      '20050131realtime_zone.csv': sentFixture('nyiso-realtime-zone-20050131-hour.csv'),
    });
    const window = ['2005-01-31T22:00Z', '2005-01-31T23:00Z'] as const;
    const point = { point: 'N.Y.C.' };
    const whole = await readPrices(market, range(...window), point);
    const calls = await readOn(window, (part) =>
      readPrices(market, part, point, { rowsPerSeries: 5 }),
    );
    // 25 minutes in is inside the interval from 17:24:43 to 17:27:43. One call gives it, not two.
    expect(startsOver(calls)).toEqual(startsOf(rowsOf(whole)));
  });
});

describe('a caller who leaves', () => {
  const past = range('2026-12-01T05:00Z', NOON);
  const reads: Record<string, (module: OperatorModule, call: CallScope) => Promise<unknown>> = {
    'the latest price': (module, call) =>
      Promise.resolve(module.prices(['WEST'], 'real_time', LATEST, call)),
    'three weeks of prices': (module, call) =>
      Promise.resolve(module.prices(['WEST'], 'real_time', past, call)),
    'three weeks of demand': (module, call) => Promise.resolve(module.load?.(NYIS, past, call)),
    'the latest demand': (module, call) => Promise.resolve(module.load?.(NYIS, LATEST, call)),
    'the latest generation': (module, call) =>
      Promise.resolve(module.generation?.(NYIS, LATEST, call)),
    'the status': (module, call) => Promise.resolve(module.status?.(call)),
  };

  it.each(Object.entries(reads))("ends %s with the caller's own reason", async (_, read) => {
    const reason = new Error('The user pressed stop.');
    const market = openMarket(createNyiso, NOON, (_url, request) => {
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
  // An archive with one day leaves 18 to be asked for on their own.
  const site = siteWith({
    '20261201realtime_zone_csv.zip': archiveOf(['2026-12-01'], 'realtime_zone', realTimeDay),
  });
  const market = openMarket(createNyiso, NOON, async (url, request) => {
    active += 1;
    most = Math.max(most, active);
    const reply = await after(100, await site(url, request), request);
    active -= 1;
    return reply;
  });
  const series = await readPrices(market, range('2026-12-01T05:00Z', '2026-12-20T05:00Z'));
  expect(rowsOf(series)).toHaveLength(288);
  expect(askedFiles(market)).toHaveLength(19);
  expect(most).toBe(3);
});

describe('a file that was read', () => {
  it('is kept: a finished day for a week, and today for 5 minutes', async () => {
    const [start] = dayOf('2026-12-20');
    const market = openNyiso(NOON, {
      '20261219realtime_zone.csv': sent(realTimeDay('2026-12-19')),
      '20261220realtime_zone.csv': sent(realTimeFile(endsIn(start, NOON, 5)), NOON),
    });
    const window = range('2026-12-19T05:00Z', NOON);
    await readPrices(market, window);
    expect(askedFiles(market)).toHaveLength(2);

    const waited = async (minutes: number) => {
      await settle(new Promise((resolve) => setTimeout(resolve, minutes * 60_000)));
      await readPrices(market, window);
      return askedFiles(market);
    };
    expect(await waited(4)).toEqual([]);
    expect(await waited(2)).toEqual(['20261220realtime_zone.csv']);
    // By then the 20th is over too, and is read for the last time.
    expect(await waited(6 * 24 * 60)).toEqual(['20261220realtime_zone.csv']);
    expect(await waited(24 * 60)).toEqual(['20261219realtime_zone.csv']);
  });

  it('is kept for a week from the start when it is posted whole, as day-ahead prices are', async () => {
    const market = openNyiso(NOON, {
      '20261220damlbmp_zone.csv': sent(dayAheadDay('2026-12-20')),
      '20261221damlbmp_zone.csv': sent(dayAheadDay('2026-12-21')),
    });
    const window = range('2026-12-20T05:00Z', '2026-12-22T05:00Z');
    await readPrices(market, window, { type: 'day_ahead' });
    expect(askedFiles(market)).toHaveLength(2);
    await settle(new Promise((resolve) => setTimeout(resolve, 6 * 3_600_000)));
    await readPrices(market, window, { type: 'day_ahead' });
    expect(askedFiles(market)).toEqual([]);
  });

  it('is kept for a day when it holds demand, and for a minute while the day goes on', async () => {
    const demand = (start: string, end: string) => loadFile(startsIn(start, end, 5), () => 1000);
    const forecast = (date: string) =>
      sent(forecastFile(startsIn(...dayOf(date), 60), () => 11_000));
    const market = openNyiso(NOON, {
      '20261219pal.csv': sent(demand(...dayOf('2026-12-19'))),
      '20261220pal.csv': sent(demand('2026-12-20T05:00Z', NOON)),
      '20261219isolf.csv': forecast('2026-12-19'),
      '20261220isolf.csv': forecast('2026-12-20'),
    });
    const window = range('2026-12-19T05:00Z', NOON);
    await readLoad(market, window);
    expect(askedFiles(market)).toHaveLength(4);
    const waited = async (minutes: number) => {
      await settle(new Promise((resolve) => setTimeout(resolve, minutes * 60_000)));
      await readLoad(market, window);
      return askedFiles(market).toSorted();
    };
    expect(await waited(0.5)).toEqual([]);
    // The forecast is posted once, whole.
    expect(await waited(1)).toEqual(['20261220pal.csv']);
    expect(await waited(22 * 60)).toEqual(['20261220pal.csv', '20261221pal.csv']);
  });
});
