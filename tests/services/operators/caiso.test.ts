/**
 * @fileoverview CAISO through its operator module, with only the network and the clock faked: prices
 * from OASIS, demand and fuel from Outlook, the wind and solar forecast, and the location list.
 * @module tests/services/operators/caiso
 */

import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import { logger } from '@cyanheads/mcp-ts-core/utils';
import { describe, expect, it, vi } from 'vitest';
import type {
  CallScope,
  GenerationRow,
  LoadRow,
  MarketType,
  OperatorModule,
  PriceRow,
  RenewableForecastRow,
  Series,
  Window,
} from '@/services/grid/types.js';
import { createCaiso } from '@/services/operators/caiso.js';
import { MINUTE_MS, restoreClockAfterEach, startCall, utc } from '../../helpers/clock.js';
import { fixtureBytes, fixtureRows, fixtureText } from '../../helpers/fixtures.js';
import { localTime, PACIFIC, two } from '../../helpers/local-time.js';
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
import { zipReply } from '../../helpers/tool-sites.js';
import { dropped, rejection, status } from '../../helpers/upstream.js';
import { buildZip } from '../../helpers/zip.js';

restoreClockAfterEach();

const CISO = { authority: 'CISO', key: 'CISO' };
const SP15 = 'TH_SP15_GEN-APND';
const NP15 = 'TH_NP15_GEN-APND';
/** A western utility outside CAISO's day-ahead market. */
const CHPD = 'ELAP_CHPD-APND';

const csvReply = (text: string): Response =>
  new Response(text, {
    headers: { 'content-type': 'text/csv', 'last-modified': 'Thu, 24 Dec 2026 06:13:44 GMT' },
  });
const PAGE = '<!DOCTYPE html><html><body><h1>Down for maintenance</h1></body></html>';

/* ── OASIS ──────────────────────────────────────────────────────────── */

const HEADERS = {
  PRC_LMP:
    'INTERVALSTARTTIME_GMT,INTERVALENDTIME_GMT,OPR_DT,OPR_HR,OPR_INTERVAL,NODE_ID_XML,NODE_ID,NODE,MARKET_RUN_ID,LMP_TYPE,XML_DATA_ITEM,PNODE_RESMRID,GRP_TYPE,POS,MW,GROUP',
  PRC_INTVL_LMP:
    'INTERVALSTARTTIME_GMT,INTERVALENDTIME_GMT,OPR_DT,OPR_HR,NODE_ID_XML,NODE_ID,NODE,MARKET_RUN_ID,LMP_TYPE,XML_DATA_ITEM,PNODE_RESMRID,GRP_TYPE,POS,VALUE,OPR_INTERVAL,GROUP',
} as const;

const PARTS = ['LMP', 'MCC', 'MCE', 'MCL', 'MGHG'] as const;
type Part = (typeof PARTS)[number];

interface Oasis {
  /** Nodes with prices, up to nine. Any other one is left out of a reply, as OASIS does. */
  nodes?: readonly string[];
  parts?: readonly Part[];
  /** Nothing from here on has been posted. */
  until: string;
}

/** What a request asks OASIS for. */
function oasisQuery({ searchParams }: URL) {
  const time = (name: string) =>
    Date.parse(
      (searchParams.get(name) ?? '').replace(
        /^(\d{4})(\d{2})(\d{2})T(\d{2}:\d{2})-0000$/,
        '$1-$2-$3T$4Z',
      ),
    );
  return {
    endMs: time('enddatetime'),
    market: searchParams.get('market_run_id'),
    nodes: searchParams.get('node')?.split(',') ?? [],
    report: searchParams.get('queryname') ?? '',
    startMs: time('startdatetime'),
  };
}

/** `PRC_LMP 2026-12-22T08:00Z..2026-12-23T08:00Z`. */
const queryText = (url: URL): string => {
  const { endMs, report, startMs } = oasisQuery(url);
  return `${report} ${isoMinute(startMs)}..${isoMinute(endMs)}`;
};

/** A price that says which node and which instant the file listed it under. */
const priceOf = (nodeNumber: number, startMs: number): number =>
  ((startMs - utc('2023-01-01T00:00Z')) / (5 * MINUTE_MS)) * 10 + nodeNumber;

/** An archive with prices for what was asked, last interval first: OASIS keeps no fixed order. */
function priceArchive(url: URL, { nodes = [SP15, NP15], parts = PARTS, until }: Oasis): Uint8Array {
  const { endMs, nodes: asked, report, startMs } = oasisQuery(url);
  const isDayAhead = report === 'PRC_LMP';
  const lengthMs = (isDayAhead ? 60 : 5) * MINUTE_MS;
  const lines: string[] = [];
  for (let ms = Math.min(endMs, utc(until)) - lengthMs; ms >= startMs; ms -= lengthMs) {
    const [start, end] = [ms, ms + lengthMs].map(
      (at) => `${new Date(at).toISOString().slice(0, 19)}-00:00`,
    );
    for (const node of asked) {
      const price = priceOf(nodes.indexOf(node) + 1, ms);
      if (!nodes.includes(node)) continue;
      const values = { LMP: price, MCC: 1.5, MCE: price - 3, MCL: -0.25, MGHG: 1.75 };
      for (const part of parts) {
        lines.push(
          isDayAhead
            ? `${start},${end},,,0,${node},${node},${node},DAM,${part},,${node},ALL_APNODES,0,${values[part]},1`
            : `${start},${end},,,${node},${node},${node},RTM,${part},,${node},ALL_APNODES,0,${values[part]},1,1`,
        );
      }
    }
  }
  if (lines.length === 0) return fixtureBytes('caiso-no-data.zip');
  const header = HEADERS[isDayAhead ? 'PRC_LMP' : 'PRC_INTVL_LMP'];
  return buildZip([{ name: 'prices_v12.csv', text: `${[header, ...lines].join('\n')}\n` }]);
}

const oasis =
  (what: Oasis): Site =>
  (url) =>
    zipReply(priceArchive(url, what));

/** An error reply, in the layout of the saved ones. */
const oasisError = (code: string, name = 'INVALID_REQUEST.xml'): Uint8Array =>
  buildZip([
    {
      name,
      text: `<?xml version="1.0" encoding="UTF-8"?>\n<m:OASISReport xmlns:m="http://www.caiso.com/soa/OASISReport_v1.xsd">\n<m:MessagePayload>\n<m:RTO>\n<m:name>CAISO</m:name>\n<m:ERROR>\n<m:ERR_CODE>${code}</m:ERR_CODE>\n<m:ERR_DESC>Something about the request</m:ERR_DESC>\n</m:ERROR>\n</m:RTO>\n</m:MessagePayload>\n</m:OASISReport>`,
    },
  ]);

const askPrices =
  (points: readonly string[], type: MarketType, window: Window) =>
  (module: OperatorModule, call: CallScope) =>
    module.prices(points, type, window, call);

function seriesOf(
  found: ReadonlyMap<string, Series<PriceRow>>,
  point: string = SP15,
): Series<PriceRow> {
  const series = found.get(point);
  if (!series) throw new Error(`No series for ${point}`);
  return series;
}

/** Checks that each row holds the price that the file lists under its own start. */
function expectPrices(series: Series<PriceRow>, nodeNumber: number, starts: readonly string[]) {
  const rows = rowsOf(series);
  expect(startsOf(rows)).toEqual(starts);
  expect(rows.map(({ price }) => price)).toEqual(
    starts.map((start) => priceOf(nodeNumber, utc(start))),
  );
}

describe('the newest price', () => {
  // The saved reply for 2026-12-22 20:00Z, eight western points.
  const NOON = '2026-12-22T20:02:00Z';

  it('is the real-time interval in progress, with the parts OASIS gives', async () => {
    const market = openMarket(createCaiso, NOON, () =>
      zipReply(fixtureBytes('caiso-realtime-20261222.zip')),
    );
    const points = ['ELAP_PGE-APND', 'ELAP_TEPC-APND', 'ELAP_NOPE-APND'];
    const found = await market.call(askPrices(points, 'real_time', LATEST));
    expect(market.asked().map(queryText)).toEqual([
      'PRC_INTVL_LMP 2026-12-22T19:30Z..2026-12-22T20:05Z',
    ]);
    expect(seriesOf(found, 'ELAP_PGE-APND')).toMatchObject({
      gaps: [],
      segments: [
        {
          basis: 'market_result',
          nativeLengthSec: 300,
          rows: [
            {
              startMs: utc('2026-12-22T20:00Z'),
              lengthSec: 300,
              price: 37.43878,
              energy: 32.68694,
              congestion: 4.75184,
              loss: 0,
              ghg: 0,
            },
          ],
        },
      ],
    });
    expect(rowsOf(seriesOf(found, 'ELAP_TEPC-APND'))).toMatchObject([
      { price: 14.5474, energy: 32.68934, congestion: -18.40018, loss: 0.25825 },
    ]);
    // It isn't in the reply.
    const absent = seriesOf(found, 'ELAP_NOPE-APND');
    expect(absent.segments).toEqual([]);
    expect(gapsOf(absent)).toEqual(['missing_upstream 2026-12-22T20:00Z..2026-12-22T20:05Z']);
  });

  it('is an earlier interval when the one in progress is not out', async () => {
    const market = openMarket(createCaiso, NOON, oasis({ until: '2026-12-22T19:50Z' }));
    const found = await market.call(askPrices([SP15], 'real_time', LATEST));
    expectPrices(seriesOf(found), 1, ['2026-12-22T19:45Z']);
  });

  it('is never one to come, should OASIS send more than it was asked for', async () => {
    const market = openMarket(createCaiso, NOON, (url, request) => {
      const longer = new URL(url);
      longer.searchParams.set('enddatetime', '20261222T20:30-0000');
      return oasis({ until: '2026-12-22T20:30Z' })(longer, request);
    });
    const found = await market.call(askPrices([SP15], 'real_time', LATEST));
    expectPrices(seriesOf(found), 1, ['2026-12-22T20:00Z']);
  });

  it('is found on the day before just after midnight', async () => {
    const market = openMarket(
      createCaiso,
      '2026-12-23T08:01:00Z',
      oasis({ until: '2026-12-23T08:00Z' }),
    );
    const found = await market.call(askPrices([SP15], 'real_time', LATEST));
    expectPrices(seriesOf(found), 1, ['2026-12-23T07:55Z']);
  });

  it('is asked for once, and again only for a point not asked for yet', async () => {
    const market = openMarket(createCaiso, NOON, oasis({ until: '2026-12-22T20:05Z' }));
    await market.call(askPrices([SP15], 'real_time', LATEST));
    await market.call(askPrices([SP15], 'real_time', LATEST));
    expect(market.asked()).toHaveLength(1);
    const both = await market.call(askPrices([SP15, NP15], 'real_time', LATEST));
    expect(market.asked().map((url) => oasisQuery(url).nodes)).toEqual([[NP15]]);
    expectPrices(seriesOf(both, SP15), 1, ['2026-12-22T20:00Z']);
    expectPrices(seriesOf(both, NP15), 2, ['2026-12-22T20:00Z']);
  });

  it('is the day-ahead hour in progress', async () => {
    const market = openMarket(createCaiso, NOON, oasis({ until: '2026-12-23T08:00Z' }));
    const found = await market.call(askPrices([SP15], 'day_ahead', LATEST));
    expect(market.asked().map(queryText)).toEqual(['PRC_LMP 2026-12-22T08:00Z..2026-12-23T08:00Z']);
    expectPrices(seriesOf(found), 1, ['2026-12-22T20:00Z']);
    expect(rowsOf(seriesOf(found))).toMatchObject([{ lengthSec: 3600 }]);
    expect(gapsOf(seriesOf(found))).toEqual([]);
  });

  it('says that the source failed, for every point', async () => {
    const market = openMarket(createCaiso, NOON, status(400));
    const found = await market.call(askPrices([SP15, NP15], 'real_time', LATEST));
    for (const point of [SP15, NP15]) {
      expect(rowsOf(seriesOf(found, point))).toEqual([]);
      expect(gapsOf(seriesOf(found, point))).toEqual([
        'upstream_unavailable 2026-12-22T20:00Z..2026-12-22T20:05Z',
      ]);
    }
  });
});

