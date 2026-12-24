/**
 * @fileoverview The conditions tool from arguments to both sides of its result, over the real
 * services and a made-up network: each block with its own time and source, what a failed or missing
 * block leaves of the others, places inside a region, and lists of regions.
 * @module tests/mcp-server/tools/definitions/get-conditions.tool
 */

import { describe, expect, it } from 'vitest';
import { getConditionsTool } from '@/mcp-server/tools/definitions/get-conditions.tool.js';
import { restoreClockAfterEach, utc } from '../../../helpers/clock.js';
import { eiaFixture } from '../../../helpers/eia.js';
import { apiTables, apiWith, hourly } from '../../../helpers/eia-api.js';
import { fixtureBytes } from '../../../helpers/fixtures.js';
import type { Site } from '../../../helpers/market.js';
import { type Answer, absent, stamp } from '../../../helpers/nyiso.js';
import { type Surfaces, toldError } from '../../../helpers/surfaces.js';
import {
  ERCOT_HOST,
  ercotHost,
  eventsFile,
  expectSame,
  flatOasis,
  nyisoSite,
  oasisHost,
} from '../../../helpers/tool-sites.js';
import { down, status } from '../../../helpers/upstream.js';
import { balanceFile, eiaHost, HOSTS, openGrid, outlookHost } from '../../../helpers/whole-grid.js';

restoreClockAfterEach();

/** 17:15 on a Wednesday in New York. */
const NOW = '2026-12-23T22:15Z';
const CALM = 'Start of day system state is NORMAL, no alerts';

interface Block {
  available_through?: string;
  guidance?: string;
  outcome: string;
  [field: string]: unknown;
}
interface Result {
  candidates?: { id: string }[];
  demand?: Block;
  generation?: Block;
  outcome: string;
  peak?: Block;
  prices?: Block[];
  region?: { id: string; note?: string };
  requested: string;
  sources?: { blocks: string[]; report: string; url: string }[];
  status?: Block;
}

/** The results of a call, once its text has been checked to hold the same. */
function resultsIn(surfaces: Surfaces): Result[] {
  expectSame(surfaces);
  return surfaces.structured.results as Result[];
}
function only(surfaces: Surfaces): Result {
  const [result, ...others] = resultsIn(surfaces);
  if (!result || others.length > 0) throw new Error(`${others.length + 1} results.`);
  return result;
}

/** NYISO with its status, and EIA's files as they were, whose last day is 2026-12-21. */
const sites = (others: Readonly<Record<string, Answer>> = {}) => ({
  [HOSTS.nyiso]: nyisoSite(NOW, { others: { ...eventsFile(NOW, CALM), ...others } }),
  [HOSTS.eiaFiles]: eiaHost({
    BALANCE_2026_Jul_Dec: eiaFixture('eia-balance-20261221-three-regions.csv'),
  }),
});

