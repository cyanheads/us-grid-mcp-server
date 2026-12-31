/**
 * @fileoverview NYISO's demand, load forecasts, and generation, read through the operator module with
 * only the network and the clock faked. Fixtures are rows of files saved from NYISO's site, for the
 * dates in their names.
 * @module tests/services/operators/nyiso-grid
 */

import { describe, expect, it } from 'vitest';
import type { LoadRow } from '@/services/grid/types.js';
import { createNyiso } from '@/services/operators/nyiso.js';
import { HOUR_MS, restoreClockAfterEach, utc } from '../../helpers/clock.js';
import {
  gapsOf,
  isoMinute,
  LATEST,
  openMarket,
  range,
  rowsOf,
  startsOf,
  steps,
} from '../../helpers/market.js';
import {
  type Answer,
  archiveOf,
  askedFiles,
  compact,
  datesFrom,
  dayOf,
  endsIn,
  forecastFile,
  fuelMixFile,
  LOAD_ZONES,
  loadFile,
  openNyiso,
  readGeneration,
  readLoad,
  sent,
  sentFixture,
  siteWith,
  startsIn,
  wholeDay,
} from '../../helpers/nyiso.js';
import { status } from '../../helpers/upstream.js';

restoreClockAfterEach();

/** Sunday noon in New York. */
const NOON = '2026-12-20T17:00Z';
const NEW_YORK_CITY = { authority: 'NYIS', key: 'NYIS:ZONJ', subRegion: 'ZONJ' };

/** A whole number that names an instant to 5 minutes, and stays exact when eleven are added up. */
const stamp5 = (ms: number): number => (ms - utc('2026-01-01T00:00Z')) / 300_000;

/** A day's load file, which starts with the last interval of the day before. */
const loadDay = (date: string): string => loadFile(startsIn(...dayOf(date), 5), stamp5);
const forecastDay = (date: string, mwAt = stamp5): string =>
  forecastFile(startsIn(...dayOf(date), 60), mwAt);
const fuelMixDay = (date: string): string => fuelMixFile(endsIn(...dayOf(date), 5), stamp5);

const endMsOf = ({ lengthSec, startMs }: { lengthSec: number; startMs: number }): number =>
  startMs + lengthSec * 1000;
const hourOf = (ms: number): number => Math.floor(ms / HOUR_MS) * HOUR_MS;

