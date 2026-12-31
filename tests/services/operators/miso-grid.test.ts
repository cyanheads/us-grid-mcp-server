/**
 * @fileoverview MISO's demand with its forecast, and its generation by fuel: today's, and for
 * generation the day before.
 * @module tests/services/operators/miso-grid
 */

import { logger } from '@cyanheads/mcp-ts-core/utils';
import { describe, expect, it, vi } from 'vitest';
import type { LoadRow } from '@/services/grid/types.js';
import { restoreClockAfterEach, utc } from '../../helpers/clock.js';
import {
  basesOf,
  gapsOf,
  isoMinute,
  LATEST,
  range,
  rowsOf,
  startsOf,
} from '../../helpers/market.js';
import {
  askedFor,
  dayOf,
  daysOf,
  demandAt,
  FIVE_MIN,
  forecastAt,
  fuelMix,
  HOUR,
  instants,
  mixRow,
  openMiso,
  readGeneration,
  readLoad,
  sentFixture,
  sentJson,
  totalLoad,
} from '../../helpers/miso.js';

restoreClockAfterEach();

/** Thursday 2026-12-24, 12:02 on MISO's clock. */
const NOON = '2026-12-24T17:02Z';
const TODAY = dayOf('2026-12-24');
const REGION = { authority: 'MISO', key: 'MISO' };

/** Measured demand with its hour's forecast, from one UTC time up to another. */
const measured = (start: string, end: string): LoadRow[] =>
  instants(utc(start), utc(end), FIVE_MIN).map((startMs) => ({
    startMs,
    lengthSec: 300,
    demandMw: demandAt(startMs),
    latestForecastMw: forecastAt(startMs),
  }));
/** Whole hours with a forecast alone. */
const forecast = (start: string, end: string): LoadRow[] =>
  instants(utc(start), utc(end), HOUR).map((startMs) => ({
    startMs,
    lengthSec: 3600,
    latestForecastMw: forecastAt(startMs),
  }));

