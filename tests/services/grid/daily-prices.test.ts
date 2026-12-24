/**
 * @fileoverview Prices by local day, and real time against day ahead over the minutes both have. Every
 * expected mean is worked by hand from the rows beside it, which are chosen so that a plain average,
 * or one over whole hours or whole days, gives another number.
 * @module tests/services/grid/daily-prices
 */

import { describe, expect, it } from 'vitest';
import { dailyPrices, type PriceDay } from '@/services/grid/daily-prices.js';
import type { PriceRow } from '@/services/grid/types.js';
import { utc } from '../../helpers/clock.js';
import { CENTRAL, EASTERN, PACIFIC } from '../../helpers/local-time.js';
import { isoMinute, steps } from '../../helpers/market.js';
import { gap, price, segment, series, span } from '../../helpers/series.js';

/** MISO's clock. */
const EST = 'EST';

/** One price for every hour from one time up to another. */
const hours = (start: string, end: string, usd: number): PriceRow[] =>
  steps(start, end, 60).map((at) => price(at, 60, usd));

/** What a day says, with its two extremes as `price at start`. */
const told = ({ max, min, ...day }: PriceDay) => ({
  ...day,
  min: `${min.price} at ${isoMinute(min.startMs)}`,
  max: `${max.price} at ${isoMinute(max.startMs)}`,
});

describe('a local day', () => {
  it.each([
    ['24 hours', EASTERN, '2026-12-10', '2026-12-10T05:00Z', '2026-12-11T05:00Z', 1440],
    [
      '23 as clocks go ahead',
      EASTERN,
      '2026-03-08',
      '2026-03-08T05:00Z',
      '2026-03-09T04:00Z',
      1380,
    ],
    ['25 as clocks go back', EASTERN, '2026-11-01', '2026-11-01T04:00Z', '2026-11-02T05:00Z', 1500],
    ['23 in Texas', CENTRAL, '2026-03-08', '2026-03-08T06:00Z', '2026-03-09T05:00Z', 1380],
    ['25 on the Pacific', PACIFIC, '2026-11-01', '2026-11-01T07:00Z', '2026-11-02T08:00Z', 1500],
    ['24 at MISO in March', EST, '2026-03-08', '2026-03-08T05:00Z', '2026-03-09T05:00Z', 1440],
    ['24 at MISO in November', EST, '2026-11-01', '2026-11-01T05:00Z', '2026-11-02T05:00Z', 1440],
  ])('has %s', (_, zone, date, start, end, minutes) => {
    // The hour on either side is of another day, and has another price.
    const [before, after] = [utc(start) - 3_600_000, utc(end) + 3_600_000].map(isoMinute);
    if (!before || !after) throw new Error('No hour beside the day.');
    const rows = [
      price(before, 60, 900),
      ...hours(start, end, 20),
      price(isoMinute(utc(end)), 60, -900),
    ];
    const days = dailyPrices(series(rows), span(before, after), zone);
    expect(days).toHaveLength(3);
    expect(days.map(({ mean, minutesCovered }) => [mean, minutesCovered])).toEqual([
      [900, 60],
      [20, minutes],
      [-900, 60],
    ]);
    expect(days[1]).toMatchObject({ date, minutesInDay: minutes });
  });

  it('is averaged by time, and has the first interval at each extreme', () => {
    const rows = [
      price('2026-12-10T14:00Z', 45, 30),
      price('2026-12-10T14:45Z', 5, -6),
      price('2026-12-10T14:50Z', 5, 90),
      price('2026-12-10T14:55Z', 5, -6),
      price('2026-12-10T15:00Z', 5, 90),
    ];
    const window = span('2026-12-10T05:00Z', '2026-12-11T05:00Z');
    // (45 × 30 + 10 × −6 + 10 × 90) / 65. The plain average is 39.6.
    const [day, ...others] = dailyPrices(series(rows), window, EASTERN);
    expect(others).toEqual([]);
    expect(day?.mean).toBeCloseTo(2190 / 65, 10);
    expect(day && told(day)).toMatchObject({
      date: '2026-12-10',
      minutesCovered: 65,
      minutesInDay: 1440,
      min: '-6 at 2026-12-10T14:45Z',
      max: '90 at 2026-12-10T14:50Z',
    });
    expect(day).not.toHaveProperty('spread');
  });

  it('joins the segments of a series, such as preliminary and final prices', () => {
    const joined = {
      gaps: [],
      segments: [
        segment([price('2026-12-10T14:00Z', 60, 10)], { revision: 'final' }),
        segment([price('2026-12-10T15:00Z', 15, 60)], { revision: 'preliminary' }),
      ],
    };
    const window = span('2026-12-10T05:00Z', '2026-12-11T05:00Z');
    // (60 × 10 + 15 × 60) / 75
    expect(dailyPrices(joined, window, EASTERN)).toMatchObject([{ mean: 20, minutesCovered: 75 }]);
  });

  it('without a price is left out, and so is every day of an empty series', () => {
    const rows = [price('2026-12-10T14:00Z', 60, 10), price('2026-12-13T14:00Z', 60, 20)];
    const window = span('2026-12-09T05:00Z', '2026-12-15T05:00Z');
    const hole = gap('2026-12-10T15:00Z', '2026-12-13T14:00Z', 'missing_upstream');
    const days = dailyPrices(series(rows, [hole]), window, EASTERN);
    expect(days.map(({ date }) => date)).toEqual(['2026-12-10', '2026-12-13']);
    expect(dailyPrices(series<PriceRow>([]), window, EASTERN)).toEqual([]);
  });
});

