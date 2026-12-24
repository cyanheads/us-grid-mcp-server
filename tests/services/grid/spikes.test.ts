/**
 * @fileoverview The spike scan on made-up prices: one price for each interval of a market, which
 * intervals are kept, where one event ends and the next begins, and what a scan lacks.
 * @module tests/services/grid/spikes
 */

import { describe, expect, it } from 'vitest';
import {
  type Direction,
  findSpikes,
  joinScans,
  lengthsOf,
  type MarketInterval,
  type PriceScan,
  scanPrices,
} from '@/services/grid/spikes.js';
import type { Gap, PriceRow, Series } from '@/services/grid/types.js';
import { utc } from '../../helpers/clock.js';
import { isoMinute } from '../../helpers/market.js';
import { gap, price, segment, series, span } from '../../helpers/series.js';

const DAY = '2026-12-10';
const at = (clock: string): string => `${DAY}T${clock}Z`;

/** Hours from midnight on, one price each. `undefined` leaves the hour out. */
const hours = (...prices: (number | undefined)[]): PriceRow[] =>
  prices.flatMap((usd, hour) =>
    usd === undefined ? [] : [price(at(`${String(hour).padStart(2, '0')}:00`), 60, usd)],
  );

/** Five-minute rows at these times. */
const fives = (prices: Record<string, number>): PriceRow[] =>
  Object.entries(prices).map(([clock, usd]) => price(at(clock), 5, usd));

function scan(
  found: Record<string, Series<PriceRow>>,
  {
    byHour,
    direction = 'high',
    end = `2026-12-11T00:00Z`,
    leads = Object.keys(found),
    start = at('00:00'),
  }: {
    byHour?: boolean;
    direction?: Direction;
    end?: string;
    leads?: string[];
    start?: string;
  } = {},
): PriceScan {
  return scanPrices(new Map(Object.entries(found)), {
    ...(byHour !== undefined && { byHour }),
    direction,
    leads,
    window: span(start, end),
  });
}

/** The scan of one location that has only rows. */
const scanOf = (rows: readonly PriceRow[], direction?: Direction): PriceScan =>
  scan({ HUB: series(rows) }, direction && { direction });

const clockOf = (ms: number): string => isoMinute(ms).slice(11, 16);
const extremes = (intervals: readonly MarketInterval[]) =>
  intervals.map(({ prices: [{ point, row }], startMs }) => [clockOf(startMs), point, row.price]);
const eventsOf = ({ events }: ReturnType<typeof findSpikes>): string[] =>
  events.map(
    ({ endMs, keptSec, peak, startMs }) =>
      `${clockOf(startMs)}-${clockOf(endMs)}, ${keptSec / 60} min, ${peak.prices[0].row.price} at ${clockOf(peak.startMs)}`,
  );
const reasonsOf = (gaps: readonly Gap[]): string[] =>
  gaps.map(({ endMs, reason, startMs }) => `${reason} ${clockOf(startMs)}-${clockOf(endMs)}`);

describe('one price for each interval', () => {
  const FOUND = {
    NORTH: series(hours(30, 45, -12, 20)),
    SOUTH: series(hours(31, 45, -15, undefined)),
    WEST: series(hours(29, 44, 60, 25)),
  };

  it('is the highest of all locations, and the first one read has it on a tie', () => {
    expect(extremes(scan(FOUND).intervals)).toEqual([
      ['00:00', 'SOUTH', 31],
      ['01:00', 'NORTH', 45],
      ['02:00', 'WEST', 60],
      ['03:00', 'WEST', 25],
    ]);
  });

  it('is the lowest when the lowest are asked for', () => {
    expect(extremes(scan(FOUND, { direction: 'low' }).intervals)).toEqual([
      ['00:00', 'WEST', 29],
      ['01:00', 'WEST', 44],
      ['02:00', 'SOUTH', -15],
      ['03:00', 'NORTH', 20],
    ]);
  });

  it('comes with every location at a peak, the most extreme first', () => {
    const { events } = findSpikes(scan(FOUND).intervals, { direction: 'high', threshold: 60 });
    expect(events.map(({ peak }) => peak.prices.map((one) => [one.point, one.row.price]))).toEqual([
      [
        ['WEST', 60],
        ['NORTH', -12],
        ['SOUTH', -15],
      ],
    ]);
    const low = findSpikes(scan(FOUND, { direction: 'low' }).intervals, {
      direction: 'low',
      threshold: -10,
    });
    expect(low.events[0]?.peak.prices.map(({ point }) => point)).toEqual([
      'SOUTH',
      'NORTH',
      'WEST',
    ]);
  });

  it('keeps the parts of each price', () => {
    const parts = { congestion: 70, energy: 28, loss: 2 };
    const found = { HUB: series([price(at('00:00'), 60, 100, parts)]) };
    const { mostExtreme } = findSpikes(scan(found).intervals, { direction: 'high' });
    expect(mostExtreme?.prices[0].row).toMatchObject({ price: 100, ...parts });
  });

  it('is that of a single location when only one is scanned', () => {
    const { events } = findSpikes(scanOf(hours(10, 500, 10)).intervals, {
      direction: 'high',
      threshold: 100,
    });
    expect(events[0]?.peak.prices).toHaveLength(1);
  });
});