describe('demand', () => {
  const files = {
    '20261223pal.csv': sentFixture('nyiso-load-20261223.csv'),
    '20261224pal.csv': sentFixture('nyiso-load-20261224.csv'),
  };

  it('is the sum of the eleven zones, labeled with the end of its interval', async () => {
    const market = openNyiso('2026-12-26T17:00Z', files);
    const series = await readLoad(market, range('2026-12-23T05:00Z', '2026-12-23T05:05Z'));
    // The eleven rows labeled 12/23/2026 00:05:00 add up to 16,134.6105.
    expect(rowsOf(series)).toHaveLength(1);
    const [row] = rowsOf(series);
    expect(row).toMatchObject({ startMs: utc('2026-12-23T05:00Z'), lengthSec: 300 });
    expect(row?.demandMw).toBeCloseTo(16_134.6105, 4);
    expect(series.segments).toMatchObject([{ basis: 'telemetry', nativeLengthSec: 300 }]);
    expect(market.asked().map(String)).toContain(
      'https://mis.nyiso.com/public/csv/pal/20261223pal.csv',
    );
  });

  it('of the last interval of a day comes from the file of the next', async () => {
    const market = openNyiso('2026-12-26T17:00Z', files);
    const window = range('2026-12-24T04:50Z', '2026-12-24T05:05Z');
    const series = await readLoad(market, window, NEW_YORK_CITY);
    // Labeled 23:55 in the file of the 23rd, then 00:00 and 00:05 in that of the 24th.
    expect(rowsOf(series)).toEqual([
      { startMs: utc('2026-12-24T04:50Z'), lengthSec: 300, demandMw: 4687.675 },
      { startMs: utc('2026-12-24T04:55Z'), lengthSec: 300, demandMw: 4654.3193 },
      expect.objectContaining({ startMs: utc('2026-12-24T05:00Z'), lengthSec: 300 }),
    ]);
    expect(gapsOf(series)).toEqual([]);
  });

  it('has no system total where a zone is missing', async () => {
    const ends = startsIn('2026-12-19T05:05Z', '2026-12-19T05:20Z', 5);
    const [head = '', ...lines] = loadFile(ends, () => 100).split('\r\n');
    // The second interval lacks a line, and the third a number.
    const kept = lines
      .filter((line, index) => index !== 11 + LOAD_ZONES.indexOf('NORTH') || line === '')
      .map((line, index) =>
        index === 21 + LOAD_ZONES.indexOf('NORTH') ? line.slice(0, -3) : line,
      );
    expect(kept).toHaveLength(33);
    const market = openNyiso(NOON, { '20261219pal.csv': sent([head, ...kept].join('\r\n')) });
    const window = range('2026-12-19T05:00Z', '2026-12-19T05:15Z');
    const system = await readLoad(market, window);
    expect(rowsOf(system)).toEqual([
      { startMs: utc('2026-12-19T05:00Z'), lengthSec: 300, demandMw: 1100 },
    ]);
    expect(gapsOf(system)).toEqual(['missing_upstream 2026-12-19T05:05Z..2026-12-19T05:15Z']);
    expect(rowsOf(await readLoad(market, window, NEW_YORK_CITY))).toHaveLength(3);
  });

  it('has a gap where labels are more than 5.5 minutes apart, and none for a late one', async () => {
    const labels = ['05:05:00', '05:10:03', '05:15:00', '05:35:00'];
    const ends = labels.map((label) => utc(`2026-12-19T${label}Z`));
    const market = openNyiso(NOON, { '20261219pal.csv': sent(loadFile(ends, () => 100)) });
    const series = await readLoad(market, range('2026-12-19T05:00Z', '2026-12-19T05:35Z'));
    expect(rowsOf(series).map((row) => [isoMinute(row.startMs), row.lengthSec])).toEqual([
      ['2026-12-19T05:00Z', 300],
      ['2026-12-19T05:05Z', 303],
      ['2026-12-19T05:10:03Z', 297],
      ['2026-12-19T05:30Z', 300],
    ]);
    expect(gapsOf(series)).toEqual(['missing_upstream 2026-12-19T05:15Z..2026-12-19T05:30Z']);
  });

  it('of the latest interval is the newest one measured', async () => {
    const market = openNyiso(NOON, {
      '20261220pal.csv': sent(loadFile(startsIn('2026-12-20T05:00Z', NOON, 5), stamp5)),
      '20261220isolf.csv': sent(forecastDay('2026-12-20')),
    });
    const series = await readLoad(market, LATEST, NEW_YORK_CITY);
    // The last label is 11:55, and forecasts for the hours after it are no measurement.
    expect(rowsOf(series)).toEqual([
      {
        startMs: utc('2026-12-20T16:50Z'),
        lengthSec: 300,
        demandMw: stamp5(utc('2026-12-20T16:55Z')),
        dayAheadForecastMw: stamp5(utc('2026-12-20T16:00Z')),
        latestForecastMw: stamp5(utc('2026-12-20T16:00Z')),
      },
    ]);
  });

  it('of the latest interval is of the day before, just after midnight', async () => {
    const market = openNyiso('2026-12-20T05:03Z', {
      '20261219pal.csv': sent(loadDay('2026-12-19')),
      '20261220pal.csv': sent(loadFile([utc('2026-12-20T05:00Z')], stamp5)),
    });
    expect(rowsOf(await readLoad(market, LATEST, NEW_YORK_CITY))).toMatchObject([
      { startMs: utc('2026-12-20T04:55Z'), demandMw: stamp5(utc('2026-12-20T05:00Z')) },
    ]);
  });

  // NYISO's archive of `pal` for November 2026 begins with the 19th, and it has no files for the days
  // before that either.
  it('is missing for the days a month lacks, each looked for once', async () => {
    const market = openNyiso(NOON, {
      '20261101pal_csv.zip': archiveOf(datesFrom('2026-11-19', 12), 'pal', loadDay),
      '20261201pal.csv': sent(loadDay('2026-12-01')),
      '20261101isolf_csv.zip': archiveOf(datesFrom('2026-11-01', 30), 'isolf', forecastDay),
    });
    const window = range('2026-11-01T04:00Z', '2026-12-01T05:00Z');
    const series = await readLoad(market, window, NEW_YORK_CITY);
    // The first row of the 19th's file is the end of the 18th.
    expect(gapsOf(series)).toEqual(['missing_upstream 2026-11-01T04:00Z..2026-11-19T04:55Z']);
    expect(startsOf(rowsOf(series).filter((row) => row.demandMw !== undefined))).toEqual(
      steps('2026-11-19T04:55Z', '2026-12-01T05:00Z', 5),
    );
    expect(rowsOf(series).filter((row) => row.demandMw === undefined)).toEqual(
      startsIn('2026-11-01T04:00Z', '2026-11-19T04:00Z', 60).map((startMs) => ({
        startMs,
        lengthSec: 3600,
        latestForecastMw: stamp5(startMs),
        dayAheadForecastMw: stamp5(startMs),
      })),
    );
    const asked = askedFiles(market);
    expect(asked.toSorted()).toEqual(
      [
        '20261101isolf_csv.zip',
        '20261101pal_csv.zip',
        '20261201pal.csv',
        ...datesFrom('2026-11-01', 18).map((date) => `${compact(date)}pal.csv`),
      ].toSorted(),
    );
  });

  it('has every day of a month but the one that fails', async () => {
    const market = openNyiso(NOON, {
      '20261201pal_csv.zip': archiveOf(['2026-12-15', '2026-12-16', '2026-12-18'], 'pal', loadDay),
      '20261217pal.csv': status(503),
      '20261219pal.csv': sent(loadDay('2026-12-19')),
      '20261201isolf_csv.zip': archiveOf(datesFrom('2026-12-15', 4), 'isolf', forecastDay),
    });
    const window = range('2026-12-15T05:00Z', '2026-12-19T05:00Z');
    const series = await readLoad(market, window, NEW_YORK_CITY);
    // The 17th's file has the end of the 16th, and the 18th's the end of the 17th.
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-17T04:55Z..2026-12-18T04:55Z']);
    expect(startsOf(rowsOf(series))).toEqual([
      ...steps('2026-12-15T05:00Z', '2026-12-17T04:55Z', 5),
      ...steps('2026-12-17T05:00Z', '2026-12-18T04:00Z', 60),
      ...steps('2026-12-18T04:55Z', '2026-12-19T05:00Z', 5),
    ]);
  });
});