describe('a region with an operator’s feeds', () => {
  it('has every block, each with its time and source', async () => {
    // Every hour of the UTC day adds 1,100 MW of demand, 1,000 of forecast, 50 of nuclear, 10 of wind.
    const result = only(
      await openGrid(NOW, sites()).run(getConditionsTool, { regions: ['New York'] }),
    );
    expect(result.outcome).toBe('ok');
    expect(result.demand).toEqual({
      outcome: 'ok',
      demand_mw: 24_200,
      forecast_mw: 22_007,
      forecast_kind: 'day_ahead',
      error_mw: 2_193,
      as_of: '2026-12-23T22:10:00Z',
      source: 'NYISO',
    });
    expect(result.peak).toMatchObject({
      outcome: 'ok',
      forecast_peak_mw: 23_007,
      interval_start: '2026-12-23T23:00:00Z',
      interval_start_local: '2026-12-23T18:00:00-05:00',
      observed_peak_mw: 24_200,
      observed_at: '2026-12-23T22:00:00Z',
      observed_at_local: '2026-12-23T17:00:00-05:00',
      source: 'NYISO',
    });
    expect(result.generation).toEqual({
      outcome: 'ok',
      mw: { nuclear: 1_100, wind: 220 },
      shares: { nuclear: 0.8333, wind: 0.1667 },
      total_mw: 1_320,
      as_of: '2026-12-23T22:10:00Z',
      source: 'NYISO',
    });
    // NYISO has no hub, so western New York, the Hudson Valley, and New York City.
    expect(result.prices?.map(({ location_id, real_time }) => [location_id, real_time])).toEqual(
      [
        ['NYISO:WEST', 40],
        ['HUD VL', 34],
        ['N.Y.C.', 38],
      ].map(([id, price]) => [
        id,
        {
          price,
          interval_start: '2026-12-23T22:10:00Z',
          interval_start_local: '2026-12-23T17:10:00-05:00',
          minutes: 5,
          source: 'NYISO',
        },
      ]),
    );
    expect(result.prices?.[0]?.day_ahead).toMatchObject({
      price: stamp(utc('2026-12-23T22:00Z')),
      interval_start: '2026-12-23T22:00:00Z',
      minutes: 60,
    });
    expect(result.status).toEqual({
      outcome: 'ok',
      condition: CALM,
      as_of: '2026-12-23T22:10:00Z',
      source: 'NYISO',
    });
  });

  it('has the peak of the local day, late in the evening when it is tomorrow in UTC', async () => {
    // 21:00 on the 23rd in New York.
    const at = '2026-12-24T02:00Z';
    const grid = openGrid(at, { ...sites(), [HOSTS.nyiso]: nyisoSite(at) });
    const { peak } = only(await grid.run(getConditionsTool, { regions: ['New York'] }));
    expect(peak).toMatchObject({
      forecast_peak_mw: 23_007,
      interval_start: '2026-12-23T23:00:00Z',
      observed_peak_mw: 25_300,
      observed_at: '2026-12-23T23:00:00Z',
      observed_at_local: '2026-12-23T18:00:00-05:00',
    });
  });

  it('lists each report once, with every block that draws on it', async () => {
    const { sources = [] } = only(
      await openGrid(NOW, sites()).run(getConditionsTool, { regions: ['NYISO'] }),
    );
    expect(new Set(sources.map(({ url }) => url)).size).toBe(sources.length);
    const blocksOf = (file: string) => sources.find(({ url }) => url.endsWith(file))?.blocks;
    expect(blocksOf('20261223pal.csv')).toEqual(['demand', 'peak']);
    expect(blocksOf('20261223isolf.csv')).toEqual(['demand', 'peak']);
    expect(blocksOf('20261223rtfuelmix.csv')).toEqual(['generation']);
    expect(blocksOf('realtime_zone_lbmp.csv')).toEqual(['prices']);
    expect(blocksOf('RealTimeEvents.csv')).toEqual(['status']);
  });

  it('has the emergency level where the operator states one', async () => {
    // ERCOT's condition as it stood at 22:56 on 2026-12-23. Its other dashboards are out.
    const at = '2026-12-24T04:58:00Z';
    const dashboards = {
      'daily-prc': JSON.stringify({
        lastUpdated: '2026-12-23 22:56:44-0600',
        current_condition: {
          condition_note: 'There is enough power for current demand.',
          eea_level: 0,
          state: 'normal',
          title: 'Normal Conditions',
          datetime: 1_798_088_204,
        },
      }),
      'system-wide-prices': new TextDecoder().decode(
        fixtureBytes('ercot-prices-dashboard-20261223.json'),
      ),
    };
    const result = only(
      await openGrid(at, { ...sites(), [ERCOT_HOST]: ercotHost({ dashboards }) }).run(
        getConditionsTool,
        { regions: ['Texas'] },
      ),
    );
    expect(result.outcome).toBe('partial');
    expect(result.status).toEqual({
      outcome: 'ok',
      condition: 'Normal Conditions: There is enough power for current demand.',
      emergency_level: 0,
      as_of: '2026-12-24T04:56:44Z',
      source: 'ERCOT',
    });
    expect(result.demand).not.toHaveProperty('demand_mw');
    expect(result.prices?.map(({ location_id }) => location_id)).toEqual([
      'HB_HOUSTON',
      'HB_NORTH',
      'HB_PAN',
      'HB_SOUTH',
      'HB_WEST',
      'HB_HUBAVG',
      'HB_BUSAVG',
    ]);
  });
});

