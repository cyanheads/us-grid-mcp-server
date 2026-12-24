/**
 * @fileoverview ISO New England's prices: which file answers which part of a window, and what its hour
 * labels mean. What becomes of failures is in `isone-answers.test.ts`, and time and caches are in
 * `isone-limits.test.ts`.
 * @module tests/services/operators/isone
 */

import { describe, expect, it } from 'vitest';
import type { PriceRow, Series } from '@/services/grid/types.js';
import { restoreClockAfterEach, utc } from '../../helpers/clock.js';
import {
  dayOf,
  daysOf,
  HUB,
  NODE_IDS,
  openIsone,
  POSTED,
  priceFile,
  priceRow,
  pricesIn,
  readPrices,
  sentFixture,
} from '../../helpers/isone.js';
import { gapsOf, LATEST, range, rowsOf, startsOf, steps } from '../../helpers/market.js';
import { askedFiles, sent } from '../../helpers/nyiso.js';

restoreClockAfterEach();

/** Thursday 2026-12-24, 12:30 in Boston. The hour that ended at noon is in the preliminary file. */
const NOON = '2026-12-24T17:30Z';

/** Segments as `revision start count`. */
const kindsOf = ({ segments }: Series<PriceRow>): string[] =>
  segments.map(({ revision, rows }) => `${revision} ${startsOf(rows)[0]} ${rows.length}`);

describe('files as ISO-NE sent them', () => {
  it('has 25 hours on the day the clocks go back, with `02X` as the second pass', async () => {
    const market = openIsone(NOON, {
      'lmp_rt_final_20261101.csv': sentFixture('isone-final-20261101.csv'),
    });
    const series = await readPrices(market, dayOf('2026-11-01'));
    const rows = rowsOf(series);
    expect(startsOf(rows)).toEqual(steps('2026-11-01T04:00Z', '2026-11-02T05:00Z', 60));
    expect(rows).toHaveLength(25);
    expect(gapsOf(series)).toEqual([]);
    // The lines `02`, `02X`, `03`, and `24` of the hub.
    expect([rows[1], rows[2], rows[3], rows[24]]).toEqual([
      hour('2026-11-01T05:00Z', 34.95, 34.65, 0, 0.3),
      hour('2026-11-01T06:00Z', 31.69, 31.42, 0, 0.27),
      hour('2026-11-01T07:00Z', 26.12, 25.91, 0, 0.21),
      hour('2026-11-02T04:00Z', 25.68, 25.37, 0, 0.31),
    ]);
    // `Report generated: 11/02/2026 14:52:03 EST`
    expect(series.segments).toMatchObject([
      {
        basis: 'market_result',
        nativeLengthSec: 3600,
        revision: 'final',
        sources: [
          {
            source: 'ISO-NE',
            report: 'ISO-NE real-time hourly prices, final, 2026-11-01',
            url: 'https://www.iso-ne.com/histRpts/rt-lmp/lmp_rt_final_20261101.csv',
            publishedAtMs: utc('2026-11-02T19:52:03Z'),
            retrievedAtMs: utc(NOON),
          },
        ],
      },
    ]);
  });

  it('has 23 hours on the day they go forward, without the line `03`', async () => {
    const market = openIsone(NOON, {
      'lmp_rt_final_20260308.csv': sentFixture('isone-final-20260308.csv'),
    });
    const series = await readPrices(market, dayOf('2026-03-08'));
    const rows = rowsOf(series);
    expect(startsOf(rows)).toEqual(steps('2026-03-08T05:00Z', '2026-03-09T04:00Z', 60));
    expect(rows).toHaveLength(23);
    expect(gapsOf(series)).toEqual([]);
    // The lines `02`, `04`, and `24`. The second is the hour from 3:00 daylight time.
    expect([rows[1], rows[2], rows[22]]).toEqual([
      hour('2026-03-08T06:00Z', 26.26, 26, 0, 0.26),
      hour('2026-03-08T07:00Z', 25.23, 24.99, 0, 0.24),
      hour('2026-03-09T03:00Z', 21.41, 21.21, 0, 0.2),
    ]);
    // `Report generated: 03/09/2026 14:10:04 EDT`
    expect(series.segments[0]?.sources[0]?.publishedAtMs).toBe(utc('2026-03-09T18:10:04Z'));
  });

  it('reads the preliminary file, whose columns have other names', async () => {
    const market = openIsone('2026-12-24T06:30Z', {
      'lmp_rt_prelim_20261224.csv': sentFixture('isone-prelim-20261224.csv'),
    });
    const series = await readPrices(market, dayOf('2026-12-24'), { node: '.Z.MAINE' });
    expect(rowsOf(series)).toEqual([hour('2026-12-24T05:00Z', 21.97, 22.93, 0, -0.96)]);
    expect(series.segments[0]?.revision).toBe('preliminary');
    expect(series.gaps).toEqual([
      {
        reason: 'not_published_yet',
        startMs: utc('2026-12-24T06:00Z'),
        endMs: utc('2026-12-25T05:00Z'),
        // Ten minutes after the hour is over.
        availableFromMs: utc('2026-12-24T07:10Z'),
      },
    ]);
  });

  it('reads a day-ahead file, and a place whose name has spaces in it', async () => {
    const market = openIsone(NOON, {
      'WW_DALMP_ISO_20261224.csv': sentFixture('isone-dayahead-20261224.csv'),
    });
    const window = dayOf('2026-12-24');
    const hub = rowsOf(await readPrices(market, window, { type: 'day_ahead' }));
    expect(startsOf(hub)).toEqual(steps('2026-12-24T05:00Z', '2026-12-25T05:00Z', 60));
    expect(hub[0]).toEqual(hour('2026-12-24T05:00Z', 26.95, 26.62, 0.03, 0.3));
    const node = await readPrices(market, window, {
      node: 'HC.VERNONHL13.8    ',
      type: 'day_ahead',
    });
    expect(rowsOf(node)[11]).toEqual(hour('2026-12-24T16:00Z', 35.35, 34.46, 0.07, 0.82));
  });

  it('has prices that are the sum of their parts, to the cent that ISO-NE rounds to', async () => {
    const market = openIsone(NOON, {
      'lmp_rt_final_20261101.csv': sentFixture('isone-final-20261101.csv'),
    });
    for (const node of [HUB, '.Z.MAINE', 'UN.FRNKLNSQ13.810CC']) {
      const rows = rowsOf(await readPrices(market, dayOf('2026-11-01'), { node }));
      expect(rows).toHaveLength(25);
      for (const {
        congestion = Number.NaN,
        energy = Number.NaN,
        loss = Number.NaN,
        price,
      } of rows) {
        expect(Math.abs(price - energy - congestion - loss)).toBeLessThan(0.0201);
      }
    }
  });
});

