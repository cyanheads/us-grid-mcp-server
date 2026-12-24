/**
 * @fileoverview What becomes of the answers MISO can give: errors, refusals, absent files, and replies
 * that aren't what they should be. Whatever is wrong with a reply, none of it may come out as rows, or
 * as word that MISO has no data.
 * @module tests/services/operators/miso-answers
 */

import { describe, expect, it } from 'vitest';
import type { Interval, Series, Window } from '@/services/grid/types.js';
import { createMiso } from '@/services/operators/miso.js';
import { restoreClockAfterEach, utc } from '../../helpers/clock.js';
import { gapsOf, LATEST, type Market, openMarket, range, rowsOf } from '../../helpers/market.js';
import {
  type Answers,
  askedFor,
  datesOf,
  dayOf,
  daysOf,
  FIVE_MIN,
  fuelMix,
  HOUR,
  instants,
  mixRow,
  monthZip,
  openMiso,
  priceRow,
  pricesIn,
  readGeneration,
  readLoad,
  readPrices,
  reportFile,
  sent,
  sentJson,
  table,
  totalLoad,
  tuples,
} from '../../helpers/miso.js';
import type { Answer } from '../../helpers/nyiso.js';
import { dropped, rejection, silence, status } from '../../helpers/upstream.js';

restoreClockAfterEach();

/** Thursday 2026-12-24, 12:02 on MISO's clock. */
const NOON = '2026-12-24T17:02Z';
const FINAL = '20261218_rt_lmp_final.csv';
const FRIDAY = dayOf('2026-12-18');
const FAILED = ['upstream_unavailable 2026-12-18T05:00Z..2026-12-19T05:00Z'];

const PAGE = '<!DOCTYPE html><html><body><h1>Down for maintenance</h1></body></html>\n';
const page =
  (type: string): Answer =>
  () =>
    new Response(PAGE, { headers: { 'content-type': type } });

describe('a request that fails', () => {
  it.each<[string, Answer]>([
    ['a server error', status(500)],
    ['a gateway error', status(503)],
    ['a dropped connection', dropped],
  ])('is sent three times, and is no missing day: %s', async (_, answer) => {
    const market = openMiso(NOON, { [FINAL]: answer });
    expect(gapsOf(await readPrices(market, FRIDAY))).toEqual(FAILED);
    expect(askedFor(market)).toEqual([FINAL, FINAL, FINAL]);
  });

  it('is unavailable, and not out of time, when the source never answers', async () => {
    const market = openMarket(createMiso, NOON, (_, request) => silence(request));
    expect(gapsOf(await readPrices(market, FRIDAY))).toEqual(FAILED);
  });

  it('can still succeed', async () => {
    let count = 0;
    const answer: Answer = (request) => {
      count += 1;
      return count < 3 ? status(503)() : sent(reportFile('rt_lmp_final', '2026-12-18'))(request);
    };
    const series = await readPrices(openMiso(NOON, { [FINAL]: answer }), FRIDAY);
    expect(rowsOf(series)).toEqual(pricesIn('2026-12-18T05:00Z', '2026-12-19T05:00Z', HOUR));
    expect(gapsOf(series)).toEqual([]);
  });

  it.each([400, 403, 410])('is sent once when the answer is %i', async (code) => {
    const market = openMiso(NOON, { [FINAL]: status(code) });
    expect(gapsOf(await readPrices(market, FRIDAY))).toEqual(FAILED);
    expect(askedFor(market)).toEqual([FINAL]);
  });

  it.each<[string, Record<string, string>, number]>([
    ['the time it names', { 'retry-after': '120' }, 120],
    ['a minute if it names none', {}, 60],
  ])('is sent once under a rate limit, which lasts %s', async (_, headers, retryAfterSec) => {
    const market = openMiso(NOON, { [FINAL]: status(429, headers) });
    const { gaps } = await readPrices(market, FRIDAY);
    expect(gaps).toMatchObject([{ reason: 'upstream_unavailable', retryAfterSec }]);
    expect(askedFor(market)).toEqual([FINAL]);
  });

  it('leaves only its own hole', async () => {
    const market = openMiso(NOON, { [FINAL]: status(500), Rolling: status(500) });
    const series = await readPrices(market, daysOf('2026-12-17', '2026-12-24'));
    expect(rowsOf(series)).toEqual([
      ...pricesIn('2026-12-17T05:00Z', '2026-12-18T05:00Z', HOUR),
      ...pricesIn('2026-12-19T05:00Z', '2026-12-23T05:00Z', HOUR),
    ]);
    expect(gapsOf(series)).toEqual([
      'upstream_unavailable 2026-12-18T05:00Z..2026-12-19T05:00Z',
      'not_published_yet 2026-12-23T05:00Z..2026-12-24T05:00Z',
      'upstream_unavailable 2026-12-24T05:00Z..2026-12-25T05:00Z',
    ]);
  });
});