describe('forecasts', () => {
  // EIA's `Demand Forecast (MW)` for NYIS, by the hour, in its file for July to December 2026.
  const EIA_FORECAST = {
    '2026-12-21': [
      15253, 14737, 14401, 14282, 14483, 15247, 16549, 17523, 17390, 16775, 16229, 16013, 16085,
      16189, 16541, 17458, 18698, 19539, 19536, 19265, 18833, 18140, 17195, 16224,
    ],
    '2026-12-22': [
      15455, 14949, 14637, 14544, 14770, 15552, 16880, 17826, 17586, 16807, 16084, 15664, 15507,
      15574, 16097, 17223, 18515, 19320, 19291, 19051, 18627, 17944, 17002, 16018,
    ],
  };

  it.each(Object.entries(EIA_FORECAST))(
    'for %s are what EIA has, from the file of that date',
    async (date, forecast) => {
      // Both files hold both days, and have other numbers for the 22nd.
      const market = openNyiso('2026-12-26T17:00Z', {
        '20261221isolf.csv': sentFixture('nyiso-forecast-20261221.csv'),
        '20261222isolf.csv': sentFixture('nyiso-forecast-20261222.csv'),
        [`${compact(date)}pal.csv`]: sent(loadDay(date)),
      });
      const [start] = dayOf(date);
      const rows = rowsOf(await readLoad(market, wholeDay(date)));
      for (const [hour, mw] of forecast.entries()) {
        const inHour = rows.filter(
          ({ startMs }) => hourOf(startMs) === utc(start) + hour * HOUR_MS,
        );
        expect(inHour.length).toBeGreaterThanOrEqual(11);
        expect(new Set(inHour.map((row) => row.dayAheadForecastMw))).toEqual(new Set([mw]));
        expect(new Set(inHour.map((row) => row.latestForecastMw))).toEqual(new Set([mw]));
      }
      expect(market.asked().map(String)).toContain(
        `https://mis.nyiso.com/public/csv/isolf/${compact(date)}isolf.csv`,
      );
    },
  );

  it('are read by zone', async () => {
    const market = openNyiso('2026-12-26T17:00Z', {
      '20261221isolf.csv': sentFixture('nyiso-forecast-20261221.csv'),
      '20261221pal.csv': sent(loadDay('2026-12-21')),
    });
    const window = range('2026-12-21T05:00Z', '2026-12-21T05:05Z');
    const zones = { ZONA: 1514, ZONE: 774, ZONF: 1204, ZONG: 1030, ZONJ: 4790, ZONK: 1998 };
    for (const [subRegion, dayAheadForecastMw] of Object.entries(zones)) {
      const region = { authority: 'NYIS', key: `NYIS:${subRegion}`, subRegion };
      expect(rowsOf(await readLoad(market, window, region))).toMatchObject([
        { dayAheadForecastMw },
      ]);
    }
  });

  /** Forecast files of six days each, whose numbers start with the day of the month they are for. */
  const sixDays = (date: string) => {
    const [start] = dayOf(date);
    const end = isoMinute(utc(start) + 6 * 24 * HOUR_MS);
    const base = Number(date.slice(-2)) * 1_000_000;
    return sent(forecastFile(startsIn(start, end, 60), (ms) => base + stamp5(ms)));
  };
  const fileOf = (mw: number | undefined) => mw && Math.floor(mw / 1_000_000);

  /** For each UTC date with rows, the files that the hour at noon in New York has its forecasts from. */
  const forecastFiles = (rows: readonly LoadRow[]) =>
    rows
      .filter(({ startMs }) => startMs % (24 * HOUR_MS) === 17 * HOUR_MS)
      .map((row) => [
        isoMinute(row.startMs).slice(5, 10),
        fileOf(row.dayAheadForecastMw),
        fileOf(row.latestForecastMw),
      ]);

  it('continue by the hour after the last demand, from the newest file', async () => {
    const market = openNyiso(NOON, {
      // Through the label 12:05.
      '20261220pal.csv': sent(
        loadFile(startsIn('2026-12-20T05:00Z', '2026-12-20T17:10Z', 5), stamp5),
      ),
      '20261220isolf.csv': sixDays('2026-12-20'),
      '20261221isolf.csv': sixDays('2026-12-21'),
    });
    const series = await readLoad(market, range('2026-12-20T05:00Z', '2026-12-28T05:00Z'));
    const [measured, ahead] = series.segments;
    expect(series.segments).toHaveLength(2);
    expect(startsOf(measured?.rows ?? [])).toEqual(
      steps('2026-12-20T05:00Z', '2026-12-20T17:05Z', 5),
    );
    expect(ahead?.nativeLengthSec).toBe(3600);
    // The rest of the hour under way, then whole ones.
    expect(ahead?.rows[0]).toMatchObject({ startMs: utc('2026-12-20T17:05Z'), lengthSec: 3300 });
    expect(startsOf(ahead?.rows.slice(1) ?? [])).toEqual(
      steps('2026-12-20T18:00Z', '2026-12-27T05:00Z', 60),
    );
    expect(ahead?.rows.some((row) => 'demandMw' in row)).toBe(false);
    expect(forecastFiles(rowsOf(series))).toEqual([
      ['12-20', 20, 20],
      ['12-21', 21, 21],
      ['12-22', undefined, 21],
      ['12-23', undefined, 21],
      ['12-24', undefined, 21],
      ['12-25', undefined, 21],
      ['12-26', undefined, 21],
    ]);
    // The file of the 22nd is the first with the 27th, and is posted on the 21st.
    expect(series.gaps).toEqual([
      {
        startMs: utc('2026-12-27T05:00Z'),
        endMs: utc('2026-12-28T05:00Z'),
        reason: 'not_published_yet',
        availableFromMs: utc('2026-12-21T12:15Z'),
      },
    ]);
    const supplies = (index: number) =>
      new Set(series.segments[index]?.sources.map((source) => source.supplies));
    expect(supplies(0)).toEqual(new Set(['demand', 'forecast']));
    expect(supplies(1)).toEqual(new Set(['forecast']));
    const bases = series.segments.flatMap(({ sources }) =>
      sources.map(({ basis, supplies: given }) => `${given}: ${basis ?? 'as its segment'}`),
    );
    expect(new Set(bases)).toEqual(new Set(['demand: as its segment', 'forecast: forecast']));
  });

  it("come from today's file until tomorrow's is posted", async () => {
    const market = openNyiso('2026-12-20T12:00Z', { '20261220isolf.csv': sixDays('2026-12-20') });
    const series = await readLoad(market, range('2026-12-21T05:00Z', '2026-12-27T05:00Z'));
    expect(forecastFiles(rowsOf(series))).toEqual([
      ['12-21', undefined, 20],
      ['12-22', undefined, 20],
      ['12-23', undefined, 20],
      ['12-24', undefined, 20],
      ['12-25', undefined, 20],
    ]);
    expect(series.gaps).toMatchObject([
      { startMs: utc('2026-12-26T05:00Z'), availableFromMs: utc('2026-12-20T12:15Z') },
    ]);
  });

  it("don't stand in for demand of a time gone by", async () => {
    const market = openNyiso(NOON, {
      '20261218isolf.csv': sent(forecastDay('2026-12-18')),
      '20261220isolf.csv': sent(forecastDay('2026-12-20')),
    });
    const past = await readLoad(market, wholeDay('2026-12-18'));
    expect(rowsOf(past)).toEqual(
      startsIn(...dayOf('2026-12-18'), 60).map((startMs) => ({
        startMs,
        lengthSec: 3600,
        dayAheadForecastMw: stamp5(startMs),
        latestForecastMw: stamp5(startMs),
      })),
    );
    expect(gapsOf(past)).toEqual(['missing_upstream 2026-12-18T05:00Z..2026-12-19T05:00Z']);
    // Today has no demand file yet. The morning is still a gap.
    const today = await readLoad(market, wholeDay('2026-12-20'));
    expect(startsOf(rowsOf(today))).toEqual(steps('2026-12-20T05:00Z', '2026-12-21T05:00Z', 60));
    expect(gapsOf(today)).toEqual(['not_published_yet 2026-12-20T05:00Z..2026-12-20T17:00Z']);
  });
});