describe('the threshold', () => {
  it.each([
    ['high', 100, [99.99, 100, 100.01], ['01:00-03:00, 120 min, 100.01 at 02:00']],
    ['low', -5, [-4.99, -5, -5.01], ['01:00-03:00, 120 min, -5.01 at 02:00']],
    ['low', 0, [0.01, 0, -0.01], ['01:00-03:00, 120 min, -0.01 at 02:00']],
    ['high', 0, [-0.01, 0, 0.01], ['01:00-03:00, 120 min, 0.01 at 02:00']],
    ['high', -20, [-20.01, -20, -19.99], ['01:00-03:00, 120 min, -19.99 at 02:00']],
  ] as const)(
    'for %s at %d counts a price that is at it, and not one short of it',
    (direction, threshold, prices, events) => {
      const found = findSpikes(scanOf(hours(...prices), direction).intervals, {
        direction,
        threshold,
      });
      expect(eventsOf(found)).toEqual(events);
      expect(found.intervalsKept).toBe(2);
      expect(found.threshold).toBe(threshold);
    },
  );

  it('that nothing reaches leaves no event, and still the closest price', () => {
    const found = findSpikes(scanOf(hours(20, 80, 80, 40)).intervals, {
      direction: 'high',
      threshold: 81,
    });
    expect(found).toMatchObject({ events: [], intervalsKept: 0, threshold: 81 });
    expect(found.mostExtreme && clockOf(found.mostExtreme.startMs)).toBe('01:00');
  });

  it('has no closest price to show when nothing was read', () => {
    expect(findSpikes([], { direction: 'high', threshold: 50 })).toEqual({
      events: [],
      intervalsKept: 0,
      threshold: 50,
    });
    expect(findSpikes([], { direction: 'low' })).toEqual({ events: [], intervalsKept: 0 });
  });
});

describe('without a threshold', () => {
  /** Prices 1, 2, 3, … in five-minute intervals, as many as asked for. */
  const rising = (count: number): PriceRow[] =>
    Array.from({ length: count }, (_, index) => ({
      startMs: utc(at('00:00')) + index * 300_000,
      lengthSec: 300,
      price: index + 1,
    }));
  const spikesOf = (rows: readonly PriceRow[], direction: Direction) => {
    const found = { HUB: series(rows) };
    const end = isoMinute(utc(at('00:00')) + rows.length * 300_000);
    return findSpikes(scan(found, { direction, end }).intervals, { direction });
  };

  it.each([
    [5, 5, 1],
    [12, 12, 1],
    [13, 12, 2],
    [1_200, 12, 1_189],
    [1_201, 13, 1_189],
    [2_016, 21, 1_996],
  ])('the line in %i intervals keeps %i of them, from a price of %i', (count, kept, threshold) => {
    expect(spikesOf(rising(count), 'high')).toMatchObject({ intervalsKept: kept, threshold });
  });

  it('keeps the lowest ones when those are asked for', () => {
    expect(spikesOf(rising(1_300), 'low')).toMatchObject({ intervalsKept: 13, threshold: 13 });
  });

  it('keeps every interval tied at the line', () => {
    const rows = rising(1_200).map((row) => ({ ...row, price: Math.min(row.price, 1_180) }));
    expect(spikesOf(rows, 'high')).toMatchObject({ intervalsKept: 21, threshold: 1_180 });
  });

  it.each(['high', 'low'] as const)(
    'says zero, not minus zero, for a %s line of -0.00',
    (direction) => {
      const rows = rising(20).map((row) => ({ ...row, price: Number('-0.00') }));
      expect(Object.is(spikesOf(rows, direction).threshold, 0)).toBe(true);
    },
  );

  it('finds the highest of prices that are all negative', () => {
    const rows = rising(20).map((row) => ({ ...row, price: row.price - 100 }));
    const { events, threshold } = spikesOf(rows, 'high');
    expect(threshold).toBe(-91);
    expect(events[0]?.peak.prices[0].row.price).toBe(-80);
  });
});