describe('a report that MISO answers 404 for', () => {
  const none: Answers = Object.fromEntries(
    ['2026-12-10', '2026-12-22'].flatMap((date) =>
      ['da_expost_lmp', 'rt_lmp_final', 'rt_lmp_prelim'].map((kind) => [
        `${date.replaceAll('-', '')}_${kind}.csv`,
        status(404),
      ]),
    ),
  );

  it.each(['real_time', 'day_ahead'] as const)(
    'is missing in a month that goes on, and no zip is asked for: %s',
    async (type) => {
      const market = openMiso(NOON, none);
      expect(gapsOf(await readPrices(market, dayOf('2026-12-10'), { type }))).toEqual([
        'missing_upstream 2026-12-10T05:00Z..2026-12-11T05:00Z',
      ]);
      expect(gapsOf(await readPrices(market, dayOf('2026-12-22'), { type }))).toEqual([
        'missing_upstream 2026-12-22T05:00Z..2026-12-23T05:00Z',
      ]);
      expect(askedFor(market).filter((name) => name.endsWith('.zip'))).toEqual([]);
    },
  );

  it("can still come when it is yesterday's", async () => {
    const market = openMiso(NOON, { '20261223_da_expost_lmp.csv': status(404) });
    for (const type of ['real_time', 'day_ahead'] as const) {
      expect(gapsOf(await readPrices(market, dayOf('2026-12-23'), { type }))).toEqual([
        'not_published_yet 2026-12-23T05:00Z..2026-12-24T05:00Z',
      ]);
    }
    // Final prices come days later, so none are asked for.
    expect(askedFor(market)).toEqual(['20261223_rt_lmp_prelim.csv', '20261223_da_expost_lmp.csv']);
  });

  it('is missing when the zip of its month is, too', async () => {
    const market = openMiso(NOON, {
      '20261105_rt_lmp_final.csv': status(404),
      '20261105_rt_lmp_prelim.csv': status(404),
    });
    expect(gapsOf(await readPrices(market, dayOf('2026-11-05')))).toEqual([
      'missing_upstream 2026-11-05T05:00Z..2026-11-06T05:00Z',
    ]);
    expect(askedFor(market)).toEqual([
      '20261105_rt_lmp_final.csv',
      '20261105_rt_lmp_prelim.csv',
      '202611_rt_lmp_final_csv.zip',
    ]);
  });

  it('is missing when its month has a zip without that day', async () => {
    const dates = datesOf('2021-02').filter((date) => date !== '2021-02-15');
    const market = openMiso(NOON, {
      '202102_rt_lmp_final_csv.zip': sent(monthZip('rt_lmp_final', dates)),
    });
    const series = await readPrices(market, daysOf('2021-02-14', '2021-02-16'));
    expect(rowsOf(series)).toEqual([
      ...pricesIn('2021-02-14T05:00Z', '2021-02-15T05:00Z', HOUR),
      ...pricesIn('2021-02-16T05:00Z', '2021-02-17T05:00Z', HOUR),
    ]);
    expect(gapsOf(series)).toEqual(['missing_upstream 2021-02-15T05:00Z..2021-02-16T05:00Z']);
  });
});