describe('generation', () => {
  it('is by fuel, with the end of the interval as its label and no last line break', async () => {
    const market = openNyiso('2026-12-26T17:00Z', {
      '20261223rtfuelmix.csv': sentFixture('nyiso-fuel-mix-20261223.csv'),
    });
    const series = await readGeneration(market, wholeDay('2026-12-23'));
    const rows = rowsOf(series);
    expect(startsOf(rows)).toEqual([
      '2026-12-23T05:00Z',
      '2026-12-23T05:05Z',
      '2026-12-24T04:50Z',
      '2026-12-24T04:55Z',
    ]);
    // `other` is Other Fossil Fuels and Other Renewables together. NYISO reports no solar.
    expect(rows[0]?.mw).toEqual({
      dual_fuel: 2264,
      natural_gas: 2841,
      nuclear: 3353,
      other: 221,
      wind: 1816,
      hydro: 2652,
    });
    expect(rows[3]?.mw).toMatchObject({ dual_fuel: 2095, wind: 2497, hydro: 2305 });
    expect(gapsOf(series)).toEqual(['missing_upstream 2026-12-23T05:10Z..2026-12-24T04:50Z']);
    expect(series.segments).toMatchObject([{ basis: 'telemetry' }]);
    expect(market.asked().map(String)).toEqual([
      'https://mis.nyiso.com/public/csv/rtfuelmix/20261223rtfuelmix.csv',
    ]);
  });

  it('keeps a fuel it has no name for, and leaves out one without a number', async () => {
    const mwAt = (_: number, fuel: string) => (fuel === 'Wind' ? '' : 50);
    const ends = endsIn('2026-12-19T05:00Z', '2026-12-19T05:05Z', 5);
    const file = fuelMixFile(ends, mwAt, ['Nuclear', 'Wind', 'Tidal']);
    const market = openNyiso(NOON, { '20261219rtfuelmix.csv': sent(file) });
    const series = await readGeneration(market, range('2026-12-19T05:00Z', '2026-12-19T05:05Z'));
    expect(rowsOf(series).map(({ mw }) => mw)).toEqual([{ nuclear: 50, unknown: 50 }]);
  });

  it('adds up two fuels that are one here', async () => {
    // From the first reading labeled 01/05/2016 03:20.
    const mw: Record<string, number> = { 'Other Fossil Fuels': 86, 'Other Renewables': 290 };
    const ends = endsIn('2026-12-19T05:00Z', '2026-12-19T05:10Z', 5);
    const file = fuelMixFile(ends, (_, fuel) => mw[fuel] ?? '', Object.keys(mw));
    const market = openNyiso(NOON, { '20261219rtfuelmix.csv': sent(file) });
    const series = await readGeneration(market, range('2026-12-19T05:00Z', '2026-12-19T05:10Z'));
    expect(rowsOf(series).map((row) => row.mw)).toEqual([{ other: 376 }, { other: 376 }]);
  });

  it("goes from a month's archive to the days after it and to today without a seam", async () => {
    const now = '2026-12-02T17:00Z';
    const today = fuelMixFile(endsIn('2026-12-02T05:00Z', now, 5), stamp5);
    const market = openNyiso(now, {
      '20261101rtfuelmix_csv.zip': archiveOf(datesFrom('2026-11-27', 4), 'rtfuelmix', fuelMixDay),
      '20261201rtfuelmix.csv': sent(fuelMixDay('2026-12-01')),
      '20261202rtfuelmix.csv': sent(today, now),
    });
    const series = await readGeneration(market, range('2026-11-27T05:00Z', now));
    expect(gapsOf(series)).toEqual([]);
    expect(startsOf(rowsOf(series))).toEqual(steps('2026-11-27T05:00Z', now, 5));
    for (const row of rowsOf(series)) expect(row.mw.nuclear).toBe(stamp5(endMsOf(row)));
    expect(askedFiles(market)).toHaveLength(3);
  });

  it.each([
    ['of today', NOON, '2026-12-20T16:55Z'],
    ['of the day before, just after midnight', '2026-12-20T05:03Z', '2026-12-20T04:55Z'],
  ])('of the latest interval is the newest one, %s', async (_, now, start) => {
    const ends = endsIn('2026-12-20T05:00Z', NOON, 5).filter((ms) => ms <= utc(now));
    const market = openNyiso(now, {
      '20261219rtfuelmix.csv': sent(fuelMixDay('2026-12-19')),
      ...(ends.length > 0 && { '20261220rtfuelmix.csv': sent(fuelMixFile(ends, stamp5)) }),
    });
    const rows = rowsOf(await readGeneration(market, LATEST));
    expect(startsOf(rows)).toEqual([start]);
  });
});

