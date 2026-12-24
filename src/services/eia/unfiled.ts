/**
 * @fileoverview Tells a 0 that EIA measured from one that only stands where nothing was filed, by the
 * other values of the same hour. For whole authorities: EIA has nothing to hold a sub-region against.
 * @module services/eia/unfiled
 */

import type { GenerationRow, LoadRow } from '@/services/grid/types.js';
import { GENERATION_ONLY_AUTHORITIES } from './authorities.js';

/**
 * How far apart generation and what became of it may be where a 0 between them is real. The widest
 * seen beside a real one was 20 MW, and the next value was 27.
 */
const ZERO_SLACK_MW = 25;

/** Parts are apart from their total by more than both of these. */
const APART_MW = 100;
const APART_SHARE = 0.1;

/** Whether fuels, or flows, add up to something other than EIA's own total of them. */
export const isFarApart = (sumMw: number, totalMw: number): boolean =>
  Math.abs(sumMw - totalMw) > Math.max(APART_MW, APART_SHARE * Math.abs(totalMw));

/** One hour of a whole authority. A value that isn't known is absent. */
export interface HourTotals {
  demandMw?: number | undefined;
  netGenerationMw?: number | undefined;
  /** Generation minus demand. */
  netInterchangeMw?: number | undefined;
}

const areClose = (a: number | undefined, b: number | undefined): boolean =>
  a !== undefined && b !== undefined && Math.abs(a - b) <= ZERO_SLACK_MW;

/** Demand and interchange, without a 0 that the hour's other values contradict or can't confirm. */
export function measuredTotals({
  demandMw,
  netGenerationMw,
  netInterchangeMw,
}: HourTotals): Pick<LoadRow, 'demandMw' | 'netInterchangeMw'> {
  const isEmpty = netGenerationMw === 0 && netInterchangeMw === 0;
  const demand =
    demandMw !== 0 || (areClose(netGenerationMw, netInterchangeMw) && !isEmpty)
      ? demandMw
      : undefined;
  const hasInterchange = netInterchangeMw !== 0 || areClose(netGenerationMw, demand);
  return {
    ...(demand !== undefined && { demandMw: demand }),
    ...(hasInterchange && netInterchangeMw !== undefined && { netInterchangeMw }),
  };
}

export const isAllZero = (mw: GenerationRow['mw']): boolean =>
  Object.values(mw).every((value) => value === 0);

/** Whether an authority made nothing, where every fuel is 0 and could also never have been filed. */
function isIdle(
  authority: string,
  { demandMw, netGenerationMw, netInterchangeMw }: HourTotals,
): boolean {
  if (demandMw === undefined && netInterchangeMw !== undefined) {
    // Whatever the demand is, no more goes out than is made.
    if (netInterchangeMw > ZERO_SLACK_MW) return false;
    // EIA left Southeastern Power's total blank for two months. Elsewhere, that is a missing report.
    if (netGenerationMw === undefined) return GENERATION_ONLY_AUTHORITIES.has(authority);
  }
  return netGenerationMw === 0 && !(demandMw === 0 && netInterchangeMw === 0);
}

/**
 * Holds an hour's fuels against EIA's total. `unfiled`: every fuel is 0, and the hour doesn't bear it
 * out. `eiaTotalMw` is there where the fuels add up to something else.
 */
export function checkFuels(
  authority: string,
  mw: GenerationRow['mw'],
  totals: HourTotals,
): 'unfiled' | Pick<GenerationRow, 'eiaTotalMw'> {
  if (isAllZero(mw)) return isIdle(authority, totals) ? {} : 'unfiled';
  const { netGenerationMw } = totals;
  if (!netGenerationMw) return {};
  const sumMw = Object.values(mw).reduce((sum, value) => sum + value, 0);
  return isFarApart(sumMw, netGenerationMw) ? { eiaTotalMw: netGenerationMw } : {};
}
