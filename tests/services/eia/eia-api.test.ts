/**
 * @fileoverview EIA's API read through the service: what is asked for and when, what a reply becomes,
 * and what a reply that is no use becomes. The files around it are real rows of December 2026.
 * @module tests/services/eia/eia-api
 */

import { logger } from '@cyanheads/mcp-ts-core/utils';
import { describe, expect, it, vi } from 'vitest';
import type { GenerationRow, LoadRow, Series, Window } from '@/services/grid/types.js';
import { HOUR_MS, restoreClockAfterEach, utc } from '../../helpers/clock.js';
import {
  type Eia,
  type EiaSites,
  eiaFile,
  eiaFixture,
  openEia,
  regionRef,
} from '../../helpers/eia.js';
import { apiWith, hourly, periodEnding } from '../../helpers/eia-api.js';
import {
  gapsOf,
  isoMinute,
  LATEST,
  range,
  rowsOf,
  type Site,
  steps,
} from '../../helpers/market.js';
import { dropped, status } from '../../helpers/upstream.js';

restoreClockAfterEach();

const KEY = 'SECRET0KEY';
const NOW = '2026-12-23T18:00:00Z';

/** PJM's demand ends at 05:00 UTC on 12-22 and its forecast at 07:00. ISNE's rows end on 11-02. */
const BALANCE = { BALANCE_2026_Jul_Dec: eiaFile(eiaFixture('eia-balance-2026-jul-dec.csv')) };

/** Where ComEd lags a day behind Zone J. Rows of the July–December 2026 file. */
const SUBREGION = {
  SUBREGION_2026_Jul_Dec: eiaFile(
    `"Balancing Authority","Data Date","Hour Number","Sub-Region","Demand (MW)","Local Time at End of Hour","UTC Time at End of Hour"
NYIS,12/20/2026,23,ZONJ,5224,12/20/2026 11:00:00 PM,12/21/2026 4:00:00 AM
NYIS,12/20/2026,24,ZONJ,4946,12/21/2026 12:00:00 AM,12/21/2026 5:00:00 AM
NYIS,12/21/2026,23,ZONJ,5292,12/21/2026 11:00:00 PM,12/22/2026 4:00:00 AM
NYIS,12/21/2026,24,ZONJ,4981,12/22/2026 12:00:00 AM,12/22/2026 5:00:00 AM
PJM,12/20/2026,23,CE,10616,12/20/2026 11:00:00 PM,12/21/2026 4:00:00 AM
PJM,12/20/2026,24,CE,10289,12/21/2026 12:00:00 AM,12/21/2026 5:00:00 AM
PJM,12/21/2026,1,CE,,12/21/2026 1:00:00 AM,12/21/2026 6:00:00 AM
PJM,12/21/2026,2,CE,,12/21/2026 2:00:00 AM,12/21/2026 7:00:00 AM
`,
  ),
};

const open = (api: Site, files: EiaSites['files'] = BALANCE, key: string | undefined = KEY): Eia =>
  openEia(NOW, { api, files }, key);

async function loads(eia: Eia, keys: string[], window: Window) {
  const found = await eia.call((service, call) => service.load(keys.map(regionRef), window, call));
  expect([...found.keys()].sort()).toEqual([...keys].sort());
  return (key: string): Series<LoadRow> => found.get(key) ?? { gaps: [], segments: [] };
}

const load = async (eia: Eia, key: string, window: Window): Promise<Series<LoadRow>> =>
  (await loads(eia, [key], window))(key);

async function generation(eia: Eia, key: string, window: Window): Promise<Series<GenerationRow>> {
  const found = await eia.call((service, call) =>
    service.generation([regionRef(key)], window, call),
  );
  return found.get(key) ?? { gaps: [], segments: [] };
}

const demandOf = (series: Series<LoadRow>): string[] =>
  rowsOf(series).map(({ demandMw, startMs }) => `${isoMinute(startMs)} ${demandMw}`);

/** The API requests since the last look. */
const askedApi = (eia: Eia): URL[] =>
  eia
    .asked()
    .filter((line) => line.startsWith('GET https://api.eia.gov/'))
    .map((line) => new URL(line.slice('GET '.length)));

const facetsOf = ({ searchParams }: URL): string[] =>
  [...searchParams].flatMap(([name, value]) => {
    const facet = /^facets\[(\w+)\]\[\]$/.exec(name)?.[1];
    return facet ? [`${facet}=${value}`] : [];
  });

const hoursOf = ({ searchParams }: URL): string =>
  `${searchParams.get('start')}..${searchParams.get('end')}`;

/** Every line logged from here on, at any level. */
function catchLog(): () => string {
  const logged = (['debug', 'info', 'notice', 'warning', 'error'] as const).map((level) =>
    vi.spyOn(logger, level),
  );
  return () => JSON.stringify(logged.flatMap((level) => level.mock.calls));
}

/** The two hours after PJM's demand in the files. */
const AFTER_FILES = range('2026-12-22T05:00Z', '2026-12-22T07:00Z');

