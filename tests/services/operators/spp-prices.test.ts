/**
 * @fileoverview Which SPP file answers which part of a price window, and what its labels mean.
 * @module tests/services/operators/spp-prices
 */

import { describe, expect, it, vi } from 'vitest';
import type { MarketType, PriceRow, Series, Window } from '@/services/grid/types.js';
import { restoreClockAfterEach, utc } from '../../helpers/clock.js';
import {
  gapsOf,
  isoMinute,
  LATEST,
  type Market,
  range,
  rowsOf,
  startsOf,
  steps,
} from '../../helpers/market.js';
import {
  DAY_AHEAD,
  dayAheadFile,
  FIVE_MIN,
  HOUR,
  instants,
  LATEST_INTERVAL,
  openSpp,
  priceAt,
  priceHeader,
  priceRow,
  REAL_TIME,
  realTimeDay,
  realTimeFile,
  TREND,
} from '../../helpers/spp-portal.js';

restoreClockAfterEach();
/** Writing and reading files of many megabytes takes real time on a busy machine. */
vi.setConfig({ testTimeout: 30_000 });

const NORTH = 'SPPNORTH_HUB';
const SOUTH = 'SPPSOUTH_HUB';

/** 23:02 Central on December 23. The newest full real-time day is the 18th. */
const NOW = '2026-12-24T05:02:30Z';

async function readPrices(
  market: Market,
  type: MarketType,
  window: Window,
  points: readonly string[] = [NORTH],
): Promise<(point?: string) => Series<PriceRow>> {
  const found = await market.call((module, call) => module.prices(points, type, window, call));
  expect([...found.keys()].sort()).toEqual([...points].sort());
  return (point = NORTH) => found.get(point) ?? { gaps: [], segments: [] };
}

/** The true rows of a stretch. */
const truth = (start: string, end: string, lengthMs: number, place?: string) =>
  instants(utc(start), utc(end), lengthMs).map((ms) => priceRow(ms, lengthMs, place));

/** The hub trend has the price alone. */
const trendTruth = (start: string, end: string, place?: string) =>
  instants(utc(start), utc(end), FIVE_MIN).map((startMs) => ({
    startMs,
    lengthSec: 300,
    price: priceAt(startMs, place),
  }));

