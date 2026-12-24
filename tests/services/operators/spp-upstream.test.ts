/**
 * @fileoverview What each of SPP's files becomes when the portal sends something else in its place, or
 * nothing at all. None of it may come out as a value, or as word that SPP has no data.
 * @module tests/services/operators/spp-upstream
 */

import { describe, expect, it } from 'vitest';
import type { CallScope, Interval, OperatorModule, Series } from '@/services/grid/types.js';
import { restoreClockAfterEach } from '../../helpers/clock.js';
import { gapsOf, LATEST, range, rowsOf } from '../../helpers/market.js';
import {
  dayAheadFile,
  LATEST_INTERVAL,
  LOAD_FORECAST,
  MIX,
  openSpp,
  type PortalFile,
  REAL_TIME,
  TREND,
  WIND_FORECAST,
} from '../../helpers/spp-portal.js';
import { dropped, silence } from '../../helpers/upstream.js';

restoreClockAfterEach();

const NOW = '2026-12-24T05:02:30Z';
const SPP = { authority: 'SWPP', key: 'SWPP' };
const NOTHING = { gaps: [], segments: [] };

type Ask = (module: OperatorModule, call: CallScope) => Promise<Series<Interval> | undefined>;

const prices =
  (type: 'day_ahead' | 'real_time', point: string, [start, end]: [string, string]): Ask =>
  async (module, call) =>
    (await module.prices([point], type, range(start, end), call)).get(point);

interface Feed {
  ask: Ask;
  /** The file up to the middle of a number, where the source would end it later. */
  cutAfter: string;
  /** A header and rows, as SPP wrote them. */
  file: string;
  /** Text of the header, and what it is renamed to. */
  header: [from: string, to: string];
  key: string;
  /**
   * The gap after a rate limit. Where another file is read beside this one, its turn in the queue is
   * refused, and a refusal ends the series.
   */
  limitedAs?: 'time_budget';
  /** The row of the window, without its times. */
  row: object;
  window: [start: string, end: string];
}

const PRICE_HEADER = 'Interval,GMTIntervalEnd,Settlement Location,Pnode,LMP,MLC,MCC,MEC,BAA\n';
const MIX_HEADER =
  'GMT MKT Interval,BAA,Coal Market,Coal Self,Wind Market,Wind Self,Energy Storage Market,Energy Storage Self,Load\n';

const feed = (values: Omit<Feed, 'ask'>, ask: (window: Feed['window']) => Ask): Feed => ({
  ...values,
  ask: ask(values.window),
});

/** Times that a file of the day before would have in place of its own. */
const dayBefore = (file: string): string =>
  file.replaceAll('12/20/2026', '12/19/2026').replaceAll('12/10/2026', '12/09/2026');