const pjm = (period: string) => [
  { respondent: 'PJM', type: 'D', value: String(90_000 + Number(period.slice(-2))) },
  { respondent: 'PJM', type: 'DF', value: '91000' },
  { respondent: 'PJM', type: 'TI', value: '-1200' },
];

describe('without a key', () => {
  it('sends the API nothing, and names the hour the files reach', async () => {
    const eia = openEia(NOW, { files: { ...BALANCE, ...SUBREGION } });
    const range2 = range('2026-12-22T05:00Z', '2026-12-23T05:00Z');
    const demand = await load(eia, 'PJM', range2);
    expect(demand.gaps).toEqual([
      {
        startMs: utc('2026-12-22T05:00Z'),
        endMs: utc('2026-12-23T05:00Z'),
        reason: 'needs_eia_key',
        availableThroughMs: utc('2026-12-22T05:00Z'),
      },
    ]);
    await generation(eia, 'PJM', range2);
    await load(eia, 'PJM:CE', range2);
    await load(eia, 'PJM', LATEST);
    await generation(eia, 'PJM', LATEST);
    expect(eia.asked()).toEqual(['GET BALANCE_2026_Jul_Dec', 'GET SUBREGION_2026_Jul_Dec']);
  });
});

describe('the request', () => {
  it('asks only for the hours after the files, by the end of each hour', async () => {
    const eia = open(apiWith(hourly('2026-12-20T00:00Z', '2026-12-23T18:00Z', pjm)));
    await load(eia, 'PJM', range('2026-12-22T02:00Z', '2026-12-22T09:00Z'));
    const [url, ...more] = askedApi(eia);
    expect(more).toEqual([]);
    expect(url?.pathname).toBe('/v2/electricity/rto/region-data/data/');
    expect(url && facetsOf(url)).toEqual(['respondent=PJM', 'type=D', 'type=DF', 'type=TI']);
    // The files end with the hour labeled 05.
    expect(url && hoursOf(url)).toBe('2026-12-22T06..2026-12-22T09');
    expect(url?.searchParams.get('frequency')).toBe('hourly');
    expect(url?.searchParams.get('api_key')).toBe(KEY);
  });

  it('names this server and its address', async () => {
    const eia = open(apiWith([]));
    await load(eia, 'PJM', LATEST);
    expect(eia.requests.at(-1)?.headers.get('user-agent')).toMatch(
      /^us-grid-mcp-server\/\d+\.\d+\.\d+ \(\+https:\/\/github\.com\/cyanheads\/us-grid-mcp-server\)$/,
    );
  });

  it('is not sent when the files have every hour', async () => {
    const eia = open(apiWith([]));
    const series = await load(eia, 'PJM', range('2026-12-22T02:00Z', '2026-12-22T05:00Z'));
    expect(demandOf(series)).toEqual([
      '2026-12-22T02:00Z 103068',
      '2026-12-22T03:00Z 99884',
      '2026-12-22T04:00Z 97757',
    ]);
    expect(askedApi(eia)).toEqual([]);
  });
});

describe('a reply', () => {
  it('becomes hourly rows that start an hour before their label', async () => {
    const eia = open(apiWith(hourly('2026-12-20T00:00Z', '2026-12-23T18:00Z', pjm)));
    const series = await load(eia, 'PJM', AFTER_FILES);
    expect(series.gaps).toEqual([]);
    expect(rowsOf(series)).toEqual([
      {
        startMs: utc('2026-12-22T05:00Z'),
        lengthSec: 3600,
        demandMw: 90_006,
        dayAheadForecastMw: 91_000,
        netInterchangeMw: -1200,
      },
      {
        startMs: utc('2026-12-22T06:00Z'),
        lengthSec: 3600,
        demandMw: 90_007,
        dayAheadForecastMw: 91_000,
        netInterchangeMw: -1200,
      },
    ]);
  });

  it('is credited by an address without the key, as numbers nobody adjusted', async () => {
    const eia = open(apiWith(hourly('2026-12-20T00:00Z', '2026-12-23T18:00Z', pjm)));
    const { segments } = await load(eia, 'PJM', AFTER_FILES);
    expect(segments).toHaveLength(1);
    expect(segments[0]).toMatchObject({
      basis: 'eia_as_reported',
      nativeLengthSec: 3600,
      sources: [{ source: 'EIA', url: 'https://api.eia.gov/v2/electricity/rto/region-data/data/' }],
    });
  });

  it('keeps 0 apart from a value that is null, empty, or left out', async () => {
    const values = ['0', '', null, undefined];
    const rows = hourly('2026-12-22T05:00Z', '2026-12-22T09:00Z', (period) => {
      const value = values[Number(period.slice(-2)) - 6];
      return [{ respondent: 'PJM', type: 'D', ...(value !== undefined && { value }) }];
    });
    const series = await load(
      open(apiWith(rows)),
      'PJM',
      range('2026-12-22T05:00Z', '2026-12-22T09:00Z'),
    );
    expect(demandOf(series).filter((row) => row.endsWith(' 0'))).toEqual(['2026-12-22T05:00Z 0']);
    expect(gapsOf(series)).toEqual(['not_published_yet 2026-12-22T06:00Z..2026-12-22T09:00Z']);
  });

  it('without rows means the hours are not published yet', async () => {
    const series = await load(open(apiWith([])), 'PJM', AFTER_FILES);
    expect(demandOf(series).filter((row) => !row.endsWith('undefined'))).toEqual([]);
    expect(gapsOf(series)).toEqual(['not_published_yet 2026-12-22T05:00Z..2026-12-22T07:00Z']);
  });
});

