/**
 * @fileoverview The time and row budget of one tool call.
 * @module services/grid/call-scope
 */

import type { Context } from '@cyanheads/mcp-ts-core';
import type { CallScope } from './types.js';

/** Leaves room inside a client's common 60-second limit. */
export const CALL_BUDGET_MS = 45_000;

/** Native rows one call may return over all its series, about 12 MB. */
export const ROW_CEILING = 120_000;

/**
 * Starts the clock, so call it first in a handler. The whole row ceiling belongs to one series
 * until `splitRows` divides it.
 *
 * `signal` fires for the caller's cancellation and for the deadline. Only the first is an error:
 * `ctx.signal.throwIfAborted()` separates them, and a passed deadline ends a series with a
 * `time_budget` gap.
 */
export function createCallScope(ctx: Context): CallScope {
  const deadlineMs = Date.now() + CALL_BUDGET_MS;
  return {
    ctx,
    deadlineMs,
    remainingMs: () => Math.max(0, deadlineMs - Date.now()),
    rowsPerSeries: ROW_CEILING,
    signal: AbortSignal.any([ctx.signal, AbortSignal.timeout(CALL_BUDGET_MS)]),
  };
}

/** The same call with the row ceiling shared equally. Call it once, before the first read. */
export function splitRows(call: CallScope, seriesCount: number): CallScope {
  return { ...call, rowsPerSeries: Math.floor(ROW_CEILING / Math.max(1, seriesCount)) };
}
