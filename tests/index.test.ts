/**
 * @fileoverview What the entry point sets for the whole process before the server starts.
 * @module tests/index
 */

import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { openTableStore } from './helpers/table-store.js';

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

it('leaves the host time zone unchanged', () => {
  expect(zonesAtStart).toEqual(['America/Los_Angeles']);
});

it('compares stored times with zoned times in UTC on both runtimes', async () => {
  const store = openTableStore();
  const ctx = store.start();
  const canvas = await store.canvas?.acquire(undefined, ctx);
  const result = await canvas?.query(
    "SELECT TIMESTAMP '2026-11-01 06:00:00' = TIMESTAMPTZ '2026-11-01 06:00:00+00' AS same",
  );
  expect(result?.rows).toEqual([{ same: true }]);
});
