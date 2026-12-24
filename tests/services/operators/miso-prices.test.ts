/**
 * @fileoverview MISO's prices: which reply answers which part of a window, what its labels mean, and
 * the handover from one reply to the next. What becomes of failures is in `miso-answers.test.ts`, and
 * time, pacing, and caches are in `miso-limits.test.ts`.
 * @module tests/services/operators/miso-prices
 */

import { describe, expect, it, vi } from 'vitest';
import type { PriceRow, Segment, Series } from '@/services/grid/types.js';
import { restoreClockAfterEach, utc } from '../../helpers/clock.js';
import { fixtureBytes } from '../../helpers/fixtures.js';
import {
  gapsOf,
  LATEST,
  type Market,
  range,
  rowsOf,
  startsOf,
  steps,
} from '../../helpers/market.js';
import {
  askedFor,
  dailyName,
  datesOf,
  dayOf,
  daysOf,
  FIVE_MIN,
  HOUR,
  monthName,
  monthZip,
  NODES,
  openMiso,
  POSTED,
  priceRow,
  pricesIn,
  type ReportKind,
  readPrices,
  reportFile,
  sent,
  sentFixture,
  sentJson,
  table,
  tuples,
} from '../../helpers/miso.js';
import { status } from '../../helpers/upstream.js';
import { buildZip } from '../../helpers/zip.js';

restoreClockAfterEach();

/** Thursday 2026-12-24, 12:02 on MISO's clock. The newest interval ended at 12:00. */
const NOON = '2026-12-24T17:02Z';

const HUBS = [
  'ARKANSAS.HUB',
  'ILLINOIS.HUB',
  'INDIANA.HUB',
  'LOUISIANA.HUB',
  'MICHIGAN.HUB',
  'MINN.HUB',
  'MS.HUB',
  'TEXAS.HUB',
];

/** Segments as `revision seconds start count`. */
const kindsOf = ({ segments }: Series<PriceRow>): string[] =>
  segments.map(
    ({ nativeLengthSec, revision, rows }: Segment<PriceRow>) =>
      `${revision} ${nativeLengthSec} ${startsOf(rows)[0]} ${rows.length}`,
  );

/** The last request of each file, without its order: some are asked for side by side. */
const askedSorted = (market: Market): string[] => askedFor(market).toSorted();

