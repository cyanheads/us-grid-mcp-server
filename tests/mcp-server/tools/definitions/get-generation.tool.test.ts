/**
 * @fileoverview The fuel mix tool from arguments to both sides of its result, over the real services
 * and a made-up network: averages and shares, storage below zero, a choice of fuels, wind and solar
 * forecasts, lists of regions, pages, stored tables, and what is said when a source has nothing.
 * @module tests/mcp-server/tools/definitions/get-generation.tool
 */

import { describe, expect, it } from 'vitest';
import { getGenerationTool } from '@/mcp-server/tools/definitions/get-generation.tool.js';
import { restoreClockAfterEach, utc } from '../../../helpers/clock.js';
import { eiaFixture } from '../../../helpers/eia.js';
import { fixtureBytes } from '../../../helpers/fixtures.js';
import type { Site } from '../../../helpers/market.js';
import { misoSite } from '../../../helpers/miso.js';
import { fuelMixFile, sent } from '../../../helpers/nyiso.js';
import { only, toldError } from '../../../helpers/surfaces.js';
import { openTableStore, setCalendar } from '../../../helpers/table-store.js';
import { checkedData, noOasisData, nyisoSite, oasisHost } from '../../../helpers/tool-sites.js';
import { down, status } from '../../../helpers/upstream.js';
import { balanceFile, eiaHost, HOSTS, openGrid, outlookHost } from '../../../helpers/whole-grid.js';

restoreClockAfterEach();

/** 17:15 on a Wednesday in New York. */
const NOW = '2026-12-23T22:15Z';
const DAY = { start: '2026-12-21', end: '2026-12-21' };

interface Result {
  forecast_gaps?: { end: string; reason: string; start: string }[];
  forecast_outcome?: string;
  forecast_rows?: {
    forecast: string;
    interval_start: string;
    solar_mw?: number;
    wind_mw?: number;
  }[];
  forecast_rows_total?: number;
  forecast_sources?: { source: string }[];
  fuel_labels?: { fuel: string; native_labels: string[] }[];
  gaps?: { end: string; reason: string; start: string }[];
  guidance?: string;
  outcome: string;
  region?: { id: string; note?: string };
  requested: string;
  retry_after_seconds?: number;
  rows?: {
    eia_total_mw?: number;
    interval_start: string;
    minutes: number;
    mw: Record<string, number>;
    total_mw: number;
  }[];
  rows_total?: number;
  sources?: { source: string }[];
  summary?: {
    average_total_mw: number;
    fuels: { average_mw: number; fuel: string; share?: number }[];
  };
  window?: { end: string; start: string };
}
interface Generation {
  dataset?: { name: string; row_count: number };
  deferred?: string[];
  next_offset?: number;
  notice?: string;
  results: Result[];
}

const generationIn = checkedData<Generation>;

/** California, Texas, and PJM on 2026-12-21, as EIA's file had them on the 23rd. */
const saved = (): Site =>
  eiaHost({ BALANCE_2026_Jul_Dec: eiaFixture('eia-balance-20261221-three-regions.csv') });
/** NYISO runs on 50 MW of nuclear and 10 of wind for every hour of the UTC day. */
const openNewYork = () =>
  openGrid(NOW, {
    [HOSTS.nyiso]: nyisoSite(NOW),
    [HOSTS.eiaFiles]: saved(),
    [HOSTS.caisoOutlook]: outlookHost(NOW),
  });