describe('demand', () => {
  it('retains the forecast inside a gap between samples without replacing a partial hour', async () => {
    const labels = [utc('2026-12-24T06:00Z'), utc('2026-12-24T07:05Z')];
    const market = openMiso(NOON, { RealTimeTotalLoad: sentJson(totalLoad(labels)) });
    const series = await readLoad(market, range('2026-12-24T05:55Z', '2026-12-24T07:05Z'));
    expect(gapsOf(series)).toEqual(['missing_upstream 2026-12-24T06:00Z..2026-12-24T07:00Z']);
    expect(rowsOf(series)).toEqual([
      ...measured('2026-12-24T05:55Z', '2026-12-24T06:00Z'),
      ...forecast('2026-12-24T06:00Z', '2026-12-24T07:00Z'),
      ...measured('2026-12-24T07:00Z', '2026-12-24T07:05Z'),
    ]);
    expect(basesOf(series)).toEqual([['all: telemetry'], ['all: forecast'], ['all: telemetry']]);
  });

  it("agrees with MISO's own hourly figures when its labels are read as ends", async () => {
    // The reply was saved on 2026-12-23 at 23:52. The figures are `MISO ActualLoad (MWh)` of the same
    // day in MISO's report `20261224_rf_al.xls`, for the hours that have all twelve samples.
    const market = openMiso('2026-12-24T04:52Z', {
      RealTimeTotalLoad: sentFixture('miso-load-20261223.txt', 'application/json'),
    });
    const rows = rowsOf(await readLoad(market, dayOf('2026-12-23')));
    const hourly: Record<number, number> = {
      2: 68_212.4,
      4: 66_175.4,
      5: 66_180.5,
      7: 70_749.3,
      9: 77_150.1,
      11: 79_873.7,
      13: 80_564,
      15: 80_469.5,
      18: 82_077.1,
      19: 83_392.6,
      21: 82_542.3,
      22: 81_664.1,
    };
    for (const [hourEnding, mwh] of Object.entries(hourly)) {
      const startMs = utc('2026-12-23T05:00Z') + (Number(hourEnding) - 1) * HOUR;
      const samples = rows.filter((row) => row.startMs >= startMs && row.startMs < startMs + HOUR);
      expect(samples).toHaveLength(12);
      const mean = samples.reduce((sum, { demandMw = Number.NaN }) => sum + demandMw, 0) / 12;
      // Read as starts, `HE 7` alone is off by more than 200 MW.
      expect(Math.abs(mean - mwh)).toBeLessThan(25);
    }
  });

  it('gives a sample that MISO left out as a hole, and the forecast beside every other', async () => {
    const market = openMiso('2026-12-24T04:52Z', {
      RealTimeTotalLoad: sentFixture('miso-load-20261223.txt', 'application/json'),
    });
    const series = await readLoad(market, dayOf('2026-12-23'));
    // The labels 00:10, 02:10, 02:25, 02:35, 05:10, 07:25, 07:55, 15:50, 16:00, and 22:50 are absent.
    expect(series.gaps.every(({ endMs, startMs }) => endMs - startMs === FIVE_MIN)).toBe(true);
    expect(series.gaps.map(({ endMs, reason }) => `${reason} ${isoMinute(endMs)}`)).toEqual([
      'missing_upstream 2026-12-23T05:10Z',
      'missing_upstream 2026-12-23T07:10Z',
      'missing_upstream 2026-12-23T07:25Z',
      'missing_upstream 2026-12-23T07:35Z',
      'missing_upstream 2026-12-23T10:10Z',
      'missing_upstream 2026-12-23T12:25Z',
      'missing_upstream 2026-12-23T12:55Z',
      'missing_upstream 2026-12-23T20:50Z',
      'missing_upstream 2026-12-23T21:00Z',
      'missing_upstream 2026-12-24T03:50Z',
    ]);
    const rows = rowsOf(series);
    // `{"Time":"00:05","Value":"71306"}` and `{"HourEnding":"1","LoadForecast":"70684"}`
    expect(rows[0]).toEqual({
      startMs: utc('2026-12-23T05:00Z'),
      lengthSec: 300,
      demandMw: 71_306,
      latestForecastMw: 70_684,
    });
    // After 23:50 there is only the forecast of `HE 24`.
    expect(rows.at(-2)).toMatchObject({ startMs: utc('2026-12-24T04:45Z'), demandMw: 76_762 });
    expect(rows.at(-1)).toEqual({
      startMs: utc('2026-12-24T04:50Z'),
      lengthSec: 600,
      latestForecastMw: 77_758,
    });
  });

  it('is measured up to now, and forecast for the rest of the day', async () => {
    const market = openMiso(NOON);
    const series = await readLoad(market, TODAY);
    expect(rowsOf(series)).toEqual([
      ...measured('2026-12-24T05:00Z', '2026-12-24T17:00Z'),
      ...forecast('2026-12-24T17:00Z', '2026-12-25T05:00Z'),
    ]);
    expect(gapsOf(series)).toEqual([]);
    expect(series.segments).toMatchObject([
      { basis: 'telemetry', nativeLengthSec: 300, revision: 'not_stated' },
      { basis: 'telemetry', nativeLengthSec: 3600, revision: 'not_stated' },
    ]);
    expect(basesOf(series)).toEqual([['all: telemetry'], ['all: forecast']]);
    expect(series.segments[0]?.sources).toEqual([
      {
        source: 'MISO',
        report: 'MISO real-time total load and medium-term forecast',
        url: 'https://public-api.misoenergy.org/api/RealTimeTotalLoad',
        retrievedAtMs: utc(NOON),
      },
    ]);
    expect(askedFor(market)).toEqual(['RealTimeTotalLoad']);
  });

  it('starts the forecast inside the hour that is under way', async () => {
    const series = await readLoad(openMiso('2026-12-24T17:12Z'), TODAY);
    const [first, second] = rowsOf(series).filter(({ demandMw }) => demandMw === undefined);
    expect(first).toEqual({
      startMs: utc('2026-12-24T17:10Z'),
      lengthSec: 50 * 60,
      latestForecastMw: forecastAt(utc('2026-12-24T17:00Z')),
    });
    expect(second?.startMs).toBe(utc('2026-12-24T18:00Z'));
    expect(gapsOf(series)).toEqual([]);
  });

  it('covers one day, and says why there is nothing around it', async () => {
    const series = await readLoad(openMiso(NOON), daysOf('2026-12-23', '2026-12-25'));
    // The interval before midnight is labeled 00:00, so it comes with the new day.
    expect(startsOf(rowsOf(series))[0]).toBe('2026-12-24T04:55Z');
    expect(series.gaps).toEqual([
      {
        reason: 'before_history',
        startMs: utc('2026-12-23T05:00Z'),
        endMs: utc('2026-12-24T04:55Z'),
      },
      {
        reason: 'not_published_yet',
        startMs: utc('2026-12-25T05:00Z'),
        endMs: utc('2026-12-26T05:00Z'),
        // With the first sample of that day.
        availableFromMs: utc('2026-12-25T05:05Z'),
      },
    ]);
  });

  it("isn't taken for whole where only a forecast covers time gone by", async () => {
    // The newest sample is three hours old.
    const labels = instants(utc('2026-12-24T05:00Z'), utc('2026-12-24T14:05Z'), FIVE_MIN);
    const market = openMiso(NOON, { RealTimeTotalLoad: sentJson(totalLoad(labels)) });
    const series = await readLoad(market, TODAY);
    expect(gapsOf(series)).toEqual(['not_published_yet 2026-12-24T14:00Z..2026-12-24T17:00Z']);
    expect(rowsOf(series)).toEqual([
      ...measured('2026-12-24T05:00Z', '2026-12-24T14:00Z'),
      ...forecast('2026-12-24T14:00Z', '2026-12-25T05:00Z'),
    ]);
  });

  it('is at UTC−5 in summer, too', async () => {
    const market = openMiso('2026-07-01T16:02Z');
    const series = await readLoad(market, dayOf('2026-07-01'));
    expect(rowsOf(series)).toEqual([
      ...measured('2026-07-01T05:00Z', '2026-07-01T16:00Z'),
      ...forecast('2026-07-01T16:00Z', '2026-07-02T05:00Z'),
    ]);
  });

  it('has the newest sample as the latest, never a forecast', async () => {
    const series = await readLoad(openMiso(NOON), LATEST);
    expect(rowsOf(series)).toEqual(measured('2026-12-24T16:55Z', '2026-12-24T17:00Z'));
    expect(series.gaps).toEqual([]);
  });

  it('has none as the latest when the newest sample is hours old', async () => {
    const labels = instants(utc('2026-12-24T05:00Z'), utc('2026-12-24T14:05Z'), FIVE_MIN);
    const market = openMiso(NOON, { RealTimeTotalLoad: sentJson(totalLoad(labels)) });
    const series = await readLoad(market, LATEST);
    expect(series.segments).toEqual([]);
    expect(gapsOf(series)).toEqual(['not_published_yet 2026-12-24T17:00Z..2026-12-24T17:05Z']);
  });

  it('is for the day of the reply when that lags behind midnight', async () => {
    const labels = instants(utc('2026-12-23T05:00Z'), utc('2026-12-24T05:00Z'), FIVE_MIN);
    const lagging = { RealTimeTotalLoad: sentJson(totalLoad(labels)) };
    const market = openMiso('2026-12-24T05:02Z', lagging);
    const series = await readLoad(market, daysOf('2026-12-23', '2026-12-24'));
    expect(rowsOf(series).filter(({ demandMw }) => demandMw !== undefined)).toEqual(
      measured('2026-12-23T05:00Z', '2026-12-24T04:55Z'),
    );
    // The day's last sample is labeled midnight, and comes with the next reply.
    expect(gapsOf(series)).toEqual(['not_published_yet 2026-12-24T04:55Z..2026-12-25T05:00Z']);
    const latest = await readLoad(openMiso('2026-12-24T05:02Z', lagging), LATEST);
    expect(startsOf(rowsOf(latest))).toEqual(['2026-12-24T04:50Z']);
  });

  it('is what it is where the forecast is blank, and the other way around', async () => {
    const reply = JSON.stringify(totalLoad([utc('2026-12-24T05:05Z'), utc('2026-12-24T05:10Z')]))
      .replace(/("HourEnding":"1","LoadForecast":)"\d+"/, '$1""')
      .replace(/("Time":"00:10","Value":)"\d+"/, '$1""');
    const market = openMiso('2026-12-24T05:12Z', { RealTimeTotalLoad: sentJson(reply) });
    const rows = rowsOf(await readLoad(market, range('2026-12-24T05:00Z', '2026-12-24T07:00Z')));
    expect(rows).toEqual([
      {
        startMs: utc('2026-12-24T05:00Z'),
        lengthSec: 300,
        demandMw: demandAt(utc('2026-12-24T05:00Z')),
      },
      ...forecast('2026-12-24T06:00Z', '2026-12-24T07:00Z'),
    ]);
  });
});

