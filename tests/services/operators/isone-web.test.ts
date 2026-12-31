/**
 * @fileoverview ISO Express chart observations replayed through the registered service paths.
 * @module tests/services/operators/isone-web
 */

import { logger } from '@cyanheads/mcp-ts-core/utils';
import { expect, it, vi } from 'vitest';
import { getConditionsTool } from '@/mcp-server/tools/definitions/get-conditions.tool.js';
import { getGenerationTool } from '@/mcp-server/tools/definitions/get-generation.tool.js';
import { getLoadTool } from '@/mcp-server/tools/definitions/get-load.tool.js';
import { getPricesTool } from '@/mcp-server/tools/definitions/get-prices.tool.js';
import { createIsone } from '@/services/operators/isone.js';
import { restoreClockAfterEach, utc } from '../../helpers/clock.js';
import { apiWith, hourly } from '../../helpers/eia-api.js';
import { fixtureText } from '../../helpers/fixtures.js';
import { HUB, priceFile } from '../../helpers/isone.js';
import {
  generationSeries,
  LATEST,
  loadSeries,
  openMarket,
  priceSeries,
  range,
  rowsOf,
} from '../../helpers/market.js';
import { expectSame } from '../../helpers/tool-sites.js';
import { silence, status } from '../../helpers/upstream.js';
import { balanceFile, eiaForecast, eiaHost, HOSTS, openGrid } from '../../helpers/whole-grid.js';

restoreClockAfterEach();
const NOW = '2026-09-17T16:30Z';
const start = '2026-09-15T04:00Z';
const end = '2026-09-15T04:10Z';
const account = { isoneUsername: 'example', isonePassword: 'test-password' };
const host = 'webservices.iso-ne.com';
const saved: Record<string, unknown> = JSON.parse(fixtureText('isone-web-20260915.json'));
const files = {
  [HOSTS.eiaFiles]: eiaHost({
    BALANCE_2026_Jul_Dec: balanceFile([{ key: 'ISNE', start, end: '2026-09-15T06:00Z' }]),
  }),
  'www.iso-ne.com': () => new Response(priceFile('final', '2026-09-15')),
};
const input = { regions: ['ISNE'], start, end, interval: 'native' };

it('keeps EIA demand and hourly prices without the credential pair', async () => {
  const grid = openGrid(NOW, files);
  const load = await grid.run(getLoadTool, input);
  expectSame(load);
  expect(load.structured.results).toMatchObject([
    { rows: [{ minutes: 60 }], sources: [{ source: 'EIA' }] },
  ]);
  const prices = await grid.run(getPricesTool, {
    locations: [HUB],
    start,
    end,
    market_type: 'real_time',
  });
  expectSame(prices);
  expect(prices.structured.results).toMatchObject([{ rows: [{ minutes: 60 }] }]);
});
it.each(['2026-09-15T05:00Z', '2026-09-15T04:10Z'])(
  'keeps the ISO-NE latest and EIA day-ahead forecasts when EIA fills missing demand until %s',
  async (until) => {
    const grid = openGrid(
      NOW,
      {
        ...files,
        [host]: (url) =>
          url.pathname.includes('systemload')
            ? new Response(null, { status: 500 })
            : Response.json(saved[url.pathname.slice('/api/v1.1'.length)]),
      },
      account,
    );
    const load = await grid.run(getLoadTool, { ...input, end: until });
    expectSame(load);
    expect(load.structured.results).toMatchObject([
      {
        rows: [
          {
            minutes: 60,
            day_ahead_forecast_mw: eiaForecast(utc(start)),
            latest_forecast_mw: 10580,
          },
        ],
        sources: [{ source: 'EIA' }, { source: 'ISO-NE', basis: 'forecast' }],
      },
    ]);
  },
);

