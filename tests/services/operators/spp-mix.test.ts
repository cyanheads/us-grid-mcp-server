/**
 * @fileoverview SPP's demand and generation, joined from its yearly files, the file of the last 365
 * days, and the one of the last two hours, with its hourly forecasts beside them.
 * @module tests/services/operators/spp-mix
 */

import { describe, expect, it, vi } from 'vitest';
import type { GenerationRow, LoadRow, Series, Window } from '@/services/grid/types.js';
import { restoreClockAfterEach, utc } from '../../helpers/clock.js';
import { fixtureBytes } from '../../helpers/fixtures.js';
import {
  basesOf,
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
  demandAt,
  FIVE_MIN,
  forecastAt,
  fuelsAt,
  HOUR,
  instants,
  LOAD_FORECAST,
  MIX,
  midnight,
  mixFile,
  openSpp,
  type Portal,
  WIND_FORECAST,
} from '../../helpers/spp-portal.js';

restoreClockAfterEach();
/** Writing and reading files of many megabytes takes real time on a busy machine. */
vi.setConfig({ testTimeout: 30_000 });

/** 23:02 Central on December 23. */
const NOW = '2026-12-24T05:02:30Z';
const SPP = { authority: 'SWPP', key: 'SWPP' };
const WEST = { authority: 'SWPW', key: 'SWPW' };
const NOTHING = { gaps: [], segments: [] };

const TRAILING = `${MIX}/SPP/GenMix365_SPP.csv`;
const TWO_HOURS = `${MIX}/SPP/GenMix2Hour_SPP.csv`;
const yearly = (year: number): string => `${MIX}/GenMix_${year}.csv`;

const readGeneration = async (
  market: Market,
  window: Window,
  region = SPP,
): Promise<Series<GenerationRow>> =>
  (await market.call(
    (module, call) => module.generation?.(region, window, call) ?? Promise.resolve(NOTHING),
  )) as Series<GenerationRow>;

const readLoad = async (market: Market, window: Window, region = SPP): Promise<Series<LoadRow>> =>
  (await market.call(
    (module, call) => module.load?.(region, window, call) ?? Promise.resolve(NOTHING),
  )) as Series<LoadRow>;

const trueGeneration = (start: string, end: string) =>
  instants(utc(start), utc(end), FIVE_MIN).map((startMs) => ({
    startMs,
    lengthSec: 300,
    mw: fuelsAt(startMs),
  }));

const trueDemand = (start: string, end: string) =>
  instants(utc(start), utc(end), FIVE_MIN).map((startMs) => ({
    startMs,
    lengthSec: 300,
    demandMw: demandAt(startMs),
  }));

const meanDemand = (rows: readonly LoadRow[]): number =>
  rows.reduce((sum, { demandMw = Number.NaN }) => sum + demandMw, 0) / rows.length;