describe('without a window', () => {
  it('is the newest interval at its own length, with each fuel’s share', async () => {
    const result = only(
      generationIn(await openNewYork().run(getGenerationTool, { regions: ['New York'] })),
    );
    expect(result).toMatchObject({
      outcome: 'ok',
      region: { id: 'NYIS' },
      window: { start: '2026-12-23T22:10:00Z', end: '2026-12-23T22:15:00Z' },
      summary: {
        average_total_mw: 1_320,
        fuels: [
          { fuel: 'nuclear', average_mw: 1_100, share: 0.8333 },
          { fuel: 'wind', average_mw: 220, share: 0.1667 },
        ],
      },
      rows: [
        {
          interval_start: '2026-12-23T22:10:00Z',
          minutes: 5,
          mw: { nuclear: 1_100, wind: 220 },
          total_mw: 1_320,
        },
      ],
      rows_total: 1,
      fuel_labels: [
        { fuel: 'nuclear', native_labels: ['NYISO: Nuclear'] },
        { fuel: 'wind', native_labels: ['NYISO: Wind'] },
      ],
      gaps: [],
    });
  });

  it('says how New York’s dual-fuel units compare with EIA’s gas', async () => {
    // NYISO's file on 2026-12-20 had 3,108 MW of dual fuel beside 3,566 of gas, and EIA 6,779 of gas.
    const ends = [utc('2026-12-23T22:10Z'), utc('2026-12-23T22:15Z')];
    const mix = fuelMixFile(ends, (_, fuel) => (fuel === 'Dual Fuel' ? 3_108 : 3_566), [
      'Dual Fuel',
      'Natural Gas',
    ]);
    const grid = openGrid(NOW, {
      [HOSTS.nyiso]: nyisoSite(NOW, { others: { '20261223rtfuelmix.csv': sent(mix) } }),
    });
    const { notice, results } = generationIn(
      await grid.run(getGenerationTool, { regions: ['New York'] }),
    );
    expect(results[0]?.rows?.[0]).toMatchObject({ mw: { dual_fuel: 3_108, natural_gas: 3_566 } });
    expect(results[0]?.rows?.[0]).toMatchObject({ co2_tonnes: 255.01, co2_lb_per_mwh: 1010.848 });
    expect(notice).toContain('EIA counts most of their output as natural_gas');
    const plain = generationIn(
      await openNewYork().run(getGenerationTool, { regions: ['New York'] }),
    );
    expect(plain.notice ?? '').not.toContain('dual_fuel');
  });

  it('is all of an authority for a place inside it, and says where the place’s own demand is', async () => {
    const { results } = generationIn(
      await openNewYork().run(getGenerationTool, { regions: ['Zone J', 'New York'] }),
    );
    expect(results.map(({ region }) => region?.id)).toEqual(['NYIS', 'NYIS']);
    expect(results[0]?.region?.note).toMatch(
      /this is all of New York ISO\. usgrid_get_load has demand for New York City \(Zone J\) \(NYIS:ZONJ\)\.$/,
    );
    expect(results[1]?.rows).toEqual(results[0]?.rows);
    expect(results[1]?.region).not.toHaveProperty('note');
  });

  it('says what an authority leaves out when a place inside it was asked for', async () => {
    const { results } = generationIn(
      await openNewYork().run(getGenerationTool, { regions: ['CISO:SDGE', 'Bay Area', 'CISO'] }),
    );
    const [part, named, whole] = results.map(({ region }) => region?.note);
    expect(whole).toMatch(/^Covers most of California and part of Nevada\./);
    expect(part).toMatch(/^No source publishes generation below .* San Diego .* \(CISO:SDGE\)\./);
    expect(part).toContain(whole);
    expect(named).toMatch(/^"Bay Area" was taken for .*No source publishes generation below/);
  });

  it('is not made up for a region whose newest hours need a key', async () => {
    const result = only(
      generationIn(await openNewYork().run(getGenerationTool, { regions: ['PJM'] })),
    );
    expect(result).toMatchObject({ outcome: 'needs_eia_key', rows: [] });
    expect(result).not.toHaveProperty('summary');
    expect(result.guidance).toContain("EIA's fuel mix runs only to about the end of yesterday");
  });
});