it('aligns each forecast, sums the complete set of ties and leaves a missing reading absent', async () => {
  const sent: Request[] = [];
  const grid = openGrid(
    NOW,
    {
      ...files,
      [host]: (url, request) => {
        sent.push(request);
        return Response.json(saved[url.pathname.slice('/api/v1.1'.length)]);
      },
    },
    account,
  );
  const load = await grid.run(getLoadTool, input);
  expect(sent).toHaveLength(3);
  for (const request of sent) {
    expect(request.headers.get('Authorization')).toBe(
      `Basic ${Buffer.from('example:test-password').toString('base64')}`,
    );
    // The framework handles redirects itself, so the underlying fetch always uses manual.
    expect(request.redirect).toBe('manual');
  }
  expectSame(load);
  expect(load.structured.results).toMatchObject([
    {
      rows: [
        {
          minutes: 5,
          demand_mw: 10942.259,
          net_interchange_mw: 32.221,
          day_ahead_forecast_mw: eiaForecast(utc(start)),
          latest_forecast_mw: 10580,
        },
        { minutes: 5 },
      ],
    },
  ]);
  expect(load.text).not.toContain('test-password');
  expect(load.structured.results).toMatchObject([
    { rows: [{}, expect.not.objectContaining({ net_interchange_mw: expect.anything() })] },
  ]);
  expect(load.structured.notice).not.toContain('1,100 MW');
  for (const [offset, count] of [
    [0, 1],
    [1, 1],
    [2, 0],
  ] as const) {
    const page = await grid.run(getLoadTool, { ...input, limit: 1, offset });
    expectSame(page);
    expect(page.structured.results).toMatchObject([{ rows_total: 2, rows: count ? [{}] : [] }]);
  }
});
it('uses irregular fuel intervals and the five-minute final hub prices', async () => {
  const grid = openGrid(
    NOW,
    {
      ...files,
      [host]: (url) =>
        Response.json(saved[url.pathname.slice('/api/v1.1'.length)] ?? { GenFuelMixes: {} }),
    },
    account,
  );
  const prices = await grid.run(getPricesTool, {
    locations: [HUB],
    start,
    end: '2026-09-15T04:05Z',
    interval: 'native',
    market_type: 'real_time',
  });
  expectSame(prices);
  expect(prices.structured.results).toMatchObject([{ rows: [{ minutes: 5, price: 26.41 }] }]);
  const mix = await grid.run(getGenerationTool, { ...input, end: '2026-09-15T04:15Z' });
  expectSame(mix);
  expect(mix.structured.results).toMatchObject([
    { rows: [{ mw: { biomass: 307, battery: 0, other: 274, nuclear: 3323 } }] },
  ]);
});

const key = { key: 'ISNE', authority: 'ISNE' };
const create = (deps: Parameters<typeof createIsone>[0]) =>
  createIsone({ ...deps, account: { username: 'example', password: 'test-password' } });
const fixtureSite = (url: URL) =>
  Response.json(saved[url.pathname.slice('/api/v1.1'.length)] ?? { GenFuelMixes: {} });

it('does not send credentials when disabled, incomplete, or EIA alone was requested', async () => {
  const grid = openGrid(NOW, files, account);
  expectSame(await grid.run(getLoadTool, { ...input, source: 'eia' }));
  expect(grid.asked().every((request) => request.startsWith(HOSTS.eiaFiles))).toBe(true);
});

it.each([
  { ...account, disabledMarkets: new Set(['ISO-NE'] as const) },
  { isoneUsername: 'example' },
  { isonePassword: 'test-password' },
])('keeps keyless regional coverage with settings %j', async (settings) => {
  const grid = openGrid(NOW, files, settings);
  const result = await grid.run(getLoadTool, input);
  expectSame(result);
  expect(result.structured.results).toMatchObject([{ sources: [{ source: 'EIA' }] }]);
});

it('does not supply region-wide telemetry to a subregion', () => {
  const { module } = openMarket(create, NOW, fixtureSite);
  expect(
    module.coverage('load', { ...key, key: 'ISNE:4001', subRegion: '4001' }, utc(NOW)),
  ).toBeUndefined();
});

it('uses public hourly prices for every point when one is missing', async () => {
  const grid = openGrid(
    NOW,
    {
      ...files,
      [host]: (url) =>
        url.pathname.endsWith('/4000') ? fixtureSite(url) : Response.json({ FiveMinLmps: {} }),
    },
    account,
  );
  const result = await grid.run(getPricesTool, {
    locations: [HUB, '.Z.MAINE'],
    market_type: 'real_time',
    start,
    end: '2026-09-15T04:05Z',
    interval: 'native',
  });
  expectSame(result);
  expect(result.structured.results).toMatchObject([
    { rows: [{ minutes: 60 }] },
    { rows: [{ minutes: 60 }] },
  ]);
});