describe('where one event ends and the next begins', () => {
  const spikes = (prices: Record<string, number>) =>
    findSpikes(scanOf(fives(prices)).intervals, { direction: 'high', threshold: 100 });

  it('is an hour without a kept interval, from the end of one to the start of the next', () => {
    // Ends at 08:05. The next starts 55 minutes later, then one 60 minutes after that ends.
    expect(eventsOf(spikes({ '08:00': 150, '09:00': 120, '10:05': 110 }))).toEqual([
      '08:00-09:05, 10 min, 150 at 08:00',
      '10:05-10:10, 5 min, 110 at 10:05',
    ]);
  });

  it('is not between intervals that touch, nor at a calmer minute between them', () => {
    const found = spikes({ '08:00': 150, '08:05': 160, '08:10': 40, '08:15': 155, '08:20': 20 });
    expect(eventsOf(found)).toEqual(['08:00-08:20, 15 min, 160 at 08:05']);
  });

  it('can lie further than an hour from the first interval, as long as each is near the last', () => {
    const found = spikes({ '08:00': 101, '08:50': 102, '09:40': 103, '10:30': 104 });
    expect(eventsOf(found)).toEqual(['08:00-10:35, 20 min, 104 at 10:30']);
  });

  it('has its peak at the first of equal prices', () => {
    const found = spikes({ '08:00': 101, '08:05': 300, '08:10': 101, '08:15': 300 });
    expect(eventsOf(found)).toEqual(['08:00-08:20, 20 min, 300 at 08:05']);
  });

  it('has every location at the first of equal peaks', () => {
    const { intervals } = scan({
      HUB: series(fives({ '08:00': 300, '08:05': 300 })),
      ZONE: series(fives({ '08:00': 7, '08:05': 8 })),
    });
    const { events } = findSpikes(intervals, { direction: 'high', threshold: 100 });
    expect(events[0]?.peak.prices.map((one) => [one.point, one.row.price])).toEqual([
      ['HUB', 300],
      ['ZONE', 7],
    ]);
  });

  it('counts the length each interval has, where the source breaks one early', () => {
    const rows = [
      price('2026-12-10T08:00Z', 5, 150),
      { ...price('2026-12-10T08:05Z', 5, 151), lengthSec: 105 },
      { ...price('2026-12-10T08:06:45Z', 5, 152), lengthSec: 195 },
    ];
    const { events } = findSpikes(scanOf(rows).intervals, { direction: 'high', threshold: 100 });
    expect(events).toMatchObject([{ ...span(at('08:00'), at('08:10')), keptSec: 600 }]);
  });

  it('orders events by their peaks, and equal ones by time', () => {
    const found = spikes({ '02:00': 200, '06:00': 500, '10:00': 200, '14:00': 900 });
    expect(eventsOf(found).map((text) => text.slice(0, 5))).toEqual([
      '14:00',
      '06:00',
      '02:00',
      '10:00',
    ]);
  });

  it('orders the lowest events from the lowest up', () => {
    const rows = fives({ '02:00': -20, '06:00': -500, '10:00': -21 });
    const found = findSpikes(scanOf(rows, 'low').intervals, { direction: 'low', threshold: 0 });
    expect(found.events.map(({ peak }) => peak.prices[0].row.price)).toEqual([-500, -21, -20]);
  });

  it('has every location at a peak that comes late in a long event', () => {
    const [hub, zone] = [
      { '08:00': 101, '08:50': 102, '09:40': 900 },
      { '08:00': 1, '08:50': 2, '09:40': 3 },
    ];
    const { intervals } = scan({ HUB: series(fives(hub)), ZONE: series(fives(zone)) });
    const { events } = findSpikes(intervals, { direction: 'high', threshold: 100 });
    expect(events[0]?.peak.prices.map((one) => [one.point, one.row.price])).toEqual([
      ['HUB', 900],
      ['ZONE', 3],
    ]);
  });
});