describe('a day from EIA', () => {
  const ASK = { regions: ['Texas'], ...DAY, source: 'eia' };

  it('keeps the whole-day total beyond the last page with only wind requested', async () => {
    const grid = openGrid(NOW, { [HOSTS.eiaFiles]: saved() });
    const result = only(
      generationIn(
        await grid.run(getGenerationTool, {
          ...ASK,
          offset: 24,
          limit: 1,
          fuels: ['wind'],
        }),
      ),
    );
    expect(result).toMatchObject({
      rows: [],
      rows_total: 24,
      summary: { average_total_mw: 50_101.292, minutes_covered: 1440 },
    });
  });

  it('estimates emissions before filtering or paging and renders both fields', async () => {
    const grid = openGrid(NOW, { [HOSTS.eiaFiles]: saved() });
    const surfaces = await grid.run(getGenerationTool, { ...ASK, fuels: ['wind'], limit: 1 });
    const { results, notice } = generationIn(surfaces);
    expect(results[0]?.rows?.[0]).toMatchObject({ co2_tonnes: 13639.041, co2_lb_per_mwh: 636.676 });
    expect(notice).toContain('CO2');
    const past = only(generationIn(await grid.run(getGenerationTool, { ...ASK, offset: 24 })));
    for (const summary of [past.summary, results[0]?.summary]) {
      expect(summary).toMatchObject({ co2_tonnes: 308792.283, co2_lb_per_mwh: 553.2 });
    }
  });

  it('has storage below zero, no share for it, and a total that counts it', async () => {
    const grid = openGrid(NOW, { [HOSTS.eiaFiles]: saved() });
    const { summary } = only(generationIn(await grid.run(getGenerationTool, ASK)));
    // Means of the file's adjusted columns. The positive ones come to 50,829.375 MW.
    expect(summary).toMatchObject({
      average_total_mw: 50_101.292,
      fuels: [
        { fuel: 'wind', average_mw: 18_531.5, share: 0.3646 },
        { fuel: 'natural_gas', average_mw: 17_097.333, share: 0.3364 },
        { fuel: 'coal', average_mw: 5_139.417, share: 0.1011 },
        { fuel: 'nuclear', average_mw: 5_110.042, share: 0.1005 },
        { fuel: 'solar', average_mw: 4_931.708, share: 0.097 },
        { fuel: 'hydro', average_mw: 18.042, share: 0.0004 },
        { fuel: 'other', average_mw: 1.333, share: 0 },
        { fuel: 'battery', average_mw: -728.083 },
      ],
    });
    expect(summary?.fuels.at(-1)).not.toHaveProperty('share');
  });

  it('keeps the fuels asked for, however they are typed, and the total of all', async () => {
    const grid = openGrid(NOW, { [HOSTS.eiaFiles]: saved() });
    const all = only(generationIn(await grid.run(getGenerationTool, ASK)));
    const page = generationIn(
      await grid.run(getGenerationTool, {
        ...ASK,
        fuels: [' Natural Gas ', 'WIND', 'pumped-storage'],
      }),
    );
    const some = only(page);
    expect(some.summary?.fuels).toEqual(
      all.summary?.fuels.filter(({ fuel }) => ['natural_gas', 'wind'].includes(fuel)),
    );
    expect(some.summary?.average_total_mw).toBe(all.summary?.average_total_mw);
    expect(new Set(some.rows?.flatMap(({ mw }) => Object.keys(mw)))).toEqual(
      new Set(['natural_gas', 'wind']),
    );
    expect(some.rows?.map(({ total_mw }) => total_mw)).toEqual(
      all.rows?.map(({ total_mw }) => total_mw),
    );
    expect(some.fuel_labels?.map(({ fuel }) => fuel)).toEqual(['natural_gas', 'wind']);
    expect(page.notice).toContain('EIA reports no pumped_storage for ERCO here.');
  });

  it('refuses a fuel it doesn’t know, and lists those it does', async () => {
    const { isError, text } = await openNewYork().run(getGenerationTool, {
      ...ASK,
      fuels: ['steam'],
    });
    expect(isError).toBe(true);
    expect(text.replaceAll('\\', '')).toContain('natural_gas');
  });

  it('comes with what to know of California’s batteries', async () => {
    const grid = openGrid(NOW, { [HOSTS.eiaFiles]: saved() });
    const { notice } = generationIn(
      await grid.run(getGenerationTool, { ...ASK, regions: ['California'] }),
    );
    expect(notice).toContain("In EIA's data for CISO, other appears to include batteries");
  });

  it('says when the window crosses the day that EIA’s columns changed', async () => {
    const hours = { key: 'PJM', start: '2024-06-30T04:00Z', end: '2024-07-02T04:00Z' };
    const files = {
      BALANCE_2024_Jan_Jun: balanceFile([{ ...hours, end: '2024-07-01T04:00Z' }], {
        isOldLayout: true,
      }),
      BALANCE_2024_Jul_Dec: balanceFile([{ ...hours, start: '2024-07-01T04:00Z' }]),
    };
    const grid = openGrid(NOW, { [HOSTS.eiaFiles]: eiaHost(files) });
    const ask = { regions: ['PJM'], start: '2024-06-30', end: '2024-07-01' };
    const across = generationIn(await grid.run(getGenerationTool, { ...ask, limit: 48 }));
    expect(only(across)).toMatchObject({ outcome: 'ok', rows_total: 48 });
    expect(across.notice).toContain("EIA's fuel columns changed on 2024-07-01.");
    const after = generationIn(await grid.run(getGenerationTool, { ...ask, start: '2024-07-01' }));
    expect(after.notice ?? '').not.toContain('columns changed');
  });
});