describe('prices over a window', () => {
  it('match the file for both passes of the repeated hour', async () => {
    // The Sp15 hub on 2026-11-01, as OASIS returned it on 2026-12-23.
    const market = openMarket(createCaiso, '2026-12-23T20:00:00Z', () =>
      zipReply(fixtureBytes('caiso-dayahead-20261101.zip')),
    );
    const day = range('2026-11-01T07:00Z', '2026-11-02T08:00Z');
    const series = seriesOf(await market.call(askPrices([SP15], 'day_ahead', day)));
    const rows = rowsOf(series);
    expect(startsOf(rows)).toEqual(steps('2026-11-01T07:00Z', '2026-11-02T08:00Z', 60));
    expect(rows).toHaveLength(25);
    expect(gapsOf(series)).toEqual([]);
    // 01:00 to 02:00 in daylight time, then in standard time.
    expect(rows.slice(1, 3)).toEqual([
      {
        startMs: utc('2026-11-01T08:00Z'),
        lengthSec: 3600,
        price: 48.79175,
        energy: 44.42892,
        congestion: -0.93326,
        loss: -1.28023,
        ghg: 6.57632,
      },
      {
        startMs: utc('2026-11-01T09:00Z'),
        lengthSec: 3600,
        price: 48.81756,
        energy: 45.9937,
        congestion: -0.93896,
        loss: -1.45439,
        ghg: 5.21721,
      },
    ]);
    // Added up from the file's own rows.
    expect(rows.reduce((sum, { price }) => sum + price, 0)).toBeCloseTo(1029.8659, 4);
    for (const { congestion = 0, energy = 0, ghg = 0, loss = 0, price } of rows) {
      expect(energy + congestion + loss + ghg).toBeCloseTo(price, 3);
    }
  });

  it.each([
    ['real_time', '2026-03-08T08:00Z', '2026-03-09T07:00Z', 276],
    ['real_time', '2026-11-01T07:00Z', '2026-11-02T08:00Z', 300],
    ['day_ahead', '2026-03-08T08:00Z', '2026-03-09T07:00Z', 23],
    ['day_ahead', '2026-11-01T07:00Z', '2026-11-02T08:00Z', 25],
  ] as const)('have every %s interval of the day from %s', async (type, start, end, count) => {
    const market = openMarket(createCaiso, '2026-12-20T20:00:00Z', oasis({ until: '2026-12-20' }));
    const series = seriesOf(await market.call(askPrices([SP15], type, range(start, end))));
    const starts = steps(start, end, type === 'real_time' ? 5 : 60);
    expect(starts).toHaveLength(count);
    expectPrices(series, 1, starts);
    expect(gapsOf(series)).toEqual([]);
    expect(market.asked()).toHaveLength(1);
  });

  it('go up to the interval in progress, and say when the next one is due', async () => {
    const market = openMarket(
      createCaiso,
      '2026-12-24T06:17:46Z',
      oasis({ until: '2026-12-24T06:20Z' }),
    );
    // The day before, today, and tomorrow.
    const window = range('2026-12-22T08:00Z', '2026-12-25T08:00Z');
    const series = seriesOf(await market.call(askPrices([SP15], 'real_time', window)));
    expect(market.asked().map(queryText)).toEqual([
      'PRC_INTVL_LMP 2026-12-22T08:00Z..2026-12-24T06:20Z',
    ]);
    expectPrices(series, 1, steps('2026-12-22T08:00Z', '2026-12-24T06:20Z', 5));
    expect(series.gaps).toEqual([
      {
        startMs: utc('2026-12-24T06:20Z'),
        endMs: utc('2026-12-25T08:00Z'),
        reason: 'not_published_yet',
        availableFromMs: utc('2026-12-24T06:25Z'),
      },
    ]);
  });

  it('have tomorrow’s hours once they are posted at 13:00', async () => {
    const posted = { today: '2026-12-24T08:00Z', tomorrow: '2026-12-25T08:00Z' };
    const market = openMarket(createCaiso, '2026-12-23T18:00:00Z', oasis({ until: posted.today }));
    const ask = askPrices([SP15], 'day_ahead', range('2026-12-22T08:00Z', '2026-12-26T08:00Z'));
    const before = seriesOf(await market.call(ask));
    expect(market.asked().map(queryText)).toEqual(['PRC_LMP 2026-12-22T08:00Z..2026-12-25T08:00Z']);
    expectPrices(before, 1, steps('2026-12-22T08:00Z', posted.today, 60));
    expect(before.gaps).toEqual([
      {
        startMs: utc(posted.today),
        endMs: utc('2026-12-26T08:00Z'),
        reason: 'not_published_yet',
        availableFromMs: utc('2026-12-23T21:00Z'),
      },
    ]);

    vi.setSystemTime(utc('2026-12-23T21:10Z'));
    market.site = oasis({ until: posted.tomorrow });
    const later = seriesOf(await market.call(ask));
    // The two days that were whole are still held.
    expect(market.asked().map(queryText)).toEqual(['PRC_LMP 2026-12-24T08:00Z..2026-12-25T08:00Z']);
    expectPrices(later, 1, steps('2026-12-22T08:00Z', posted.tomorrow, 60));
    // 13:00 on the day before that.
    expect(later.gaps).toMatchObject([
      { reason: 'not_published_yet', availableFromMs: utc('2026-12-24T21:00Z') },
    ]);
  });

  it('start 39 months back', async () => {
    const market = openMarket(createCaiso, '2026-12-20T20:00:00Z', oasis({ until: '2026-12-20' }));
    const window = range('2023-09-18T07:00Z', '2023-09-21T07:00Z');
    const series = seriesOf(await market.call(askPrices([SP15], 'day_ahead', window)));
    expect(market.asked().map(queryText)).toEqual(['PRC_LMP 2023-09-20T07:00Z..2023-09-21T07:00Z']);
    expectPrices(series, 1, steps('2023-09-20T07:00Z', '2023-09-21T07:00Z', 60));
    expect(gapsOf(series)).toEqual(['before_history 2023-09-18T07:00Z..2023-09-20T07:00Z']);

    const older = range('2023-09-01T07:00Z', '2023-09-02T07:00Z');
    const none = seriesOf(await market.call(askPrices([SP15], 'real_time', older)));
    expect(gapsOf(none)).toEqual(['before_history 2023-09-01T07:00Z..2023-09-02T07:00Z']);
    expect(market.asked()).toEqual([]);
  });

  it('cut the first and last hours to the window', async () => {
    const market = openMarket(createCaiso, '2026-12-20T20:00:00Z', oasis({ until: '2026-12-20' }));
    const window = range('2026-12-10T19:58Z', '2026-12-10T20:11Z');
    const series = seriesOf(await market.call(askPrices([SP15], 'real_time', window)));
    expectPrices(series, 1, steps('2026-12-10T19:55Z', '2026-12-10T20:15Z', 5));
    expect(gapsOf(series)).toEqual([]);
  });

  it('give no part that OASIS leaves out', async () => {
    const market = openMarket(
      createCaiso,
      '2026-12-20T20:00:00Z',
      oasis({ parts: ['LMP', 'MCE'], until: '2026-12-20' }),
    );
    const hour = range('2026-12-10T19:00Z', '2026-12-10T20:00Z');
    const series = seriesOf(await market.call(askPrices([SP15], 'day_ahead', hour)));
    const price = priceOf(1, utc('2026-12-10T19:00Z'));
    expect(rowsOf(series)).toEqual([
      { startMs: utc('2026-12-10T19:00Z'), lengthSec: 3600, price, energy: price - 3 },
    ]);
  });
});