it('returns current undated conditions as published', async () => {
  const grid = openGrid('2026-09-15T04:26Z', { ...files, [host]: fixtureSite }, account);
  const result = await grid.run(getConditionsTool, { regions: ['ISNE'] });
  expectSame(result);
  expect(result.structured.results).toMatchObject([
    {
      status: { condition: 'Normal', source: 'ISO-NE', outcome: 'ok' },
      demand: { source: 'ISO-NE' },
      generation: { source: 'ISO-NE' },
    },
  ]);
  expect(result.structured.results).toMatchObject([
    { status: expect.not.objectContaining({ as_of: expect.anything() }) },
  ]);
});

it.each([401, 403])(
  'keeps EIA, latest and public prices when the account is refused (%i)',
  async (code) => {
    const errors = vi.spyOn(logger, 'error');
    const grid = openGrid(NOW, { ...files, [host]: status(code, {}, 'test-password') }, account);
    const load = await grid.run(getLoadTool, input);
    expectSame(load);
    expect(load.structured.results).toMatchObject([
      {
        sources: [{ source: 'EIA' }],
        guidance: expect.stringContaining('ISO Express'),
        gaps: [{ reason: 'key_rejected', filled_by: 'EIA' }],
      },
    ]);
    const prices = await grid.run(getPricesTool, {
      locations: [HUB],
      start,
      end,
      market_type: 'real_time',
    });
    expectSame(prices);
    expect(prices.structured.results).toMatchObject([
      { rows: [{ minutes: 60 }], sources: [{ report: expect.stringContaining('refused') }] },
    ]);
    const conditions = await grid.run(getConditionsTool, { regions: ['ISNE'] });
    expectSame(conditions);
    expect(conditions.structured.results).toMatchObject([
      { status: { guidance: expect.stringContaining('ISO Express') } },
    ]);
    expect(
      errors.mock.calls.filter(([text]) => String(text).includes('ISONE_USERNAME')),
    ).toHaveLength(1);
    for (const data of [errors.mock.calls, load, conditions, prices]) {
      expect(JSON.stringify(data)).not.toContain('test-password');
      expect(JSON.stringify(data)).not.toContain(
        Buffer.from('example:test-password').toString('base64'),
      );
    }
  },
);

it('refuses a redirect before sending a second request', async () => {
  const grid = openGrid(
    NOW,
    { ...files, [host]: status(302, { location: 'https://webservices.iso-ne.com/moved' }) },
    account,
  );
  const result = await grid.run(getLoadTool, input);
  expectSame(result);
  expect(grid.asked().some((url) => url.includes('moved'))).toBe(false);
  expect(result.structured.results).toMatchObject([{ sources: [{ source: 'EIA' }] }]);
});

it('retains the last fuel mix across midnight, observing the next timestamp and ceiling', async () => {
  const market = openMarket(create, NOW, (url) =>
    url.pathname.endsWith('20260914')
      ? Response.json({
          GenFuelMixes: {
            GenFuelMix: [
              { BeginDate: '2026-09-14T23:57:00-04:00', FuelCategory: 'Coal', GenMw: 71 },
            ],
          },
        })
      : fixtureSite(url),
  );
  const series = await generationSeries(market, key, range(start, '2026-09-15T04:25Z'), {
    rowsPerSeries: 2,
  });
  expect(rowsOf(series)).toMatchObject([
    { lengthSec: 524, mw: { coal: 71 } },
    { lengthSec: 418, mw: { nuclear: 3323 } },
  ]);
  expect(series.gaps).toMatchObject([
    { reason: 'row_ceiling', startMs: utc('2026-09-15T04:15:42Z') },
  ]);
});

it.each([
  ['2026-03-08T05:00Z', '2026-03-09T04:00Z', 276],
  ['2026-11-01T04:00Z', '2026-11-02T05:00Z', 300],
] as const)('counts each five-minute reading on %s', async (from, to, count) => {
  const readings = Array.from({ length: count }, (_, i) => ({
    BeginDate: new Date(utc(from) + i * 300000).toISOString(),
    LoadMw: 1000 + i,
  }));
  const market = openMarket(create, '2026-12-15T19:00Z', (url) =>
    url.pathname.includes('systemload')
      ? Response.json({ FiveMinSystemLoads: { FiveMinSystemLoad: readings } })
      : new Response(null, { status: 404 }),
  );
  const series = await loadSeries(market, key, range(from, to));
  expect(rowsOf(series)).toHaveLength(count);
  expect(series.gaps).toEqual([]);
});

