/**
 * @fileoverview What holds for some of EIA's balancing authorities in every hour.
 * @module services/eia/authorities
 */

/** Authorities that report generation and never demand or a demand forecast. */
export const GENERATION_ONLY_AUTHORITIES: ReadonlySet<string> = new Set([
  'AVRN',
  'DEAA',
  'GRID',
  'GWA',
  'SEPA',
  'SIKE',
  'YAD',
]);