describe('the labels of each generation file', () => {
  it('are interval starts in a yearly file: the hour adds up to SPP’s own mean', async () => {
    // 11:55 to 13:00 UTC on 2021-02-15. OP-MTLF-202102150700.csv gives 42,350 MW for the hour
    // that ends at 13:00. The rows one step later would have a mean of 42,469.
    const market = openSpp(NOW, { [yearly(2021)]: fixtureBytes('spp-mix-2021.csv') });
    const window = range('2021-02-15T12:00Z', '2021-02-15T13:00Z');
    const load = await readLoad(market, window);
    expect(gapsOf(load)).toEqual([]);
    expect(startsOf(rowsOf(load))).toEqual(steps('2021-02-15T12:00Z', '2021-02-15T13:00Z', 5));
    expect(Math.abs(meanDemand(rowsOf(load)) - 42_350)).toBeLessThan(0.5);

    const [first] = rowsOf(await readGeneration(market, window));
    // `Market` and `Self` add up, and `Gas Self` is natural gas.
    expect(first).toEqual({
      startMs: utc('2021-02-15T12:00Z'),
      lengthSec: 300,
      mw: {
        coal: 16_489.9,
        oil: 589.6,
        hydro: 1230.4,
        natural_gas: 11_773.1,
        nuclear: 2036.5,
        solar: 0,
        wind: 4690.2,
        other: 42.5,
      },
    });
  });

  it('are interval ends in the two-hour file: the hour adds up to SPP’s own mean', async () => {
    // Both files as read at 06:55:51 UTC on 2026-12-24. OP-MTLF-202612240000.csv gives 38,032 MW
    // for the hour that ends at 06:00. The rows one step earlier would have a mean of 38,074.
    const market = openSpp('2026-12-24T06:55:51Z', {
      [TWO_HOURS]: fixtureBytes('spp-mix-two-hours.csv'),
      [`${LOAD_FORECAST}/2026/12/24/OP-MTLF-202612240000.csv`]:
        fixtureBytes('spp-load-forecast.csv'),
    });
    const generation = await readGeneration(
      market,
      range('2026-12-24T05:00Z', '2026-12-24T07:00Z'),
    );
    expect(startsOf(rowsOf(generation))).toEqual(
      steps('2026-12-24T05:00Z', '2026-12-24T06:55Z', 5),
    );
    expect(gapsOf(generation)).toEqual(['not_published_yet 2026-12-24T06:55Z..2026-12-24T07:00Z']);
    // Storage that charges is below zero.
    expect(rowsOf(generation)[0]?.mw).toEqual({
      coal: 5735.8,
      oil: 0,
      hydro: 767,
      natural_gas: 9209.7,
      nuclear: 2040.5,
      solar: 16.5,
      wind: 21_737.5,
      battery: -551.4,
      other: 36.3,
    });

    const load = await readLoad(market, range('2026-12-24T04:00Z', '2026-12-24T09:00Z'));
    const rows = rowsOf(load);
    // The first hour is only in the forecast file, whose mean SPP rounds to whole MW.
    expect(rows[0]).toMatchObject({
      startMs: utc('2026-12-24T04:00Z'),
      lengthSec: 3600,
      demandMw: 38_946,
      latestForecastMw: 38_678,
    });
    const hour = rows.filter(
      ({ startMs }) => Math.floor(startMs / HOUR) * HOUR === utc('2026-12-24T05:00Z'),
    );
    expect(hour).toHaveLength(12);
    expect(Math.abs(meanDemand(hour) - 38_032)).toBeLessThan(0.5);
    // Then the hours to come, with a forecast and no demand.
    expect(rows.slice(-3)).toMatchObject([
      { startMs: utc('2026-12-24T06:55Z'), lengthSec: 300, latestForecastMw: 37_305 },
      { startMs: utc('2026-12-24T07:00Z'), lengthSec: 3600, latestForecastMw: 36_961 },
      { startMs: utc('2026-12-24T08:00Z'), lengthSec: 3600, latestForecastMw: 36_802 },
    ]);
    for (const row of rows.slice(-3)) expect(row).not.toHaveProperty('demandMw');
    expect(gapsOf(load)).toEqual([]);
  });

  it('are read from the older layout, with one column a fuel and no load', async () => {
    // The first rows of the file for 2015, which starts at midnight UTC.
    const market = openSpp(NOW, {
      [yearly(2015)]:
        'GMTTime,Coal,Diesel Fuel Oil,Hydro,Natural Gas,Nuclear,Solar,Waste Disposal Services,Wind\n' +
        '2015-01-01T00:00:00Z,19582,0,361.50,7894.83,2541.37,0.01,8.59,1043.55\n' +
        '2015-01-01T00:05:00Z,19528,0,125.75,7846.01,2540.62,0.01,8.60,1074.17\n',
    });
    const window = range('2014-12-31T23:55Z', '2015-01-01T00:10Z');
    const series = await readGeneration(market, window);
    expect(gapsOf(series)).toEqual([]);
    expect(rowsOf(series)).toEqual([
      ...trueGeneration('2014-12-31T23:55Z', '2015-01-01T00:00Z'),
      {
        startMs: utc('2015-01-01T00:00Z'),
        lengthSec: 300,
        mw: {
          coal: 19_582,
          oil: 0,
          hydro: 361.5,
          natural_gas: 7894.83,
          nuclear: 2541.37,
          solar: 0.01,
          wind: 1043.55,
          other: 8.59,
        },
      },
      {
        startMs: utc('2015-01-01T00:05Z'),
        lengthSec: 300,
        mw: {
          coal: 19_528,
          oil: 0,
          hydro: 125.75,
          natural_gas: 7846.01,
          nuclear: 2540.62,
          solar: 0.01,
          wind: 1074.17,
          other: 8.6,
        },
      },
    ]);

    // The files have a load column since 2017.
    const load = await readLoad(market, range('2016-12-31T00:00Z', '2017-01-01T08:00Z'));
    expect(gapsOf(load)).toEqual(['before_history 2016-12-31T00:00Z..2017-01-01T06:00Z']);
    expect(rowsOf(load)).toEqual(trueDemand('2017-01-01T06:00Z', '2017-01-01T08:00Z'));
  });

  it('counts a fuel it does not know as unknown', async () => {
    const market = openSpp(NOW, {
      [yearly(2021)]:
        'GMT MKT Interval, Coal Market, Hydrogen Market, Hydrogen Self, Load\n2021-02-15T12:00:00Z,100,7,8,115\n',
    });
    const window = range('2021-02-15T12:00Z', '2021-02-15T12:05Z');
    expect(rowsOf(await readGeneration(market, window))).toMatchObject([
      { mw: { coal: 100, unknown: 15 } },
    ]);
  });
});

