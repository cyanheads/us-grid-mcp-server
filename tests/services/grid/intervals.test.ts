/**
 * @fileoverview Hourly means and summaries, weighted by time. The uneven hour is NYISO's 08:00 to
 * 09:00 on 2026-11-05, with six labels off the five-minute grid. Expected means are worked by hand or
 * by exact fractions outside this project.
 * @module tests/services/grid/intervals
 */

import { describe, expect, it } from 'vitest';
import {
  forecastError,
  holesIn,
  hourlyGeneration,
  hourlyLoad,
  hourlyPrices,
  summarizeGeneration,
  summarizeLoad,
  summarizePrices,
  totalMw,
  wholeHourPrices,
} from '@/services/grid/intervals.js';
import type { GenerationRow, PriceRow } from '@/services/grid/types.js';
import { utc } from '../../helpers/clock.js';
import { fixtureRows, usDateTime } from '../../helpers/fixtures.js';
import { load, price, segment, series, span } from '../../helpers/series.js';

/** Eastern Standard Time, which the November day in the fixture is on. */
const EST_OFFSET_MS = 5 * 3_600_000;

/** Every label ends an interval that began at the label before it. */
function nyisoHour(): PriceRow[] {
  const labels = fixtureRows('nyiso-realtime-zone-20261105-hour.csv').map((cells) => ({
    endMs: usDateTime(cells[0] ?? '') + EST_OFFSET_MS,
    price: Number(cells[3]),
    loss: Number(cells[4]),
  }));
  return labels.slice(1).map(({ endMs, loss, price: usd }, index) => {
    const startMs = labels[index]?.endMs ?? Number.NaN;
    return { startMs, lengthSec: (endMs - startMs) / 1000, price: usd, loss };
  });
}

const generation = (
  start: string,
  minutes: number,
  mw: GenerationRow['mw'],
  values: Partial<GenerationRow> = {},
): GenerationRow => ({ startMs: utc(start), lengthSec: minutes * 60, mw, ...values });

describe('hourlyPrices', () => {
  it("weights NYISO's uneven intervals by their length", () => {
    const rows = nyisoHour();
    expect(rows).toHaveLength(18);
    const [hour, ...more] = hourlyPrices(rows);
    expect(more).toEqual([]);
    expect(hour).toMatchObject({ startMs: utc('2026-11-05T13:00Z'), lengthSec: 3600 });
    // The plain average of the 18 rows is 28.2906.
    expect(hour?.price).toBeCloseTo(28.337541666666667, 10);
    expect(hour?.loss).toBeCloseTo(1.44355, 10);
  });

  it('says how much of an hour with a hole had prices, and averages only that', () => {
    const rows = [
      price('2026-12-23T10:00Z', 15, 20),
      price('2026-12-23T10:30Z', 5, 60),
      price('2026-12-23T12:45Z', 15, 7),
    ];
    // (20 × 15 + 60 × 5) / 20. The empty hour from 11:00 has no row.
    expect(hourlyPrices(rows)).toEqual([
      { startMs: utc('2026-12-23T10:00Z'), lengthSec: 1200, price: 30 },
      { startMs: utc('2026-12-23T12:00Z'), lengthSec: 900, price: 7 },
    ]);
  });

  it('divides a row that crosses the hour, however many hours it crosses', () => {
    const rows = [price('2026-12-23T10:50Z', 20, 30), price('2026-12-23T11:10Z', 120, 90)];
    expect(hourlyPrices(rows)).toEqual([
      { startMs: utc('2026-12-23T10:00Z'), lengthSec: 600, price: 30 },
      // (30 × 10 + 90 × 50) / 60
      { startMs: utc('2026-12-23T11:00Z'), lengthSec: 3600, price: 80 },
      { startMs: utc('2026-12-23T12:00Z'), lengthSec: 3600, price: 90 },
      { startMs: utc('2026-12-23T13:00Z'), lengthSec: 600, price: 90 },
    ]);
  });

  it('averages a component over the intervals that publish it', () => {
    const rows = [
      price('2026-12-23T10:00Z', 30, 40, { energy: 35, congestion: 5, loss: 0 }),
      price('2026-12-23T10:30Z', 30, 50),
    ];
    const [hour] = hourlyPrices(rows);
    expect(hour).toEqual({
      startMs: utc('2026-12-23T10:00Z'),
      lengthSec: 3600,
      price: 45,
      energy: 35,
      congestion: 5,
      loss: 0,
    });
    expect(hour).not.toHaveProperty('ghg');
  });

  it("returns an hourly source's rows as they are", () => {
    const rows = [price('2026-12-23T10:00Z', 60, 0.1 + 0.2), price('2026-12-23T11:00Z', 60, -3.33)];
    const hours = hourlyPrices(rows);
    expect(hours[0]).toBe(rows[0]);
    expect(hours[1]).toBe(rows[1]);
  });

  it('keeps 25 hours of the day that repeats one', () => {
    const startMs = utc('2026-11-01T04:00Z');
    const rows = Array.from({ length: 300 }, (_, index) => ({
      startMs: startMs + index * 300_000,
      lengthSec: 300,
      price: Math.floor(index / 12),
    }));
    expect(hourlyPrices(rows).map((row) => row.price)).toEqual(
      Array.from({ length: 25 }, (_, hour) => hour),
    );
  });

  it('has nothing for no rows', () => {
    expect(hourlyPrices([])).toEqual([]);
  });
});