describe('the labels of each price file', () => {
  it('are interval ends in the newest interval', async () => {
    // Rows of the file read at 04:59:10 UTC on 2026-12-24.
    const market = openSpp('2026-12-24T04:59:10Z', {
      [LATEST_INTERVAL]:
        'Interval,GMTIntervalEnd,Settlement Location,Pnode,LMP,MLC,MCC,MEC,BAA\n' +
        '12/23/2026 23:00:00,12/24/2026 05:00:00,AEC,SOUC,31.4430,0.4249,13.6389,17.3792,SPP\n' +
        '12/23/2026 23:00:00,12/24/2026 05:00:00,SPPNORTH_HUB,SPPNORTH_H,14.4028,-0.8794,-2.0969,17.3791,SPP\n' +
        '12/23/2026 23:00:00,12/24/2026 05:00:00,SWPW_HUB,SWPW_HUB_H,26.2458,-0.7896,0.0000,27.0354,SWPW\n',
    });
    const of = await readPrices(market, 'real_time', LATEST, [NORTH, 'SWPW_HUB', 'NOT_A_PLACE']);
    const startMs = utc('2026-12-24T04:55Z');
    expect(rowsOf(of())).toEqual([
      {
        startMs,
        lengthSec: 300,
        price: 14.4028,
        energy: 17.3791,
        congestion: -2.0969,
        loss: -0.8794,
      },
    ]);
    expect(rowsOf(of('SWPW_HUB'))).toMatchObject([{ startMs, price: 26.2458, congestion: 0 }]);
    expect(of()).toMatchObject({
      gaps: [],
      segments: [{ basis: 'market_result', nativeLengthSec: 300, sources: [{ source: 'SPP' }] }],
    });
    expect(of('NOT_A_PLACE')).toMatchObject({
      segments: [],
      gaps: [{ reason: 'missing_upstream' }],
    });
  });

  it('are interval starts in the hub trend, which has no parts of the price', async () => {
    // Rows of the trend read at 04:59:10 UTC on 2026-12-24. At 04:55 it has the 14.40 and 14.94 of
    // the file of the interval that ends at 05:00.
    const market = openSpp('2026-12-24T04:59:10Z', {
      [TREND]:
        'GMTTime,SPP North,SPP South,AECI,BLKW,EDDY,ERCOTE,ERCOTN,LAM345,MISO,RCEAST,SPA,SPC,TVA,SIKE\n' +
        '2026-12-24T04:55:00Z,14.40,14.94,27.43,26.16,30.77,27.31,19.32,8.73,20.83,4.89,43.16,5.15,30.64,31.70\n' +
        '2026-12-24T04:50:00Z,15.00,14.51,40.92,26.85,31.17,41.61,19.34,8.19,36.47,10.80,73.99,13.35,52.42,54.62\n',
    });
    const window = range('2026-12-24T04:50Z', '2026-12-24T05:00Z');
    const of = await readPrices(market, 'real_time', window, [NORTH, SOUTH]);
    const [first, second] = [utc('2026-12-24T04:50Z'), utc('2026-12-24T04:55Z')];
    expect(rowsOf(of())).toEqual([
      { startMs: first, lengthSec: 300, price: 15 },
      { startMs: second, lengthSec: 300, price: 14.4 },
    ]);
    expect(rowsOf(of(SOUTH)).map(({ price }) => price)).toEqual([14.51, 14.94]);
    expect(market.reads()).toEqual([TREND]);
  });

  it('are interval ends in a full real-time day', async () => {
    // The first and the last North row of the file for 2026-12-17, in the place of the made-up ones.
    const first =
      '12/17/2026 00:05:00,12/17/2026 06:05:00,SPPNORTH_HUB,SPPNORTH_H,2.3821,-0.2949,-8.6440,11.3210,SPP\r\n';
    const last =
      '12/18/2026 00:00:00,12/18/2026 06:00:00,SPPNORTH_HUB,SPPNORTH_H,15.3791,0.4627,2.2957,12.6207,SPP\r\n';
    const day = realTimeDay('2026-12-17', (_, startMs) => {
      if (startMs === utc('2026-12-17T06:00Z')) return first;
      return startMs === utc('2026-12-18T05:55Z') ? last : '';
    });
    const market = openSpp(NOW, { [realTimeFile('2026-12-17')]: day });
    const window = range('2026-12-17T06:00Z', '2026-12-18T06:00Z');
    const of = await readPrices(market, 'real_time', window);
    expect(rowsOf(of())).toEqual([
      {
        startMs: utc('2026-12-17T06:00Z'),
        lengthSec: 300,
        price: 2.3821,
        energy: 11.321,
        congestion: -8.644,
        loss: -0.2949,
      },
      {
        startMs: utc('2026-12-18T05:55Z'),
        lengthSec: 300,
        price: 15.3791,
        energy: 12.6207,
        congestion: 2.2957,
        loss: 0.4627,
      },
    ]);
    expect(gapsOf(of())).toEqual(['missing_upstream 2026-12-17T06:05Z..2026-12-18T05:55Z']);
  });

  it('are hour ends in a day-ahead day', async () => {
    // Rows of DA-LMP-SL-202501010100.csv: the first two hours and the last.
    const market = openSpp(NOW, {
      [dayAheadFile('2025-01-01')]:
        'Interval,GMTIntervalEnd,Settlement Location,Pnode,LMP,MLC,MCC,MEC\n' +
        '01/01/2025 01:00:00,01/01/2025 07:00:00,SPPNORTH_HUB,SPPNORTH_H,17.6879,-1.1782,-5.4801,24.3462\n' +
        '01/01/2025 02:00:00,01/01/2025 08:00:00,SPPNORTH_HUB,SPPNORTH_H,17.8741,-1.1415,-4.4026,23.4182\n' +
        '01/02/2025 00:00:00,01/02/2025 06:00:00,SPPNORTH_HUB,SPPNORTH_H,16.0498,-0.1367,0.1502,16.0363\n',
    });
    const window = range('2025-01-01T06:00Z', '2025-01-02T06:00Z');
    const rows = rowsOf((await readPrices(market, 'day_ahead', window))());
    expect(
      rows.map(({ lengthSec, price, startMs }) => [isoMinute(startMs), lengthSec, price]),
    ).toEqual([
      ['2025-01-01T06:00Z', 3600, 17.6879],
      ['2025-01-01T07:00Z', 3600, 17.8741],
      ['2025-01-02T05:00Z', 3600, 16.0498],
    ]);
  });
});