describe('replies as MISO sent them', () => {
  it("reads Rolling's labels as ends: twelve of them average to MISO's own hourly price", async () => {
    // Both saved on 2026-12-24 at about 01:10. The hourly prices are in the table, under `HE 1`.
    const { LMPData } = JSON.parse(
      new TextDecoder().decode(fixtureBytes('miso-table-20261224.txt')),
    );
    const hourly = new Map<string, number>(
      LMPData.HourlyIntegratedLMP.PricingNode.map(({ LMP, name }: Record<string, string>) => [
        name,
        Number(LMP),
      ]),
    );
    const market = openMiso('2026-12-24T06:12Z', {
      Rolling: sentFixture('miso-rolling-20261224.txt', 'application/json'),
    });
    const window = range('2026-12-24T05:00Z', '2026-12-24T06:00Z');
    const found = await market.call((module, call) =>
      module.prices(HUBS, 'real_time', window, call),
    );
    for (const hub of HUBS) {
      const series = found.get(hub);
      const rows = series ? rowsOf(series) : [];
      expect(startsOf(rows)).toEqual(steps('2026-12-24T05:00Z', '2026-12-24T06:00Z', 5));
      const mean = rows.reduce((sum, { price }) => sum + price, 0) / 12;
      // The table has two decimals, so the two can differ by half a cent.
      expect(Math.abs(mean - (hourly.get(hub) ?? Number.NaN))).toBeLessThan(0.0051);
    }
    // `["2026-12-24T00:05:00","MINN.HUB","5.23","-0.33","-8.15"]`, where loss comes before congestion.
    const minnesota = found.get('MINN.HUB');
    expect(minnesota && rowsOf(minnesota)[0]).toEqual({
      startMs: utc('2026-12-24T05:00Z'),
      lengthSec: 300,
      price: 5.23,
      loss: -0.33,
      congestion: -8.15,
    });
  });

  it('gives the interval that ended at midnight to the day it lies in', async () => {
    const market = openMiso('2026-12-24T06:12Z', {
      Rolling: sentFixture('miso-rolling-20261224.txt', 'application/json'),
    });
    // The label 00:00 is the last interval of the 23rd, whose hourly report isn't there yet.
    const series = await readPrices(market, range('2026-12-24T04:00Z', '2026-12-24T05:05Z'));
    expect(rowsOf(series)).toMatchObject([{ startMs: utc('2026-12-24T05:00Z'), price: 5.23 }]);
    expect(gapsOf(series)).toEqual(['not_published_yet 2026-12-24T04:00Z..2026-12-24T05:00Z']);
  });

  it('reads a real-time report', async () => {
    const market = openMiso(NOON, {
      '20261222_rt_lmp_prelim.csv': sentFixture('miso-realtime-20261222.csv'),
    });
    const rows = rowsOf(await readPrices(market, dayOf('2026-12-22')));
    expect(startsOf(rows)).toEqual(steps('2026-12-22T05:00Z', '2026-12-23T05:00Z', 60));
    // `HE 1`, `HE 15`, and `HE 24` of MINN.HUB on the lines LMP, MCC, and MLC.
    expect([rows[0], rows[14], rows[23]]).toEqual([
      {
        startMs: utc('2026-12-22T05:00Z'),
        lengthSec: 3600,
        price: 15.52,
        congestion: -3.87,
        loss: -1.65,
      },
      {
        startMs: utc('2026-12-22T19:00Z'),
        lengthSec: 3600,
        price: 5.37,
        congestion: -30.02,
        loss: -1.37,
      },
      {
        startMs: utc('2026-12-23T04:00Z'),
        lengthSec: 3600,
        price: 29.03,
        congestion: 12.7,
        loss: -1.18,
      },
    ]);
  });

  it('reads a day-ahead report', async () => {
    const market = openMiso(NOON, {
      '20261224_da_expost_lmp.csv': sentFixture('miso-dayahead-20261224.csv'),
    });
    const rows = rowsOf(await readPrices(market, dayOf('2026-12-24'), { type: 'day_ahead' }));
    expect(startsOf(rows)).toEqual(steps('2026-12-24T05:00Z', '2026-12-25T05:00Z', 60));
    // `HE 11`, where MISO writes `-.73`.
    expect(rows[10]).toEqual({
      startMs: utc('2026-12-24T15:00Z'),
      lengthSec: 3600,
      price: 17.72,
      congestion: -0.73,
      loss: -1.25,
    });
  });

  it('reads a day of February 2021 from its zip, with the cold spell in it', async () => {
    const days = datesOf('2021-02').map((date) => ({
      name: dailyName('rt_lmp_final', date),
      text:
        date === '2021-02-15'
          ? fixtureBytes('miso-realtime-20210215.csv')
          : reportFile('rt_lmp_final', date),
    }));
    const market = openMiso(NOON, { '202102_rt_lmp_final_csv.zip': sent(buildZip(days)) });
    const series = await readPrices(market, dayOf('2021-02-15'), { node: 'TEXAS.HUB' });
    // `HE 22`
    expect(rowsOf(series)[21]).toEqual({
      startMs: utc('2021-02-16T02:00Z'),
      lengthSec: 3600,
      price: 1262.13,
      congestion: 588.98,
      loss: 36.89,
    });
    expect(kindsOf(series)).toEqual(['final 3600 2021-02-15T05:00Z 24']);
  });

  it('reads the first day of the market, whose report has prices alone and names with spaces', async () => {
    const files = [
      { name: '20050401_rt_lmp_final.csv', text: fixtureBytes('miso-realtime-20050401.csv') },
    ];
    const market = openMiso(NOON, { '200504_rt_lmp_final_csv.zip': sent(buildZip(files)) });
    const window = daysOf('2005-03-31', '2005-04-01');
    const series = await readPrices(market, window, { node: 'CINERGY.HUB' });
    expect(gapsOf(series)).toEqual(['before_history 2005-03-31T05:00Z..2005-04-01T05:00Z']);
    const rows = rowsOf(series);
    expect(startsOf(rows)).toEqual(steps('2005-04-01T05:00Z', '2005-04-02T05:00Z', 60));
    // `HE 20`. No part of it is published, and none is made up.
    expect(rows[19]).toEqual({
      startMs: utc('2005-04-02T00:00Z'),
      lengthSec: 3600,
      price: 92.31,
    });
    expect(askedFor(market)).toEqual(['200504_rt_lmp_final_csv.zip']);
  });

  it('takes the latest prices from the table', async () => {
    // `RefId` is `24-Dec-2026 - Interval 01:10 EST`, and the day-ahead hour is `HE 2`.
    const market = openMiso('2026-12-24T06:12Z', {
      GetLmpConsolidatedTable: sentFixture('miso-table-20261224.txt', 'application/json'),
    });
    const latest = await readPrices(market, LATEST);
    expect(rowsOf(latest)).toEqual([
      {
        startMs: utc('2026-12-24T06:05Z'),
        lengthSec: 300,
        price: 2.96,
        congestion: -7.04,
        loss: -0.37,
      },
    ]);
    expect(latest.segments[0]).toMatchObject({ basis: 'market_result', nativeLengthSec: 300 });
    const dayAhead = await readPrices(market, LATEST, { type: 'day_ahead' });
    expect(rowsOf(dayAhead)).toEqual([
      {
        startMs: utc('2026-12-24T06:00Z'),
        lengthSec: 3600,
        price: 8.56,
        congestion: -5.8,
        loss: -0.69,
      },
    ]);
    expect(askedFor(market)).toEqual(['GetLmpConsolidatedTable']);
  });
});

