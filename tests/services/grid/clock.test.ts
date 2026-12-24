/**
 * @fileoverview Wall time to UTC and back on both 2026 clock changes, and label walking on rows cut
 * from NYISO's and EIA's own files. US clocks change at 2:00 local time, on 2026-03-08 and 2026-11-01.
 * @module tests/services/grid/clock
 */

import { describe, expect, it } from 'vitest';
import {
  addDays,
  dayBounds,
  localDate,
  localDates,
  localIso,
  utcIso,
  type WallTime,
  walkLabels,
  wallAt,
  wallDate,
  wallOnDate,
  wallTime,
  wallToUtc,
} from '@/services/grid/clock.js';
import { utc, wall } from '../../helpers/clock.js';
import { fixtureRows, usDateTime } from '../../helpers/fixtures.js';
import { span } from '../../helpers/series.js';

const EASTERN = 'America/New_York';
const CENTRAL = 'America/Chicago';
const PACIFIC = 'America/Los_Angeles';
const EST = 'EST';

const HOUR_MS = 3_600_000;
const FIVE_MIN_MS = 300_000;

describe('dayBounds', () => {
  it.each([
    ['2026-03-08', EASTERN, '2026-03-08T05:00Z', '2026-03-09T04:00Z', 23],
    ['2026-03-08', CENTRAL, '2026-03-08T06:00Z', '2026-03-09T05:00Z', 23],
    ['2026-03-08', PACIFIC, '2026-03-08T08:00Z', '2026-03-09T07:00Z', 23],
    ['2026-03-08', EST, '2026-03-08T05:00Z', '2026-03-09T05:00Z', 24],
    ['2026-11-01', EASTERN, '2026-11-01T04:00Z', '2026-11-02T05:00Z', 25],
    ['2026-11-01', CENTRAL, '2026-11-01T05:00Z', '2026-11-02T06:00Z', 25],
    ['2026-11-01', PACIFIC, '2026-11-01T07:00Z', '2026-11-02T08:00Z', 25],
    ['2026-11-01', EST, '2026-11-01T05:00Z', '2026-11-02T05:00Z', 24],
    ['2026-07-04', EASTERN, '2026-07-04T04:00Z', '2026-07-05T04:00Z', 24],
    // The market keeps standard time in summer, so its day starts at 01:00 daylight time.
    ['2026-07-04', EST, '2026-07-04T05:00Z', '2026-07-05T05:00Z', 24],
  ])('%s in %s', (date, zone, start, end, hours) => {
    const bounds = dayBounds(date, zone);
    expect(bounds).toEqual(span(start, end));
    expect((bounds.endMs - bounds.startMs) / HOUR_MS).toBe(hours);
  });

  it('meets the next day with nothing between them, all year', () => {
    for (const zone of [EASTERN, CENTRAL, PACIFIC, EST]) {
      for (let date = '2026-01-01'; date < '2027-01-01'; date = addDays(date, 1)) {
        expect(dayBounds(date, zone).endMs).toBe(dayBounds(addDays(date, 1), zone).startMs);
      }
    }
  });
});

describe('wallToUtc', () => {
  it.each([
    [EASTERN, '2026-11-01T05:30Z', '2026-11-01T06:30Z'],
    [CENTRAL, '2026-11-01T06:30Z', '2026-11-01T07:30Z'],
    [PACIFIC, '2026-11-01T08:30Z', '2026-11-01T09:30Z'],
    [EST, '2026-11-01T06:30Z', '2026-11-01T06:30Z'],
  ])('reads both passes of 01:30 on 2026-11-01 in %s', (zone, first, second) => {
    const reading = wall('2026-11-01 01:30');
    expect(wallToUtc(reading, zone, 'first')).toBe(utc(first));
    expect(wallToUtc(reading, zone, 'second')).toBe(utc(second));
    expect(wallToUtc(reading, zone)).toBe(utc(first));
  });

  it.each([
    [EASTERN, '2026-03-08T07:30Z'],
    [CENTRAL, '2026-03-08T08:30Z'],
    [PACIFIC, '2026-03-08T10:30Z'],
    [EST, '2026-03-08T07:30Z'],
  ])('reads 02:30 on 2026-03-08, which %s may skip, in standard time', (zone, instant) => {
    const reading = wall('2026-03-08 02:30');
    expect(wallToUtc(reading, zone, 'first')).toBe(utc(instant));
    expect(wallToUtc(reading, zone, 'second')).toBe(utc(instant));
  });

  it.each([
    ['2026-03-08 01:59:59', '2026-03-08T06:59:59Z', '2026-03-08T06:59:59Z'],
    ['2026-03-08 02:00', '2026-03-08T07:00Z', '2026-03-08T07:00Z'],
    ['2026-03-08 03:00', '2026-03-08T07:00Z', '2026-03-08T07:00Z'],
    ['2026-11-01 00:59:59', '2026-11-01T04:59:59Z', '2026-11-01T04:59:59Z'],
    ['2026-11-01 01:00', '2026-11-01T05:00Z', '2026-11-01T06:00Z'],
    ['2026-11-01 01:59:59', '2026-11-01T05:59:59Z', '2026-11-01T06:59:59Z'],
    ['2026-11-01 02:00', '2026-11-01T07:00Z', '2026-11-01T07:00Z'],
  ])('puts the edges of the changed hour in Eastern time: %s', (reading, first, second) => {
    expect(wallToUtc(wall(reading), EASTERN, 'first')).toBe(utc(first));
    expect(wallToUtc(wall(reading), EASTERN, 'second')).toBe(utc(second));
  });

  it('gets every quarter-hour of both change days back from its wall reading', () => {
    for (const zone of [EASTERN, CENTRAL, PACIFIC, EST]) {
      for (const date of ['2026-03-08', '2026-11-01']) {
        const { startMs, endMs } = dayBounds(date, zone);
        for (let ms = startMs; ms < endMs; ms += 900_000) {
          const reading = wallAt(ms, zone);
          expect([wallToUtc(reading, zone, 'first'), wallToUtc(reading, zone, 'second')]).toContain(
            ms,
          );
        }
      }
    }
  });
});