describe('how OASIS is asked', () => {
  const AT = '2026-12-20T20:00:00Z';
  const site = oasis({ parts: ['LMP'], until: '2026-12-20' });

  it.each([
    [
      'real-time days, seven at a time',
      'real_time',
      [SP15],
      '2026-12-01T08:00Z',
      '2026-12-11T08:00Z',
      [7, 3],
    ],
    ['a day-ahead month', 'day_ahead', [SP15], '2026-07-01T07:00Z', '2026-08-01T07:00Z', [31]],
    // November and the 1st of December are 31 days and an hour, more than OASIS takes at once.
    [
      '31 days with 25 hours in one',
      'day_ahead',
      [SP15],
      '2026-11-01T07:00Z',
      '2026-12-02T08:00Z',
      [30, 1],
    ],
  ] as const)('for %s', async (_, type, points, start, end, days) => {
    const market = openMarket(createCaiso, AT, site);
    const series = seriesOf(await market.call(askPrices(points, type, range(start, end))));
    const asked = market.asked().map(oasisQuery);
    expect(asked.map(({ endMs, startMs }) => Math.floor((endMs - startMs) / 86_400_000))).toEqual(
      days,
    );
    for (const { endMs, startMs } of asked) {
      expect(endMs - startMs).toBeLessThanOrEqual(31 * 86_400_000);
    }
    expectPrices(series, 1, steps(start, end, type === 'real_time' ? 5 : 60));
    expect(gapsOf(series)).toEqual([]);
  });

  it('for ten points at a time, and two days of ten in real time', async () => {
    const points = Array.from({ length: 12 }, (_, index) => `NODE_${index}-APND`);
    const market = openMarket(createCaiso, AT, oasis({ nodes: points, until: '2026-12-20' }));
    const window = range('2026-12-01T08:00Z', '2026-12-04T08:00Z');
    const found = await market.call(askPrices(points, 'real_time', window));
    const asked = market.asked().map(oasisQuery);
    expect(asked.map(({ nodes }) => nodes.length).sort()).toEqual([10, 10, 2]);
    expect(new Set(asked.flatMap(({ nodes }) => nodes))).toEqual(new Set(points));
    // Ten points for two days are 20 point-days, and OASIS takes 21.
    for (const { endMs, nodes, startMs } of asked) {
      expect((nodes.length * (endMs - startMs)) / 86_400_000).toBeLessThanOrEqual(21);
    }
    for (const point of points) {
      expect(startsOf(rowsOf(seriesOf(found, point)))).toEqual(
        steps('2026-12-01T08:00Z', '2026-12-04T08:00Z', 5),
      );
    }
  });

  it('no more than once in five seconds', async () => {
    const times: number[] = [];
    const market = openMarket(createCaiso, AT, (url, request) => {
      times.push(Date.now());
      return site(url, request);
    });
    const window = range('2026-11-20T08:00Z', '2026-12-10T08:00Z');
    await market.call(askPrices([SP15], 'real_time', window));
    expect(times.map((ms) => ms - utc(AT))).toEqual([0, 5_000, 10_000]);
  });

  it('once by two calls that want the same at the same time', async () => {
    const market = openMarket(createCaiso, AT, site);
    const window = range('2026-12-10T08:00Z', '2026-12-11T08:00Z');
    const [first, second] = await Promise.all([
      market.call(askPrices([SP15], 'day_ahead', window)),
      market.call(askPrices([SP15], 'day_ahead', window)),
    ]);
    expect(market.asked()).toHaveLength(1);
    expect(seriesOf(first).segments).toEqual(seriesOf(second).segments);
  });

  it('only for the points and days that are not held', async () => {
    const market = openMarket(createCaiso, AT, site);
    await market.call(
      askPrices([SP15], 'day_ahead', range('2026-12-10T08:00Z', '2026-12-12T08:00Z')),
    );
    market.asked();
    const window = range('2026-12-11T08:00Z', '2026-12-13T08:00Z');
    const found = await market.call(askPrices([SP15, NP15], 'day_ahead', window));
    expect(
      market.asked().map((url) => `${oasisQuery(url).nodes.join()} ${queryText(url)}`),
    ).toEqual([
      `${NP15} PRC_LMP 2026-12-11T08:00Z..2026-12-12T08:00Z`,
      `${SP15},${NP15} PRC_LMP 2026-12-12T08:00Z..2026-12-13T08:00Z`,
    ]);
    const starts = steps('2026-12-11T08:00Z', '2026-12-13T08:00Z', 60);
    expectPrices(seriesOf(found, SP15), 1, starts);
    expectPrices(seriesOf(found, NP15), 2, starts);
    await market.call(askPrices([NP15, SP15], 'day_ahead', window));
    expect(market.asked()).toEqual([]);
  });

  it('and a request that fails takes nothing from the points that are held', async () => {
    const market = openMarket(createCaiso, AT, site);
    const window = range('2026-12-11T08:00Z', '2026-12-12T08:00Z');
    await market.call(askPrices([SP15], 'day_ahead', window));
    market.site = status(503);
    const found = await market.call(askPrices([SP15, NP15], 'day_ahead', window));
    expectPrices(seriesOf(found, SP15), 1, steps('2026-12-11T08:00Z', '2026-12-12T08:00Z', 60));
    expect(gapsOf(seriesOf(found, SP15))).toEqual([]);
    expect(rowsOf(seriesOf(found, NP15))).toEqual([]);
    expect(gapsOf(seriesOf(found, NP15))).toEqual([
      'upstream_unavailable 2026-12-11T08:00Z..2026-12-12T08:00Z',
    ]);
  });

  it('on either side of a day that is held', async () => {
    const market = openMarket(createCaiso, AT, site);
    await market.call(
      askPrices([SP15], 'day_ahead', range('2026-12-11T08:00Z', '2026-12-12T08:00Z')),
    );
    market.asked();
    const [start, end] = ['2026-12-10T08:00Z', '2026-12-13T08:00Z'];
    const found = await market.call(askPrices([SP15], 'day_ahead', range(start, end)));
    expect(market.asked().map(queryText)).toEqual([
      'PRC_LMP 2026-12-10T08:00Z..2026-12-11T08:00Z',
      'PRC_LMP 2026-12-12T08:00Z..2026-12-13T08:00Z',
    ]);
    expectPrices(seriesOf(found), 1, steps(start, end, 60));
  });

  it('again after five minutes for a day with a hole, and not for a whole one', async () => {
    const market = openMarket(createCaiso, AT, oasis({ until: '2026-12-11T20:00Z' }));
    const window = range('2026-12-10T08:00Z', '2026-12-12T08:00Z');
    const short = seriesOf(await market.call(askPrices([SP15], 'day_ahead', window)));
    expect(gapsOf(short)).toEqual(['missing_upstream 2026-12-11T20:00Z..2026-12-12T08:00Z']);
    market.site = site;
    vi.setSystemTime(utc(AT) + 4 * MINUTE_MS);
    await market.call(askPrices([SP15], 'day_ahead', window));
    expect(market.asked()).toHaveLength(1);
    vi.setSystemTime(utc(AT) + 6 * MINUTE_MS);
    const whole = seriesOf(await market.call(askPrices([SP15], 'day_ahead', window)));
    expect(market.asked().map(queryText)).toEqual(['PRC_LMP 2026-12-11T08:00Z..2026-12-12T08:00Z']);
    expectPrices(whole, 1, steps('2026-12-10T08:00Z', '2026-12-12T08:00Z', 60));
  });
});