describe('a block that fails', () => {
  it.each([
    ['status', '20261223RealTimeEvents.csv'],
    ['generation', '20261223rtfuelmix.csv'],
  ] as const)('leaves the others, for %s', async (block, file) => {
    const grid = openGrid(NOW, sites({ [file]: status(503) }));
    const result = only(await grid.run(getConditionsTool, { regions: ['New York'] }));
    expect(result.outcome).toBe('partial');
    expect(result[block]?.outcome).toBe('upstream_unavailable');
    expect(result[block]?.guidance).toMatch(/^NYISO did not answer\./);
    for (const other of ['demand', 'peak', 'generation', 'status'] as const) {
      if (other !== block) expect(result[other]?.outcome).toBe('ok');
    }
    expect(result.prices?.map(({ outcome }) => outcome)).toEqual(['ok', 'ok', 'ok']);
  });

  it('has the day-ahead price without the real-time one', async () => {
    const grid = openGrid(NOW, sites({ 'realtime_zone_lbmp.csv': status(503) }));
    const { outcome, prices = [] } = only(
      await grid.run(getConditionsTool, { regions: ['New York'] }),
    );
    expect(outcome).toBe('partial');
    for (const price of prices) {
      expect(price).toMatchObject({ outcome: 'partial', day_ahead: { minutes: 60 } });
      expect(price).not.toHaveProperty('real_time');
      expect(price.guidance).toMatch(/^NYISO did not answer\./);
    }
  });

  it('leaves the region partial when one of two prices is all there is', async () => {
    const grid = openGrid(NOW, {
      [HOSTS.eiaFiles]: down,
      [HOSTS.caisoOutlook]: down,
      [HOSTS.caisoOasis]: (url, request) =>
        url.searchParams.get('queryname') === 'PRC_LMP'
          ? oasisHost((ask) => flatOasis(ask, '2026-12-24T08:00Z'))(url, request)
          : down(url, request),
    });
    const result = only(await grid.run(getConditionsTool, { regions: ['California'] }));
    expect(result.outcome).toBe('partial');
    expect(result.demand?.outcome).toBe('upstream_unavailable');
    expect(result.prices?.[0]).toMatchObject({ outcome: 'partial', day_ahead: { price: 41.5 } });
  });

  it('is the end of the call when no region has any', async () => {
    const grid = openGrid(NOW, { [HOSTS.nyiso]: down, [HOSTS.eiaFiles]: down });
    const error = toldError(await grid.run(getConditionsTool, { regions: ['Zone J'] }));
    expect(error.data).toMatchObject({
      reason: 'all_sources_unavailable',
      items: [{ requested: 'Zone J', id: 'NYIS' }],
    });
  });

  it('for a whole region leaves the other regions', async () => {
    const grid = openGrid(NOW, {
      ...sites(),
      [HOSTS.caisoOutlook]: down,
      [HOSTS.caisoOasis]: down,
      [HOSTS.eiaFiles]: down,
    });
    const results = resultsIn(
      await grid.run(getConditionsTool, { regions: ['California', 'New York'] }),
    );
    expect(results.map(({ outcome }) => outcome)).toEqual(['upstream_unavailable', 'ok']);
  });
});

describe('a call that runs out of time', () => {
  it('says so for the block, and not that its source failed', async () => {
    const grid = openGrid(NOW, {
      [HOSTS.eiaFiles]: down,
      [HOSTS.caisoOutlook]: outlookHost(NOW),
      [HOSTS.caisoOasis]: status(429, { 'retry-after': '90' }),
    });
    const ask = { regions: ['California'] };
    const refused = only(await grid.run(getConditionsTool, ask));
    expect(refused.prices).toMatchObject(Array(3).fill({ outcome: 'upstream_unavailable' }));
    // OASIS is left alone for the time it named, which is longer than a call may take.
    grid.asked();
    const again = only(await grid.run(getConditionsTool, ask));
    expect(grid.asked().filter((text) => text.startsWith(HOSTS.caisoOasis))).toEqual([]);
    expect(again.outcome).toBe('partial');
    for (const price of again.prices ?? []) {
      expect(price.outcome).toBe('partial');
      expect(price.retry_after_seconds).toBeGreaterThan(45);
      expect(price.guidance).toBe(
        `CAISO could not be asked within this call. Send the same call again in ${price.retry_after_seconds} seconds.`,
      );
    }
  });

  it('is not the end of the call when that is so of every block', async () => {
    const grid = openGrid(NOW, {
      [HOSTS.nyiso]: status(429, { 'retry-after': '90' }),
      [HOSTS.eiaFiles]: down,
    });
    const ask = { regions: ['New York'] };
    await grid.run(getConditionsTool, ask);
    const again = only(await grid.run(getConditionsTool, ask));
    expect(again.outcome).toBe('partial');
    for (const block of ['demand', 'peak', 'generation', 'status'] as const) {
      expect(again[block], block).toMatchObject({
        outcome: 'partial',
        guidance: expect.stringMatching(/^NYISO could not be asked within this call\./),
      });
    }
  });
});

