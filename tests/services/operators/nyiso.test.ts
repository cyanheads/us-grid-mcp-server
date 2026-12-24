/**
 * @fileoverview NYISO's prices, read through the operator module with only the network and the clock
 * faked. Fixtures are rows of files saved from NYISO's site, for the dates in their names.
 * @module tests/services/operators/nyiso
 */

import { describe, expect, it } from 'vitest';
import type { PriceRow, Series } from '@/services/grid/types.js';
import { restoreClockAfterEach, utc } from '../../helpers/clock.js';
import { fixtureRows } from '../../helpers/fixtures.js';
import { gapsOf, isoMinute, LATEST, range, rowsOf, startsOf, steps } from '../../helpers/market.js';
import {
  archived,
  archiveOf,
  askedFiles,
  compact,
  datesFrom,
  dayAheadDay,
  dayAheadFile,
  dayOf,
  endsIn,
  openNyiso,
  POINTS,
  readPrices,
  realTimeDay,
  realTimeFile,
  sent,
  sentArchive,
  sentFixture,
  stamp,
  startsIn,
  wholeDay,
} from '../../helpers/nyiso.js';
import { status } from '../../helpers/upstream.js';

restoreClockAfterEach();

/** Sunday noon in New York. */
const NOON = '2026-12-20T17:00Z';

/** Every row's price is the `stamp` of the label its file had, so it can't be another row's. */
function expectStamps(rows: readonly PriceRow[], label: 'end' | 'start'): void {
  const labels = rows.map(({ lengthSec, startMs }) =>
    stamp(label === 'end' ? startMs + lengthSec * 1000 : startMs),
  );
  expect(rows.map(({ price }) => price)).toEqual(labels);
}