describe('what an OASIS answer means', () => {
  const AT = '2026-12-24T04:46:00Z';
  const PAST = range('2026-12-22T08:00Z', '2026-12-23T08:00Z');
  const TOMORROW = range('2026-12-24T08:00Z', '2026-12-25T08:00Z');

  it.each(['caiso-no-data.zip', 'caiso-no-data-four-files.zip'])(
    'no data, from %s, which is asked for once',
    async (name) => {
      const market = openMarket(createCaiso, AT, () => zipReply(fixtureBytes(name)));
      const past = await market.call(askPrices([CHPD, SP15], 'day_ahead', PAST));
      expect(market.asked()).toHaveLength(1);
      for (const point of [CHPD, SP15]) {
        expect(gapsOf(seriesOf(past, point))).toEqual([
          'missing_upstream 2026-12-22T08:00Z..2026-12-23T08:00Z',
        ]);
      }
      const next = seriesOf(await market.call(askPrices([SP15], 'day_ahead', TOMORROW)));
      expect(market.asked()).toHaveLength(1);
      expect(gapsOf(next)).toEqual(['not_published_yet 2026-12-24T08:00Z..2026-12-25T08:00Z']);
    },
  );

  it('nothing for a point that vanishes from the reply, and the rest for the others', async () => {
    const market = openMarket(createCaiso, AT, oasis({ until: '2026-12-25T08:00Z' }));
    const points = [CHPD, SP15, 'NOPE-APND', NP15];
    const found = await market.call(askPrices(points, 'day_ahead', PAST));
    expect(market.asked()).toHaveLength(1);
    const starts = steps('2026-12-22T08:00Z', '2026-12-23T08:00Z', 60);
    expectPrices(seriesOf(found, SP15), 1, starts);
    expectPrices(seriesOf(found, NP15), 2, starts);
    for (const point of [CHPD, 'NOPE-APND']) {
      expect(seriesOf(found, point).segments).toEqual([]);
      expect(gapsOf(seriesOf(found, point))).toEqual([
        'missing_upstream 2026-12-22T08:00Z..2026-12-23T08:00Z',
      ]);
    }
  });

  it.each(['1001', '1004'])('a mistake on this side, for error %s', async (code) => {
    const logged = vi.spyOn(logger, 'error');
    const market = openMarket(createCaiso, AT, () => zipReply(oasisError(code)));
    const error = await rejection(market.call(askPrices([SP15], 'day_ahead', PAST)));
    expect(error).toMatchObject({
      code: JsonRpcErrorCode.InternalError,
      data: { reason: 'bad_query', code },
    });
    expect(market.asked()).toHaveLength(1);
    expect(logged).toHaveBeenCalledWith(
      expect.stringContaining(`error ${code}`),
      expect.objectContaining({
        extra: expect.objectContaining({
          query: 'queryname=PRC_LMP&version=12&market_run_id=DAM',
          window: 'startdatetime=20261222T08:00-0000&enddatetime=20261223T08:00-0000',
        }),
      }),
    );
  });

  // One hour, to spoil. It is in the saved reply for two nodes on 2026-12-22.
  const HOUR = `${HEADERS.PRC_LMP}\n2026-12-22T08:00:00-00:00,2026-12-22T09:00:00-00:00,2026-12-22,1,0,${SP15},${SP15},${SP15},DAM,LMP,LMP_PRC,${SP15},ALL_APNODES,0,39.0917,1\n`;
  const hourWith =
    (from = '', to = ''): Site =>
    () =>
      zipReply(buildZip([{ name: 'prices.csv', text: HOUR.replace(from, to) }]));

  it('a price, for the hour that the next tests spoil', async () => {
    const market = openMarket(createCaiso, AT, hourWith());
    const series = seriesOf(await market.call(askPrices([SP15], 'day_ahead', PAST)));
    expect(rowsOf(series)).toEqual([
      { startMs: utc('2026-12-22T08:00Z'), lengthSec: 3600, price: 39.0917 },
    ]);
    expect(gapsOf(series)).toEqual(['missing_upstream 2026-12-22T09:00Z..2026-12-23T08:00Z']);
  });

  it.each<[string, Site]>([
    ['an error with a code of its own', () => zipReply(oasisError('1015'))],
    ['an error without a code', () => zipReply(oasisError(''))],
    ['a maintenance page', () => new Response(PAGE, { headers: { 'content-type': 'text/html' } })],
    ['a maintenance page called a zip', () => zipReply(new TextEncoder().encode(PAGE))],
    ['an empty reply', () => zipReply(new Uint8Array())],
    ['an archive without files', () => zipReply(buildZip([]))],
    [
      'an archive that breaks off',
      (url) => zipReply(priceArchive(url, { until: AT }).slice(0, -30)),
    ],
    ['a renamed value column', hourWith(',MW,', ',PRICE,')],
    ['a renamed node column', hourWith(',NODE,', ',LOCATION,')],
    ['a value that is no number', hourWith('39.0917', 'n/a')],
    ['a time that is none', hourWith('2026-12-22T08:00:00-00:00,', 'soon,')],
    [
      'an interval off the hour',
      hourWith('2026-12-22T08:00:00-00:00,', '2026-12-22T08:07:00-00:00,'),
    ],
  ])('a failure, for %s', async (_, site) => {
    const market = openMarket(createCaiso, AT, site);
    const series = seriesOf(await market.call(askPrices([SP15], 'day_ahead', PAST)));
    expect(rowsOf(series)).toEqual([]);
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-22T08:00Z..2026-12-23T08:00Z']);
    expect(market.asked()).toHaveLength(1);
  });

  it('a failure, for the prices of another day, and the log says so', async () => {
    const logged = vi.spyOn(logger, 'error');
    const market = openMarket(createCaiso, AT, () =>
      zipReply(fixtureBytes('caiso-dayahead-20261101.zip')),
    );
    const series = seriesOf(await market.call(askPrices([SP15], 'day_ahead', PAST)));
    expect(rowsOf(series)).toEqual([]);
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-22T08:00Z..2026-12-23T08:00Z']);
    expect(logged).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining('the prices are for another day'),
      expect.anything(),
    );
  });

  it('a failure after three tries, for status 503', async () => {
    const market = openMarket(createCaiso, AT, status(503));
    const series = seriesOf(await market.call(askPrices([SP15], 'day_ahead', PAST)));
    expect(market.asked()).toHaveLength(3);
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-22T08:00Z..2026-12-23T08:00Z']);
  });

  it('silence for three minutes, for a 429', async () => {
    const market = openMarket(createCaiso, AT, status(429));
    // Two requests: 7 days, and 3.
    const window = range('2026-12-01T08:00Z', '2026-12-11T08:00Z');
    const ask = askPrices([SP15], 'real_time', window);
    const limited = seriesOf(await market.call(ask));
    expect(market.asked()).toHaveLength(1);
    expect(limited.segments).toEqual([]);
    expect(limited.gaps).toMatchObject([
      {
        startMs: utc('2026-12-01T08:00Z'),
        endMs: utc('2026-12-08T08:00Z'),
        reason: 'upstream_unavailable',
        retryAfterSec: 180,
      },
      {
        startMs: utc('2026-12-08T08:00Z'),
        endMs: utc('2026-12-11T08:00Z'),
        reason: 'time_budget',
        retryAfterSec: 180,
      },
    ]);

    market.site = oasis({ until: AT });
    vi.setSystemTime(utc(AT) + 2 * MINUTE_MS);
    const early = seriesOf(await market.call(ask));
    expect(market.asked()).toEqual([]);
    expect(early.gaps).toMatchObject([{ reason: 'time_budget', retryAfterSec: 60 }]);

    vi.setSystemTime(utc(AT) + 3 * MINUTE_MS);
    const late = seriesOf(await market.call(ask));
    expectPrices(late, 1, steps('2026-12-01T08:00Z', '2026-12-11T08:00Z', 5));
    expect(late.gaps).toEqual([]);
  });

  it('a longer silence, for a connection dropped soon after a 429', async () => {
    const market = openMarket(createCaiso, AT, status(429));
    const ask = askPrices([SP15], 'day_ahead', PAST);
    await market.call(ask);
    market.asked();
    market.site = dropped;
    vi.setSystemTime(utc(AT) + 3 * MINUTE_MS);
    const again = seriesOf(await market.call(ask));
    expect(market.asked()).toHaveLength(1);
    expect(again.gaps).toMatchObject([{ reason: 'upstream_unavailable', retryAfterSec: 360 }]);
  });
});

describe('the limits of a call for prices', () => {
  const AT = '2026-12-20T20:00:00Z';
  const slow: Site = (url, request) =>
    delayed(8_000, zipReply(priceArchive(url, { parts: ['LMP'], until: '2026-12-20' })), request);

  it('stop it in time, and the next call gives exactly the rest', async () => {
    const market = openMarket(createCaiso, AT, slow);
    const [start, end] = ['2026-10-01T07:00Z', '2026-11-30T08:00Z'];
    const first = seriesOf(await market.call(askPrices([SP15], 'real_time', range(start, end))));
    expect(Date.now() - utc(AT)).toBeLessThanOrEqual(45_000);
    // Five replies of 7 days in 40 seconds, and a sixth cut off at 45.
    const stop = '2026-11-05T08:00Z';
    expect(market.asked()).toHaveLength(6);
    expectPrices(first, 1, steps(start, stop, 5));
    expect(gapsOf(first)).toEqual([`time_budget ${stop}..${end}`]);

    const second = seriesOf(await market.call(askPrices([SP15], 'real_time', range(stop, end))));
    expectPrices(second, 1, steps(stop, end, 5));
    expect(gapsOf(second)).toEqual([]);
  });

  it('keep it from starting what it has no time for', async () => {
    const market = openMarket(createCaiso, AT, slow);
    const window = range('2026-12-01T08:00Z', '2026-12-08T08:00Z');
    const series = seriesOf(
      await market.call(askPrices([SP15], 'real_time', window), { remainingMs: () => 4_000 }),
    );
    expect(market.asked()).toEqual([]);
    expect(gapsOf(series)).toEqual(['time_budget 2026-12-01T08:00Z..2026-12-08T08:00Z']);
  });

  it('end a series at its share of rows, and read no further', async () => {
    const market = openMarket(createCaiso, AT, oasis({ until: '2026-12-20' }));
    const window = range('2026-12-01T08:00Z', '2026-12-15T08:00Z');
    const series = seriesOf(
      await market.call(askPrices([SP15], 'real_time', window), { rowsPerSeries: 300 }),
    );
    // 288 on the first day, and 12 on the second.
    const stop = '2026-12-02T09:00Z';
    expectPrices(series, 1, steps('2026-12-01T08:00Z', stop, 5));
    expect(gapsOf(series)).toEqual([`row_ceiling ${stop}..2026-12-15T08:00Z`]);
    expect(market.asked().map(queryText)).toEqual([
      'PRC_INTVL_LMP 2026-12-01T08:00Z..2026-12-03T08:00Z',
    ]);
  });

  it('are not in play when the caller leaves: that rejects with the caller’s reason', async () => {
    const market = openMarket(createCaiso, AT, slow);
    const { call, leave } = startCall();
    const reason = new Error('the caller left');
    const window = range('2026-12-01T08:00Z', '2026-12-15T08:00Z');
    const failure = rejection(market.module.prices([SP15], 'real_time', window, call));
    await vi.advanceTimersByTimeAsync(1_000);
    leave(reason);
    expect(await settle(failure)).toBe(reason);
    // Neither the cut-off request nor the next one is still wanted.
    await vi.advanceTimersByTimeAsync(20_000);
    expect(market.asked()).toHaveLength(1);
    const again = seriesOf(await market.call(askPrices([SP15], 'real_time', window)));
    expectPrices(again, 1, steps('2026-12-01T08:00Z', '2026-12-15T08:00Z', 5));
  });
});

/* ── Outlook ────────────────────────────────────────────────────────── */

/** Outlook with these files, by path. For any other it sends its own page with status 404. */
const outlook =
  (files: Readonly<Record<string, string>>): Site =>
  ({ pathname }) => {
    const text = files[pathname.replace('/outlook/', '')];
    if (text !== undefined) return csvReply(text);
    return new Response('<title>404: item not found | California ISO </title>', {
      status: 404,
      headers: { 'content-type': 'text/html' },
    });
  };

const pathsOf = (urls: readonly URL[]): string[] =>
  urls.map(({ pathname }) => pathname.replace('/outlook/', ''));

const DEMAND_HEADER = 'Time,Day ahead forecast,Hour ahead forecast,Current demand,Demand response';
const FUEL_HEADER =
  'Time,Solar,Wind,Geothermal,Biomass,Biogas,Small hydro,Coal,Nuclear,Natural Gas,Large Hydro,Batteries,Imports,Other';

/** `MMDDhhmm` for a time of day in minutes. The end of the day is `2400`. */
const labelNumber = (date: string, minute: number): number =>
  Number(date.slice(5).replace('-', '')) * 10_000 + Math.floor(minute / 60) * 100 + (minute % 60);

const clockText = (minute: number): string =>
  `${two(Math.floor(minute / 60) % 24)}:${two(minute % 60)}`;

/** A day of demand with each row's own label for its value, measured up to a minute of the day. */
function demandFile(date: string, measuredTo = 1_440): string {
  const lines = [DEMAND_HEADER];
  for (let minute = 0; minute <= 1_440; minute += 5) {
    const label = labelNumber(date, minute);
    lines.push(
      `${clockText(minute)},${label + 0.25},${label + 0.5},${minute <= measuredTo ? label : ''},`,
    );
  }
  return `${lines.join('\r\n')}\r\n`;
}

/** A day of supply that ends with 23:55, as a past day's file does. Nuclear is each row's label. */
function fuelFile(date: string, { blankHour = -1, to = 1_435 } = {}): string {
  const lines = [FUEL_HEADER];
  for (let minute = 0; minute <= to; minute += 5) {
    const isBlank = Math.floor(minute / 60) === blankHour;
    lines.push(
      isBlank
        ? `${clockText(minute)},,,,,,,,,,,,,`
        : `${clockText(minute)},1,2,3,4,5,6,7,${labelNumber(date, minute)},9,10,11,12,13`,
    );
  }
  return `${lines.join('\r\n')}\r\n`;
}