const hour = (
  start: string,
  price: number,
  energy: number,
  congestion: number,
  loss: number,
): PriceRow => ({ startMs: utc(start), lengthSec: 3600, price, energy, congestion, loss });

describe('a window of real-time prices', () => {
  it('takes each day from its best file, with no hour twice and none left out', async () => {
    const market = openIsone(NOON);
    const series = await readPrices(market, daysOf('2026-12-20', '2026-12-24'));
    expect(rowsOf(series)).toEqual(pricesIn('2026-12-20T05:00Z', '2026-12-24T17:00Z'));
    expect(kindsOf(series)).toEqual([
      'final 2026-12-20T05:00Z 48',
      'preliminary 2026-12-22T05:00Z 60',
    ]);
    expect(gapsOf(series)).toEqual(['not_published_yet 2026-12-24T17:00Z..2026-12-25T05:00Z']);
    // Today's prices are never final, so that file isn't asked for.
    expect(askedFiles(market).toSorted()).toEqual([
      'lmp_rt_final_20261220.csv',
      'lmp_rt_final_20261221.csv',
      'lmp_rt_final_20261222.csv',
      'lmp_rt_final_20261223.csv',
      'lmp_rt_prelim_20261222.csv',
      'lmp_rt_prelim_20261223.csv',
      'lmp_rt_prelim_20261224.csv',
    ]);
  });

  it('is whole across both changes of the clock', async () => {
    const market = openIsone(NOON);
    for (const [first, last, start, end] of [
      ['2026-10-31', '2026-11-02', '2026-10-31T04:00Z', '2026-11-03T05:00Z'],
      ['2026-03-07', '2026-03-09', '2026-03-07T05:00Z', '2026-03-10T04:00Z'],
    ] as const) {
      const series = await readPrices(market, daysOf(first, last));
      expect(rowsOf(series)).toEqual(pricesIn(start, end));
      expect(gapsOf(series)).toEqual([]);
      const dayAhead = await readPrices(market, daysOf(first, last), { type: 'day_ahead' });
      expect(rowsOf(dayAhead)).toEqual(pricesIn(start, end, HUB, 'day_ahead'));
    }
  });

  it('cuts days at the edges of the window', async () => {
    const market = openIsone(NOON);
    const series = await readPrices(market, range('2026-12-19T10:00Z', '2026-12-20T09:00Z'));
    expect(rowsOf(series)).toEqual(pricesIn('2026-12-19T10:00Z', '2026-12-20T09:00Z'));
    expect(gapsOf(series)).toEqual([]);
  });

  it('asks for no day after today', async () => {
    const market = openIsone(NOON);
    const series = await readPrices(market, daysOf('2026-12-24', '2026-12-27'));
    expect(gapsOf(series)).toEqual(['not_published_yet 2026-12-24T17:00Z..2026-12-28T05:00Z']);
    expect(askedFiles(market)).toEqual(['lmp_rt_prelim_20261224.csv']);
  });

  it('gives a place that no file has as missing, beside one that is there', async () => {
    const market = openIsone(NOON);
    const window = daysOf('2026-12-23', '2026-12-24');
    const found = await market.call((module, call) =>
      module.prices(['NO.SUCH.NODE', '.Z.MAINE'], 'real_time', window, call),
    );
    const [lacking, known] = [found.get('NO.SUCH.NODE'), found.get('.Z.MAINE')];
    expect(lacking?.segments).toEqual([]);
    expect(lacking && gapsOf(lacking)).toEqual([
      'missing_upstream 2026-12-23T05:00Z..2026-12-24T17:00Z',
      'not_published_yet 2026-12-24T17:00Z..2026-12-25T05:00Z',
    ]);
    expect(known && rowsOf(known)).toEqual(
      pricesIn('2026-12-23T05:00Z', '2026-12-24T17:00Z', '.Z.MAINE'),
    );
  });
});