describe('the file a window is read from', () => {
  it('is the one with the newest interval, for the latest price', async () => {
    const market = openNyiso('2026-12-24T04:59Z', {
      'realtime_zone_lbmp.csv': sentFixture(
        'nyiso-realtime-zone-latest-20261224.csv',
        '2026-12-24T04:57:16Z',
      ),
    });
    const { gaps, segments } = await readPrices(market, LATEST);
    const url = 'https://mis.nyiso.com/public/realtime/realtime_zone_lbmp.csv';
    expect(market.asked().map(String)).toEqual([url]);
    expect(gaps).toEqual([]);
    // Labeled 12/24/2026 00:00:00: 15.25, with losses of -1.06 and congestion of -2.15.
    expect(segments).toMatchObject([
      {
        basis: 'market_result',
        nativeLengthSec: 300,
        rows: [
          {
            startMs: utc('2026-12-24T04:55Z'),
            lengthSec: 300,
            price: 15.25,
            loss: -1.06,
            congestion: 2.15,
          },
        ],
        sources: [{ source: 'NYISO', url, publishedAtMs: utc('2026-12-24T04:57:16Z') }],
      },
    ]);
  });

  it('gives an extra latest interval the time since the last 5-minute mark', async () => {
    const market = openNyiso('2026-12-20T15:26Z', {
      'realtime_zone_lbmp.csv': sent(realTimeFile([utc('2026-12-20T15:25:29Z')])),
    });
    expect(rowsOf(await readPrices(market, LATEST))).toMatchObject([
      { startMs: utc('2026-12-20T15:25Z'), lengthSec: 29 },
    ]);
  });

  it("is the day's own file, for today", async () => {
    const [start] = dayOf('2026-12-20');
    const market = openNyiso(NOON, {
      '20261220realtime_zone.csv': sent(realTimeFile(endsIn(start, NOON, 5)), NOON),
    });
    const series = await readPrices(market, range(start, NOON));
    expect(market.asked().map(String)).toEqual([
      'https://mis.nyiso.com/public/csv/realtime/20261220realtime_zone.csv',
    ]);
    expect(gapsOf(series)).toEqual([]);
    expect(startsOf(rowsOf(series))).toEqual(steps(start, NOON, 5));
    expectStamps(rowsOf(series), 'end');
  });

  it('is a file for each day, for up to three past days', async () => {
    const dates = datesFrom('2026-12-17', 3);
    const market = openNyiso(
      NOON,
      Object.fromEntries(
        dates.map((date) => [`${compact(date)}realtime_zone.csv`, sent(realTimeDay(date))]),
      ),
    );
    const window = ['2026-12-17T05:00Z', '2026-12-20T05:00Z'] as const;
    const series = await readPrices(market, range(...window));
    expect(askedFiles(market)).toEqual([
      '20261217realtime_zone.csv',
      '20261218realtime_zone.csv',
      '20261219realtime_zone.csv',
    ]);
    expect(gapsOf(series)).toEqual([]);
    expect(startsOf(rowsOf(series))).toEqual(steps(...window, 5));
  });

  it("is the month's archive, for a past day that has no file of its own any more", async () => {
    const market = openNyiso(NOON, {
      '20260601realtime_zone_csv.zip': archiveOf(
        datesFrom('2026-06-14', 3),
        'realtime_zone',
        realTimeDay,
      ),
    });
    const series = await readPrices(market, wholeDay('2026-06-15'));
    expect(market.asked().map(String)).toEqual([
      'https://mis.nyiso.com/public/csv/realtime/20260615realtime_zone.csv',
      'https://mis.nyiso.com/public/csv/realtime/20260601realtime_zone_csv.zip',
    ]);
    expect(gapsOf(series)).toEqual([]);
    expect(startsOf(rowsOf(series))).toEqual(steps('2026-06-15T04:00Z', '2026-06-16T04:00Z', 5));
  });

  it("goes from a month's archive to the days after it and to today without a seam", async () => {
    const now = '2026-12-03T17:00Z';
    const market = openNyiso(now, {
      '20261101realtime_zone_csv.zip': archiveOf(
        datesFrom('2026-11-26', 5),
        'realtime_zone',
        realTimeDay,
      ),
      '20261201realtime_zone.csv': sent(realTimeDay('2026-12-01')),
      '20261202realtime_zone.csv': sent(realTimeDay('2026-12-02')),
      '20261203realtime_zone.csv': sent(realTimeFile(endsIn('2026-12-03T05:00Z', now, 5)), now),
    });
    const series = await readPrices(market, range('2026-11-26T05:00Z', now));
    expect(askedFiles(market).toSorted()).toEqual([
      '20261101realtime_zone_csv.zip',
      '20261201realtime_zone.csv',
      '20261202realtime_zone.csv',
      '20261203realtime_zone.csv',
    ]);
    expect(gapsOf(series)).toEqual([]);
    expect(startsOf(rowsOf(series))).toEqual(steps('2026-11-26T05:00Z', now, 5));
    expectStamps(rowsOf(series), 'end');
    expect(series.segments).toHaveLength(1);
    expect(series.segments[0]?.sources).toHaveLength(4);
  });

  it("takes the days an archive lacks, or has only in part, from the days' own files", async () => {
    const whole = realTimeDay('2026-12-16');
    const part = realTimeFile(endsIn('2026-12-17T05:00Z', '2026-12-17T20:00Z', 5));
    const market = openNyiso(NOON, {
      '20261201realtime_zone_csv.zip': sentArchive([
        archived('20261216realtime_zone.csv', whole, '2026-12-16 23:57:06'),
        archived('20261217realtime_zone.csv', part, '2026-12-17 14:57:06'),
        archived('20261219realtime_zone.csv', realTimeDay('2026-12-19'), '2026-12-19 23:57:06'),
      ]),
      '20261217realtime_zone.csv': sent(realTimeDay('2026-12-17')),
      '20261218realtime_zone.csv': sent(realTimeDay('2026-12-18')),
    });
    const window = ['2026-12-16T05:00Z', '2026-12-20T05:00Z'] as const;
    const series = await readPrices(market, range(...window));
    expect(askedFiles(market).toSorted()).toEqual([
      '20261201realtime_zone_csv.zip',
      '20261217realtime_zone.csv',
      '20261218realtime_zone.csv',
    ]);
    expect(gapsOf(series)).toEqual([]);
    expect(startsOf(rowsOf(series))).toEqual(steps(...window, 5));
  });

  it("keeps an archive's part of a day whose own file fails", async () => {
    const part = realTimeFile(endsIn('2026-12-17T05:00Z', '2026-12-17T20:00Z', 5));
    const market = openNyiso(NOON, {
      '20261201realtime_zone_csv.zip': sentArchive([
        archived('20261216realtime_zone.csv', realTimeDay('2026-12-16'), '2026-12-16 23:57:06'),
        archived('20261217realtime_zone.csv', part, '2026-12-17 14:57:06'),
        archived('20261218realtime_zone.csv', realTimeDay('2026-12-18'), '2026-12-18 23:57:06'),
        archived('20261219realtime_zone.csv', realTimeDay('2026-12-19'), '2026-12-19 23:57:06'),
      ]),
      '20261217realtime_zone.csv': status(503),
    });
    const series = await readPrices(market, range('2026-12-16T05:00Z', '2026-12-20T05:00Z'));
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-17T20:00Z..2026-12-18T05:00Z']);
    expect(startsOf(rowsOf(series))).toEqual([
      ...steps('2026-12-16T05:00Z', '2026-12-17T20:00Z', 5),
      ...steps('2026-12-18T05:00Z', '2026-12-20T05:00Z', 5),
    ]);
  });

  it('is the day-ahead file of the date, tomorrow included', async () => {
    const market = openNyiso(NOON, {
      '20261220damlbmp_zone.csv': sent(dayAheadDay('2026-12-20')),
      '20261221damlbmp_zone.csv': sent(dayAheadDay('2026-12-21')),
    });
    const latest = await readPrices(market, LATEST, { type: 'day_ahead' });
    expect(market.asked().map(String)).toEqual([
      'https://mis.nyiso.com/public/csv/damlbmp/20261220damlbmp_zone.csv',
    ]);
    expect(rowsOf(latest)).toMatchObject([
      { startMs: utc(NOON), lengthSec: 3600, price: stamp(utc(NOON)) },
    ]);

    const window = [NOON, '2026-12-22T05:00Z'] as const;
    const ahead = await readPrices(market, range(...window), { type: 'day_ahead' });
    expect(askedFiles(market)).toEqual(['20261221damlbmp_zone.csv']);
    expect(gapsOf(ahead)).toEqual([]);
    expect(startsOf(rowsOf(ahead))).toEqual(steps(...window, 60));
    expectStamps(rowsOf(ahead), 'start');
  });

  it('is none for time before the markets opened', async () => {
    const market = openNyiso(NOON, {});
    const window = range('1999-11-10T05:00Z', '1999-11-18T05:00Z');
    for (const type of ['real_time', 'day_ahead'] as const) {
      expect(gapsOf(await readPrices(market, window, { type }))).toEqual([
        'before_history 1999-11-10T05:00Z..1999-11-18T05:00Z',
      ]);
    }
    expect(askedFiles(market)).toEqual([]);
  });
});