describe('a window of real-time prices', () => {
  it('takes each day from its best reply, with no row twice and none left out', async () => {
    const market = openMiso(NOON);
    const series = await readPrices(market, daysOf('2026-12-16', '2026-12-24'));
    expect(rowsOf(series)).toEqual([
      ...pricesIn('2026-12-16T05:00Z', '2026-12-23T05:00Z', HOUR),
      ...pricesIn('2026-12-24T05:00Z', '2026-12-24T17:00Z', FIVE_MIN),
    ]);
    expect(kindsOf(series)).toEqual([
      'final 3600 2026-12-16T05:00Z 72',
      'preliminary 3600 2026-12-19T05:00Z 96',
      'not_stated 300 2026-12-24T05:00Z 144',
    ]);
    // Yesterday's report can still come, and so can the rest of today.
    expect(gapsOf(series)).toEqual([
      'not_published_yet 2026-12-23T05:00Z..2026-12-24T05:00Z',
      'not_published_yet 2026-12-24T17:00Z..2026-12-25T05:00Z',
    ]);
    expect(series.gaps[1]?.availableFromMs).toBe(utc('2026-12-24T17:10Z'));
    expect(askedSorted(market)).toEqual(
      [
        ...['16', '17', '18', '19', '20', '21', '22'].map((day) => `202612${day}_rt_lmp_final.csv`),
        ...['19', '20', '21', '22', '23'].map((day) => `202612${day}_rt_lmp_prelim.csv`),
        'Rolling',
      ].toSorted(),
    );
  });

  it('says where each part is from', async () => {
    const market = openMiso(NOON);
    const { segments } = await readPrices(market, daysOf('2026-12-22', '2026-12-24'));
    expect(segments.map(({ sources }) => sources)).toMatchObject([
      [
        {
          source: 'MISO',
          report: 'MISO real-time hourly prices, preliminary, 2026-12-22',
          url: 'https://docs.misoenergy.org/marketreports/20261222_rt_lmp_prelim.csv',
          retrievedAtMs: utc(NOON),
        },
      ],
      [
        {
          source: 'MISO',
          url: 'https://public-api.misoenergy.org/api/MarketPricing/GetRealTimeFiveMinExPost/Rolling',
        },
      ],
    ]);
  });

  it('cuts days at the edges of the window', async () => {
    const market = openMiso(NOON);
    const series = await readPrices(market, range('2026-12-17T10:00Z', '2026-12-18T09:00Z'));
    expect(rowsOf(series)).toEqual(pricesIn('2026-12-17T10:00Z', '2026-12-18T09:00Z', HOUR));
    expect(gapsOf(series)).toEqual([]);
    const today = await readPrices(market, range('2026-12-24T08:10Z', '2026-12-24T09:25Z'));
    expect(rowsOf(today)).toEqual(pricesIn('2026-12-24T08:10Z', '2026-12-24T09:25Z', FIVE_MIN));
  });

  it('goes from the zips to the daily files at the start of 2023', async () => {
    const market = openMiso(NOON);
    const series = await readPrices(market, daysOf('2022-11-29', '2023-01-02'));
    expect(rowsOf(series)).toEqual(pricesIn('2022-11-29T05:00Z', '2023-01-03T05:00Z', HOUR));
    expect(gapsOf(series)).toEqual([]);
    expect(kindsOf(series)).toEqual(['final 3600 2022-11-29T05:00Z 840']);
    expect(askedSorted(market)).toEqual([
      '202211_rt_lmp_final_csv.zip',
      '202212_rt_lmp_final_csv.zip',
      '20230101_rt_lmp_final.csv',
      '20230102_rt_lmp_final.csv',
    ]);
  });

  it('gives a point that no report has as missing, beside one that is there', async () => {
    const market = openMiso(NOON);
    const window = daysOf('2026-12-21', '2026-12-24');
    const found = await market.call((module, call) =>
      module.prices(['NO.SUCH.HUB', 'AECI'], 'real_time', window, call),
    );
    const [lacking, known] = [found.get('NO.SUCH.HUB'), found.get('AECI')];
    expect(lacking?.segments).toEqual([]);
    expect(lacking && gapsOf(lacking)).toEqual([
      'missing_upstream 2026-12-21T05:00Z..2026-12-23T05:00Z',
      'not_published_yet 2026-12-23T05:00Z..2026-12-24T05:00Z',
      'missing_upstream 2026-12-24T05:00Z..2026-12-24T17:00Z',
      'not_published_yet 2026-12-24T17:00Z..2026-12-25T05:00Z',
    ]);
    expect(known && rowsOf(known)).toEqual([
      ...pricesIn('2026-12-21T05:00Z', '2026-12-23T05:00Z', HOUR, 'AECI'),
      ...pricesIn('2026-12-24T05:00Z', '2026-12-24T17:00Z', FIVE_MIN, 'AECI'),
    ]);
  });
});