/** Status 200 with something else in place of a file whose lines all end with a line break. */
const spoiledReports = (file: string, date: [from: string, to: string]): [string, Answer][] => {
  const line = file.indexOf('MINN.HUB,Hub,LMP');
  return [
    ['a page', page('text/html')],
    ['a page sent as a file', page('application/octet-stream')],
    ['an empty reply', sent('')],
    ['the report of another day', sent(file.replace(...date))],
    ['a renamed first column', sent(file.replace('Node,Type', 'Name,Type'))],
    ['a renamed `Value` column', sent(file.replace('Type,Value', 'Type,Part'))],
    ['a day of 23 hours', sent(file.replace(',HE 24', ',Total'))],
    ['a word for a price', sent(file.replace(/(MINN\.HUB,Hub,LMP),[^,]*/, '$1,N/A'))],
    ['a file cut inside the line asked for', sent(file.slice(0, line + 60))],
    ['a file cut inside its last value', sent(file.slice(0, file.trimEnd().length - 1))],
    ['a file cut before the node asked for', sent(file.slice(0, line + 4))],
    // Its price is there by then, and the parts of it aren't.
    ['a file cut inside the price of another node', sent(file.slice(0, file.indexOf('AECI') + 60))],
  ];
};

describe('a daily report with status 200', () => {
  it.each(spoiledReports(reportFile('rt_lmp_final', '2026-12-18'), ['12/18/2026', '12/17/2026']))(
    'is unavailable in real time when it is %s',
    async (_, answer) => {
      const series = await readPrices(openMiso(NOON, { [FINAL]: answer }), FRIDAY);
      expect(rowsOf(series)).toEqual([]);
      expect(gapsOf(series)).toEqual(FAILED);
    },
  );

  it.each(spoiledReports(reportFile('da_expost_lmp', '2026-12-18'), ['12/18/2026', '12/19/2026']))(
    'is unavailable day-ahead when it is %s',
    async (_, answer) => {
      const market = openMiso(NOON, { '20261218_da_expost_lmp.csv': answer });
      const series = await readPrices(market, FRIDAY, { type: 'day_ahead' });
      expect(rowsOf(series)).toEqual([]);
      expect(gapsOf(series)).toEqual(FAILED);
    },
  );

  it('gives no price cut short for a node on its last line', async () => {
    // Prices alone, as before 2005-06-16, end with a price and not with a loss.
    const file = `4/1/2005,,\r\nNode,Type,${Array.from({ length: 24 }, (_, hour) => `HE ${hour + 1}`).join(',')}\r\nMINN.HUB,Hub,${'19.58,'.repeat(23)}25.12\r\n`;
    const zipOf = (text: string) => sent(monthZip('rt_lmp_final', ['2005-04-01'], () => text));
    const read = (text: string) =>
      readPrices(
        openMiso(NOON, { '200504_rt_lmp_final_csv.zip': zipOf(text) }),
        dayOf('2005-04-01'),
      );
    expect(rowsOf(await read(file)).at(-1)).toMatchObject({ price: 25.12 });
    const cut = await read(file.slice(0, -3));
    expect(rowsOf(cut)).toEqual([]);
    expect(gapsOf(cut)).toEqual(['upstream_unavailable 2005-04-01T05:00Z..2005-04-02T05:00Z']);
  });
});