// The hour from 02:00 to 03:00 is missing on the first date, and from 01:00 to 02:00 comes twice on the
// second. No saved forecast file covers either day: the label is taken to be left out, and to come
// twice, as in the day-ahead price files.
describe.each([
  ['2026-03-08', '2026-03-08T05:00Z', '2026-03-09T04:00Z', 23],
  ['2026-11-01', '2026-11-01T04:00Z', '2026-11-02T05:00Z', 25],
])('the clock change of %s', (date, start, end, hours) => {
  const next = datesFrom(date, 2)[1] ?? '';
  const all: Record<string, Answer> = {
    [`${compact(date)}pal.csv`]: sent(loadDay(date)),
    [`${compact(next)}pal.csv`]: sent(loadDay(next)),
    [`${compact(date)}isolf.csv`]: sent(forecastDay(date)),
    [`${compact(date)}rtfuelmix.csv`]: sent(fuelMixDay(date)),
  };

  it('leaves no hole in demand and puts each forecast on its own hour', async () => {
    const series = await readLoad(openNyiso(NOON, all), range(start, end), NEW_YORK_CITY);
    const rows = rowsOf(series);
    expect(rows).toHaveLength(hours * 12);
    expect(startsOf(rows)).toEqual(steps(start, end, 5));
    expect(gapsOf(series)).toEqual([]);
    for (const row of rows) {
      expect(row.demandMw).toBe(stamp5(endMsOf(row)));
      expect(row.dayAheadForecastMw).toBe(stamp5(hourOf(row.startMs)));
    }
  });

  it('leaves no hole in generation', async () => {
    const series = await readGeneration(openNyiso(NOON, all), range(start, end));
    const rows = rowsOf(series);
    expect(rows).toHaveLength(hours * 12);
    expect(startsOf(rows)).toEqual(steps(start, end, 5));
    expect(gapsOf(series)).toEqual([]);
    for (const row of rows) expect(row.mw.wind).toBe(stamp5(endMsOf(row)));
  });
});