describe('a window of day-ahead prices', () => {
  const dayAhead = { type: 'day_ahead' } as const;
  const pricesOf = (start: string, end: string) =>
    pricesIn(start, end, HOUR, 'MINN.HUB', 'day_ahead');

  it('is one report a day, tomorrow included once it is posted', async () => {
    const market = openMiso(NOON, {}, { ...POSTED, dayAhead: '2026-12-25' });
    const series = await readPrices(market, daysOf('2026-12-22', '2026-12-25'), dayAhead);
    expect(rowsOf(series)).toEqual(pricesOf('2026-12-22T05:00Z', '2026-12-26T05:00Z'));
    expect(gapsOf(series)).toEqual([]);
    expect(kindsOf(series)).toEqual(['not_stated 3600 2026-12-22T05:00Z 96']);
    expect(askedSorted(market)).toEqual(
      ['22', '23', '24', '25'].map((day) => `202612${day}_da_expost_lmp.csv`),
    );
  });

  it('says when tomorrow is expected, and asks for no later day', async () => {
    const market = openMiso(NOON);
    const { gaps, segments } = await readPrices(
      market,
      daysOf('2026-12-24', '2026-12-27'),
      dayAhead,
    );
    expect(segments.flatMap(({ rows }) => rows)).toHaveLength(24);
    expect(gaps).toEqual([
      {
        reason: 'not_published_yet',
        startMs: utc('2026-12-25T05:00Z'),
        endMs: utc('2026-12-28T05:00Z'),
        // 14:00 on the day before. Reports have come at about 13:50.
        availableFromMs: utc('2026-12-24T19:00Z'),
      },
    ]);
    expect(askedSorted(market)).toEqual([
      '20261224_da_expost_lmp.csv',
      '20261225_da_expost_lmp.csv',
    ]);
  });

  it('follows the change of the report name in March 2015', async () => {
    const market = openMiso(NOON);
    const series = await readPrices(market, daysOf('2015-02-27', '2015-03-02'), dayAhead);
    expect(rowsOf(series)).toEqual(pricesOf('2015-02-27T05:00Z', '2015-03-03T05:00Z'));
    expect(askedSorted(market)).toEqual(['201502_da_lmp_csv.zip', '201503_da_expost_lmp_csv.zip']);
  });
});

