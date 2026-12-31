/**
 * @fileoverview EIA region identifiers and derived rows on both MCP surfaces.
 * @module tests/mcp-server/tools/definitions/aggregates
 */
import { describe, expect, it } from 'vitest';
import { findLocationsTool } from '@/mcp-server/tools/definitions/find-locations.tool.js';
import { getConditionsTool } from '@/mcp-server/tools/definitions/get-conditions.tool.js';
import { getGenerationTool } from '@/mcp-server/tools/definitions/get-generation.tool.js';
import { getLoadTool } from '@/mcp-server/tools/definitions/get-load.tool.js';
import { getPricesTool } from '@/mcp-server/tools/definitions/get-prices.tool.js';
import { AGGREGATES } from '@/services/eia/aggregates.js';
import { REGIONS } from '@/services/places/data/regions.data.js';
import { restoreClockAfterEach } from '../../../helpers/clock.js';
import { eiaFixture } from '../../../helpers/eia.js';
import { apiTables, apiWith } from '../../../helpers/eia-api.js';
import { range, rowsOf } from '../../../helpers/market.js';
import { openTableStore, setCalendar } from '../../../helpers/table-store.js';
import { expectSame } from '../../../helpers/tool-sites.js';
import { status } from '../../../helpers/upstream.js';
import { eiaHost, HOSTS, openGrid } from '../../../helpers/whole-grid.js';

restoreClockAfterEach();
const NOW = '2026-12-23T22:00Z';
const span = { start: '2026-12-21T06:00Z', end: '2026-12-21T07:00Z' };
const open = () =>
  openGrid(NOW, {
    [HOSTS.eiaFiles]: eiaHost({
      BALANCE_2026_Jul_Dec: eiaFixture('eia-balance-20261221-three-regions.csv'),
    }),
  });

const hours = { start: '2026-12-21T06:00Z', end: '2026-12-21T09:00Z' };
const header =
  'Balancing Authority,Region,UTC Time at End of Hour,Local Time at End of Hour,Demand Forecast (MW),Demand (MW),Demand (MW) (Adjusted),Total Interchange (MW) (Adjusted),Net Generation (MW) (Adjusted),Net Generation (MW) from Natural Gas,Net Generation (MW) from Natural Gas (Adjusted)';
const record = (code: string, area: string, end: number, values: string, day = '12/21/2026') => {
  const label = `${day} ${end}:00:00 AM`;
  return `${code},${area},${label},${label},${values}`;
};
const file = (...lines: string[]) => [header, ...lines, ''].join('\n');
const mixed = file(
  ...[7, 8, 9].map((h) =>
    record('ISNE', 'NE', h, h === 8 ? '45,0,0,0,26,0,0' : '45,50,50,10,60,60,60'),
  ),
  ...[7, 8, 9].map((h) =>
    record(
      'PJM',
      'MIDA',
      h,
      h === 8
        ? '0,80,80,20,100,100,100'
        : h === 9
          ? '85,120,90,10,100,100,100'
          : '75,80,80,20,100,100,100',
    ),
  ),
  ...[7, 8, 9].map((h) => record('SEPA', 'SE', h, ',,,30,30,30,30')),
);
const withMixed = () =>
  openGrid(NOW, { [HOSTS.eiaFiles]: eiaHost({ BALANCE_2026_Jul_Dec: mixed }) });