const FEEDS: Record<string, Feed> = {
  'the hub trend': feed(
    {
      key: TREND,
      file: 'GMTTime,SPP North,SPP South,AECI\n2026-12-24T04:55:00Z,14.40,14.94,27.43\n2026-12-24T04:50:00Z,15.00,14.51,40.92\n',
      cutAfter: '04:50:00Z,15.00,14.',
      header: ['GMTTime', 'Time'],
      row: { price: 14.51 },
      window: ['2026-12-24T04:50Z', '2026-12-24T04:55Z'],
    },
    (window) => prices('real_time', 'SPPSOUTH_HUB', window),
  ),
  'the file of one interval': feed(
    {
      key: `${REAL_TIME}/2026/12/By_Interval/20/RTBM-LMP-SL-202612200405.csv`,
      file: `${PRICE_HEADER}12/20/2026 04:05:00,12/20/2026 10:05:00,AEC,SOUC,31.4430,0.4249,13.6389,17.3792,SPP\n`,
      cutAfter: 'AEC,SOUC,31.',
      header: ['LMP', 'Price'],
      row: { price: 31.443, energy: 17.3792, congestion: 13.6389, loss: 0.4249 },
      window: ['2026-12-20T10:00Z', '2026-12-20T10:05Z'],
    },
    (window) => prices('real_time', 'AEC', window),
  ),
  'the file of a day ahead': feed(
    {
      key: dayAheadFile('2026-12-10'),
      file: `${PRICE_HEADER}12/10/2026 01:00:00,12/10/2026 07:00:00,SPPNORTH_HUB,SPPNORTH_H,17.6879,-1.1782,-5.4801,24.3462,SPP\n`,
      cutAfter: 'SPPNORTH_H,17.',
      header: ['Settlement Location', 'Place'],
      row: { price: 17.6879, energy: 24.3462, congestion: -5.4801, loss: -1.1782 },
      window: ['2026-12-10T06:00Z', '2026-12-10T07:00Z'],
    },
    (window) => prices('day_ahead', 'SPPNORTH_HUB', window),
  ),
  'the mix of the last two hours': feed(
    {
      key: `${MIX}/SPP/GenMix2Hour_SPP.csv`,
      limitedAs: 'time_budget',
      file: `${MIX_HEADER}2026-12-24T04:55:00Z,SPP,2455.20,3438.00,0.00,21811.20,-277.20,0.00,38627.690\n`,
      cutAfter: '3438.00,0.00,218',
      header: ['GMT MKT Interval', 'Interval'],
      row: { mw: { coal: 5893.2, wind: 21_811.2, battery: -277.2 } },
      window: ['2026-12-24T04:50Z', '2026-12-24T04:55Z'],
    },
    ([start, end]) =>
      async (module, call) =>
        module.generation?.(SPP, range(start, end), call),
  ),
  'the wind and solar forecast': feed(
    {
      key: `${WIND_FORECAST}/2026/12/23/OP-MTRF-202612232200.csv`,
      file: 'Interval,GMTIntervalEnd,Wind Forecast MW,Solar Forecast MW,BAA\n12/30/2026 23:00:00,12/31/2026 05:00:00,18082.880,0.000,SPP\n',
      cutAfter: '05:00:00,180',
      header: ['Solar Forecast MW', 'Solar'],
      row: { forecast: 'latest', windMw: 18_082.88, solarMw: 0 },
      window: ['2026-12-31T04:00Z', '2026-12-31T05:00Z'],
    },
    ([start, end]) =>
      async (module, call) =>
        module.renewableForecast?.(SPP, range(start, end), call),
  ),
  'the load forecast': feed(
    {
      key: `${LOAD_FORECAST}/2026/12/23/OP-MTLF-202612232200.csv`,
      file: 'Interval,GMTIntervalEnd,MTLF,Averaged Actual,BAA\n12/30/2026 22:00:00,12/31/2026 04:00:00,35179,,SPP\n',
      cutAfter: '04:00:00,351',
      header: ['MTLF', 'Forecast'],
      row: { latestForecastMw: 35_179 },
      window: ['2026-12-31T03:00Z', '2026-12-31T04:00Z'],
    },
    ([start, end]) =>
      async (module, call) =>
        module.load?.(SPP, range(start, end), call),
  ),
};

async function readWith({ ask, key }: Feed, reply: PortalFile) {
  const portal = openSpp(NOW, { [key]: reply });
  const series = (await portal.call(ask)) ?? NOTHING;
  const tries = portal.reads().filter((read) => read === key).length;
  return {
    gaps: gapsOf(series),
    retryAfterSec: series.gaps[0]?.retryAfterSec,
    rows: rowsOf(series),
    tries,
  };
}

const failed = ({ window: [start, end] }: Feed) => ({
  gaps: [`upstream_unavailable ${start}..${end}`],
  rows: [],
});

const PAGE = '<!DOCTYPE html><html><body><h1>Down for maintenance</h1></body></html>';

