/**
 * @fileoverview What CAISO, ERCOT, and NYISO files become when the source sends something else in their
 * place: a page, an empty body, other columns, another day, or a file that breaks off. None of it may
 * come out as a price or a load, or as word that the source has no data.
 * @module tests/services/operators/spoiled-files
 */

import { describe, expect, it } from 'vitest';
import type { CallScope, Interval, OperatorModule, Series } from '@/services/grid/types.js';
import { createCaiso } from '@/services/operators/caiso.js';
import { createErcot } from '@/services/operators/ercot.js';
import { createNyiso } from '@/services/operators/nyiso.js';
import { restoreClockAfterEach } from '../../helpers/clock.js';
import { gapsOf, openMarket, range, rowsOf } from '../../helpers/market.js';
import { buildZip } from '../../helpers/zip.js';

restoreClockAfterEach();

const CISO = { authority: 'CISO', key: 'CISO' };
const NYIS = { authority: 'NYIS', key: 'NYIS' };

interface Feed {
  ask(module: OperatorModule, call: CallScope): Promise<Series<Interval> | undefined>;
  create: Parameters<typeof openMarket>[0];
  /** The file up to the middle of the number asked about, where the source would end it later. */
  cutAfter?: string;
  /** A header and one interval, as the source wrote them. */
  file: string;
  /** Text of the header, and what it is renamed to. */
  header: [from: string, to: string];
  /** Part of the file's address. */
  name: string;
  /** The only row, without its times. */
  row: object;
  type: string;
  window: [start: string, end: string];
}

const cell = (text: string) => `\t\t<td class='labelClassCenter'>${text}</td>\n`;
const head = (text: string) => `\t<th class='headerValueClass'>${text}</th>\n`;

const FEEDS: Record<string, Feed> = {
  // Rows of 2026-12-05.
  'CAISO demand': {
    create: createCaiso,
    name: 'history/20261205/demand.csv',
    type: 'text/csv',
    file: 'Time,Day ahead forecast,Hour ahead forecast,Current demand,Demand response\r\n00:05,22872,23413,23328,\r\n',
    cutAfter: '22872,23413,233',
    header: ['Current demand', 'Demand now'],
    window: ['2026-12-05T08:00Z', '2026-12-05T08:05Z'],
    row: { demandMw: 23_328, dayAheadForecastMw: 22_872, latestForecastMw: 23_413 },
    ask: (module, call) =>
      module.load?.(CISO, range('2026-12-05T08:00Z', '2026-12-05T08:05Z'), call) ??
      Promise.resolve(undefined),
  },
  // The first quarter-hour of 2026-11-01, one of the page's fifteen points.
  'ERCOT price page': {
    create: createErcot,
    name: '20261101_real_time_spp.html',
    type: 'text/html',
    file: `<table class='tableStyle'>\n\t<tr>\n${head('Oper Day')}${head('Interval Ending')}${head('HB_HOUSTON')}\t</tr>\n\t<tr>\n${cell('11/01/2026')}${cell('0015')}${cell('48.18')}\t</tr>\n</table>`,
    cutAfter: '48.',
    header: ['Interval Ending', 'Interval'],
    window: ['2026-11-01T05:00Z', '2026-11-01T05:15Z'],
    row: { price: 48.18 },
    ask: async (module, call) =>
      (
        await module.prices(
          ['HB_HOUSTON'],
          'real_time',
          range('2026-11-01T05:00Z', '2026-11-01T05:15Z'),
          call,
        )
      ).get('HB_HOUSTON'),
  },
  // The first interval of 2026-11-01.
  'NYISO real-time prices': {
    create: createNyiso,
    name: 'realtime/20261101realtime_zone.csv',
    type: 'text/csv',
    file: '"Time Stamp","Name","PTID","LBMP ($/MWHr)","Marginal Cost Losses ($/MWHr)","Marginal Cost Congestion ($/MWHr)"\r\n"11/01/2026 00:05:00","CAPITL",61757,34.79,1.59,0.00\r\n',
    cutAfter: '61757,34.',
    header: ['LBMP ($/MWHr)', 'Price'],
    window: ['2026-11-01T04:00Z', '2026-11-01T04:05Z'],
    row: { price: 34.79, loss: 1.59, congestion: 0 },
    ask: async (module, call) =>
      (
        await module.prices(
          ['CAPITL'],
          'real_time',
          range('2026-11-01T04:00Z', '2026-11-01T04:05Z'),
          call,
        )
      ).get('CAPITL'),
  },
  // The first hour of 2026-11-01.
  'NYISO day-ahead prices': {
    create: createNyiso,
    name: 'damlbmp/20261101damlbmp_zone.csv',
    type: 'text/csv',
    file: 'Time Stamp,Name,PTID,LBMP ($/MWHr),Marginal Cost Losses ($/MWHr),Marginal Cost Congestion ($/MWHr)\r\n11/01/2026 00:00,CAPITL,61757,34.77,1.62,0.00\r\n',
    cutAfter: '61757,34.',
    header: ['LBMP ($/MWHr)', 'Price'],
    window: ['2026-11-01T04:00Z', '2026-11-01T05:00Z'],
    row: { price: 34.77, loss: 1.62, congestion: 0 },
    ask: async (module, call) =>
      (
        await module.prices(
          ['CAPITL'],
          'day_ahead',
          range('2026-11-01T04:00Z', '2026-11-01T05:00Z'),
          call,
        )
      ).get('CAPITL'),
  },
  // One fuel of 2026-12-23, moved to the 1st of November.
  'NYISO fuel mix': {
    create: createNyiso,
    name: 'rtfuelmix/20261101rtfuelmix.csv',
    type: 'text/csv',
    file: 'Time Stamp,Time Zone,Fuel Category,Gen MW\r\n11/01/2026 00:05:00,EDT,Nuclear,3353.0',
    header: ['Gen MW', 'Output'],
    window: ['2026-11-01T04:00Z', '2026-11-01T04:05Z'],
    row: { mw: { nuclear: 3353 } },
    ask: (module, call) =>
      module.generation?.(NYIS, range('2026-11-01T04:00Z', '2026-11-01T04:05Z'), call) ??
      Promise.resolve(undefined),
  },
};

