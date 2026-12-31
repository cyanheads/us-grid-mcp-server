/**
 * @fileoverview What becomes of the answers NYISO can give: errors, refusals, and files that aren't
 * what they should be. Daily files of prices and generation are in `spoiled-files.test.ts`; here are
 * demand, forecasts, the latest price, archives, and the status.
 * @module tests/services/operators/nyiso-answers
 */

import { describe, expect, it } from 'vitest';
import { createNyiso } from '@/services/operators/nyiso.js';
import { restoreClockAfterEach, utc } from '../../helpers/clock.js';
import {
  gapsOf,
  LATEST,
  type Market,
  openMarket,
  range,
  rowsOf,
  startsOf,
  steps,
} from '../../helpers/market.js';
import {
  type Answer,
  archived,
  archiveOf,
  askedFiles,
  datesFrom,
  dayOf,
  endsIn,
  forecastFile,
  fuelMixFile,
  loadFile,
  openNyiso,
  readGeneration,
  readLoad,
  readPrices,
  realTimeDay,
  realTimeFile,
  sent,
  sentArchive,
  startsIn,
  wholeDay,
} from '../../helpers/nyiso.js';
import { dropped, rejection, silence, status } from '../../helpers/upstream.js';
import { buildZip } from '../../helpers/zip.js';

restoreClockAfterEach();

/** Sunday noon in New York. */
const NOON = '2026-12-20T17:00Z';
const SATURDAY = wholeDay('2026-12-19');
const FAILED = ['upstream_unavailable 2026-12-19T05:00Z..2026-12-20T05:00Z'];

const PAGE = '<!DOCTYPE html><html><body><h1>Down for maintenance</h1></body></html>\n';
const page =
  (type: string): Answer =>
  () =>
    new Response(PAGE, { headers: { 'content-type': type } });

const loadDay = (date: string): string => loadFile(startsIn(...dayOf(date), 5), () => 1234.5);
const forecastDay = (date: string): string =>
  forecastFile(startsIn(...dayOf(date), 60), () => 12_345);

describe('a request that fails', () => {
  const FILE = '20261219realtime_zone.csv';

  it.each<[string, Answer]>([
    ['a server error', status(500)],
    ['a gateway error', status(503)],
    ['a dropped connection', dropped],
  ])('is sent three times, and is no missing day: %s', async (_, answer) => {
    const market = openNyiso(NOON, { [FILE]: answer });
    expect(gapsOf(await readPrices(market, SATURDAY))).toEqual(FAILED);
    expect(askedFiles(market)).toEqual([FILE, FILE, FILE]);
  });

  it('is unavailable, and not out of time, when the source never answers', async () => {
    const market = openMarket(createNyiso, NOON, (_, request) => silence(request));
    expect(gapsOf(await readPrices(market, SATURDAY))).toEqual(FAILED);
  });

  it('can still succeed', async () => {
    let count = 0;
    const answer: Answer = (request) => {
      count += 1;
      return count < 3 ? status(503)() : sent(realTimeDay('2026-12-19'))(request);
    };
    const series = await readPrices(openNyiso(NOON, { [FILE]: answer }), SATURDAY);
    expect(gapsOf(series)).toEqual([]);
    expect(rowsOf(series)).toHaveLength(288);
  });

  it.each([400, 403, 410])('is sent once when the answer is %i', async (code) => {
    const market = openNyiso(NOON, { [FILE]: status(code) });
    expect(gapsOf(await readPrices(market, SATURDAY))).toEqual(FAILED);
    expect(askedFiles(market)).toEqual([FILE]);
  });

  it.each<[string, Record<string, string>, number]>([
    ['the time it names', { 'retry-after': '120' }, 120],
    ['a minute if it names none', {}, 60],
  ])('is sent once under a rate limit, which lasts %s', async (_, headers, retryAfterSec) => {
    const market = openNyiso(NOON, { [FILE]: status(429, headers) });
    const { gaps } = await readPrices(market, SATURDAY);
    expect(gaps).toMatchObject([{ reason: 'upstream_unavailable', retryAfterSec }]);
    expect(askedFiles(market)).toEqual([FILE]);
  });
});