/** The label of the interval that starts then: when it ends, in the file of the day it ends on. */
function endLabel(start: string): number {
  const { date, hour, minute } = localTime(utc(start) + 5 * MINUTE_MS, PACIFIC);
  return labelNumber(date, hour * 60 + minute);
}

const askLoad =
  (window: Window) =>
  ({ load }: OperatorModule, call: CallScope): Promise<Series<LoadRow>> => {
    if (!load) throw new Error('The module has no demand.');
    return load(CISO, window, call);
  };

const askGeneration =
  (window: Window) =>
  ({ generation }: OperatorModule, call: CallScope): Promise<Series<GenerationRow>> => {
    if (!generation) throw new Error('The module has no generation.');
    return generation(CISO, window, call);
  };

const demandsOf = (rows: readonly LoadRow[]) => rows.map(({ demandMw }) => demandMw);
const sum = (values: readonly (number | undefined)[]) =>
  values.reduce<number>((total, value) => total + (value ?? 0), 0);

describe('demand', () => {
  const AT = '2026-12-20T20:00:00Z';

  it('is read with labels as interval ends, which EIA’s hours confirm', async () => {
    // The file of 2026-12-05, and the first row of the next one.
    const market = openMarket(
      createCaiso,
      AT,
      outlook({
        'history/20261205/demand.csv': fixtureText('caiso-demand-20261205.csv'),
        'history/20261206/demand.csv': `${DEMAND_HEADER}\r\n00:00,22763,22869,22661,\r\n`,
      }),
    );
    const series = await market.call(askLoad(range('2026-12-05T08:00Z', '2026-12-06T08:00Z')));
    const rows = rowsOf(series);
    expect(startsOf(rows)).toEqual(steps('2026-12-05T08:00Z', '2026-12-06T08:00Z', 5));
    expect(gapsOf(series)).toEqual([]);
    expect(rows[0]).toEqual({
      startMs: utc('2026-12-05T08:00Z'),
      lengthSec: 300,
      demandMw: 23_328,
      dayAheadForecastMw: 22_872,
      latestForecastMw: 23_413,
    });
    // The day's own last row has 22,955 for the latest forecast.
    expect(rows.at(-1)).toMatchObject({ demandMw: 22_661, latestForecastMw: 22_869 });
    // CISO's day-ahead forecast for the hours of that day in EIA's July to December file.
    const eia = [
      22_872, 22_020, 21_193, 20_753, 20_832, 21_409, 22_429, 22_737, 21_621, 19_885, 18_219,
      17_004, 16_620, 17_055, 18_455, 20_688, 23_150, 25_172, 25_371, 25_141, 24_912, 24_752,
      23_927, 22_763,
    ];
    for (const [index, { dayAheadForecastMw = 0 }] of rows.entries()) {
      const hourly = eia[Math.floor(index / 12)] ?? 0;
      expect(Math.abs(dayAheadForecastMw - hourly)).toBeLessThanOrEqual(1);
    }
    expect(series.segments).toMatchObject([
      {
        basis: 'telemetry',
        nativeLengthSec: 300,
        sources: [
          {
            source: 'CAISO',
            report: 'Outlook demand, 2026-12-05',
            url: 'https://www.caiso.com/outlook/history/20261205/demand.csv',
            publishedAtMs: utc('2026-12-24T06:13:44Z'),
          },
          { report: 'Outlook demand, 2026-12-06' },
        ],
      },
    ]);
    // Finished days are held.
    market.asked();
    await market.call(askLoad(range('2026-12-05T20:00Z', '2026-12-05T21:00Z')));
    expect(market.asked()).toEqual([]);
  });

  it('comes from the dated files up to today, and then from the current one', async () => {
    const market = openMarket(
      createCaiso,
      '2026-12-24T06:17:46Z',
      outlook({
        'history/20261221/demand.csv': demandFile('2026-12-21'),
        'history/20261222/demand.csv': demandFile('2026-12-22'),
        // Measured through 22:15.
        'current/demand.csv': demandFile('2026-12-23', 1_335),
      }),
    );
    const series = await market.call(askLoad(range('2026-12-21T08:00Z', '2026-12-25T08:00Z')));
    expect(pathsOf(market.asked())).toEqual([
      'history/20261221/demand.csv',
      'history/20261222/demand.csv',
      'current/demand.csv',
    ]);
    const rows = rowsOf(series);
    const starts = steps('2026-12-21T08:00Z', '2026-12-24T08:00Z', 5);
    expect(startsOf(rows)).toEqual(starts);
    // Today's last interval has no next file yet, and comes from the end of the current one.
    const labels = [...starts.slice(0, -1).map(endLabel), 12_232_400];
    expect(rows.map(({ dayAheadForecastMw = 0 }) => dayAheadForecastMw - 0.25)).toEqual(labels);
    expect(rows.map(({ latestForecastMw = 0 }) => latestForecastMw - 0.5)).toEqual(labels);
    expect(demandsOf(rows)).toEqual(
      labels.map((label) => (label <= 12_232_215 ? label : undefined)),
    );
    expect(gapsOf(series)).toEqual(['not_published_yet 2026-12-24T08:00Z..2026-12-25T08:00Z']);
    const all = 'all: telemetry';
    expect(basesOf(series)).toEqual([[all, all, all]]);
  });

  it('is called a forecast for the rest of today', async () => {
    const market = openMarket(
      createCaiso,
      '2026-12-24T06:17:46Z',
      outlook({ 'current/demand.csv': demandFile('2026-12-23', 1_335) }),
    );
    const basesIn = async (start: string, end: string) =>
      basesOf(await market.call(askLoad(range(start, end))));
    expect(await basesIn('2026-12-24T07:00Z', '2026-12-24T08:00Z')).toEqual([['all: forecast']]);
    expect(await basesIn('2026-12-24T06:00Z', '2026-12-24T08:00Z')).toEqual([['all: telemetry']]);
  });

  it('that trails by hours is a gap, though the forecast is there', async () => {
    const market = openMarket(
      createCaiso,
      '2026-12-24T06:17:46Z',
      // Measured through 19:00.
      outlook({ 'current/demand.csv': demandFile('2026-12-23', 1_140) }),
    );
    const series = await market.call(askLoad(range('2026-12-24T00:00Z', '2026-12-24T07:00Z')));
    expect(rowsOf(series)).toHaveLength(84);
    expect(gapsOf(series)).toEqual(['not_published_yet 2026-12-24T03:00Z..2026-12-24T06:00Z']);
  });

  it('that trails by minutes is no gap', async () => {
    const market = openMarket(
      createCaiso,
      '2026-12-24T06:05:00Z',
      // Measured through 21:50, with ten minutes to the hour.
      outlook({ 'current/demand.csv': demandFile('2026-12-23', 1_310) }),
    );
    const series = await market.call(askLoad(range('2026-12-24T00:00Z', '2026-12-24T07:00Z')));
    expect(rowsOf(series)).toHaveLength(84);
    expect(gapsOf(series)).toEqual([]);
  });

  it('on the day clocks go back lacks the second pass of the repeated hour', async () => {
    // The next day's first row is taken from the end of this file, which has the same demand.
    const market = openMarket(
      createCaiso,
      AT,
      outlook({
        'history/20261101/demand.csv': fixtureText('caiso-demand-20261101.csv'),
        'history/20261102/demand.csv': `${DEMAND_HEADER}\r\n00:00,20866,20519,20325,\r\n`,
      }),
    );
    const series = await market.call(askLoad(range('2026-11-01T07:00Z', '2026-11-02T08:00Z')));
    const rows = rowsOf(series);
    // 25 hours are 300 intervals.
    expect(rows).toHaveLength(288);
    expect(gapsOf(series)).toEqual(['missing_upstream 2026-11-01T08:55Z..2026-11-01T09:55Z']);
    expect(startsOf(rows)).toEqual([
      ...steps('2026-11-01T07:00Z', '2026-11-01T08:55Z', 5),
      ...steps('2026-11-01T09:55Z', '2026-11-02T08:00Z', 5),
    ]);
    const at = new Map(rows.map(({ demandMw, startMs }) => [isoMinute(startMs), demandMw]));
    // Labels 01:00 and 01:55 in daylight time, and 02:00 in standard time.
    expect(at.get('2026-11-01T07:55Z')).toBe(20_364);
    expect(at.get('2026-11-01T08:50Z')).toBe(19_671);
    expect(at.get('2026-11-01T09:55Z')).toBe(19_017);
    // The file's 289 rows without the first, which belongs to October.
    expect(sum(demandsOf(rows))).toBe(5_759_122 - 20_682);
  });

  it('on the day clocks go forward has 276 intervals and no gap', async () => {
    const market = openMarket(
      createCaiso,
      AT,
      outlook({
        'history/20260308/demand.csv': fixtureText('caiso-demand-20260308.csv'),
        'history/20260309/demand.csv': `${DEMAND_HEADER}\r\n00:00,21455,21232,20936,\r\n`,
      }),
    );
    const series = await market.call(askLoad(range('2026-03-08T08:00Z', '2026-03-09T07:00Z')));
    const rows = rowsOf(series);
    expect(startsOf(rows)).toEqual(steps('2026-03-08T08:00Z', '2026-03-09T07:00Z', 5));
    expect(rows).toHaveLength(276);
    expect(gapsOf(series)).toEqual([]);
    const at = new Map(rows.map(({ demandMw, startMs }) => [isoMinute(startMs), demandMw]));
    // Labels 01:55 in standard time and 03:00 in daylight time, five minutes apart.
    expect(at.get('2026-03-08T09:50Z')).toBe(19_677);
    expect(at.get('2026-03-08T09:55Z')).toBe(19_626);
    expect(sum(demandsOf(rows))).toBe(5_263_641 - 20_650);
  });

  it('starts on 2018-06-01, in files that leave the last interval blank', async () => {
    const [head = '', ...lines] = demandFile('2018-06-01', 1_435)
      .replaceAll(',\r\n', '\r\n')
      .split('\r\n');
    const market = openMarket(
      createCaiso,
      AT,
      outlook({
        'history/20180601/demand.csv': [head.replace(',Demand response', ''), ...lines].join(
          '\r\n',
        ),
        'history/20180602/demand.csv': demandFile('2018-06-02'),
      }),
    );
    const series = await market.call(askLoad(range('2018-05-30T07:00Z', '2018-06-02T07:00Z')));
    const rows = rowsOf(series);
    expect(startsOf(rows)).toEqual(steps('2018-06-01T07:00Z', '2018-06-02T07:00Z', 5));
    expect(demandsOf(rows)).toEqual(startsOf(rows).map(endLabel));
    expect(gapsOf(series)).toEqual(['before_history 2018-05-30T07:00Z..2018-06-01T07:00Z']);
    expect(market.asked()).toHaveLength(2);
  });

  it('has a hole of its own for a day without a file, and for a day that fails', async () => {
    const files = {
      'history/20261201/demand.csv': demandFile('2026-12-01'),
      'history/20261203/demand.csv': demandFile('2026-12-03'),
      'history/20261205/demand.csv': demandFile('2026-12-05'),
      'history/20261206/demand.csv': demandFile('2026-12-06'),
    };
    const market = openMarket(createCaiso, AT, (url, request) =>
      url.pathname.includes('20261204') ? status(503)() : outlook(files)(url, request),
    );
    const series = await market.call(askLoad(range('2026-12-01T08:00Z', '2026-12-06T08:00Z')));
    // A day's file also has the last interval of the day before.
    expect(gapsOf(series)).toEqual([
      'missing_upstream 2026-12-02T07:55Z..2026-12-03T07:55Z',
      'upstream_unavailable 2026-12-04T07:55Z..2026-12-05T07:55Z',
    ]);
    const rows = rowsOf(series);
    expect(startsOf(rows)).toEqual([
      ...steps('2026-12-01T08:00Z', '2026-12-02T07:55Z', 5),
      ...steps('2026-12-03T07:55Z', '2026-12-04T07:55Z', 5),
      ...steps('2026-12-05T07:55Z', '2026-12-06T08:00Z', 5),
    ]);
    expect(demandsOf(rows)).toEqual(startsOf(rows).map(endLabel));
    const asked = pathsOf(market.asked());
    expect(asked.filter((path) => path.includes('20261204'))).toHaveLength(3);
    expect(asked.filter((path) => path.includes('20261202'))).toHaveLength(1);
  });
});