it('reserves time for the public file when the optional service stalls', async () => {
  const market = openMarket(create, NOW, (url, request) =>
    url.host === host ? silence(request) : new Response(priceFile('final', '2026-09-15')),
  );
  const result = await priceSeries(market, HUB, 'real_time', range(start, end));
  expect(rowsOf(result)).toMatchObject([{ lengthSec: 3600 }]);
});

it('takes the latest preliminary price with components', async () => {
  const market = openMarket(create, '2026-09-15T04:04Z', fixtureSite);
  const result = await priceSeries(market, HUB, 'real_time', LATEST);
  expect(rowsOf(result)).toMatchObject([
    { lengthSec: 300, energy: 26.19, loss: 0.22, congestion: 0 },
  ]);
  expect(result.segments[0]?.revision).toBe('preliminary');
});

it('uses EIA for a whole future hour missing between ISO-NE forecasts', async () => {
  const forecasts = [
    { BeginDate: '2026-09-18T04:00:00Z', LoadMw: 234 },
    { BeginDate: '2026-09-18T06:00:00Z', LoadMw: 456 },
  ];
  const from = '2026-09-18T04:00Z';
  const to = '2026-09-18T07:00Z';
  const api = apiWith(hourly(from, to, () => [{ respondent: 'ISNE', type: 'DF', value: '333' }]));
  const grid = openGrid(
    NOW,
    {
      ...files,
      [HOSTS.eiaApi]: api,
      [host]: () => Response.json({ HourlyLoadForecasts: { HourlyLoadForecast: forecasts } }),
    },
    { ...account, eiaApiKey: 'example' },
  );
  const [load] = await grid.load(['ISNE'], range(from, to));
  expect(load?.segments.flatMap((s) => s.rows)).toMatchObject([
    { latestForecastMw: 234, dayAheadForecastMw: 333 },
    { dayAheadForecastMw: 333 },
    { latestForecastMw: 456, dayAheadForecastMw: 333 },
  ]);
  expect(load?.gaps).toEqual([]);
});

it('counts forecast-only hours against the row share without settling their demand', async () => {
  const market = openMarket(create, NOW, (url) =>
    url.pathname.includes('systemload') ? new Response(null, { status: 500 }) : fixtureSite(url),
  );
  const series = await loadSeries(market, key, range(start, '2026-09-15T06:00Z'), {
    rowsPerSeries: 1,
  });
  expect(rowsOf(series)).toEqual([
    { startMs: utc(start), lengthSec: 3600, latestForecastMw: 10580 },
  ]);
  expect(series.gaps).toMatchObject([
    { reason: 'upstream_unavailable', endMs: utc('2026-09-15T05:00Z') },
    { reason: 'row_ceiling', startMs: utc('2026-09-15T05:00Z') },
  ]);
});

it('limits five-minute demand to the row share', async () => {
  const market = openMarket(create, NOW, fixtureSite);
  const series = await loadSeries(market, key, range(start, end), { rowsPerSeries: 1 });
  expect(rowsOf(series)).toHaveLength(1);
  expect(series.gaps).toMatchObject([{ reason: 'row_ceiling', startMs: utc('2026-09-15T04:05Z') }]);
});

it('falls back to the latest available EIA hour on an account refusal', async () => {
  const api = apiWith(
    hourly('2026-09-17T14:00Z', '2026-09-17T15:00Z', () => [
      { respondent: 'ISNE', type: 'D', value: '14173' },
    ]),
  );
  const grid = openGrid(
    NOW,
    { ...files, [HOSTS.eiaApi]: api, [host]: status(401) },
    { ...account, eiaApiKey: 'example' },
  );
  const [load] = await grid.load(['ISNE'], LATEST);
  expect(load?.segments[0]?.rows).toMatchObject([{ demandMw: 14173 }]);
});