describe('a block that its source is late with', () => {
  it('is a part that is missing, with the call that has earlier hours', async () => {
    const grid = openGrid(
      NOW,
      sites({ '20261223rtfuelmix.csv': absent, '20261222rtfuelmix.csv': absent }),
    );
    const result = only(await grid.run(getConditionsTool, { regions: ['New York'] }));
    expect(result.outcome).toBe('partial');
    expect(result.generation).toEqual({
      outcome: 'no_data',
      guidance:
        'NYISO has nothing for this now, and may be late. Call again in a few minutes. For earlier hours, call usgrid_get_generation with regions ["NYIS"], start, and end.',
    });
    expect(result.demand?.outcome).toBe('ok');
  });

  it('is not one that its source never has', async () => {
    // The Southeastern Power Administration's Hartwell authority reports generation alone.
    const grid = openGrid(
      NOW,
      { [HOSTS.eiaFiles]: sites()[HOSTS.eiaFiles], [HOSTS.eiaApi]: apiWith([]) },
      { eiaApiKey: 'SECRET0KEY' },
    );
    const { demand, generation, peak } = only(
      await grid.run(getConditionsTool, { regions: ['SEPA'] }),
    );
    for (const block of [demand, peak]) {
      expect(block).toEqual({
        outcome: 'not_published',
        guidance: 'SEPA reports generation only. Call usgrid_get_generation with regions ["SEPA"].',
      });
    }
    expect(generation?.outcome).toBe('no_data');
  });

  /** New York without the lines of today's demand that match, and EIA's API when it is given. */
  const withoutDemand = (left: RegExp, api?: ReturnType<typeof apiWith>) => {
    const site = nyisoSite(NOW, { others: eventsFile(NOW, CALM) });
    return openGrid(
      NOW,
      {
        ...sites(),
        [HOSTS.nyiso]: async (url, request) => {
          const reply = await site(url, request);
          if (!url.pathname.endsWith('20261223pal.csv')) return reply;
          const lines = (await reply.text()).split('\r\n');
          return new Response(lines.filter((line) => !left.test(line)).join('\r\n'));
        },
        ...(api && {
          [HOSTS.eiaApi]: api,
          [HOSTS.eiaFiles]: eiaHost({
            BALANCE_2026_Jul_Dec: balanceFile([
              { key: 'NYIS', start: '2026-12-01T05:00Z', end: '2026-12-22T05:00Z' },
            ]),
          }),
        }),
      },
      api && { eiaApiKey: 'SECRET0KEY' },
    );
  };

  it('hides no peak when it is a few minutes long', async () => {
    const result = only(
      await withoutDemand(/ 15:[012]\d:00/).run(getConditionsTool, { regions: ['New York'] }),
    );
    expect(result.outcome).toBe('ok');
    expect(result.peak).toMatchObject({ outcome: 'ok', observed_peak_mw: 24_200 });
    expect(result.peak).not.toHaveProperty('guidance');
  });

  it('can hide a higher peak when it is an hour or more', async () => {
    const { outcome, peak } = only(
      await withoutDemand(/ 15:\d\d:00/).run(getConditionsTool, { regions: ['New York'] }),
    );
    expect(outcome).toBe('partial');
    expect(peak).toMatchObject({
      outcome: 'partial',
      observed_peak_mw: 24_200,
      guidance: expect.stringMatching(
        /^NYISO has no usable demand from 2026-12-23T19:55:00Z to 2026-12-23T20:\d\d:00Z, so today's peak so far may have been higher\.$/,
      ),
    });
  });

  describe('and EIA fills in for', () => {
    /** EIA has New York's demand up to the hour that ends then. */
    const eiaTo = (last: string) =>
      apiWith(
        hourly('2026-12-22T00:00Z', '2026-12-23T22:00Z', (period) => {
          const value =
            period === '2026-12-23T19' ? '30000' : String(20_000 + Number(period.slice(-2)));
          return period > last ? [] : [{ respondent: 'NYIS', type: 'D', value }];
        }),
      );
    /** The two whole hours from 18:00 UTC are missing, with some minutes on either side. */
    const HOURS = / 1[345]:\d\d:00/;

    it('has the peak that EIA fills in, and is partial for the hour that neither has', async () => {
      const { outcome, peak } = only(
        await withoutDemand(HOURS, eiaTo('2026-12-23T19')).run(getConditionsTool, {
          regions: ['New York'],
        }),
      );
      expect(outcome).toBe('partial');
      expect(peak).toMatchObject({
        outcome: 'partial',
        observed_peak_mw: 30_000,
        observed_at: '2026-12-23T18:00:00Z',
        guidance: expect.stringMatching(
          /^NYISO has no usable demand from 2026-12-23T19:00:00Z to 2026-12-23T20:\d\d:00Z, so today's peak so far may have been higher\.$/,
        ),
      });
    });

    it('is whole once EIA has both hours', async () => {
      const { outcome, peak } = only(
        await withoutDemand(HOURS, eiaTo('2026-12-23T20')).run(getConditionsTool, {
          regions: ['New York'],
        }),
      );
      expect(outcome).toBe('ok');
      expect(peak).toMatchObject({ outcome: 'ok', observed_peak_mw: 30_000 });
      expect(peak).not.toHaveProperty('guidance');
    });
  });
});