describe('walkLabels', () => {
  it("puts NYISO's unmarked five-minute labels 5 minutes apart through the repeated hour", () => {
    const rows = fixtureRows('nyiso-realtime-zone-20261101.csv');
    const labels = rows.map(([label = '']) => usDateTime(label) as WallTime);
    const nextDay = labels.pop();
    // The file has 01:00 through 01:55 twice, with nothing to tell the two apart.
    expect(labels).toHaveLength(48);
    expect(new Set(labels).size).toBe(36);

    const firstMs = utc('2026-11-01T04:05Z');
    expect(walkLabels(labels, EASTERN)).toEqual(labels.map((_, at) => firstMs + at * FIVE_MIN_MS));

    // The day's 300th label is midnight, 25 hours after the day began.
    expect(walkLabels([...labels, nextDay as WallTime], EASTERN).at(-1)).toBe(
      utc('2026-11-02T05:00Z'),
    );
  });

  it("gives NYISO's day-ahead file its 25 hours", () => {
    const labels = fixtureRows('nyiso-dayahead-zone-20261101.csv').map(
      ([label = '']) => usDateTime(label) as WallTime,
    );
    expect(walkLabels(labels, EASTERN)).toEqual(
      Array.from({ length: 25 }, (_, hour) => utc('2026-11-01T04:00Z') + hour * HOUR_MS),
    );
  });

  describe("agrees with the UTC column beside EIA's local one", () => {
    const rows = fixtureRows('eia-local-and-utc-hours.csv');
    it.each([
      ['ISNE', EASTERN, 23, 25],
      ['ERCO', CENTRAL, 23, 25],
      ['PSCO', 'America/Denver', 23, 25],
      ['CISO', PACIFIC, 23, 25],
      ['MISO', EST, 24, 24],
    ])('%s in %s', (authority, zone, springHours, autumnHours) => {
      const hours = rows.flatMap(([id, local = '', gmt = '']) =>
        id === authority ? [{ local: usDateTime(local), gmt: usDateTime(gmt) }] : [],
      );
      expect(hours).toHaveLength(springHours + autumnHours);
      const labels = hours.map(({ local }) => local as WallTime);
      expect(walkLabels(labels, zone)).toEqual(hours.map(({ gmt }) => gmt));
      expect(hours.map(({ gmt }) => wallAt(gmt, zone))).toEqual(labels);
    });
  });

  it('steps over the hour that spring skips', () => {
    const labels = ['01:50', '01:55', '03:00', '03:05'].map((time) => wall(`2026-03-08 ${time}`));
    expect(walkLabels(labels, EASTERN)).toEqual(
      ['06:50', '06:55', '07:00', '07:05'].map((time) => utc(`2026-03-08T${time}Z`)),
    );
  });

  it('drops a duplicate and a label out of order, and carries on after them', () => {
    const labels = ['10:00', '10:05', '10:05', '09:55', '10:00', '10:10'].map((time) =>
      wall(`2026-06-15 ${time}`),
    );
    expect(walkLabels(labels, EASTERN)).toEqual([
      utc('2026-06-15T14:00Z'),
      utc('2026-06-15T14:05Z'),
      undefined,
      undefined,
      undefined,
      utc('2026-06-15T14:10Z'),
    ]);
  });

  it('has no second pass to give on a clock that never changes', () => {
    const labels = [wall('2026-11-01 01:00'), wall('2026-11-01 01:00')];
    expect(walkLabels(labels, EST)).toEqual([utc('2026-11-01T06:00Z'), undefined]);
  });

  it('gives the third of three equal labels nothing', () => {
    const label = wall('2026-11-01 01:30');
    expect(walkLabels([label, label, label], EASTERN)).toEqual([
      utc('2026-11-01T05:30Z'),
      utc('2026-11-01T06:30Z'),
      undefined,
    ]);
  });

  it('returns nothing for no labels', () => {
    expect(walkLabels([], EASTERN)).toEqual([]);
  });
});