describe('an interval across midnight', () => {
  // Midnight in New York is 05:00Z.
  const ROWS = [
    price('2026-12-10T04:00Z', 50, 10),
    price('2026-12-10T04:50Z', 30, 40),
    price('2026-12-10T05:20Z', 40, 70),
  ];
  const AHEAD = [price('2026-12-10T04:00Z', 60, 10), price('2026-12-10T05:00Z', 60, 50)];

  it('counts in both days, by its minutes in each', () => {
    const window = span('2026-12-10T04:00Z', '2026-12-10T06:00Z');
    expect(dailyPrices(series(ROWS), window, EASTERN, series(AHEAD)).map(told)).toEqual([
      {
        date: '2026-12-09',
        // (50 × 10 + 10 × 40) / 60
        mean: 15,
        minutesCovered: 60,
        minutesInDay: 1440,
        min: '10 at 2026-12-10T04:00Z',
        max: '40 at 2026-12-10T04:50Z',
        spread: { mean: 5, minutes: 60 },
      },
      {
        date: '2026-12-10',
        // (20 × 40 + 40 × 70) / 60
        mean: 60,
        minutesCovered: 60,
        minutesInDay: 1440,
        min: '40 at 2026-12-10T04:50Z',
        max: '70 at 2026-12-10T05:20Z',
        spread: { mean: 10, minutes: 60 },
      },
    ]);
  });

  it('counts only in the second where the window starts at midnight', () => {
    const window = span('2026-12-10T05:00Z', '2026-12-10T06:00Z');
    expect(dailyPrices(series(ROWS), window, EASTERN, series(AHEAD))).toMatchObject([
      { date: '2026-12-10', mean: 60, minutesCovered: 60, spread: { mean: 10, minutes: 60 } },
    ]);
  });

  it('counts in every day it reaches, however many', () => {
    const window = span('2026-12-10T04:00Z', '2026-12-13T05:00Z');
    const rows = [price('2026-12-10T04:00Z', 50 * 60, 25), price('2026-12-12T06:00Z', 60, 75)];
    expect(
      dailyPrices(series(rows), window, EASTERN).map((day) => [
        day.date,
        day.mean,
        day.minutesCovered,
      ]),
    ).toEqual([
      ['2026-12-09', 25, 60],
      ['2026-12-10', 25, 1440],
      ['2026-12-11', 25, 1440],
      ['2026-12-12', 50, 120],
    ]);
  });
});