describe('a month whose daily files have gone into a zip since this was written', () => {
  // MISO zipped 2022 early in 2025, so the files of 2023 will go the same way.
  const later = { ...POSTED, firstDaily: '2023-03-01' };

  it('is found there, and asked for as a zip from then on', async () => {
    const market = openMiso(NOON, {}, later);
    const first = await readPrices(market, dayOf('2023-01-10'));
    expect(rowsOf(first)).toEqual(pricesIn('2023-01-10T05:00Z', '2023-01-11T05:00Z', HOUR));
    expect(kindsOf(first)).toEqual(['final 3600 2023-01-10T05:00Z 24']);
    expect(askedFor(market)).toEqual([
      '20230110_rt_lmp_final.csv',
      '20230110_rt_lmp_prelim.csv',
      '202301_rt_lmp_final_csv.zip',
    ]);
    // The rest of the month came with it.
    const second = await readPrices(market, daysOf('2023-01-11', '2023-01-31'));
    expect(rowsOf(second)).toEqual(pricesIn('2023-01-11T05:00Z', '2023-02-01T05:00Z', HOUR));
    expect(askedFor(market)).toEqual([]);
    // What is known of one market says nothing about the other.
    await readPrices(market, dayOf('2023-01-10'), { type: 'day_ahead' });
    expect(askedFor(market)).toEqual([
      '20230110_da_expost_lmp.csv',
      '202301_da_expost_lmp_csv.zip',
    ]);
  });

  it('is still read day by day when its zip holds a stray day', async () => {
    // The ex-post zip of February 2015 holds only the 19th.
    const zip = sent(monthZip('rt_lmp_final', ['2024-05-19']));
    const market = openMiso(NOON, {
      '202405_rt_lmp_final_csv.zip': zip,
      '20240518_rt_lmp_final.csv': status(404),
      '20240518_rt_lmp_prelim.csv': status(404),
    });
    const lacking = await readPrices(market, dayOf('2024-05-18'));
    expect(gapsOf(lacking)).toEqual(['missing_upstream 2024-05-18T05:00Z..2024-05-19T05:00Z']);
    expect(askedFor(market)).toContain('202405_rt_lmp_final_csv.zip');
    const next = await readPrices(market, dayOf('2024-05-20'));
    expect(rowsOf(next)).toEqual(pricesIn('2024-05-20T05:00Z', '2024-05-21T05:00Z', HOUR));
    expect(askedFor(market)).toEqual(['20240520_rt_lmp_final.csv']);
  });
});

describe("the days when other markets' clocks change", () => {
  it.each(['2026-03-08', '2026-11-01'])('have 24 hours at UTC−5: %s', async (date) => {
    const market = openMiso(NOON);
    const next = date === '2026-03-08' ? '2026-03-09' : '2026-11-02';
    for (const type of ['real_time', 'day_ahead'] as const) {
      const series = await readPrices(market, dayOf(date), { type });
      expect(rowsOf(series)).toEqual(
        pricesIn(`${date}T05:00Z`, `${next}T05:00Z`, HOUR, 'MINN.HUB', type),
      );
      expect(rowsOf(series)).toHaveLength(24);
      expect(gapsOf(series)).toEqual([]);
    }
  });

  it.each([
    ['2026-03-08', '2026-03-09T04:57Z'],
    ['2026-11-01', '2026-11-02T04:57Z'],
  ])('have 5-minute prices at UTC−5 while they last: %s', async (date, at) => {
    const posted = { dayAhead: date, final: '2026-02-01', preliminary: '2026-02-01' };
    const series = await readPrices(openMiso(at, {}, posted), dayOf(date));
    // The last interval is labeled with the next midnight, and isn't over.
    expect(rowsOf(series)).toEqual(
      pricesIn(`${date}T05:00Z`, `${at.slice(0, 10)}T04:55Z`, FIVE_MIN),
    );
    expect(rowsOf(series)).toHaveLength(287);
  });
});