describe('real-time prices from the last full day to now', () => {
  it('has each interval once where the day files end and the trend begins', async () => {
    const market = openSpp(NOW);
    const window = range('2026-12-18T05:00Z', '2026-12-24T05:05Z');
    const of = await readPrices(market, 'real_time', window, [NORTH, SOUTH]);
    for (const place of [NORTH, SOUTH]) {
      expect(rowsOf(of(place))).toEqual([
        ...truth('2026-12-18T05:00Z', '2026-12-23T05:05Z', FIVE_MIN, place),
        ...trendTruth('2026-12-23T05:05Z', '2026-12-24T05:05Z', place),
      ]);
      expect(gapsOf(of(place))).toEqual([]);
    }
    const files = new Set(market.reads().map((read) => read.split(' bytes')[0] ?? ''));
    expect([...files].filter((file) => !file.includes('/By_Interval/'))).toEqual([
      `list ${REAL_TIME}/2026`,
      realTimeFile('2026-12-17'),
      realTimeFile('2026-12-18'),
      TREND,
    ]);
  });

  it('has each interval once where a day file ends and the interval files begin', async () => {
    const market = openSpp(NOW);
    const window = range('2026-12-19T05:00Z', '2026-12-19T07:30Z');
    const of = await readPrices(market, 'real_time', window, [NORTH, 'AEC']);
    for (const place of [NORTH, 'AEC']) {
      expect(gapsOf(of(place))).toEqual([]);
      expect(rowsOf(of(place))).toEqual(
        truth('2026-12-19T05:00Z', '2026-12-19T07:30Z', FIVE_MIN, place),
      );
    }
  });

  it('has each interval once where the interval files end and the trend begins', async () => {
    const market = openSpp(NOW);
    const window = range('2026-12-23T03:30Z', '2026-12-23T06:30Z');
    const of = await readPrices(market, 'real_time', window, [NORTH, 'AEC']);
    expect(gapsOf(of())).toEqual([]);
    expect(rowsOf(of())).toEqual([
      ...truth('2026-12-23T03:30Z', '2026-12-23T05:05Z', FIVE_MIN),
      ...trendTruth('2026-12-23T05:05Z', '2026-12-23T06:30Z'),
    ]);
    // Any place but the two hubs has interval files on both sides.
    expect(gapsOf(of('AEC'))).toEqual([]);
    expect(rowsOf(of('AEC'))).toEqual(
      truth('2026-12-23T03:30Z', '2026-12-23T06:30Z', FIVE_MIN, 'AEC'),
    );
  });

  it('reads any other place from interval files over the whole trailing day', async () => {
    const market = openSpp(NOW);
    const window = range('2026-12-23T05:05Z', '2026-12-24T05:05Z');
    const of = await readPrices(market, 'real_time', window, ['WR_WR', 'SWPW_HUB']);
    expect(rowsOf(of('WR_WR'))).toEqual(
      truth('2026-12-23T05:05Z', '2026-12-24T05:05Z', FIVE_MIN, 'WR_WR'),
    );
    expect(rowsOf(of('SWPW_HUB'))).toHaveLength(288);
    expect(gapsOf(of('WR_WR'))).toEqual([]);
    const reads = market.reads();
    expect(reads).not.toContain(TREND);
    expect(new Set(reads).size).toBe(reads.length);
  });

  it('ends with the newest interval and says that the rest is not published yet', async () => {
    const market = openSpp(NOW);
    const window = range('2026-12-24T04:50Z', '2026-12-24T06:00Z');
    const of = await readPrices(market, 'real_time', window, [NORTH, 'AEC']);
    for (const place of [NORTH, 'AEC']) {
      expect(startsOf(rowsOf(of(place)))).toEqual(
        steps('2026-12-24T04:50Z', '2026-12-24T05:05Z', 5),
      );
      expect(gapsOf(of(place))).toEqual(['not_published_yet 2026-12-24T05:05Z..2026-12-24T06:00Z']);
      // An interval's price is out by the time the interval ends.
      expect(of(place).gaps[0]?.availableFromMs).toBe(utc('2026-12-24T05:10Z'));
    }
  });

  it('says that an interval whose file is on its way is not published yet', async () => {
    // The file of 05:00 to 05:05 comes at about 05:02.
    const market = openSpp('2026-12-24T05:00:30Z');
    const window = range('2026-12-24T04:50Z', '2026-12-24T05:05Z');
    const series = (await readPrices(market, 'real_time', window, ['AEC']))('AEC');
    expect(startsOf(rowsOf(series))).toEqual(['2026-12-24T04:50Z', '2026-12-24T04:55Z']);
    expect(gapsOf(series)).toEqual(['not_published_yet 2026-12-24T05:00Z..2026-12-24T05:05Z']);
  });

  it('asks for only what is new when the hour in progress is read again', async () => {
    const market = openSpp(NOW);
    const window = range('2026-12-24T05:00Z', '2026-12-24T06:00Z');
    await readPrices(market, 'real_time', window, ['AEC']);
    expect(market.reads()).toHaveLength(1);
    vi.setSystemTime(utc('2026-12-24T05:12:30Z'));
    const of = await readPrices(market, 'real_time', window, ['AEC']);
    expect(rowsOf(of('AEC'))).toEqual(
      truth('2026-12-24T05:00Z', '2026-12-24T05:15Z', FIVE_MIN, 'AEC'),
    );
    expect(market.reads().map((read) => read.slice(-16))).toEqual([
      '202612232310.csv',
      '202612232315.csv',
    ]);
  });
});

