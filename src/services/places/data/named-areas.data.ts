/**
 * @fileoverview Areas that people name and that no source reports under that name, each with what
 * makes it up: `the Northwest`, `West Texas`, `the Bay Area`. Kept by hand.
 *
 * Parts of the country take their members from the regions in EIA's reference tables, without the
 * authorities that only generate. Where people mean more than EIA's region of that name, or it has none,
 * the `note` says what was taken. The largest comes first, by average demand in EIA's hourly files for
 * July to December 2026. In a part of a state, the one that serves most of it comes first.
 *
 * A name that ends in a state also works with the state's code, so `Western NY` needs no entry.
 * @module services/places/data/named-areas.data
 */

import type { NamedAreaRow } from '@/services/places/types.js';

export const NAMED_AREAS: readonly NamedAreaRow[] = [
  // ---- Parts of the country ----
  {
    names: ['Northwest'],
    region: [
      ...['BPAT', 'PACE', 'PSCO', 'NEVP', 'SWPW', 'PSEI', 'PGE', 'PACW', 'IPCO', 'AVA', 'NWMT'],
      ...['SCL', 'BHBA', 'GCPD', 'TPWR', 'DOPD', 'CHPD'],
    ],
    price: [
      ...['ELAP_BPAT-APND', 'ELAP_PACE-APND', 'ELAP_NEVP-APND', 'SWPW_HUB', 'ELAP_PSEI-APND'],
      ...['ELAP_PGE-APND', 'ELAP_PACW-APND', 'ELAP_IPCO-APND', 'ELAP_AVA-APND', 'ELAP_NWMT-APND'],
      ...['ELAP_SCL-APND', 'ELAP_BHBA-APND', 'ELAP_TPWR-APND'],
    ],
    note: 'This is EIA\'s Northwest, which reaches to Colorado and Nevada. For Washington, Oregon, and Idaho alone, send "Pacific Northwest".',
  },
  {
    names: ['Pacific Northwest', 'Pacific NW', 'PNW'],
    region: [
      ...['BPAT', 'PSEI', 'PGE', 'PACW', 'IPCO', 'AVA', 'SCL', 'GCPD', 'TPWR', 'DOPD', 'CHPD'],
    ],
    price: [
      ...['ELAP_BPAT-APND', 'ELAP_PSEI-APND', 'ELAP_PGE-APND', 'ELAP_PACW-APND', 'ELAP_IPCO-APND'],
      ...['ELAP_AVA-APND', 'ELAP_SCL-APND', 'ELAP_TPWR-APND'],
    ],
  },
  {
    // For a price, CAISO's list has a node there that `node-index.ts` finds by this name.
    names: ['Mid-Columbia', 'Mid-C'],
    states: ['WA'],
    region: ['GCPD', 'DOPD', 'CHPD'],
    price: [],
    note: 'It is a trading hub with no demand of its own. These are the utility districts whose dams on the Columbia River it is named for.',
  },
  {
    names: ['Southwest', 'Desert Southwest', 'American Southwest'],
    region: ['AZPS', 'SRP', 'TEPC', 'PNM', 'EPE', 'WALC'],
    price: [
      ...['ELAP_AZPS-APND', 'ELAP_SRP-APND', 'ELAP_TEPC-APND', 'ELAP_PNM-APND', 'ELAP_EPE-APND'],
      'ELAP_WALC-APND',
    ],
    note: 'Las Vegas and the rest of Nevada are in NEVP.',
  },
  {
    names: ['Rocky Mountains', 'Rockies', 'Rocky Mountain States', 'Rocky Mountain Region'],
    region: ['PACE', 'PSCO', 'SWPW', 'IPCO', 'NWMT', 'BHBA'],
    price: ['ELAP_PACE-APND', 'SWPW_HUB', 'ELAP_IPCO-APND', 'ELAP_NWMT-APND', 'ELAP_BHBA-APND'],
  },
  {
    names: ['Mountain West', 'Mountain States', 'Intermountain West'],
    region: ['PACE', 'PSCO', 'NEVP', 'SWPW', 'IPCO', 'NWMT', 'BHBA'],
    price: [
      ...['ELAP_PACE-APND', 'ELAP_NEVP-APND', 'SWPW_HUB', 'ELAP_IPCO-APND', 'ELAP_NWMT-APND'],
      'ELAP_BHBA-APND',
    ],
    note: 'For Arizona and New Mexico, send "Southwest".',
  },
  {
    names: ['West Coast', 'Pacific Coast'],
    region: [
      ...['CISO', 'BPAT', 'LDWP', 'PSEI', 'PGE', 'PACW', 'BANC', 'AVA', 'SCL', 'GCPD', 'IID'],
      ...['TPWR', 'TIDC', 'DOPD', 'CHPD'],
    ],
    price: [
      ...['TH_NP15_GEN-APND', 'TH_SP15_GEN-APND', 'TH_ZP26_GEN-APND', 'ELAP_BPAT-APND'],
      ...['ELAP_LADWP-APND', 'ELAP_PSEI-APND', 'ELAP_PGE-APND', 'ELAP_PACW-APND'],
      ...['ELAP_BANC-APND', 'ELAP_AVA-APND', 'ELAP_SCL-APND', 'ELAP_TPWR-APND', 'ELAP_TIDC-APND'],
    ],
  },
  {
    names: ['Midwest'],
    region: ['MISO', 'LGEE', 'AECI'],
    price: ['ILLINOIS.HUB', 'INDIANA.HUB', 'MICHIGAN.HUB', 'MINN.HUB'],
    note: 'Chicago and most of Ohio are in PJM, and Kansas, Nebraska, and much of the Dakotas in SWPP.',
  },
  {
    names: ['Upper Midwest'],
    region: ['MISO:0027', 'MISO:0001'],
    price: ['MICHIGAN.HUB', 'MINN.HUB'],
    note: 'Iowa is in MISO:0035, and much of the Dakotas in SWPP:WAUE.',
  },
  {
    names: ['Great Plains', 'Central Plains', 'Plains States'],
    region: ['SWPP', 'SPA'],
    price: ['SPPNORTH_HUB', 'SPPSOUTH_HUB'],
    note: 'Texas is mostly ERCO, and Montana mostly NWMT.',
  },
  {
    names: ['Great Lakes', 'Great Lakes Region', 'Great Lakes States'],
    region: ['PJM', 'MISO', 'NYIS'],
    price: [
      ...['N ILLINOIS HUB', 'AEP-DAYTON HUB', 'ILLINOIS.HUB', 'INDIANA.HUB', 'MICHIGAN.HUB'],
      ...['MINN.HUB', 'NYISO:WEST', 'GENESE'],
    ],
  },
  {
    names: ['Ohio Valley', 'Ohio River Valley'],
    region: ['PJM:AEP', 'MISO:0006', 'LGEE', 'PJM:DEOK', 'PJM:EKPC'],
    price: ['AEP-DAYTON HUB', 'INDIANA.HUB', 'DEOK', 'EKPC'],
  },
  {
    names: ['Southeast'],
    region: [
      ...['SOCO', 'TVA', 'FPL', 'DUK', 'CPLE', 'FPC', 'EIA:SC', 'SCEG', 'TEC', 'FMPP', 'JEA'],
      ...['CPLW', 'TAL', 'SEC', 'GVL', 'HST'],
    ],
    price: [
      ...['SOCO', 'TVA', 'FPL', 'DUK', 'CPLE', 'FPC', 'EIA:SC', 'SCEG', 'TEC', 'FMPP', 'JEA'],
      ...['CPLW', 'TAL', 'SEC', 'GVL', 'HST'],
    ],
    note: "These are EIA's Southeast, Tennessee, Carolinas, and Florida regions. Virginia is mostly PJM, and Louisiana, Arkansas, and much of Mississippi are MISO.",
  },
  {
    names: ['Deep South'],
    region: ['SOCO', 'MISO:8910'],
    price: ['LOUISIANA.HUB', 'MS.HUB', 'SOCO'],
  },
  {
    names: ['Gulf Coast', 'US Gulf Coast', 'Gulf States'],
    region: ['SOCO', 'MISO:8910', 'ERCO:COAS', 'ERCO:SOUT'],
    price: ['HB_HOUSTON', 'LZ_HOUSTON', 'LZ_SOUTH', 'LOUISIANA.HUB', 'TEXAS.HUB', 'MS.HUB'],
    note: "Florida's west coast is FPL, FPC, and TEC.",
  },
  { names: ['Tennessee Valley'], region: ['TVA'], price: ['TVA'] },
  {
    names: ['Carolinas', 'Carolina', 'North and South Carolina'],
    region: ['DUK', 'CPLE', 'EIA:SC', 'SCEG', 'CPLW'],
    price: ['DUK', 'CPLE', 'EIA:SC', 'SCEG', 'CPLW'],
    note: 'Northeastern North Carolina is in PJM:DOM.',
  },
  {
    names: ['Mid-Atlantic', 'Middle Atlantic'],
    region: ['PJM'],
    price: ['WESTERN HUB', 'EASTERN HUB', 'DOMINION HUB', 'NEW JERSEY HUB'],
    note: 'PJM also reaches west to Chicago. New York is NYIS.',
  },
  {
    names: ['Northeast'],
    region: ['NYIS', 'ISNE'],
    price: [
      ...['.H.INTERNAL_HUB', 'N.Y.C.', 'LONGIL', 'NYISO:WEST', 'CENTRL', 'CAPITL', 'HUD VL'],
      ...['GENESE', 'MHK VL', 'DUNWOD', 'NYISO:NORTH', 'MILLWD'],
    ],
    note: 'Pennsylvania and New Jersey are in PJM.',
  },
  {
    names: ['East Coast', 'Eastern Seaboard', 'Atlantic Coast'],
    region: [...['PJM', 'SOCO', 'FPL', 'NYIS', 'ISNE', 'DUK', 'CPLE', 'EIA:SC', 'SCEG', 'JEA']],
    price: ['.H.INTERNAL_HUB', 'N.Y.C.', 'LONGIL', 'NEW JERSEY HUB', 'EASTERN HUB', 'DOMINION HUB'],
  },
  {
    names: ['Northern New England'],
    region: ['ISNE:4002', 'ISNE:4001', 'ISNE:4003'],
    price: ['.Z.NEWHAMPSHIRE', '.Z.MAINE', '.Z.VERMONT'],
  },
  {
    names: ['Southern New England'],
    region: ['ISNE:4004', 'ISNE:4008', 'ISNE:4007', 'ISNE:4006', 'ISNE:4005'],
    price: ['.Z.CONNECTICUT', '.Z.NEMASSBOST', '.Z.WCMASS', '.Z.SEMASS', '.Z.RHODEISLAND'],
  },

  // ---- Texas ----
  {
    names: ['West Texas', 'Western Texas'],
    region: ['ERCO:FWES', 'ERCO:WEST'],
    price: ['LZ_WEST'],
    note: 'El Paso is in EPE, Lubbock in ERCO:NRTH, and Amarillo in SWPP:SPS.',
  },
  {
    names: ['Far West Texas', 'Permian Basin', 'Permian'],
    states: ['TX'],
    region: ['ERCO:FWES'],
    price: ['LZ_WEST'],
    note: 'El Paso is in EPE, and the part of the Permian Basin in New Mexico in SWPP:SPS.',
  },
  {
    names: ['North Texas', 'Northern Texas'],
    region: ['ERCO:NCEN', 'ERCO:NRTH'],
    price: ['LZ_NORTH'],
    note: 'Dallas and Fort Worth are in ERCO:NCEN, and Wichita Falls in ERCO:NRTH.',
  },
  {
    names: ['South Texas', 'Southern Texas'],
    region: ['ERCO:SOUT'],
    price: ['LZ_SOUTH'],
    note: 'San Antonio is in ERCO:SCEN.',
  },
  {
    names: ['ERCOT North'],
    region: ['ERCO:NRTH'],
    price: ['LZ_NORTH', 'HB_NORTH'],
    note: 'Demand goes by other areas than prices: Dallas and Fort Worth are in ERCO:NCEN, and Wichita Falls in ERCO:NRTH.',
  },
  {
    names: ['ERCOT South'],
    region: ['ERCO:SOUT'],
    price: ['LZ_SOUTH', 'HB_SOUTH'],
    note: 'Demand goes by other areas than prices: San Antonio is in ERCO:SCEN, and Corpus Christi in ERCO:SOUT.',
  },
  {
    names: ['ERCOT West'],
    region: ['ERCO:WEST'],
    price: ['LZ_WEST', 'HB_WEST'],
    note: 'Demand goes by other areas than prices: the Permian Basin is in ERCO:FWES.',
  },
  {
    names: ['Rio Grande Valley', 'Lower Rio Grande Valley', 'RGV'],
    states: ['TX'],
    region: ['ERCO:SOUT'],
    price: ['LZ_SOUTH'],
    note: 'It also covers Corpus Christi and Laredo.',
  },
  {
    names: ['East Texas', 'Eastern Texas'],
    region: ['ERCO:EAST', 'MISO:8910', 'SWPP:CSWS'],
    price: ['LZ_NORTH', 'TEXAS.HUB', 'SPPSOUTH_HUB'],
    note: 'Tyler is in ERCOT, Beaumont in MISO, and Longview in SPP.',
  },
  {
    names: ['Northeast Texas', 'Northeastern Texas'],
    region: ['SWPP:CSWS', 'ERCO:EAST'],
    price: ['SPPSOUTH_HUB', 'LZ_NORTH'],
    note: 'Longview is in SPP, and Tyler in ERCOT.',
  },
  {
    names: ['Southeast Texas', 'Southeastern Texas'],
    region: ['MISO:8910', 'ERCO:COAS'],
    price: ['TEXAS.HUB', 'LZ_HOUSTON'],
    note: 'Beaumont is in MISO, and Houston in ERCOT.',
  },
  {
    names: ['Central Texas'],
    region: ['ERCO:SCEN', 'ERCO:NCEN'],
    price: ['LZ_AEN', 'LZ_LCRA', 'LZ_SOUTH', 'LZ_NORTH'],
    note: 'Austin and San Antonio are in ERCO:SCEN, and Waco and Temple in ERCO:NCEN.',
  },
  {
    names: ['Texas Gulf Coast', 'Texas Coast'],
    region: ['ERCO:COAS', 'ERCO:SOUT'],
    price: ['LZ_HOUSTON', 'LZ_SOUTH'],
    note: 'Houston is in ERCO:COAS, and Corpus Christi in ERCO:SOUT.',
  },
  {
    names: ['Texas Panhandle', 'Panhandle of Texas'],
    region: ['SWPP:SPS'],
    price: ['SPPSOUTH_HUB', 'HB_PAN'],
    note: "SWPP:SPS also covers eastern New Mexico. HB_PAN is ERCOT's hub for the wind farms there.",
  },
  {
    names: ['Panhandle'],
    region: ['SWPP:SPS', 'FPL'],
    price: ['SPPSOUTH_HUB', 'HB_PAN', 'FPL'],
    note: 'The first is for the Panhandle of Texas, and FPL for that of Florida.',
  },

  {
    names: [
      ...[
        'CenterPoint Energy',
        'CenterPoint Energy Houston',
        'CenterPoint Energy Houston Electric',
      ],
      'Houston Lighting and Power',
    ],
    region: ['ERCO:COAS'],
    price: ['LZ_HOUSTON'],
    note: "CenterPoint's customers in Indiana are in MISO:0006.",
  },

  // ---- California ----
  {
    names: ['Northern California', 'North California', 'NorCal'],
    region: ['CISO:PGAE', 'BANC', 'PACW', 'TIDC'],
    price: ['DLAP_PGAE-APND', 'TH_NP15_GEN-APND', 'ELAP_BANC-APND', 'ELAP_TIDC-APND'],
    note: 'Sacramento is in BANC. CISO:PGAE also covers the coast and the valley south to Bakersfield.',
  },
  {
    names: ['Southern California', 'South California', 'SoCal'],
    region: ['CISO:SCE', 'LDWP', 'CISO:SDGE', 'IID'],
    price: ['DLAP_SCE-APND', 'TH_SP15_GEN-APND', 'ELAP_LADWP-APND', 'DLAP_SDGE-APND'],
  },
  {
    names: [
      ...['Bay Area', 'San Francisco Bay Area', 'SF Bay Area', 'San Francisco Bay', 'East Bay'],
      'Silicon Valley',
    ],
    states: ['CA'],
    region: ['CISO:PGAE'],
    price: ['DLAP_PGAE-APND'],
    note: 'It covers most of northern and central California, as far south as Bakersfield.',
  },
  {
    names: [
      ...['Central Valley', 'California Central Valley', "California's Central Valley"],
      ...['San Joaquin Valley', 'Central California'],
    ],
    states: ['CA'],
    region: ['CISO:PGAE', 'BANC', 'CISO:SCE', 'TIDC'],
    price: [
      ...['DLAP_PGAE-APND', 'TH_ZP26_GEN-APND', 'ELAP_BANC-APND', 'DLAP_SCE-APND'],
      'ELAP_TIDC-APND',
    ],
    note: 'Fresno and Bakersfield are with Pacific Gas and Electric, Sacramento and Modesto in BANC, Visalia with Southern California Edison, and Turlock in TIDC.',
  },
  {
    names: ['Sacramento Valley'],
    states: ['CA'],
    region: ['BANC', 'CISO:PGAE'],
    price: ['ELAP_BANC-APND', 'DLAP_PGAE-APND'],
  },
  {
    names: ['Central Coast', 'California Central Coast', "California's Central Coast"],
    states: ['CA'],
    region: ['CISO:PGAE', 'CISO:SCE'],
    price: ['DLAP_PGAE-APND', 'DLAP_SCE-APND'],
    note: 'Santa Barbara is with Southern California Edison.',
  },
  {
    names: ['Inland Empire'],
    states: ['CA'],
    region: ['CISO:SCE'],
    price: ['DLAP_SCE-APND'],
    note: 'It covers most of southern California outside Los Angeles and San Diego.',
  },
  { names: ['Imperial Valley'], states: ['CA'], region: ['IID'], price: ['IID'] },
  {
    names: ['Coachella Valley'],
    states: ['CA'],
    region: ['IID', 'CISO:SCE'],
    price: ['DLAP_SCE-APND', 'IID'],
    note: 'Palm Springs is with Southern California Edison.',
  },

  // ---- New York ----
  {
    names: ['Upstate New York'],
    region: ['NYIS:ZONA', 'NYIS:ZONC', 'NYIS:ZONF', 'NYIS:ZONB', 'NYIS:ZONE', 'NYIS:ZOND'],
    price: ['NYISO:WEST', 'CENTRL', 'CAPITL', 'GENESE', 'MHK VL', 'NYISO:NORTH'],
  },
  {
    names: ['Downstate New York'],
    region: ['NYIS:ZONJ', 'NYIS:ZONK', 'NYIS:ZONG', 'NYIS:ZONI', 'NYIS:ZONH'],
    price: ['N.Y.C.', 'LONGIL', 'HUD VL', 'DUNWOD', 'MILLWD'],
  },
  {
    names: ['Western New York', 'WNY'],
    region: ['NYIS:ZONA'],
    price: ['NYISO:WEST'],
    note: 'Rochester is in NYIS:ZONB, whose price is GENESE.',
  },
  {
    names: ['Central New York'],
    region: ['NYIS:ZONC'],
    price: ['CENTRL'],
    note: 'Utica and Rome are in NYIS:ZONE, whose price is MHK VL.',
  },
  {
    names: ['Southern Tier', 'Southern Tier of New York', 'Southern Tier New York'],
    states: ['NY'],
    region: ['NYIS:ZONC'],
    price: ['CENTRL'],
    note: 'It also covers Syracuse.',
  },
  {
    names: ['Northern New York', 'North Country'],
    states: ['NY'],
    region: ['NYIS:ZONE', 'NYIS:ZOND'],
    price: ['MHK VL', 'NYISO:NORTH'],
    note: 'Watertown is in Zone E, and Plattsburgh in Zone D.',
  },
  {
    names: ['Finger Lakes', 'Finger Lakes Region'],
    states: ['NY'],
    region: ['NYIS:ZONC', 'NYIS:ZONB'],
    price: ['CENTRL', 'GENESE'],
    note: 'Ithaca is in Zone C, and Rochester in Zone B.',
  },
  {
    names: ['Mohawk Valley'],
    states: ['NY'],
    region: ['NYIS:ZONE'],
    price: ['MHK VL'],
    note: 'It also covers Watertown.',
  },
  {
    names: ['Capital Region', 'Capital District', 'New York Capital Region'],
    states: ['NY'],
    region: ['NYIS:ZONF'],
    price: ['CAPITL'],
    note: 'This is the area around Albany.',
  },
  {
    names: ['Hudson Valley', 'Mid-Hudson Valley', 'Mid-Hudson'],
    states: ['NY'],
    region: ['NYIS:ZONG'],
    price: ['HUD VL'],
    note: 'Westchester County is in NYIS:ZONH and NYIS:ZONI.',
  },
  {
    names: ['Lower Hudson Valley'],
    states: ['NY'],
    region: ['NYIS:ZONG', 'NYIS:ZONI', 'NYIS:ZONH'],
    price: ['HUD VL', 'DUNWOD', 'MILLWD'],
  },

  // ---- New England ----
  {
    names: ['Versant', 'Versant Power', 'Emera Maine', 'Bangor Hydro'],
    region: ['ISNE:4001'],
    price: ['.Z.MAINE'],
    note: "Versant's customers in the far north of Maine are on New Brunswick's system, which isn't covered.",
  },
  {
    names: ['Lake Tahoe', 'Tahoe'],
    states: ['CA', 'NV'],
    region: ['NEVP'],
    price: ['ELAP_NEVP-APND'],
    note: 'Liberty, on the California side, is in it too.',
  },
  {
    names: ['Cape Cod', 'Cape Cod and the Islands'],
    states: ['MA'],
    region: ['ISNE:4006'],
    price: ['.Z.SEMASS'],
  },
  {
    names: [
      ...['Western Massachusetts', 'Western Mass', 'Central Massachusetts', 'Central Mass'],
      'Berkshires',
    ],
    states: ['MA'],
    region: ['ISNE:4007'],
    price: ['.Z.WCMASS'],
  },
  {
    names: ['Eastern Massachusetts', 'Eastern Mass', 'Greater Boston'],
    region: ['ISNE:4008', 'ISNE:4006'],
    price: ['.Z.NEMASSBOST', '.Z.SEMASS'],
  },

  // ---- The Mid-Atlantic states ----
  {
    names: ['North Jersey', 'Northern Jersey', 'Northern New Jersey', 'North New Jersey'],
    region: ['PJM:PS', 'PJM:JC', 'PJM:RECO'],
    price: ['PSEG', 'JCPL', 'RECO'],
  },
  {
    names: ['Central Jersey', 'Central New Jersey'],
    region: ['PJM:JC', 'PJM:PS'],
    price: ['JCPL', 'PSEG'],
  },
  {
    names: ['South Jersey', 'Southern Jersey', 'Southern New Jersey', 'South New Jersey'],
    region: ['PJM:AE', 'PJM:PS'],
    price: ['AECO', 'PSEG'],
    note: 'Camden is with Public Service Electric and Gas.',
  },
  {
    names: ['Jersey Shore'],
    states: ['NJ'],
    region: ['PJM:JC', 'PJM:AE'],
    price: ['JCPL', 'AECO'],
  },
  {
    names: ['Lehigh Valley'],
    states: ['PA'],
    region: ['PJM:PL', 'PJM:ME'],
    price: ['PPL', 'METED'],
  },
  {
    names: [
      ...['Delmarva', 'Delmarva Peninsula', 'Eastern Shore', 'Eastern Shore of Maryland'],
      ...['Maryland Eastern Shore', "Maryland's Eastern Shore"],
    ],
    states: ['DE', 'MD'],
    region: ['PJM:DPL'],
    price: ['DPL'],
  },
  {
    names: [
      ...['DMV', 'National Capital Region', 'Washington Metropolitan Area', 'DC Area', 'DC Metro'],
      ...['Washington Metro Area', 'DC Metro Area'],
    ],
    region: ['PJM:DOM', 'PJM:PEP'],
    price: ['DOM', 'PEPCO'],
    note: 'PJM:DOM covers most of Virginia, and PJM:PEP the District of Columbia and its Maryland suburbs.',
  },
  {
    names: ['Northern Virginia', 'North Virginia', 'NoVA'],
    region: ['PJM:DOM'],
    price: ['DOM'],
    note: 'It covers most of Virginia, and northeastern North Carolina.',
  },
  {
    names: ['Hampton Roads', 'Tidewater', 'Tidewater Virginia', 'Virginia Peninsula'],
    states: ['VA'],
    region: ['PJM:DOM'],
    price: ['DOM'],
    note: 'It covers most of Virginia, and northeastern North Carolina.',
  },
  {
    names: ['Southwest Virginia', 'Southwestern Virginia'],
    region: ['PJM:AEP', 'LGEE', 'TVA'],
    price: ['AEP', 'LGEE', 'TVA'],
    note: 'Roanoke is in PJM:AEP, and Bristol in TVA.',
  },

  // ---- The Southeast ----
  {
    names: ['Research Triangle', 'Research Triangle Park', 'Raleigh-Durham'],
    states: ['NC'],
    region: ['CPLE', 'DUK'],
    price: ['CPLE', 'DUK'],
    note: 'Raleigh is in CPLE, and Durham and Chapel Hill in DUK.',
  },
  {
    names: ['Western North Carolina', 'WNC'],
    region: ['DUK', 'CPLW', 'TVA'],
    price: ['DUK', 'CPLW', 'TVA'],
    note: 'Asheville is in CPLW.',
  },
  {
    names: ['Eastern North Carolina'],
    region: ['CPLE', 'PJM:DOM'],
    price: ['CPLE', 'DOM'],
    note: 'Wilmington is in CPLE, and the northeast of the state in PJM:DOM.',
  },
  { names: ['Outer Banks'], states: ['NC'], region: ['PJM:DOM'], price: ['DOM'] },
  { names: ['Upstate South Carolina'], region: ['DUK'], price: ['DUK'] },
  {
    names: ['Lowcountry', 'South Carolina Lowcountry'],
    states: ['SC'],
    region: ['SCEG', 'EIA:SC'],
    price: ['SCEG', 'EIA:SC'],
  },
  {
    names: ['South Florida', 'Southern Florida', 'Southeast Florida', 'Southwest Florida'],
    region: ['FPL'],
    price: ['FPL'],
    note: 'It also covers most of the Atlantic coast and the area around Pensacola. The city of Homestead is HST.',
  },
  {
    names: ['Central Florida'],
    region: ['FPC', 'FMPP', 'TEC', 'FPL', 'SEC'],
    price: ['FPC', 'FMPP', 'TEC', 'FPL', 'SEC'],
    note: 'Orlando is in FMPP, and Tampa in TEC.',
  },
  {
    names: ['Tampa Bay', 'Tampa Bay Area'],
    states: ['FL'],
    region: ['TEC', 'FPC'],
    price: ['TEC', 'FPC'],
    note: 'Tampa is in TEC, and St. Petersburg in FPC.',
  },
  {
    names: ['North Florida', 'Northern Florida', 'Northeast Florida'],
    region: ['JEA', 'FPL', 'FPC', 'TAL', 'SEC', 'GVL'],
    price: ['JEA', 'FPL', 'FPC', 'TAL', 'SEC', 'GVL'],
    note: 'Jacksonville is in JEA, Tallahassee in TAL, and Gainesville in GVL.',
  },
  {
    names: ['Florida Panhandle', 'Panhandle of Florida', 'Northwest Florida'],
    region: ['FPL', 'FPC', 'TAL', 'SOCO'],
    price: ['FPL', 'FPC', 'TAL', 'SOCO'],
    note: 'Pensacola is in FPL, and Tallahassee in TAL.',
  },

  // ---- The Midwest ----
  {
    names: [
      ...['Upper Peninsula', 'Upper Peninsula of Michigan', "Michigan's Upper Peninsula"],
      ...['Upper Michigan', 'Michigan Upper Peninsula', 'UP'],
    ],
    states: ['MI'],
    region: ['MISO:0027'],
    price: ['MICHIGAN.HUB', 'MINN.HUB'],
    note: "It is most of Wisconsin and Michigan. MISO's Michigan hub is in the Lower Peninsula.",
  },
  {
    names: ['Lower Peninsula', "Michigan's Lower Peninsula", 'Lower Peninsula of Michigan'],
    states: ['MI'],
    region: ['MISO:0027', 'PJM:AEP'],
    price: ['MICHIGAN.HUB', 'AEP'],
    note: 'Benton Harbor and the rest of the southwest corner are in PJM:AEP.',
  },
  {
    names: ['Northern Illinois', 'Chicagoland', 'Chicago Area'],
    states: ['IL'],
    region: ['PJM:CE'],
    price: ['COMED'],
  },

  // ---- The West ----
  {
    names: ['Front Range', 'Colorado Front Range', 'Front Range of Colorado'],
    states: ['CO'],
    region: ['PSCO', 'SWPW'],
    price: ['PSCO', 'SWPW_HUB'],
    note: 'Denver and Boulder are in PSCO, and Colorado Springs and Fort Collins in SWPW.',
  },
  {
    names: ['Western Washington', 'Puget Sound', 'Puget Sound Region', 'Puget Sound Area'],
    states: ['WA'],
    region: ['PSEI', 'BPAT', 'SCL', 'TPWR'],
    price: ['ELAP_PSEI-APND', 'ELAP_BPAT-APND', 'ELAP_SCL-APND', 'ELAP_TPWR-APND'],
    note: 'Seattle is in SCL, Tacoma in TPWR, Bellevue in PSEI, and Everett in BPAT.',
  },
  {
    names: ['Eastern Washington'],
    region: ['AVA', 'BPAT', 'PACW', 'GCPD', 'DOPD', 'CHPD'],
    price: ['ELAP_AVA-APND', 'ELAP_BPAT-APND', 'ELAP_PACW-APND'],
    note: 'Spokane is in AVA, and Yakima in PACW.',
  },
  {
    names: ['Willamette Valley'],
    states: ['OR'],
    region: ['PGE', 'PACW', 'BPAT'],
    price: ['ELAP_PGE-APND', 'ELAP_PACW-APND', 'ELAP_BPAT-APND'],
    note: 'Salem is mostly in PGE, Corvallis and Albany in PACW, and Eugene in BPAT.',
  },
];