describe('wholeHourPrices', () => {
  /** Five-minute prices of the hour from 10:00, 0 to 11, without the ones at these steps. */
  const fives = (...missing: number[]) =>
    Array.from({ length: 12 }, (_, step) => step)
      .filter((step) => !missing.includes(step))
      .map((step) => ({
        startMs: utc('2026-12-23T10:00Z') + step * 300_000,
        lengthSec: 300,
        price: step,
      }));

  it('are the means of hours that have all of their prices', () => {
    expect(wholeHourPrices(fives())).toEqual([price('2026-12-23T10:00Z', 60, 5.5)]);
    const uneven = [
      { ...price('2026-12-23T10:00Z', 45, 10), lengthSec: 2_595 },
      { startMs: utc('2026-12-23T10:43:15Z'), lengthSec: 1_005, price: 100 },
    ];
    // (10 × 2,595 + 100 × 1,005) / 3,600
    expect(wholeHourPrices(uneven)).toEqual([price('2026-12-23T10:00Z', 60, 35.125)]);
  });

  it.each([
    ['the first', [0]],
    ['one in the middle', [6]],
    ['the last', [11]],
    ['all but one', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]],
  ])('leave out an hour that lacks %s of its prices, and keep the next', (_, missing) => {
    const next = price('2026-12-23T11:00Z', 60, 7);
    expect(wholeHourPrices([...fives(...missing), next])).toEqual([next]);
  });
});

describe('hourlyLoad', () => {
  it('compares demand with the forecast for the same minutes of an hour in progress', () => {
    const rows = [
      load('2026-12-23T10:00Z', 20, { demandMw: 100, dayAheadForecastMw: 110 }),
      load('2026-12-23T10:20Z', 40, { dayAheadForecastMw: 200 }),
    ];
    expect(hourlyLoad(rows)).toEqual([
      {
        startMs: utc('2026-12-23T10:00Z'),
        lengthSec: 1200,
        demandMw: 100,
        dayAheadForecastMw: 110,
      },
    ]);
  });

  it('averages the forecasts of an hour with no demand yet', () => {
    const rows = [
      load('2026-12-23T10:00Z', 30, { latestForecastMw: 100, dayAheadForecastMw: 90 }),
      load('2026-12-23T10:30Z', 30, { latestForecastMw: 200 }),
    ];
    expect(hourlyLoad(rows)).toEqual([
      {
        startMs: utc('2026-12-23T10:00Z'),
        lengthSec: 3600,
        latestForecastMw: 150,
        dayAheadForecastMw: 90,
      },
    ]);
  });

  it('marks an hour estimated when any measured part of it is', () => {
    const rows = [
      load('2026-12-23T10:00Z', 30, { demandMw: 100 }),
      load('2026-12-23T10:30Z', 30, { demandMw: 200, estimated: true, reportedDemandMw: 900 }),
      load('2026-12-23T11:00Z', 30, { demandMw: 100 }),
      load('2026-12-23T11:30Z', 30, { estimated: true, latestForecastMw: 5 }),
    ];
    const [marked, clean] = hourlyLoad(rows);
    expect(marked).toMatchObject({ demandMw: 150, estimated: true, reportedDemandMw: 900 });
    expect(clean).toEqual({ startMs: utc('2026-12-23T11:00Z'), lengthSec: 1800, demandMw: 100 });
  });
});