describe('the newest demand', () => {
  const lastRow = (series: Series<LoadRow>) => {
    const rows = rowsOf(series);
    expect(rows).toHaveLength(1);
    return { demandMw: rows[0]?.demandMw, start: startsOf(rows)[0] };
  };

  it('is the newest measured value of the current file', async () => {
    const market = openMarket(
      createCaiso,
      '2026-12-24T06:17:46Z',
      outlook({ 'current/demand.csv': demandFile('2026-12-23', 1_335) }),
    );
    const series = await market.call(askLoad(LATEST));
    expect(pathsOf(market.asked())).toEqual(['current/demand.csv']);
    // The label is 22:15, the end of the interval.
    expect(lastRow(series)).toEqual({ demandMw: 12_232_215, start: '2026-12-24T06:10Z' });
    expect(gapsOf(series)).toEqual([]);
  });

  it('is read again after a minute', async () => {
    const site = (to: number) => outlook({ 'current/demand.csv': demandFile('2026-12-23', to) });
    const market = openMarket(createCaiso, '2026-12-24T06:17:46Z', site(1_335));
    await market.call(askLoad(LATEST));
    market.site = site(1_340);
    vi.setSystemTime(utc('2026-12-24T06:18:40Z'));
    expect(lastRow(await market.call(askLoad(LATEST))).demandMw).toBe(12_232_215);
    vi.setSystemTime(utc('2026-12-24T06:21:00Z'));
    expect(lastRow(await market.call(askLoad(LATEST))).demandMw).toBe(12_232_220);
  });

  it('is the last interval of the day before in the first file after midnight', async () => {
    const market = openMarket(
      createCaiso,
      '2026-12-24T08:01:00Z',
      outlook({ 'current/demand.csv': demandFile('2026-12-24', 0) }),
    );
    const series = await market.call(askLoad(LATEST));
    expect(lastRow(series)).toEqual({ demandMw: 12_240_000, start: '2026-12-24T07:55Z' });
  });

  it('is never dated ahead when the current file is still yesterday’s', async () => {
    const files: Record<string, string> = { 'current/demand.csv': demandFile('2026-12-23', 1_435) };
    const market = openMarket(createCaiso, '2026-12-24T08:01:00Z', outlook(files));
    const none = await market.call(askLoad(LATEST));
    expect(pathsOf(market.asked())).toEqual(['current/demand.csv', 'history/20261223/demand.csv']);
    expect(rowsOf(none)).toEqual([]);
    expect(gapsOf(none)).toEqual(['not_published_yet 2026-12-24T08:00Z..2026-12-24T08:05Z']);

    // The dated file is there five minutes later, and a minute is as long as the current one is held.
    files['history/20261223/demand.csv'] = demandFile('2026-12-23');
    vi.setSystemTime(utc('2026-12-24T08:06:30Z'));
    const series = await market.call(askLoad(LATEST));
    expect(lastRow(series)).toEqual({ demandMw: 12_232_355, start: '2026-12-24T07:50Z' });
  });

  it('is a failure when the current file fails', async () => {
    const market = openMarket(createCaiso, '2026-12-24T06:17:46Z', status(403));
    const series = await market.call(askLoad(LATEST));
    expect(rowsOf(series)).toEqual([]);
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-24T06:15Z..2026-12-24T06:20Z']);
  });
});

describe('generation', () => {
  const AT = '2026-12-20T20:00:00Z';

  it('adds up the file’s columns by fuel on the day clocks go back', async () => {
    const [last = ''] = fixtureText('caiso-fuelsource-20261101.csv')
      .trimEnd()
      .split('\r\n')
      .slice(-1);
    const market = openMarket(
      createCaiso,
      AT,
      outlook({
        'history/20261101/fuelsource.csv': fixtureText('caiso-fuelsource-20261101.csv'),
        // Made from the last row of the day itself, 23:55.
        'history/20261102/fuelsource.csv': `${FUEL_HEADER}\r\n${last.replace('23:55', '00:00')}\r\n`,
      }),
    );
    const series = await market.call(
      askGeneration(range('2026-11-01T07:00Z', '2026-11-02T08:00Z')),
    );
    const rows = rowsOf(series);
    expect(rows).toHaveLength(288);
    expect(gapsOf(series)).toEqual(['missing_upstream 2026-11-01T08:55Z..2026-11-01T09:55Z']);
    // The row labeled 00:05.
    expect(rows[0]).toEqual({
      startMs: utc('2026-11-01T07:00Z'),
      lengthSec: 300,
      importsMw: 2_257,
      mw: {
        solar: -73,
        wind: 1_820,
        geothermal: 808,
        biomass: 226 + 154,
        hydro: 131 + 1_339,
        coal: 3,
        nuclear: 1_103,
        natural_gas: 10_394,
        battery: 2_877,
        other: 0,
      },
    });
    const at = new Map(rows.map((row) => [isoMinute(row.startMs), row.mw.wind]));
    // Labels 01:55 in daylight time and 02:00 in standard time.
    expect(at.get('2026-11-01T08:50Z')).toBe(2_135);
    expect(at.get('2026-11-01T09:55Z')).toBe(1_783);
    const batteries = fixtureRows('caiso-fuelsource-20261101.csv').map((cells) =>
      Number(cells[11]),
    );
    expect(sum(batteries)).toBe(-208_426);
    expect(sum(rows.map(({ mw }) => mw.battery))).toBe(-208_426 - 2_170 + 1_915);
  });

  it.each([
    ['blank', 2],
    ['filled in', -1],
  ])('has 276 intervals when clocks go forward, its skipped hour %s', async (_, blankHour) => {
    const market = openMarket(
      createCaiso,
      AT,
      outlook({
        'history/20260308/fuelsource.csv': fuelFile('2026-03-08', { blankHour }),
        'history/20260309/fuelsource.csv': fuelFile('2026-03-09'),
      }),
    );
    const series = await market.call(
      askGeneration(range('2026-03-08T08:00Z', '2026-03-09T07:00Z')),
    );
    const rows = rowsOf(series);
    const starts = steps('2026-03-08T08:00Z', '2026-03-09T07:00Z', 5);
    expect(starts).toHaveLength(276);
    expect(startsOf(rows)).toEqual(starts);
    expect(rows.map(({ mw }) => mw.nuclear)).toEqual(starts.map(endLabel));
    expect(gapsOf(series)).toEqual([]);
  });

  it('runs from the dated file into the current one up to its last row', async () => {
    const market = openMarket(
      createCaiso,
      '2026-12-24T06:17:46Z',
      outlook({
        'history/20261222/fuelsource.csv': fuelFile('2026-12-22'),
        'current/fuelsource.csv': fuelFile('2026-12-23', { to: 1_325 }),
      }),
    );
    const series = await market.call(
      askGeneration(range('2026-12-22T08:00Z', '2026-12-25T08:00Z')),
    );
    const starts = steps('2026-12-22T08:00Z', '2026-12-24T06:05Z', 5);
    expect(startsOf(rowsOf(series))).toEqual(starts);
    expect(rowsOf(series).map(({ mw }) => mw.nuclear)).toEqual(starts.map(endLabel));
    expect(gapsOf(series)).toEqual(['not_published_yet 2026-12-24T06:05Z..2026-12-25T08:00Z']);

    const newest = rowsOf(await market.call(askGeneration(LATEST)));
    expect(startsOf(newest)).toEqual(['2026-12-24T06:00Z']);
    expect(newest).toMatchObject([{ mw: { nuclear: 12_232_205 } }]);
  });

  const DAY = range('2026-12-10T08:00Z', '2026-12-10T08:05Z');
  const oneRow = (header: string, row: string) => ({
    'history/20261210/fuelsource.csv': `${header}\r\n${row}\r\n`,
  });
  const ROW = '00:05,-45,2771,680,233,133,167,3,2232,10662,1695,2544,3405,0';

  it('knows the older names of the columns', async () => {
    // 2018-06-01 spells two of them this way.
    const header = FUEL_HEADER.replace('Natural Gas', 'Natural gas').replace('Hydro,', 'hydro,');
    expect(header).toContain('Natural gas,Large hydro');
    const market = openMarket(createCaiso, AT, outlook(oneRow(header, ROW)));
    const [row] = rowsOf(await market.call(askGeneration(DAY)));
    expect(row?.mw).toMatchObject({ natural_gas: 10_662, hydro: 167 + 1_695 });
    expect(row?.mw).not.toHaveProperty('unknown');
  });

  it('counts a new column as unknown, and says so in the log', async () => {
    const logged = vi.spyOn(logger, 'warning');
    const market = openMarket(
      createCaiso,
      AT,
      outlook(oneRow(`${FUEL_HEADER},Hydrogen,Fusion`, `${ROW},40,2`)),
    );
    const [row] = rowsOf(await market.call(askGeneration(DAY)));
    expect(row).toMatchObject({ importsMw: 3_405, mw: { unknown: 42, nuclear: 2_232 } });
    expect(logged).toHaveBeenCalledWith(
      expect.stringContaining('Hydrogen, Fusion'),
      expect.anything(),
    );
  });

  it('leaves out a fuel without a number, which is not 0', async () => {
    const market = openMarket(
      createCaiso,
      AT,
      outlook(oneRow(FUEL_HEADER, '00:05,,2771,680,,,,3,2232,10662,,2544,,0')),
    );
    expect(rowsOf(await market.call(askGeneration(DAY)))).toEqual([
      {
        startMs: utc('2026-12-10T08:00Z'),
        lengthSec: 300,
        mw: {
          wind: 2_771,
          geothermal: 680,
          coal: 3,
          nuclear: 2_232,
          natural_gas: 10_662,
          battery: 2_544,
          other: 0,
        },
      },
    ]);
  });

  it.each<[string, Site]>([
    ['a maintenance page', () => new Response(PAGE, { headers: { 'content-type': 'text/html' } })],
    ['a maintenance page called a CSV file', () => csvReply(PAGE)],
    ['an empty reply', () => csvReply('')],
    ['a renamed time column', outlook(oneRow(FUEL_HEADER.replace('Time', 'Clock'), ROW))],
    ['columns of something else', outlook(oneRow('Time,Peak,Low', '00:05,1,2'))],
    ['a value that is no number', outlook(oneRow(FUEL_HEADER, ROW.replace('2232', 'n/a')))],
    ['a label that is no time', outlook(oneRow(FUEL_HEADER, ROW.replace('00:05', 'Total')))],
  ])('fails on %s', async (_, site) => {
    const market = openMarket(createCaiso, AT, site);
    const series = await market.call(askGeneration(DAY));
    expect(rowsOf(series)).toEqual([]);
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-10T08:00Z..2026-12-10T08:05Z']);
    expect(market.asked()).toHaveLength(1);
  });
});

