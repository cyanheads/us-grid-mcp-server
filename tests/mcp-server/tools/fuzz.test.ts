/**
 * @fileoverview The ten tools under made-up input, valid and not, while every source answers 404.
 * Each call ends in a result its schema accepts or in an error with a reason, and shows nothing of
 * the server.
 * @module tests/mcp-server/tools/fuzz
 */

import { ADVERSARIAL_STRINGS, fuzzTool } from '@cyanheads/mcp-ts-core/testing/fuzz';
import { describe, expect, it } from 'vitest';
import { allTools } from '@/mcp-server/tools/index.js';
import { restoreClockAfterEach } from '../../helpers/clock.js';
import { type Site, settle } from '../../helpers/market.js';
import { price, series } from '../../helpers/series.js';
import { surfacesOf } from '../../helpers/surfaces.js';
import { openTableStore } from '../../helpers/table-store.js';
import { status } from '../../helpers/upstream.js';
import { openGrid } from '../../helpers/whole-grid.js';

restoreClockAfterEach();

const NOTHING_ANYWHERE = new Proxy<Partial<Record<string, Site>>>({}, { get: () => status(404) });

it.each(allTools.map((tool) => [tool.name, tool] as const))(
  '%s takes any input',
  async (_, tool) => {
    openTableStore();
    openGrid('2026-12-24T07:00:00Z', NOTHING_ANYWHERE);
    // On the stopped clock, longer than one call may take.
    const report = await settle(
      fuzzTool(tool, { numRuns: 60, numAdversarial: 60, seed: 20_261_224, timeout: 120_000 }),
    );
    expect(report).toMatchObject({ crashes: [], leaks: [], prototypePollution: false });
    expect(report.totalRuns).toBeGreaterThanOrEqual(120);
  },
);

/** Every input that takes a text of the caller's own, with the rest of the call in order. */
const FREE_TEXT: readonly [tool: string, field: string, input: (text: string) => object][] = [
  ['usgrid_get_conditions', 'regions', (text) => ({ regions: [text] })],
  ['usgrid_get_prices', 'locations', (text) => ({ locations: [text] })],
  ['usgrid_get_prices', 'start', (text) => ({ locations: ['Houston'], start: text })],
  ['usgrid_find_price_spikes', 'where', (text) => ({ where: text, start: '2026-12-01' })],
  ['usgrid_get_load', 'regions', (text) => ({ regions: [text] })],
  ['usgrid_get_load', 'end', (text) => ({ regions: ['ERCOT'], start: '2026-12-01', end: text })],
  ['usgrid_get_generation', 'regions', (text) => ({ regions: [text] })],
  ['usgrid_find_locations', 'query', (text) => ({ query: text })],
  ['usgrid_dataframe_describe', 'name', (text) => ({ name: text })],
  ['usgrid_dataframe_query', 'sql', (text) => ({ sql: text })],
  [
    'usgrid_dataframe_query',
    'a value in sql',
    (text) => ({ sql: `SELECT '${text.replaceAll("'", "''")}' AS said` }),
  ],
  ['usgrid_dataframe_drop', 'name', (text) => ({ name: text })],
];

describe('a hostile text', () => {
  it.each(FREE_TEXT)('for %s in %s has an answer or a reason', async (name, _, input) => {
    const store = openTableStore();
    openGrid('2026-12-24T07:00:00Z', NOTHING_ANYWHERE);
    const { name: stored } = await store.stage({
      kind: 'prices',
      queryParams: {},
      items: [
        {
          location: { id: 'CAPITL', market: 'NYISO', name: 'Capital' },
          marketType: 'day_ahead',
          timeZone: 'America/New_York',
          series: series([price('2026-12-01T05:00Z', 60, 10)]),
        },
      ],
    });
    const tool = allTools.find((one) => one.name === name);
    if (!tool) throw new Error(`No tool ${name}.`);
    for (const text of ADVERSARIAL_STRINGS) {
      const answer = surfacesOf(await settle(store.run(tool, { ...input(text) })));
      if (answer.isError) {
        expect({ text, told: answer.structured.error }).toEqual({
          text,
          told: expect.objectContaining({
            data: expect.objectContaining({ reason: expect.stringMatching(/^[a-z_]+$/) }),
          }),
        });
      }
      expect(answer.text).not.toMatch(/\/(Users|home|node_modules)\/|\n\s+at \w/);
    }
    expect((await store.bridge.describe(store.start(), stored)).map((table) => table.name)).toEqual(
      [stored],
    );
  });
});