describe('local text', () => {
  it('tells the two passes of the repeated hour apart by offset', () => {
    expect(localIso(utc('2026-11-01T06:15Z'), CENTRAL)).toBe('2026-11-01T01:15:00-05:00');
    expect(localIso(utc('2026-11-01T07:15Z'), CENTRAL)).toBe('2026-11-01T01:15:00-06:00');
  });

  it.each([
    ['2026-03-08T06:59:59Z', EASTERN, '2026-03-08T01:59:59-05:00'],
    ['2026-03-08T07:00:00Z', EASTERN, '2026-03-08T03:00:00-04:00'],
    ['2026-03-08T07:59:59Z', CENTRAL, '2026-03-08T01:59:59-06:00'],
    ['2026-03-08T08:00:00Z', CENTRAL, '2026-03-08T03:00:00-05:00'],
    ['2026-03-08T09:59:59Z', PACIFIC, '2026-03-08T01:59:59-08:00'],
    ['2026-03-08T10:00:00Z', PACIFIC, '2026-03-08T03:00:00-07:00'],
    ['2026-11-01T05:59:59Z', EASTERN, '2026-11-01T01:59:59-04:00'],
    ['2026-11-01T06:00:00Z', EASTERN, '2026-11-01T01:00:00-05:00'],
    ['2026-11-01T06:59:59Z', CENTRAL, '2026-11-01T01:59:59-05:00'],
    ['2026-11-01T07:00:00Z', CENTRAL, '2026-11-01T01:00:00-06:00'],
    ['2026-11-01T08:59:59Z', PACIFIC, '2026-11-01T01:59:59-07:00'],
    ['2026-11-01T09:00:00Z', PACIFIC, '2026-11-01T01:00:00-08:00'],
    ['2026-07-04T05:00:00Z', EST, '2026-07-04T00:00:00-05:00'],
  ])('%s in %s', (instant, zone, text) => {
    expect(localIso(utc(instant), zone)).toBe(text);
  });

  it('writes UTC to the second and drops the rest', () => {
    expect(utcIso(Date.UTC(2026, 10, 1, 6, 15, 7, 999))).toBe('2026-11-01T06:15:07Z');
  });
});

describe('dates', () => {
  it('takes the local date at an instant', () => {
    expect(localDate(utc('2026-11-02T04:59Z'), EASTERN)).toBe('2026-11-01');
    expect(localDate(utc('2026-11-02T05:00Z'), EASTERN)).toBe('2026-11-02');
    expect(localDate(utc('2026-07-05T04:30Z'), EST)).toBe('2026-07-04');
  });

  it('lists each local date a span touches, and not the one it stops at', () => {
    expect(localDates(dayBounds('2026-11-01', EASTERN), EASTERN)).toEqual(['2026-11-01']);
    expect(localDates(span('2026-11-01T03:59Z', '2026-11-02T05:01Z'), EASTERN)).toEqual([
      '2026-10-31',
      '2026-11-01',
      '2026-11-02',
    ]);
    expect(localDates(span('2026-12-31T12:00Z', '2027-01-01T12:00Z'), PACIFIC)).toEqual([
      '2026-12-31',
      '2027-01-01',
    ]);
  });

  it('lists no date for a span that is empty or ends before it starts', () => {
    expect(localDates(span('2026-11-01T12:00Z', '2026-11-01T12:00Z'), EASTERN)).toEqual([]);
    expect(localDates(span('2026-11-02T12:00Z', '2026-11-01T12:00Z'), EASTERN)).toEqual([]);
  });

  it.each([
    ['2026-02-28', 1, '2026-03-01'],
    ['2024-02-28', 1, '2024-02-29'],
    ['2026-12-31', 1, '2027-01-01'],
    ['2026-03-09', -1, '2026-03-08'],
    ['2026-11-01', 0, '2026-11-01'],
  ])('%s and %i days is %s', (date, days, result) => {
    expect(addDays(date, days)).toBe(result);
  });

  it('counts hour 24 and minute 1440 as the next midnight', () => {
    const midnight = wall('2026-11-02 00:00');
    expect(wallTime(2026, 11, 1, 24)).toBe(midnight);
    expect(wallOnDate('2026-11-01', 1440)).toBe(midnight);
    expect(wallDate(midnight)).toBe('2026-11-02');
    expect(wallOnDate('2026-11-01', 75)).toBe(wall('2026-11-01 01:15'));
  });

  it('still answers after more days than it keeps offsets for', () => {
    for (let date = '2000-01-01'; date < '2022-01-01'; date = addDays(date, 1)) {
      localDate(utc(`${date}T12:00Z`), PACIFIC);
    }
    expect(localIso(utc('2026-11-01T09:00Z'), PACIFIC)).toBe('2026-11-01T01:00:00-08:00');
  });
});