describe('where one generation file takes over from another', () => {
  it.each([
    ['from 2014 to 2015, at midnight UTC', '2014-12-31T12:00Z', '2015-01-01T12:00Z', [2014, 2015]],
    ['from 2015 to 2016', '2015-12-31T12:00Z', '2016-01-01T12:00Z', [2015, 2016]],
    ['from 2020 to 2021', '2020-12-31T12:00Z', '2021-01-01T12:00Z', [2020, 2021]],
    [
      'from 2021 to 2022, five minutes late',
      '2021-12-31T12:00Z',
      '2022-01-01T12:00Z',
      [2021, 2022],
    ],
    ['from 2022 to 2023', '2022-12-31T12:00Z', '2023-01-01T12:00Z', [2022, 2023]],
  ])('has each interval once, %s', async (_, start, end, years) => {
    const market = openSpp(NOW);
    const series = await readGeneration(market, range(start, end));
    expect(gapsOf(series)).toEqual([]);
    expect(series.segments).toHaveLength(1);
    expect(rowsOf(series)).toEqual(trueGeneration(start, end));
    const files = new Set(market.reads().map((read) => read.split(' ')[0]));
    expect(files).toEqual(new Set(years.map(yearly)));
  });

  it('has each interval once from the last yearly file to the one of 365 days', async () => {
    const market = openSpp(NOW);
    const [start, end] = ['2025-12-22T00:00Z', '2025-12-26T00:00Z'];
    const load = await readLoad(market, range(start, end));
    expect(gapsOf(load)).toEqual([]);
    expect(rowsOf(load).map(({ demandMw, startMs }) => [isoMinute(startMs), demandMw])).toEqual(
      trueDemand(start, end).map(({ demandMw, startMs }) => [isoMinute(startMs), demandMw]),
    );
    expect(rowsOf(await readGeneration(market, range(start, end)))).toEqual(
      trueGeneration(start, end),
    );
    const files = market.reads().map((read) => read.split(' ')[0]);
    expect(files).toContain(yearly(2025));
    expect(files).toContain(TRAILING);
  });

  it.each([
    ['2026-03-08', '2026-03-08T06:00Z', '2026-03-09T05:00Z', 276],
    ['2026-11-01', '2026-11-01T05:00Z', '2026-11-02T06:00Z', 300],
    ['2021-03-14', '2021-03-14T06:00Z', '2021-03-15T05:00Z', 276],
    ['2021-11-07', '2021-11-07T05:00Z', '2021-11-08T06:00Z', 300],
  ])('has every interval of %s, when the clocks change', async (_, start, end, count) => {
    const market = openSpp(NOW);
    const generation = await readGeneration(market, range(start, end));
    expect(rowsOf(generation)).toHaveLength(count);
    expect(rowsOf(generation)).toEqual(trueGeneration(start, end));
    const load = await readLoad(market, range(start, end));
    expect(rowsOf(load)).toMatchObject(trueDemand(start, end));
    expect([...gapsOf(load), ...gapsOf(generation)]).toEqual([]);
  });

  it('has each interval once across the start of a month and of yesterday', async () => {
    const market = openSpp(NOW);
    const [start, end] = ['2026-11-29T00:00Z', '2026-12-23T20:00Z'];
    const series = await readGeneration(market, range(start, end));
    expect(gapsOf(series)).toEqual([]);
    expect(rowsOf(series)).toEqual(trueGeneration(start, end));
  });

  it('has each interval once while the two newest files overlap', async () => {
    // Just after SPP rewrote the 365-day file, which then ends at 22:35.
    const market = openSpp('2026-12-23T23:12:30Z');
    const [start, end] = ['2026-12-23T20:00Z', '2026-12-23T23:10Z'];
    const generation = await readGeneration(market, range(start, end));
    expect(gapsOf(generation)).toEqual([]);
    expect(rowsOf(generation)).toEqual(trueGeneration(start, end));
    const load = await readLoad(market, range(start, end));
    expect(gapsOf(load)).toEqual([]);
    const ends = rowsOf(load).map(({ lengthSec, startMs }) => startMs + lengthSec * 1000);
    expect(rowsOf(load).map(({ startMs }) => startMs)).toEqual([utc(start), ...ends.slice(0, -1)]);
    expect(ends.at(-1)).toBe(utc(end));
  });

  it('has a gap in generation up to the last two hours', async () => {
    const market = openSpp(NOW);
    const series = await readGeneration(market, range('2026-12-23T22:00Z', '2026-12-24T06:00Z'));
    expect(gapsOf(series)).toEqual([
      'not_published_yet 2026-12-23T22:35Z..2026-12-24T03:00Z',
      'not_published_yet 2026-12-24T05:00Z..2026-12-24T06:00Z',
    ]);
    expect(rowsOf(series)).toEqual([
      ...trueGeneration('2026-12-23T22:00Z', '2026-12-23T22:35Z'),
      ...trueGeneration('2026-12-24T03:00Z', '2026-12-24T05:00Z'),
    ]);
  });
});