describe('an hour that was never filed with EIA', () => {
  const openFiles = () =>
    openGrid(NOW, {
      [HOSTS.eiaFiles]: eiaHost({
        BALANCE_2025_Jan_Jun: eiaFixture('eia-balance-2025-jan-jun.csv'),
        BALANCE_2026_Jul_Dec: eiaFixture('eia-balance-2026-jul-dec.csv'),
      }),
    });
  const EVENING = { regions: ['ISNE'], start: '2025-06-25T16:00', end: '2025-06-25T19:00' };

  it('is a gap, and in no average', async () => {
    const grid = openFiles();
    const { notice, results } = generationIn(await grid.run(getGenerationTool, EVENING));
    const [result] = results;
    expect(result).toMatchObject({
      outcome: 'partial',
      // The mean of 22,066 and 22,892.
      summary: { average_total_mw: 22_479, minutes_covered: 120, minutes_expected: 180 },
      rows_total: 2,
      gaps: [
        {
          start: '2025-06-25T21:00:00Z',
          end: '2025-06-25T22:00:00Z',
          reason: 'missing_upstream',
        },
      ],
      guidance:
        'EIA has no usable figures for ISNE from 2025-06-25T21:00:00Z to 2025-06-25T22:00:00Z. Asking again will not add them.',
    });
    expect(notice ?? '').not.toContain('eia_total_mw');
    expect(result?.summary).not.toHaveProperty('co2_tonnes');
    expect(result?.summary).not.toHaveProperty('co2_lb_per_mwh');
  });

  it('has EIA’s total beside fuels that are far from it, and a notice with the count', async () => {
    const ask = {
      regions: ['SOCO', 'Southern Company'],
      start: '2025-02-21T15:00',
      end: '2025-02-21T17:00',
    };
    const surfaces = await openFiles().run(getGenerationTool, ask);
    const { notice = '', results } = generationIn(surfaces);
    expect(results[0]?.rows?.map(({ eia_total_mw, total_mw }) => [total_mw, eia_total_mw])).toEqual(
      [
        [28_361, undefined],
        [86_198, 28_360],
      ],
    );
    const text =
      "In 1 of 2 hours from EIA for SOCO, the fuels add up to something other than EIA's own total, by more than 100 MW and 10% of it. eia_total_mw has EIA's total there; total_mw and every average and share come from the fuels.";
    // Once, however many entries name the region.
    expect(notice.split(text)).toHaveLength(2);
    expect(surfaces.text).toMatch(/28,?360/);
  });

  it('reads well for one hour, and is counted over the window and not the page', async () => {
    const ask = { regions: ['FPL'], start: '2026-11-01T04:00Z', end: '2026-11-01T05:00Z' };
    const grid = openFiles();
    const one = generationIn(await grid.run(getGenerationTool, ask));
    expect(one.notice).toContain('In the hour from EIA for FPL, the fuels add up to something');
    const page = generationIn(
      await grid.run(getGenerationTool, { ...ask, end: '2026-11-01T06:00Z', limit: 1, offset: 1 }),
    );
    expect(only(page).rows?.[0]).not.toHaveProperty('eia_total_mw');
    expect(page.notice).toContain('In 1 of 2 hours from EIA for FPL,');
  });
});

describe('a window that two sources share', () => {
  /** EIA's file has gas alone for the 21st, and MISO's own mix coal and wind for the 22nd. */
  const openMidwest = () => {
    const file = balanceFile([
      { key: 'MISO', start: '2026-12-21T05:00Z', end: '2026-12-22T05:00Z' },
    ]);
    return openGrid(NOW, {
      [HOSTS.eiaFiles]: eiaHost({ BALANCE_2026_Jul_Dec: file }),
      'public-api.misoenergy.org': misoSite(),
    });
  };
  const ASK = { regions: ['MISO'], start: '2026-12-21', end: '2026-12-22' };

  it('has averages that add up to the total, and says which fuels one source lacks', async () => {
    const { notice, results } = generationIn(await openMidwest().run(getGenerationTool, ASK));
    const { average_total_mw = 0, fuels = [] } = results[0]?.summary ?? {};
    expect(results[0]?.sources?.map(({ source }) => source)).toEqual(['EIA', 'MISO']);
    expect(fuels.reduce((sum, { average_mw }) => sum + average_mw, 0)).toBeCloseTo(
      average_total_mw,
      2,
    );
    // 15,000 MW on one day of two.
    expect(fuels.find(({ fuel }) => fuel === 'coal')?.average_mw).toBe(7_500);
    expect(notice).toContain(
      'EIA lists no coal or wind for MISO here, so their averages and shares over the window run low.',
    );
    expect(notice).toContain(
      'MISO lists no natural_gas for MISO here, so its average and share over the window run low.',
    );
  });

  it('says so only for the fuels asked for', async () => {
    const { notice } = generationIn(
      await openMidwest().run(getGenerationTool, { ...ASK, fuels: ['wind'] }),
    );
    expect(notice).toContain('EIA lists no wind for MISO here, so its average and share');
    expect(notice).not.toContain('natural_gas');
  });
});

