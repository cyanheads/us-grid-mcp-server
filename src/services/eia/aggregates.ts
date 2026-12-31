/**
 * @fileoverview EIA-930 reference tables, Regions sheet. A region's own clock can differ
 * from every member's. A prefix keeps the identifiers separate from states and nodes.
 * @module services/eia/aggregates
 */
import type { RegionRow } from '@/services/places/types.js';

const eastern = 'America/New_York';
const central = 'America/Chicago';

/** The national figure covers only the contiguous states and the District of Columbia. */
export const LOWER_48: RegionRow = {
  id: 'US48',
  name: 'United States Lower 48',
  timeZone: eastern,
  aliases: ['United States', 'USA', 'US', 'Lower 48', 'the whole US', 'contiguous US'],
  note: 'The Lower 48 and DC only. Alaska, Hawaii and US territories are excluded.',
};

function area(code: string, name: string, timeZone: string): RegionRow {
  return {
    id: `EIA:${code}`,
    name,
    timeZone,
    aliases: [],
    note: 'EIA region. Its boundaries follow balancing authorities, which can cross state lines.',
  };
}

/** Public IDs and clocks. File membership comes from the Region column of each half-year. */
export const AGGREGATES = [
  LOWER_48,
  area('CAL', 'California', 'America/Los_Angeles'),
  area('CAR', 'Carolinas', eastern),
  area('CENT', 'Central', central),
  area('FLA', 'Florida', eastern),
  area('MIDA', 'Mid-Atlantic', eastern),
  area('MIDW', 'Midwest', eastern),
  area('NE', 'New England', eastern),
  area('NW', 'Northwest', 'America/Denver'),
  area('NY', 'New York', eastern),
  area('SE', 'Southeast', central),
  area('SW', 'Southwest', 'America/Phoenix'),
  area('TEN', 'Tennessee', central),
  area('TEX', 'Texas', central),
];

/** EIA uses the unprefixed respondent code in API v2 and its files. */
export const byRespondent = new Map(
  AGGREGATES.map((region) => [region.id.replace('EIA:', ''), region]),
);