const EMPTY_LIST = JSON.stringify({ ListDocsByRptTypeRes: { DocumentList: [] } });

/** Reads the feed with `body` in place of its file. No other file is there. */
async function readWith({ ask, create, name }: Feed, body: string, type: string) {
  const market = openMarket(create, '2026-12-20T17:00:00Z', ({ href }) => {
    if (href.includes(name)) return new Response(body, { headers: { 'content-type': type } });
    if (href.includes('IceDocListJsonWS')) return new Response(EMPTY_LIST);
    return new Response(null, { status: 404 });
  });
  const series = await market.call(ask);
  if (!series) throw new Error('The module has no such feed.');
  return { gaps: gapsOf(series), rows: rowsOf(series) };
}

const failed = ({ window: [start, end] }: Feed) => ({
  gaps: [`upstream_unavailable ${start}..${end}`],
  rows: [],
});

const PAGE = '<!DOCTYPE html><html><body><h1>Down for maintenance</h1></body></html>';

describe.each(Object.entries(FEEDS))('%s', (_, feed) => {
  it('is read as it is', async () => {
    const { gaps, rows } = await readWith(feed, feed.file, feed.type);
    expect(gaps).toEqual([]);
    expect(rows).toMatchObject([feed.row]);
  });

  it.each(['text/html', 'text/csv'])('fails on a maintenance page sent as %s', async (type) => {
    expect(await readWith(feed, PAGE, type)).toEqual(failed(feed));
  });

  it('fails on an empty reply', async () => {
    expect(await readWith(feed, '', feed.type)).toEqual(failed(feed));
  });

  it('fails on a renamed column', async () => {
    const [from, to] = feed.header;
    expect(await readWith(feed, feed.file.replace(from, to), feed.type)).toEqual(failed(feed));
  });
});

// NYISO's fuel mix isn't here: its number comes last and the file ends without a line break, so a cut
// inside the last number leaves nothing to see.
describe.each(Object.entries(FEEDS).filter(([, { cutAfter }]) => cutAfter))('%s', (_, feed) => {
  it('gives no value from a row that breaks off inside a number', async () => {
    const { cutAfter = '', file, type } = feed;
    const cut = file.slice(0, file.lastIndexOf(cutAfter) + cutAfter.length);
    expect((await readWith(feed, cut, type)).rows).toEqual([]);
  });
});

describe.each(Object.entries(FEEDS).filter(([, { file }]) => file.includes('11/01/2026')))(
  '%s',
  (_, feed) => {
    it('fails on the file of another day', async () => {
      const other = feed.file.replaceAll('11/01/2026', '10/01/2026');
      expect(await readWith(feed, other, feed.type)).toEqual(failed(feed));
    });
  },
);

describe('a month of NYISO files that holds a day up to its evening', () => {
  // In the zip for January 2016, the file of the 28th was written at 20:35 and ends with 20:30.
  const DAY = 28;
  const early = {
    name: '20160128rtfuelmix.csv',
    date: ((2016 - 1980) << 9) | (1 << 5) | DAY,
    time: (20 << 11) | (35 << 5) | 6,
    text: 'Time Stamp,Time Zone,Fuel Category,Gen MWh\r\n01/28/2016 00:05:00,EST,Dual Fuel,2582.0\r\n',
  };

  it('gives what the day has when there is no file of its own', async () => {
    const market = openMarket(createNyiso, '2026-12-20T17:00:00Z', ({ href }) =>
      href.endsWith('20160101rtfuelmix_csv.zip')
        ? new Response(buildZip([early]))
        : new Response(null, { status: 404 }),
    );
    const window = range('2016-01-28T05:00Z', '2016-01-28T05:05Z');
    const series = await market.call((module, call) =>
      Promise.resolve(module.generation?.(NYIS, window, call)),
    );
    expect(series && rowsOf(series)).toMatchObject([{ mw: { dual_fuel: 2582 } }]);
  });
});
