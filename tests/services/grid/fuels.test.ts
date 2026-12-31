/**
 * @fileoverview The fuel vocabulary against the labels each source prints in its own files.
 * @module tests/services/grid/fuels
 */

import { describe, expect, it } from 'vitest';
import {
  FUELS,
  type FuelLabelMeaning,
  fuelForLabel,
  nativeFuelLabels,
} from '@/services/grid/fuels.js';
import type { SourceId } from '@/services/grid/types.js';

/** Copied from the headers, or the category cells, of files saved in December 2026. */
const PUBLISHED: Record<string, { labels: Record<string, FuelLabelMeaning>; source: SourceId }> = {
  'EIA since July 2024': {
    source: 'EIA',
    labels: {
      Coal: 'coal',
      'Natural Gas': 'natural_gas',
      Nuclear: 'nuclear',
      'All Petroleum Products': 'oil',
      'Hydropower Excluding Pumped Storage': 'hydro',
      'Pumped Storage': 'pumped_storage',
      'Solar without Integrated Battery Storage': 'solar',
      'Solar with Integrated Battery Storage': 'solar',
      'Wind without Integrated Battery Storage': 'wind',
      'Wind with Integrated Battery Storage': 'wind',
      'Battery Storage': 'battery',
      'Other Energy Storage': 'other_storage',
      'Unknown Energy Storage': 'other_storage',
      Geothermal: 'geothermal',
      'Other Fuel Sources': 'other',
      'Unknown Fuel Sources': 'unknown',
    },
  },
  'EIA through June 2024': {
    source: 'EIA',
    labels: {
      'Hydropower and Pumped Storage': 'hydro',
      Solar: 'solar',
      Wind: 'wind',
    },
  },
  'CAISO in 2026': {
    source: 'CAISO',
    labels: {
      Solar: 'solar',
      Wind: 'wind',
      Geothermal: 'geothermal',
      Biomass: 'biomass',
      Biogas: 'biomass',
      'Small hydro': 'hydro',
      Coal: 'coal',
      Nuclear: 'nuclear',
      'Natural Gas': 'natural_gas',
      'Large Hydro': 'hydro',
      Batteries: 'battery',
      Imports: 'imports',
      Other: 'other',
    },
  },
  'CAISO in 2018': {
    source: 'CAISO',
    labels: { 'Natural gas': 'natural_gas', 'Large hydro': 'hydro' },
  },
  ERCOT: {
    source: 'ERCOT',
    labels: {
      'Coal and Lignite': 'coal',
      Hydro: 'hydro',
      Nuclear: 'nuclear',
      Other: 'other',
      'Power Storage': 'battery',
      Solar: 'solar',
      Wind: 'wind',
      'Natural Gas': 'natural_gas',
      'Power Storage Charging': 'counted_elsewhere',
      'Power Storage Discharging': 'counted_elsewhere',
    },
  },
  MISO: {
    source: 'MISO',
    labels: {
      'Battery Storage': 'battery',
      Coal: 'coal',
      Imports: 'imports',
      'Natural Gas': 'natural_gas',
      Nuclear: 'nuclear',
      Other: 'other',
      Solar: 'solar',
      Wind: 'wind',
    },
  },
  NYISO: {
    source: 'NYISO',
    labels: {
      'Dual Fuel': 'dual_fuel',
      'Natural Gas': 'natural_gas',
      Nuclear: 'nuclear',
      'Other Fossil Fuels': 'other',
      'Other Renewables': 'other',
      Wind: 'wind',
      Hydro: 'hydro',
    },
  },
  'SPP, before Market and Self, padded as the yearly files print it': {
    source: 'SPP',
    labels: {
      ' Coal': 'coal',
      ' Diesel Fuel Oil': 'oil',
      ' Hydro': 'hydro',
      ' Natural Gas': 'natural_gas',
      ' Gas': 'natural_gas',
      ' Nuclear': 'nuclear',
      ' Solar': 'solar',
      ' Waste Disposal Services': 'other',
      ' Wind': 'wind',
      ' Waste Heat': 'other',
      'Energy Storage': 'battery',
      ' Other': 'other',
    },
  },
};

describe('fuelForLabel', () => {
  it.each(Object.entries(PUBLISHED))('knows every label of %s', (_, { labels, source }) => {
    const found = Object.keys(labels).map((label) => [label, fuelForLabel(source, label)]);
    expect(Object.fromEntries(found)).toEqual(labels);
  });

  it('collapses runs of spaces and ignores case', () => {
    expect(fuelForLabel('EIA', '  PUMPED   storage ')).toBe('pumped_storage');
  });

  it('does not guess at a label, or lend one source the label of another', () => {
    expect(fuelForLabel('EIA', 'Hydrogen')).toBeUndefined();
    expect(fuelForLabel('EIA', '')).toBeUndefined();
    expect(fuelForLabel('CAISO', 'Coal and Lignite')).toBeUndefined();
    // PJM has no fuel feed here, so its generation comes from EIA.
    expect(fuelForLabel('PJM', 'Coal')).toBeUndefined();
  });
});

describe('nativeFuelLabels', () => {
  it('lists every label that is added into one fuel', () => {
    expect(nativeFuelLabels('CAISO', 'hydro')).toEqual(['Small hydro', 'Large Hydro']);
    expect(nativeFuelLabels('NYISO', 'other')).toEqual(['Other Fossil Fuels', 'Other Renewables']);
  });

  it('is empty for a fuel the source does not report', () => {
    expect(nativeFuelLabels('NYISO', 'coal')).toEqual([]);
    expect(nativeFuelLabels('ISO-NE', 'natural_gas')).toEqual(['Natural Gas']);
    expect(nativeFuelLabels('ISO-NE', 'pumped_storage')).toEqual([]);
  });
});

it('lists the 15 fuels and neither of the two meanings that are not fuels', () => {
  expect(FUELS).toHaveLength(15);
  expect(FUELS).not.toContain('imports');
  expect(FUELS).not.toContain('counted_elsewhere');
});