describe('a window', () => {
  const ASK = { regions: ['New York'], ...DAY };

  it('is hourly means unless native is asked for, with one summary for both', async () => {
    const grid = openNewYork();
    const hourly = only(generationIn(await grid.run(getGenerationTool, ASK)));
    const native = only(
      generationIn(await grid.run(getGenerationTool, { ...ASK, interval: 'native', limit: 288 })),
    );
    expect([hourly.rows_total, native.rows_total]).toEqual([24, 288]);
    expect(hourly.rows?.[0]).toMatchObject({ minutes: 60, mw: { nuclear: 250, wind: 50 } });
    expect(native.rows?.at(-1)).toMatchObject({ minutes: 5, mw: { nuclear: 200, wind: 40 } });
    expect(native.summary).toEqual(hourly.summary);
    // The mean hour of a day is 11.5.
    expect(hourly.summary).toMatchObject({
      average_total_mw: 690,
      fuels: [
        { fuel: 'nuclear', average_mw: 575 },
        { fuel: 'wind', average_mw: 115 },
      ],
    });
  });

  it('still to come is empty, and not an error', async () => {
    const result = only(
      generationIn(
        await openNewYork().run(getGenerationTool, {
          ...ASK,
          start: '2026-12-25',
          end: '2026-12-25',
        }),
      ),
    );
    expect(result).toMatchObject({ outcome: 'no_data', rows: [], rows_total: 0, fuel_labels: [] });
    expect(result.guidance).toMatch(/has not published this window yet/);
  });

  it.each([
    ['reversed', { start: '2026-12-22', end: '2026-12-21' }],
    ['a single instant', { start: '2026-12-21T10:00Z', end: '2026-12-21T10:00Z' }],
    ['a start to come, with no end', { start: '2026-12-25', end: '' }],
  ])('that is %s is refused before anything is read', async (_, window) => {
    const grid = openNewYork();
    const error = toldError(await grid.run(getGenerationTool, { ...ASK, ...window }));
    expect(error.data.reason).toBe('invalid_window');
    expect(grid.asked()).toEqual([]);
  });

  it('is paged to the end, and past it says how many rows there are', async () => {
    const grid = openNewYork();
    const first = generationIn(await grid.run(getGenerationTool, { ...ASK, limit: 23 }));
    expect(first.next_offset).toBe(23);
    const last = generationIn(await grid.run(getGenerationTool, { ...ASK, limit: 23, offset: 23 }));
    expect(only(last).rows).toMatchObject([{ interval_start: '2026-12-22T04:00:00Z' }]);
    expect(last).not.toHaveProperty('next_offset');
    const past = generationIn(await grid.run(getGenerationTool, { ...ASK, offset: 24 }));
    expect(only(past).rows).toEqual([]);
    expect(past.notice).toContain('There are no rows at offset 24: the longest series has 24.');
    const over = generationIn(await grid.run(getGenerationTool, { ...ASK, limit: 4000 }));
    expect(over.notice).toContain('limit 4000 is over the maximum, so 1000 was used.');
  });
});