describe('a region without an operator’s feed', () => {
  it('needs a key for now, and says how to ask for the days there are', async () => {
    const result = only(await openGrid(NOW, sites()).run(getConditionsTool, { regions: ['PJM'] }));
    expect(result.outcome).toBe('needs_eia_key');
    for (const [block, tool] of [
      [result.demand, 'usgrid_get_load'],
      [result.peak, 'usgrid_get_load'],
      [result.generation, 'usgrid_get_generation'],
    ] as const) {
      expect(block).toMatchObject({
        outcome: 'needs_eia_key',
        available_through: '2026-12-22T05:00:00Z',
      });
      expect(block).not.toHaveProperty('as_of');
      expect(block?.guidance).toContain(`call ${tool} with regions ["PJM"], start, and end.`);
    }
    expect(result.prices).toMatchObject([{ outcome: 'price_not_covered' }]);
    expect(result.status).toEqual({ outcome: 'not_published' });
    expect(result.sources).toEqual([]);
  });

  it('has the newest hour reported with a key, while the hour after it is not', async () => {
    // As EIA's API has it: the forecast stands in for demand from 21:00, and reaches past midnight.
    const api = apiWith(
      hourly('2026-12-22T00:00Z', '2026-12-24T05:00Z', (period) => {
        const hour = Number(period.slice(-2));
        const forecast = { respondent: 'PJM', type: 'DF', value: String(90_000 + 10 * hour) };
        if (period > '2026-12-23T22') return [forecast];
        const demand = period === '2026-12-23T22' ? forecast.value : String(80_000 + hour);
        return [forecast, { respondent: 'PJM', type: 'D', value: demand }];
      }),
    );
    const grid = openGrid(
      NOW,
      { [HOSTS.eiaFiles]: sites()[HOSTS.eiaFiles], [HOSTS.eiaApi]: api },
      { eiaApiKey: 'SECRET0KEY' },
    );
    const { demand, peak } = only(await grid.run(getConditionsTool, { regions: ['PJM'] }));
    expect(demand).toEqual({
      outcome: 'ok',
      demand_mw: 80_021,
      forecast_mw: 90_210,
      forecast_kind: 'day_ahead',
      error_mw: -10_189,
      as_of: '2026-12-23T20:00:00Z',
      source: 'EIA',
    });
    expect(peak).toMatchObject({
      outcome: 'ok',
      forecast_peak_mw: 90_230,
      observed_peak_mw: 80_021,
      observed_at: '2026-12-23T20:00:00Z',
    });
    expect(peak).not.toHaveProperty('guidance');
  });

  it('has EIA’s total beside a mix that is far from it, and says so', async () => {
    const values = { D: 1_300, DF: 1_250, NG: 1_500, TI: 200 };
    const hours = ['2026-12-21T00:00Z', '2026-12-23T07:00Z'] as const;
    const grid = openGrid(
      NOW,
      {
        ...sites(),
        [HOSTS.eiaApi]: apiTables({
          'fuel-type-data': apiWith(
            hourly(...hours, () => [
              { respondent: 'DUK', fueltype: 'WAT', 'type-name': 'Hydro', value: '900' },
            ]),
          ),
          'region-data': apiWith(
            hourly(...hours, () =>
              Object.entries(values).map(([type, value]) => ({
                respondent: 'DUK',
                type,
                value: String(value),
              })),
            ),
          ),
        }),
      },
      { eiaApiKey: 'TEST-KEY' },
    );
    const surfaces = await grid.run(getConditionsTool, { regions: ['DUK'] });
    const result = only(surfaces);
    expect(result.generation).toEqual({
      outcome: 'ok',
      mw: { hydro: 900 },
      shares: { hydro: 1 },
      total_mw: 900,
      eia_total_mw: 1_500,
      as_of: '2026-12-23T06:00:00Z',
      source: 'EIA',
    });
    expect(surfaces.structured.notice).toContain('In the hour from EIA for DUK, the fuels add up');
    expect(
      result.sources?.filter(({ blocks }) => blocks.includes('generation')).map(({ url }) => url),
    ).toEqual([
      'https://api.eia.gov/v2/electricity/rto/fuel-type-data/data/',
      'https://api.eia.gov/v2/electricity/rto/region-data/data/',
    ]);
  });

  it('is whole without a price where there is no market', async () => {
    const demand = apiWith(
      hourly('2026-12-22T00:00Z', '2026-12-24T07:00Z', (period) => [
        { respondent: 'SOCO', type: 'DF', value: '31000' },
        ...(period <= '2026-12-23T21' ? [{ respondent: 'SOCO', type: 'D', value: '30000' }] : []),
      ]),
    );
    const fuels = apiWith(
      hourly('2026-12-22T00:00Z', '2026-12-23T21:00Z', () => [
        { respondent: 'SOCO', fueltype: 'NUC', 'type-name': 'Nuclear', value: '8000' },
      ]),
    );
    const files = eiaHost({
      BALANCE_2026_Jul_Dec: balanceFile([
        { key: 'SOCO', start: '2026-12-01T06:00Z', end: '2026-12-22T06:00Z' },
      ]),
    });
    const api: Site = (url, request) =>
      (url.pathname.includes('fuel-type') ? fuels : demand)(url, request);
    const grid = openGrid(
      NOW,
      { [HOSTS.eiaFiles]: files, [HOSTS.eiaApi]: api },
      { eiaApiKey: 'SECRET0KEY' },
    );
    const result = only(await grid.run(getConditionsTool, { regions: ['Atlanta'] }));
    expect(result).toMatchObject({
      outcome: 'ok',
      demand: { outcome: 'ok', demand_mw: 30_000 },
      peak: { outcome: 'ok' },
      generation: { outcome: 'ok', mw: { nuclear: 8_000 } },
      prices: [{ outcome: 'no_market' }],
      status: { outcome: 'not_published' },
    });
  });

  it('says that there is no market where there is none, and has the one point of a western utility', async () => {
    const grid = openGrid(NOW, {
      ...sites(),
      [HOSTS.caisoOasis]: oasisHost((ask) => flatOasis(ask, NOW)),
    });
    const [atlanta, seattle] = resultsIn(
      await grid.run(getConditionsTool, { regions: ['Atlanta', 'Seattle'] }),
    );
    expect(atlanta?.prices).toEqual([
      {
        outcome: 'no_market',
        guidance:
          'Southern Company (SOCO) has no locational market price. For its demand and fuel mix, call usgrid_get_load or usgrid_get_generation with regions ["SOCO"].',
      },
    ]);
    // It has no day-ahead price, which is not a part that is missing.
    expect(seattle?.prices).toMatchObject([
      { outcome: 'ok', location_id: 'ELAP_SCL-APND', real_time: { price: 41.5, source: 'CAISO' } },
    ]);
    expect(seattle?.prices?.[0]).not.toHaveProperty('day_ahead');
  });
});