describe("a month's zip with status 200", () => {
  const NAME = '202102_rt_lmp_final_csv.zip';
  const window = daysOf('2021-02-14', '2021-02-16');
  const whole = monthZip('rt_lmp_final', datesOf('2021-02'));
  const unavailable = ['upstream_unavailable 2021-02-14T05:00Z..2021-02-17T05:00Z'];
  const damaged = whole.slice();
  // Inside the packed data of its first file.
  damaged.fill(0, 200, 260);

  it.each<[string, Answer]>([
    ['a page', page('text/html')],
    ['a page sent as an archive', page('application/zip')],
    ['an empty reply', sent('')],
    ['half an archive', sent(whole.slice(0, whole.length / 2))],
    ['an archive of other reports', sent(monthZip('da_expost_lmp', datesOf('2021-02')))],
    ['a server error', status(500)],
  ])('is unavailable when it is %s', async (_, answer) => {
    const series = await readPrices(openMiso(NOON, { [NAME]: answer }), window);
    expect(rowsOf(series)).toEqual([]);
    expect(gapsOf(series)).toEqual(unavailable);
  });

  it('gives every day but the damaged one', async () => {
    const series = await readPrices(
      openMiso(NOON, { [NAME]: sent(damaged) }),
      daysOf('2021-02-01', '2021-02-03'),
    );
    expect(rowsOf(series)).toEqual(pricesIn('2021-02-02T05:00Z', '2021-02-04T05:00Z', HOUR));
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2021-02-01T05:00Z..2021-02-02T05:00Z']);
  });

  it.each<[string, (text: string) => string]>([
    ['is for another day', (text) => text.replace('2/15/2021', '2/14/2021')],
    ['breaks off', (text) => text.slice(0, text.length / 3)],
    ['has other columns', (text) => text.replace('Value', 'Part')],
  ])('gives every day but the one whose report %s', async (_, spoil) => {
    const zip = monthZip('rt_lmp_final', datesOf('2021-02'), (date) => {
      const text = reportFile('rt_lmp_final', date);
      return date === '2021-02-15' ? spoil(text) : text;
    });
    const series = await readPrices(openMiso(NOON, { [NAME]: sent(zip) }), window);
    expect(rowsOf(series)).toEqual([
      ...pricesIn('2021-02-14T05:00Z', '2021-02-15T05:00Z', HOUR),
      ...pricesIn('2021-02-16T05:00Z', '2021-02-17T05:00Z', HOUR),
    ]);
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2021-02-15T05:00Z..2021-02-16T05:00Z']);
  });
});

/** Status 200 with something else in place of a JSON reply. */
const spoiledJson = (text: string, renamed: [from: string, to: string]): [string, Answer][] => [
  ['a page', page('text/html')],
  ['a page sent as JSON', page('application/json')],
  ['an empty reply', sentJson('')],
  ['half a reply', sentJson(text.slice(0, text.length / 2))],
  ['a reply without its end', sentJson(text.slice(0, -2))],
  ['a renamed field', sentJson(text.replaceAll(...renamed))],
  ['an error in JSON', sentJson({ error: 'Internal error' })],
];

/** The labels of 2026-12-24 up to 12:00. */
const LABELS = instants(utc('2026-12-24T05:00Z'), utc('2026-12-24T17:05Z'), FIVE_MIN);

describe('5-minute prices with status 200', () => {
  const spoiled = (text: string, node: string): [string, Answer][] => [
    ...spoiledJson(text, ['"LMP"', '"PRICE"']),
    ['a reply without lists', sentJson('{"headers":')],
    ['a time in another form', sentJson(text.replaceAll(/(\d)T(\d)/g, '$1 $2'))],
    [
      'a word for a price',
      sentJson(text.replace(new RegExp(`"${node}","[^"]*"`), `"${node}","N/A"`)),
    ],
  ];

  it.each(spoiled(tuples(LABELS), 'MINN.HUB'))(
    'are unavailable for today when they are %s',
    async (_, answer) => {
      const series = await readPrices(openMiso(NOON, { Rolling: answer }), dayOf('2026-12-24'));
      expect(rowsOf(series)).toEqual([]);
      expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-24T05:00Z..2026-12-25T05:00Z']);
    },
  );

  // The table doesn't have this node, so the latest price is left to `Current`.
  it.each(spoiled(tuples([utc('2026-12-24T17:00Z')]), 'ZION.LONE'))(
    'are unavailable as the latest when they are %s',
    async (_, answer) => {
      const market = openMiso(NOON, { Current: answer });
      const series = await readPrices(market, LATEST, { node: 'ZION.LONE' });
      expect(rowsOf(series)).toEqual([]);
      expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-24T17:00Z..2026-12-24T17:05Z']);
    },
  );
});