describe('labels', () => {
  it('are the ends of extra intervals too, whose lengths differ', async () => {
    const name = 'nyiso-realtime-zone-20261105-hour.csv';
    // The file is for 08:00 to 09:00, so its first row would reach back to midnight.
    const market = openNyiso(NOON, { '20261105realtime_zone.csv': sentFixture(name) });
    const window = range('2026-11-05T13:00Z', '2026-11-05T14:00Z');
    const rows = rowsOf(await readPrices(market, window, { point: 'CAPITL' }));
    const labels = fixtureRows(name).map(([time = '']) => time.slice(11));
    expect(labels.slice(0, 5)).toEqual([
      '08:00:00',
      '08:05:00',
      '08:09:45',
      '08:10:00',
      '08:14:45',
    ]);
    expect(startsOf(rows).slice(0, 4)).toEqual([
      '2026-11-05T13:00Z',
      '2026-11-05T13:05Z',
      '2026-11-05T13:09:45Z',
      '2026-11-05T13:10Z',
    ]);
    // From 08:05:00, 08:09:45, 08:45:00, 08:50:21, and so on.
    expect(rows.map(({ lengthSec }) => lengthSec)).toEqual([
      300, 285, 15, 285, 15, 285, 15, 300, 300, 300, 300, 300, 21, 279, 21, 6, 273, 300,
    ]);
    expect(rows.at(-1)?.price).toBe(28.79);
  });

  it('keep the two passes of the repeated hour apart', async () => {
    const realTime = openNyiso(NOON, {
      '20261101realtime_zone.csv': sentFixture('nyiso-realtime-zone-20261101.csv'),
    });
    const passes = range('2026-11-01T04:55Z', '2026-11-01T06:05Z');
    const rows = rowsOf(await readPrices(realTime, passes, { point: 'CAPITL' }));
    expect(startsOf(rows)).toEqual(steps('2026-11-01T04:55Z', '2026-11-01T06:05Z', 5));
    // 01:00:00 and 01:05:00, then 01:00:00 and 01:05:00 again.
    expect(rows.slice(0, 2).map(({ price }) => price)).toEqual([31.51, 33.49]);
    expect(rows.slice(-2).map(({ price }) => price)).toEqual([30.26, 33.55]);

    const dayAhead = openNyiso(NOON, {
      '20261101damlbmp_zone.csv': sentFixture('nyiso-dayahead-zone-20261101.csv'),
    });
    const hours = range('2026-11-01T04:00Z', '2026-11-01T07:00Z');
    const found = await readPrices(dayAhead, hours, { point: 'CAPITL', type: 'day_ahead' });
    expect(rowsOf(found).map((row) => [isoMinute(row.startMs), row.price])).toEqual([
      ['2026-11-01T04:00Z', 34.77],
      ['2026-11-01T05:00Z', 33.3],
      ['2026-11-01T06:00Z', 32.72],
    ]);
  });

  // The hour from 02:00 to 03:00 is missing on the first date, and from 01:00 to 02:00 comes twice on
  // the second.
  it.each([
    ['2026-03-08', '2026-03-08T05:00Z', '2026-03-09T04:00Z', 23],
    ['2026-11-01', '2026-11-01T04:00Z', '2026-11-02T05:00Z', 25],
  ])('fill all of %s in both markets', async (date, start, end, hours) => {
    const points = ['CAPITL', 'N.Y.C.', 'WEST'] as const;
    const market = openNyiso(NOON, {
      [`${compact(date)}realtime_zone.csv`]: sent(realTimeFile(endsIn(start, end, 5), points)),
      [`${compact(date)}damlbmp_zone.csv`]: sent(dayAheadFile(startsIn(start, end, 60), points)),
    });
    const realTime = await readPrices(market, range(start, end), { point: 'N.Y.C.' });
    expect(rowsOf(realTime)).toHaveLength(hours * 12);
    expect(startsOf(rowsOf(realTime))).toEqual(steps(start, end, 5));
    expectStamps(rowsOf(realTime), 'end');
    const dayAhead = await readPrices(market, range(start, end), {
      point: 'N.Y.C.',
      type: 'day_ahead',
    });
    expect(rowsOf(dayAhead)).toHaveLength(hours);
    expect(startsOf(rowsOf(dayAhead))).toEqual(steps(start, end, 60));
    expectStamps(rowsOf(dayAhead), 'start');
    expect([...gapsOf(realTime), ...gapsOf(dayAhead)]).toEqual([]);
  });

  // NYISO also publishes each hour's mean, in `rtlbmp_zone`. It fits labels that are starts through
  // 2005-01-30 and ends from the next day on. The other reading gives 19.03, 188.06, 111.17, 56.49.
  it.each([
    ['2000-01-06', '2000-01-06T16:00Z', 30.45, 2593],
    ['2005-01-30', '2005-01-30T22:00Z', 171.09, 618],
    ['2005-01-31', '2005-01-31T22:00Z', 124.18, 300],
    ['2005-02-07', '2005-02-07T13:00Z', 58.03, 1344],
  ])("give NYISO's own mean for an hour of %s", async (date, start, hourly, longestSec) => {
    const market = openNyiso(NOON, {
      [`${compact(date)}realtime_zone.csv`]: sentFixture(
        `nyiso-realtime-zone-${compact(date)}-hour.csv`,
      ),
    });
    const endMs = utc(start) + 3_600_000;
    const series = await readPrices(market, range(start, isoMinute(endMs)), { point: 'N.Y.C.' });
    // One price can hold for most of an hour, and then there is no gap in it.
    expect(gapsOf(series)).toEqual([]);
    const rows = rowsOf(series);
    expect(Math.max(...rows.map(({ lengthSec }) => lengthSec))).toBe(longestSec);
    const sum = rows.reduce((total, row) => {
      const untilMs = Math.min(endMs, row.startMs + row.lengthSec * 1000);
      return total + row.price * (untilMs - Math.max(utc(start), row.startMs));
    }, 0);
    expect(sum / 3_600_000).toBeCloseTo(hourly, 2);
  });
});