describe('hourlyGeneration', () => {
  it('splits emissions at clock boundaries and adds positive generation before netting storage', () => {
    const rows = [
      generation(
        '2026-12-23T09:45Z',
        30,
        { coal: 100, battery: 100 },
        { emissions: { pounds: 100_000, positiveMwh: 100 } },
      ),
      generation(
        '2026-12-23T10:15Z',
        45,
        { wind: 100, battery: -100 },
        { emissions: { pounds: 0, positiveMwh: 75 } },
      ),
    ];
    expect(hourlyGeneration(rows).map((row) => row.emissions)).toEqual([
      { pounds: 50_000, positiveMwh: 50 },
      { pounds: 50_000, positiveMwh: 125 },
    ]);
    const within = span('2026-12-23T10:00Z', '2026-12-23T10:45Z');
    expect(summarizeGeneration(series(rows), within)?.emissions).toEqual({
      pounds: 50_000,
      positiveMwh: 100,
    });
    const unestimated = [rows[0]!, generation('2026-12-23T10:15Z', 45, { unknown: 10 })];
    expect(hourlyGeneration(unestimated)[1]).not.toHaveProperty('emissions');
    expect(summarizeGeneration(series(unestimated), within)).not.toHaveProperty('emissions');
    expect(
      summarizeGeneration(series(rows), span('2026-12-23T09:00Z', '2026-12-23T11:00Z')),
    ).not.toHaveProperty('emissions');
  });

  it('averages each fuel over the intervals that report it, and imports beside them', () => {
    const rows = [
      generation('2026-12-23T10:00Z', 45, { wind: 100, battery: -40 }, { importsMw: 10 }),
      generation(
        '2026-12-23T10:45Z',
        15,
        { wind: 500, coal: 8 },
        { importsMw: 50, estimatedFuels: ['coal'] },
      ),
    ];
    expect(hourlyGeneration(rows)).toEqual([
      {
        startMs: utc('2026-12-23T10:00Z'),
        lengthSec: 3600,
        mw: { wind: 200, battery: -40, coal: 8 },
        importsMw: 20,
        estimatedFuels: ['coal'],
      },
    ]);
  });

  it('totals the fuels, with charging taken off and imports left out', () => {
    expect(totalMw(generation('2026-12-23T10:00Z', 5, { wind: 100, battery: -40 }))).toBe(60);
    expect(totalMw(generation('2026-12-23T10:00Z', 5, { wind: 1 }, { importsMw: 9 }))).toBe(1);
    expect(totalMw(generation('2026-12-23T10:00Z', 5, {}))).toBe(0);
  });
});

describe('forecastError', () => {
  it('is demand minus the day-ahead forecast, or the latest where there is no other', () => {
    const at = '2026-12-23T10:00Z';
    const both = load(at, 60, { demandMw: 100, dayAheadForecastMw: 120, latestForecastMw: 99 });
    expect(forecastError(both)).toEqual({ basis: 'day_ahead', errorMw: -20 });
    expect(forecastError(load(at, 60, { demandMw: 100, latestForecastMw: 99 }))).toEqual({
      basis: 'latest',
      errorMw: 1,
    });
  });

  it('is absent without demand or without a forecast', () => {
    expect(forecastError(load('2026-12-23T10:00Z', 60, { demandMw: 1 }))).toBeUndefined();
    expect(forecastError(load('2026-12-23T10:00Z', 60, { dayAheadForecastMw: 1 }))).toBeUndefined();
  });

  it('is absent where EIA filled in the demand, often with the forecast itself', () => {
    // MISO at 01:00 Eastern on 2026-01-24, in EIA's file.
    const filled = { demandMw: 85_008, dayAheadForecastMw: 85_008, estimated: true };
    expect(forecastError(load('2026-01-24T06:00Z', 60, filled))).toBeUndefined();
  });
});