describe('what a scan lacks', () => {
  it('is nothing where at least one location has a price', () => {
    const found = scan(
      {
        NORTH: series(hours(1, undefined, 3), [gap(at('01:00'), at('02:00'), 'missing_upstream')]),
        SOUTH: series(hours(1, 2, undefined), [gap(at('02:00'), at('03:00'), 'missing_upstream')]),
      },
      { end: at('03:00') },
    );
    expect(found.gaps).toEqual([]);
    expect(Object.fromEntries(found.coveredMs)).toEqual({ NORTH: 7_200_000, SOUTH: 7_200_000 });
  });

  it('is time that no location has, for the reason of the first', () => {
    const [missing, late] = [
      gap(at('01:00'), at('02:00'), 'missing_upstream'),
      gap(at('03:00'), at('05:00'), 'not_published_yet', { availableFromMs: utc(at('06:00')) }),
    ];
    const found = scan(
      {
        NORTH: series(hours(1, undefined, 3), [missing, late]),
        SOUTH: series(hours(1, undefined, 3), [missing, late]),
      },
      { end: at('05:00') },
    );
    expect(found.gaps).toEqual([missing, late]);
  });

  it('is time in which a source failed for one of them, since the extreme price may be there', () => {
    const failed = (start: string, end: string) => gap(at(start), at(end), 'upstream_unavailable');
    const found = scan(
      {
        NORTH: series(hours(1, 2, 3, 4)),
        SOUTH: series(hours(1, undefined, undefined, 4), [failed('01:00', '03:00')]),
        WEST: series(hours(1, 2, undefined, undefined), [failed('02:00', '04:00')]),
      },
      { end: at('04:00') },
    );
    expect(reasonsOf(found.gaps)).toEqual(['upstream_unavailable 01:00-04:00']);
    expect(found.intervals).toHaveLength(4);
  });

  it('is one failure where one lies inside another, or all locations have the same', () => {
    const failed = (start: string, end: string) => gap(at(start), at(end), 'upstream_unavailable');
    const inside = scan(
      {
        NORTH: series(hours(1, undefined, undefined, undefined, 5), [failed('01:00', '04:00')]),
        SOUTH: series(hours(1, 2, undefined, 4, 5), [failed('02:00', '03:00')]),
      },
      { end: at('05:00') },
    );
    expect(reasonsOf(inside.gaps)).toEqual(['upstream_unavailable 01:00-04:00']);
    const alike = series(hours(1, undefined, 3), [failed('01:00', '02:00')]);
    const same = scan({ NORTH: alike, SOUTH: alike }, { end: at('03:00') });
    expect(reasonsOf(same.gaps)).toEqual(['upstream_unavailable 01:00-02:00']);
  });

  it('is all that comes after the first location stopped, for every location', () => {
    const stop = (start: string) => gap(at(start), at('04:00'), 'time_budget');
    const found = scan(
      {
        NORTH: series(hours(1, 2, 900), [stop('03:00')]),
        SOUTH: series(hours(1, 2), [stop('02:00')]),
      },
      { end: at('04:00') },
    );
    // The 900 at 02:00 was seen at one location and not at the other, so it waits.
    expect(extremes(found.intervals)).toEqual([
      ['00:00', 'NORTH', 1],
      ['01:00', 'NORTH', 2],
    ]);
    expect(reasonsOf(found.gaps)).toEqual(['time_budget 02:00-04:00']);
    expect(Object.fromEntries(found.coveredMs)).toEqual({ NORTH: 7_200_000, SOUTH: 7_200_000 });
  });

  it("isn't what an added location lacks, which only its own minutes show", () => {
    const found = scan(
      {
        HUB: series(hours(1, 2, 3)),
        NODE: series(hours(700), [
          gap(at('01:00'), at('02:00'), 'upstream_unavailable'),
          gap(at('02:00'), at('03:00'), 'time_budget'),
        ]),
      },
      { end: at('03:00'), leads: ['HUB'] },
    );
    expect(found.gaps).toEqual([]);
    expect(extremes(found.intervals)).toEqual([
      ['00:00', 'NODE', 700],
      ['01:00', 'HUB', 2],
      ['02:00', 'HUB', 3],
    ]);
    expect(Object.fromEntries(found.coveredMs)).toEqual({ HUB: 10_800_000, NODE: 3_600_000 });
  });

  it('is still said where only an added location has a price', () => {
    const missing = gap(at('01:00'), at('02:00'), 'missing_upstream');
    const found = scan(
      { HUB: series(hours(1, undefined, 3), [missing]), NODE: series(hours(1, 50, 1)) },
      { end: at('03:00'), leads: ['HUB'] },
    );
    expect(found.gaps).toEqual([missing]);
  });
});