it('covers the midnight when labels went from starts to ends', async () => {
  const market = openNyiso(NOON, {
    '20050130realtime_zone.csv': sentFixture('nyiso-realtime-zone-20050130-hour.csv'),
    '20050131realtime_zone.csv': sentFixture('nyiso-realtime-zone-20050131-hour.csv'),
  });
  const window = range('2005-01-31T04:50Z', '2005-01-31T05:10Z');
  const series = await readPrices(market, window, { point: 'N.Y.C.' });
  expect(gapsOf(series)).toEqual([]);
  // The last label kept of the 30th is 18:10:31, and its price holds until midnight. The first of the
  // 31st is 00:00:43, and the next one kept is 16:45:43.
  expect(rowsOf(series).map((row) => [isoMinute(row.startMs), row.lengthSec, row.price])).toEqual([
    ['2005-01-30T23:10:31Z', 20_969, 65.24],
    ['2005-01-31T05:00Z', 43, 37.82],
    ['2005-01-31T05:00:43Z', 60_300, 64.38],
  ]);
});

describe('components', () => {
  // NYISO's price is energy plus losses minus congestion, and energy is one number everywhere. It is
  // 14.16 in the interval that ends at midnight on 2026-12-24, and 15.26 in the hour after.
  it.each([
    {
      type: 'real_time',
      file: 'nyiso-realtime-zone-latest-20261224.csv',
      name: 'realtime_zone_lbmp.csv',
      energy: 14.16,
    },
    {
      type: 'day_ahead',
      file: 'nyiso-dayahead-zone-20261224-hour.csv',
      name: '20261224damlbmp_zone.csv',
      energy: 15.26,
    },
  ] as const)('add up to one energy price at all points, $type', async (feed) => {
    const market = openNyiso('2026-12-24T05:01Z', { [feed.name]: sentFixture(feed.file) });
    const found = await market.call((module, call) =>
      module.prices(POINTS, feed.type, LATEST, call),
    );
    const rows = POINTS.map((point) => found.get(point)?.segments[0]?.rows[0]);
    expect(fixtureRows(feed.file)).toHaveLength(15);
    for (const row of rows) {
      const { congestion = Number.NaN, loss = Number.NaN, price = Number.NaN } = row ?? {};
      expect(Math.abs(price - loss - congestion - feed.energy)).toBeLessThan(0.021);
      expect(row).not.toHaveProperty('energy');
    }
  });

  it('are left out where a cell is blank, and so is a row without a price', async () => {
    const ends = endsIn('2026-12-19T05:00Z', '2026-12-19T05:15Z', 5);
    const [head = '', first = '', second = '', third = ''] = realTimeFile(ends).split('\r\n');
    const lines = [
      head,
      first.replace(/,1\.00,-2\.00$/, ',,'),
      second.replace(/,[\d.]+,1\.00/, ',,1.00'),
      third,
      '',
    ];
    const market = openNyiso(NOON, { '20261219realtime_zone.csv': sent(lines.join('\r\n')) });
    const series = await readPrices(market, range('2026-12-19T05:00Z', '2026-12-19T05:15Z'));
    const length = { lengthSec: 300 };
    expect(rowsOf(series)).toEqual([
      { ...length, startMs: utc('2026-12-19T05:00Z'), price: stamp(ends[0] ?? 0) },
      {
        ...length,
        startMs: utc('2026-12-19T05:10Z'),
        price: stamp(ends[2] ?? 0),
        loss: 1,
        congestion: 2,
      },
    ]);
    expect(gapsOf(series)).toEqual(['missing_upstream 2026-12-19T05:05Z..2026-12-19T05:10Z']);
  });
});