describe.each(Object.entries(FEEDS))('%s', (_, spec) => {
  it('is read as it is', async () => {
    const { gaps, rows } = await readWith(spec, spec.file);
    expect(gaps).toEqual([]);
    expect(rows).toMatchObject([spec.row]);
  });

  it.each(['text/html;charset=UTF-8', 'text/csv'])('fails on a page sent as %s', async (type) => {
    const page: PortalFile = () => new Response(PAGE, { headers: { 'content-type': type } });
    expect(await readWith(spec, page)).toMatchObject({ ...failed(spec), tries: 1 });
  });

  it('fails on a renamed column', async () => {
    const [from, to] = spec.header;
    expect(await readWith(spec, spec.file.replace(from, to))).toMatchObject(failed(spec));
  });

  it('fails on text where a number belongs', async () => {
    const cut = spec.file.lastIndexOf(spec.cutAfter) + spec.cutAfter.length;
    const spoiled = `${spec.file.slice(0, cut)}x${spec.file.slice(cut)}`;
    expect(await readWith(spec, spoiled)).toMatchObject(failed(spec));
  });

  it('gives no value from a row that breaks off inside a number', async () => {
    const cut = spec.file.lastIndexOf(spec.cutAfter) + spec.cutAfter.length;
    expect((await readWith(spec, spec.file.slice(0, cut))).rows).toEqual([]);
  });

  it('is read again when the portal sent it while replacing it, without its last bytes', async () => {
    const replies = [spec.file.slice(0, -3), spec.file];
    const replaced: PortalFile = () =>
      new Response(replies.shift(), { headers: { 'content-type': 'text/csv' } });
    const { gaps, rows, tries } = await readWith(spec, replaced);
    expect(gaps).toEqual([]);
    expect(rows).toMatchObject([spec.row]);
    expect(tries).toBe(2);
  });

  it.each<[string, PortalFile]>([
    ['errors of the server', () => new Response(null, { status: 503 })],
    ['connections cut before a reply', dropped],
  ])('is asked for three times over %s', async (_name, reply) => {
    expect(await readWith(spec, reply)).toMatchObject({ ...failed(spec), tries: 3 });
  });

  it('is asked for once when the portal refuses', async () => {
    const refused: PortalFile = () => new Response(null, { status: 403 });
    expect(await readWith(spec, refused)).toMatchObject({ ...failed(spec), tries: 1 });
  });

  it('is asked for once after a rate limit, and says how long to wait', async () => {
    const limited: PortalFile = () =>
      new Response(null, { status: 429, headers: { 'retry-after': '120' } });
    const { limitedAs = 'upstream_unavailable', window } = spec;
    expect(await readWith(spec, limited)).toEqual({
      gaps: [`${limitedAs} ${window.join('..')}`],
      retryAfterSec: 120,
      rows: [],
      tries: 1,
    });
  });
});

describe.each(Object.entries(FEEDS).filter(([, { file }]) => /12\/(10|20)\/2026/.test(file)))(
  '%s',
  (_, spec) => {
    it('fails on the file of another day', async () => {
      expect(await readWith(spec, dayBefore(spec.file))).toMatchObject(failed(spec));
    });
  },
);

describe('the newest interval', () => {
  const ask: Ask = async (module, call) =>
    (await module.prices(['SPPNORTH_HUB'], 'real_time', LATEST, call)).get('SPPNORTH_HUB');
  // The interval in progress, which is what the latest one would be.
  const FAILED = { gaps: ['upstream_unavailable 2026-12-24T05:00Z..2026-12-24T05:05Z'], rows: [] };

  it.each<[string, PortalFile]>([
    ['a page', () => new Response(PAGE, { headers: { 'content-type': 'text/html' } })],
    ['an empty file', ''],
    ['a header alone', PRICE_HEADER],
    ['no file', undefined],
    ['a renamed column', PRICE_HEADER.replace('LMP', 'Price')],
    ['an error of the server', () => new Response(null, { status: 500 })],
  ])('fails on %s', async (_, reply) => {
    const portal = openSpp(NOW, { [LATEST_INTERVAL]: reply });
    const series = (await portal.call(ask)) ?? NOTHING;
    expect({ gaps: gapsOf(series), rows: rowsOf(series) }).toEqual(FAILED);
  });
});