it('tells a hole in what today has so far from what is still to come', async () => {
  // Nothing from 05:15 to 05:30, and the newest interval ends at 05:35.
  const ends = ['05:05', '05:10', '05:15', '05:35'].map((time) => utc(`2026-12-20T${time}Z`));
  const market = openNyiso('2026-12-20T06:30Z', {
    '20261220pal.csv': sent(loadFile(ends, () => 100)),
    '20261220isolf.csv': sent(forecastDay('2026-12-20')),
    '20261220rtfuelmix.csv': sent(fuelMixFile(ends, () => 100)),
  });
  const window = range('2026-12-20T05:00Z', '2026-12-20T06:00Z');
  const expected = [
    'missing_upstream 2026-12-20T05:15Z..2026-12-20T05:30Z',
    'not_published_yet 2026-12-20T05:35Z..2026-12-20T06:00Z',
  ];
  const load = await readLoad(market, window);
  // The hour that is over still has its forecast, which is no demand.
  expect(rowsOf(load).at(-1)).toEqual({
    startMs: utc('2026-12-20T05:35Z'),
    lengthSec: 1500,
    dayAheadForecastMw: stamp5(utc('2026-12-20T05:00Z')),
    latestForecastMw: stamp5(utc('2026-12-20T05:00Z')),
  });
  expect(gapsOf(load)).toEqual(expected);
  expect(gapsOf(await readGeneration(market, window))).toEqual(expected);
});