describe('the fuel mix', () => {
  // Codes and names as EIA's API has been seen to spell them by other clients.
  const fuels: [code: string, name: string, mw: string][] = [
    ['NG', 'Natural Gas', '42000'],
    ['SUN', 'Solar', '3000'],
    ['SNB', 'Solar Battery', '200'],
    ['WNB', 'Wind Battery', '70'],
    ['BAT', 'Battery', '-150'],
    ['OIL', 'Petroleum', '300'],
    ['WAT', 'Hydro', '1900'],
    ['COL', 'Coal', '0'],
  ];
  const mix = (respondent: string, rows = fuels) =>
    rows.map(([fueltype, name, value]) => ({ respondent, fueltype, 'type-name': name, value }));

  it('adds what one fuel has under two names, and keeps charging negative', async () => {
    const eia = open(apiWith(hourly('2026-12-22T05:00Z', '2026-12-22T06:00Z', () => mix('PJM'))));
    const series = await generation(eia, 'PJM', range('2026-12-22T05:00Z', '2026-12-22T06:00Z'));
    expect(rowsOf(series).map(({ mw }) => mw)).toEqual([
      {
        natural_gas: 42_000,
        solar: 3_200,
        wind: 70,
        battery: -150,
        oil: 300,
        hydro: 1_900,
        coal: 0,
      },
    ]);
    const [url] = askedApi(eia);
    expect(url?.pathname).toBe('/v2/electricity/rto/fuel-type-data/data/');
    expect(url && facetsOf(url)).toEqual(['respondent=PJM']);
  });

  it('counts a code once when it comes under two spellings', async () => {
    const twice: typeof fuels = [
      ['BAT', 'Battery', '500'],
      ['BAT', 'Battery storage', '500'],
    ];
    const rows = hourly('2026-12-22T05:00Z', '2026-12-22T06:00Z', () => mix('PJM', twice));
    const series = await generation(
      open(apiWith(rows)),
      'PJM',
      range('2026-12-22T05:00Z', '2026-12-22T06:00Z'),
    );
    expect(rowsOf(series).map(({ mw }) => mw)).toEqual([{ battery: 500 }]);
  });

  // Every name the API listed on 2026-12-24. Some codes have two.
  it.each([
    ['BAT', 'Battery', 'battery'],
    ['BAT', 'Battery storage', 'battery'],
    ['COL', 'Coal', 'coal'],
    ['GEO', 'Geothermal', 'geothermal'],
    ['NG', 'Natural Gas', 'natural_gas'],
    ['NUC', 'Nuclear', 'nuclear'],
    ['OES', 'Other energy storage', 'other_storage'],
    ['OIL', 'Petroleum', 'oil'],
    ['OTH', 'Other', 'other'],
    ['PS', 'Pumped Storage', 'pumped_storage'],
    ['PS', 'Pumped storage', 'pumped_storage'],
    ['SNB', 'Solar Battery', 'solar'],
    ['SNB', 'Solar with integrated battery storage', 'solar'],
    ['SUN', 'Solar', 'solar'],
    ['UES', 'Unknown Energy', 'other_storage'],
    ['UES', 'Unknown energy storage', 'other_storage'],
    ['UNK', 'Unknown', 'unknown'],
    ['WAT', 'Hydro', 'hydro'],
    ['WNB', 'Wind with integrated battery storage', 'wind'],
    ['WND', 'Wind', 'wind'],
  ])('knows %s, %s', async (fueltype, name, fuel) => {
    const logged = vi.spyOn(logger, 'warning');
    const rows = hourly('2026-12-22T05:00Z', '2026-12-22T06:00Z', () => [
      { respondent: 'PJM', fueltype, 'type-name': name, value: '500' },
    ]);
    const window = range('2026-12-22T05:00Z', '2026-12-22T06:00Z');
    expect(rowsOf(await generation(open(apiWith(rows)), 'PJM', window))).toMatchObject([
      { mw: { [fuel]: 500 } },
    ]);
    expect(logged).not.toHaveBeenCalled();
  });

  it('counts a fuel it does not know as unknown, and logs its name', async () => {
    const warning = vi.spyOn(logger, 'warning');
    const odd: typeof fuels = [
      ['UNK', 'Unknown', '10'],
      ['H2', 'Hydrogen', '25'],
    ];
    const rows = hourly('2026-12-22T05:00Z', '2026-12-22T06:00Z', () => mix('PJM', odd));
    const series = await generation(
      open(apiWith(rows)),
      'PJM',
      range('2026-12-22T05:00Z', '2026-12-22T06:00Z'),
    );
    expect(rowsOf(series).map(({ mw }) => mw)).toEqual([{ unknown: 35 }]);
    expect(warning.mock.calls.map(([message]) => message)).toEqual([
      expect.stringContaining('Hydrogen'),
    ]);
  });

  it('is not asked for past the hour that is running', async () => {
    const eia = open(apiWith([]));
    const series = await generation(eia, 'PJM', range('2026-12-23T16:00Z', '2026-12-25T00:00Z'));
    expect(askedApi(eia).map(hoursOf)).toEqual(['2026-12-23T17..2026-12-23T19']);
    expect(gapsOf(series)).toEqual(['not_published_yet 2026-12-23T16:00Z..2026-12-25T00:00Z']);
  });
});