describe('the limits of a call for Outlook files', () => {
  const AT = '2026-12-20T20:00:00Z';
  const dayFile: Site = ({ pathname }) => {
    const [, year, month, day] = /history\/(\d{4})(\d{2})(\d{2})/.exec(pathname) ?? [];
    return csvReply(demandFile(`${year}-${month}-${day}`));
  };
  const slow: Site = async (url, request) => delayed(18_000, await dayFile(url, request), request);

  it('stop it in time, and the next call gives exactly the rest', async () => {
    const market = openMarket(createCaiso, AT, slow);
    const [start, end] = ['2026-12-01T08:00Z', '2026-12-15T08:00Z'];
    const first = await market.call(askLoad(range(start, end)));
    expect(Date.now() - utc(AT)).toBeLessThanOrEqual(45_000);
    // Four files at a time, twice, bring the days up to the 8th, less the five minutes in the next.
    const stop = '2026-12-09T07:55Z';
    expect(startsOf(rowsOf(first))).toEqual(steps(start, stop, 5));
    expect(gapsOf(first)).toEqual([`time_budget ${stop}..${end}`]);

    const second = await market.call(askLoad(range(stop, end)));
    expect(startsOf(rowsOf(second))).toEqual(steps(stop, end, 5));
    expect(gapsOf(second)).toEqual([]);
  });

  it('end a series at its share of rows', async () => {
    const market = openMarket(createCaiso, AT, dayFile);
    const window = range('2026-12-01T08:00Z', '2026-12-15T08:00Z');
    const series = await market.call(askLoad(window), { rowsPerSeries: 300 });
    const stop = '2026-12-02T09:00Z';
    expect(startsOf(rowsOf(series))).toEqual(steps('2026-12-01T08:00Z', stop, 5));
    expect(gapsOf(series)).toEqual([`row_ceiling ${stop}..2026-12-15T08:00Z`]);
    expect(market.asked()).toHaveLength(2);
  });

  it('are not in play when the caller leaves: that rejects with the caller’s reason', async () => {
    const market = openMarket(createCaiso, AT, slow);
    const { call, leave } = startCall();
    const reason = new Error('the caller left');
    const window = range('2026-12-01T08:00Z', '2026-12-15T08:00Z');
    const failure = rejection(askLoad(window)(market.module, call));
    await vi.advanceTimersByTimeAsync(1_000);
    leave(reason);
    expect(await settle(failure)).toBe(reason);
    await vi.advanceTimersByTimeAsync(40_000);
    expect(market.asked()).toHaveLength(4);
  });
});

/* ── Wind and solar forecast ────────────────────────────────────────── */

const FORECAST_HEADER =
  'OPR_DT,OPR_HR,OPR_INTERVAL,INTERVALSTARTTIME_GMT,INTERVALENDTIME_GMT,TRADING_HUB,RENEWABLE_TYPE,LABEL,XML_DATA_ITEM,MARKET_RUN_ID_POS,RENEW_POS,MW,MARKET_RUN_ID,GROUP';

const forecastLine = (start: string, hub: string, kind: string, mw: number | '', run = 'DAM') =>
  `,,0,${start.replace('Z', ':00-00:00')},,${hub},${kind},,,1,2,${mw},${run},1`;

const forecastReply = (lines: readonly string[]): Response =>
  zipReply(
    buildZip([{ name: 'forecast.csv', text: `${[FORECAST_HEADER, ...lines].join('\n')}\n` }]),
  );

const askForecast =
  (window: Window) =>
  (
    { renewableForecast }: OperatorModule,
    call: CallScope,
  ): Promise<Series<RenewableForecastRow>> => {
    if (!renewableForecast) throw new Error('The module has no forecast.');
    return renewableForecast(CISO, window, call);
  };

/** Every hour asked for, with its number of hours since 2026 began as SP15's wind. */
const hourNumber = (ms: number) => (ms - utc('2026-01-01T00:00Z')) / 3_600_000;
const forecastSite: Site = (url) => {
  const { endMs, startMs } = oasisQuery(url);
  const lines: string[] = [];
  for (let ms = startMs; ms < endMs; ms += 3_600_000) {
    lines.push(forecastLine(isoMinute(ms), 'SP15', 'Wind', hourNumber(ms)));
  }
  return forecastReply(lines);
};

describe('the wind and solar forecast', () => {
  const AT = '2026-12-24T06:17:46Z';

  it('is the sum of CAISO’s own hubs', async () => {
    // The saved reply for 2026-12-24. It also has the western hub `AVA_`, with 7.73 MW of solar.
    const market = openMarket(createCaiso, AT, () =>
      zipReply(fixtureBytes('caiso-renewable-forecast.zip')),
    );
    const series = await market.call(askForecast(range('2026-12-24T08:00Z', '2026-12-26T08:00Z')));
    expect(market.asked().map(queryText)).toEqual([
      'SLD_REN_FCST 2026-12-24T08:00Z..2026-12-25T08:00Z',
    ]);
    const rows = rowsOf(series);
    expect(startsOf(rows)).toEqual(steps('2026-12-24T08:00Z', '2026-12-25T08:00Z', 60));
    expect(new Set(rows.map(({ forecast }) => forecast))).toEqual(new Set(['day_ahead']));
    expect(sum(rows.map(({ solarMw }) => solarMw))).toBeCloseTo(81_954.18, 6);
    expect(sum(rows.map(({ windMw }) => windMw))).toBeCloseTo(82_463.75, 6);
    const noon = rows.find(({ startMs }) => startMs === utc('2026-12-24T20:00Z'));
    expect(noon?.solarMw).toBeCloseTo(626.35 + 8_955.2 + 959.2, 6);
    expect(noon?.windMw).toBeCloseTo(89.67 + 3_210.42 + 8.07, 6);
    expect(gapsOf(series)).toEqual(['not_published_yet 2026-12-25T08:00Z..2026-12-26T08:00Z']);
    expect(series.segments).toMatchObject([{ basis: 'forecast', nativeLengthSec: 3600 }]);
  });

  it('is the day-ahead run alone, with no total for an hour that lacks a hub', async () => {
    const [first, second, third] = ['2026-12-22T08:00Z', '2026-12-22T09:00Z', '2026-12-22T10:00Z'];
    const market = openMarket(createCaiso, AT, () =>
      forecastReply([
        forecastLine(first, 'NP15', 'Solar', 10),
        forecastLine(first, 'SP15', 'Solar', 20),
        forecastLine(first, 'NP15', 'Wind', 3),
        forecastLine(first, 'NP15', 'Solar', 999, 'ACTUAL'),
        forecastLine(first, 'SP15', 'Solar', 999, 'RTD'),
        forecastLine(first, 'BPAT', 'Wind', 999),
        // SP15's solar is missing here, and its wind is on file nowhere.
        forecastLine(second, 'NP15', 'Solar', 11),
        forecastLine(second, 'SP15', 'Solar', ''),
        forecastLine(second, 'NP15', 'Wind', 4),
        forecastLine(third, 'NP15', 'Solar', 12),
      ]),
    );
    const series = await market.call(askForecast(range(first, '2026-12-22T11:00Z')));
    expect(rowsOf(series)).toEqual([
      { startMs: utc(first), lengthSec: 3600, forecast: 'day_ahead', solarMw: 30, windMw: 3 },
      { startMs: utc(second), lengthSec: 3600, forecast: 'day_ahead', windMw: 4 },
    ]);
    expect(gapsOf(series)).toEqual(['missing_upstream 2026-12-22T10:00Z..2026-12-22T11:00Z']);
  });

  it.each([
    ['2026-03-08T08:00Z', '2026-03-09T07:00Z', 23],
    ['2026-11-01T07:00Z', '2026-11-02T08:00Z', 25],
  ])('has every hour of the day from %s', async (start, end, count) => {
    const market = openMarket(createCaiso, AT, forecastSite);
    const series = await market.call(askForecast(range(start, end)));
    const starts = steps(start, end, 60);
    expect(starts).toHaveLength(count);
    expect(startsOf(rowsOf(series))).toEqual(starts);
    expect(rowsOf(series).map(({ windMw }) => windMw)).toEqual(
      starts.map((text) => hourNumber(utc(text))),
    );
  });

  it('is asked for in spans that OASIS takes, without a seam', async () => {
    const market = openMarket(createCaiso, AT, forecastSite);
    const [start, end] = ['2026-10-01T07:00Z', '2026-12-01T08:00Z'];
    const series = await market.call(askForecast(range(start, end)));
    const asked = market.asked().map(oasisQuery);
    expect(asked).toHaveLength(3);
    for (const { endMs, startMs } of asked) {
      expect(endMs - startMs).toBeLessThanOrEqual(31 * 86_400_000);
    }
    expect(startsOf(rowsOf(series))).toEqual(steps(start, end, 60));
    expect(gapsOf(series)).toEqual([]);
  });

  it('for now is the hour in progress', async () => {
    const market = openMarket(createCaiso, AT, forecastSite);
    const series = await market.call(askForecast(LATEST));
    expect(startsOf(rowsOf(series))).toEqual(['2026-12-24T06:00Z']);
    expect(gapsOf(series)).toEqual([]);
  });

  it('has nothing for tomorrow yet when OASIS says so', async () => {
    const market = openMarket(createCaiso, AT, () => zipReply(fixtureBytes('caiso-no-data.zip')));
    const tomorrow = await market.call(
      askForecast(range('2026-12-24T08:00Z', '2026-12-25T08:00Z')),
    );
    expect(gapsOf(tomorrow)).toEqual(['not_published_yet 2026-12-24T08:00Z..2026-12-25T08:00Z']);
    const past = await market.call(askForecast(range('2026-12-10T08:00Z', '2026-12-11T08:00Z')));
    expect(gapsOf(past)).toEqual(['missing_upstream 2026-12-10T08:00Z..2026-12-11T08:00Z']);
  });

  it.each<[string, Site]>([
    ['a maintenance page', () => new Response(PAGE, { headers: { 'content-type': 'text/html' } })],
    [
      'a renamed column',
      () => zipReply(buildZip([{ name: 'a.csv', text: FORECAST_HEADER.replace('MW,', 'MWH,') }])),
    ],
    ['status 404', status(404)],
  ])('fails on %s', async (_, site) => {
    const market = openMarket(createCaiso, AT, site);
    const series = await market.call(askForecast(range('2026-12-10T08:00Z', '2026-12-11T08:00Z')));
    expect(rowsOf(series)).toEqual([]);
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-10T08:00Z..2026-12-11T08:00Z']);
  });
});