describe('the days that SPP has not posted in full', () => {
  it('come from the files of their intervals, over any stretch', async () => {
    const market = openSpp(NOW);
    const window = range('2026-12-19T10:00Z', '2026-12-21T12:05Z');
    const of = await readPrices(market, 'real_time', window, ['WR_WR', NORTH]);
    for (const place of ['WR_WR', NORTH]) {
      expect(gapsOf(of(place))).toEqual([]);
      expect(rowsOf(of(place))).toEqual(
        truth('2026-12-19T10:00Z', '2026-12-21T12:05Z', FIVE_MIN, place),
      );
    }
    // Whole hours are read, once for both places: 10:00 to 13:00 two days later.
    const reads = market.reads();
    expect(reads.every((read) => read.includes('/By_Interval/'))).toBe(true);
    expect(reads).toHaveLength(51 * 12);
  });

  it('come from the full file once it is posted, at 18:00 Central on the fifth day', async () => {
    const window = range('2026-12-19T06:00Z', '2026-12-20T06:00Z');
    const market = openSpp('2026-12-24T23:59:30Z');
    const before = (await readPrices(market, 'real_time', window))();
    expect(market.reads()).not.toContainEqual(expect.stringContaining('/By_Day/'));

    vi.setSystemTime(utc('2026-12-25T00:01:30Z'));
    const after = (await readPrices(market, 'real_time', window))();
    expect(market.reads()).toContainEqual(expect.stringContaining('/By_Day/'));
    for (const series of [before, after]) {
      expect(gapsOf(series)).toEqual([]);
      expect(rowsOf(series)).toEqual(truth('2026-12-19T06:00Z', '2026-12-20T06:00Z', FIVE_MIN));
    }
  });

  it('leaves a hole for one interval file that never came', async () => {
    const market = openSpp(NOW, {
      [`${REAL_TIME}/2026/12/By_Interval/20/RTBM-LMP-SL-202612200430.csv`]: undefined,
    });
    const window = range('2026-12-20T10:00Z', '2026-12-20T11:00Z');
    const series = (await readPrices(market, 'real_time', window))();
    expect(gapsOf(series)).toEqual(['missing_upstream 2026-12-20T10:25Z..2026-12-20T10:30Z']);
    expect(rowsOf(series)).toHaveLength(11);
  });
});