describe('two scans of one market', () => {
  /** A spike over 03:00, where the first scan stops, and another long before. */
  const PRICES = {
    '00:00': 400,
    '02:50': 300,
    '02:55': 310,
    '03:00': 500,
    '03:05': 320,
    '08:00': 100,
  };
  const OTHER = { '00:00': 4, '02:50': 5, '02:55': 6, '03:00': 7, '03:05': 8, '08:00': 9 };
  const isBefore = ([clock]: [string, number]) => clock < '03:00';
  const part = (prices: Record<string, number>, first: boolean) =>
    fives(Object.fromEntries(Object.entries(prices).filter((entry) => isBefore(entry) === first)));
  const missing = (start: string, end: string) => gap(at(start), at(end), 'missing_upstream');

  const whole = scan({ HUB: series(fives(PRICES)), ZONE: series(fives(OTHER)) });
  const joined = joinScans(
    scan({
      HUB: series(part(PRICES, true), [gap(at('03:00'), '2026-12-11T00:00Z', 'row_ceiling')]),
      ZONE: series(part(OTHER, true), [gap(at('03:00'), '2026-12-11T00:00Z', 'row_ceiling')]),
    }),
    scan(
      { HUB: series(part(PRICES, false)), ZONE: series(part(OTHER, false)) },
      { start: at('03:00') },
    ),
  );

  it.each([undefined, 200, 450])('give the events of one, with a threshold of %s', (threshold) => {
    const options = { direction: 'high', threshold } as const;
    expect(findSpikes(joined.intervals, options)).toEqual(findSpikes(whole.intervals, options));
    const [top] = findSpikes(joined.intervals, options).events;
    expect(top?.peak.prices.map(({ point, row }) => [point, row.price])).toEqual([
      ['HUB', 500],
      ['ZONE', 7],
    ]);
  });

  it('add up what each location has, and leave out where the first one stopped', () => {
    expect(joined.gaps).toEqual([]);
    expect(Object.fromEntries(joined.coveredMs)).toEqual({ HUB: 1_800_000, ZONE: 1_800_000 });
  });

  it('make one gap of two that meet where the first one stopped', () => {
    const both = joinScans(
      scan({
        HUB: series(fives({ '00:00': 1 }), [
          missing('02:00', '03:00'),
          gap(at('03:00'), '2026-12-11T00:00Z', 'row_ceiling'),
        ]),
      }),
      scan(
        { HUB: series(fives({ '05:00': 1 }), [missing('03:00', '05:00')]) },
        { start: at('03:00') },
      ),
    );
    expect(reasonsOf(both.gaps)).toEqual(['missing_upstream 02:00-05:00']);
  });

  it('end where the second one stopped', () => {
    const stop = gap(at('08:00'), '2026-12-11T00:00Z', 'time_budget', { retryAfterSec: 30 });
    const both = joinScans(
      scan({
        HUB: series(part(PRICES, true), [gap(at('03:00'), '2026-12-11T00:00Z', 'row_ceiling')]),
      }),
      scan({ HUB: series(part(PRICES, false), [stop]) }, { start: at('03:00') }),
    );
    expect(both.gaps).toEqual([stop]);
    expect(both.intervals).toHaveLength(5);
  });
});

/* ── Prices of several lengths ──────────────────────────────────────── */

/** The twelve five-minute rows of an hour, one price each. `undefined` leaves one out. */
const fivesOf = (hour: string, ...prices: (number | undefined)[]): PriceRow[] =>
  prices.flatMap((usd, step) =>
    usd === undefined ? [] : [price(at(`${hour}:${String(step * 5).padStart(2, '0')}`), 5, usd)],
  );
/** Twelve prices that take turns. */
const turns = (one: number, other: number): number[] =>
  Array.from({ length: 12 }, (_, step) => (step % 2 === 0 ? one : other));

/** Hourly rows, then five-minute ones, as MISO and PJM have them for past days and for today. */
const mixed = (
  hourly: readonly PriceRow[],
  short: readonly PriceRow[],
  gaps: readonly Gap[] = [],
): Series<PriceRow> => ({
  gaps,
  segments: [
    ...(hourly.length > 0 ? [segment(hourly, { nativeLengthSec: 3_600 })] : []),
    ...(short.length > 0 ? [segment(short)] : []),
  ],
});