describe('rows for time to come', () => {
  const HEAD = realTimeFile([]);
  // The files of 2026-12-23 and 12-24 as they were at 23:42 on the 23rd, for WEST. The first has a
  // label at 23:45 and then one at midnight. The second has nothing that had happened.
  const TODAY = `${HEAD}"12/23/2026 23:35:00","WEST",61752,20.29,-1.64,-0.09\r\n"12/23/2026 23:40:00","WEST",61752,20.28,-1.55,-0.01\r\n"12/23/2026 23:45:00","WEST",61752,20.29,-1.61,-0.09\r\n"12/24/2026 00:00:00","WEST",61752,7.22,-0.25,-3.72\r\n`;
  const TOMORROW = `${HEAD}"12/24/2026 00:15:00","WEST",61752,2.75,0.12,-4.53\r\n"12/24/2026 00:30:00","WEST",61752,2.21,0.15,-4.63\r\n"12/24/2026 02:00:00","WEST",61752,0.96,0.22,-4.85\r\n`;
  const WRITTEN = '2026-12-24T04:42:06Z';

  it("are dropped from today's file, and come later", async () => {
    const market = openNyiso('2026-12-24T04:43Z', {
      '20261223realtime_zone.csv': sent(TODAY, WRITTEN),
      '20261224realtime_zone.csv': sent(TOMORROW, WRITTEN),
    });
    const series = await readPrices(market, range('2026-12-24T04:35Z', '2026-12-25T05:00Z'));
    expect(rowsOf(series).map((row) => [isoMinute(row.startMs), row.price])).toEqual([
      ['2026-12-24T04:35Z', 20.28],
      ['2026-12-24T04:40Z', 20.29],
    ]);
    expect(gapsOf(series)).toEqual(['not_published_yet 2026-12-24T04:45Z..2026-12-25T05:00Z']);
  });

  it('leave a new day empty until its first interval is over', async () => {
    const market = openNyiso('2026-12-24T05:03Z', {
      '20261224realtime_zone.csv': sent(TOMORROW, WRITTEN),
    });
    const series = await readPrices(market, wholeDay('2026-12-24'));
    expect(rowsOf(series)).toEqual([]);
    expect(series.gaps).toEqual([
      {
        startMs: utc('2026-12-24T05:00Z'),
        endMs: utc('2026-12-25T05:00Z'),
        reason: 'not_published_yet',
        availableFromMs: utc('2026-12-24T05:05Z'),
      },
    ]);
  });

  // The first asks for the days' own files before the archive, and the second after it.
  it.each([
    ['two days', '2026-12-23T05:00Z'],
    ['four days', '2026-12-21T05:00Z'],
  ])("are dropped from a month's archive by its files' own times, for %s", async (_, start) => {
    const market = openNyiso('2026-12-28T17:00Z', {
      '20261201realtime_zone_csv.zip': sentArchive([
        archived('20261221realtime_zone.csv', realTimeDay('2026-12-21'), '2026-12-21 23:57:08'),
        archived('20261222realtime_zone.csv', realTimeDay('2026-12-22'), '2026-12-22 23:57:12'),
        archived('20261223realtime_zone.csv', TODAY, '2026-12-23 23:42:06'),
        archived('20261224realtime_zone.csv', TOMORROW, '2026-12-23 23:42:14'),
      ]),
    });
    const series = await readPrices(market, range(start, '2026-12-25T05:00Z'));
    expect(rowsOf(series).at(-1)).toMatchObject({
      startMs: utc('2026-12-24T04:40Z'),
      lengthSec: 300,
      price: 20.29,
    });
    // These days are over, and nothing more will come for them.
    expect(gapsOf(series)).toEqual(['missing_upstream 2026-12-24T04:45Z..2026-12-25T05:00Z']);
  });
});