describe('a list of regions', () => {
  it('has a place’s whole authority, and reads it once however many places are in it', async () => {
    const zones = 'ABCDEFGHIJK'.split('').map((letter) => `Zone ${letter}`);
    const grid = openGrid(NOW, sites());
    const surfaces = await grid.run(getConditionsTool, {
      regions: ['Zone A', 'zone a ', ...zones],
    });
    const results = resultsIn(surfaces);
    expect(results.map(({ requested }) => requested)).toEqual(zones.slice(0, 10));
    expect(surfaces.structured.deferred).toEqual(['Zone K']);
    expect(new Set(results.map(({ region }) => region?.id))).toEqual(new Set(['NYIS']));
    expect(results[9]?.region?.note).toBe(
      'Conditions are for all of New York ISO. usgrid_get_load has demand for New York City (Zone J) (NYIS:ZONJ).',
    );
    expect(grid.asked().filter((text) => text.includes('rtfuelmix'))).toHaveLength(1);
  });

  it('tells names that aren’t clear or known beside a region that is', async () => {
    const results = resultsIn(
      await openGrid(NOW, sites()).run(getConditionsTool, {
        regions: ['Portland', 'New York', 'Xyzzyville'],
      }),
    );
    expect(results.map(({ outcome }) => outcome)).toEqual(['ambiguous', 'ok', 'not_found']);
    expect(results[0]?.candidates?.length).toBeGreaterThan(1);
    expect(results[0]).not.toHaveProperty('demand');
  });

  it.each([
    'New York ISO',
    'NYSEG',
    'N.Y.C.',
    '“New York City”',
    'NEW\u00a0YORK',
    'New York, NY',
    'Zone–J',
  ])('finds New York as it is typed or pasted: %s', async (text) => {
    const result = only(await openGrid(NOW, sites()).run(getConditionsTool, { regions: [text] }));
    expect(result).toMatchObject({ requested: text, outcome: 'ok', region: { id: 'NYIS' } });
  });

  it.each([
    ['none', []],
    ['more than fifty', Array.from({ length: 51 }, (_, index) => `Place ${index}`)],
  ])('with %s is refused', async (_, regions) => {
    const { isError, text } = await openGrid(NOW, {}).run(getConditionsTool, { regions });
    expect(isError).toBe(true);
    expect(text).toContain('regions: Too');
  });
});