describe('generation', () => {
  it('reads the mix as MISO sent it, with labels as starts and imports apart', async () => {
    // Seven intervals of the reply saved on 2026-12-23 at 23:52.
    const market = openMiso('2026-12-24T04:52Z', {
      Today: sentFixture('miso-fuel-20261223.txt', 'application/json'),
    });
    const rows = rowsOf(await readGeneration(market, dayOf('2026-12-23')));
    // Labeled 12:00:00 AM, 12:05:00 AM, 1:00:00 AM, 11:55:00 AM, 12:00:00 PM, 12:05:00 PM, 11:50:00 PM.
    expect(startsOf(rows)).toEqual([
      '2026-12-23T05:00Z',
      '2026-12-23T05:05Z',
      '2026-12-23T06:00Z',
      '2026-12-23T16:55Z',
      '2026-12-23T17:00Z',
      '2026-12-23T17:05Z',
      '2026-12-24T04:50Z',
    ]);
    expect(rows[0]).toEqual({
      startMs: utc('2026-12-23T05:00Z'),
      lengthSec: 300,
      mw: {
        battery: -259,
        coal: 14_273,
        natural_gas: 19_521,
        nuclear: 10_779,
        other: 155,
        solar: 4,
        wind: 26_320,
      },
      importsMw: 628,
    });
  });

  it('is yesterday and today, each from its own reply', async () => {
    const market = openMiso(NOON);
    const series = await readGeneration(market, daysOf('2026-12-22', '2026-12-24'));
    // The label 12:00 is the start of an interval that isn't over.
    expect(rowsOf(series)).toEqual(
      instants(utc('2026-12-23T05:00Z'), utc('2026-12-24T17:05Z'), FIVE_MIN).map(mixRow),
    );
    expect(gapsOf(series)).toEqual([
      'before_history 2026-12-22T05:00Z..2026-12-23T05:00Z',
      'not_published_yet 2026-12-24T17:05Z..2026-12-25T05:00Z',
    ]);
    expect(series.segments).toMatchObject([
      {
        basis: 'telemetry',
        nativeLengthSec: 300,
        sources: [
          {
            report: 'MISO fuel mix, 2026-12-23',
            url: 'https://public-api.misoenergy.org/api/FuelMix/Yesterday',
          },
          {
            report: 'MISO fuel mix, 2026-12-24',
            url: 'https://public-api.misoenergy.org/api/FuelMix/Today',
          },
        ],
      },
    ]);
    expect(askedFor(market).toSorted()).toEqual(['Today', 'Yesterday']);
  });

  it.each([
    ['Yesterday', '2026-12-23'],
    ['Today', '2026-12-24'],
  ])('asks only for the day it needs: %s', async (link, date) => {
    const market = openMiso(NOON);
    await readGeneration(market, dayOf(date));
    expect(askedFor(market)).toEqual([link]);
  });

  it.each(['2026-12-20', '2026-12-26'])('asks for nothing outside those days: %s', async (date) => {
    const market = openMiso(NOON);
    const series = await readGeneration(market, dayOf(date));
    expect(series.segments).toEqual([]);
    expect(series.gaps.map(({ reason }) => reason)).toEqual([
      date < '2026-12-23' ? 'before_history' : 'not_published_yet',
    ]);
    expect(askedFor(market)).toEqual([]);
  });

  it('has a hole where an interval is left out, or has no number at all', async () => {
    const labels = instants(utc('2026-12-24T05:00Z'), utc('2026-12-24T05:20Z'), FIVE_MIN);
    const blank = JSON.stringify(fuelMix(labels))
      .replace(/("2026-12-24 12:05:00 AM","CATEGORY":"Wind","ACT":)"\d+"/, '$1""')
      .replaceAll(/("2026-12-24 12:10:00 AM","CATEGORY":"\w+","ACT":)"\d+"/g, '$1""');
    const market = openMiso('2026-12-24T05:17Z', { Today: sentJson(blank) });
    const series = await readGeneration(market, range('2026-12-24T05:00Z', '2026-12-24T05:20Z'));
    expect(rowsOf(series)).toEqual([
      mixRow(utc('2026-12-24T05:00Z')),
      { startMs: utc('2026-12-24T05:05Z'), lengthSec: 300, mw: { coal: 15_000 }, importsMw: 600 },
      mixRow(utc('2026-12-24T05:15Z')),
    ]);
    expect(gapsOf(series)).toEqual(['missing_upstream 2026-12-24T05:10Z..2026-12-24T05:15Z']);
  });

  it('counts a fuel it has never heard of as unknown, and logs its name', async () => {
    const warning = vi.spyOn(logger, 'warning');
    const mix = JSON.stringify(fuelMix([utc('2026-12-24T05:00Z')]))
      .replace('"Wind"', '"Fusion"')
      .replace('"Coal"', '"Tidal"');
    const market = openMiso('2026-12-24T05:02Z', { Today: sentJson(mix) });
    const [row] = rowsOf(await readGeneration(market, TODAY));
    expect(row?.mw).toEqual({ unknown: 15_000 + (mixRow(utc('2026-12-24T05:00Z')).mw.wind ?? 0) });
    const logged = JSON.stringify(warning.mock.calls);
    expect(logged).toContain('Fusion');
    expect(logged).toContain('Tidal');
  });

  it('has the newest interval as the latest', async () => {
    const series = await readGeneration(openMiso(NOON), LATEST);
    expect(rowsOf(series)).toEqual([mixRow(utc('2026-12-24T17:00Z'))]);
    expect(series.gaps).toEqual([]);
  });

  it("has yesterday's last interval as the latest until today has one", async () => {
    const market = openMiso('2026-12-24T05:01Z', { Today: sentJson(fuelMix([])) });
    const series = await readGeneration(market, LATEST);
    expect(rowsOf(series)).toEqual([mixRow(utc('2026-12-24T04:55Z'))]);
  });
});