describe('a window inside a day', () => {
  it('cuts the hours at its ends, in both markets', () => {
    const window = span('2026-12-10T14:30Z', '2026-12-10T16:15Z');
    const ahead = series([
      price('2026-12-10T14:00Z', 60, 10),
      price('2026-12-10T15:00Z', 60, 20),
      price('2026-12-10T16:00Z', 60, 90),
    ]);
    const realTime = series([
      price('2026-12-10T14:15Z', 30, 40),
      price('2026-12-10T14:45Z', 45, 60),
    ]);
    // (30 × 10 + 60 × 20 + 15 × 90) / 105
    const [day] = dailyPrices(ahead, window, EASTERN);
    expect(day).toMatchObject({ minutesCovered: 105, minutesInDay: 1440 });
    expect(day?.mean).toBeCloseTo(2850 / 105, 10);
    // (15 × 40 + 45 × 60) / 60, and (15 × 30 + 15 × 50 + 30 × 40) / 60 above day ahead.
    expect(dailyPrices(realTime, window, EASTERN, ahead)).toMatchObject([
      { mean: 55, minutesCovered: 60, minutesInDay: 1440, spread: { mean: 40, minutes: 60 } },
    ]);
  });

  it('that ends where the next one starts gives two parts of the day that add up to it', () => {
    const rows = series([
      ...hours('2026-12-10T05:00Z', '2026-12-10T13:00Z', 20),
      ...hours('2026-12-10T13:00Z', '2026-12-11T05:00Z', 50),
    ]);
    const parts = [
      span('2026-12-10T05:00Z', '2026-12-10T17:00Z'),
      span('2026-12-10T17:00Z', '2026-12-11T05:00Z'),
    ].flatMap((window) => dailyPrices(rows, window, EASTERN));
    // (8 × 20 + 4 × 50) / 12, then 50. The whole day is (8 × 20 + 16 × 50) / 24.
    expect(parts).toMatchObject([
      { date: '2026-12-10', mean: 30, minutesCovered: 720, minutesInDay: 1440 },
      { date: '2026-12-10', mean: 50, minutesCovered: 720, minutesInDay: 1440 },
    ]);
    const whole = dailyPrices(rows, span('2026-12-10T05:00Z', '2026-12-11T05:00Z'), EASTERN);
    expect(whole).toMatchObject([{ mean: 40, minutesCovered: 1440 }]);
  });
});

