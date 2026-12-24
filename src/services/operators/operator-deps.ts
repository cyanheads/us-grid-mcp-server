/**
 * @fileoverview What every operator module is built from, beside its own request budgets.
 * @module services/operators/operator-deps
 */

import { internalError, type McpError } from '@cyanheads/mcp-ts-core/errors';
import type { OperatorId, RegionRef } from '@/services/grid/types.js';
import { CacheBudget } from '@/services/net/unit-cache.js';

const MB = 1_000_000;

/** For a region that a module's `coverage` gives nothing for, so that nobody should ask it. */
export const noFeed = (id: OperatorId, { key }: RegionRef): McpError =>
  internalError(`${id} has no feed for ${key}.`);

/**
 * Memory limits shared by all markets, one for each kind of data. A module makes its own
 * `UnitCache` on a budget, and puts its market in every key.
 */
export interface OperatorBudgets {
  /** The newest interval of a market, every point in the reply. */
  readonly latest: CacheBudget;
  /** Days of load or generation, every authority and zone in the file. */
  readonly loadAndGeneration: CacheBudget;
  /** Location lists. */
  readonly locations: CacheBudget;
  /** Days of prices. */
  readonly priceDays: CacheBudget;
}

export function createOperatorBudgets(): OperatorBudgets {
  return {
    latest: new CacheBudget(8 * MB),
    loadAndGeneration: new CacheBudget(16 * MB),
    locations: new CacheBudget(16 * MB),
    priceDays: new CacheBudget(64 * MB),
  };
}