describe('summarizePrices', () => {
  const window = span('2026-12-23T10:00Z', '2026-12-23T12:00Z');

  it('uses native rows, so a five-minute spike stays the maximum', () => {
    const rows = [
      price('2026-12-23T10:00Z', 55, 20, { congestion: 2 }),
      price('2026-12-23T10:55Z', 5, 2000, { congestion: 1900 }),
      price('2026-12-23T11:00Z', 30, -5),
    ];
    const summary = summarizePrices(series(rows), window);
    expect(summary).toEqual({
      intervals: 3,
      minutesCovered: 90,
      minutesExpected: 120,
      // (20 × 55 + 2000 × 5 − 5 × 30) / 90
      mean: expect.closeTo(10_950 / 90, 10),
      // (2 × 55 + 1900 × 5) / 60
      meanCongestion: expect.closeTo(9_610 / 60, 10),
      min: rows[2],
      max: rows[1],
      negativeIntervals: 1,
      negativeMinutes: 30,
    });
  });

  it('takes the earliest of equal extremes and counts zero as not negative', () => {
    const rows = [
      price('2026-12-23T10:00Z', 5, 0),
      price('2026-12-23T10:05Z', 5, 9),
      price('2026-12-23T10:10Z', 5, 0),
      price('2026-12-23T10:15Z', 5, 9),
    ];
    const summary = summarizePrices(series(rows), window);
    expect(summary?.min).toBe(rows[0]);
    expect(summary?.max).toBe(rows[1]);
    expect(summary?.negativeIntervals).toBe(0);
  });

  it('counts only the minutes inside the window', () => {
    const rows = [price('2026-12-23T09:30Z', 60, 1), price('2026-12-23T11:45Z', 60, 1)];
    expect(summarizePrices(series(rows), window)).toMatchObject({
      minutesCovered: 45,
      minutesExpected: 120,
    });
  });

  it('weighs a price that reaches past the window by its time inside', () => {
    const rows = [
      price('2026-12-23T09:30Z', 60, -10, { congestion: -30 }),
      price('2026-12-23T10:30Z', 60, 20, { congestion: 0 }),
      price('2026-12-23T11:30Z', 60, -40, { congestion: -30 }),
    ];
    expect(summarizePrices(series(rows), window)).toMatchObject({
      minutesCovered: 120,
      // (−10 × 30 + 20 × 60 − 40 × 30) / 120
      mean: -2.5,
      meanCongestion: -15,
      negativeIntervals: 2,
      negativeMinutes: 60,
    });
  });

  it('reads every segment', () => {
    const early = price('2026-12-23T10:00Z', 60, 10);
    const late = price('2026-12-23T11:00Z', 60, 30);
    const both = { gaps: [], segments: [segment([early]), segment([late])] };
    expect(summarizePrices(both, window)).toMatchObject({ intervals: 2, mean: 20, max: late });
  });

  it('is absent for a series with no rows', () => {
    expect(summarizePrices(series([]), window)).toBeUndefined();
  });
});