describe('real time against day ahead', () => {
  const DAY = span('2026-12-10T05:00Z', '2026-12-11T05:00Z');
  const spreads = (realTime: readonly PriceRow[], dayAhead: readonly PriceRow[], window = DAY) =>
    dailyPrices(series(realTime), window, EASTERN, series(dayAhead)).map(({ date, spread }) => [
      date,
      spread,
    ]);

  it('weights uneven intervals by their length', () => {
    const realTime = [
      price('2026-12-10T14:00Z', 4.75, 30),
      { ...price('2026-12-10T14:04Z', 0.25, 90), startMs: utc('2026-12-10T14:04:45Z') },
      price('2026-12-10T14:05Z', 55, 30),
    ];
    // (285 × 5 + 15 × 65 + 3300 × 5) / 3600 seconds
    expect(spreads(realTime, [price('2026-12-10T14:00Z', 60, 25)])).toEqual([
      ['2026-12-10', { mean: 5.25, minutes: 60 }],
    ]);
  });

  it('stops where a day still running does, inside an hour too', () => {
    const realTime = [
      ...steps('2026-12-10T10:00Z', '2026-12-10T11:00Z', 15).map((at) => price(at, 15, 30)),
      price('2026-12-10T11:00Z', 15, 90),
    ];
    const dayAhead = [
      price('2026-12-10T10:00Z', 60, 20),
      price('2026-12-10T11:00Z', 60, 60),
      price('2026-12-10T12:00Z', 60, 500),
    ];
    // (60 × 10 + 15 × 30) / 75. By whole hours it would be 20.
    expect(spreads(realTime, dayAhead)).toEqual([['2026-12-10', { mean: 14, minutes: 75 }]]);
  });

  it('leaves out what either lacks, though each mean is over all that it has', () => {
    const realTime = [
      price('2026-12-10T11:00Z', 60, 50),
      price('2026-12-10T12:00Z', 60, 100),
      price('2026-12-10T13:00Z', 60, 30),
    ];
    const dayAhead = [
      price('2026-12-10T10:00Z', 60, 5),
      price('2026-12-10T11:00Z', 60, 20),
      price('2026-12-10T13:00Z', 60, 40),
    ];
    // (30 − 10) / 2, over 11:00 and 13:00.
    expect(spreads(realTime, dayAhead)).toEqual([['2026-12-10', { mean: 10, minutes: 120 }]]);
    expect(dailyPrices(series(realTime), DAY, EASTERN)).toMatchObject([
      { mean: 60, minutesCovered: 180 },
    ]);
  });

  it('compares hours with hours, and long intervals with short ones', () => {
    const hourly = [price('2026-12-10T14:00Z', 60, 35), price('2026-12-10T15:00Z', 60, 5)];
    const quarters = [
      price('2026-12-10T14:00Z', 15, 20),
      price('2026-12-10T14:15Z', 45, 40),
      price('2026-12-10T15:00Z', 60, 10),
    ];
    expect(spreads(hourly, quarters)).toEqual([
      // (15 × 15 − 45 × 5 − 60 × 5) / 120
      ['2026-12-10', { mean: -2.5, minutes: 120 }],
    ]);
    expect(spreads(hourly, hourly)).toEqual([['2026-12-10', { mean: 0, minutes: 120 }]]);
  });

  it('says nothing of a day that one of them lacks, or that they never share a minute of', () => {
    const window = span('2026-12-09T05:00Z', '2026-12-13T05:00Z');
    const realTime = [
      price('2026-12-09T14:00Z', 60, 30),
      price('2026-12-10T14:00Z', 60, 30),
      price('2026-12-12T14:00Z', 60, 30),
    ];
    const dayAhead = [
      // It ends where the real-time hour starts.
      price('2026-12-10T13:00Z', 60, 20),
      price('2026-12-11T14:00Z', 60, 20),
      price('2026-12-12T14:00Z', 60, 20),
    ];
    expect(spreads(realTime, dayAhead, window)).toEqual([
      ['2026-12-09', undefined],
      ['2026-12-10', undefined],
      ['2026-12-12', { mean: 10, minutes: 60 }],
    ]);
    expect(spreads(realTime, [], window)).toHaveLength(3);
  });

  it('starts each day afresh over a clock change, in every hour of it', () => {
    // 24, 25, and 24 hours, at 3, −4, and 7 above day ahead.
    const days = [
      ['2026-10-31T04:00Z', '2026-11-01T04:00Z', 3],
      ['2026-11-01T04:00Z', '2026-11-02T05:00Z', -4],
      ['2026-11-02T05:00Z', '2026-11-03T05:00Z', 7],
    ] as const;
    const dayAhead = steps('2026-10-31T04:00Z', '2026-11-03T05:00Z', 60).map((at, index) =>
      price(at, 60, 20 + index),
    );
    const realTime = days.flatMap(([start, end, above]) =>
      steps(start, end, 5).map((at) => {
        const hour = Math.floor((utc(at) - utc('2026-10-31T04:00Z')) / 3_600_000);
        return price(at, 5, 20 + hour + above);
      }),
    );
    expect(spreads(realTime, dayAhead, span('2026-10-31T04:00Z', '2026-11-03T05:00Z'))).toEqual([
      ['2026-10-31', { mean: 3, minutes: 1440 }],
      ['2026-11-01', { mean: -4, minutes: 1500 }],
      ['2026-11-02', { mean: 7, minutes: 1440 }],
    ]);
  });
});