describe('day-ahead prices', () => {
  it('has the hour in progress as the latest', async () => {
    const market = openSpp(NOW);
    const of = await readPrices(market, 'day_ahead', LATEST);
    expect(rowsOf(of())).toEqual([priceRow(utc('2026-12-24T05:00Z'), HOUR)]);
  });

  it('has the next day once it is posted, and nothing after it', async () => {
    const window = range('2026-12-24T04:00Z', '2026-12-26T06:00Z');
    const market = openSpp('2026-12-23T18:59:00Z');
    const before = (await readPrices(market, 'day_ahead', window))();
    expect(startsOf(rowsOf(before))).toEqual(['2026-12-24T04:00Z', '2026-12-24T05:00Z']);
    expect(gapsOf(before)).toEqual(['not_published_yet 2026-12-24T06:00Z..2026-12-26T06:00Z']);

    vi.setSystemTime(utc('2026-12-23T19:10:00Z'));
    const after = (await readPrices(market, 'day_ahead', window))();
    expect(rowsOf(after)).toEqual(truth('2026-12-24T04:00Z', '2026-12-25T06:00Z', HOUR));
    expect(gapsOf(after)).toEqual(['not_published_yet 2026-12-25T06:00Z..2026-12-26T06:00Z']);
  });

  it('are due at 13:30 Central on the day before, until that has passed', async () => {
    const dueFor = async (at: string, start: string, end: string) => {
      const market = openSpp(at, { [dayAheadFile('2026-12-24')]: undefined });
      const series = (await readPrices(market, 'day_ahead', range(start, end)))();
      return series.gaps.map(({ availableFromMs }) => availableFromMs);
    };
    const noon = '2026-12-23T18:00:00Z';
    expect(await dueFor(noon, '2026-12-24T06:00Z', '2026-12-25T06:00Z')).toEqual([
      utc('2026-12-23T19:30Z'),
    ]);
    expect(await dueFor(noon, '2026-12-25T06:00Z', '2026-12-26T06:00Z')).toEqual([
      utc('2026-12-24T19:30Z'),
    ]);
    const late = '2026-12-23T19:31:00Z';
    expect(await dueFor(late, '2026-12-24T06:00Z', '2026-12-25T06:00Z')).toEqual([undefined]);
  });

  it('calls a past day without a file missing', async () => {
    const market = openSpp(NOW, { [dayAheadFile('2026-12-10')]: undefined });
    const window = range('2026-12-10T04:00Z', '2026-12-11T08:00Z');
    const series = (await readPrices(market, 'day_ahead', window))();
    expect(gapsOf(series)).toEqual(['missing_upstream 2026-12-10T06:00Z..2026-12-11T06:00Z']);
    expect(startsOf(rowsOf(series))).toEqual([
      ...steps('2026-12-10T04:00Z', '2026-12-10T06:00Z', 60),
      ...steps('2026-12-11T06:00Z', '2026-12-11T08:00Z', 60),
    ]);
  });

  it('reads a day again only for a place it was not read for', async () => {
    const market = openSpp(NOW);
    const window = range('2026-12-10T06:00Z', '2026-12-11T06:00Z');
    const readsFor = async (...points: string[]) => {
      const of = await readPrices(market, 'day_ahead', window, points);
      for (const point of points) {
        expect(rowsOf(of(point))).toEqual(
          truth('2026-12-10T06:00Z', '2026-12-11T06:00Z', HOUR, point),
        );
      }
      return market.reads();
    };
    const file = dayAheadFile('2026-12-10');
    expect(await readsFor(NORTH)).toEqual([`list ${DAY_AHEAD}/2026`, file]);
    // Every file is read with its hubs.
    expect(await readsFor(SOUTH, 'SWPW_HUB')).toEqual([]);
    expect(await readsFor('AEC')).toEqual([file]);
    expect(await readsFor('WR_WR')).toEqual([file]);
    expect(await readsFor('AEC', 'WR_WR', NORTH)).toEqual([]);
  });
});