/** The mean of an hour's intervals in whole MW, as the forecast file has it. */
const hourlyDemand = (startMs: number): number =>
  Math.round(
    instants(startMs, startMs + HOUR, FIVE_MIN).reduce((sum, ms) => sum + demandAt(ms) / 12, 0),
  );

describe('demand from yesterday to the hours ahead', () => {
  /** What SPP forecast for the hour of an instant: the morning before, and in the newest file. */
  const forecasts = (startMs: number, dayAheadMade: string, newestMade?: string) => {
    const hourMs = Math.floor(startMs / HOUR) * HOUR;
    return {
      dayAheadForecastMw: forecastAt(hourMs, utc(dayAheadMade)),
      ...(newestMade && { latestForecastMw: forecastAt(hourMs, utc(newestMade)) }),
    };
  };

  it('keeps the day-ahead report for hours without a historical mix', async () => {
    const market = openSpp(NOW, { [TRAILING]: () => new Response(null, { status: 403 }) });
    const start = '2026-12-10T08:00Z';
    const load = await readLoad(market, range(start, '2026-12-10T09:00Z'));
    expect(gapsOf(load)).toEqual(['upstream_unavailable 2026-12-10T08:00Z..2026-12-10T09:00Z']);
    expect(rowsOf(load)).toEqual([
      { startMs: utc(start), lengthSec: 3600, ...forecasts(utc(start), '2026-12-09T16:00Z') },
    ]);
    expect(basesOf(load)).toEqual([['day-ahead forecast: forecast']]);
  });

  it('fills the hours between the two files, and changes over on whole hours', async () => {
    const market = openSpp(NOW);
    const load = await readLoad(market, range('2026-12-23T03:00Z', '2026-12-24T08:00Z'));
    expect(gapsOf(load)).toEqual([]);
    // The file made at 05:00 is not there at 05:02, so the newest is the one before it, which
    // reaches a day back. December 23 starts at 06:00.
    const newest = '2026-12-24T04:00Z';
    const rowAt = (startMs: number, lengthSec: number, demandMw?: number) => ({
      startMs,
      lengthSec,
      ...(demandMw !== undefined && { demandMw }),
      ...forecasts(
        startMs,
        startMs < utc('2026-12-23T06:00Z')
          ? '2026-12-21T16:00Z'
          : startMs < utc('2026-12-24T06:00Z')
            ? '2026-12-22T16:00Z'
            : '2026-12-23T16:00Z',
        startMs >= utc('2026-12-23T04:00Z') ? newest : undefined,
      ),
    });
    const between = (start: string, end: string, stepMs: number) =>
      instants(utc(start), utc(end), stepMs);
    expect(rowsOf(load)).toEqual([
      // The 365-day file ends at 22:35.
      ...between('2026-12-23T03:00Z', '2026-12-23T22:00Z', FIVE_MIN).map((ms) =>
        rowAt(ms, 300, demandAt(ms)),
      ),
      ...between('2026-12-23T22:00Z', '2026-12-24T03:00Z', HOUR).map((ms) =>
        rowAt(ms, 3600, hourlyDemand(ms)),
      ),
      ...between('2026-12-24T03:00Z', '2026-12-24T05:00Z', FIVE_MIN).map((ms) =>
        rowAt(ms, 300, demandAt(ms)),
      ),
      ...between('2026-12-24T05:00Z', '2026-12-24T08:00Z', HOUR).map((ms) => rowAt(ms, 3600)),
    ]);
    expect(load.segments.map(({ nativeLengthSec }) => nativeLengthSec)).toEqual([
      300, 3600, 300, 3600,
    ]);
    const [dayAhead, latest] = ['day-ahead forecast: forecast', 'latest forecast: forecast'];
    // A segment that crosses into another day has that day's file, too.
    expect(basesOf(load)).toEqual([
      ['demand: telemetry', dayAhead, latest, dayAhead],
      ['latest forecast and hourly demand: telemetry', dayAhead],
      ['demand: telemetry', dayAhead, latest],
      [dayAhead, latest, dayAhead],
    ]);
  });

  it('names the file its rows are from where the hourly one fails', async () => {
    const market = openSpp(NOW);
    const { site } = market;
    market.site = (url, request) =>
      decodeURIComponent(url.search).includes('OP-MTLF')
        ? new Response(null, { status: 403 })
        : site(url, request);
    const load = await readLoad(market, range('2026-12-23T22:00Z', '2026-12-23T23:00Z'));
    expect(startsOf(rowsOf(load))).toEqual(steps('2026-12-23T22:00Z', '2026-12-23T22:35Z', 5));
    expect(basesOf(load)).toEqual([['demand: telemetry']]);
    expect(gapsOf(load)).toEqual(['upstream_unavailable 2026-12-23T22:35Z..2026-12-23T23:00Z']);
  });

  it('has a forecast for seven days, and says that later hours have none yet', async () => {
    const market = openSpp(NOW);
    const load = await readLoad(market, range('2026-12-31T00:00Z', '2026-12-31T08:00Z'));
    expect(startsOf(rowsOf(load))).toEqual(steps('2026-12-31T00:00Z', '2026-12-31T04:00Z', 60));
    expect(gapsOf(load)).toEqual(['not_published_yet 2026-12-31T04:00Z..2026-12-31T08:00Z']);
    const covered = market.module.coverage('load', SPP, Date.now());
    expect(covered).toEqual({
      startMs: utc('2017-01-01T06:00Z'),
      endMs: utc('2026-12-31T05:00Z'),
    });
  });

  it('goes back to an earlier forecast file, up to two hours', async () => {
    const missing = {
      [`${LOAD_FORECAST}/2026/12/23/OP-MTLF-202612232200.csv`]: undefined,
    };
    const market = openSpp(NOW, missing);
    const window = range('2026-12-24T05:00Z', '2026-12-24T06:00Z');
    expect(rowsOf(await readLoad(market, window))).toMatchObject([
      { latestForecastMw: forecastAt(utc('2026-12-24T05:00Z'), utc('2026-12-24T03:00Z')) },
    ]);
    expect(market.reads().filter((read) => read.includes('OP-MTLF-2026122'))).toEqual([
      expect.stringContaining('OP-MTLF-202612221000'),
      expect.stringContaining('OP-MTLF-202612232300'),
      expect.stringContaining('OP-MTLF-202612232200'),
      expect.stringContaining('OP-MTLF-202612232100'),
    ]);
  });

  it('has the newest demand and the newest mix as the latest', async () => {
    const market = openSpp(NOW);
    const startMs = utc('2026-12-24T04:55Z');
    const load = await readLoad(market, LATEST);
    expect(rowsOf(load)).toMatchObject([{ startMs, lengthSec: 300, demandMw: demandAt(startMs) }]);
    const generation = await readGeneration(market, LATEST);
    expect(rowsOf(generation)).toEqual([{ startMs, lengthSec: 300, mw: fuelsAt(startMs) }]);
    expect([...gapsOf(load), ...gapsOf(generation)]).toEqual([]);
  });

  it('leaves out the forecasts of years that are zipped', async () => {
    const market = openSpp(NOW);
    const load = await readLoad(market, range('2024-12-31T00:00Z', '2025-01-01T12:00Z'));
    expect(gapsOf(load)).toEqual([]);
    expect(rowsOf(load)).toEqual(trueDemand('2024-12-31T00:00Z', '2025-01-01T12:00Z'));
    expect(market.reads().filter((read) => read.startsWith(LOAD_FORECAST))).toEqual([]);
  });

  it('takes the file of the hour that repeats in autumn under the name SPP gives it', async () => {
    // SPP's folder for the day has 0100, written at 06:05 UTC, then 0200 at 07:05 and 0200d at
    // 08:05. The hour that begins at 07:00 UTC is 01:00 Central for the second time.
    const at = '2026-11-01T07:30:00Z';
    const folder = `${LOAD_FORECAST}/2026/11/01`;
    const file = (mw: number, actual: string) =>
      `Interval,GMTIntervalEnd,MTLF,Averaged Actual,BAA\n11/01/2026 02:00:00,11/01/2026 08:00:00,${mw},,SPP\n11/01/2026 01:00:00,11/01/2026 07:00:00,28000,${actual},SPP\n`;
    const market = openSpp(at, {
      [`${folder}/OP-MTLF-202611010100.csv`]: file(27_111, ''),
      [`${folder}/OP-MTLF-202611010200.csv`]: file(27_222, '28050'),
    });
    const load = await readLoad(market, range('2026-11-01T07:00Z', '2026-11-01T08:00Z'));
    expect(rowsOf(load).at(-1)).toMatchObject({ latestForecastMw: 27_222 });
  });

  // The names and times of SPP's own folders for 2026-11-01 and 2026-03-08.
  it.each([
    ['2026-11-01T05:30:00Z', '202611010000'],
    ['2026-11-01T06:30:00Z', '202611010100'],
    ['2026-11-01T07:30:00Z', '202611010200'],
    ['2026-11-01T08:30:00Z', '202611010200d'],
    ['2026-11-01T09:30:00Z', '202611010300'],
    ['2026-03-08T07:30:00Z', '202603080100'],
    ['2026-03-08T08:30:00Z', '202603080200'],
    ['2026-03-08T09:30:00Z', '202603080400'],
  ])('asks first for the newest forecast there is at %s', async (at, stamp) => {
    const market = openSpp(at);
    const startMs = Math.floor(utc(at) / HOUR) * HOUR;
    await readLoad(market, { kind: 'range', startMs, endMs: startMs + HOUR });
    const day = `${stamp.slice(0, 4)}/${stamp.slice(4, 6)}/${stamp.slice(6, 8)}`;
    const forecasts = market.reads().filter((read) => read.startsWith(LOAD_FORECAST));
    // The forecast made at 10:00 the day before is asked for beside it.
    expect(forecasts).toContain(`${LOAD_FORECAST}/${day}/OP-MTLF-${stamp}.csv`);
  });
});