describe('pages', () => {
  /** Hours since 2019 began, so that no two hours of one table have the same value. */
  const count = (period: string): number =>
    (utc(`${period}:00Z`) - utc('2019-01-01T00:00Z')) / HOUR_MS;
  const halfYear = hourly('2019-01-01T00:00Z', '2019-07-02T00:00Z', (period) => [
    { respondent: 'PJM', type: 'D', value: String(count(period)) },
    { respondent: 'PJM', type: 'DF', value: '1' },
    { respondent: 'PJM', type: 'TI', value: '2' },
  ]);
  /** January through June 2019, 4,343 hours in New York, whose file EIA refuses. */
  const window = range('2019-01-01T05:00Z', '2019-07-01T04:00Z');
  const files = { BALANCE_2019_Jan_Jun: status(404) };

  it('follow each other without a hole or an hour twice, none past 5,000 rows', async () => {
    const eia = open(apiWith(halfYear), files);
    const series = await load(eia, 'PJM', window);
    expect(askedApi(eia).map(hoursOf)).toEqual([
      '2019-01-01T06..2019-03-11T15',
      '2019-03-11T16..2019-05-20T01',
      '2019-05-20T02..2019-07-01T04',
    ]);
    const rows = rowsOf(series);
    expect(rows).toHaveLength(4_343);
    expect(rows.map(({ startMs }) => isoMinute(startMs))).toEqual(
      steps('2019-01-01T05:00Z', '2019-07-01T04:00Z', 60),
    );
    // The first hour is labeled 06 on 1 January, and the last one 04 on 1 July.
    expect(rows.at(0)?.demandMw).toBe(6);
    expect(rows.at(-1)?.demandMw).toBe(4_348);
    expect(
      rows.every(({ demandMw, startMs }) => demandMw === count(periodEnding(startMs + HOUR_MS))),
    ).toBe(true);
    expect(series.gaps).toEqual([]);
  });

  it('are shorter for more regions', async () => {
    const eia = open(apiWith([]), files);
    await loads(eia, ['PJM', 'NYIS', 'ISNE', 'MISO', 'SWPP', 'ERCO', 'CISO', 'TVA'], window);
    // 24 rows an hour leave room for 208 hours.
    expect(askedApi(eia).slice(0, 2).map(hoursOf)).toEqual([
      '2019-01-01T06..2019-01-09T21',
      '2019-01-09T22..2019-01-18T13',
    ]);
  });

  it('leave a gap of their own length when one fails', async () => {
    const answer = apiWith(halfYear);
    const eia = open(
      (url, request) =>
        url.searchParams.get('start') === '2019-03-11T16' ? status(404)() : answer(url, request),
      files,
    );
    const series = await load(eia, 'PJM', window);
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2019-03-11T15:00Z..2019-05-20T01:00Z']);
    expect(rowsOf(series)).toHaveLength(4_343 - 1_666);
  });

  it('that were answered stay when the key is refused on another', async () => {
    const answer = apiWith(halfYear);
    const eia = open(
      (url, request) =>
        url.searchParams.get('start') === '2019-03-11T16' ? status(403)() : answer(url, request),
      files,
    );
    const series = await load(eia, 'PJM', window);
    // The file is what failed, and may be back, so that stays the reason.
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2019-03-11T15:00Z..2019-05-20T01:00Z']);
    expect(rowsOf(series)).toHaveLength(4_343 - 1_666);
  });

  it('cut short by the API are not taken for the whole', async () => {
    // As if EIA counted more rows an hour than its documentation has.
    const crowded = hourly('2026-12-22T00:00Z', '2026-12-23T18:00Z', () =>
      Array.from({ length: 200 }, () => ({ respondent: 'PJM', type: 'D', value: '1' })),
    );
    const eia = open(apiWith(crowded));
    const error = vi.spyOn(logger, 'error');
    const series = await load(eia, 'PJM', range('2026-12-22T05:00Z', '2026-12-23T18:00Z'));
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-22T05:00Z..2026-12-23T18:00Z']);
    expect(rowsOf(series).filter(({ demandMw }) => demandMw !== undefined)).toEqual([]);
    expect(error.mock.calls.map(([message]) => message)).toEqual([
      expect.stringContaining('5000 of 7400 rows'),
    ]);
  });
});

