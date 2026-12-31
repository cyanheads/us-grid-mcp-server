/**
 * @fileoverview Finds the columns of EIA's half-year files by header text, in both layouts EIA has
 * used: 44 columns through June 2024, 65 since.
 * @module services/eia/columns
 */

import { fuelForLabel, isFuel } from '@/services/grid/fuels.js';
import type { Fuel } from '@/services/grid/types.js';
import { findColumns, normalizeHeader } from '@/services/net/csv.js';

/** `BALANCE` has whole authorities, `SUBREGION` has the demand of parts of some of them. */
export type EiaFileKind = 'BALANCE' | 'SUBREGION';

/** One native fuel column and its twin with the values as the authority filed them. */
export interface FuelColumn {
  adjusted: number;
  fuel: Fuel;
  reported?: number;
}

/** Positions in a row. An absent one means the file has no such column. */
export interface FileColumns {
  authority: number;
  demand: number;
  forecast?: number;
  fuels: readonly FuelColumn[];
  interchange?: number;
  localEnd: number;
  /** EIA's own total, which the fuels don't always add up to. */
  netGeneration?: number;
  region?: number;
  /** Absent when the file has only one demand column, so nothing in it can be marked estimated. */
  reportedDemand?: number;
  subRegion?: number;
  /** Fuel names this server doesn't know. Their energy is counted as `unknown`. */
  unrecognizedFuels: readonly string[];
  utcEnd: number;
}

const ROW_KEYS = {
  authority: 'Balancing Authority',
  localEnd: 'Local Time at End of Hour',
  utcEnd: 'UTC Time at End of Hour',
} as const;

const FUEL_PREFIX = 'Net Generation (MW) from ';
const ADJUSTED_SUFFIX = ' (Adjusted)';

/** Fuel names as the adjusted columns misspell them, and as the reported ones have them. */
const MISSPELLED: ReadonlyMap<string, string> = new Map([
  ['Solar witho Integrated Battery Storage', 'Solar with Integrated Battery Storage'],
]);

function fuelColumns(header: readonly string[]): Pick<FileColumns, 'fuels' | 'unrecognizedFuels'> {
  // The files put two spaces in `Pumped Storage  (Adjusted)`.
  const names = header.map(normalizeHeader);
  const positions = new Map(names.map((name, index) => [name, index]));
  const fuels: FuelColumn[] = [];
  const unrecognizedFuels: string[] = [];
  for (const [adjusted, name] of names.entries()) {
    if (!name.startsWith(FUEL_PREFIX) || !name.endsWith(ADJUSTED_SUFFIX)) continue;
    const written = name.slice(FUEL_PREFIX.length, -ADJUSTED_SUFFIX.length);
    const label = MISSPELLED.get(written) ?? written;
    const meaning = fuelForLabel('EIA', label);
    const known = meaning && isFuel(meaning) ? meaning : undefined;
    if (!known) unrecognizedFuels.push(label);
    const reported = positions.get(FUEL_PREFIX + label);
    fuels.push({
      adjusted,
      fuel: known ?? 'unknown',
      ...(reported !== undefined && { reported }),
    });
  }
  return { fuels, unrecognizedFuels };
}

/**
 * Reads the header of a half-year file.
 *
 * @throws {McpError} `reason: 'missing_columns'` when the authority, a time, or demand is missing.
 */
export function readFileHeader(
  header: readonly string[],
  kind: EiaFileKind,
  report: string,
): FileColumns {
  if (kind === 'SUBREGION') {
    const required = { ...ROW_KEYS, demand: 'Demand (MW)', subRegion: 'Sub-Region' };
    return { ...findColumns(header, report, required), fuels: [], unrecognizedFuels: [] };
  }
  return {
    ...findColumns(
      header,
      report,
      { ...ROW_KEYS, demand: 'Demand (MW) (Adjusted)' },
      {
        forecast: 'Demand Forecast (MW)',
        interchange: 'Total Interchange (MW) (Adjusted)',
        netGeneration: 'Net Generation (MW) (Adjusted)',
        reportedDemand: 'Demand (MW)',
        region: 'Region',
      },
    ),
    ...fuelColumns(header),
  };
}

/** Positions in a row of a file of flows, which has one for each hour of each pair of neighbors. */
export interface FlowColumns {
  authority: number;
  /** Above zero is an export of the authority's to the neighbor. */
  mw: number;
  neighbor: number;
  utcEnd: number;
}

/** @throws {McpError} `reason: 'missing_columns'` when one is missing. */
export const readFlowHeader = (header: readonly string[], report: string): FlowColumns =>
  findColumns(header, report, {
    authority: ROW_KEYS.authority,
    mw: 'Interchange (MW)',
    neighbor: 'Directly Interconnected Balancing Authority',
    utcEnd: ROW_KEYS.utcEnd,
  });

/** EIA has a 0 where an authority of any size sent no forecast. Below zero is what one did send. */
export const forecastMw = (mw: number | undefined): number | undefined =>
  mw === 0 ? undefined : mw;