/** The file for 2021 with rows a fifth longer from October on, which puts any estimate off by days. */
let uneven = '';
function unevenYear(): string {
  if (uneven) return uneven;
  const starts = instants(utc('2021-01-01T06:00Z'), utc('2022-01-01T06:05Z'), FIVE_MIN);
  const [header, ...rows] = mixFile(starts, 0).split('\n');
  const cutAt = utc('2021-10-01T05:00Z');
  const written = rows.map((row, index) =>
    (starts[index] ?? 0) < cutAt ? row : row.replaceAll(',0.00', ',0.0000'),
  );
  uneven = [header, ...written].join('\n');
  return uneven;
}

describe('finding a date in a long file', () => {
  const sizeOf = (read: string): number => {
    const [, from, to] = /bytes=(\d+)-(\d+)$/.exec(read) ?? [];
    return Number(to) - Number(from) + 1;
  };
  const day = (date: string): [string, string] => {
    const startMs = midnight(date);
    const next = new Date(utc(`${date}T00:00Z`) + 24 * HOUR).toISOString().slice(0, 10);
    return [isoMinute(startMs), isoMinute(midnight(next))];
  };

  it.each(['2021-01-01', '2021-01-02', '2021-04-30', '2021-08-15', '2021-12-30', '2021-12-31'])(
    'reads %s and little else of the year',
    async (date) => {
      const market = openSpp(NOW);
      const [start, end] = day(date);
      const series = await readGeneration(market, range(start, end));
      expect(gapsOf(series)).toEqual([]);
      expect(rowsOf(series)).toEqual(trueGeneration(start, end));
      const reads = market.reads();
      expect(reads.length).toBeLessThanOrEqual(3);
      expect(reads.reduce((sum, read) => sum + sizeOf(read), 0)).toBeLessThan(400_000);
    },
  );

  it.each(['2021-02-10', '2021-09-20', '2021-10-01', '2021-10-15'])(
    'widens the range for %s where rows are of uneven length',
    async (date) => {
      const market = openSpp(NOW, { [yearly(2021)]: unevenYear() });
      const [start, end] = day(date);
      const series = await readGeneration(market, range(start, end));
      expect(gapsOf(series)).toEqual([]);
      expect(rowsOf(series)).toEqual(trueGeneration(start, end));
      const reads = market.reads();
      expect(reads.length).toBeGreaterThan(2);
      expect(reads.reduce((sum, read) => sum + sizeOf(read), 0)).toBeLessThan(3_000_000);
    },
  );

  it('finds the rows on both sides of a hole, and calls the hole missing', async () => {
    const starts = [
      ...instants(utc('2021-01-01T06:00Z'), utc('2021-06-10T05:00Z'), FIVE_MIN),
      ...instants(utc('2021-06-25T05:00Z'), utc('2022-01-01T06:05Z'), FIVE_MIN),
    ];
    const market = openSpp(NOW, { [yearly(2021)]: mixFile(starts, 0) });
    const across = await readGeneration(market, range('2021-06-09T05:00Z', '2021-06-26T05:00Z'));
    expect(gapsOf(across)).toEqual(['missing_upstream 2021-06-10T05:00Z..2021-06-25T05:00Z']);
    expect(rowsOf(across)).toEqual([
      ...trueGeneration('2021-06-09T05:00Z', '2021-06-10T05:00Z'),
      ...trueGeneration('2021-06-25T05:00Z', '2021-06-26T05:00Z'),
    ]);

    const other = openSpp(NOW, { [yearly(2021)]: mixFile(starts, 0) });
    const inside = await readGeneration(other, range('2021-06-15T05:00Z', '2021-06-16T05:00Z'));
    expect(gapsOf(inside)).toEqual(['missing_upstream 2021-06-15T05:00Z..2021-06-16T05:00Z']);
    expect(rowsOf(inside)).toEqual([]);
  });

  it('fails on a file whose rows are out of order', async () => {
    const starts = instants(utc('2021-01-01T06:00Z'), utc('2022-01-01T06:05Z'), FIVE_MIN);
    const [header = '', ...rows] = mixFile(starts, 0).trimEnd().split('\n');
    const market = openSpp(NOW, {
      [yearly(2021)]: [header, ...rows.toReversed(), ''].join('\n'),
    });
    const [start, end] = day('2021-04-30');
    const series = await readGeneration(market, range(start, end));
    expect(gapsOf(series)).toEqual([`upstream_unavailable ${start}..${end}`]);
    expect(rowsOf(series)).toEqual([]);
  });

  it('reads the months of one file side by side, in any order of arrival', async () => {
    const market: Portal = openSpp(NOW);
    const { site } = market;
    let count = 0;
    market.site = async (url, request) => {
      const reply = await site(url, request);
      // Later requests are answered sooner.
      await new Promise((resolve) => setTimeout(resolve, 200 - count++));
      return reply;
    };
    const [start, end] = ['2021-07-20T05:00Z', '2021-11-10T06:00Z'];
    const series = await readGeneration(market, range(start, end));
    expect(gapsOf(series)).toEqual([]);
    expect(rowsOf(series)).toEqual(trueGeneration(start, end));
    // Every month needs the header, and it is read once.
    const heads = market.reads().filter((read) => read.endsWith(' bytes=0-4095'));
    expect(heads).toEqual([`${yearly(2021)} bytes=0-4095`]);
  });

  it('reads the file of 365 days again after SPP has rewritten it', async () => {
    // SPP rewrites it late each afternoon, with a day more at its end and another size.
    const market = openSpp('2026-12-23T18:00:00Z');
    const november = range('2026-11-10T06:00Z', '2026-11-11T06:00Z');
    expect(gapsOf(await readGeneration(market, november))).toEqual([]);

    vi.setSystemTime(utc('2026-12-24T00:30:00Z'));
    const starts = instants(utc('2025-12-23T23:00Z'), utc('2026-12-23T22:35Z'), FIVE_MIN);
    market.files.set(TRAILING, mixFile(starts, FIVE_MIN, 'SPP'));
    const yesterday = ['2026-12-22T06:00Z', '2026-12-23T06:00Z'] as const;
    const series = await readGeneration(market, range(...yesterday));
    expect(gapsOf(series)).toEqual([]);
    expect(rowsOf(series)).toEqual(trueGeneration(...yesterday));
  });
});

