/**
 * @fileoverview Names that never resolve by themselves, because each has several meanings: direction
 * words, two-letter codes, and utilities that several authorities serve. Kept by hand. A candidate
 * is text the resolver takes, so an id that is ambiguous itself has its market in front.
 * @module services/places/data/ambiguous-names.data
 */

import type { AmbiguousNameRow } from '@/services/places/types.js';

export const AMBIGUOUS_NAMES: readonly AmbiguousNameRow[] = [
  {
    text: 'West',
    price: ['NYISO:WEST', 'HB_WEST', 'LZ_WEST', 'SWPW_HUB'],
    region: ['NYIS:ZONA', 'ERCO:WEST', 'SWPW'],
  },
  {
    text: 'North',
    price: ['NYISO:NORTH', 'HB_NORTH', 'LZ_NORTH', 'SPPNORTH_HUB'],
    region: ['NYIS:ZOND', 'ERCO:NRTH'],
  },
  {
    text: 'South',
    price: ['HB_SOUTH', 'LZ_SOUTH', 'SPPSOUTH_HUB'],
    region: ['ERCO:SOUT', 'MISO:8910'],
  },
  {
    text: 'West hub',
    price: ['HB_WEST', 'SWPW_HUB', 'WESTERN HUB'],
    region: ['ERCO', 'SWPW', 'PJM'],
  },
  { text: 'North hub', price: ['HB_NORTH', 'SPPNORTH_HUB'], region: ['ERCO', 'SWPP'] },
  { text: 'South hub', price: ['HB_SOUTH', 'SPPSOUTH_HUB'], region: ['ERCO', 'SWPP'] },
  {
    text: 'Texas hub',
    price: ['TEXAS.HUB', 'HB_HOUSTON', 'HB_NORTH', 'HB_PAN', 'HB_SOUTH', 'HB_WEST'],
    region: ['ERCO', 'MISO'],
  },
  {
    // Los Angeles, or Louisiana.
    text: 'LA',
    price: ['DLAP_SCE-APND', 'ELAP_LADWP-APND', 'LOUISIANA.HUB', 'SPPSOUTH_HUB'],
    region: ['CISO:SCE', 'LDWP', 'MISO', 'SWPP'],
  },
  {
    // EIA's code for Santee Cooper, or South Carolina.
    text: 'SC',
    price: ['EIA:SC', 'CPLE', 'DUK', 'SCEG'],
    region: ['EIA:SC', 'CPLE', 'DUK', 'SCEG'],
  },
  {
    // Arizona Public Service, or PJM's name for the Allegheny Power zone.
    text: 'APS',
    price: ['ELAP_AZPS-APND', 'PJM:APS'],
    region: ['AZPS', 'PJM:AP'],
  },
  {
    // A zone in PJM now, and the code of the authority it was until 2018.
    text: 'OVEC',
    price: ['PJM:OVEC'],
    region: ['PJM', 'EIA:OVEC'],
  },
  {
    // The city in California, or the province, which only NYISO's border point touches.
    text: 'Ontario',
    price: ['DLAP_SCE-APND', 'NYISO:O H'],
    region: ['CISO:SCE'],
  },
  {
    text: 'Dominion Energy',
    price: ['PJM:DOM', 'SCEG'],
    region: ['PJM:DOM', 'SCEG'],
  },
  {
    text: 'Dominion',
    price: ['PJM:DOM', 'SCEG'],
    region: ['PJM:DOM', 'SCEG'],
  },
  {
    text: 'Duke Energy',
    price: ['CPLE', 'CPLW', 'DUK', 'FPC', 'MISO:0006', 'PJM:DEOK'],
    region: ['CPLE', 'CPLW', 'DUK', 'FPC', 'MISO:0006', 'PJM:DEOK'],
  },
  {
    text: 'Duke Energy Progress',
    price: ['CPLE', 'CPLW'],
    region: ['CPLE', 'CPLW'],
  },
  {
    text: 'Evergy',
    price: ['SPPNORTH_HUB', 'SPPSOUTH_HUB'],
    region: ['SWPP:KCPL', 'SWPP:MPS', 'SWPP:WR'],
  },
  {
    text: 'PacifiCorp',
    price: ['ELAP_PACE-APND', 'ELAP_PACW-APND'],
    region: ['PACE', 'PACW'],
  },
  {
    text: 'WAPA',
    price: ['ELAP_WALC-APND', 'SPPNORTH_HUB', 'SWPW_HUB'],
    region: ['SWPP:WAUE', 'SWPW', 'WALC'],
  },
  {
    text: 'Western Area Power Administration',
    price: ['ELAP_WALC-APND', 'SPPNORTH_HUB', 'SWPW_HUB'],
    region: ['SWPP:WAUE', 'SWPW', 'WALC'],
  },
  {
    text: 'Xcel Energy',
    price: ['MISO:0001', 'PSCO', 'SWPP:SPS'],
    region: ['MISO:0001', 'PSCO', 'SWPP:SPS'],
  },
  {
    // Missouri, and Illinois.
    text: 'Ameren',
    price: ['MISO:0035', 'MISO:0004'],
    region: ['MISO:0035', 'MISO:0004'],
  },
  {
    // Wisconsin, and Iowa.
    text: 'Alliant',
    price: ['MISO:0027', 'MISO:0035'],
    region: ['MISO:0027', 'MISO:0035'],
  },
  {
    text: 'Alliant Energy',
    price: ['MISO:0027', 'MISO:0035'],
    region: ['MISO:0027', 'MISO:0035'],
  },
  {
    // New York City, and Westchester County.
    text: 'Con Ed',
    price: ['N.Y.C.', 'DUNWOD', 'MILLWD'],
    region: ['NYIS:ZONJ', 'NYIS:ZONI', 'NYIS:ZONH'],
  },
  {
    text: 'Con Edison',
    price: ['N.Y.C.', 'DUNWOD', 'MILLWD'],
    region: ['NYIS:ZONJ', 'NYIS:ZONI', 'NYIS:ZONH'],
  },
  {
    text: 'Consolidated Edison',
    price: ['N.Y.C.', 'DUNWOD', 'MILLWD'],
    region: ['NYIS:ZONJ', 'NYIS:ZONI', 'NYIS:ZONH'],
  },
  {
    text: 'Exelon',
    price: ['COMED', 'PECO', 'BGE', 'PEPCO', 'DPL', 'AECO'],
    region: ['PJM:CE', 'PJM:PE', 'PJM:BC', 'PJM:PEP', 'PJM:DPL', 'PJM:AE'],
  },
  {
    text: 'FirstEnergy',
    price: ['ATSI', 'JCPL', 'PJM:APS', 'PENELEC', 'METED'],
    region: ['PJM:ATSI', 'PJM:JC', 'PJM:AP', 'PJM:PN', 'PJM:ME'],
  },
  {
    // Indianapolis, or Interstate Power and Light in Iowa.
    text: 'IPL',
    price: ['MISO:0006', 'MISO:0035'],
    region: ['MISO:0006', 'MISO:0035'],
  },
  {
    // The generation and transmission cooperative, or the one in north Georgia.
    text: 'Tri-State',
    price: ['SWPW_HUB', 'PSCO', 'ELAP_PNM-APND', 'TVA'],
    region: ['SWPW', 'PSCO', 'PNM:TSGT', 'TVA'],
  },
  {
    text: 'Tri-State Generation',
    price: ['SWPW_HUB', 'PSCO', 'ELAP_PNM-APND'],
    region: ['SWPW', 'PSCO', 'PNM:TSGT'],
  },
  {
    text: 'Tri-State Generation and Transmission',
    price: ['SWPW_HUB', 'PSCO', 'ELAP_PNM-APND'],
    region: ['SWPW', 'PSCO', 'PNM:TSGT'],
  },
];