describe('a refused key', () => {
  it.each([401, 403])('is no key, after status %i', async (code) => {
    const error = vi.spyOn(logger, 'error');
    const eia = open(status(code, {}, '{"error":{"code":"API_KEY_INVALID"}}'));
    const series = await load(eia, 'PJM', range('2026-12-22T04:00Z', '2026-12-22T09:00Z'));
    // The files' own rows are still there, with their forecast.
    expect(demandOf(series)).toEqual([
      '2026-12-22T04:00Z 97757',
      '2026-12-22T05:00Z undefined',
      '2026-12-22T06:00Z undefined',
    ]);
    expect(series.gaps).toEqual([
      {
        startMs: utc('2026-12-22T05:00Z'),
        endMs: utc('2026-12-22T09:00Z'),
        reason: 'needs_eia_key',
        availableThroughMs: utc('2026-12-22T05:00Z'),
      },
    ]);
    expect(askedApi(eia)).toHaveLength(1);

    // Whoever runs the server is told once, by the name of the setting.
    await load(eia, 'PJM', AFTER_FILES);
    await load(eia, 'PJM', LATEST);
    const lines = error.mock.calls.map(([message]) => message);
    expect(lines).toEqual([expect.stringContaining('EIA_API_KEY')]);
  });
});

describe('a rate limit', () => {
  it('names the wait, and is left alone until it has passed', async () => {
    const eia = open(status(429, { 'retry-after': '90' }));
    const series = await load(eia, 'PJM', AFTER_FILES);
    expect(series.gaps).toEqual([
      {
        startMs: utc('2026-12-22T05:00Z'),
        endMs: utc('2026-12-22T07:00Z'),
        reason: 'upstream_unavailable',
        retryAfterSec: 90,
      },
    ]);
    expect(askedApi(eia)).toHaveLength(1);

    eia.sites = {
      ...eia.sites,
      api: apiWith(hourly('2026-12-22T05:00Z', '2026-12-22T07:00Z', pjm)),
    };
    const [again] = (await load(eia, 'PJM', AFTER_FILES)).gaps;
    expect(again?.retryAfterSec).toBeGreaterThan(45);
    expect(askedApi(eia)).toEqual([]);

    await vi.advanceTimersByTimeAsync(90_000);
    expect(demandOf(await load(eia, 'PJM', AFTER_FILES))).toEqual([
      '2026-12-22T05:00Z 90006',
      '2026-12-22T06:00Z 90007',
    ]);
  });
});

describe('a reply that is no use', () => {
  const repeated = (url: URL) => ({
    command: url.pathname,
    params: Object.fromEntries(url.searchParams),
  });
  const failing =
    (code: number): Site =>
    (url) =>
      Response.json({ error: `Bad call ${url}`, code, request: repeated(url) }, { status: code });

  const NEEDS_KEY = 'needs_eia_key 2026-12-22T05:00Z..2026-12-22T07:00Z';
  const FAILED = 'upstream_unavailable 2026-12-22T05:00Z..2026-12-22T07:00Z';

  // Both error bodies: the API's own, and that of the gateway in front of it.
  it.each<[string, Site, string]>([
    ['status 400', failing(400), FAILED],
    ['status 401', failing(401), NEEDS_KEY],
    ['status 403', failing(403), NEEDS_KEY],
    ['status 404', failing(404), FAILED],
    ['status 429', failing(429), FAILED],
    ['status 500', failing(500), FAILED],
    ['status 502', failing(502), FAILED],
    ['status 200 with an error', failing(200), FAILED],
    [
      'status 200 with an error object',
      (url) => Response.json({ error: { code: 'API_KEY_INVALID', message: `Bad call ${url}` } }),
      FAILED,
    ],
    [
      'a page',
      (url) => new Response(`<html>${url}</html>`, { headers: { 'content-type': 'text/html' } }),
      FAILED,
    ],
    ['text that is not JSON', (url) => new Response(`oops ${url}`), FAILED],
    [
      'another shape',
      (url) => Response.json({ response: { total: 'x', data: [{ [url.href]: 1 }] } }),
      FAILED,
    ],
    [
      'a period that is no hour',
      (url) =>
        Response.json({
          response: {
            total: 1,
            data: [{ period: url.href, respondent: 'PJM', type: 'D', value: '1' }],
          },
        }),
      FAILED,
    ],
    [
      'a value that is no number',
      (url) =>
        Response.json({
          response: {
            total: 1,
            data: [{ period: '2026-12-22T06', respondent: 'PJM', type: 'D', value: url.href }],
          },
        }),
      FAILED,
    ],
    ['a dropped connection', dropped, FAILED],
    [
      'an error that quotes the address',
      (url) => Promise.reject(new TypeError(`fetch failed: ${url}`)),
      FAILED,
    ],
  ])('%s is a gap, and the key shows nowhere', async (_, api, gap) => {
    const log = catchLog();
    const eia = open(api);
    const series = await load(eia, 'PJM', AFTER_FILES);
    expect(gapsOf(series)).toEqual([gap]);
    // The forecast the files have for these hours stays.
    expect(rowsOf(series).map(({ dayAheadForecastMw }) => dayAheadForecastMw)).toEqual([
      90_766, 90_119,
    ]);
    expect(rowsOf(series).every(({ demandMw }) => demandMw === undefined)).toBe(true);
    const latest = await load(eia, 'PJM', LATEST);
    expect(rowsOf(latest)).toEqual([]);
    expect(log()).toMatch(/EIA/);
    expect(JSON.stringify([series, latest]) + log()).not.toContain(KEY);
  });
});

