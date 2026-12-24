/**
 * @fileoverview What the entry point sets for the whole process before the server starts.
 * @module tests/index
 */

import { DuckDBInstance } from '@duckdb/node-api';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

const createApp = vi.hoisted(() => vi.fn());
vi.mock('@cyanheads/mcp-ts-core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cyanheads/mcp-ts-core')>()),
  createApp,
}));

beforeAll(() => vi.stubEnv('TZ', 'America/Los_Angeles'));
afterAll(() => vi.unstubAllEnvs());

it('puts DuckDB on UTC, whatever zone the machine is in, so that now() can be compared with stored times', async () => {
  await import('@/index.js');
  expect(createApp).toHaveBeenCalledOnce();
  const connection = await (await DuckDBInstance.create()).connect();
  const reader = await connection.runAndReadAll(
    "SELECT TIMESTAMP '2026-11-01 06:00:00' = TIMESTAMPTZ '2026-11-01 06:00:00+00' AS same",
  );
  expect(reader.getRowObjects()).toEqual([{ same: true }]);
  connection.closeSync();
});