describe('an archive', () => {
  const NAME = '20261201realtime_zone_csv.zip';
  const DATES = datesFrom('2026-12-16', 4);
  const window = range('2026-12-16T05:00Z', '2026-12-20T05:00Z');
  const whole = buildZip(
    DATES.map((date) =>
      archived(
        `${date.replaceAll('-', '')}realtime_zone.csv`,
        realTimeDay(date),
        `${date} 23:57:06`,
      ),
    ),
  );
  const damaged = whole.slice();
  // Inside the packed data of its first file.
  damaged.fill(0, 200, 260);
  const other = (date: string) => (date === '2026-12-18' ? '2026-12-11' : date);

  it.each<[string, Answer]>([
    ['a server error', status(500)],
    ['a page', page('text/html')],
    ['a page sent as an archive', page('application/zip')],
    ['an empty reply', () => new Response('', { headers: { 'content-type': 'application/zip' } })],
    ['half an archive', sent(whole.slice(0, whole.length / 2))],
    ['a damaged archive', sent(damaged)],
    [
      'a file with another day in it',
      archiveOf(DATES, 'realtime_zone', (date) => realTimeDay(other(date))),
    ],
    [
      'a file that breaks off',
      archiveOf(DATES, 'realtime_zone', (date) => realTimeDay(date).slice(0, -4)),
    ],
    [
      'a file without its price column',
      archiveOf(DATES, 'realtime_zone', (date) => realTimeDay(date).replace('LBMP', 'Price')),
    ],
  ])('is unavailable, and its days are not missing: %s', async (_, answer) => {
    const market = openNyiso(NOON, { [NAME]: answer });
    const series = await readPrices(market, window);
    expect(rowsOf(series)).toEqual([]);
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-16T05:00Z..2026-12-20T05:00Z']);
    expect(new Set(askedFiles(market))).toEqual(new Set([NAME]));
  });

  it("is unavailable after a 404 for the day's own file, too", async () => {
    const market = openNyiso(NOON, { '20260601realtime_zone_csv.zip': status(500) });
    expect(gapsOf(await readPrices(market, wholeDay('2026-06-15')))).toEqual([
      'upstream_unavailable 2026-06-15T04:00Z..2026-06-16T04:00Z',
    ]);
  });

  it('may hold other files beside the daily ones', async () => {
    const market = openNyiso(NOON, {
      [NAME]: sentArchive([
        archived('readme.txt', 'Prices are in dollars.', '2026-12-19 23:57:06'),
        ...DATES.map((date) =>
          archived(
            `${date.replaceAll('-', '')}realtime_zone.csv`,
            realTimeDay(date),
            `${date} 23:57:06`,
          ),
        ),
      ]),
    });
    expect(rowsOf(await readPrices(market, window))).toHaveLength(4 * 288);
  });
});

/** What a source can send with status 200 in place of `file`, which has a line break at its end. */
const spoiled = (file: string, renamed: [from: string, to: string]): [string, Answer][] => [
  ['a page', page('text/html')],
  ['a page sent as a file', page('text/csv')],
  ['an empty reply', sent('')],
  ['another column', sent(file.replace(...renamed))],
  ['a file cut inside its last value', sent(file.slice(0, -4))],
];

describe('demand and its forecast', () => {
  const demand = loadDay('2026-12-19');
  const forecast = forecastDay('2026-12-19');
  const otherDays = (text: string): [string, Answer][] => [
    ['the file of an earlier day', sent(text.replaceAll('12/19/2026', '12/18/2026'))],
    ['the file of a later day', sent(text.replaceAll('12/19/2026', '12/20/2026'))],
  ];

  it.each([
    ['a server error', status(500)] as [string, Answer],
    ...spoiled(demand, ['"Load"', '"MW"']),
    ...otherDays(demand),
  ])('has a failed day where demand is %s', async (_, answer) => {
    const market = openNyiso(NOON, {
      '20261219pal.csv': answer,
      '20261219isolf.csv': sent(forecast),
    });
    const series = await readLoad(market, SATURDAY);
    expect(rowsOf(series)).toEqual(
      startsIn(...dayOf('2026-12-19'), 60).map((startMs) => ({
        startMs,
        lengthSec: 3600,
        dayAheadForecastMw: 12_345,
        latestForecastMw: 12_345,
      })),
    );
    expect(gapsOf(series)).toEqual(FAILED);
  });

  it.each([
    ['a server error', status(500)] as [string, Answer],
    ...spoiled(forecast, ['"NYISO"', '"Total"']),
    ...otherDays(forecast),
  ])('keeps demand without a forecast where that is %s', async (_, answer) => {
    const [, end] = dayOf('2026-12-19');
    const market = openNyiso(NOON, {
      '20261219pal.csv': sent(demand),
      '20261220pal.csv': sent(loadFile([utc(end)], () => 1234.5)),
      '20261219isolf.csv': answer,
    });
    const series = await readLoad(market, SATURDAY);
    expect(gapsOf(series)).toEqual([]);
    expect(startsOf(rowsOf(series))).toEqual(steps('2026-12-19T05:00Z', '2026-12-20T05:00Z', 5));
    for (const row of rowsOf(series)) {
      expect(row).toEqual({ startMs: row.startMs, lengthSec: 300, demandMw: 13_579.5 });
    }
    expect(series.segments[0]?.sources.map(({ supplies }) => supplies)).not.toContain('forecast');
  });

  it.each(spoiled(forecastDay('2026-12-21'), ['"NYISO"', '"Total"']))(
    'has failed hours ahead where the forecast is %s',
    async (_, answer) => {
      const market = openNyiso(NOON, { '20261220isolf.csv': answer, '20261221isolf.csv': answer });
      const series = await readLoad(market, wholeDay('2026-12-21'));
      expect(rowsOf(series)).toEqual([]);
      expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-21T05:00Z..2026-12-22T05:00Z']);
    },
  );

  it('keeps the forecast for the rest of today when demand fails', async () => {
    const market = openNyiso(NOON, {
      '20261220pal.csv': status(500),
      '20261220isolf.csv': sent(forecastDay('2026-12-20')),
    });
    const series = await readLoad(market, wholeDay('2026-12-20'));
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-20T05:00Z..2026-12-20T17:00Z']);
    expect(startsOf(rowsOf(series))).toEqual(steps('2026-12-20T05:00Z', '2026-12-21T05:00Z', 60));
  });
});