describe('a window of day-ahead prices', () => {
  const dayAhead = { type: 'day_ahead' } as const;

  it('is one file a day, tomorrow included once it is posted', async () => {
    const market = openIsone('2026-12-24T18:20Z', {}, { ...POSTED, dayahead: '2026-12-25' });
    const series = await readPrices(market, daysOf('2026-12-23', '2026-12-25'), dayAhead);
    expect(rowsOf(series)).toEqual(
      pricesIn('2026-12-23T05:00Z', '2026-12-26T05:00Z', HUB, 'day_ahead'),
    );
    expect(gapsOf(series)).toEqual([]);
    expect(kindsOf(series)).toEqual(['not_stated 2026-12-23T05:00Z 72']);
    expect(askedFiles(market)).toEqual([
      'WW_DALMP_ISO_20261223.csv',
      'WW_DALMP_ISO_20261224.csv',
      'WW_DALMP_ISO_20261225.csv',
    ]);
  });

  it.each([
    ['2026-12-24T17:30Z', '2026-12-25', '2026-12-24T18:15Z'],
    // In summer, 13:15 in Boston is an hour earlier in UTC.
    ['2026-07-01T12:00Z', '2026-07-02', '2026-07-01T17:15Z'],
  ])('says at %s when tomorrow is expected, and asks for no later day', async (now, date, at) => {
    const today = now.slice(0, 10);
    const market = openIsone(now, {}, { ...POSTED, dayahead: today });
    const { gaps } = await readPrices(market, daysOf(date, date), dayAhead);
    expect(gaps).toMatchObject([{ reason: 'not_published_yet', availableFromMs: utc(at) }]);
    await readPrices(market, daysOf('2026-12-26', '2026-12-28'), dayAhead);
    expect(askedFiles(market)).toEqual([`WW_DALMP_ISO_${date.replaceAll('-', '')}.csv`]);
  });
});

describe('the first days of each market', () => {
  it.each([
    ['real_time', '2017-06-28', '2017-06-30', '2017-06-30T04:00Z', 'lmp_rt_final_20170630.csv'],
    ['day_ahead', '2015-11-28', '2015-11-30', '2015-11-30T05:00Z', 'WW_DALMP_ISO_20151130.csv'],
  ] as const)('are where %s prices begin', async (type, from, first, start, name) => {
    const market = openIsone(NOON);
    const series = await readPrices(market, daysOf(from, first), { type });
    expect(startsOf(rowsOf(series))[0]).toBe(start);
    expect(rowsOf(series)).toHaveLength(24);
    expect(series.gaps).toMatchObject([{ reason: 'before_history', endMs: utc(start) }]);
    expect(askedFiles(market)).toEqual([name]);
  });
});