describe('wind and solar forecasts', () => {
  // OASIS's forecast for 2026-12-24, and the no-data reply it gives for a day without one.
  const california = () =>
    openGrid(NOW, {
      [HOSTS.caisoOutlook]: outlookHost(NOW),
      [HOSTS.caisoOasis]: oasisHost(({ endMs, report }) =>
        report === 'SLD_REN_FCST' && endMs > utc('2026-12-24T08:00Z')
          ? fixtureBytes('caiso-renewable-forecast.zip')
          : noOasisData(),
      ),
    });

  it('stand beside the mix and run through tomorrow, on pages of their own', async () => {
    const grid = california();
    const ask = { regions: ['California'], start: '2026-12-23', include_forecast: true };
    const rows: NonNullable<Result['forecast_rows']> = [];
    let offset: number | undefined = 0;
    while (offset !== undefined) {
      const page: Generation = generationIn(
        await grid.run(getGenerationTool, { ...ask, limit: 20, offset }),
      );
      const result = only(page);
      expect(result.window).toEqual({ start: '2026-12-23T08:00:00Z', end: '2026-12-25T08:00:00Z' });
      // The mix ends at 14:15 today, and doesn't end the pages.
      expect(result).toMatchObject({ outcome: 'ok', rows_total: 15, forecast_rows_total: 24 });
      expect(result.forecast_sources).toMatchObject([{ source: 'CAISO' }]);
      expect(result.forecast_gaps).toEqual([
        {
          start: '2026-12-23T08:00:00Z',
          end: '2026-12-24T08:00:00Z',
          reason: 'missing_upstream',
        },
      ]);
      rows.push(...(result.forecast_rows ?? []));
      offset = page.next_offset;
    }
    expect(rows).toHaveLength(24);
    // The three hubs' lines for that hour, added by hand.
    expect(rows.find(({ interval_start }) => interval_start === '2026-12-24T20:00:00Z')).toEqual({
      interval_start: '2026-12-24T20:00:00Z',
      interval_start_local: '2026-12-24T12:00:00-08:00',
      minutes: 60,
      forecast: 'day_ahead',
      solar_mw: 10_540.75,
      wind_mw: 3_308.16,
    });
  });

  it('are said not to be published where no operator has one, without losing the mix', async () => {
    const { results } = generationIn(
      await openNewYork().run(getGenerationTool, {
        regions: ['New York', 'PJM'],
        ...DAY,
        include_forecast: true,
      }),
    );
    for (const result of results) {
      expect(result).toMatchObject({
        outcome: 'ok',
        rows_total: 24,
        forecast_outcome: 'forecast_not_published',
      });
      expect(result).not.toHaveProperty('forecast_rows');
    }
    expect(results[0]?.guidance).toBe(
      'No public wind and solar forecast covers New York ISO (NYIS). CAISO, ERCOT, and SPP publish one.',
    );
  });

  it('say what is missing and how long to wait, apart from the mix', async () => {
    const grid = openGrid(NOW, {
      [HOSTS.caisoOutlook]: outlookHost(NOW),
      [HOSTS.caisoOasis]: status(429, { 'retry-after': '120' }),
    });
    const ask = { regions: ['California'], start: '2026-12-23', include_forecast: true };
    const result = only(generationIn(await grid.run(getGenerationTool, ask)));
    expect(result).toMatchObject({
      outcome: 'ok',
      forecast_outcome: 'upstream_unavailable',
      forecast_gaps: [
        {
          start: '2026-12-23T08:00:00Z',
          end: '2026-12-25T08:00:00Z',
          reason: 'upstream_unavailable',
        },
      ],
      guidance:
        'Wind and solar forecast: CAISO did not answer. Call again for this item in a few minutes.',
    });
    expect(result.retry_after_seconds).toBeGreaterThanOrEqual(120);
  });

  it('are said to be switched off with their operator', async () => {
    const grid = openGrid(
      NOW,
      { [HOSTS.eiaFiles]: saved() },
      { disabledMarkets: new Set(['CAISO']) },
    );
    const ask = { regions: ['California'], ...DAY, include_forecast: true };
    expect(only(generationIn(await grid.run(getGenerationTool, ask)))).toMatchObject({
      outcome: 'ok',
      forecast_outcome: 'forecast_not_published',
      guidance:
        "The wind and solar forecast for California ISO (CISO) is CAISO's, and CAISO is switched off on this server.",
    });
  });

  it('are left out unless they are asked for', async () => {
    const result = only(
      generationIn(await california().run(getGenerationTool, { regions: ['California'] })),
    );
    expect(result).not.toHaveProperty('forecast_outcome');
  });

  it('keep the call from failing when they are all that answers', async () => {
    const grid = openGrid(NOW, {
      [HOSTS.caisoOutlook]: down,
      [HOSTS.eiaFiles]: down,
      [HOSTS.caisoOasis]: oasisHost(() => fixtureBytes('caiso-renewable-forecast.zip')),
    });
    const result = only(
      generationIn(
        await grid.run(getGenerationTool, {
          regions: ['California'],
          start: '2026-12-23',
          include_forecast: true,
        }),
      ),
    );
    expect(result).toMatchObject({ outcome: 'upstream_unavailable', rows: [] });
    expect(result.forecast_rows_total).toBe(24);
  });
});