describe('the latest price', () => {
  const file = realTimeFile([utc(NOON)]);

  it.each([
    ['a server error', status(500)] as [string, Answer],
    ['no file', status(404)] as [string, Answer],
    ...spoiled(file, ['LBMP ($/MWHr)', 'Price']),
  ])('is unavailable, and not missing, for %s', async (_, answer) => {
    const market = openNyiso(NOON, { 'realtime_zone_lbmp.csv': answer });
    const series = await readPrices(market, LATEST);
    expect(rowsOf(series)).toEqual([]);
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-20T17:00Z..2026-12-20T17:05Z']);
  });
});

it("gives no demand or generation of yesterday as the latest when today's file fails", async () => {
  const market = openNyiso(NOON, {
    '20261219pal.csv': sent(loadDay('2026-12-19')),
    '20261219rtfuelmix.csv': sent(fuelMixFile(endsIn(...dayOf('2026-12-19'), 5), () => 100)),
    '20261220pal.csv': status(500),
    '20261220rtfuelmix.csv': status(500),
  });
  const expected = ['upstream_unavailable 2026-12-20T17:00Z..2026-12-20T17:05Z'];
  for (const series of [await readLoad(market, LATEST), await readGeneration(market, LATEST)]) {
    expect(series.segments).toEqual([]);
    expect(gapsOf(series)).toEqual(expected);
  }
});

describe('the status', () => {
  const TODAY = '20261220RealTimeEvents.csv';
  const YESTERDAY = '20261219RealTimeEvents.csv';
  const events = (...lines: string[]) => ['Timestamp,Message', ...lines, ''].join('\n');
  // The whole file of 2026-12-23, moved to the 20th. The other messages here are made up.
  const normal = events('12/20/2026 00:00:00,Start of day system state is NORMAL');
  const earlier = sent(
    events('12/19/2026 16:20:00,State change. System now operating in ALERT state.'),
  );

  const readStatus = (market: Market) =>
    market.call((module, call) => Promise.resolve(module.status?.(call)));
  const failureOf = (market: Market) => rejection(readStatus(market));

  it('is the newest message and its time', async () => {
    const market = openNyiso(NOON, { [TODAY]: sent(normal, '2026-12-20T05:00:08Z') });
    expect(await readStatus(market)).toMatchObject({
      condition: 'Start of day system state is NORMAL',
      asOfMs: utc('2026-12-20T05:00Z'),
      source: {
        source: 'NYISO',
        url: `https://mis.nyiso.com/public/csv/RealTimeEvents/${TODAY}`,
        publishedAtMs: utc('2026-12-20T05:00:08Z'),
      },
    });
    expect(askedFiles(market)).toEqual([TODAY]);
  });

  it('goes by time and not by place, and keeps the commas of a message', async () => {
    const file = events(
      '12/20/2026 11:45:10,Reserve pickup, Zone J, Zone K',
      '12/20/2026 00:00:00,Start of day system state is NORMAL',
      '12/20/2026 09:30:00,Thunderstorm alert ended',
    );
    expect(await readStatus(openNyiso(NOON, { [TODAY]: sent(file) }))).toMatchObject({
      condition: 'Reserve pickup, Zone J, Zone K',
      asOfMs: utc('2026-12-20T16:45:10Z'),
    });
  });

  it.each<[string, Record<string, Answer>]>([
    ['no file', {}],
    ['no message', { [TODAY]: sent(events()) }],
  ])("is yesterday's while today has %s", async (_, files) => {
    const found = await readStatus(openNyiso(NOON, { ...files, [YESTERDAY]: earlier }));
    expect(found).toMatchObject({
      condition: 'State change. System now operating in ALERT state.',
      asOfMs: utc('2026-12-19T21:20Z'),
    });
  });

  it('fails when neither day has a message', async () => {
    expect(await failureOf(openNyiso(NOON, {}))).toMatchObject({
      data: { reason: 'unexpected_reply' },
    });
  });

  it.each([
    ['a server error', status(500), 'source_failed'],
    ...spoiled(normal, ['Message', 'Text']).map(([what, answer]) => [
      what,
      answer,
      expect.any(String),
    ]),
  ] as [string, Answer, string][])(
    "fails, and isn't yesterday's, for %s",
    async (_, answer, reason) => {
      const market = openNyiso(NOON, { [TODAY]: answer, [YESTERDAY]: earlier });
      expect(await failureOf(market)).toMatchObject({ data: { reason } });
    },
  );
});