describe('summarizeLoad', () => {
  const window = span('2026-12-23T10:00Z', '2026-12-23T14:00Z');
  const nowMs = utc('2026-12-23T12:30Z');

  it('separates what was measured from what is only forecast', () => {
    const rows = [
      load('2026-12-23T10:00Z', 60, {
        demandMw: 100,
        dayAheadForecastMw: 90,
        latestForecastMw: 500,
        netInterchangeMw: -7,
      }),
      // Past, with only a forecast: a hole.
      load('2026-12-23T11:00Z', 60, { dayAheadForecastMw: 80 }),
      // In progress.
      load('2026-12-23T12:00Z', 60, { dayAheadForecastMw: 300, latestForecastMw: 310 }),
      load('2026-12-23T13:00Z', 30, { dayAheadForecastMw: 320 }),
    ];
    expect(summarizeLoad(series(rows), window, nowMs)).toEqual({
      minutesCovered: 60 + 60 + 30,
      minutesExpected: 240,
      errorRows: 1,
      estimatedRows: 0,
      peak: {
        startMs: utc('2026-12-23T10:00Z'),
        mw: 100,
        dayAheadForecastMw: 90,
        errorMw: 10,
        netInterchangeMw: -7,
      },
      forecastPeak: { basis: 'latest', mw: 500, startMs: utc('2026-12-23T10:00Z') },
      meanDemandMw: 100,
      meanErrorMw: 10,
      meanAbsoluteErrorMw: 10,
      errorBasis: 'day_ahead',
    });
  });

  it('counts a forecast hour that ends right now as past', () => {
    const rows = [load('2026-12-23T11:30Z', 60, { latestForecastMw: 1 })];
    expect(summarizeLoad(series(rows), window, nowMs)?.minutesCovered).toBe(0);
    expect(summarizeLoad(series(rows), window, nowMs - 1)?.minutesCovered).toBe(60);
  });

  it('weights errors by time, keeps their sign apart from their size, and says the bases mix', () => {
    const rows = [
      load('2026-12-23T10:00Z', 60, { demandMw: 110, dayAheadForecastMw: 100 }),
      load('2026-12-23T11:00Z', 20, { demandMw: 70, latestForecastMw: 100 }),
      load('2026-12-23T11:20Z', 40, { demandMw: 70, estimated: true }),
    ];
    expect(summarizeLoad(series(rows), window, nowMs)).toMatchObject({
      errorBasis: 'mixed',
      errorRows: 2,
      estimatedRows: 1,
      meanErrorMw: 0,
      // (10 × 60 + 30 × 20) / 80
      meanAbsoluteErrorMw: 15,
      meanDemandMw: 90,
    });
  });

  it('weighs an hour that reaches past the window by its time inside', () => {
    const rows = [
      load('2026-12-23T09:30Z', 60, { demandMw: 100, dayAheadForecastMw: 70 }),
      load('2026-12-23T10:30Z', 90, { demandMw: 60, dayAheadForecastMw: 70 }),
    ];
    expect(summarizeLoad(series(rows), window, nowMs)).toMatchObject({
      minutesCovered: 120,
      meanDemandMw: 70,
      // (30 × 30 − 10 × 90) / 120
      meanErrorMw: 0,
      meanAbsoluteErrorMw: 15,
    });
  });

  it('leaves filled demand out of the errors, and marks a peak that is one', () => {
    const rows = [
      load('2026-12-23T10:00Z', 60, { demandMw: 90, dayAheadForecastMw: 100 }),
      load('2026-12-23T11:00Z', 60, { demandMw: 120, dayAheadForecastMw: 120, estimated: true }),
    ];
    const summary = summarizeLoad(series(rows), window, nowMs);
    expect(summary).toMatchObject({ errorRows: 1, estimatedRows: 1, meanAbsoluteErrorMw: 10 });
    expect(summary?.peak).toEqual({
      startMs: utc('2026-12-23T11:00Z'),
      mw: 120,
      dayAheadForecastMw: 120,
      estimated: true,
    });
  });

  it('takes the earliest of equal peaks', () => {
    const rows = [
      load('2026-12-23T10:00Z', 60, { demandMw: 5, latestForecastMw: 6 }),
      load('2026-12-23T11:00Z', 60, { demandMw: 5, latestForecastMw: 6 }),
    ];
    const summary = summarizeLoad(series(rows), window, nowMs);
    expect(summary?.peak?.startMs).toBe(utc('2026-12-23T10:00Z'));
    expect(summary?.forecastPeak?.startMs).toBe(utc('2026-12-23T10:00Z'));
  });

  it('finds a peak below zero, and is absent for a series with no rows', () => {
    const rows = [load('2026-12-23T10:00Z', 60, { demandMw: -4 })];
    expect(summarizeLoad(series(rows), window, nowMs)?.peak?.mw).toBe(-4);
    expect(summarizeLoad(series([]), window, nowMs)).toBeUndefined();
  });
});