describe('Rolling', () => {
  it('is read as it arrives, wherever it is cut, and never as one text', async () => {
    const text = tuples(
      Array.from({ length: 144 }, (_, step) => utc('2026-12-24T05:05Z') + step * FIVE_MIN),
    );
    const bytes = new TextEncoder().encode(text);
    let at = 0;
    const body = () =>
      new ReadableStream<Uint8Array>({
        pull(controller) {
          if (at >= bytes.length) controller.close();
          else controller.enqueue(bytes.slice(at, at + 97));
          at += 97;
        },
      });
    const market = openMiso(NOON, {
      Rolling: () => new Response(body(), { headers: { 'content-type': 'application/json' } }),
    });
    const wholeReads = (['arrayBuffer', 'blob', 'bytes', 'json', 'text'] as const).map((method) =>
      vi.spyOn(Response.prototype, method),
    );
    const parse = vi.spyOn(JSON, 'parse');
    const series = await readPrices(market, dayOf('2026-12-24'));
    expect(rowsOf(series)).toEqual(pricesIn('2026-12-24T05:00Z', '2026-12-24T17:00Z', FIVE_MIN));
    for (const read of wholeReads) expect(read).not.toHaveBeenCalled();
    expect(parse.mock.calls.filter(([json]) => json.includes('CPNODE'))).toEqual([]);
  });

  it('goes by the names of its columns', async () => {
    const text = `{"headers":["CPNODE","MCC","MLC","INTERVAL","LMP"],"data":[["MINN.HUB","1.5","-0.5","2026-12-24T11:00:00","21"]]}`;
    const market = openMiso(NOON, { Rolling: sentJson(text) });
    const series = await readPrices(market, dayOf('2026-12-24'));
    expect(rowsOf(series)).toEqual([
      { startMs: utc('2026-12-24T15:55Z'), lengthSec: 300, price: 21, congestion: 1.5, loss: -0.5 },
    ]);
  });

  it('gives no price where one is blank, and no part where only that is', async () => {
    const text = `{"headers":["INTERVAL","CPNODE","LMP","MLC","MCC"],"data":[${[
      '["2026-12-24T00:05:00","MINN.HUB","","-0.33","-8.15"]',
      '["2026-12-24T00:10:00","MINN.HUB","4.89","","-8.88"]',
      '["2026-12-24T00:15:00","MINN.HUB","0.00","0.00","0.00"]',
    ].join(',')}]}`;
    const series = await readPrices(
      openMiso(NOON, { Rolling: sentJson(text) }),
      range('2026-12-24T05:00Z', '2026-12-24T05:15Z'),
    );
    expect(rowsOf(series)).toEqual([
      { startMs: utc('2026-12-24T05:05Z'), lengthSec: 300, price: 4.89, congestion: -8.88 },
      { startMs: utc('2026-12-24T05:10Z'), lengthSec: 300, price: 0, congestion: 0, loss: 0 },
    ]);
    expect(gapsOf(series)).toEqual(['missing_upstream 2026-12-24T05:00Z..2026-12-24T05:05Z']);
  });
});

it('leaves out an hour that a report has no price for', async () => {
  const file = reportFile('rt_lmp_final', '2026-12-18');
  const [price = ''] = /MINN\.HUB,Hub,LMP,[^\r]*/.exec(file) ?? [];
  const cells = price.split(',');
  cells[3 + 6] = '';
  const market = openMiso(NOON, {
    '20261218_rt_lmp_final.csv': sent(file.replace(price, cells.join(','))),
  });
  const series = await readPrices(market, dayOf('2026-12-18'));
  // `HE 7`
  expect(gapsOf(series)).toEqual(['missing_upstream 2026-12-18T11:00Z..2026-12-18T12:00Z']);
  expect(rowsOf(series)).toHaveLength(23);
});