describe('files read by byte ranges', () => {
  const ask =
    (start: string, end: string): Ask =>
    async (module, call) =>
      module.generation?.(SPP, range(start, end), call);
  const DAY = ['2021-06-01T05:00Z', '2021-06-02T05:00Z'] as const;
  const key = `${MIX}/GenMix_2021.csv`;
  const read = async (reply: PortalFile) => {
    const portal = openSpp(NOW, { [key]: reply });
    const series = (await portal.call(ask(...DAY))) ?? NOTHING;
    return { gaps: gapsOf(series), rows: rowsOf(series) };
  };
  const FAILED = { gaps: [`upstream_unavailable ${DAY.join('..')}`], rows: [] };
  const header = 'GMT MKT Interval, Coal Market, Load';

  it.each<[string, PortalFile]>([
    ['a page', () => new Response(PAGE, { headers: { 'content-type': 'text/html' } })],
    ['the whole file for a range', () => new Response(`${header}\n2021-06-01T05:00:00Z,1,2\n`)],
    ['a page in the place of the file', PAGE.replaceAll('>', '>\n')],
    ['a header alone', `${header}\n`],
    ['a renamed time column', `Interval, Coal Market, Load\n2021-06-01T05:00:00Z,1,2\n`],
    ['another form of time', `${header}\n06/01/2021 05:00:00,1,2\n`],
    ['text among the numbers', `${header}\n2021-06-01T05:00:00Z,n/a,2\n`],
    ['an error of the server', () => new Response(null, { status: 502 })],
  ])('fails on %s', async (_, reply) => {
    expect(await read(reply)).toEqual(FAILED);
  });

  it('has nothing where SPP has no file for the year', async () => {
    expect(await read(undefined)).toEqual({
      gaps: [`missing_upstream ${DAY.join('..')}`],
      rows: [],
    });
  });
});

describe('one file of several that fails', () => {
  const refuse: PortalFile = () => new Response(null, { status: 403 });

  it('is named in the gap it leaves in generation, on either side', async () => {
    const window = range('2026-12-23T21:00Z', '2026-12-24T05:00Z');
    const ask: Ask = async (module, call) => module.generation?.(SPP, window, call);
    const noRecent = openSpp(NOW, { [`${MIX}/SPP/GenMix365_SPP.csv`]: refuse });
    expect(gapsOf((await noRecent.call(ask)) ?? NOTHING)).toEqual([
      'upstream_unavailable 2026-12-23T21:00Z..2026-12-24T03:00Z',
    ]);
    const noLive = openSpp(NOW, { [`${MIX}/SPP/GenMix2Hour_SPP.csv`]: refuse });
    expect(gapsOf((await noLive.call(ask)) ?? NOTHING)).toEqual([
      'upstream_unavailable 2026-12-23T22:35Z..2026-12-24T05:00Z',
    ]);
  });

  it('is named in the gap it leaves in demand', async () => {
    // At 05:40 the hour that began at 05:00 has demand only in the file of the last two hours.
    const portal = openSpp('2026-12-24T05:42:30Z', {
      [`${MIX}/SPP/GenMix2Hour_SPP.csv`]: refuse,
    });
    const window = range('2026-12-24T04:00Z', '2026-12-24T05:40Z');
    const series =
      (await portal.call(async (module, call) => module.load?.(SPP, window, call))) ?? NOTHING;
    expect(rowsOf(series).filter(({ demandMw }) => demandMw !== undefined)).toMatchObject([
      { lengthSec: 3600 },
    ]);
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-24T05:00Z..2026-12-24T05:40Z']);
  });

  it('leaves demand without its forecasts when only those fail', async () => {
    const at = '2026-12-24T05:42:30Z';
    const portal = openSpp(at, {
      [`${LOAD_FORECAST}/2026/12/22/OP-MTLF-202612221000.csv`]: refuse,
      [`${LOAD_FORECAST}/2026/12/23/OP-MTLF-202612232300.csv`]: refuse,
    });
    const window = range('2026-12-24T04:00Z', '2026-12-24T08:00Z');
    const series =
      (await portal.call(async (module, call) => module.load?.(SPP, window, call))) ?? NOTHING;
    const [first] = rowsOf(series);
    expect(first).toEqual({
      startMs: Date.parse('2026-12-24T04:00Z'),
      lengthSec: 300,
      demandMw: expect.any(Number),
    });
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-24T05:40Z..2026-12-24T06:00Z']);
  });
});

describe('a portal that says nothing', () => {
  it('ends the call at its deadline with a gap to the end of the window', async () => {
    const portal = openSpp(NOW, { [dayAheadFile('2026-12-10')]: (_, request) => silence(request) });
    const series =
      (await portal.call(
        prices('day_ahead', 'SPPNORTH_HUB', ['2026-12-10T06:00Z', '2026-12-11T06:00Z']),
      )) ?? NOTHING;
    expect(rowsOf(series)).toEqual([]);
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-10T06:00Z..2026-12-11T06:00Z']);
  });
});