describe('EIA aggregates', () => {
  it('keeps the same tools for an aggregate with its full name or a country suffix', async () => {
    const grid = open();
    expect(AGGREGATES).toHaveLength(14);
    for (const { id, name } of AGGREGATES) {
      const labels = [`${id}, USA`, `${name} (${id})`, `${name} (${id}), U.S.`];
      for (const query of labels) {
        const found = await grid.run(findLocationsTool, { query });
        expectSame(found);
        expect(found.structured.matches, query).toMatchObject([
          { id, available: ['usgrid_get_load', 'usgrid_get_generation'] },
        ]);
      }
      for (const tool of [getLoadTool, getGenerationTool]) {
        const data = await grid.run(tool, { regions: labels, ...span });
        expectSame(data);
        expect(data.structured.results).toMatchObject(labels.map(() => ({ region: { id } })));
      }
      for (const result of [
        await grid.run(getConditionsTool, { regions: labels }),
        await grid.run(getPricesTool, { locations: labels, ...span }),
      ]) {
        expectSame(result);
        expect(result.structured.results).toMatchObject(
          labels.map(() => ({
            outcome: 'not_found',
            why: id === 'US48' ? 'whole_country' : 'not_covered',
            guidance: expect.stringContaining('usgrid_get_load'),
          })),
        );
      }
    }
  });

  it('distinguishes a regional prefix from a sub-region when dating load history', async () => {
    const result = await open().run(getLoadTool, {
      regions: ['EIA:FLA', 'US48', 'NYIS:ZONJ'],
      source: 'eia',
      start: '2014-06-01',
      end: '2014-06-01',
    });
    expectSame(result);
    expect(result.structured.results).toMatchObject([
      { guidance: expect.stringContaining('EIA starts at 2015-07-01.') },
      { guidance: expect.stringContaining('EIA starts at 2015-07-01.') },
      { guidance: expect.stringContaining('EIA starts at 2018-07-01.') },
    ]);
  });

  it('offers aggregate choices first only where the name needs a choice', async () => {
    const grid = open();
    const result = await grid.run(getLoadTool, {
      regions: ['Florida', 'Northwest', 'Tennessee', 'NW', 'SE', 'SW'],
      ...span,
    });
    expectSame(result);
    for (const [index, code] of ['FLA', 'NW', 'TEN', 'NW', 'SE', 'SW'].entries()) {
      const rows = result.structured.results as { outcome: string; candidates: { id: string }[] }[];
      expect(rows[index]?.outcome).toBe('ambiguous');
      expect(rows[index]?.candidates[0]?.id).toBe(`EIA:${code}`);
    }
    expect(grid.asked()).toEqual([]);
  });

  it('makes aggregate ids discoverable without offering a conditions call', async () => {
    const grid = open();
    for (const [query, id] of [
      ['United States', 'US48'],
      ['eia:fla', 'EIA:FLA'],
    ] as const) {
      const found = await grid.run(findLocationsTool, { query });
      expect(found.structured).toMatchObject({
        matches: [{ id, available: ['usgrid_get_load', 'usgrid_get_generation'] }],
      });
      expect(found.text).toContain(id);
      const conditions = await grid.run(getConditionsTool, { regions: [query] });
      expectSame(conditions);
      expect(conditions.structured.results).toMatchObject([
        { outcome: 'not_found', guidance: expect.stringContaining('usgrid_get_load') },
      ]);
    }
    expect(grid.asked()).toEqual([]);
  });

  it('counts only reported hours, keeps genuine forecasts and omits incomplete errors', async () => {
    const grid = withMixed();
    const result = await grid.run(getLoadTool, {
      regions: ['US48'],
      include_neighbors: true,
      ...hours,
    });
    expectSame(result);
    expect(result.structured.results).toMatchObject([
      {
        outcome: 'ok',
        neighbor_outcome: 'no_data',
        neighbor_guidance: expect.stringContaining('individual balancing authorities'),
        summary: { error_rows: 1, estimated_rows: 1 },
        rows: [
          { demand_mw: 130, net_interchange_mw: 60, day_ahead_forecast_mw: 120, error_mw: 10 },
          { demand_mw: 80, missing_authorities: ['ISNE'] },
          { demand_mw: 140, estimated: true, reported_demand_mw: 170, day_ahead_forecast_mw: 130 },
        ],
      },
    ]);
    expect(result.structured.notice).toContain('1 hour with missing authorities');
    const only = await grid.run(getLoadTool, {
      regions: ['US48'],
      start: '2026-12-21T07:00Z',
      end: '2026-12-21T08:00Z',
    });
    expect(only.text).not.toContain('more net exports');
    expect(JSON.stringify(only.structured)).not.toContain('day_ahead_forecast_mw');
    expect(grid.asked()).toHaveLength(1);
  });

  it('leaves unfiled generation out before summing member emissions and staging all pages', async () => {
    const grid = withMixed();
    const ask = { regions: ['US48'], ...hours, limit: 1, offset: 1, include_forecast: true };
    const result = await grid.run(getGenerationTool, ask);
    expectSame(result);
    expect(result.structured).toMatchObject({
      next_offset: 2,
      results: [
        {
          rows_total: 3,
          forecast_outcome: 'forecast_not_published',
          rows: [{ total_mw: 130, missing_authorities: ['ISNE'] }],
        },
      ],
    });
    expect(result.text).toContain('more net exports');
    expect(JSON.stringify(result.structured)).not.toContain('co2_tonnes');
    const only = await grid.run(getGenerationTool, {
      regions: ['US48'],
      start: '2026-12-21T07:00Z',
      end: '2026-12-21T08:00Z',
    });
    expect(only.text).not.toContain('more net exports');
    const store = openTableStore();
    setCalendar(NOW);
    for (const tool of [getGenerationTool, getLoadTool]) {
      const answer = await store.run(tool, { regions: ['US48'], ...hours, limit: 1, stage: true });
      const { dataset } = answer.structuredContent as {
        dataset: { name: string; row_count: number };
      };
      expect(dataset.row_count).toBe(3);
      const stored = await store.bridge.query(
        store.start(),
        `SELECT missing_authorities FROM ${dataset.name} ORDER BY interval_start`,
        { limit: 3, offset: 0 },
      );
      expect(stored.rows.map((row) => row.missing_authorities)).toEqual([null, 'ISNE', null]);
    }
  });

  it('serves the next page of a multi-year national series without downloading every half again', async () => {
    const files: Record<string, string> = {};
    // Even sparse files allocate a column for the full half-year for each reporting authority.
    for (const year of [2023, 2024, 2025]) {
      for (const [half, month] of [
        ['Jan_Jun', '01'],
        ['Jul_Dec', '07'],
      ] as const) {
        files[`BALANCE_${year}_${half}`] = file(
          ...REGIONS.map(({ id }) =>
            record(id, 'NW', 7, '45,50,50,10,60,60,60', `${month}/02/${year}`),
          ),
        );
      }
    }
    const grid = openGrid(NOW, { [HOSTS.eiaFiles]: eiaHost(files) });
    const query = { regions: ['US48'], start: '2023-01-02', end: '2025-07-03', limit: 1 };
    const first = await grid.run(getLoadTool, query);
    expect(first.structured).toMatchObject({ next_offset: 1, results: [{ rows_total: 6 }] });
    expect(grid.asked()).toHaveLength(6);
    const next = await grid.run(getLoadTool, { ...query, offset: 1 });
    expectSame(next);
    expect(next.structured.results).toMatchObject([
      { rows: [{ interval_start: '2023-07-02T06:00:00Z' }] },
    ]);
    expect(grid.asked()).toEqual([]);
  });

  it('upgrades a partial older cache and combines both halves on a UTC boundary', async () => {
    const files = {
      BALANCE_2025_Jan_Jun: file(record('CISO', 'CAL', 5, '20,30,30,1,31,31,31', '07/01/2025')),
      BALANCE_2025_Jul_Dec: file(record('PJM', 'MIDA', 5, '11,12,12,1,13,13,13', '07/01/2025')),
    };
    const grid = openGrid(NOW, { [HOSTS.eiaFiles]: eiaHost(files) });
    const window = { start: '2025-07-01T04:00Z', end: '2025-07-01T05:00Z', source: 'eia' };
    await grid.run(getLoadTool, { regions: ['PJM'], ...window });
    grid.asked();
    const result = await grid.run(getLoadTool, { regions: ['US48', 'PJM'], ...window });
    expectSame(result);
    expect(result.structured.results).toMatchObject([
      { rows: [{ demand_mw: 42 }], sources: [{ files: 2 }] },
      { rows: [{ demand_mw: 12 }] },
    ]);
    expect(grid.asked()).toHaveLength(2);
    const gen = await grid.run(getGenerationTool, { regions: ['US48'], ...window });
    expect(gen.structured.results).toMatchObject([
      { rows: [{ total_mw: 44, co2_tonnes: expect.any(Number) }] },
    ]);
    expect(grid.asked()).toEqual([]);
  });

  it('never counts the half that arrived as all the demand', async () => {
    const grid = openGrid(NOW, {
      [HOSTS.eiaFiles]: eiaHost({
        BALANCE_2025_Jan_Jun: status(503),
        BALANCE_2025_Jul_Dec: file(record('PJM', 'MIDA', 5, '11,12,12,1,13,13,13', '07/01/2025')),
      }),
    });
    const [series] = await grid.load(['US48'], range('2025-07-01T04:00Z', '2025-07-01T05:00Z'));
    expect(series).toMatchObject({ segments: [], gaps: [{ reason: 'upstream_unavailable' }] });
  });

  it('uses the earliest publication cutoff and never fills missing members from the wrong source', async () => {
    const balance = file(
      record('FPL', 'FLA', 7, '20,30,30,1,31,31,31'),
      record('FPL', 'FLA', 8, '21,,,,,,'),
      record('PJM', 'MIDA', 7, '11,12,12,1,13,13,13'),
      record('PJM', 'MIDA', 8, '12,13,13,2,15,15,15'),
    );
    const sites = { [HOSTS.eiaFiles]: eiaHost({ BALANCE_2026_Jul_Dec: balance }) };
    const ask = { regions: ['US48', 'EIA:FLA'], start: hours.start, end: '2026-12-21T08:00Z' };
    const keyless = openGrid(NOW, sites);
    const load = await keyless.run(getLoadTool, ask);
    expect(load.structured.results).toMatchObject([
      {
        rows: [{ demand_mw: 42 }, { day_ahead_forecast_mw: 33 }],
        gaps: [{ reason: 'needs_eia_key' }],
      },
      { rows: [{ demand_mw: 30 }, { day_ahead_forecast_mw: 21 }] },
    ]);
    expect(load.structured.results).not.toContainEqual(
      expect.objectContaining({
        rows: expect.arrayContaining([expect.objectContaining({ demand_mw: 13 })]),
      }),
    );
    const period = '2026-12-21T08';
    const api = apiTables({
      'region-data': apiWith([
        { respondent: 'US48', period, value: '40', type: 'D' },
        { respondent: 'FLA', period, value: '27', type: 'D' },
      ]),
      'fuel-type-data': apiWith([
        { respondent: 'US48', period, value: '41', fueltype: 'NG', 'type-name': 'Natural Gas' },
        { respondent: 'FLA', period, value: '28', fueltype: 'NG', 'type-name': 'Natural Gas' },
      ]),
    });
    const keyed = openGrid(NOW, { ...sites, [HOSTS.eiaApi]: api }, { eiaApiKey: 'TEST-KEY' });
    const actual = await keyed.run(getLoadTool, ask);
    expect(actual.structured.results).toMatchObject([
      { rows: [{ demand_mw: 42 }, { demand_mw: 40 }] },
      { rows: [{ demand_mw: 30 }, { demand_mw: 27 }] },
    ]);
    const mix = await keyed.run(getGenerationTool, ask);
    expectSame(mix);
    expect(mix.structured.results).toMatchObject([
      {
        rows: [{ total_mw: 44 }, { total_mw: 41 }],
        sources: [{ basis: 'eia_adjusted' }, { basis: 'eia_as_reported' }],
      },
      { rows: [{ total_mw: 31 }, { total_mw: 28 }] },
    ]);
    expect(JSON.stringify(mix.structured)).not.toContain('TEST-KEY');
  });

  it('counts a fall-back day once per UTC hour and obeys the read ceiling', async () => {
    const grid = openGrid(NOW, {
      [HOSTS.eiaFiles]: eiaHost({
        BALANCE_2026_Jul_Dec: eiaFixture('eia-balance-2026-jul-dec.csv'),
      }),
    });
    const result = await grid.run(getLoadTool, {
      regions: ['EIA:NE'],
      start: '2026-11-01',
      end: '2026-11-01',
    });
    expect(result.structured.results).toMatchObject([
      { rows_total: 25, summary: { minutes_expected: 1500 } },
    ]);
    const [limited] = await grid.load(['US48'], range('2026-11-01T04:00Z', '2026-11-01T09:00Z'), {
      changes: { rowsPerSeries: 2 },
    });
    expect(limited?.gaps).toContainEqual(expect.objectContaining({ reason: 'row_ceiling' }));
    expect(limited && rowsOf(limited)).toHaveLength(2);
  });
  it('preserves standalone market and state names', async () => {
    const result = await open().run(getLoadTool, {
      regions: ['Texas', 'California', 'New York', 'New England', 'NE', 'NY'],
      source: 'eia',
      ...span,
    });
    expectSame(result);
    expect(result.structured.results).toMatchObject([
      { region: { id: 'ERCO' } },
      { region: { id: 'CISO' } },
      { region: { id: 'NYIS' } },
      { region: { id: 'ISNE' } },
      { outcome: 'ambiguous', candidates: [{ id: 'SWPP' }, { id: 'SWPW' }, { id: 'BHBA' }] },
      { region: { id: 'NYIS' } },
    ]);
  });
  it('uses each hour’s historical membership and preserves an empty hour as a gap', async () => {
    const data = file(
      record('WACM', 'NW', 7, '10,12,12,1,13,13,13'),
      record('BHBA', 'NW', 8, '20,22,22,1,23,23,23'),
      record('BHBA', 'NW', 9, '21,23,23,1,24,24,24'),
      record('PJM', 'MIDA', 7, '30,32,32,1,33,33,33'),
      record('PJM', 'NW', 8, '30,33,33,1,34,34,34'),
      record('PJM', 'MIDA', 9, '31,34,34,1,35,35,35'),
    );
    const grid = openGrid(NOW, { [HOSTS.eiaFiles]: eiaHost({ BALANCE_2026_Jul_Dec: data }) });
    const result = await grid.run(getLoadTool, {
      regions: ['EIA:NW', 'EIA:MIDA', 'EIA:FLA'],
      ...hours,
    });
    expectSame(result);
    expect(result.structured.results).toMatchObject([
      { rows: [{ demand_mw: 12 }, { demand_mw: 55 }, { demand_mw: 23 }] },
      { rows: [{ demand_mw: 32 }, { demand_mw: 34 }], gaps: [{ reason: 'missing_upstream' }] },
      { rows: [], outcome: 'no_data' },
    ]);
    expect(result.structured.notice ?? '').not.toContain('missing authorities');
  });

  it('keeps measured fuel totals and the EIA total separate with operators disabled', async () => {
    const data = file(
      record('ERCO', 'TEX', 7, '10,12,12,1,500,30,30'),
      record('CISO', 'CAL', 7, '10,12,12,1,400,20,20'),
    );
    const grid = openGrid(
      NOW,
      { [HOSTS.eiaFiles]: eiaHost({ BALANCE_2026_Jul_Dec: data }) },
      { disabledMarkets: new Set(['ERCOT', 'CAISO']) },
    );
    const result = await grid.run(getGenerationTool, { regions: ['US48', 'EIA:TEX'], ...span });
    expectSame(result);
    expect(result.structured.results).toMatchObject([
      { rows: [{ total_mw: 50, eia_total_mw: 900 }] },
      { rows: [{ total_mw: 30, eia_total_mw: 500 }] },
    ]);
    expect(result.structured.notice).toContain('batteries');
    expect(grid.asked()).toHaveLength(1);
  });
  it('returns a regional fuel mix by EIA id', async () => {
    const result = await open().run(getGenerationTool, { regions: ['EIA:TEX'], ...span });
    expectSame(result);
    expect(result.structured.results).toMatchObject([
      { region: { id: 'EIA:TEX' }, rows: [{ total_mw: 46212, co2_tonnes: 13639.041 }] },
    ]);
  });
});