it('says when the first interval of a new day comes', async () => {
  const market = openNyiso('2026-12-20T05:03Z', {});
  const window = wholeDay('2026-12-20');
  const expected = [
    {
      startMs: utc('2026-12-20T05:00Z'),
      endMs: utc('2026-12-21T05:00Z'),
      reason: 'not_published_yet',
      availableFromMs: utc('2026-12-20T05:05Z'),
    },
  ];
  expect((await readLoad(market, window)).gaps).toEqual(expected);
  expect((await readGeneration(market, window)).gaps).toEqual(expected);
});

describe('what NYISO covers', () => {
  const PJM = { authority: 'PJM', key: 'PJM' };

  it('is its own area and zones, and generation for the whole only', async () => {
    const market = openNyiso(NOON, {});
    const window = wholeDay('2026-12-19');
    await expect(readLoad(market, window, PJM)).rejects.toThrow('NYISO has no feed for PJM.');
    await expect(readGeneration(market, window, NEW_YORK_CITY)).rejects.toThrow(
      'NYISO has no feed for NYIS:ZONJ.',
    );
    expect(askedFiles(market)).toEqual([]);

    const { coverage } = market.module;
    const nowMs = utc(NOON);
    expect(coverage('load', PJM, nowMs)).toBeUndefined();
    expect(coverage('generation', NEW_YORK_CITY, nowMs)).toBeUndefined();
    // Forecasts reach five days past today.
    expect(coverage('load', NEW_YORK_CITY, nowMs)).toEqual({
      startMs: utc('2018-06-01T04:00Z'),
      endMs: utc('2026-12-26T05:00Z'),
    });
    expect(coverage('generation', { authority: 'NYIS', key: 'NYIS' }, nowMs)).toEqual({
      startMs: utc('2016-01-01T05:00Z'),
      endMs: nowMs,
    });
  });

  it('starts in June 2018 for demand and in 2016 for generation', async () => {
    const market = openMarket(createNyiso, NOON, siteWith({}));
    const load = await readLoad(market, range('2018-05-30T04:00Z', '2018-06-01T04:00Z'));
    const mix = await readGeneration(market, range('2015-12-30T05:00Z', '2016-01-01T05:00Z'));
    expect([...gapsOf(load), ...gapsOf(mix)]).toEqual([
      'before_history 2018-05-30T04:00Z..2018-06-01T04:00Z',
      'before_history 2015-12-30T05:00Z..2016-01-01T05:00Z',
    ]);
    expect(askedFiles(market)).toEqual([]);
  });
});
