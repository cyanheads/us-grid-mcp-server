/**
 * @fileoverview Finds the columns of EIA's half-year files by header text, in both layouts EIA has
 * used: 44 columns through June 2024, 65 since.
 * @module services/eia/columns
 */

import { fuelForLabel } from '@/services/grid/fuels.js';
import type { Fuel } from '@/services/grid/types.js';
import { findColumns } from '@/services/net/csv.js';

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
  const names = header.map((text) => text.trim().split(/\s+/).join(' '));
  const positions = new Map(names.map((name, index) => [name, index]));
  const fuels: FuelColumn[] = [];
  const unrecognizedFuels: string[] = [];
  for (const [adjusted, name] of names.entries()) {
    if (!name.startsWith(FUEL_PREFIX) || !name.endsWith(ADJUSTED_SUFFIX)) continue;
    const written = name.slice(FUEL_PREFIX.length, -ADJUSTED_SUFFIX.length);
    const label = MISSPELLED.get(written) ?? written;
    const meaning = fuelForLabel('EIA', label);
    const isFuel = meaning && meaning !== 'imports' && meaning !== 'counted_elsewhere';
    if (!isFuel) unrecognizedFuels.push(label);
    const reported = positions.get(FUEL_PREFIX + label);
    fuels.push({
      adjusted,
      fuel: isFuel ? meaning : 'unknown',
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
        reportedDemand: 'Demand (MW)',
      },
    ),
    ...fuelColumns(header),
  };
}

/** EIA has a 0 where an authority of any size sent no forecast. Below zero is what one did send. */
export const forecastMw = (mw: number | undefined): number | undefined =>
  mw === 0 ? undefined : mw;