/* ── Locations and regions ──────────────────────────────────────────── */

describe('the location list', () => {
  const HEADER =
    'APNODE_ID,APNODE_TYPE,CRR_SOURCE_SINK,DESCRIPTION,COMMENTS,CB_NODE_FLAG,MAX_CB_MW,MAX_CB_MW_EFF_START_DT,MAX_CB_MW_EFF_END_DT,MAX_CB_MW_EFF_START_DT_GMT,MAX_CB_MW_EFF_END_DT_GMT,EFF_START_DT_GMT,EFF_END_DT_GMT,EFF_START_DT,EFF_END_DT';
  // Rows of 2026-12-23, except the last two, whose dates are changed.
  const line = (id: string, type: string, from = '2009-03-31', to = '2031-01-01') =>
    `${id},${type},,${id.replace('-APND', '')},,N,,,,,,${from}T07:00:00-00:00,${to}T07:59:59-00:00,,`;
  const LIST = [
    HEADER,
    line('OTMESA_2_PL1X3-APND', 'AG'),
    line('TH_SP15_GEN-APND', 'TH'),
    line('DLAP_SCE-APND', 'DPZ'),
    line('ELAP_PGE-APND', 'DEPZ'),
    line('ELAP_PACW-APND', 'DEPZ'),
    line('IRDR_PACW-APND', 'IDH'),
    line('ELAP_GONE-APND', 'DEPZ', '2009-03-31', '2026-12-23'),
    line('ELAP_SOON-APND', 'DEPZ', '2027-01-01'),
  ].join('\n');

  // Rows of 2026-12-24, as they stand. The second has a space in its ID.
  const NODES = [
    'PNODE_ID,PNODE_TYPE,DESCRIPTION,COMMENTS,EFF_START_DT,EFF_END_DT,EFF_START_DT_GMT,EFF_END_DT_GMT,CB_NODE_FLAG,MAX_CB_MW,MAX_CB_MW_EFF_START_DT,MAX_CB_MW_EFF_END_DT,MAX_CB_MW_EFF_START_DT_GMT,MAX_CB_MW_EFF_END_DT_GMT',
    '0096WD_7_N001,,0096WD_7_N001,,2025-05-13T00:00:00,2030-12-31T23:59:59,2025-05-13T07:00:00-00:00,2031-01-01T07:59:59-00:00,Y,,,,,',
    'CLARK_GNODE 4,,CLARK_GNODE 4,,2015-07-23T00:00:00,2030-12-31T23:59:59,2015-07-23T07:00:00-00:00,2031-01-01T07:59:59-00:00,N,,,,,',
  ].join('\n');

  const listZip = (text: string) => zipReply(buildZip([{ name: 'list.csv', text }]));
  /** Answers for both lists: the aggregated points, then the single nodes. */
  const lists =
    (points: string, nodes = NODES): Site =>
    (url) =>
      listZip(url.searchParams.get('queryname') === 'ATL_PNODE' ? nodes : points);
  const askLocations = (module: OperatorModule, call: CallScope) => module.locations(call);

  it.each([
    ['2026-03-08T09:00Z', '2026-03-08T08:00Z', '2026-03-09T07:00Z'],
    ['2026-10-31T21:00Z', '2026-11-01T07:00Z', '2026-11-02T08:00Z'],
  ])(
    'requests the latest day expected by %s and keeps the lists after a failed sample',
    async (at, start, end) => {
      const market = openMarket(createCaiso, at, status(404));
      expect(await market.call(async (operator, call) => operator.priceCoverage?.(call))).toEqual(
        {},
      );
      const [dam, rt] = market.asked();
      expect(dam?.searchParams.get('groupid')).toBe('DAM_LMP_GRP');
      expect(dam && oasisQuery(dam)).toMatchObject({ startMs: utc(start), endMs: utc(end) });
      expect(rt && oasisQuery(rt)).toMatchObject({
        market: 'RTM',
        startMs: utc(at) - 3600000,
        endMs: utc(at),
      });
      market.site = lists(LIST);
      expect((await market.call(askLocations)).map((point) => point.id)).toContain('0096WD_7_N001');
    },
  );

  it('propagates cancellation of discovery instead of reporting an unknown market', async () => {
    const market = openMarket(createCaiso, '2026-12-24T07:00Z', (_, req) =>
      delayed(10000, new Response(''), req),
    );
    const { call, leave } = startCall();
    const reason = new DOMException('left', 'AbortError');
    const pending = market.module.priceCoverage?.(call);
    if (!pending) throw new Error('CAISO did not check coverage');
    const failure = rejection(pending);
    await vi.advanceTimersByTimeAsync(1000);
    leave(reason);
    expect(await settle(failure)).toBe(reason);
    expect(market.asked()).toHaveLength(1);
  });

  it('has the points in effect by kind, without guessing availability from reserve points', async () => {
    const market = openMarket(createCaiso, '2026-12-24T06:17:46Z', lists(LIST));
    const found = await market.call(askLocations);
    const both = ['real_time', 'day_ahead'];
    expect(found.map(({ id, marketTypes, type }) => [id, type, marketTypes])).toEqual([
      ['OTMESA_2_PL1X3-APND', 'node', both],
      ['TH_SP15_GEN-APND', 'hub', both],
      ['DLAP_SCE-APND', 'load_zone', both],
      ['ELAP_PGE-APND', 'western_load_point', both],
      ['ELAP_PACW-APND', 'western_load_point', both],
      ['IRDR_PACW-APND', 'node', both],
      ['0096WD_7_N001', 'node', both],
      ['CLARK_GNODE 4', 'node', both],
    ]);
    expect(found[1]).toMatchObject({ market: 'CAISO', name: 'TH_SP15_GEN' });
    expect(market.asked()).toHaveLength(2);
    await market.call(askLocations);
    expect(market.asked()).toEqual([]);
  });

  it.each<[string, Site]>([
    ['no locations', lists(HEADER)],
    ['a renamed column', lists(LIST.replace('APNODE_ID', 'ID'))],
    ['no single nodes', lists(LIST, NODES.split('\n')[0])],
    ['no data', () => zipReply(fixtureBytes('caiso-no-data.zip'))],
    ['a maintenance page', () => new Response(PAGE, { headers: { 'content-type': 'text/html' } })],
  ])('fails on %s', async (_, site) => {
    const market = openMarket(createCaiso, '2026-12-24T06:17:46Z', site);
    expect(await rejection(market.call(askLocations))).toMatchObject({
      code: JsonRpcErrorCode.SerializationError,
    });
  });
});

describe('CAISO’s region', () => {
  const AT = '2026-12-24T06:17:46Z';

  it('is covered from the first Outlook file through today', () => {
    const { module } = openMarket(createCaiso, AT, status(404));
    for (const kind of ['load', 'generation'] as const) {
      expect(module.coverage(kind, CISO, utc(AT))).toEqual({
        startMs: utc('2018-06-01T07:00Z'),
        endMs: utc('2026-12-24T08:00Z'),
      });
      expect(module.coverage(kind, { authority: 'ERCO', key: 'ERCO' }, utc(AT))).toBeUndefined();
      const zone = { authority: 'CISO', key: 'CISO:PGAE', subRegion: 'PGAE' };
      expect(module.coverage(kind, zone, utc(AT))).toBeUndefined();
    }
  });

  it('is the only one with feeds', () => {
    const { module } = openMarket(createCaiso, AT, status(404));
    const { call } = startCall();
    const other = { authority: 'BANC', key: 'BANC' };
    for (const read of [module.load, module.generation, module.renewableForecast]) {
      expect(() => read?.(other, LATEST, call)).toThrow('CAISO has no feed for BANC.');
    }
  });
});