describe('the lengths of the prices read', () => {
  it('are the nominal ones, each once and the longest first', () => {
    const { segments } = mixed(hours(1, 2), fivesOf('02', 3, 4));
    expect(lengthsOf([...segments].reverse())).toEqual([3_600, 300]);
    expect(lengthsOf([...segments, ...segments])).toEqual([3_600, 300]);
    expect(lengthsOf([])).toEqual([]);
  });

  it('are one where a source breaks its intervals early, or has preliminary prices beside final ones', () => {
    const uneven = [
      price(at('08:00'), 5, 1),
      { ...price(at('08:05'), 5, 2), lengthSec: 105 },
      { ...price(at('08:06'), 5, 3), startMs: utc(at('08:06')) + 45_000, lengthSec: 195 },
    ];
    expect(lengthsOf([segment(uneven)])).toEqual([300]);
    expect(
      lengthsOf([
        segment(hours(1), { nativeLengthSec: 3_600, revision: 'final' }),
        segment(hours(undefined, 2), { nativeLengthSec: 3_600, revision: 'preliminary' }),
      ]),
    ).toEqual([3_600]);
  });
});

describe('a scan by clock hour', () => {
  it.each([
    ['high', 'HUB', 21],
    ['low', 'ZONE', 20],
  ] as const)(
    'averages each location by itself before it takes the most extreme, for %s',
    (direction, point, usd) => {
      // At every five minutes one of the two is at 0 or 1 and the other at 40 or 41.
      const found = {
        HUB: mixed(hours(30), fivesOf('01', ...turns(1, 41))),
        ZONE: mixed(hours(31), fivesOf('01', ...turns(40, 0))),
      };
      const { byHour, intervals } = scan(found, { byHour: true, direction });
      expect(byHour).toBe(true);
      expect(extremes(intervals)).toEqual([
        ['00:00', direction === 'high' ? 'ZONE' : 'HUB', direction === 'high' ? 31 : 30],
        ['01:00', point, usd],
      ]);
      expect(intervals.map(({ lengthSec }) => lengthSec)).toEqual([3_600, 3_600]);
    },
  );

  it('has the hour’s mean of every location at a peak, parts included', () => {
    const parts = (usd: number) => ({ congestion: usd - 30, loss: 1 });
    const rows = fivesOf('01', ...turns(100, 300)).map((row) => ({ ...row, ...parts(row.price) }));
    const { intervals } = scan(
      { HUB: mixed(hours(30), rows), ZONE: mixed(hours(31), fivesOf('01', ...turns(50, 70))) },
      { byHour: true },
    );
    const { events } = findSpikes(intervals, { direction: 'high', threshold: 150 });
    expect(eventsOf({ events, intervalsKept: 1 })).toEqual(['01:00-02:00, 60 min, 200 at 01:00']);
    expect(events[0]?.peak.prices).toEqual([
      { point: 'HUB', row: price(at('01:00'), 60, 200, { congestion: 170, loss: 1 }) },
      { point: 'ZONE', row: price(at('01:00'), 60, 60) },
    ]);
  });

  it('leaves out a location in an hour that lacks one of its prices, and not the others', () => {
    const holed = [...turns(900, 900).slice(0, 7), undefined, ...turns(900, 900).slice(8)];
    const found = scan(
      {
        HUB: mixed(hours(30), fivesOf('01', ...holed)),
        ZONE: mixed(hours(31), fivesOf('01', ...turns(50, 60))),
      },
      { byHour: true, end: at('02:00') },
    );
    expect(extremes(found.intervals)).toEqual([
      ['00:00', 'ZONE', 31],
      ['01:00', 'ZONE', 55],
    ]);
    expect(found.intervals[1]?.prices).toHaveLength(1);
    expect(Object.fromEntries(found.coveredMs)).toEqual({ HUB: 3_600_000, ZONE: 7_200_000 });
    expect(found.gaps).toEqual([]);
  });

  it('leaves out the hour that is under way, and the one that the window’s end cuts, without a gap', () => {
    const found = scan(
      { HUB: mixed(hours(30, 31), [...fivesOf('02', ...turns(5, 7)), ...fivesOf('03', 999, 999)]) },
      { byHour: true, end: at('03:10') },
    );
    expect(extremes(found.intervals)).toEqual([
      ['00:00', 'HUB', 30],
      ['01:00', 'HUB', 31],
      ['02:00', 'HUB', 6],
    ]);
    expect(found.gaps).toEqual([]);
    expect(Object.fromEntries(found.coveredMs)).toEqual({ HUB: 10_800_000 });
    // What was read runs further than what was ranked.
    expect(found.newest?.startMs).toBe(utc(at('03:05')));
  });

  it('has the gaps that the prices have as they are read, and no reason for an hour left out here', () => {
    // The first location has nothing of its own in the second hour, for a reason of its own.
    const [none, five, late] = [
      gap(at('01:00'), at('02:15'), 'missing_upstream'),
      gap(at('01:25'), at('01:30'), 'missing_upstream'),
      gap(at('02:15'), at('03:00'), 'not_published_yet'),
    ];
    const holed = [1, 2, 3, 4, 5, undefined, 7, 8, 9, 10, 11, 12];
    const found = scan(
      {
        HUB: mixed(hours(30), [], [none, late]),
        ZONE: mixed(
          hours(31),
          [...fivesOf('01', ...holed), ...fivesOf('02', 1, 2, 3)],
          [five, late],
        ),
      },
      { byHour: true, end: at('03:00') },
    );
    expect(extremes(found.intervals)).toEqual([['00:00', 'ZONE', 31]]);
    expect(found.gaps).toEqual([five, late]);
  });

  it('leaves out an hour that reading stopped in at any location', () => {
    const stop = gap(at('01:30'), at('03:00'), 'time_budget');
    const found = scan(
      {
        HUB: mixed(hours(30), fivesOf('01', ...turns(5, 7)), []),
        ZONE: mixed(hours(31), fivesOf('01', 1, 1, 1, 1, 1, 1), [stop]),
      },
      { byHour: true, direction: 'low', end: at('03:00') },
    );
    expect(extremes(found.intervals)).toEqual([['00:00', 'HUB', 30]]);
    expect(found.gaps).toEqual([stop]);
    expect(found.newest?.startMs).toBe(utc(at('01:25')));
  });

  it.each(['high', 'low'] as const)(
    'read in two parts has the %s events of one, the second with short prices alone',
    (direction) => {
      const end = at('05:10');
      const [early, today] = [
        { HUB: hours(30, 90, 12), ZONE: hours(31, 20, 80) },
        {
          HUB: [
            ...fivesOf('03', ...turns(2, 300)),
            ...fivesOf('04', ...turns(40, 50)),
            ...fivesOf('05', 9e3, -9e3),
          ],
          ZONE: [...fivesOf('03', ...turns(200, 0)), ...fivesOf('04', ...turns(44, 40))],
        },
      ];
      const whole = scan(
        { HUB: mixed(early.HUB, today.HUB), ZONE: mixed(early.ZONE, today.ZONE) },
        { byHour: true, direction, end },
      );
      const stop = gap(at('03:00'), end, 'row_ceiling');
      const joined = joinScans(
        scan(
          { HUB: mixed(early.HUB, [], [stop]), ZONE: mixed(early.ZONE, [], [stop]) },
          {
            direction,
            end,
          },
        ),
        scan(
          { HUB: mixed([], today.HUB), ZONE: mixed([], today.ZONE) },
          {
            byHour: true,
            direction,
            end,
            start: at('03:00'),
          },
        ),
      );
      expect(joined.byHour).toBe(true);
      expect(joined.newest).toEqual(whole.newest);
      expect(joined.gaps).toEqual(whole.gaps);
      expect(joined.coveredMs).toEqual(whole.coveredMs);
      for (const threshold of [undefined, 80, 100]) {
        const options = { direction, threshold };
        const events = findSpikes(joined.intervals, options);
        expect(events).toEqual(findSpikes(whole.intervals, options));
        // 151 is the mean of 2 and 300.
        const [{ peak } = {}] = events.events;
        expect(peak?.prices[0].row.price).toBe(direction === 'high' ? 151 : 12);
      }
    },
  );

  it('changes nothing where every price is an hour’s already', () => {
    const found = { HUB: series(hours(30, 90, 12)), ZONE: series(hours(31, undefined, 80)) };
    const [plain, byHour] = [scan(found), scan(found, { byHour: true })];
    expect(byHour).toEqual({ ...plain, byHour: true });
    expect(plain.byHour).toBe(false);
  });
});
