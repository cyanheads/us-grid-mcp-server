/**
 * @fileoverview The ten tools as one list, and each of them once through its schemas, its handler,
 * and both sides of its result, over the real services and a made-up network.
 * @module tests/mcp-server/tools/index
 */

import { describe, expect, it } from 'vitest';
import { allTools } from '@/mcp-server/tools/index.js';
import { restoreClockAfterEach } from '../../helpers/clock.js';
import { nyisoDays } from '../../helpers/nyiso-days.js';
import { price, series } from '../../helpers/series.js';
import { type Surfaces, surfacesOf } from '../../helpers/surfaces.js';
import { openTableStore } from '../../helpers/table-store.js';
import { HOSTS, openGrid } from '../../helpers/whole-grid.js';

restoreClockAfterEach();

const NAMES = [
  'usgrid_get_conditions',
  'usgrid_get_prices',
  'usgrid_find_price_spikes',
  'usgrid_get_load',
  'usgrid_get_generation',
  'usgrid_find_locations',
  'usgrid_list_reference',
  'usgrid_dataframe_describe',
  'usgrid_dataframe_query',
  'usgrid_dataframe_drop',
];

const toolNamed = (name: string) => {
  const tool = allTools.find((one) => one.name === name);
  if (!tool) throw new Error(`No tool ${name}.`);
  return tool;
};

/** Every string and number in a result, wherever it is. */
function valuesIn(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(valuesIn);
  if (value && typeof value === 'object') return Object.values(value).flatMap(valuesIn);
  return typeof value === 'string' || typeof value === 'number' ? [String(value)] : [];
}

/** That a call worked, and that a client which shows only text sees every value of it. */
function expectBoth({ isError, structured, text }: Surfaces): void {
  expect(isError).toBe(false);
  const shown = text.replace(/\\([!-/:-@[-`{-~])/g, '$1');
  const lacking = valuesIn(structured).filter((value) => !shown.includes(value));
  expect(lacking).toEqual([]);
}

describe('the list of tools', () => {
  it('has each tool once, the data tools before those for tables', () => {
    expect(allTools.map(({ name }) => name)).toEqual(NAMES);
  });

  it('marks only the tool that removes a table as one that writes', () => {
    const writes = allTools.filter(({ annotations }) => annotations?.readOnlyHint !== true);
    expect(writes.map(({ name }) => name)).toEqual(['usgrid_dataframe_drop']);
  });
});

describe('each tool, called once', () => {
  const NOW = '2026-12-23T22:15Z';
  const DAY = { start: '2026-12-10', end: '2026-12-10' };

  it.each([
    ['usgrid_get_conditions', { regions: ['NYISO'] }],
    ['usgrid_get_prices', { locations: ['Zone J'], ...DAY }],
    ['usgrid_find_price_spikes', { where: ['NYISO'], ...DAY }],
    ['usgrid_get_load', { regions: ['NYISO'], ...DAY }],
    ['usgrid_get_generation', { regions: ['NYISO'], ...DAY }],
    ['usgrid_find_locations', { query: 'Zone J', market: 'NYISO' }],
    ['usgrid_list_reference', { topic: 'regions' }],
  ])('%s gives the same on both sides', async (name, input) => {
    const spikes = { '2026-12-10T14:05Z': { 'N.Y.C.': 900 } } as const;
    const grid = openGrid(NOW, { [HOSTS.nyiso]: nyisoDays(NOW, spikes) });
    expectBoth(await grid.run(toolNamed(name), input));
  });

  it('the tools for tables find, read, and remove one', async () => {
    const store = openTableStore();
    const { name } = await store.stage({
      kind: 'prices',
      queryParams: {},
      items: [
        {
          location: { id: 'CAPITL', market: 'NYISO', name: 'Capital (Zone F)' },
          marketType: 'day_ahead',
          timeZone: 'America/New_York',
          series: series([price('2026-11-01T04:00Z', 60, 34.77)]),
        },
      ],
    });
    const run = async (tool: string, input: Record<string, unknown>) =>
      surfacesOf(await store.run(toolNamed(tool), input));

    const described = await run('usgrid_dataframe_describe', {});
    expectBoth(described);
    expect(described.structured).toMatchObject({ dataframes: [{ name, row_count: 1 }] });
    const read = await run('usgrid_dataframe_query', { sql: `SELECT price FROM ${name}` });
    expectBoth(read);
    expect(read.structured).toMatchObject({ rows: [{ price: 34.77 }] });
    const dropped = await run('usgrid_dataframe_drop', { name });
    expect(dropped.structured).toEqual({ name, dropped: true });
    expect((await run('usgrid_dataframe_describe', {})).structured).toEqual({ dataframes: [] });
  });
});