describe('the latest price', () => {
  it('is the newest hour of the preliminary file', async () => {
    const market = openIsone(NOON);
    const series = await readPrices(market, LATEST);
    expect(rowsOf(series)).toEqual([priceRow(utc('2026-12-24T16:00Z'))]);
    expect(series.gaps).toEqual([]);
    expect(askedFiles(market)).toEqual(['lmp_rt_prelim_20261224.csv']);
  });

  it("is yesterday's last hour until today has a file", async () => {
    // Today's first hour comes at about 01:07.
    const market = openIsone('2026-12-24T05:30Z');
    const series = await readPrices(market, LATEST);
    expect(rowsOf(series)).toEqual([priceRow(utc('2026-12-24T04:00Z'))]);
    expect(series.gaps).toEqual([]);
  });

  it('is of the hour in progress, day-ahead', async () => {
    const market = openIsone(NOON);
    const series = await readPrices(market, LATEST, { type: 'day_ahead' });
    expect(rowsOf(series)).toEqual([priceRow(utc('2026-12-24T17:00Z'), HUB, 'day_ahead')]);
    expect(askedFiles(market)).toEqual(['WW_DALMP_ISO_20261224.csv']);
  });

  it('is missing for a place that the file lacks', async () => {
    const market = openIsone(NOON);
    const series = await readPrices(market, LATEST, { node: 'NO.SUCH.NODE' });
    expect(series.segments).toEqual([]);
    expect(gapsOf(series)).toEqual(['missing_upstream 2026-12-24T17:00Z..2026-12-24T18:00Z']);
    expect(askedFiles(market)).toEqual(['lmp_rt_prelim_20261224.csv']);
  });
});

it('leaves out an hour without a price, and a part that is blank', async () => {
  const file = priceFile('final', '2026-12-21')
    .replace(/("D","12\/21\/2026",03,"4001","[^"]*","HUB"),[^,]*/, '$1,')
    .replace(/("D","12\/21\/2026",05,"4001","[^"]*","HUB",[^,]*,[^,]*),[^,]*/, '$1,');
  const market = openIsone(NOON, { 'lmp_rt_final_20261221.csv': sent(file) });
  const series = await readPrices(market, dayOf('2026-12-21'));
  expect(gapsOf(series)).toEqual(['missing_upstream 2026-12-21T07:00Z..2026-12-21T08:00Z']);
  const { congestion: _, ...whole } = priceRow(utc('2026-12-21T09:00Z'));
  expect(rowsOf(series)[3]).toEqual(whole);
});

describe('the list of locations', () => {
  it("is the newest day-ahead file's, with ISO-NE's types", async () => {
    const market = openIsone(NOON);
    const list = await market.call((module, call) => module.locations(call));
    expect(list.map(({ id, type }) => [id, type])).toEqual([
      ['UN.FRNKLNSQ13.810CC', 'node'],
      ['.H.INTERNAL_HUB', 'hub'],
      ['.Z.MAINE', 'load_zone'],
      ['.I.ROSETON 345 1', 'interface'],
      ['LD.JEPSON  69  ', 'node'],
    ]);
    expect(list[1]).toEqual({
      id: '.H.INTERNAL_HUB',
      name: '.H.INTERNAL_HUB',
      type: 'hub',
      market: 'ISO-NE',
      marketTypes: ['real_time', 'day_ahead'],
    });
  });

  it("is yesterday's while today has no file", async () => {
    const market = openIsone(NOON, {}, { ...POSTED, dayahead: '2026-12-23' });
    const list = await market.call((module, call) => module.locations(call));
    expect(list.map(({ id }) => id)).toEqual(NODE_IDS);
    expect(askedFiles(market)).toEqual(['WW_DALMP_ISO_20261224.csv', 'WW_DALMP_ISO_20261223.csv']);
  });
});

it('has prices alone, on Eastern clocks', () => {
  const { module } = openIsone(NOON);
  expect(module.id).toBe('ISO-NE');
  expect(module.timeZone).toBe('America/New_York');
  const region = { authority: 'ISNE', key: 'ISNE' };
  expect(module.coverage('load', region, utc(NOON))).toBeUndefined();
  expect(module.coverage('generation', region, utc(NOON))).toBeUndefined();
  expect(module.load).toBeUndefined();
  expect(module.generation).toBeUndefined();
});