describe('a sub-region', () => {
  const parts = hourly('2026-12-21T00:00Z', '2026-12-23T18:00Z', (period) => [
    { parent: 'PJM', subba: 'CE', value: `1${period.slice(-2)}` },
    { parent: 'NYIS', subba: 'ZONJ', value: `2${period.slice(-2)}` },
    // The two facets cross, so a part of the other parent with the same code comes too.
    { parent: 'NYIS', subba: 'CE', value: '9999' },
    { parent: 'PJM', subba: 'ZONJ', value: '9999' },
  ]);

  it('goes on in the API where its own rows in the file end', async () => {
    const eia = open(apiWith(parts), SUBREGION);
    const series = await load(eia, 'PJM:CE', range('2026-12-21T03:00Z', '2026-12-21T07:00Z'));
    expect(demandOf(series)).toEqual([
      '2026-12-21T03:00Z 10616',
      '2026-12-21T04:00Z 10289',
      '2026-12-21T05:00Z 106',
      '2026-12-21T06:00Z 107',
    ]);
    expect(series.gaps).toEqual([]);
    const [url] = askedApi(eia);
    expect(url?.pathname).toBe('/v2/electricity/rto/region-sub-ba-data/data/');
    expect(url && facetsOf(url)).toEqual(['parent=PJM', 'subba=CE']);
    expect(url && hoursOf(url)).toBe('2026-12-21T06..2026-12-21T07');
    // Neither has an adjusted column, so it is one kind of number from two reports.
    expect(series.segments.map(({ basis, sources }) => [basis, sources.length])).toEqual([
      ['eia_as_reported', 2],
    ]);
  });

  it('never gets the rows of a part with its code elsewhere', async () => {
    const eia = open(apiWith(parts), SUBREGION);
    const series = await loads(
      eia,
      ['PJM:CE', 'NYIS:ZONJ'],
      range('2026-12-22T05:00Z', '2026-12-22T07:00Z'),
    );
    expect(demandOf(series('PJM:CE'))).toEqual(['2026-12-22T05:00Z 106', '2026-12-22T06:00Z 107']);
    expect(demandOf(series('NYIS:ZONJ'))).toEqual([
      '2026-12-22T05:00Z 206',
      '2026-12-22T06:00Z 207',
    ]);
  });

  it('shares a page with the rows its codes bring along', async () => {
    // Two parents and two codes are four rows an hour, so 1,400 hours don't fit one page.
    const codes = ['PJM', 'NYIS'].flatMap((parent) =>
      ['CE', 'ZONJ'].map((subba) => ({ parent, subba, value: '1' })),
    );
    const eia = open(apiWith(hourly('2019-01-01T00:00Z', '2019-04-01T00:00Z', () => codes)), {
      SUBREGION_2019_Jan_Jun: status(404),
    });
    const series = await loads(
      eia,
      ['PJM:CE', 'NYIS:ZONJ'],
      range('2019-01-02T00:00Z', '2019-03-01T08:00Z'),
    );
    expect(askedApi(eia)).toHaveLength(2);
    for (const key of ['PJM:CE', 'NYIS:ZONJ']) {
      expect(series(key).gaps).toEqual([]);
      expect(rowsOf(series(key))).toHaveLength(1_400);
    }
  });

  it('has no fuel mix, with a key or without', async () => {
    const eia = open(apiWith(parts), SUBREGION);
    expect(gapsOf(await generation(eia, 'PJM:CE', AFTER_FILES))).toEqual([
      'missing_upstream 2026-12-22T05:00Z..2026-12-22T07:00Z',
    ]);
    expect(eia.asked()).toEqual([]);
  });
});

