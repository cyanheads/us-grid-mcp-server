/**
 * @fileoverview What every operator module is built from, beside its own request budgets.
 * @module services/operators/operator-deps
 */

import type { Series, Span } from '@/services/grid/types.js';
import { CacheBudget } from '@/services/net/unit-cache.js';

const MB = 1_000_000;

/** What a region that an operator doesn't publish gets in place of a series. */
export const notCovered = ({ endMs, startMs }: Span): Series<never> => ({
  segments: [],
  gaps: [{ startMs, endMs, reason: 'missing_upstream' }],
});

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
