/**
 * @fileoverview The Canadian and Mexican grids that EIA's files name as neighbors, by EIA code. They
 * report nothing there themselves, so they are no regions. Kept by hand, with the names from EIA's
 * reference tables of 2026-12-24.
 * @module services/places/data/foreign-neighbors.data
 */

export const FOREIGN_NEIGHBORS: ReadonlyMap<string, string> = new Map([
  ['AESO', 'Alberta Electric System Operator'],
  ['BCHA', 'British Columbia Hydro and Power Authority'],
  ['CEN', 'Centro Nacional de Control de Energia'],
  // Mexico's grid before CEN. The last pair with it ended on 2018-07-01.
  ['CFE', 'Comision Federal de Electricidad'],
  ['HQT', 'Hydro-Quebec TransEnergie'],
  ['IESO', 'Ontario IESO'],
  ['MHEB', 'Manitoba Hydro'],
  ['NBSO', 'New Brunswick System Operator'],
  ['SPC', 'Saskatchewan Power Corporation'],
]);