describe('in place of a file that failed', () => {
  const rows = hourly('2018-12-01T00:00Z', '2019-01-02T00:00Z', pjm);

  it('gives the hours the file had, as reported', async () => {
    const eia = open(apiWith(hourly('2026-12-20T00:00Z', '2026-12-23T18:00Z', pjm)), {
      BALANCE_2026_Jul_Dec: status(404),
    });
    const series = await load(eia, 'PJM', range('2026-12-22T03:00Z', '2026-12-22T05:00Z'));
    expect(demandOf(series)).toEqual(['2026-12-22T03:00Z 90004', '2026-12-22T04:00Z 90005']);
    expect(series.segments.map(({ basis }) => basis)).toEqual(['eia_as_reported']);
    expect(series.gaps).toEqual([]);
  });

  it('leaves the failure as the reason where the API has nothing either', async () => {
    const eia = open(apiWith([]), { BALANCE_2026_Jul_Dec: status(404) });
    const series = await load(eia, 'PJM', range('2026-12-22T03:00Z', '2026-12-22T05:00Z'));
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-22T03:00Z..2026-12-22T05:00Z']);
  });

  it('is not asked for hours before 2019, which it does not have', async () => {
    const eia = open(apiWith(rows), { BALANCE_2018_Jul_Dec: status(404) });
    const series = await load(eia, 'PJM', range('2018-12-31T20:00Z', '2019-01-01T03:00Z'));
    expect(askedApi(eia).map(hoursOf)).toEqual(['2019-01-01T01..2019-01-01T03']);
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2018-12-31T20:00Z..2019-01-01T00:00Z']);
    expect(demandOf(series)).toEqual([
      '2019-01-01T00:00Z 90001',
      '2019-01-01T01:00Z 90002',
      '2019-01-01T02:00Z 90003',
    ]);
  });
});

/**
 * The API as it was at 12:40 UTC on 2026-12-24, moved to `NOW`: before an authority has reported an
 * hour, its demand is 0, the forecast, or the hour before once more.
 */
describe('demand that stands in for an hour not reported yet', () => {
  /** PJM's demand by the end of each hour, up to 18:00, with a forecast of 93,334 throughout. */
  const demand = (values: Readonly<Record<string, number>>, from = '2026-12-23T00:00Z') =>
    apiWith(
      hourly(from, '2026-12-23T18:00Z', (period) => [
        { respondent: 'PJM', type: 'D', value: String(values[period.slice(-2)] ?? 80_000) },
        { respondent: 'PJM', type: 'DF', value: '93334' },
        { respondent: 'PJM', type: 'TI', value: '1039' },
      ]),
    );

  it.each([
    ['0', { 16: 80_694, 17: 82_125, 18: 0 }],
    ['the forecast', { 16: 80_694, 17: 82_125, 18: 93_334 }],
    ['the hour before once more', { 16: 80_694, 17: 82_125, 18: 82_125 }],
  ])('is never the latest: %s', async (_, values) => {
    const series = await load(open(demand(values)), 'PJM', LATEST);
    expect(demandOf(series)).toEqual(['2026-12-23T16:00Z 82125']);
  });

  it('leaves the forecast of its hour, which is not published yet', async () => {
    const values = { 14: 80_000, 15: 80_694, 16: 82_125, 17: 93_334, 18: 0 };
    const window = range('2026-12-23T14:00Z', '2026-12-23T18:00Z');
    const series = await load(open(demand(values)), 'PJM', window);
    expect(demandOf(series)).toEqual([
      '2026-12-23T14:00Z 80694',
      '2026-12-23T15:00Z 82125',
      '2026-12-23T16:00Z undefined',
      '2026-12-23T17:00Z undefined',
    ]);
    expect(rowsOf(series).at(-1)).toMatchObject({
      dayAheadForecastMw: 93_334,
      netInterchangeMw: 1_039,
    });
    expect(gapsOf(series)).toEqual(['not_published_yet 2026-12-23T16:00Z..2026-12-23T18:00Z']);
  });

  it('is only what comes after the last hour reported', async () => {
    const values = { 14: 80_000, 15: 93_334, 16: 80_694, 17: 80_694, 18: 82_125 };
    const window = range('2026-12-23T14:00Z', '2026-12-23T18:00Z');
    const series = await load(open(demand(values)), 'PJM', window);
    expect(demandOf(series).map((row) => row.split(' ')[1])).toEqual([
      '93334',
      '80694',
      '80694',
      '82125',
    ]);
    expect(series.gaps).toEqual([]);
  });

  it('is not looked for in hours that ended more than 12 hours ago', async () => {
    const values = { '05': 80_694, '06': 93_334 };
    const window = range('2026-12-23T04:00Z', '2026-12-23T06:00Z');
    const series = await load(open(demand(values)), 'PJM', window);
    // At 18:00 the hour that ended at 06:00 is still within them, and an hour later it isn't.
    expect(demandOf(series)[1]).toBe('2026-12-23T05:00Z undefined');
    const later = openEia('2026-12-23T19:00:00Z', { api: demand(values), files: BALANCE }, KEY);
    expect(demandOf(await load(later, 'PJM', window))[1]).toBe('2026-12-23T05:00Z 93334');
  });
});