describe('the consolidated table with status 200', () => {
  const text = JSON.stringify(table(utc('2026-12-24T17:00Z'), utc('2026-12-24T17:00Z')));
  const spoiled: [string, Answer][] = [
    ...spoiledJson(text, ['"FiveMinLMP"', '"FiveMin"']),
    [
      'a time in another form',
      sentJson(text.replace('24-Dec-2026 - Interval 12:00 EST', '2026-12-24 12:00')),
    ],
    ['a month in no calendar', sentJson(text.replace('Dec', 'Dez'))],
    ['an hour in another form', sentJson(text.replace('HE 13', '13:00'))],
    ['a word for a price', sentJson(text.replace(/"LMP":"[^"]*"/, '"LMP":"N/A"'))],
  ];

  it.each(spoiled)('is left for the reply with every node when it is %s', async (_, answer) => {
    const market = openMiso(NOON, { GetLmpConsolidatedTable: answer });
    expect(rowsOf(await readPrices(market, LATEST))).toEqual([
      priceRow(utc('2026-12-24T16:55Z'), FIVE_MIN),
    ]);
    expect(new Set(askedFor(market))).toEqual(new Set(['GetLmpConsolidatedTable', 'Current']));
  });

  it.each(spoiled)("is left for the day's report, day-ahead, when it is %s", async (_, answer) => {
    const market = openMiso(NOON, { GetLmpConsolidatedTable: answer });
    expect(rowsOf(await readPrices(market, LATEST, { type: 'day_ahead' }))).toEqual([
      priceRow(utc('2026-12-24T17:00Z'), HOUR, 'MINN.HUB', 'day_ahead'),
    ]);
  });

  it('still gives what it has when the reply with every node fails', async () => {
    const found = await openMiso(NOON, { Current: status(500) }).call((module, call) =>
      module.prices(['MINN.HUB', 'ZION.LONE'], 'real_time', LATEST, call),
    );
    const [hub, node] = [found.get('MINN.HUB'), found.get('ZION.LONE')];
    expect(hub && rowsOf(hub)).toEqual([priceRow(utc('2026-12-24T16:55Z'), FIVE_MIN)]);
    expect(node && gapsOf(node)).toEqual([
      'upstream_unavailable 2026-12-24T17:00Z..2026-12-24T17:05Z',
    ]);
  });

  it('leaves the latest price unavailable when the other reply fails too', async () => {
    const market = openMiso(NOON, {
      GetLmpConsolidatedTable: status(500),
      Current: status(500),
    });
    const series = await readPrices(market, LATEST);
    expect(series.segments).toEqual([]);
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-24T17:00Z..2026-12-24T17:05Z']);
  });
});

describe('demand and generation', () => {
  type Read = (market: Market, window: Window) => Promise<Series<Interval>>;
  const today = dayOf('2026-12-24');
  const demand = JSON.stringify(totalLoad(LABELS));
  const mix = JSON.stringify(fuelMix(LABELS));

  const spoiledDemand: [string, Answer][] = [
    ['a server error', status(500)],
    ...spoiledJson(demand, ['"FiveMinTotalLoad"', '"TotalLoad"']),
    ['a time in another form', sentJson(demand.replace('"Time":"00:05"', '"Time":"5"'))],
    ['a word for a number', sentJson(demand.replace(/"Value":"\d+"/, '"Value":"n/a"'))],
  ];
  const spoiledMix: [string, Answer][] = [
    ['a server error', status(500)],
    ...spoiledJson(mix, ['"ACT"', '"MW"']),
    ['a time in another form', sentJson(mix.replaceAll('12:05:00 AM', '00:05'))],
    ['a word for a number', sentJson(mix.replace(/"ACT":"\d+"/, '"ACT":"n/a"'))],
  ];

  const failing = async (read: Read, answers: Answers) => {
    const series = await read(openMiso(NOON, answers), today);
    expect(rowsOf(series)).toEqual([]);
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-24T05:00Z..2026-12-25T05:00Z']);
    const latest = await read(openMiso(NOON, answers), LATEST);
    expect(latest.segments).toEqual([]);
    expect(gapsOf(latest)).toEqual(['upstream_unavailable 2026-12-24T17:00Z..2026-12-24T17:05Z']);
  };

  it.each(spoiledDemand)('is unavailable when demand is %s', (_, answer) =>
    failing(readLoad, { RealTimeTotalLoad: answer }),
  );
  it.each(spoiledMix)('is unavailable when the fuel mix is %s', (_, answer) =>
    failing(readGeneration, { Today: answer }),
  );

  it("keeps yesterday's generation when today's fails, and the other way around", async () => {
    const both = daysOf('2026-12-23', '2026-12-24');
    const withoutToday = await readGeneration(openMiso(NOON, { Today: status(500) }), both);
    expect(rowsOf(withoutToday)).toEqual(
      instants(utc('2026-12-23T05:00Z'), utc('2026-12-24T05:00Z'), FIVE_MIN).map(mixRow),
    );
    expect(gapsOf(withoutToday)).toEqual([
      'upstream_unavailable 2026-12-24T05:00Z..2026-12-25T05:00Z',
    ]);
    const withoutYesterday = await readGeneration(openMiso(NOON, { Yesterday: status(500) }), both);
    expect(gapsOf(withoutYesterday)[0]).toBe(
      'upstream_unavailable 2026-12-23T05:00Z..2026-12-24T05:00Z',
    );
    expect(rowsOf(withoutYesterday)[0]).toEqual(mixRow(utc('2026-12-24T05:00Z')));
  });

  it("doesn't call yesterday's generation missing while MISO still sends the day before", async () => {
    // Just after midnight, before the reply for yesterday moves on.
    const dayBefore = instants(utc('2026-12-22T05:00Z'), utc('2026-12-23T05:00Z'), FIVE_MIN);
    const market = openMiso('2026-12-24T05:02Z', { Yesterday: sentJson(fuelMix(dayBefore)) });
    const series = await readGeneration(market, dayOf('2026-12-23'));
    expect(rowsOf(series)).toEqual([]);
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-23T05:00Z..2026-12-24T05:00Z']);
  });

  it('are in order of time, whatever the order in the reply', async () => {
    const reversed = LABELS.toReversed();
    const market = openMiso(NOON, {
      RealTimeTotalLoad: sentJson(totalLoad(reversed, LABELS.at(-1))),
      Today: sentJson(fuelMix(reversed)),
    });
    const window = range('2026-12-24T05:00Z', '2026-12-24T17:00Z');
    const starts = LABELS.slice(0, -1);
    for (const read of [readLoad, readGeneration] as Read[]) {
      const series = await read(market, window);
      expect(rowsOf(series).map(({ startMs }) => startMs)).toEqual(starts);
      expect(gapsOf(series)).toEqual([]);
    }
  });
});

describe('the list of locations', () => {
  const NAME = '20261224_da_expost_lmp.csv';
  const file = reportFile('da_expost_lmp', '2026-12-24');
  const listFrom = (answers: Answers) =>
    openMiso(NOON, answers).call((module, call) => module.locations(call));

  it.each<[string, Answer]>([
    ['a page', page('text/html')],
    ['a page sent as a file', page('application/octet-stream')],
    ['an empty reply', sent('')],
    ['a renamed column', sent(file.replace('Type,Value', 'Kind,Value'))],
    ['a file cut inside a line', sent(file.slice(0, file.indexOf('TEXAS.HUB') + 30))],
  ])("fails, and isn't yesterday's or a part of it, for %s", async (_, answer) => {
    const failure = await rejection(listFrom({ [NAME]: answer }));
    expect(failure).toMatchObject({ data: { reason: expect.any(String) } });
  });

  it('fails when two days have no report', async () => {
    const failure = await rejection(
      listFrom({ [NAME]: status(404), '20261223_da_expost_lmp.csv': status(404) }),
    );
    expect(failure).toMatchObject({ data: { reason: 'unexpected_reply' } });
  });
});

it('has nothing for the parts of MISO', async () => {
  // EIA has sub-regions for it, and MISO's API has only the whole.
  const market = openMiso(NOON);
  const region = { authority: 'MISO', key: 'MISO:0004', subRegion: '0004' };
  const window = range('2026-12-24T05:00Z', '2026-12-24T06:00Z');
  for (const read of [readLoad, readGeneration]) {
    const series = await read(market, window, { region });
    expect(series.segments).toEqual([]);
    expect(gapsOf(series)).toEqual(['missing_upstream 2026-12-24T05:00Z..2026-12-24T06:00Z']);
  }
  expect(askedFor(market)).toEqual([]);
  expect(market.module.coverage('load', region, Date.now())).toBeUndefined();
});
