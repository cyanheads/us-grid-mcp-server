/**
 * @fileoverview Production CO2 from EIA's annual balancing-authority factors.
 * @module services/grid/emissions
 */
import { EMISSION_FACTORS } from './emission-factors.data.js';
import type { GenerationRow, Series } from './types.js';

/** Both quantities add across intervals and authorities. The intensity does not. */
export interface Emissions {
  positiveMwh: number;
  pounds: number;
}

/** Full native interval. Unknown generation cannot be assigned a factor. */
export function estimateEmissions(
  authority: string,
  { mw, startMs, lengthSec }: GenerationRow,
): Emissions | undefined {
  if (mw.unknown) return;
  const factors = EMISSION_FACTORS.get(authority);
  if (!factors) return;
  const year = new Date(startMs).getUTCFullYear();
  const latest = factors.at(-1);
  const annual = latest && year >= latest[0] ? latest : factors.find(([y]) => y === year);
  const coal = Math.max(0, mw.coal ?? 0);
  const gas = Math.max(0, mw.natural_gas ?? 0) + Math.max(0, mw.dual_fuel ?? 0);
  const oil = Math.max(0, mw.oil ?? 0);
  if (!annual && (coal || gas || oil)) return;
  const hours = lengthSec / 3600;
  const positiveMw = Object.values(mw).reduce((sum, value) => sum + Math.max(0, value), 0);
  // Factors are lb/kWh. Imports are outside mw, and charging never offsets production.
  const pounds = annual ? (coal * annual[1] + gas * annual[2] + oil * annual[3]) * 1000 * hours : 0;
  return { pounds, positiveMwh: positiveMw * hours };
}

/** Leave aggregate rows as supplied, since their members have different factors. */
export function withEmissions(
  authority: string,
  series: Series<GenerationRow>,
): Series<GenerationRow> {
  if (!EMISSION_FACTORS.has(authority)) return series;
  return {
    ...series,
    segments: series.segments.map((segment) => ({
      ...segment,
      rows: segment.rows.map((row) => {
        const emissions = estimateEmissions(authority, row);
        return emissions ? { ...row, emissions } : row;
      }),
    })),
  };
}

/** In output units, before presentation rounding. Zero production has no intensity. */
export function emissionValues(emissions: Emissions | undefined): {
  co2_tonnes?: number;
  co2_lb_per_mwh?: number;
} {
  if (!emissions) return {};
  const { pounds, positiveMwh } = emissions;
  return {
    co2_tonnes: pounds * 0.00045359237,
    ...(positiveMwh > 0 && { co2_lb_per_mwh: pounds / positiveMwh }),
  };
}
