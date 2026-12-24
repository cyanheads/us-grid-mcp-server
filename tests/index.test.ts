/**
 * @fileoverview What the entry point sets for the whole process before the server starts.
 * @module tests/index
 */

import { DuckDBInstance } from '@duckdb/node-api';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

/** The zone the process had at each start of the server. */
const zonesAtStart = vi.hoisted((): (string | undefined)[] => []);
vi.mock('@cyanheads/mcp-ts-core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cyanheads/mcp-ts-core')>()),
  createApp: () => zonesAtStart.push(process.env.TZ),
}));

// A machine on Pacific time.
beforeAll(async () => {
  vi.stubEnv('TZ', 'America/Los_Angeles');
  await import('@/index.js');
});
afterAll(() => vi.unstubAllEnvs());

it('puts the process on UTC, whatever zone the machine is in', () => {
  expect(zonesAtStart).toEqual(['UTC']);
});

// Bun keeps the change to itself, so there now() needs the form that the description of `sql` gives.
it.skipIf('bun' in process.versions)(
  'and DuckDB with it on Node, so that now() can be compared with stored times',
  async () => {
    const connection = await (await DuckDBInstance.create()).connect();
    const reader = await connection.runAndReadAll(
      "SELECT TIMESTAMP '2026-11-01 06:00:00' = TIMESTAMPTZ '2026-11-01 06:00:00+00' AS same",
    );
    expect(reader.getRowObjects()).toEqual([{ same: true }]);
    connection.closeSync();
  },
);