describe('a list of regions', () => {
  it('is read in order up to ten, counting one typed twice once', async () => {
    const zones = 'ABCDEFGHIJK'.split('').map((letter) => `Zone ${letter}`);
    const { deferred, results } = generationIn(
      await openNewYork().run(getGenerationTool, { regions: ['Zone A', 'ZONE A', ...zones] }),
    );
    expect(results.map(({ requested }) => requested)).toEqual(zones.slice(0, 10));
    expect(deferred).toEqual(['Zone K']);
  });

  it('keeps what one has when another’s source fails or its name isn’t clear', async () => {
    const grid = openGrid(NOW, { [HOSTS.nyiso]: nyisoSite(NOW), [HOSTS.eiaFiles]: down });
    const { results } = generationIn(
      await grid.run(getGenerationTool, {
        regions: ['PJM', 'New York', 'Portland', 'Xyzzyville'],
        ...DAY,
      }),
    );
    expect(results.map(({ outcome }) => outcome)).toEqual([
      'upstream_unavailable',
      'ok',
      'ambiguous',
      'not_found',
    ]);
    expect(results[0]?.guidance).toBe(
      'EIA did not answer. Call again for this item in a few minutes.',
    );
  });

  it('ends the call when no source answers for any, and names each', async () => {
    const grid = openGrid(NOW, { [HOSTS.nyiso]: down, [HOSTS.eiaFiles]: down });
    const error = toldError(
      await grid.run(getGenerationTool, { regions: ['PJM', 'New York'], ...DAY }),
    );
    expect(error.data).toMatchObject({
      reason: 'all_sources_unavailable',
      items: [
        { requested: 'PJM', id: 'PJM', source: 'EIA' },
        { requested: 'New York', id: 'NYIS' },
      ],
    });
  });

  it.each([
    ['NYIS', ['New York ISO', 'NYSEG', 'Zone–J', '“New York”']],
    ['CISO', ['PG&E', 'San José, CA', 'San Jose\u0301, CA', 'California']],
    ['ERCO', ['Ft. Worth, TX', 'Dallas–Fort Worth', 'Peñitas, TX', 'D’Hanis, TX']],
    ['PJM', ['ComEd', 'Chicago, IL', 'Ohio']],
  ])('finds %s however a place in it is written', async (id, regions) => {
    const { results } = generationIn(
      await openNewYork().run(getGenerationTool, { regions, ...DAY, limit: 1 }),
    );
    expect(results.map(({ outcome, region }) => [region?.id, outcome])).toEqual(
      regions.map(() => [id, 'ok']),
    );
  });
});

describe('a table stored beside the rows', () => {
  const ASK = { regions: ['New York'], ...DAY, fuels: ['wind'], limit: 5 };

  it('has every row read', async () => {
    const grid = openNewYork();
    await grid.run(getGenerationTool, ASK);
    const store = openTableStore();
    setCalendar(NOW);
    const result = await store.run(getGenerationTool, { ...ASK, stage: true });
    const { dataset, results } = result.structuredContent as unknown as Generation;
    expect(dataset).toMatchObject({ row_count: 24 });
    expect(results[0]?.rows).toHaveLength(5);
    const stored = await store.bridge.query(
      store.start(),
      `SELECT co2_tonnes, co2_lb_per_mwh FROM ${dataset?.name} ORDER BY interval_start DESC LIMIT 1`,
      { limit: 1, offset: 0 },
    );
    expect(stored.rows).toEqual([{ co2_tonnes: 0, co2_lb_per_mwh: 0 }]);
  });

  it('that can’t be stored leaves the rows, and a notice in its place', async () => {
    const grid = openNewYork();
    await grid.run(getGenerationTool, ASK);
    const store = openTableStore({ provider: 'none' });
    setCalendar(NOW);
    const result = await store.run(getGenerationTool, { ...ASK, stage: true });
    const generation = result.structuredContent as unknown as Generation;
    expect(generation).not.toHaveProperty('dataset');
    expect(generation.results).toMatchObject([{ outcome: 'ok', rows_total: 24 }]);
    expect(generation.notice).toMatch(/no table/i);
  });
});