describe('the latest price', () => {
  it('of a node that the table lacks comes from the reply with every node', async () => {
    const market = openMiso(NOON);
    const found = await market.call((module, call) =>
      module.prices(['MINN.HUB', 'ZION.LONE'], 'real_time', LATEST, call),
    );
    expect(NODES.at(-1)).toBe('ZION.LONE');
    for (const node of ['MINN.HUB', 'ZION.LONE']) {
      const series = found.get(node);
      expect(series && rowsOf(series)).toEqual([
        priceRow(utc('2026-12-24T16:55Z'), FIVE_MIN, node),
      ]);
      expect(series?.gaps).toEqual([]);
    }
    expect(askedFor(market)).toEqual(['GetLmpConsolidatedTable', 'Current']);
  });

  it("of a node that the table lacks comes from the day's report, day-ahead", async () => {
    const market = openMiso(NOON);
    const series = await readPrices(market, LATEST, { node: 'ZION.LONE', type: 'day_ahead' });
    expect(rowsOf(series)).toEqual([
      priceRow(utc('2026-12-24T17:00Z'), HOUR, 'ZION.LONE', 'day_ahead'),
    ]);
    expect(askedFor(market)).toEqual(['GetLmpConsolidatedTable', '20261224_da_expost_lmp.csv']);
  });

  it('is missing for a node that neither has', async () => {
    const series = await readPrices(openMiso(NOON), LATEST, { node: 'NO.SUCH.HUB' });
    expect(series.segments).toEqual([]);
    expect(gapsOf(series)).toEqual(['missing_upstream 2026-12-24T17:00Z..2026-12-24T17:05Z']);
  });

  it('is of the day before while the table still has that', async () => {
    // At midnight `RefId` has the new date. The hour beside it can be `HE 24` or `HE 1`.
    const midnight = utc('2026-12-24T05:00Z');
    for (const [hourMs, start] of [
      [midnight - HOUR, '2026-12-24T04:00Z'],
      [midnight, '2026-12-24T05:00Z'],
    ] as const) {
      const market = openMiso('2026-12-24T05:01Z', {
        GetLmpConsolidatedTable: sentJson(table(midnight, hourMs)),
      });
      expect(rowsOf(await readPrices(market, LATEST))).toEqual([
        priceRow(utc('2026-12-24T04:55Z'), FIVE_MIN),
      ]);
      expect(rowsOf(await readPrices(market, LATEST, { type: 'day_ahead' }))).toEqual([
        priceRow(utc(start), HOUR, 'MINN.HUB', 'day_ahead'),
      ]);
    }
  });
});

describe('the list of locations', () => {
  const types = ({ id, type }: { id: string; type: string }) => [id, type];

  it("is the newest day-ahead report's, with MISO's types", async () => {
    const file = [
      ...reportFile('da_expost_lmp', '2026-12-24').split('\n').slice(0, 5),
      ...['AECI,Interface', 'AECI.ALTW,Loadzone', 'ALTE.COLUMBAL1,Gennode', 'MINN.HUB,Hub'].flatMap(
        (node) => ['LMP', 'MCC', 'MLC'].map((part) => `${node},${part},${'1,'.repeat(23)}1`),
      ),
      '',
    ].join('\n');
    const market = openMiso(NOON, { '20261224_da_expost_lmp.csv': sent(file) });
    const list = await market.call((module, call) => module.locations(call));
    expect(list.map(types)).toEqual([
      ['AECI', 'interface'],
      ['AECI.ALTW', 'load_zone'],
      ['ALTE.COLUMBAL1', 'node'],
      ['MINN.HUB', 'hub'],
    ]);
    expect(list[0]).toEqual({
      id: 'AECI',
      name: 'AECI',
      type: 'interface',
      market: 'MISO',
      marketTypes: ['real_time', 'day_ahead'],
    });
  });

  it('has no hub but those named one, since MISO calls hundreds of settlement points a Hub', async () => {
    const ids = ['AMIL.IP.AZ', 'ALTW.BVR.ARR', 'ALTW.HKCRK.MVP', 'AMIL.BALDT1.NU', 'MICHIGAN.HUB'];
    const file = [
      ...reportFile('da_expost_lmp', '2026-12-24').split('\n').slice(0, 5),
      ...ids.map((id) => `${id},Hub,LMP,${'1,'.repeat(23)}1`),
      '',
    ].join('\n');
    const market = openMiso(NOON, { '20261224_da_expost_lmp.csv': sent(file) });
    const list = await market.call((module, call) => module.locations(call));
    expect(list.map(types)).toEqual([
      ...ids.slice(0, 4).map((id) => [id, 'node']),
      ['MICHIGAN.HUB', 'hub'],
    ]);
  });

  it("is yesterday's while today has no report", async () => {
    const market = openMiso(NOON, {}, { ...POSTED, dayAhead: '2026-12-23' });
    const list = await market.call((module, call) => module.locations(call));
    expect(list.map(({ id }) => id)).toEqual(NODES);
    const names: ReportKind = 'da_expost_lmp';
    expect(askedFor(market)).toEqual([
      dailyName(names, '2026-12-24'),
      dailyName(names, '2026-12-23'),
    ]);
  });
});

it('knows its clock', () => {
  const { module } = openMiso(NOON);
  expect(module.id).toBe('MISO');
  expect(module.timeZone).toBe('EST');
  expect(monthName('da_lmp', '2015-02')).toBe('201502_da_lmp_csv.zip');
});