describe('a call that runs out of time', () => {
  it('on a file asks the API for nothing more, whose hours would come after it', async () => {
    const eia = open(apiWith(hourly('2026-12-20T00:00Z', '2026-12-23T18:00Z', pjm)));
    // The current file is held from here on, and the older one is not.
    await load(eia, 'PJM', range('2026-12-22T02:00Z', '2026-12-22T05:00Z'));
    eia.asked();
    const found = await eia.call(
      (service, call) =>
        service.load([regionRef('PJM')], range('2026-06-30T00:00Z', '2026-12-22T07:00Z'), call),
      { remainingMs: () => 1_500 },
    );
    expect(eia.asked()).toEqual([]);
    const series = found.get('PJM') ?? { gaps: [], segments: [] };
    expect(rowsOf(series)).toEqual([]);
    expect(gapsOf(series)).toEqual(['time_budget 2026-06-30T00:00Z..2026-12-22T07:00Z']);
  });
});

describe('the latest hour', () => {
  const upTo = (end: string) =>
    apiWith([
      ...hourly('2026-12-20T00:00Z', end, (period) =>
        pjm(period).filter(({ type }) => type === 'D'),
      ),
      ...hourly('2026-12-20T00:00Z', '2026-12-25T05:00Z', () => [
        { respondent: 'PJM', type: 'DF', value: '91000' },
        // Seminole files a forecast and no demand here.
        { respondent: 'SEC', type: 'DF', value: '1500' },
      ]),
    ]);

  it('is the newest with demand, whatever the forecast reaches, and needs no file', async () => {
    const eia = open(upTo('2026-12-23T16:00Z'));
    const series = await load(eia, 'PJM', LATEST);
    expect(rowsOf(series)).toEqual([
      {
        startMs: utc('2026-12-23T15:00Z'),
        lengthSec: 3600,
        demandMw: 90_016,
        dayAheadForecastMw: 91_000,
      },
    ]);
    expect(series.gaps).toEqual([]);
    expect(series.segments[0]?.span).toEqual({
      startMs: utc('2026-12-23T15:00Z'),
      endMs: utc('2026-12-23T16:00Z'),
    });
    expect(eia.asked()).toHaveLength(1);
  });

  it('is not published yet for a region without demand in two days', async () => {
    const eia = open(upTo('2026-12-23T16:00Z'));
    const series = await loads(eia, ['PJM', 'SEC'], LATEST);
    expect(demandOf(series('PJM'))).toEqual(['2026-12-23T15:00Z 90016']);
    expect(gapsOf(series('SEC'))).toEqual([
      'not_published_yet 2026-12-21T19:00Z..2026-12-23T19:00Z',
    ]);
    expect(rowsOf(series('SEC'))).toEqual([]);
  });

  it('is found for a sub-region and for a fuel mix too', async () => {
    const eia = open(
      apiWith([
        ...hourly('2026-12-20T00:00Z', '2026-12-23T12:00Z', () => [
          { parent: 'PJM', subba: 'CE', value: '11000' },
        ]),
        ...hourly('2026-12-20T00:00Z', '2026-12-23T05:00Z', () => [
          { respondent: 'PJM', fueltype: 'NUC', 'type-name': 'Nuclear', value: '31800' },
        ]),
      ]),
    );
    expect(demandOf(await load(eia, 'PJM:CE', LATEST))).toEqual(['2026-12-23T11:00Z 11000']);
    const mix = await generation(eia, 'PJM', LATEST);
    expect(rowsOf(mix)).toEqual([
      { startMs: utc('2026-12-23T04:00Z'), lengthSec: 3600, mw: { nuclear: 31_800 } },
    ]);
  });

  it('is never an older hour because the page with the newest failed', async () => {
    // Forty regions take two pages for 48 hours.
    const codes =
      'AECI AVA AZPS BANC BPAT CISO CPLE CPLW DUK EPE ERCO FMPP FPC FPL GVL HST IID IPCO ISNE JEA LDWP LGEE MISO NEVP NWMT NYIS PACE PACW PGE PJM PNM PSCO PSEI SC SCEG SCL SEC SOCO SPA SRP'.split(
        ' ',
      );
    const rows = hourly('2026-12-20T00:00Z', '2026-12-23T17:00Z', () =>
      codes.map((respondent) => ({ respondent, type: 'D', value: '5000' })),
    );
    const answer = apiWith(rows);
    const eia = open((url, request) =>
      (url.searchParams.get('end') ?? '') >= '2026-12-23T16' ? status(404)() : answer(url, request),
    );
    const series = await loads(eia, codes, LATEST);
    expect(askedApi(eia)).toHaveLength(2);
    for (const code of codes) {
      expect(rowsOf(series(code))).toEqual([]);
      expect(gapsOf(series(code))).toEqual([
        'upstream_unavailable 2026-12-21T19:00Z..2026-12-23T19:00Z',
      ]);
    }
  });

  it('needs a key again once EIA refuses this one', async () => {
    const eia = open(status(403));
    const series = await load(eia, 'PJM', LATEST);
    expect(series.gaps).toEqual([
      {
        startMs: utc('2026-12-23T18:00Z'),
        endMs: utc('2026-12-23T19:00Z'),
        reason: 'needs_eia_key',
        availableThroughMs: utc('2026-12-22T05:00Z'),
      },
    ]);
  });
});