describe('summarizeGeneration', () => {
  const window = span('2026-12-23T10:00Z', '2026-12-23T11:00Z');

  it('ranks fuels and shares out only what is generated', () => {
    const rows = [
      generation('2026-12-23T10:00Z', 30, { solar: 0, wind: 100, battery: -50, coal: 300 }),
      generation('2026-12-23T10:30Z', 30, { solar: 0, wind: 300, battery: -150, coal: 300 }),
    ];
    expect(summarizeGeneration(series(rows), window)).toEqual({
      minutesCovered: 60,
      minutesExpected: 60,
      averageTotalMw: 400,
      fuels: [
        { fuel: 'coal', averageMw: 300, share: 0.6 },
        { fuel: 'wind', averageMw: 200, share: 0.4 },
        { fuel: 'solar', averageMw: 0, share: 0 },
        { fuel: 'battery', averageMw: -100 },
      ],
    });
  });

  it('gives no share when nothing is generated', () => {
    const rows = [generation('2026-12-23T10:00Z', 60, { battery: -50, solar: 0 })];
    expect(summarizeGeneration(series(rows), window)?.fuels).toEqual([
      { fuel: 'solar', averageMw: 0 },
      { fuel: 'battery', averageMw: -50 },
    ]);
  });

  it('has fuels that add up to the total when a source lists one of them under other', () => {
    const half = span('2026-12-23T10:00Z', '2026-12-23T12:00Z');
    const rows = [
      generation('2026-12-23T10:00Z', 60, { coal: 800, hydro: 100, other: 100 }),
      generation('2026-12-23T11:00Z', 60, { coal: 800, other: 200 }),
    ];
    expect(summarizeGeneration(series(rows), half)).toMatchObject({
      averageTotalMw: 1000,
      fuels: [
        { fuel: 'coal', averageMw: 800, share: 0.8 },
        { fuel: 'other', averageMw: 150, share: 0.15 },
        { fuel: 'hydro', averageMw: 50, share: 0.05 },
      ],
    });
  });

  it('spreads a fuel that ran for one hour in four over all four', () => {
    // EIA leaves New England's coal blank in the hours it doesn't run.
    const day = span('2026-12-23T10:00Z', '2026-12-23T14:00Z');
    const rows = [
      generation('2026-12-23T10:00Z', 180, { natural_gas: 900 }),
      generation('2026-12-23T13:00Z', 60, { natural_gas: 500, coal: 400 }),
    ];
    expect(summarizeGeneration(series(rows), day)).toMatchObject({
      averageTotalMw: 900,
      fuels: [
        { fuel: 'natural_gas', averageMw: 800 },
        { fuel: 'coal', averageMw: 100 },
      ],
    });
  });

  it('weighs an hour that reaches past the window by its time inside', () => {
    const rows = [
      generation('2026-12-23T09:30Z', 60, { solar: 100 }),
      generation('2026-12-23T10:30Z', 90, { solar: 300 }),
    ];
    expect(summarizeGeneration(series(rows), window)).toMatchObject({
      minutesCovered: 60,
      averageTotalMw: 200,
      fuels: [{ fuel: 'solar', averageMw: 200, share: 1 }],
    });
  });

  it('averages imports by time, and only when every row lists them', () => {
    const rows = [
      generation('2026-12-23T10:00Z', 45, { solar: 100 }, { importsMw: 4000 }),
      generation('2026-12-23T10:45Z', 15, { solar: 100 }, { importsMw: -2000 }),
    ];
    expect(summarizeGeneration(series(rows), window)).toMatchObject({
      averageImportsMw: 2500,
      averageTotalMw: 100,
    });
    const mixed = [generation('2026-12-23T09:00Z', 60, { solar: 100 }), ...rows];
    const longer = span('2026-12-23T09:00Z', '2026-12-23T11:00Z');
    expect(summarizeGeneration(series(mixed), longer)).not.toHaveProperty('averageImportsMw');
  });

  it('is absent for a series with no rows', () => {
    expect(summarizeGeneration(series([]), window)).toBeUndefined();
  });
});

describe('holesIn', () => {
  const window = span('2026-12-23T10:00Z', '2026-12-23T12:00Z');

  it('finds the holes before, between, and after rows', () => {
    const rows = [price('2026-12-23T10:15Z', 15, 1), price('2026-12-23T11:00Z', 30, 1)];
    expect(holesIn(rows, window)).toEqual([
      span('2026-12-23T10:00Z', '2026-12-23T10:15Z'),
      span('2026-12-23T10:30Z', '2026-12-23T11:00Z'),
      span('2026-12-23T11:30Z', '2026-12-23T12:00Z'),
    ]);
  });

  it('finds none when rows cover the window, even past its edges', () => {
    const rows = [price('2026-12-23T09:30Z', 60, 1), price('2026-12-23T10:30Z', 120, 1)];
    expect(holesIn(rows, window)).toEqual([]);
  });

  it('is the whole window without a row in it', () => {
    expect(holesIn([], window)).toEqual([window]);
    const outside = [price('2026-12-23T08:00Z', 60, 1), price('2026-12-23T13:00Z', 60, 1)];
    expect(holesIn(outside, window)).toEqual([window]);
  });
});