describe('what the feeds cover', () => {
  it.each([
    ['2026-12-24T17:02Z', '2026-12-24T05:00Z', '2026-12-25T05:00Z', '2026-12-23T05:00Z'],
    // At 00:30 in Chicago and 01:30 in New York, it is 00:30 on MISO's clock.
    ['2026-07-01T05:30Z', '2026-07-01T05:00Z', '2026-07-02T05:00Z', '2026-06-30T05:00Z'],
    ['2026-07-01T04:30Z', '2026-06-30T05:00Z', '2026-07-01T05:00Z', '2026-06-29T05:00Z'],
  ])('is by MISO days at %s', (now, start, end, dayBefore) => {
    const { module } = openMiso(NOON);
    const nowMs = utc(now);
    expect(module.coverage('load', REGION, nowMs)).toEqual({
      startMs: utc(start),
      endMs: utc(end),
    });
    expect(module.coverage('generation', REGION, nowMs)).toEqual({
      startMs: utc(dayBefore),
      endMs: nowMs,
    });
  });

  it('is nothing for another authority', () => {
    const { module } = openMiso(NOON);
    const other = { authority: 'SWPP', key: 'SWPP' };
    expect(module.coverage('load', other, utc(NOON))).toBeUndefined();
    expect(module.coverage('generation', other, utc(NOON))).toBeUndefined();
  });
});