describe('SPP’s western area', () => {
  it('starts on 2026-04-02 and has files of its own', async () => {
    const market = openSpp(NOW);
    const [start, end] = ['2026-04-02T00:00Z', '2026-04-02T12:00Z'];
    const series = await readGeneration(market, range(start, end), WEST);
    expect(gapsOf(series)).toEqual(['before_history 2026-04-02T00:00Z..2026-04-02T05:00Z']);
    expect(rowsOf(series)).toEqual(trueGeneration('2026-04-02T05:00Z', end));
    expect(market.reads().every((read) => read.startsWith(`${MIX}/SWPW/GenMix365_SWPW.csv`))).toBe(
      true,
    );
    expect(market.module.coverage('generation', WEST, Date.now())).toEqual({
      startMs: utc('2026-04-02T05:00Z'),
      endMs: Date.now(),
    });
  });

  it('has its own rows and forecasts, out of files that list both areas', async () => {
    const startMs = utc('2026-12-24T04:55Z');
    const [header, row] = mixFile([startMs], FIVE_MIN, 'SPP').split('\n');
    const own = `2026-12-24T05:00:00Z,SWPW,10,20,30${',0'.repeat(16)},3055.5`;
    const market = openSpp(NOW, {
      [`${MIX}/SWPW/GenMix2Hour_SWPW.csv`]: `${[header, own, row].join('\n')}\n`,
    });
    const load = await readLoad(market, range('2026-12-24T04:55Z', '2026-12-24T06:00Z'), WEST);
    expect(rowsOf(load)).toEqual([
      {
        startMs,
        lengthSec: 300,
        demandMw: 3055.5,
        dayAheadForecastMw: 3000,
        latestForecastMw: 3000,
      },
      {
        startMs: utc('2026-12-24T05:00Z'),
        lengthSec: 3600,
        dayAheadForecastMw: 3000,
        latestForecastMw: 3000,
      },
    ]);
    const generation = await readGeneration(market, LATEST, WEST);
    expect(rowsOf(generation)).toMatchObject([{ startMs, mw: { coal: 30, wind: 30 } }]);
  });
});

