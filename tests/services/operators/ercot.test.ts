/**
 * @fileoverview ERCOT through its operator module, with only the network and the clock faked: the
 * dashboards, the daily price pages, the yearly workbooks, and the node files.
 * @module tests/services/operators/ercot
 */

import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import { logger } from '@cyanheads/mcp-ts-core/utils';
import { describe, expect, it, vi } from 'vitest';
import type {
  CallScope,
  GenerationRow,
  Interval,
  LoadRow,
  MarketType,
  OperatorModule,
  PriceRow,
  RenewableForecastRow,
  Series,
  Window,
} from '@/services/grid/types.js';
import { createErcot } from '@/services/operators/ercot.js';
import {
  FIVE_MIN_MS,
  HOUR_MS,
  MINUTE_MS,
  restoreClockAfterEach,
  startCall,
  utc,
} from '../../helpers/clock.js';
import { fixtureBytes, fixtureRows } from '../../helpers/fixtures.js';
import { CENTRAL, dateAfter, dayStart, localTime, two } from '../../helpers/local-time.js';
import {
  basesOf,
  after as delayed,
  gapsOf,
  isoMinute,
  LATEST,
  openMarket,
  range,
  rowsOf,
  type Site,
  settle,
  startsOf,
  steps,
} from '../../helpers/market.js';
import { rejection, status } from '../../helpers/upstream.js';
import { buildWorkbook } from '../../helpers/workbook.js';
import { buildZip } from '../../helpers/zip.js';

restoreClockAfterEach();

const ERCO = { authority: 'ERCO', key: 'ERCO' };
const WEST = 'LZ_WEST';
const NORTH = 'HB_NORTH';
/** Outside the hubs and load zones. */
const NODE = '7RNCHSLR_ALL';
const TIE = 'DC_E';

/** When the saved dashboards were read: 22:58 on 2026-12-23. */
const NOW = '2026-12-24T04:58:00Z';

/* ── ERCOT's site ───────────────────────────────────────────────────── */

/**
 * What is there, by name: a page's file name, a dashboard's name, a list's report type, or `doc` and
 * a file's id. A file given as a function is written when it is asked for.
 */
type Files = Readonly<Record<string, string | Uint8Array | (() => string | Uint8Array)>>;

const nameOf = ({ pathname, searchParams }: URL): string => {
  const id = searchParams.get('doclookupId');
  if (id !== null) return `doc ${id}`;
  return searchParams.get('reportTypeId') ?? pathname.slice(pathname.lastIndexOf('/') + 1);
};
const namesOf = (urls: readonly URL[]): string[] => urls.map(nameOf);

const ercot =
  (files: Files): Site =>
  (url) => {
    const name = nameOf(url);
    const isPage = name.endsWith('.html');
    const file = files[name.replace('.json', '')];
    const body = typeof file === 'function' ? file() : file;
    const headers = {
      'content-type': isPage ? 'text/html' : 'application/octet-stream',
      'last-modified': 'Tue, 03 Nov 2026 05:47:06 GMT',
    };
    if (body !== undefined) return new Response(body, { headers });
    // The body of the saved 404s.
    const missing = '<script>\n    location.href = "/error/404-not-found";\n</script>';
    return new Response(missing, { status: 404, headers: { 'content-type': 'text/html' } });
  };

/* ── Answers in place of a file ─────────────────────────────────────── */

const PAGE = '<!DOCTYPE html><html><body><h1>Down for maintenance</h1></body></html>';
const html = () => new Response(PAGE, { headers: { 'content-type': 'text/html' } });
const notHtml = () => new Response(PAGE, { headers: { 'content-type': 'application/json' } });
const send =
  (body: string | Uint8Array): Site =>
  () =>
    new Response(body, { headers: { 'content-type': 'application/octet-stream' } });

/** ERCOT with these files, and one of them spoiled. */
const spoiled =
  (files: Files, name: string, answer: Site): Site =>
  (url, request) =>
    nameOf(url).replace('.json', '') === name ? answer(url, request) : ercot(files)(url, request);

/** A price that says which point and which instant the file listed it under. */
const priceOf = (pointNumber: number, startMs: number): number =>
  ((startMs - utc('2010-01-01T00:00Z')) / (15 * MINUTE_MS)) * 10 + pointNumber;
const POINTS = [WEST, NORTH] as const;

const lengthOf = (type: MarketType): number => (type === 'real_time' ? 15 : 60) * MINUTE_MS;

/** The starts of a local day's intervals, which are 23, 24, or 25 hours. */
function dayStarts(date: string, type: MarketType): number[] {
  const starts: number[] = [];
  const endMs = dayStart(dateAfter(date, 1), CENTRAL);
  for (let ms = dayStart(date, CENTRAL); ms < endMs; ms += lengthOf(type)) starts.push(ms);
  return starts;
}

const usDate = (date: string) => `${date.slice(5, 7)}/${date.slice(8)}/${date.slice(0, 4)}`;

/** A daily price page, labeled as ERCOT does. `until` leaves out what isn't posted yet. */
function pricePage(type: MarketType, date: string, until = '2099-01-01'): string {
  const cell = (text: string) => `\t\t<td class='labelClassCenter'>${text}</td>\n`;
  const head = (text: string) => `\t<th class='headerValueClass'>${text}</th>\n`;
  const rows = (cells: readonly string[]) => `\t<tr>\n${cells.join('')}\t</tr>\n`;
  const seen = new Set<string>();
  const label = (startMs: number): string => {
    if (type === 'day_ahead') return String(localTime(startMs, CENTRAL).hour + 1).padStart(2);
    const end = localTime(startMs + 15 * MINUTE_MS, CENTRAL);
    const text = end.date === date ? `${two(end.hour)}${two(end.minute)}` : '2400';
    const isSecond = seen.has(text);
    seen.add(text);
    return isSecond ? `${text}*` : text;
  };
  const second = type === 'real_time' ? 'Interval Ending' : 'Hour Ending';
  const body = dayStarts(date, type)
    .filter((ms) => ms < utc(until))
    .map((ms) =>
      rows([
        cell(usDate(date)),
        cell(label(ms)),
        ...POINTS.map((_, index) => cell(String(priceOf(index + 1, ms)))),
      ]),
    );
  return `<!DOCTYPE html><html>\n<body class='bodyStyle'>\n<table class='tableStyle'>\n${rows(
    ['Oper Day', second, ...POINTS].map(head),
  )}${body.join('')}</table>\n</body>\n</html>\n`;
}

/** What ERCOT serves for a day whose day-ahead market hasn't run, and for some long past. */
const NO_PRICES =
  "<!DOCTYPE html>\n<html>\n<body class='bodyStyle'>\n<p class=\"dataUnavailable\">\nThe Day-Ahead Market for the current operating day has not completed. Please check back after 2:00 PM for today's market results or use the drop-down menu to view previous days' results.\n</p>\n</body>\n</html>\n";

/** `N` or `Y`, for the second time an hour comes round. */
function repeatedFlag(startMs: number): string {
  const [now, before] = [startMs, startMs - HOUR_MS].map((ms) => localTime(ms, CENTRAL));
  return now?.hour === before?.hour ? 'Y' : 'N';
}

const SHEET_HEADERS = {
  real_time: [
    'Delivery Date',
    'Delivery Hour',
    'Delivery Interval',
    'Repeated Hour Flag',
    'Settlement Point Name',
    'Settlement Point Type',
    'Settlement Point Price',
  ],
  day_ahead: [
    'Delivery Date',
    'Hour Ending',
    'Repeated Hour Flag',
    'Settlement Point',
    'Settlement Point Price',
  ],
} as const;