describe('the days of 2026 when the clocks change', () => {
  it.each([
    ['2026-03-08', '2026-03-08T06:00Z', '2026-03-09T05:00Z', 23],
    ['2026-11-01', '2026-11-01T05:00Z', '2026-11-02T06:00Z', 25],
  ])(
    'has every hour of %s ahead of time and every interval in real time',
    async (_, start, end, hours) => {
      const market = openSpp(NOW);
      const window = range(start, end);
      const ahead = (await readPrices(market, 'day_ahead', window))();
      expect(gapsOf(ahead)).toEqual([]);
      expect(rowsOf(ahead)).toHaveLength(hours);
      expect(rowsOf(ahead)).toEqual(truth(start, end, HOUR));

      const live = (await readPrices(market, 'real_time', window))();
      expect(gapsOf(live)).toEqual([]);
      expect(rowsOf(live)).toHaveLength(hours * 12);
      expect(rowsOf(live)).toEqual(truth(start, end, FIVE_MIN));
    },
  );

  it('names the files of the repeated hour as SPP does', async () => {
    const market = openSpp('2026-11-01T09:00:30Z');
    const window = range('2026-11-01T05:55Z', '2026-11-01T08:05Z');
    const series = (await readPrices(market, 'real_time', window, ['AEC']))('AEC');
    expect(gapsOf(series)).toEqual([]);
    expect(rowsOf(series)).toEqual(
      truth('2026-11-01T05:55Z', '2026-11-01T08:05Z', FIVE_MIN, 'AEC'),
    );
    // SPP's folder for the day has 0100 to 0155, then the same with a d, then 0200.
    const names = market.reads().map((read) => read.replace(/^.*RTBM-LMP-SL-|\.csv$/g, ''));
    const passes = steps('2026-11-01T01:00Z', '2026-11-01T02:00Z', 5).map(
      (label) => `20261101${label.slice(11, 16).replace(':', '')}`,
    );
    expect(names).toEqual(expect.arrayContaining([...passes, ...passes.map((name) => `${name}d`)]));
    expect(names).toContain('202611010200');
    expect(names).not.toContain('202611010200d');
  });

  it('has every interval of the spring hour change in its interval files', async () => {
    const market = openSpp('2026-03-08T10:00:30Z');
    const window = range('2026-03-08T07:30Z', '2026-03-08T08:30Z');
    const series = (await readPrices(market, 'real_time', window, ['AEC']))('AEC');
    expect(gapsOf(series)).toEqual([]);
    expect(rowsOf(series)).toEqual(
      truth('2026-03-08T07:30Z', '2026-03-08T08:30Z', FIVE_MIN, 'AEC'),
    );
  });
});

describe('the time before the market opened', () => {
  it.each(['day_ahead', 'real_time'] as const)('is not read for %s prices', async (type) => {
    const market = openSpp(NOW);
    // The last day before it, of which SPP has files from trials.
    const window = range('2014-02-28T06:00Z', '2014-03-01T06:00Z');
    const series = (await readPrices(market, type, window))();
    expect(series.segments).toEqual([]);
    expect(gapsOf(series)).toEqual(['before_history 2014-02-28T06:00Z..2014-03-01T06:00Z']);
    expect(market.reads()).toEqual([]);
  });
});

describe('the list of locations', () => {
  it('is every place of the newest interval, with the hubs marked', async () => {
    const market = openSpp(NOW, {
      [LATEST_INTERVAL]: `${priceHeader}\n12/23/2026 23:00:00,12/24/2026 05:00:00,AEC,SOUC,31.4430,0.4249,13.6389,17.3792,SPP\n12/23/2026 23:00:00,12/24/2026 05:00:00,SPPNORTH_HUB,SPPNORTH_H,14.4028,-0.8794,-2.0969,17.3791,SPP\n`,
    });
    const list = await market.call((module, call) => module.locations(call));
    const both = { market: 'SPP', marketTypes: ['real_time', 'day_ahead'] };
    expect(list).toEqual([
      { ...both, id: 'AEC', name: 'AEC', type: 'node' },
      { ...both, id: NORTH, name: NORTH, type: 'hub' },
    ]);
    await market.call((module, call) => module.locations(call));
    expect(market.reads()).toEqual([LATEST_INTERVAL]);
  });
});