describe('regions that SPP has no feed for', () => {
  it.each([
    { authority: 'MISO', key: 'MISO' },
    { authority: 'SWPP', key: 'SWPP:KCPL', subRegion: 'KCPL' },
  ])('are refused, such as $key', async (region) => {
    const market = openSpp(NOW);
    const window = range('2026-12-20T00:00Z', '2026-12-21T00:00Z');
    const refusal = `SPP has no feed for ${region.key}.`;
    await expect(readLoad(market, window, region)).rejects.toThrow(refusal);
    await expect(readGeneration(market, window, region)).rejects.toThrow(refusal);
    expect(market.module.coverage('load', region, Date.now())).toBeUndefined();
    expect(market.reads()).toEqual([]);
  });
});

describe('wind and solar forecasts', () => {
  const readRenewables = (market: Market, window: Window, region = SPP) =>
    market.call(
      async (module, call) =>
        (await module.renewableForecast?.(region, window, call)) ?? { gaps: [], segments: [] },
    );

  it('has two rows an hour, the forecast of the morning before and the newest', async () => {
    const market = openSpp(NOW);
    const series = await readRenewables(market, range('2026-12-24T05:00Z', '2026-12-24T07:00Z'));
    const [five, six] = [utc('2026-12-24T05:00Z'), utc('2026-12-24T06:00Z')];
    const newestMade = utc('2026-12-24T04:00Z');
    const row = (startMs: number, forecast: string, madeMs: number) => ({
      startMs,
      lengthSec: 3600,
      forecast,
      windMw: forecastAt(startMs, madeMs) + 0.5,
      solarMw: 12,
    });
    expect(rowsOf(series)).toEqual([
      row(five, 'day_ahead', utc('2026-12-22T16:00Z')),
      row(five, 'latest', newestMade),
      row(six, 'day_ahead', utc('2026-12-23T16:00Z')),
      row(six, 'latest', newestMade),
    ]);
    expect(gapsOf(series)).toEqual([]);
    expect(series.segments).toMatchObject([{ basis: 'forecast', nativeLengthSec: 3600 }]);
  });

  it('labels hours by their end and skips blank rows', async () => {
    // Rows of OP-MTRF-202612232200.csv, whose first row is blank.
    const market = openSpp(NOW, {
      [`${WIND_FORECAST}/2026/12/23/OP-MTRF-202612232200.csv`]:
        'Interval,GMTIntervalEnd,Wind Forecast MW,Solar Forecast MW,BAA\n' +
        '12/31/2026 00:00:00,12/31/2026 06:00:00,,,\n' +
        '12/30/2026 23:00:00,12/31/2026 05:00:00,18082.880,0.000,SPP\n' +
        '12/30/2026 23:00:00,12/31/2026 05:00:00,528.230,0.000,SWPW\n',
    });
    const window = range('2026-12-31T04:00Z', '2026-12-31T06:00Z');
    const series = await readRenewables(market, window);
    expect(rowsOf(series)).toEqual([
      {
        startMs: utc('2026-12-31T04:00Z'),
        lengthSec: 3600,
        forecast: 'latest',
        windMw: 18_082.88,
        solarMw: 0,
      },
    ]);
    expect(gapsOf(series)).toEqual(['not_published_yet 2026-12-31T05:00Z..2026-12-31T06:00Z']);
    const west = await readRenewables(market, window, WEST);
    expect(rowsOf(west)).toMatchObject([{ windMw: 528.23 }]);
  });

  it('goes back to the start of last year', async () => {
    const market = openSpp(NOW);
    const series = await readRenewables(market, range('2025-01-01T00:00Z', '2025-01-02T12:00Z'));
    expect(gapsOf(series)).toEqual([
      'before_history 2025-01-01T00:00Z..2025-01-01T06:00Z',
      // The forecast for January 1 was made the day before, and is zipped with its year.
      'missing_upstream 2025-01-01T06:00Z..2025-01-02T06:00Z',
    ]);
    expect(rowsOf(series).map(({ forecast }) => forecast)).toEqual(Array(6).fill('day_ahead'));
  });
});