describe('California', () => {
  it('has a notice where EIA’s demand, which counts charging, stands in for CAISO’s', async () => {
    const api = apiWith(
      hourly('2026-12-22T00:00Z', '2026-12-23T21:00Z', () => [
        { respondent: 'CISO', type: 'D', value: '28000' },
        { respondent: 'CISO', type: 'DF', value: '24000' },
      ]),
    );
    const grid = openGrid(
      NOW,
      { ...sites(), [HOSTS.eiaApi]: api },
      { disabledMarkets: new Set(['CAISO']), eiaApiKey: 'SECRET0KEY' },
    );
    const ask = { regions: ['California'] };
    const surfaces = await grid.run(getConditionsTool, ask);
    expect(only(surfaces).demand).toMatchObject({ demand_mw: 28_000, source: 'EIA' });
    expect(surfaces.structured.notice).toContain(
      "EIA's demand for CISO and its sub-regions counts batteries as they charge",
    );
  });

  it('has its three hubs, and no status, which is not a failure', async () => {
    const grid = openGrid(NOW, {
      ...sites(),
      [HOSTS.caisoOutlook]: outlookHost(NOW),
      [HOSTS.caisoOasis]: oasisHost((ask) => flatOasis(ask, NOW)),
    });
    const result = only(await grid.run(getConditionsTool, { regions: ['San José, CA'] }));
    expect(result).toMatchObject({ outcome: 'ok', region: { id: 'CISO' } });
    expect(result.status).toEqual({ outcome: 'not_published' });
    expect(result.prices?.map(({ location_id }) => location_id)).toEqual([
      'TH_NP15_GEN-APND',
      'TH_SP15_GEN-APND',
      'TH_ZP26_GEN-APND',
    ]);
    expect(result.generation).toMatchObject({ source: 'CAISO', imports_mw: 0 });
  });
});