/** The rows of a month's sheet from one date through another. */
function sheetRows(type: MarketType, from: string, through: string): string[][] {
  const rows: string[][] = [[...SHEET_HEADERS[type]]];
  for (let date = from; date <= through; date = dateAfter(date, 1)) {
    for (const ms of dayStarts(date, type)) {
      const { hour, minute } = localTime(ms, CENTRAL);
      const flag = repeatedFlag(ms);
      for (const [index, point] of POINTS.entries()) {
        const price = priceOf(index + 1, ms);
        if (type === 'day_ahead') {
          rows.push([usDate(date), `${two(hour + 1)}:00`, flag, point, String(price)]);
          continue;
        }
        const time = [usDate(date), String(hour + 1), String(minute / 15 + 1), flag, point];
        if (point === WEST) rows.push([...time, 'LZEW', '-999']);
        rows.push([...time, point === WEST ? 'LZ' : 'HU', String(price)]);
      }
    }
  }
  return rows;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A year's archive, with a sheet for every month that has rows. */
const yearArchive = (months: Readonly<Record<number, readonly (readonly string[])[]>>) => {
  const sheets = Object.entries(months).map(([month, rows]) => ({
    name: MONTHS[Number(month) - 1] ?? '',
    rows,
  }));
  return buildZip([{ name: 'rpt.0000000000000000.xlsx', text: buildWorkbook(sheets) }]);
};

interface Listed {
  id: string;
  name: string;
  published: string;
}

/** The list of a report's files, as `IceDocListJsonWS` gives it. */
const reportList = (files: readonly Listed[]): string =>
  JSON.stringify({
    ListDocsByRptTypeRes: {
      DocumentList: files.map(({ id, name, published }) => ({
        Document: {
          ConstructedName: name,
          DocID: id,
          Extension: 'zip',
          FriendlyName: name.split('.').at(-2),
          PublishDate: published,
          ReportName: 'Some report',
        },
      })),
    },
  });

const yearBook = (type: MarketType, year: number, id: string, published: string): Listed => {
  const [report, name] =
    type === 'real_time' ? ['00013061', 'RTMLZHBSPP'] : ['00013060', 'DAMLZHBSPP'];
  return { id, published, name: `rpt.${report}.0000000000000000.20261220.0.${name}_${year}.zip` };
};

/** `2026-12-23 22:47:00-0600`, as the dashboards write a time. */
function dashboardTime(ms: number): string {
  const { date, hour, minute, second, zone } = localTime(ms, CENTRAL);
  const offset = zone === 'CDT' ? '-0500' : '-0600';
  return `${date} ${two(hour)}:${two(minute)}:${two(second)}${offset}`;
}

/** The price dashboard for a day: the quarter hours over by `until`, and every day-ahead hour. */
function systemPrices(date: string, until: string): string {
  const rows = (type: MarketType) =>
    dayStarts(date, type).map((ms) => ({
      dstFlag: repeatedFlag(ms),
      hbNorth: priceOf(2, ms),
      lzWest: priceOf(1, ms),
      timestamp: dashboardTime(ms + lengthOf(type)),
      interval: ms + lengthOf(type),
    }));
  return JSON.stringify({
    lastUpdated: dashboardTime(utc(until)),
    rtSppData: rows('real_time').filter(({ interval }) => interval <= utc(until)),
    damSppData: rows('day_ahead'),
  });
}

/* ── Hubs and load zones ────────────────────────────────────────────── */

const askPrices =
  (points: readonly string[], type: MarketType, window: Window) =>
  (module: OperatorModule, call: CallScope) =>
    module.prices(points, type, window, call);

function seriesOf(
  found: ReadonlyMap<string, Series<PriceRow>>,
  point: string = WEST,
): Series<PriceRow> {
  const series = found.get(point);
  if (!series) throw new Error(`No series for ${point}`);
  return series;
}

/** Checks that each row holds the price that the source lists under its own start, and no more. */
function expectPrices(
  series: Series<PriceRow>,
  type: MarketType,
  starts: readonly string[],
  pointNumber = 1,
) {
  const rows = rowsOf(series);
  expect(startsOf(rows)).toEqual(starts);
  expect(rows).toEqual(
    starts.map((start) => ({
      startMs: utc(start),
      lengthSec: lengthOf(type) / 1000,
      price: priceOf(pointNumber, utc(start)),
    })),
  );
}

const page = (type: MarketType, date: string) =>
  `${date.replaceAll('-', '')}_${type === 'real_time' ? 'real_time_spp' : 'dam_spp'}.html`;

/** Pages for some days. */
const pages = (type: MarketType, ...dates: string[]): Files =>
  Object.fromEntries(dates.map((date) => [page(type, date), pricePage(type, date)]));

describe('the newest price of a hub or load zone', () => {
  // Rows of the saved dashboard, and a few of their keys.
  const SAVED = JSON.stringify({
    lastUpdated: '2026-12-23 22:47:00-0600',
    rtSppData: [
      { intervalEnding: '22:30', dstFlag: 'N', lzHouston: 27, interval: 1_798_086_600_000 },
      {
        intervalEnding: '22:45',
        dstFlag: 'N',
        hbHubAvg: 29.42,
        lzHouston: 28.78,
        lzRaybn: 29.41,
        timestamp: '2026-12-23 22:45:00-0600',
        interval: 1_798_087_500_000,
      },
    ],
    damSppData: [
      { hourEnding: 23, dstFlag: 'N', lzHouston: 28.97, interval: 1_798_088_400_000 },
      { hourEnding: 24, dstFlag: 'N', lzHouston: 26, interval: 1_798_092_000_000 },
    ],
  });

  it('is on the dashboard, which stamps an interval with its end', async () => {
    const market = openMarket(createErcot, NOW, ercot({ 'system-wide-prices': SAVED }));
    const points = ['LZ_HOUSTON', 'HB_HUBAVG', 'LZ_RAYBN', 'HB_NOPE'];
    const found = await market.call(askPrices(points, 'real_time', LATEST));
    expect(namesOf(market.asked())).toEqual(['system-wide-prices.json']);
    // ERCOT publishes no parts of a price.
    const row = { startMs: utc('2026-12-24T04:30Z'), lengthSec: 900 };
    expect(rowsOf(seriesOf(found, 'LZ_HOUSTON'))).toEqual([{ ...row, price: 28.78 }]);
    expect(rowsOf(seriesOf(found, 'HB_HUBAVG'))).toEqual([{ ...row, price: 29.42 }]);
    expect(rowsOf(seriesOf(found, 'LZ_RAYBN'))).toEqual([{ ...row, price: 29.41 }]);
    expect(seriesOf(found, 'LZ_HOUSTON')).toMatchObject({
      gaps: [],
      segments: [
        {
          basis: 'market_result',
          nativeLengthSec: 900,
          sources: [{ source: 'ERCOT', publishedAtMs: utc('2026-12-24T04:47Z') }],
        },
      ],
    });
    expect(gapsOf(seriesOf(found, 'HB_NOPE'))).toEqual([
      'missing_upstream 2026-12-24T04:45Z..2026-12-24T05:00Z',
    ]);

    const hourly = await market.call(askPrices(['LZ_HOUSTON'], 'day_ahead', LATEST));
    expect(rowsOf(seriesOf(hourly, 'LZ_HOUSTON'))).toEqual([
      { startMs: utc('2026-12-24T04:00Z'), lengthSec: 3600, price: 28.97 },
    ]);
    // The dashboard is held for a minute.
    expect(market.asked()).toEqual([]);
  });

  it('is yesterday’s last just after midnight, when the dashboard has nothing for today', async () => {
    const market = openMarket(
      createErcot,
      '2026-12-24T06:05:00Z',
      ercot({
        'system-wide-prices': systemPrices('2026-12-23', '2026-12-24T06:00Z'),
        ...pages('real_time', '2026-12-23'),
      }),
    );
    const found = await market.call(askPrices([WEST], 'real_time', LATEST));
    expect(namesOf(market.asked())).toEqual([
      'system-wide-prices.json',
      '20261223_real_time_spp.html',
    ]);
    expectPrices(seriesOf(found), 'real_time', ['2026-12-24T05:45Z']);
  });
});

describe('where ERCOT’s prices come from', () => {
  const days = (from: string, through: string): string[] => {
    const dates: string[] = [];
    for (let date = from; date <= through; date = dateAfter(date, 1)) dates.push(date);
    return dates;
  };

  it('is a page for each past day, and the dashboard for today', async () => {
    const market = openMarket(
      createErcot,
      NOW,
      ercot({
        'system-wide-prices': systemPrices('2026-12-23', '2026-12-24T04:45Z'),
        ...pages('real_time', '2026-12-21', '2026-12-22'),
      }),
    );
    const window = range('2026-12-21T06:00Z', '2026-12-25T06:00Z');
    const found = await market.call(askPrices([WEST, NORTH], 'real_time', window));
    expect(namesOf(market.asked())).toEqual([
      page('real_time', '2026-12-21'),
      page('real_time', '2026-12-22'),
      'system-wide-prices.json',
    ]);
    const starts = steps('2026-12-21T06:00Z', '2026-12-24T04:45Z', 15);
    expectPrices(seriesOf(found, WEST), 'real_time', starts, 1);
    expectPrices(seriesOf(found, NORTH), 'real_time', starts, 2);
    expect(seriesOf(found).gaps).toEqual([
      {
        startMs: utc('2026-12-24T04:45Z'),
        endMs: utc('2026-12-25T06:00Z'),
        reason: 'not_published_yet',
        // Two minutes after the interval ends.
        availableFromMs: utc('2026-12-24T05:02Z'),
      },
    ]);
    // Whole past days are held for longer than the dashboard.
    vi.setSystemTime(utc(NOW) + 10 * MINUTE_MS);
    await market.call(askPrices([WEST], 'real_time', window));
    expect(namesOf(market.asked())).toEqual(['system-wide-prices.json']);
  });

  it.each([
    ['404', {}],
    ['a page without prices', { [page('day_ahead', '2026-12-24')]: NO_PRICES }],
  ] as [string, Files][])(
    'is tomorrow’s page for day-ahead hours, once it is no longer %s',
    async (_, before) => {
      const files = {
        'system-wide-prices': systemPrices('2026-12-23', '2026-12-23T16:00Z'),
        ...pages('day_ahead', '2026-12-22'),
      };
      const market = openMarket(
        createErcot,
        '2026-12-23T16:05:00Z',
        ercot({ ...files, ...before }),
      );
      const ask = askPrices([WEST], 'day_ahead', range('2026-12-22T06:00Z', '2026-12-26T06:00Z'));
      const early = seriesOf(await market.call(ask));
      expect(namesOf(market.asked())).toEqual([
        page('day_ahead', '2026-12-22'),
        'system-wide-prices.json',
        page('day_ahead', '2026-12-24'),
      ]);
      expectPrices(early, 'day_ahead', steps('2026-12-22T06:00Z', '2026-12-24T06:00Z', 60));
      expect(early.gaps).toEqual([
        {
          startMs: utc('2026-12-24T06:00Z'),
          endMs: utc('2026-12-26T06:00Z'),
          reason: 'not_published_yet',
          // 14:00 on the 23rd.
          availableFromMs: utc('2026-12-23T20:00Z'),
        },
      ]);

      vi.setSystemTime(utc('2026-12-23T20:10Z'));
      market.site = ercot({ ...files, ...pages('day_ahead', '2026-12-24') });
      const late = seriesOf(await market.call(ask));
      expectPrices(late, 'day_ahead', steps('2026-12-22T06:00Z', '2026-12-25T06:00Z', 60));
      expect(late.gaps).toMatchObject([
        { reason: 'not_published_yet', availableFromMs: utc('2026-12-24T20:00Z') },
      ]);
    },
  );

  it('is not asked for real-time prices to come', async () => {
    const market = openMarket(createErcot, NOW, ercot({}));
    const window = range('2026-12-26T06:00Z', '2026-12-27T06:00Z');
    const series = seriesOf(await market.call(askPrices([WEST], 'real_time', window)));
    expect(market.asked()).toEqual([]);
    expect(gapsOf(series)).toEqual(['not_published_yet 2026-12-26T06:00Z..2026-12-27T06:00Z']);
  });

  it('is still the pages for seven past days', async () => {
    const dates = days('2026-12-10', '2026-12-16');
    const market = openMarket(createErcot, NOW, ercot(pages('real_time', ...dates)));
    const [start, end] = ['2026-12-10T06:00Z', '2026-12-17T06:00Z'];
    const found = await market.call(askPrices([WEST], 'real_time', range(start, end)));
    expect(namesOf(market.asked())).toEqual(dates.map((date) => page('real_time', date)));
    expectPrices(seriesOf(found), 'real_time', steps(start, end, 15));
  });

  it('is the workbook for eight or more, then pages for the days it lacks', async () => {
    const market = openMarket(
      createErcot,
      NOW,
      ercot({
        13061: reportList([
          yearBook('real_time', 2026, '26', '2026-12-20T08:35:57-06:00'),
          yearBook('real_time', 2025, '25', '2026-01-01T13:25:58-06:00'),
        ]),
        'doc 26': yearArchive({ 12: sheetRows('real_time', '2026-12-08', '2026-12-19') }),
        ...pages('real_time', '2026-12-20', '2026-12-21', '2026-12-22'),
      }),
    );
    const [start, end] = ['2026-12-10T06:00Z', '2026-12-23T06:00Z'];
    const found = await market.call(askPrices([WEST, NORTH], 'real_time', range(start, end)));
    expect(namesOf(market.asked())).toEqual([
      '13061',
      'doc 26',
      page('real_time', '2026-12-20'),
      page('real_time', '2026-12-21'),
      page('real_time', '2026-12-22'),
    ]);
    // The workbook lists a second price for the zone, which is left out.
    expectPrices(seriesOf(found, WEST), 'real_time', steps(start, end, 15), 1);
    expectPrices(seriesOf(found, NORTH), 'real_time', steps(start, end, 15), 2);
    expect(gapsOf(seriesOf(found))).toEqual([]);
    const [segment] = seriesOf(found).segments;
    expect(segment?.sources.map(({ report }) => report)).toEqual([
      'Historical real-time load zone and hub prices, 2026, 2026-12-10 to 2026-12-19',
      'Real-time settlement point prices, 2026-12-20',
      'Real-time settlement point prices, 2026-12-21',
      'Real-time settlement point prices, 2026-12-22',
    ]);
    expect(segment?.sources[0]?.publishedAtMs).toBe(utc('2026-12-20T14:35:57Z'));

    // The month is held.
    await market.call(askPrices([WEST], 'real_time', range(start, '2026-12-19T06:00Z')));
    expect(market.asked()).toEqual([]);
  });

  it('is the workbook from the eighth day on', async () => {
    const market = openMarket(
      createErcot,
      NOW,
      ercot({
        13061: reportList([yearBook('real_time', 2026, '26', '2026-12-20T08:35:57-06:00')]),
        'doc 26': yearArchive({ 12: sheetRows('real_time', '2026-12-10', '2026-12-17') }),
      }),
    );
    const [start, end] = ['2026-12-10T06:00Z', '2026-12-18T06:00Z'];
    const found = await market.call(askPrices([WEST], 'real_time', range(start, end)));
    expect(namesOf(market.asked())).toEqual(['13061', 'doc 26']);
    expectPrices(seriesOf(found), 'real_time', steps(start, end, 15));
  });

  it('is one workbook a year, with the days of a month that has only a few', async () => {
    const market = openMarket(
      createErcot,
      NOW,
      ercot({
        13060: reportList([
          yearBook('day_ahead', 2026, '26', '2026-12-20T08:02:12-06:00'),
          yearBook('day_ahead', 2025, '25', '2026-01-01T08:44:09-06:00'),
        ]),
        'doc 25': yearArchive({ 12: sheetRows('day_ahead', '2025-12-01', '2025-12-31') }),
        'doc 26': yearArchive({
          1: sheetRows('day_ahead', '2026-01-01', '2026-01-31'),
          2: sheetRows('day_ahead', '2026-02-01', '2026-02-28'),
        }),
      }),
    );
    // 12 days of December, all of January, and 3 days of February.
    const [start, end] = ['2025-12-20T06:00Z', '2026-02-04T06:00Z'];
    const series = seriesOf(await market.call(askPrices([WEST], 'day_ahead', range(start, end))));
    expect(namesOf(market.asked()).toSorted()).toEqual(['13060', 'doc 25', 'doc 26']);
    expectPrices(series, 'day_ahead', steps(start, end, 60));
    expect(gapsOf(series)).toEqual([]);
  });

  it.each([
    ['404', {}],
    ['a page without prices', { [page('day_ahead', '2022-06-01')]: NO_PRICES }],
  ] as [string, Files][])('is the workbook for an old day whose page is %s', async (_, files) => {
    const market = openMarket(
      createErcot,
      NOW,
      ercot({
        ...files,
        13060: reportList([yearBook('day_ahead', 2022, '22', '2023-01-01T08:11:13-06:00')]),
        'doc 22': yearArchive({ 6: sheetRows('day_ahead', '2022-06-01', '2022-06-02') }),
      }),
    );
    const [start, end] = ['2022-06-01T05:00Z', '2022-06-02T05:00Z'];
    const series = seriesOf(await market.call(askPrices([WEST], 'day_ahead', range(start, end))));
    expect(namesOf(market.asked())).toEqual([page('day_ahead', '2022-06-01'), '13060', 'doc 22']);
    expectPrices(series, 'day_ahead', steps(start, end, 60));
  });

  it.each([
    ['a workbook without the day', '26', '2026-12-20T08:35:57-06:00', 2026],
    ['no workbook for the year', '25', '2026-01-01T13:25:58-06:00', 2025],
  ])('is nowhere for a past day with no page and %s', async (_, id, published, year) => {
    const market = openMarket(
      createErcot,
      NOW,
      ercot({
        13061: reportList([yearBook('real_time', year, id, published)]),
        [`doc ${id}`]: yearArchive({ 12: sheetRows('real_time', '2026-12-01', '2026-12-02') }),
        ...pages('real_time', '2026-12-19', '2026-12-21'),
      }),
    );
    const window = range('2026-12-19T06:00Z', '2026-12-22T06:00Z');
    const series = seriesOf(await market.call(askPrices([WEST], 'real_time', window)));
    expect(gapsOf(series)).toEqual(['missing_upstream 2026-12-20T06:00Z..2026-12-21T06:00Z']);
    expectPrices(series, 'real_time', [
      ...steps('2026-12-19T06:00Z', '2026-12-20T06:00Z', 15),
      ...steps('2026-12-21T06:00Z', '2026-12-22T06:00Z', 15),
    ]);
  });

  it('begins with the first day of the nodal market', async () => {
    const sheet = { name: 'Dec_1', rows: sheetRows('real_time', '2010-12-01', '2010-12-03') };
    const market = openMarket(
      createErcot,
      NOW,
      ercot({
        13061: reportList([yearBook('real_time', 2010, '10', '2013-06-14T14:07:18-06:00')]),
        'doc 10': buildZip([{ name: 'RTMLZHBSPP_2010.xlsx', text: buildWorkbook([sheet]) }]),
      }),
    );
    const window = range('2010-11-28T06:00Z', '2010-12-03T06:00Z');
    const series = seriesOf(await market.call(askPrices([WEST], 'real_time', window)));
    expect(gapsOf(series)).toEqual(['before_history 2010-11-28T06:00Z..2010-12-01T06:00Z']);
    expectPrices(series, 'real_time', steps('2010-12-01T06:00Z', '2010-12-03T06:00Z', 15));
  });

  it('is read again for a month that the last read left out, which keeps the others', async () => {
    const market = openMarket(
      createErcot,
      NOW,
      ercot({
        13060: reportList([yearBook('day_ahead', 2025, '25', '2026-01-01T08:44:09-06:00')]),
        'doc 25': yearArchive({
          5: sheetRows('day_ahead', '2025-05-01', '2025-05-31'),
          6: sheetRows('day_ahead', '2025-06-01', '2025-06-30'),
        }),
      }),
    );
    const [may, june, july] = ['2025-05-01T05:00Z', '2025-06-01T05:00Z', '2025-07-01T05:00Z'];
    await market.call(askPrices([WEST], 'day_ahead', range(may, june)));
    expect(namesOf(market.asked())).toEqual(['13060', 'doc 25']);
    await market.call(askPrices([WEST], 'day_ahead', range(june, july)));
    expect(namesOf(market.asked())).toEqual(['doc 25']);
    const both = await market.call(askPrices([WEST], 'day_ahead', range(may, july)));
    expect(market.asked()).toEqual([]);
    expectPrices(seriesOf(both), 'day_ahead', steps(may, july, 60));
  });
});

describe('ERCOT’s days of 23 and 25 hours', () => {
  const AUTUMN: [string, string] = ['2026-11-01T05:00Z', '2026-11-02T06:00Z'];
  const SPRING: [string, string] = ['2026-03-08T06:00Z', '2026-03-09T05:00Z'];
  const LISTS = {
    13061: reportList([yearBook('real_time', 2026, '26', '2026-12-20T08:35:57-06:00')]),
    13060: reportList([yearBook('day_ahead', 2026, '26', '2026-12-20T08:02:12-06:00')]),
  };

  it('have both passes of the repeated hour, the same on the page and in the workbook', async () => {
    // The saved page and workbook, cut to the West zone on 2026-11-01.
    const table = fixtureRows('ercot-realtime-workbook-20261101.csv');
    const read = async (files: Files) => {
      const market = openMarket(createErcot, NOW, ercot(files));
      const found = await market.call(askPrices([WEST], 'real_time', range(...AUTUMN)));
      expect(gapsOf(seriesOf(found))).toEqual([]);
      return rowsOf(seriesOf(found));
    };
    const onPage = await read({
      '20261101_real_time_spp.html': fixtureBytes('ercot-realtime-20261101.html'),
    });
    expect(startsOf(onPage)).toEqual(steps(...AUTUMN, 15));
    expect(onPage).toHaveLength(100);
    const at = new Map(onPage.map(({ price, startMs }) => [isoMinute(startMs), price]));
    // `0115`, `0145`, `0100*`, `0115*`, and `0200`, which are ends.
    expect(at.get('2026-11-01T06:00Z')).toBe(60.62);
    expect(at.get('2026-11-01T06:30Z')).toBe(49.38);
    expect(at.get('2026-11-01T06:45Z')).toBe(48.9);
    expect(at.get('2026-11-01T07:00Z')).toBe(44.21);
    expect(at.get('2026-11-01T07:45Z')).toBe(66.98);
    // The page's own column, added up.
    expect(onPage.reduce((sum, { price }) => sum + price, 0)).toBeCloseTo(2958.74, 6);

    const inWorkbook = await read({
      ...LISTS,
      'doc 26': yearArchive({ 11: [SHEET_HEADERS.real_time, ...table] }),
    });
    expect(inWorkbook).toEqual(onPage);
    // The second price of the zone, which the workbook also has, is another number.
    const second = table.filter((cells) => cells[5] === 'LZEW').map((cells) => Number(cells[6]));
    expect(second.reduce((sum, price) => sum + price, 0)).toBeCloseTo(2958.81, 6);
  });

  it('have 25 day-ahead hours in the workbook, since the page has none', async () => {
    const market = openMarket(
      createErcot,
      NOW,
      ercot({
        ...LISTS,
        '20261101_dam_spp.html': NO_PRICES,
        'doc 26': yearArchive({
          11: [SHEET_HEADERS.day_ahead, ...fixtureRows('ercot-dayahead-workbook-20261101.csv')],
        }),
      }),
    );
    const series = seriesOf(await market.call(askPrices([WEST], 'day_ahead', range(...AUTUMN))));
    const rows = rowsOf(series);
    expect(startsOf(rows)).toEqual(steps(...AUTUMN, 60));
    expect(rows).toHaveLength(25);
    expect(gapsOf(series)).toEqual([]);
    // 01:00 in daylight time, in standard time, and 02:00.
    expect(rows.slice(1, 4).map(({ price }) => price)).toEqual([59.03, 50.1, 49.96]);
  });

  it.each([
    ['real_time', 'page', SPRING, 92],
    ['real_time', 'page', AUTUMN, 100],
    ['real_time', 'workbook', SPRING, 92],
    ['real_time', 'workbook', AUTUMN, 100],
    ['day_ahead', 'page', SPRING, 23],
    ['day_ahead', 'workbook', SPRING, 23],
    ['day_ahead', 'workbook', AUTUMN, 25],
  ] as const)('have every %s interval, on the %s from %s', async (type, kind, span, count) => {
    const date = span[0].slice(0, 10);
    const month = Number(date.slice(5, 7));
    const market = openMarket(
      createErcot,
      NOW,
      ercot(
        kind === 'page'
          ? pages(type, date)
          : { ...LISTS, 'doc 26': yearArchive({ [month]: sheetRows(type, date, date) }) },
      ),
    );
    const series = seriesOf(await market.call(askPrices([WEST], type, range(...span))));
    const starts = steps(...span, lengthOf(type) / MINUTE_MS);
    expect(starts).toHaveLength(count);
    expectPrices(series, type, starts);
    expect(gapsOf(series)).toEqual([]);
  });

  it('have every interval on the dashboard', async () => {
    // 23:47 on the day itself.
    const market = openMarket(
      createErcot,
      '2026-11-02T05:47:00Z',
      ercot({ 'system-wide-prices': systemPrices('2026-11-01', '2026-11-02T05:45Z') }),
    );
    const quarters = await market.call(askPrices([WEST], 'real_time', range(...AUTUMN)));
    expectPrices(seriesOf(quarters), 'real_time', steps(AUTUMN[0], '2026-11-02T05:45Z', 15));
    const hours = await market.call(askPrices([WEST], 'day_ahead', range(...AUTUMN)));
    expectPrices(seriesOf(hours), 'day_ahead', steps(...AUTUMN, 60));
  });
});

/* ── Other settlement points ────────────────────────────────────────── */

const NODE_POINTS = [NODE, TIE] as const;

interface NodeRow {
  flag: string;
  /** The hour as the file writes it. */
  hour: string;
  price: number;
  /** Real-time files only. */
  quarter?: number;
  type?: string;
}

/** The rows of one interval in a node file. The tie has a second price, listed last here so that it would show. */
function nodeLines(type: MarketType, startMs: number): string[] {
  const { hour, minute, usDate: date } = localTime(startMs, CENTRAL);
  const line = (point: string, { flag, hour: text, price, quarter, type: kind }: NodeRow) =>
    kind === undefined
      ? `${date},${text},${point}, ${price},${flag}`
      : `${date},${text},${quarter},${point},${kind},${price},${flag}`;
  const flag = repeatedFlag(startMs);
  if (type === 'day_ahead') {
    return NODE_POINTS.map((point, index) =>
      line(point, { flag, hour: `${two(hour + 1)}:00`, price: priceOf(index + 1, startMs) }),
    );
  }
  const row = { flag, hour: String(hour + 1), quarter: minute / 15 + 1 };
  return [
    line(NODE, { ...row, price: priceOf(1, startMs), type: 'RN' }),
    line(TIE, { ...row, price: priceOf(2, startMs), type: 'LZ_DC' }),
    line(TIE, { ...row, price: -999, type: 'LZ_DCEW' }),
  ];
}

const NODE_HEADERS = {
  real_time:
    'DeliveryDate,DeliveryHour,DeliveryInterval,SettlementPointName,SettlementPointType,SettlementPointPrice,DSTFlag',
  day_ahead: 'DeliveryDate,HourEnding,SettlementPoint,SettlementPointPrice,DSTFlag',
} as const;

const nodeArchive = (type: MarketType, startsMs: readonly number[]): Uint8Array => {
  const lines = [NODE_HEADERS[type], ...startsMs.flatMap((ms) => nodeLines(type, ms))];
  return buildZip([{ name: 'cdr.0.csv', text: `${lines.join('\r\n')}\r\n` }]);
};

/** A real-time file is posted two minutes after its quarter hour, and named for its end. */
function realTimeNodeFile(startMs: number): Listed {
  const endMs = startMs + 15 * MINUTE_MS;
  const { date, hour, minute } = localTime(endMs, CENTRAL);
  const label = `${date.replaceAll('-', '')}_${two(hour)}${two(minute)}`;
  return {
    id: String(startMs / MINUTE_MS),
    name: `cdr.00012301.0000000000000000.0.0.SPPHLZNP6905_${label}_csv.zip`,
    published: new Date(endMs + 2 * MINUTE_MS).toISOString(),
  };
}

/** The files of a span, and their list, newest first, with an XML twin for each as ERCOT has it. */
function realTimeNodes(start: string, end: string, without: readonly string[] = []): Files {
  const startsMs = steps(start, end, 15)
    .filter((text) => !without.includes(text))
    .map(utc);
  const files: Record<string, () => Uint8Array> = {};
  const listed: Listed[] = [];
  for (const ms of startsMs.toReversed()) {
    const file = realTimeNodeFile(ms);
    files[`doc ${file.id}`] = () => nodeArchive('real_time', [ms]);
    listed.push({ ...file, id: `9${file.id}`, name: file.name.replace('_csv', '_xml') }, file);
  }
  return { ...files, 12301: reportList(listed) };
}

/** Day-ahead files for the days from one date through another, each posted at 12:32 the day before. */
function dayAheadNodes(from: string, through: string): Files {
  const files: Record<string, () => Uint8Array> = {};
  const listed: Listed[] = [];
  for (let date = from; date <= through; date = dateAfter(date, 1)) {
    const postedMs = dayStart(dateAfter(date, -1), CENTRAL) + 12 * HOUR_MS + 32 * MINUTE_MS;
    const id = date.replaceAll('-', '');
    files[`doc ${id}`] = () => nodeArchive('day_ahead', dayStarts(date, 'day_ahead'));
    listed.unshift({
      id,
      name: `cdr.00012331.0000000000000000.0.0.DAMSPNP4190_csv.zip`,
      published: new Date(postedMs).toISOString(),
    });
  }
  return { ...files, 12331: reportList(listed) };
}

describe('real-time prices of other settlement points', () => {
  // The list holds 7 days, up to 00:15 on the 24th.
  const AT = '2026-12-24T06:20:00Z';
  const [FIRST, LAST_END] = ['2026-12-17T06:00Z', '2026-12-24T06:15Z'];

  it('are in the newest file, named for the end of its quarter hour', async () => {
    // Rows of the saved file.
    const text = [
      NODE_HEADERS.real_time,
      '12/23/2026,24,4,7RNCHSLR_ALL,RN,27.77,N',
      '12/23/2026,24,4,DC_E,LZ_DCEW,28.5,N',
      '12/23/2026,24,4,DC_E,LZ_DC,28.52,N',
      '12/23/2026,24,4,LZ_WEST,LZ,43.95,N',
    ].join('\r\n');
    const market = openMarket(
      createErcot,
      AT,
      ercot({
        12301: reportList([
          {
            id: '1314225499',
            name: 'cdr.00012301.0000000000000000.20261223.234702338.SPPHLZNP6905_20261223_2345_csv.zip',
            published: '2026-12-23T23:47:01-06:00',
          },
          {
            id: '1314229340',
            name: 'cdr.00012301.0000000000000000.20261224.000202491.SPPHLZNP6905_20261224_0000_csv.zip',
            published: '2026-12-24T00:02:02-06:00',
          },
        ]),
        'doc 1314229340': buildZip([{ name: 'a.csv', text: `${text}\r\n` }]),
      }),
    );
    const found = await market.call(askPrices([NODE, TIE, 'NOPE'], 'real_time', LATEST));
    expect(namesOf(market.asked())).toEqual(['12301', 'doc 1314229340']);
    const row = { startMs: utc('2026-12-24T05:45Z'), lengthSec: 900 };
    expect(rowsOf(seriesOf(found, NODE))).toEqual([{ ...row, price: 27.77 }]);
    expect(rowsOf(seriesOf(found, TIE))).toEqual([{ ...row, price: 28.52 }]);
    expect(gapsOf(seriesOf(found, 'NOPE'))).toEqual([
      'missing_upstream 2026-12-24T05:45Z..2026-12-24T06:00Z',
    ]);
  });

  it('come from a file per quarter hour, beside the page for a hub', async () => {
    const market = openMarket(
      createErcot,
      AT,
      ercot({ ...realTimeNodes(FIRST, LAST_END), ...pages('real_time', '2026-12-20') }),
    );
    const [start, end] = ['2026-12-20T18:00Z', '2026-12-20T20:00Z'];
    const found = await market.call(askPrices([NODE, WEST, TIE], 'real_time', range(start, end)));
    expect([...found.keys()].toSorted()).toEqual([NODE, TIE, WEST].toSorted());
    const starts = steps(start, end, 15);
    expectPrices(seriesOf(found, NODE), 'real_time', starts, 1);
    expectPrices(seriesOf(found, TIE), 'real_time', starts, 2);
    expectPrices(seriesOf(found, WEST), 'real_time', starts, 1);
    expect(gapsOf(seriesOf(found, NODE))).toEqual([]);
    // The list, eight files, and a page.
    expect(market.asked()).toHaveLength(10);
  });

  it('are two hours a call, and the next call gives exactly the rest', async () => {
    const market = openMarket(createErcot, AT, ercot(realTimeNodes(FIRST, LAST_END)));
    const [start, end] = ['2026-12-20T18:00Z', '2026-12-20T21:00Z'];
    const stop = '2026-12-20T20:00Z';
    const first = seriesOf(
      await market.call(askPrices([NODE], 'real_time', range(start, end))),
      NODE,
    );
    expectPrices(first, 'real_time', steps(start, stop, 15));
    expect(gapsOf(first)).toEqual([`time_budget ${stop}..${end}`]);
    expect(market.asked()).toHaveLength(9);

    const rest = await market.call(askPrices([NODE], 'real_time', range(stop, end)));
    expectPrices(seriesOf(rest, NODE), 'real_time', steps(stop, end, 15));
    // Files that are held don't count, so the whole window now fits.
    market.asked();
    const whole = await market.call(askPrices([NODE], 'real_time', range(start, end)));
    expectPrices(seriesOf(whole, NODE), 'real_time', steps(start, end, 15));
    expect(market.asked()).toEqual([]);
  });

  it('go back seven days, and no file is read for a window before that', async () => {
    const market = openMarket(createErcot, AT, ercot(realTimeNodes(FIRST, LAST_END)));
    const early = range('2026-12-10T18:00Z', '2026-12-10T20:00Z');
    const before = await market.call(askPrices([NODE], 'real_time', early));
    expect(gapsOf(seriesOf(before, NODE))).toEqual([
      'before_history 2026-12-10T18:00Z..2026-12-10T20:00Z',
    ]);
    expect(namesOf(market.asked())).toEqual(['12301']);

    const across = range('2026-12-17T05:00Z', '2026-12-17T07:00Z');
    const series = seriesOf(await market.call(askPrices([NODE], 'real_time', across)), NODE);
    expect(gapsOf(series)).toEqual(['before_history 2026-12-17T05:00Z..2026-12-17T06:00Z']);
    expectPrices(series, 'real_time', steps('2026-12-17T06:00Z', '2026-12-17T07:00Z', 15));
  });

  it('say which quarter hour ERCOT never posted, and which it will', async () => {
    const lost = '2026-12-24T05:15Z';
    const market = openMarket(createErcot, AT, ercot(realTimeNodes(FIRST, LAST_END, [lost])));
    const window = range('2026-12-24T05:00Z', '2026-12-24T07:00Z');
    const series = seriesOf(await market.call(askPrices([NODE], 'real_time', window)), NODE);
    expectPrices(
      series,
      'real_time',
      steps('2026-12-24T05:00Z', LAST_END, 15).filter((start) => start !== lost),
    );
    expect(series.gaps).toEqual([
      { startMs: utc(lost), endMs: utc('2026-12-24T05:30Z'), reason: 'missing_upstream' },
      {
        startMs: utc(LAST_END),
        endMs: utc('2026-12-24T07:00Z'),
        reason: 'not_published_yet',
        availableFromMs: utc('2026-12-24T06:32Z'),
      },
    ]);
  });

  it('come from the newest version of a file', async () => {
    const ms = utc('2026-12-24T05:00Z');
    const file = realTimeNodeFile(ms);
    const files = {
      12301: reportList([
        file,
        { ...file, id: '77', published: '2026-12-24T06:00:00Z' },
        { ...file, id: '66', published: '2026-12-24T05:20:00Z' },
      ]),
      'doc 77': nodeArchive('real_time', [ms]),
    };
    const market = openMarket(createErcot, AT, ercot(files));
    const window = range('2026-12-24T05:00Z', '2026-12-24T05:15Z');
    const found = await market.call(askPrices([NODE], 'real_time', window));
    expect(namesOf(market.asked())).toEqual(['12301', 'doc 77']);
    expectPrices(seriesOf(found, NODE), 'real_time', ['2026-12-24T05:00Z']);
  });

  it.each([
    // 00:45 daylight time to 02:00 standard time, and 01:00 to 04:00 without an hour between.
    ['back', '2026-11-01T06:00Z', '2026-11-01T08:00Z', '2026-11-02T06:00:00Z'],
    ['forward', '2026-03-08T07:00Z', '2026-03-08T09:00Z', '2026-03-09T06:00:00Z'],
  ])('keep their places when clocks go %s', async (_, start, end, at) => {
    const listed = realTimeNodes(start, end);
    const market = openMarket(createErcot, at, ercot(listed));
    const found = await market.call(askPrices([NODE], 'real_time', range(start, end)));
    expectPrices(seriesOf(found, NODE), 'real_time', steps(start, end, 15));
    expect(gapsOf(seriesOf(found, NODE))).toEqual([]);
  });
});

describe('day-ahead prices of other settlement points', () => {
  const files = dayAheadNodes('2026-11-24', '2026-12-24');

  it('go back 31 days, a file a day', async () => {
    const market = openMarket(createErcot, NOW, ercot(files));
    const [start, end] = ['2026-11-22T06:00Z', '2026-12-25T06:00Z'];
    const found = await market.call(askPrices([NODE, TIE], 'day_ahead', range(start, end)));
    const starts = steps('2026-11-24T06:00Z', end, 60);
    expect(starts).toHaveLength(31 * 24);
    expectPrices(seriesOf(found, NODE), 'day_ahead', starts, 1);
    expectPrices(seriesOf(found, TIE), 'day_ahead', starts, 2);
    expect(gapsOf(seriesOf(found, NODE))).toEqual([
      'before_history 2026-11-22T06:00Z..2026-11-24T06:00Z',
    ]);
  });

  it('are those of the hour in progress, though the newest file is for tomorrow', async () => {
    const market = openMarket(createErcot, NOW, ercot(files));
    const found = await market.call(askPrices([NODE], 'day_ahead', LATEST));
    expect(namesOf(market.asked())).toEqual(['12331', 'doc 20261223']);
    expectPrices(seriesOf(found, NODE), 'day_ahead', ['2026-12-24T04:00Z']);
  });

  it('are due at 14:00 on the day before', async () => {
    const market = openMarket(createErcot, NOW, ercot(files));
    const window = range('2026-12-25T06:00Z', '2026-12-26T06:00Z');
    const series = seriesOf(await market.call(askPrices([NODE], 'day_ahead', window)), NODE);
    expect(series.gaps).toEqual([
      {
        startMs: utc('2026-12-25T06:00Z'),
        endMs: utc('2026-12-26T06:00Z'),
        reason: 'not_published_yet',
        availableFromMs: utc('2026-12-24T20:00Z'),
      },
    ]);
  });

  it.each([
    ['2026-11-01', '2026-11-01T05:00Z', '2026-11-02T06:00Z', 25],
    ['2026-03-08', '2026-03-08T06:00Z', '2026-03-09T05:00Z', 23],
  ])('have every hour of %s', async (date, start, end, count) => {
    const market = openMarket(createErcot, `${date}T20:00:00Z`, ercot(dayAheadNodes(date, date)));
    const found = await market.call(askPrices([NODE], 'day_ahead', range(start, end)));
    expect(steps(start, end, 60)).toHaveLength(count);
    expectPrices(seriesOf(found, NODE), 'day_ahead', steps(start, end, 60));
  });
});

/* ── Answers that are no prices ─────────────────────────────────────── */

describe('what an answer of ERCOT’s means', () => {
  const PRICES = systemPrices('2026-12-23', '2026-12-24T04:45Z');

  it.each<[string, Site]>([
    ['a maintenance page', html],
    ['a maintenance page called JSON', notHtml],
    ['nothing', send('')],
    ['half of it', send(PRICES.slice(0, 2_000))],
    ['no list of prices', send(PRICES.replace('rtSppData', 'realTime'))],
    ['prices without a time', send(PRICES.replaceAll('"interval"', '"at"'))],
    [
      'a time in another form',
      send(PRICES.replace(/"lastUpdated":"[^"]+"/, '"lastUpdated":"now"')),
    ],
    ['status 404', status(404)],
  ])('the dashboard: a failure, for %s', async (_, answer) => {
    const market = openMarket(createErcot, NOW, answer);
    const newest = await market.call(askPrices([WEST], 'real_time', LATEST));
    expect(rowsOf(seriesOf(newest))).toEqual([]);
    expect(gapsOf(seriesOf(newest))).toEqual([
      'upstream_unavailable 2026-12-24T04:45Z..2026-12-24T05:00Z',
    ]);
    const window = range('2026-12-23T06:00Z', '2026-12-24T04:45Z');
    const today = await market.call(askPrices([WEST], 'day_ahead', window));
    expect(rowsOf(seriesOf(today))).toEqual([]);
    expect(gapsOf(seriesOf(today))).toEqual([
      'upstream_unavailable 2026-12-23T06:00Z..2026-12-24T04:45Z',
    ]);
  });

  // 2022-06-01, which has no page.
  const OLD_DAY = range('2022-06-01T05:00Z', '2022-06-02T05:00Z');
  const LIST = reportList([yearBook('real_time', 2022, '22', '2023-01-01T08:34:04-06:00')]);
  const SHEET = sheetRows('real_time', '2022-06-01', '2022-06-01');
  const BOOK = yearArchive({ 6: SHEET });
  const renamed = (from: string, to: string) =>
    yearArchive({ 6: SHEET.map((cells) => cells.map((text) => (text === from ? to : text))) });

  it.each<[string, string, Site]>([
    ['a page for the list', '13061', html],
    ['a list that breaks off', '13061', send(LIST.slice(0, -20))],
    ['a list of another shape', '13061', send(JSON.stringify({ Documents: [] }))],
    ['a page for the file', 'doc 22', html],
    ['a page called a file', 'doc 22', notHtml],
    ['a file that breaks off', 'doc 22', send(BOOK.slice(0, -40))],
    ['an archive without a workbook', 'doc 22', send(buildZip([]))],
    ['a workbook without months', 'doc 22', send(buildZip([{ name: 'a.xlsx', text: 'text' }]))],
    ['a renamed price column', 'doc 22', send(renamed('Settlement Point Price', 'Price'))],
    ['a date in another form', 'doc 22', send(renamed('06/01/2022', '2022-06-01'))],
    [
      'a price that is no number',
      'doc 22',
      send(renamed(String(priceOf(1, utc('2022-06-01T05:00Z'))), 'n/a')),
    ],
    [
      'a sheet for another month',
      'doc 22',
      send(yearArchive({ 6: sheetRows('real_time', '2022-07-01', '2022-07-01') })),
    ],
  ])('the workbook: a failure, for %s', async (_, name, answer) => {
    const files = { 13061: LIST, 'doc 22': BOOK };
    const market = openMarket(createErcot, NOW, spoiled(files, name, answer));
    const series = seriesOf(await market.call(askPrices([WEST], 'real_time', OLD_DAY)));
    expect(rowsOf(series)).toEqual([]);
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2022-06-01T05:00Z..2022-06-02T05:00Z']);
  });

  const START = '2026-12-24T05:00Z';
  const QUARTER = range(START, '2026-12-24T05:15Z');
  const FILE = realTimeNodeFile(utc(START));
  const nodeText = [NODE_HEADERS.real_time, ...nodeLines('real_time', utc(START)), ''].join('\r\n');
  const nodeZip = (from: string, to: string) =>
    buildZip([{ name: 'a.csv', text: nodeText.replaceAll(from, to) }]);

  it.each<[string, string, Site]>([
    ['a page for the list', '12301', html],
    ['an empty list', '12301', send(reportList([]))],
    ['a page for the file', `doc ${FILE.id}`, html],
    ['a file that breaks off', `doc ${FILE.id}`, send(nodeZip('', '').slice(0, -30))],
    ['an archive without a file', `doc ${FILE.id}`, send(buildZip([]))],
    ['a renamed price column', `doc ${FILE.id}`, send(nodeZip('SettlementPointPrice', 'Price'))],
    ['prices of another day', `doc ${FILE.id}`, send(nodeZip('12/23/2026', '12/22/2026'))],
    ['status 404', `doc ${FILE.id}`, status(404)],
  ])('a node file: a failure, for %s', async (_, name, answer) => {
    const files = { 12301: reportList([FILE]), [`doc ${FILE.id}`]: nodeZip('', '') };
    const control = openMarket(createErcot, '2026-12-24T05:30:00Z', ercot(files));
    const good = await control.call(askPrices([NODE], 'real_time', QUARTER));
    expectPrices(seriesOf(good, NODE), 'real_time', [START]);
    vi.restoreAllMocks();

    const market = openMarket(createErcot, '2026-12-24T05:30:00Z', spoiled(files, name, answer));
    const series = seriesOf(await market.call(askPrices([NODE], 'real_time', QUARTER)), NODE);
    expect(rowsOf(series)).toEqual([]);
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-24T05:00Z..2026-12-24T05:15Z']);
  });

  it('a page: a failure of its own day alone, after three tries', async () => {
    const files = pages('real_time', '2026-12-14', '2026-12-16');
    const lost = page('real_time', '2026-12-15');
    const market = openMarket(createErcot, NOW, spoiled(files, lost, status(503)));
    const window = range('2026-12-14T06:00Z', '2026-12-17T06:00Z');
    const series = seriesOf(await market.call(askPrices([WEST], 'real_time', window)));
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-15T06:00Z..2026-12-16T06:00Z']);
    expectPrices(series, 'real_time', [
      ...steps('2026-12-14T06:00Z', '2026-12-15T06:00Z', 15),
      ...steps('2026-12-16T06:00Z', '2026-12-17T06:00Z', 15),
    ]);
    expect(namesOf(market.asked()).filter((name) => name === lost)).toHaveLength(3);
  });

  it('a 429: a minute without requests', async () => {
    const market = openMarket(createErcot, NOW, status(429));
    const ask = askPrices([WEST], 'real_time', range('2026-12-14T06:00Z', '2026-12-15T06:00Z'));
    const limited = seriesOf(await market.call(ask));
    expect(market.asked()).toHaveLength(1);
    expect(limited.segments).toEqual([]);
    expect(limited.gaps).toMatchObject([{ reason: 'upstream_unavailable', retryAfterSec: 60 }]);
    market.site = ercot(pages('real_time', '2026-12-14'));
    vi.setSystemTime(utc(NOW) + 10_000);
    const early = seriesOf(await market.call(ask));
    expect(market.asked()).toEqual([]);
    expect(early.gaps).toMatchObject([{ reason: 'time_budget', retryAfterSec: 50 }]);
    // Ten seconds before the end of it, there is time to wait.
    vi.setSystemTime(utc(NOW) + 50_000);
    const late = seriesOf(await market.call(ask));
    expect(Date.now()).toBeGreaterThanOrEqual(utc(NOW) + 60_000);
    expectPrices(late, 'real_time', steps('2026-12-14T06:00Z', '2026-12-15T06:00Z', 15));
  });
});

describe('the limits of a call for ERCOT’s prices', () => {
  // Seven past days in each month, so that no workbook is read.
  const [START, END] = ['2026-11-24T06:00Z', '2026-12-08T06:00Z'];
  const dayPage: Site = (url) => {
    const [, year, month, day] = /^(\d{4})(\d{2})(\d{2})_/.exec(nameOf(url)) ?? [];
    return new Response(pricePage('real_time', `${year}-${month}-${day}`), {
      headers: { 'content-type': 'text/html' },
    });
  };
  const slow: Site = async (url, request) => delayed(18_000, await dayPage(url, request), request);

  it('stop it in time, and the next call gives exactly the rest', async () => {
    const market = openMarket(createErcot, NOW, slow);
    const first = seriesOf(await market.call(askPrices([WEST], 'real_time', range(START, END))));
    expect(Date.now() - utc(NOW)).toBeLessThanOrEqual(45_000);
    // Four pages at a time, twice.
    const stop = '2026-12-02T06:00Z';
    expectPrices(first, 'real_time', steps(START, stop, 15));
    expect(gapsOf(first)).toEqual([`time_budget ${stop}..${END}`]);
    const second = seriesOf(await market.call(askPrices([WEST], 'real_time', range(stop, END))));
    expectPrices(second, 'real_time', steps(stop, END, 15));
    expect(gapsOf(second)).toEqual([]);
  });

  it('keep it from starting on a workbook it has no time for', async () => {
    const files = {
      13061: reportList([yearBook('real_time', 2026, '26', '2026-12-20T08:35:57-06:00')]),
    };
    const market = openMarket(createErcot, NOW, ercot(files));
    const window = range('2026-10-01T05:00Z', '2026-11-01T05:00Z');
    const series = seriesOf(
      await market.call(askPrices([WEST], 'real_time', window), { remainingMs: () => 3_000 }),
    );
    expect(namesOf(market.asked())).toEqual(['13061']);
    expect(gapsOf(series)).toEqual(['time_budget 2026-10-01T05:00Z..2026-11-01T05:00Z']);
  });

  it('end a series at its share of rows, and read no further', async () => {
    const market = openMarket(createErcot, NOW, dayPage);
    const series = seriesOf(
      await market.call(askPrices([WEST], 'real_time', range(START, END)), { rowsPerSeries: 100 }),
    );
    // A day of 96, and an hour.
    const stop = '2026-11-25T07:00Z';
    expectPrices(series, 'real_time', steps(START, stop, 15));
    expect(gapsOf(series)).toEqual([`row_ceiling ${stop}..${END}`]);
    expect(market.asked()).toHaveLength(2);
  });

  it('are not in play when the caller leaves: that rejects with the caller’s reason', async () => {
    const market = openMarket(createErcot, NOW, slow);
    const { call, leave } = startCall();
    const reason = new Error('the caller left');
    const failure = rejection(market.module.prices([WEST], 'real_time', range(START, END), call));
    await vi.advanceTimersByTimeAsync(1_000);
    leave(reason);
    expect(await settle(failure)).toBe(reason);
    await vi.advanceTimersByTimeAsync(40_000);
    expect(market.asked()).toHaveLength(4);
  });
});

/* ── Demand ─────────────────────────────────────────────────────────── */

const askLoad =
  (window: Window) =>
  ({ load }: OperatorModule, call: CallScope): Promise<Series<LoadRow>> => {
    if (!load) throw new Error('The module has no demand.');
    return load(ERCO, window, call);
  };

/** The 5-minute dashboard of a day. Each value is the number of its interval, or of its hour. */
function supplyDemand(date: string, until: string): string {
  const [startMs, endMs] = [date, dateAfter(date, 1)].map((day) => dayStart(day, CENTRAL)) as [
    number,
    number,
  ];
  const data: object[] = [];
  // The list ends with the first interval of the next day.
  for (let ms = startMs; ms <= endMs; ms += FIVE_MIN_MS) {
    const demand = 10_000 + (ms - startMs) / FIVE_MIN_MS;
    data.push({
      demand,
      forecast: ms > utc(until) ? 1 : 0,
      timestamp: dashboardTime(ms),
      epoch: ms,
    });
  }
  const forecast: object[] = [];
  for (let ms = endMs; ms < dayStart(dateAfter(date, 7), CENTRAL); ms += HOUR_MS) {
    forecast.push({ forecastedDemand: 20_000 + (ms - endMs) / HOUR_MS, epoch: ms + HOUR_MS });
  }
  return JSON.stringify({ lastUpdated: dashboardTime(utc(until)), data, forecast });
}

/** The hourly dashboard, from the day before a date to the day after it, counted from its start. */
function systemDemand(date: string, until: string): string {
  const firstMs = dayStart(dateAfter(date, -1), CENTRAL);
  const day = (offset: number) => ({
    data: dayStarts(dateAfter(date, offset), 'day_ahead').map((ms) => {
      const hour = (ms - firstMs) / HOUR_MS;
      return {
        currentLoadForecast: 50_000 + hour,
        dayAheadForecast: 60_000 + hour,
        ...(ms + HOUR_MS <= utc(until) && { systemLoad: 40_000 + hour }),
        epoch: ms + HOUR_MS,
      };
    }),
  });
  return JSON.stringify({
    lastUpdated: dashboardTime(utc(until)),
    previousDay: day(-1),
    currentDay: day(0),
    nextDay: day(1),
  });
}

describe('ERCOT’s demand', () => {
  const files = {
    'supply-demand': supplyDemand('2026-12-23', '2026-12-24T04:50Z'),
    'system-wide-demand': systemDemand('2026-12-23', '2026-12-24T04:15Z'),
  };

  it('has its 5-minute labels as starts and its hours as ends', async () => {
    // The first rows, and a few more, of the dashboards saved at 22:50 on 2026-12-23.
    const market = openMarket(
      createErcot,
      NOW,
      ercot({
        'system-wide-demand': JSON.stringify({
          lastUpdated: '2026-12-23 22:15:03-0600',
          previousDay: {
            data: [
              {
                hourEnding: 1,
                currentLoadForecast: 46_481.2485,
                dayAheadForecast: 45_884.0702,
                systemLoad: 46_468.64,
                timestamp: '2026-12-22 01:00:00-0600',
                epoch: 1_797_922_800_000,
              },
            ],
          },
          currentDay: {
            data: [
              {
                hourEnding: 1,
                currentLoadForecast: 47_073.3706,
                dayAheadForecast: 46_616.9501,
                systemLoad: 47_906.44,
                timestamp: '2026-12-23 01:00:00-0600',
                epoch: 1_798_009_200_000,
              },
            ],
          },
          nextDay: {
            data: [
              {
                hourEnding: 1,
                currentLoadForecast: 56_560.0399,
                dayAheadForecast: 56_319.1301,
                timestamp: '2026-12-24 01:00:00-0600',
                epoch: 1_798_095_600_000,
              },
            ],
          },
        }),
        'supply-demand': JSON.stringify({
          lastUpdated: '2026-12-23 22:50:00-0600',
          data: [
            {
              demand: 48_428,
              forecast: 0,
              timestamp: '2026-12-23 00:00:00-0600',
              epoch: 1_798_005_600_000,
            },
            {
              demand: 59_056,
              forecast: 0,
              timestamp: '2026-12-23 22:50:00-0600',
              epoch: 1_798_087_800_000,
            },
            {
              demand: 59_163,
              forecast: 1,
              timestamp: '2026-12-23 22:55:00-0600',
              epoch: 1_798_088_100_000,
            },
            {
              demand: 57_878,
              forecast: 1,
              timestamp: '2026-12-24 00:00:00-0600',
              epoch: 1_798_092_000_000,
            },
          ],
          forecast: [
            {
              deliveryDateHrBegin: '2026-12-29 23:00:00',
              forecastedDemand: 52_021,
              timestamp: '2026-12-30 00:00:00-0600',
              epoch: 1_798_610_400_000,
            },
          ],
        }),
      }),
    );
    const series = await market.call(askLoad(range('2026-12-22T06:00Z', '2026-12-30T06:00Z')));
    expect(rowsOf(series)).toEqual([
      {
        startMs: utc('2026-12-22T06:00Z'),
        lengthSec: 3600,
        demandMw: 46_468.64,
        dayAheadForecastMw: 45_884.0702,
        latestForecastMw: 46_481.2485,
      },
      {
        startMs: utc('2026-12-23T06:00Z'),
        lengthSec: 300,
        demandMw: 48_428,
        dayAheadForecastMw: 46_616.9501,
        latestForecastMw: 47_073.3706,
      },
      { startMs: utc('2026-12-24T04:50Z'), lengthSec: 300, demandMw: 59_056 },
      { startMs: utc('2026-12-24T04:55Z'), lengthSec: 300, latestForecastMw: 59_163 },
      {
        startMs: utc('2026-12-24T06:00Z'),
        lengthSec: 3600,
        dayAheadForecastMw: 56_319.1301,
        latestForecastMw: 56_560.0399,
      },
      { startMs: utc('2026-12-30T05:00Z'), lengthSec: 3600, latestForecastMw: 52_021 },
    ]);
  });

  it('is hourly yesterday, in 5 minutes today, and a forecast for six days', async () => {
    const market = openMarket(createErcot, NOW, ercot(files));
    const series = await market.call(askLoad(range('2026-12-20T06:00Z', '2026-12-31T06:00Z')));
    expect(namesOf(market.asked()).toSorted()).toEqual([
      'supply-demand.json',
      'system-wide-demand.json',
    ]);
    const [yesterday, today, ahead, ...more] = series.segments;
    expect(more).toEqual([]);
    expect(yesterday?.rows.map(({ demandMw }) => demandMw)).toEqual(
      Array.from({ length: 24 }, (_, hour) => 40_000 + hour),
    );
    expect(startsOf(yesterday?.rows ?? [])).toEqual(
      steps('2026-12-22T06:00Z', '2026-12-23T06:00Z', 60),
    );

    expect(startsOf(today?.rows ?? [])).toEqual(steps('2026-12-23T06:00Z', '2026-12-24T06:00Z', 5));
    // Measured through 22:50, which is the 275th interval.
    expect(today?.rows.slice(273, 277)).toEqual([
      {
        startMs: utc('2026-12-24T04:45Z'),
        lengthSec: 300,
        demandMw: 10_273,
        dayAheadForecastMw: 60_046,
        latestForecastMw: 50_046,
      },
      {
        startMs: utc('2026-12-24T04:50Z'),
        lengthSec: 300,
        demandMw: 10_274,
        dayAheadForecastMw: 60_046,
        latestForecastMw: 50_046,
      },
      // The dashboard's own projection comes before the hour's.
      {
        startMs: utc('2026-12-24T04:55Z'),
        lengthSec: 300,
        dayAheadForecastMw: 60_046,
        latestForecastMw: 10_275,
      },
      {
        startMs: utc('2026-12-24T05:00Z'),
        lengthSec: 300,
        dayAheadForecastMw: 60_047,
        latestForecastMw: 10_276,
      },
    ]);

    expect(startsOf(ahead?.rows ?? [])).toEqual(
      steps('2026-12-24T06:00Z', '2026-12-30T06:00Z', 60),
    );
    // Tomorrow is on both, and only the hourly one has its day-ahead forecast.
    expect(ahead?.rows.slice(23, 25)).toEqual([
      {
        startMs: utc('2026-12-25T05:00Z'),
        lengthSec: 3600,
        dayAheadForecastMw: 60_071,
        latestForecastMw: 50_071,
      },
      { startMs: utc('2026-12-25T06:00Z'), lengthSec: 3600, latestForecastMw: 20_024 },
    ]);
    expect(gapsOf(series)).toEqual([
      'before_history 2026-12-20T06:00Z..2026-12-22T06:00Z',
      'not_published_yet 2026-12-30T06:00Z..2026-12-31T06:00Z',
    ]);
    expect(basesOf(series)).toEqual([
      ['all: telemetry'],
      ['demand: telemetry', 'forecast: forecast'],
      ['hours through tomorrow: forecast', 'hours after tomorrow: forecast'],
    ]);
  });

  it('is called a forecast where a window holds nothing else', async () => {
    const market = openMarket(createErcot, NOW, ercot(files));
    const basesIn = async (start: string, end: string) =>
      basesOf(await market.call(askLoad(range(start, end))));
    expect(await basesIn('2026-12-24T05:00Z', '2026-12-24T06:00Z')).toEqual([
      ['latest forecast: forecast', 'day-ahead forecast: forecast'],
    ]);
    expect(await basesIn('2026-12-24T06:00Z', '2026-12-25T06:00Z')).toEqual([['all: forecast']]);
    expect(await basesIn('2026-12-26T06:00Z', '2026-12-27T06:00Z')).toEqual([['all: forecast']]);
  });

  it('is now the newest measured value, with that hour’s forecasts', async () => {
    const market = openMarket(createErcot, NOW, ercot(files));
    const series = await market.call(askLoad(LATEST));
    expect(rowsOf(series)).toEqual([
      {
        startMs: utc('2026-12-24T04:50Z'),
        lengthSec: 300,
        demandMw: 10_274,
        dayAheadForecastMw: 60_046,
        latestForecastMw: 50_046,
      },
    ]);
    expect(gapsOf(series)).toEqual([]);
  });

  it('that trails by minutes is no gap, and by hours is one', async () => {
    const window = range('2026-12-23T06:00Z', '2026-12-24T06:00Z');
    const read = async (at: string, until: string) => {
      const site = ercot({ ...files, 'supply-demand': supplyDemand('2026-12-23', until) });
      return gapsOf(await openMarket(createErcot, at, site).call(askLoad(window)));
    };
    expect(await read('2026-12-24T05:03:00Z', '2026-12-24T04:50Z')).toEqual([]);
    vi.restoreAllMocks();
    // Its last value is for 02:55 to 03:00.
    expect(await read('2026-12-24T05:03:00Z', '2026-12-24T02:55Z')).toEqual([
      'not_published_yet 2026-12-24T03:00Z..2026-12-24T05:00Z',
    ]);
  });

  it('retains the hourly forecast where the five-minute dashboard skips a past hour', async () => {
    const start = '2026-12-23T08:00Z';
    const end = '2026-12-23T09:00Z';
    const samples = JSON.parse(files['supply-demand']);
    samples.data = samples.data.filter(
      ({ epoch }: { epoch: number }) => epoch < utc(start) || epoch >= utc(end),
    );
    const site = ercot({ ...files, 'supply-demand': JSON.stringify(samples) });
    const series = await openMarket(createErcot, NOW, site).call(askLoad(range(start, end)));
    expect(gapsOf(series)).toEqual([`missing_upstream ${start}..${end}`]);
    expect(rowsOf(series)).toEqual([
      {
        startMs: utc(start),
        lengthSec: 3600,
        dayAheadForecastMw: 60_026,
        latestForecastMw: 50_026,
      },
    ]);
  });

  it('needs one dashboard for yesterday alone', async () => {
    const market = openMarket(createErcot, NOW, ercot(files));
    const series = await market.call(askLoad(range('2026-12-22T06:00Z', '2026-12-23T06:00Z')));
    expect(namesOf(market.asked())).toEqual(['system-wide-demand.json']);
    expect(rowsOf(series)).toHaveLength(24);
    expect(gapsOf(series)).toEqual([]);
  });

  it.each([
    ['2026-11-01', '2026-11-01T05:00Z', '2026-11-02T06:00Z', 300],
    ['2026-03-08', '2026-03-08T06:00Z', '2026-03-09T05:00Z', 276],
  ])('has every interval of %s, as today and as yesterday', async (date, start, end, count) => {
    const until = isoMinute(utc(end) - 10 * MINUTE_MS);
    const site = (day: string, to: string) =>
      ercot({
        'supply-demand': supplyDemand(day, to),
        'system-wide-demand': systemDemand(day, to),
      });
    const market = openMarket(createErcot, isoMinute(utc(end) - MINUTE_MS), site(date, until));
    const today = rowsOf(await market.call(askLoad(range(start, end))));
    expect(startsOf(today)).toEqual(steps(start, end, 5));
    expect(today.map(({ demandMw, latestForecastMw }) => demandMw ?? latestForecastMw)).toEqual(
      Array.from({ length: count }, (_, index) => 10_000 + index),
    );

    const later = isoMinute(utc(end) + 12 * HOUR_MS);
    vi.setSystemTime(utc(later));
    market.site = site(dateAfter(date, 1), later);
    const yesterday = rowsOf(await market.call(askLoad(range(start, end))));
    expect(startsOf(yesterday)).toEqual(steps(start, end, 60));
    expect(yesterday.map(({ demandMw }) => demandMw)).toEqual(
      Array.from({ length: count / 12 }, (_, hour) => 40_000 + hour),
    );
  });

  const WEEK = range('2026-12-22T06:00Z', '2026-12-30T06:00Z');
  /** Ways for a dashboard to fail. */
  const failures = (text: string): [string, Site][] => [
    ['status 403', status(403)],
    ['a maintenance page', html],
    ['a page called JSON', notHtml],
    ['nothing', send('')],
    ['a reply that breaks off', send(text.slice(0, -50))],
    ['no list of values', send(text.replaceAll('"data"', '"rows"').replaceAll('"epoch"', '"at"'))],
  ];

  it.each(failures(files['supply-demand']))(
    'is the hourly dashboard’s alone while the other gives %s',
    async (_, answer) => {
      const market = openMarket(createErcot, NOW, spoiled(files, 'supply-demand', answer));
      const series = await market.call(askLoad(WEEK));
      expect(startsOf(rowsOf(series))).toEqual(steps('2026-12-22T06:00Z', '2026-12-25T06:00Z', 60));
      expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-25T06:00Z..2026-12-30T06:00Z']);
    },
  );

  it.each(failures(files['system-wide-demand']))(
    'has a gap for yesterday while the hourly dashboard gives %s',
    async (_, answer) => {
      const market = openMarket(createErcot, NOW, spoiled(files, 'system-wide-demand', answer));
      const series = await market.call(askLoad(WEEK));
      const [today, ahead] = series.segments;
      expect(startsOf(today?.rows ?? [])).toEqual(
        steps('2026-12-23T06:00Z', '2026-12-24T06:00Z', 5),
      );
      expect(today?.rows[0]).toEqual({
        startMs: utc('2026-12-23T06:00Z'),
        lengthSec: 300,
        demandMw: 10_000,
      });
      expect(startsOf(ahead?.rows ?? [])).toEqual(
        steps('2026-12-24T06:00Z', '2026-12-30T06:00Z', 60),
      );
      expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-22T06:00Z..2026-12-23T06:00Z']);
    },
  );

  it('is a failure when both fail, now and over a window', async () => {
    const market = openMarket(createErcot, NOW, status(403));
    const newest = await market.call(askLoad(LATEST));
    expect(rowsOf(newest)).toEqual([]);
    expect(gapsOf(newest)).toEqual(['upstream_unavailable 2026-12-24T04:55Z..2026-12-24T05:00Z']);
    const series = await market.call(askLoad(WEEK));
    expect(rowsOf(series)).toEqual([]);
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-22T06:00Z..2026-12-30T06:00Z']);
  });

  it.each([
    ['supply-demand', '2026-12-25T06:00Z', 72],
    // Yesterday comes first, so what was read of today isn't returned either.
    ['system-wide-demand', '2026-12-22T06:00Z', 0],
  ])('stops at the first hour it lacks while %s is slow', async (slow, stop, count) => {
    const market = openMarket(
      createErcot,
      NOW,
      spoiled(files, slow, (_, request) => delayed(15_000, new Response('{}'), request)),
    );
    const [start, end] = ['2026-12-22T06:00Z', '2026-12-31T06:00Z'];
    const deadlineMs = utc(NOW) + 10_000;
    const series = await market.call(askLoad(range(start, end)), {
      deadlineMs,
      remainingMs: () => Math.max(0, deadlineMs - Date.now()),
      signal: AbortSignal.timeout(10_000),
    });
    // The gap reaches the end of the window, past what ERCOT publishes.
    expect(gapsOf(series)).toEqual([`time_budget ${stop}..${end}`]);
    expect(startsOf(rowsOf(series))).toEqual(steps(start, stop, 60));
    expect(rowsOf(series)).toHaveLength(count);
  });

  it('stops where time runs out, and rejects when the caller leaves', async () => {
    const silent: Site = (_, request) => delayed(60_000, new Response('{}'), request);
    const market = openMarket(createErcot, NOW, silent);
    vi.setSystemTime(utc(NOW));
    const late = await market.call(askLoad(WEEK), { remainingMs: () => 500 });
    expect(market.asked()).toEqual([]);
    expect(gapsOf(late)).toEqual(['time_budget 2026-12-22T06:00Z..2026-12-30T06:00Z']);

    const { call, leave } = startCall();
    const reason = new Error('the caller left');
    const failure = rejection(askLoad(WEEK)(market.module, call));
    await vi.advanceTimersByTimeAsync(1_000);
    leave(reason);
    expect(await settle(failure)).toBe(reason);
  });
});

/* ── Generation ─────────────────────────────────────────────────────── */

const askGeneration =
  (window: Window) =>
  ({ generation }: OperatorModule, call: CallScope): Promise<Series<GenerationRow>> => {
    if (!generation) throw new Error('The module has no generation.');
    return generation(ERCO, window, call);
  };

/** The fuel dashboard over a span. Wind is the number of the interval. */
function fuelMix(start: string, end: string): string {
  const data: Record<string, Record<string, object>> = {};
  for (const [index, text] of steps(start, end, 5).entries()) {
    const time = dashboardTime(utc(text));
    data[time.slice(0, 10)] ??= {};
    Object.assign(data[time.slice(0, 10)] ?? {}, { [time]: { Wind: { gen: index } } });
  }
  return JSON.stringify({ lastUpdated: dashboardTime(utc(end)), data });
}

describe('ERCOT’s generation', () => {
  it('has its labels as starts, and storage once', async () => {
    // The first intervals of the two days saved at 22:51 on 2026-12-23, rounded.
    const market = openMarket(
      createErcot,
      NOW,
      ercot({
        'fuel-mix': JSON.stringify({
          lastUpdated: '2026-12-23 22:51:00-0600',
          data: {
            '2026-12-22': {
              '2026-12-22 00:00:00-0600': {
                'Coal and Lignite': { gen: 4_437.69 },
                Hydro: { gen: 0 },
                Nuclear: { gen: 5_112.04 },
                Other: { gen: 0 },
                'Power Storage': { gen: -778.08 },
                Solar: { gen: 0.39 },
                Wind: { gen: 27_002.6 },
                'Natural Gas': { gen: 11_436.54 },
                'Power Storage Charging': { gen: -778.08 },
                'Power Storage Discharging': { gen: 0 },
              },
            },
            '2026-12-23': {
              '2026-12-23 00:00:00-0600': { Wind: { gen: 28_751.45 }, Hydro: { gen: null } },
            },
          },
        }),
      }),
    );
    const series = await market.call(
      askGeneration(range('2026-12-22T06:00Z', '2026-12-24T06:00Z')),
    );
    expect(rowsOf(series)).toEqual([
      {
        startMs: utc('2026-12-22T06:00Z'),
        lengthSec: 300,
        mw: {
          coal: 4_437.69,
          hydro: 0,
          nuclear: 5_112.04,
          other: 0,
          battery: -778.08,
          solar: 0.39,
          wind: 27_002.6,
          natural_gas: 11_436.54,
        },
      },
      { startMs: utc('2026-12-23T06:00Z'), lengthSec: 300, mw: { wind: 28_751.45 } },
    ]);
    expect(gapsOf(series)).toEqual([
      'missing_upstream 2026-12-22T06:05Z..2026-12-23T06:00Z',
      'not_published_yet 2026-12-23T06:05Z..2026-12-24T06:00Z',
    ]);
  });

  it('is yesterday’s and today’s, and now the newest interval', async () => {
    const [from, to] = ['2026-12-22T06:00Z', '2026-12-24T04:55Z'];
    const market = openMarket(createErcot, NOW, ercot({ 'fuel-mix': fuelMix(from, to) }));
    const series = await market.call(
      askGeneration(range('2026-12-21T06:00Z', '2026-12-24T06:00Z')),
    );
    expect(startsOf(rowsOf(series))).toEqual(steps(from, to, 5));
    expect(rowsOf(series).map(({ mw }) => mw.wind)).toEqual(steps(from, to, 5).map((_, at) => at));
    expect(gapsOf(series)).toEqual([
      `before_history 2026-12-21T06:00Z..${from}`,
      `not_published_yet ${to}..2026-12-24T06:00Z`,
    ]);
    const newest = await market.call(askGeneration(LATEST));
    expect(startsOf(rowsOf(newest))).toEqual(['2026-12-24T04:50Z']);
    expect(gapsOf(newest)).toEqual([]);
  });

  it.each([
    ['2026-11-01T05:00Z', '2026-11-02T06:00Z', 300],
    ['2026-03-08T06:00Z', '2026-03-09T05:00Z', 276],
  ])('has every interval of the day from %s', async (start, end, count) => {
    const market = openMarket(createErcot, end, ercot({ 'fuel-mix': fuelMix(start, end) }));
    const series = await market.call(askGeneration(range(start, end)));
    expect(startsOf(rowsOf(series))).toEqual(steps(start, end, 5));
    // In the order of time, both passes of the repeated hour included.
    expect(rowsOf(series).map(({ mw }) => mw.wind)).toEqual(
      Array.from({ length: count }, (_, index) => index),
    );
    expect(gapsOf(series)).toEqual([]);
  });

  it('counts a new fuel as unknown, and says so in the log', async () => {
    const logged = vi.spyOn(logger, 'warning');
    const text = fuelMix('2026-12-24T04:50Z', '2026-12-24T04:55Z').replace('Wind', 'Fusion');
    const market = openMarket(createErcot, NOW, ercot({ 'fuel-mix': text }));
    const series = await market.call(askGeneration(LATEST));
    expect(rowsOf(series)).toMatchObject([{ mw: { unknown: 0 } }]);
    expect(logged).toHaveBeenCalledWith(expect.stringContaining('Fusion'), expect.anything());
  });
});

/* ── Wind and solar forecast ────────────────────────────────────────── */

const askForecast =
  (window: Window) =>
  (
    { renewableForecast }: OperatorModule,
    call: CallScope,
  ): Promise<Series<RenewableForecastRow>> => {
    if (!renewableForecast) throw new Error('The module has no forecast.');
    return renewableForecast(ERCO, window, call);
  };

describe('ERCOT’s wind and solar forecast', () => {
  // Hour 13 of the two days saved at 21:55 on 2026-12-23, and the hour in progress at 22:58.
  const SAVED = JSON.stringify({
    lastUpdated: '2026-12-23 21:55:12-0600',
    currentDay: {
      data: {
        1798052400000: {
          hourEnding: 13,
          actualWind: 20_745,
          stwpf: 23_153,
          stwpfDayAhead: 22_978,
          epoch: 1_798_052_400_000,
          stppf: 22_830,
          stppfDayAhead: 25_090,
        },
        1798088400000: { hourEnding: 23, stwpf: 12_000, epoch: 1_798_088_400_000, stppf: null },
      },
    },
    nextDay: {
      data: {
        1798138800000: {
          hourEnding: 13,
          actualWind: null,
          stwpf: 11_103,
          stwpfDayAhead: 10_192,
          epoch: 1_798_138_800_000,
          stppf: 26_205,
          stppfDayAhead: 26_596,
        },
      },
    },
  });

  it('has the day-ahead and the latest one for each hour, stamped with its end', async () => {
    const market = openMarket(createErcot, NOW, ercot({ 'combine-wind-solar': SAVED }));
    const series = await market.call(askForecast(range('2026-12-23T18:00Z', '2026-12-25T06:00Z')));
    const [today, now, tomorrow] = ['2026-12-23T18:00Z', '2026-12-24T04:00Z', '2026-12-24T18:00Z'];
    expect(rowsOf(series)).toEqual([
      {
        startMs: utc(today),
        lengthSec: 3600,
        forecast: 'day_ahead',
        solarMw: 25_090,
        windMw: 22_978,
      },
      { startMs: utc(today), lengthSec: 3600, forecast: 'latest', solarMw: 22_830, windMw: 23_153 },
      { startMs: utc(now), lengthSec: 3600, forecast: 'latest', windMw: 12_000 },
      {
        startMs: utc(tomorrow),
        lengthSec: 3600,
        forecast: 'day_ahead',
        solarMw: 26_596,
        windMw: 10_192,
      },
      {
        startMs: utc(tomorrow),
        lengthSec: 3600,
        forecast: 'latest',
        solarMw: 26_205,
        windMw: 11_103,
      },
    ]);
    expect(gapsOf(series)).toEqual([
      'missing_upstream 2026-12-23T19:00Z..2026-12-24T04:00Z',
      'missing_upstream 2026-12-24T05:00Z..2026-12-24T18:00Z',
      'not_published_yet 2026-12-24T19:00Z..2026-12-25T06:00Z',
    ]);

    const newest = await market.call(askForecast(LATEST));
    expect(rowsOf(newest)).toMatchObject([
      { startMs: utc(now), forecast: 'latest', windMw: 12_000 },
    ]);
  });
});

/* ── Dashboards that say something else ─────────────────────────────── */

describe('the dashboards for fuel and for wind and solar', () => {
  const DAY = range('2026-12-23T06:00Z', '2026-12-24T03:00Z');
  const FUEL = fuelMix('2026-12-22T06:00Z', '2026-12-24T04:55Z');
  const FORECAST = JSON.stringify({
    lastUpdated: '2026-12-23 21:55:12-0600',
    currentDay: {
      data: Object.fromEntries(
        dayStarts('2026-12-23', 'day_ahead').map((ms) => [
          ms + HOUR_MS,
          { epoch: ms + HOUR_MS, stwpf: 1, stppf: 2, stwpfDayAhead: 3, stppfDayAhead: 4 },
        ]),
      ),
    },
    nextDay: null,
  });
  const failures = (name: string, text: string): [string, string, Site][] => [
    [name, 'a maintenance page', html],
    [name, 'a page called JSON', notHtml],
    [name, 'nothing', send('')],
    [name, 'a reply that breaks off', send(text.slice(0, -50))],
    [name, 'no list of values', send(text.replace('"data"', '"rows"'))],
  ];

  const read = async (name: string, answer: Site) => {
    const market = openMarket(createErcot, NOW, answer);
    const series: Series<Interval> =
      name === 'fuel-mix'
        ? await market.call(askGeneration(DAY))
        : await market.call(askForecast(DAY));
    return { gaps: gapsOf(series), rows: rowsOf(series) };
  };

  it.each([
    ['fuel-mix', FUEL, 252],
    ['combine-wind-solar', FORECAST, 42],
  ])('%s is read as it is', async (name, text, count) => {
    const { gaps, rows } = await read(name, ercot({ [name]: text }));
    expect(rows).toHaveLength(count);
    expect(gaps).toEqual([]);
  });

  it.each([...failures('fuel-mix', FUEL), ...failures('combine-wind-solar', FORECAST)])(
    '%s: %s is a failure',
    async (name, _, answer) => {
      expect(await read(name, answer)).toEqual({
        gaps: ['upstream_unavailable 2026-12-23T06:00Z..2026-12-24T03:00Z'],
        rows: [],
      });
    },
  );
});

describe('a dashboard whose values have another name', () => {
  // What a renamed column is in a file: the source changed, and hasn't lost its data.
  const DAY = range('2026-12-23T06:00Z', '2026-12-24T03:00Z');
  const FAILED = ['upstream_unavailable 2026-12-23T06:00Z..2026-12-24T03:00Z'];

  it('is a failure, for prices', async () => {
    const text = systemPrices('2026-12-23', '2026-12-24T04:45Z');
    const other = text.replaceAll('lzWest', 'westZone').replaceAll('hbNorth', 'northHub');
    const market = openMarket(createErcot, NOW, ercot({ 'system-wide-prices': other }));
    const series = seriesOf(await market.call(askPrices([WEST], 'real_time', DAY)));
    expect(gapsOf(series)).toEqual(FAILED);
  });

  it('is a failure, for the mix of fuels', async () => {
    const text = fuelMix('2026-12-22T06:00Z', '2026-12-24T04:55Z').replaceAll('"gen"', '"mw"');
    const market = openMarket(createErcot, NOW, ercot({ 'fuel-mix': text }));
    expect(gapsOf(await market.call(askGeneration(DAY)))).toEqual(FAILED);
  });

  it('is a failure, for yesterday’s demand', async () => {
    const until = '2026-12-24T04:15Z';
    const text = systemDemand('2026-12-23', until).replaceAll('"systemLoad"', '"load"');
    const market = openMarket(createErcot, NOW, ercot({ 'system-wide-demand': text }));
    const yesterday = range('2026-12-22T06:00Z', '2026-12-23T06:00Z');
    expect(gapsOf(await market.call(askLoad(yesterday)))).toEqual([
      'upstream_unavailable 2026-12-22T06:00Z..2026-12-23T06:00Z',
    ]);
  });

  it('leaves today’s demand to the hourly dashboard', async () => {
    const text = supplyDemand('2026-12-23', '2026-12-24T04:50Z').replaceAll('"demand"', '"load"');
    const market = openMarket(
      createErcot,
      NOW,
      ercot({
        'supply-demand': text,
        'system-wide-demand': systemDemand('2026-12-23', '2026-12-24T04:15Z'),
      }),
    );
    const series = await market.call(askLoad(DAY));
    expect(gapsOf(series)).toEqual([]);
    expect(startsOf(rowsOf(series))).toEqual(steps('2026-12-23T06:00Z', '2026-12-24T03:00Z', 60));
  });
});

/* ── Conditions, locations, and the region ──────────────────────────── */

describe('ERCOT’s grid conditions', () => {
  const askStatus = ({ status: read }: OperatorModule, call: CallScope) => {
    if (!read) throw new Error('The module has no status.');
    return read(call);
  };
  const condition = (values: object) =>
    ercot({
      'daily-prc': JSON.stringify({
        lastUpdated: '2026-12-23 22:56:44-0600',
        current_condition: values,
      }),
    });

  it('are the condition, its note, its level, and its time', async () => {
    const market = openMarket(
      createErcot,
      NOW,
      condition({
        condition_note: 'There is enough power for current demand.',
        eea_level: 0,
        state: 'normal',
        title: 'Normal Conditions',
        datetime: 1_798_088_204,
      }),
    );
    expect(await market.call(askStatus)).toEqual({
      asOfMs: Date.parse('2026-12-24T04:56:44Z'),
      condition: 'Normal Conditions: There is enough power for current demand.',
      emergencyLevel: 0,
      source: {
        source: 'ERCOT',
        report: 'Grid conditions',
        url: 'https://www.ercot.com/api/1/services/read/dashboards/daily-prc.json',
        publishedAtMs: Date.parse('2026-12-24T04:56:44Z'),
        retrievedAtMs: utc(NOW),
      },
    });
  });

  it('are without a level or a note that ERCOT leaves blank', async () => {
    const values = {
      condition_note: null,
      eea_level: null,
      title: 'Watch',
      datetime: 1_798_088_204,
    };
    const market = openMarket(createErcot, NOW, condition(values));
    const found = await market.call(askStatus);
    expect(found.condition).toBe('Watch');
    expect(found).not.toHaveProperty('emergencyLevel');
  });
});

describe('ERCOT’s settlement points', () => {
  // A few rows of the saved list.
  const LISTS: Record<string, string> = {
    CCP_Resource_Names: 'CCP_NAME,LOGICALREOURCENODENAME\nAMOCOOIL_CC1,AMOCOOIL_CC1\n',
    Hub_Name_AND_DC_Ties: 'NAME\nDC_E\nHB_NORTH\n',
    NOIE_Mapping:
      'PHYSICAL_LOAD,NOIE,VOLTAGE_NAME,SUBSTATION,ELECTRICAL_BUS\nAMD_T1X,LZ_AEN,138,ADVANCE,AMDX\n',
    Resource_Node_to_Unit: 'RESOURCE_NODE,UNIT_SUBSTATION,UNIT_NAME\nNOT_READ,X,UNIT1\n',
    Settlement_Points:
      'ELECTRICAL_BUS,NODE_NAME,PSSE_BUS_NAME,VOLTAGE_LEVEL,SUBSTATION,SETTLEMENT_LOAD_ZONE,RESOURCE_NODE,HUB_BUS_NAME,HUB,PSSE_BUS_NUMBER\n0001,0001,L_BUCKRA8_1Y,138,BUBORA,LZ_SOUTH,,,,7103\n0002,0002,X,138,Y,LZ_SOUTH,7RNCHSLR_ALL,,,7104\n',
  };
  const archive = (lists: Record<string, string>) =>
    buildZip(
      Object.entries(lists).map(([name, text]) => ({
        name: `SP_List_EB_Mapping/${name}_12032026_151409.csv`,
        text,
      })),
    );
  const model = (id: string, effective: string, published: string): Listed => ({
    id,
    published,
    name: `RPT.00010008.0000000000000000.0.0.CIM_Dec_ML_1_${effective}_SP_List_and_EB_Mapping.zip`,
  });
  const files = {
    10008: reportList([
      model('3', '01052027', '2026-12-16T00:02:36-06:00'),
      model('2', '12152026', '2026-12-09T00:04:10-06:00'),
      model('1', '12082026', '2026-12-02T00:23:33-06:00'),
    ]),
    'doc 2': archive(LISTS),
  };
  const askLocations = (module: OperatorModule, call: CallScope) => module.locations(call);

  it('are those of the network model in effect, not of the one to come', async () => {
    const market = openMarket(createErcot, NOW, ercot(files));
    const found = await market.call(askLocations);
    expect(namesOf(market.asked())).toEqual(['10008', 'doc 2']);
    expect(Object.fromEntries(found.map(({ id, type }) => [id, type]))).toEqual({
      '7RNCHSLR_ALL': 'node',
      AMOCOOIL_CC1: 'node',
      DC_E: 'interface',
      HB_NORTH: 'hub',
      LZ_AEN: 'load_zone',
      LZ_SOUTH: 'load_zone',
    });
    expect(found).toHaveLength(6);
    expect(found[0]).toMatchObject({ market: 'ERCOT', marketTypes: ['real_time', 'day_ahead'] });
    // The points are held for a day, and the list of files for a minute.
    vi.setSystemTime(utc(NOW) + HOUR_MS);
    await market.call(askLocations);
    expect(namesOf(market.asked())).toEqual(['10008']);
  });

  it.each<[string, Files]>([
    ['no list', { 10008: reportList([]) }],
    ['a file less', { ...files, 'doc 2': archive({ ...LISTS, NOIE_Mapping: '' }).slice(0, -30) }],
    [
      'no file of settlement points',
      { ...files, 'doc 2': archive({ Hub_Name_AND_DC_Ties: LISTS.Hub_Name_AND_DC_Ties ?? '' }) },
    ],
    [
      'a renamed column',
      { ...files, 'doc 2': archive({ ...LISTS, Hub_Name_AND_DC_Ties: 'HUB\nHB_NORTH\n' }) },
    ],
  ])('fail with %s', async (_, spoiled) => {
    const market = openMarket(createErcot, NOW, ercot(spoiled));
    expect(await rejection(market.call(askLocations))).toMatchObject({
      code: JsonRpcErrorCode.SerializationError,
    });
  });
});

describe('ERCOT’s region', () => {
  it('is covered from yesterday, to today for fuel and six days on for demand', () => {
    const { module } = openMarket(createErcot, NOW, status(404));
    const startMs = utc('2026-12-22T06:00Z');
    expect(module.coverage('generation', ERCO, utc(NOW))).toEqual({
      startMs,
      endMs: utc('2026-12-24T06:00Z'),
    });
    expect(module.coverage('load', ERCO, utc(NOW))).toEqual({
      startMs,
      endMs: utc('2026-12-30T06:00Z'),
    });
    expect(module.coverage('load', { authority: 'CISO', key: 'CISO' }, utc(NOW))).toBeUndefined();
  });

  it('is the only one with feeds', () => {
    const { module } = openMarket(createErcot, NOW, status(404));
    const { call } = startCall();
    const other = { authority: 'ERCO', key: 'ERCO:WEST', subRegion: 'WEST' };
    for (const read of [module.load, module.generation, module.renewableForecast]) {
      expect(() => read?.(other, LATEST, call)).toThrow('ERCOT has no feed for ERCO:WEST.');
    }
  });
});