describe('a day without a file', () => {
  it.each(['real_time', 'day_ahead'] as const)('is missing once it is over, %s', async (type) => {
    const market = openNyiso(NOON, {});
    const series = await readPrices(market, wholeDay('2026-10-05'), { type });
    expect(gapsOf(series)).toEqual(['missing_upstream 2026-10-05T04:00Z..2026-10-06T04:00Z']);
    expect(askedFiles(market)).toHaveLength(2);
  });

  it('is still to come until an hour after its midnight', async () => {
    const before = openNyiso('2026-12-20T05:30Z', {});
    const early = await readPrices(before, wholeDay('2026-12-19'));
    expect(gapsOf(early)).toEqual(['not_published_yet 2026-12-19T05:00Z..2026-12-20T05:00Z']);
    expect(askedFiles(before)).toEqual(['20261219realtime_zone.csv']);

    const later = openNyiso('2026-12-20T06:00Z', {});
    expect(gapsOf(await readPrices(later, wholeDay('2026-12-19')))).toEqual([
      'missing_upstream 2026-12-19T05:00Z..2026-12-20T05:00Z',
    ]);
  });

  it("says when tomorrow's day-ahead prices come: about 09:35 Eastern", async () => {
    const market = openNyiso('2026-12-20T14:00Z', {});
    const { gaps } = await readPrices(market, wholeDay('2026-12-21'), { type: 'day_ahead' });
    expect(gaps).toEqual([
      {
        startMs: utc('2026-12-21T05:00Z'),
        endMs: utc('2026-12-22T05:00Z'),
        reason: 'not_published_yet',
        availableFromMs: utc('2026-12-20T14:35Z'),
      },
    ]);
  });

  it('is not asked for when it is still ahead', async () => {
    const market = openNyiso(NOON, {});
    const realTime = await readPrices(market, wholeDay('2026-12-21'));
    const dayAhead = await readPrices(market, wholeDay('2026-12-22'), { type: 'day_ahead' });
    expect(askedFiles(market)).toEqual([]);
    expect(realTime.gaps).toMatchObject([
      { reason: 'not_published_yet', availableFromMs: utc('2026-12-21T05:05Z') },
    ]);
    expect(dayAhead.gaps).toMatchObject([
      { reason: 'not_published_yet', availableFromMs: utc('2026-12-21T14:35Z') },
    ]);
  });
});

it('has nothing for a point that is in no file', async () => {
  const market = openNyiso(NOON, {
    '20261219realtime_zone.csv': sent(realTimeDay('2026-12-19')),
    'realtime_zone_lbmp.csv': sent(realTimeFile([utc(NOON)])),
  });
  const found = await market.call((module, call) =>
    module.prices(['WEST', 'EAST'], 'real_time', wholeDay('2026-12-19'), call),
  );
  expect(rowsOf(found.get('WEST') as Series<PriceRow>)).toHaveLength(288);
  expect(gapsOf(found.get('EAST') as Series<PriceRow>)).toEqual([
    'missing_upstream 2026-12-19T05:00Z..2026-12-20T05:00Z',
  ]);
  expect(gapsOf(await readPrices(market, LATEST, { point: 'EAST' }))).toEqual([
    'missing_upstream 2026-12-20T17:00Z..2026-12-20T17:05Z',
  ]);
});
