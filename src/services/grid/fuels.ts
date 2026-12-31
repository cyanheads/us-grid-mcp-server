/**
 * @fileoverview The fuel vocabulary: each source's own label, and the fuel it is reported as.
 * @module services/grid/fuels
 */

import { logger, withExtra } from '@cyanheads/mcp-ts-core/utils';
import type { CallScope, Fuel, SourceId } from './types.js';

/** `counted_elsewhere` marks a row whose energy another row of the same source already holds. */
export type FuelLabelMeaning = Fuel | 'imports' | 'counted_elsewhere';

/**
 * Several labels of one source under one fuel are added together. EIA's are the names after
 * `Net Generation (MW) from`, from both header sets: `Solar`, `Wind`, and `Hydropower and Pumped
 * Storage` end with the January–June 2024 file. SPP's are the column names without `Market` or
 * `Self`; its yearly files call one gas column `Gas Self`.
 */
const LABELS: Record<FuelLabelMeaning, Partial<Record<SourceId, readonly string[]>>> = {
  natural_gas: {
    'ISO-NE': ['Natural Gas'],
    EIA: ['Natural Gas'],
    CAISO: ['Natural Gas'],
    ERCOT: ['Natural Gas'],
    MISO: ['Natural Gas'],
    NYISO: ['Natural Gas'],
    SPP: ['Natural Gas', 'Gas'],
  },
  coal: {
    'ISO-NE': ['Coal'],
    EIA: ['Coal'],
    CAISO: ['Coal'],
    ERCOT: ['Coal and Lignite'],
    MISO: ['Coal'],
    SPP: ['Coal'],
  },
  nuclear: {
    'ISO-NE': ['Nuclear'],
    EIA: ['Nuclear'],
    CAISO: ['Nuclear'],
    ERCOT: ['Nuclear'],
    MISO: ['Nuclear'],
    NYISO: ['Nuclear'],
    SPP: ['Nuclear'],
  },
  wind: {
    'ISO-NE': ['Wind'],
    EIA: [
      'Wind without Integrated Battery Storage',
      'Wind with Integrated Battery Storage',
      'Wind',
    ],
    CAISO: ['Wind'],
    ERCOT: ['Wind'],
    MISO: ['Wind'],
    NYISO: ['Wind'],
    SPP: ['Wind'],
  },
  solar: {
    'ISO-NE': ['Solar'],
    EIA: [
      'Solar without Integrated Battery Storage',
      'Solar with Integrated Battery Storage',
      'Solar',
    ],
    CAISO: ['Solar'],
    ERCOT: ['Solar'],
    MISO: ['Solar'],
    SPP: ['Solar'],
  },
  hydro: {
    'ISO-NE': ['Hydro'],
    EIA: ['Hydropower Excluding Pumped Storage', 'Hydropower and Pumped Storage'],
    CAISO: ['Small hydro', 'Large Hydro'],
    ERCOT: ['Hydro'],
    NYISO: ['Hydro'],
    SPP: ['Hydro'],
  },
  pumped_storage: { EIA: ['Pumped Storage'] },
  battery: {
    'ISO-NE': ['Batteries'],
    EIA: ['Battery Storage'],
    CAISO: ['Batteries'],
    ERCOT: ['Power Storage'],
    MISO: ['Battery Storage'],
    SPP: ['Energy Storage'],
  },
  other_storage: { EIA: ['Other Energy Storage', 'Unknown Energy Storage'] },
  oil: { EIA: ['All Petroleum Products'], 'ISO-NE': ['Oil'], SPP: ['Diesel Fuel Oil'] },
  dual_fuel: { NYISO: ['Dual Fuel'] },
  geothermal: { EIA: ['Geothermal'], CAISO: ['Geothermal'] },
  biomass: { CAISO: ['Biomass', 'Biogas'], 'ISO-NE': ['Wood', 'Landfill Gas'] },
  other: {
    'ISO-NE': ['Other', 'Refuse'],
    EIA: ['Other Fuel Sources'],
    CAISO: ['Other'],
    ERCOT: ['Other'],
    MISO: ['Other'],
    NYISO: ['Other Fossil Fuels', 'Other Renewables'],
    SPP: ['Waste Disposal Services', 'Waste Heat', 'Other'],
  },
  unknown: { EIA: ['Unknown Fuel Sources'] },
  imports: { CAISO: ['Imports'], MISO: ['Imports'] },
  // ERCOT's `Power Storage` is the net of these two.
  counted_elsewhere: { ERCOT: ['Power Storage Charging', 'Power Storage Discharging'] },
};

const MEANINGS = Object.keys(LABELS) as FuelLabelMeaning[];

export function isFuel(meaning: FuelLabelMeaning): meaning is Fuel {
  return meaning !== 'imports' && meaning !== 'counted_elsewhere';
}

/** Every fuel, in the order results list them. */
export const FUELS: readonly Fuel[] = MEANINGS.filter(isFuel);

/** Ignores case and runs of spaces: the files pad some column names. */
const labelKey = (source: SourceId, label: string): string =>
  `${source}:${label.trim().replace(/\s+/g, ' ').toLowerCase()}`;

const BY_LABEL: ReadonlyMap<string, FuelLabelMeaning> = new Map(
  MEANINGS.flatMap((meaning) =>
    (Object.keys(LABELS[meaning]) as SourceId[]).flatMap((source) =>
      nativeFuelLabels(source, meaning).map((label) => [labelKey(source, label), meaning] as const),
    ),
  ),
);

/** Logs the labels in a report that `fuelForLabel` didn't know. */
export function warnOfFuels(
  { ctx }: Pick<CallScope, 'ctx'>,
  report: string,
  unknown: Iterable<string>,
): void {
  const labels = [...unknown];
  if (labels.length === 0) return;
  logger.warning(
    `${report}: fuels not recognized, counted as unknown: ${labels.join(', ')}.`,
    withExtra(ctx, { report }),
  );
}

/** `undefined` for a label the vocabulary doesn't know. Report its energy as `unknown` and log it. */
export function fuelForLabel(source: SourceId, label: string): FuelLabelMeaning | undefined {
  return BY_LABEL.get(labelKey(source, label));
}

/** The source's own labels behind a fuel. Empty when it doesn't report that fuel. */
export function nativeFuelLabels(source: SourceId, meaning: FuelLabelMeaning): readonly string[] {
  return LABELS[meaning][source] ?? [];
}
