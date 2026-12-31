/**
 * @fileoverview What people ask for, and the price point and region each means: a lookup table over
 * the questions and the examples of `docs/design.md`. The answers were written from the operators'
 * zone maps and the counties of Form EIA-861, not from the resolver. Every name here is in the bundled
 * tables, so an answer that asks a server for something is wrong, whatever it says.
 * @module tests/services/places/resolver
 */

import { describe, expect, it } from 'vitest';
import { restoreClockAfterEach } from '../../helpers/clock.js';
import { brief, openPlaces, type Want } from '../../helpers/places.js';

restoreClockAfterEach();

const CAISO_POINTS =
  'one of TH_NP15_GEN-APND, TH_SP15_GEN-APND, TH_ZP26_GEN-APND, DLAP_PGAE-APND, DLAP_SCE-APND, DLAP_SDGE-APND, DLAP_VEA-APND';
const ERCOT_POINTS =
  'one of HB_HOUSTON, HB_NORTH, HB_PAN, HB_SOUTH, HB_WEST, HB_HUBAVG, HB_BUSAVG, LZ_AEN, LZ_CPS, LZ_HOUSTON, LZ_LCRA, LZ_NORTH, LZ_RAYBN, LZ_SOUTH, LZ_WEST';
// `WEST` and `NORTH` alone are ERCOT's and SPP's too.
const NYISO_POINTS =
  'one of NYISO:WEST, GENESE, CENTRL, NYISO:NORTH, MHK VL, CAPITL, HUD VL, MILLWD, DUNWOD, N.Y.C., LONGIL';
const ISONE_POINTS =
  'one of .H.INTERNAL_HUB, .Z.MAINE, .Z.NEWHAMPSHIRE, .Z.VERMONT, .Z.CONNECTICUT, .Z.RHODEISLAND, .Z.SEMASS, .Z.WCMASS, .Z.NEMASSBOST';
const MISO_IDS =
  'ARKANSAS.HUB, ILLINOIS.HUB, INDIANA.HUB, LOUISIANA.HUB, MICHIGAN.HUB, MINN.HUB, MS.HUB, TEXAS.HUB';
const MISO_HUBS = `one of ${MISO_IDS}`;
/** For a place in MISO, with the hub of its own state first. */
const hubsFrom = (own: string) =>
  `one of ${[own, ...MISO_IDS.split(', ').filter((id) => id !== own)].join(', ')}`;
const SPP_HUBS = 'one of SPPNORTH_HUB, SPPSOUTH_HUB, SWPW_HUB';

/** Both answers for a text. No market serves an area `no_market`, or one PJM prices with a key. */
type Row = [text: string, price: string, region: string];

const QUESTIONS: Row[] = [
  ...[
    'US',
    'USA',
    'United States',
    'the United States of America',
    'Lower 48',
    'US48',
    'the whole US',
    'contiguous US',
  ].map((text): Row => [text, 'not_found whole_country', 'region US48']),
  ['Houston', 'ERCOT:LZ_HOUSTON', 'region ERCO:COAS'],
  ['Houston hub', 'ERCOT:HB_HOUSTON', 'region ERCO'],
  ['SP15', 'CAISO:TH_SP15_GEN-APND', 'region CISO'],
  ['ERCOT', ERCOT_POINTS, 'region ERCO'],
  ['Texas', ERCOT_POINTS, 'region ERCO'],
  ['HB_WEST', 'ERCOT:HB_WEST', 'region ERCO'],
  ['West Texas', 'ERCOT:LZ_WEST', 'one of ERCO:FWES, ERCO:WEST'],
  ['New York', NYISO_POINTS, 'region NYIS'],
  ['Chicago', 'price_not_covered PJM:CE', 'region PJM:CE'],
  ['California', CAISO_POINTS, 'region CISO'],
  ['PJM', 'price_not_covered PJM', 'region PJM'],
  ['PJM RTO', 'price_not_covered PJM', 'region PJM'],
  ['ERCOT grid', ERCOT_POINTS, 'region ERCO'],
  ['hub average', 'ERCOT:HB_HUBAVG', 'region ERCO'],
  ['ERCOT hub average', 'ERCOT:HB_HUBAVG', 'region ERCO'],
  ['ISO New England Internal Hub', 'ISO-NE:.H.INTERNAL_HUB', 'region ISNE'],
  // A second name in parentheses, and a region the way results write it.
  ['Zone J (NYC)', 'NYISO:N.Y.C.', 'region NYIS:ZONJ'],
  ['Commonwealth Edison (PJM:CE)', 'price_not_covered PJM:CE', 'region PJM:CE'],
  ['Houston (HB_HOUSTON)', 'ERCOT:HB_HOUSTON', 'region ERCO'],
  ['Western Hub (PJM)', 'price_not_covered PJM', 'region PJM'],
  ['Portland (Maine)', 'ISO-NE:.Z.MAINE', 'region ISNE:4001'],
  ['Vancouver (Canada)', 'not_found outside_lower_48', 'not_found outside_lower_48'],
  ['Seattle', 'CAISO:ELAP_SCL-APND', 'region SCL'],
  ['Los Angeles', 'one of DLAP_SCE-APND, ELAP_LADWP-APND', 'one of CISO:SCE, LDWP'],
  ['Atlanta', 'no_market SOCO', 'region SOCO'],
  ['Harris County, TX', 'one of ERCO, MISO', 'one of ERCO, MISO'],
  ['SPP', SPP_HUBS, 'region SWPP'],
  ['NYISO:WEST', 'NYISO:WEST', 'region NYIS:ZONA'],
  ['West', 'one of NYISO:WEST, HB_WEST, LZ_WEST, SWPW_HUB', 'one of NYIS:ZONA, ERCO:WEST, SWPW'],
  ['Portland', 'one of .Z.MAINE, ELAP_PGE-APND, ELAP_PACW-APND', 'one of ISNE:4001, PGE, PACW'],
  ['Portland, Maine', 'ISO-NE:.Z.MAINE', 'region ISNE:4001'],
];

const STATES: Row[] = [
  ['State of Texas', ERCOT_POINTS, 'region ERCO'],
  ['the State of New York', NYISO_POINTS, 'region NYIS'],
  ['New York, NY', 'NYISO:N.Y.C.', 'region NYIS:ZONJ'],
  // The state, never NYISO's West zone in Virginia.
  ['West Virginia', 'price_not_covered PJM', 'region PJM'],
  // The county in Pennsylvania, never MISO's Indiana hub.
  ['Indiana, PA', 'price_not_covered PJM', 'region PJM'],
  ['Ontario, CA', 'CAISO:DLAP_SCE-APND', 'region CISO:SCE'],
  ['Kansas City', 'one of SWPP:KACY, SWPP:KCPL, SWPP:MPS', 'one of SWPP:KACY, SWPP:KCPL, SWPP:MPS'],
  ['Denver CO', 'no_market PSCO', 'region PSCO'],
  ['Denver Co.', 'no_market PSCO', 'region PSCO'],
  ['Houston, Texas, USA', 'ERCOT:LZ_HOUSTON', 'region ERCO:COAS'],
  ['TX', ERCOT_POINTS, 'region ERCO'],
  ['US-TX', ERCOT_POINTS, 'region ERCO'],
  ['New England', ISONE_POINTS, 'region ISNE'],
  ['Connecticut', 'ISO-NE:.Z.CONNECTICUT', 'region ISNE'],
  ['Maine', 'ISO-NE:.Z.MAINE', 'region ISNE'],
  ['ME', 'ISO-NE:.Z.MAINE', 'region ISNE'],
  ['New Hampshire', 'ISO-NE:.Z.NEWHAMPSHIRE', 'region ISNE'],
  ['Rhode Island', 'ISO-NE:.Z.RHODEISLAND', 'region ISNE'],
  ['Vermont', 'ISO-NE:.Z.VERMONT', 'region ISNE'],
  // Three zones make it up, and it isn't one of them.
  ['Massachusetts', ISONE_POINTS, 'region ISNE'],
  ['Georgia', 'no_market SOCO', 'one of SOCO, TVA, SEPA, DUK'],
  // The nine authorities in its 39 counties, of which three have no price.
  [
    'Washington',
    'one of ELAP_BPAT-APND, ELAP_AVA-APND, ELAP_PSEI-APND, ELAP_PACW-APND, ELAP_TPWR-APND, ELAP_SCL-APND',
    'one of BPAT, AVA, PSEI, PACW, GCPD, CHPD, TPWR, DOPD, SCL',
  ],
  ['Washington, DC', 'price_not_covered PJM:PEP', 'region PJM:PEP'],
  ['District of Columbia', 'price_not_covered PJM', 'region PJM'],
];

const COUNTIES: Row[] = [
  ['Cook County, IL', 'price_not_covered PJM', 'region PJM'],
  ['Cook Co., IL', 'price_not_covered PJM', 'region PJM'],
  [
    'Cook Co.',
    'one of Cook County, GA, Cook County, IL, Cook County, MN',
    'one of Cook County, GA, Cook County, IL, Cook County, MN',
  ],
  ['Orleans Parish, LA', hubsFrom('LOUISIANA.HUB'), 'region MISO'],
  // Only Massachusetts has several zones in New England.
  [
    'Suffolk County, MA',
    'one of .H.INTERNAL_HUB, .Z.SEMASS, .Z.WCMASS, .Z.NEMASSBOST',
    'region ISNE',
  ],
  // Five authorities in EIA-861's rows for it, Chelan PUD in the mountains included, which has no price.
  ['King County, WA', 'one of BPAT, PSEI, SCL, TPWR', 'one of BPAT, CHPD, PSEI, SCL, TPWR'],
  // The city first, and the county by its own word.
  ['Roanoke, VA', 'price_not_covered PJM', 'region PJM'],
  ['Norfolk City, VA', 'price_not_covered PJM', 'region PJM'],
  ['Doña Ana, NM', 'one of EPE, PNM', 'one of EPE, PNM'],
];

const IDS: Row[] = [
  ['PJM:CE', 'price_not_covered PJM:CE', 'region PJM:CE'],
  ['NYIS:ZONJ', 'NYISO:N.Y.C.', 'region NYIS:ZONJ'],
  ['EIA:SC', 'no_market SC', 'region SC'],
  ['EIA:PJM', 'price_not_covered PJM', 'region PJM'],
  ['EIA:PJM:CE', 'price_not_covered PJM:CE', 'region PJM:CE'],
  // NYISO's border with PJM, not PJM.
  ['NYISO:PJM', 'NYISO:PJM', 'region NYIS'],
  ['ERCOT:Houston', 'ERCOT:LZ_HOUSTON', 'region ERCO:COAS'],
  ['PSEI', 'CAISO:ELAP_PSEI-APND', 'region PSEI'],
  ['SWPW', 'SPP:SWPW_HUB', 'region SWPW'],
  ['SOCO', 'no_market SOCO', 'region SOCO'],
  ['CISO', CAISO_POINTS, 'region CISO'],
  // Portland General Electric, and the other PG&E.
  ['PGE', 'CAISO:ELAP_PGE-APND', 'region PGE'],
  ['PG&E', 'CAISO:DLAP_PGAE-APND', 'region CISO:PGAE'],
  ['PGAE', 'CAISO:DLAP_PGAE-APND', 'region CISO:PGAE'],
  // The seven operators, by the names they go by.
  ['CAISO', CAISO_POINTS, 'region CISO'],
  ['MISO', MISO_HUBS, 'region MISO'],
  ['NYISO', NYISO_POINTS, 'region NYIS'],
  ['ISO-NE', ISONE_POINTS, 'region ISNE'],
];

const AMBIGUOUS: Row[] = [
  ['North', 'one of NYISO:NORTH, HB_NORTH, LZ_NORTH, SPPNORTH_HUB', 'one of NYIS:ZOND, ERCO:NRTH'],
  ['South', 'one of HB_SOUTH, LZ_SOUTH, SPPSOUTH_HUB', 'one of ERCO:SOUT, MISO:8910'],
  ['West hub', 'one of HB_WEST, SWPW_HUB, WESTERN HUB', 'one of ERCO, SWPW, PJM'],
  ['North hub', 'one of HB_NORTH, SPPNORTH_HUB', 'one of ERCO, SWPP'],
  ['South hub', 'one of HB_SOUTH, SPPSOUTH_HUB', 'one of ERCO, SWPP'],
  [
    'Texas hub',
    'one of TEXAS.HUB, HB_HOUSTON, HB_NORTH, HB_PAN, HB_SOUTH, HB_WEST',
    'one of ERCO, MISO',
  ],
  // The ID itself has one meaning.
  ['TEXAS.HUB', 'MISO:TEXAS.HUB', 'region MISO'],
  [
    'LA',
    'one of DLAP_SCE-APND, ELAP_LADWP-APND, LOUISIANA.HUB, SPPSOUTH_HUB',
    'one of CISO:SCE, LDWP, MISO, SWPP',
  ],
  ['SC', 'no_market SC', 'one of EIA:SC, CPLE, DUK, SCEG'],
];

const CITIES: Row[] = [
  // The one in Texas, and not Puerto Rico's.
  ['San Juan, TX', ERCOT_POINTS, 'region ERCO'],
  // One listed row, in a state that isn't the only one with such a city.
  [
    'Columbus',
    'one of AEP, Columbus, GA, Columbus, IN',
    'one of PJM:AEP, Columbus, GA, Columbus, IN',
  ],
  ['Columbus, OH', 'price_not_covered PJM:AEP', 'region PJM:AEP'],
  [
    'Springfield',
    'one of .Z.WCMASS, SWPP:SPRM, Springfield, IL, Springfield, OH, Springfield, OR',
    'one of ISNE:4007, SWPP:SPRM, Springfield, IL, Springfield, OH, Springfield, OR',
  ],
  ['Minneapolis', hubsFrom('MINN.HUB'), 'region MISO:0001'],
  ['Detroit', hubsFrom('MICHIGAN.HUB'), 'region MISO:0027'],
  ['Dearborn, MI', hubsFrom('MICHIGAN.HUB'), 'region MISO'],
  // Wisconsin and Iowa have none.
  ['Milwaukee', MISO_HUBS, 'region MISO:0027'],
  ['Waterloo, IA', MISO_HUBS, 'region MISO'],
  ['Philadelphia', 'price_not_covered PJM:PE', 'region PJM:PE'],
  ['Boston', 'ISO-NE:.Z.NEMASSBOST', 'region ISNE:4008'],
  ['Dallas', 'ERCOT:LZ_NORTH', 'region ERCO:NCEN'],
  ['Austin', 'ERCOT:LZ_AEN', 'region ERCO:SCEN'],
  ['San Francisco', 'CAISO:DLAP_PGAE-APND', 'region CISO:PGAE'],
  // The only price point of SPP's western system.
  ['Colorado Springs', 'SPP:SWPW_HUB', 'region SWPW'],
  ['Long Island', 'NYISO:LONGIL', 'region NYIS:ZONK'],
  ['Long Island, New York', 'NYISO:LONGIL', 'region NYIS:ZONK'],
  ['Brooklyn', 'NYISO:N.Y.C.', 'region NYIS:ZONJ'],
  ['Brooklyn, NY', 'NYISO:N.Y.C.', 'region NYIS:ZONJ'],
  ['NYC', 'NYISO:N.Y.C.', 'region NYIS:ZONJ'],
];

/** Texts that can't be answered, each with its own reason. */
const NOT_FOUND: [text: string, why: string][] = [
  ['Alaska', 'outside_lower_48'],
  ['Anchorage, AK', 'outside_lower_48'],
  ['Honolulu, Hawaii', 'outside_lower_48'],
  ['San Juan, Puerto Rico', 'outside_lower_48'],
  ['Toronto, Ontario', 'outside_lower_48'],
  ['Vancouver, BC', 'outside_lower_48'],
  ['Canada', 'outside_lower_48'],
  ['Tijuana, Baja California', 'outside_lower_48'],
  // Cities that no town of the Lower 48 is named after.
  ['Honolulu', 'outside_lower_48'],
  ['Montréal, QC', 'outside_lower_48'],
  ['Calgary', 'outside_lower_48'],
  ['Mexico City', 'outside_lower_48'],
  ['tijuana', 'outside_lower_48'],
  ['Hilo', 'outside_lower_48'],
  ['Houston, CA', 'state_mismatch'],
  ['Cook County, TX', 'state_mismatch'],
  ['County', 'county_needs_name'],
  ['County, IL', 'county_needs_name'],
  ['', 'too_short'],
  ['x', 'too_short'],
  ['—!—', 'too_short'],
];

/** The same, for texts that could be the ID of a node, so that a price looks there first. */
const NUMBERS: [text: string, why: string][] = [
  ['98101', 'not_a_name'],
  ['98101-1234', 'not_a_name'],
  ['47.6, -122.3', 'not_a_name'],
  ['47.6062° N, 122.3321° W', 'not_a_name'],
  ['(47.6 −122.3)', 'not_a_name'],
];

const answer = async (text: string, want: Want) => {
  const places = openPlaces();
  const found = await places.resolve(text, want);
  expect(places.asked()).toEqual([]);
  return found;
};

describe.each([
  ['a question in the design', QUESTIONS],
  ['a state', STATES],
  ['a county', COUNTIES],
  ['an ID', IDS],
  ['a name with several meanings', AMBIGUOUS],
  ['a city', CITIES],
])('%s', (_, rows) => {
  it.each(rows)('%s', async (text, price, region) => {
    expect({
      price: brief(await answer(text, 'price')),
      region: brief(await answer(text, 'region')),
    }).toEqual({ price, region });
  });
});

describe('a text that can’t be answered', () => {
  it.each(NOT_FOUND)('"%s" is %s', async (text, why) => {
    expect({
      price: brief(await answer(text, 'price')),
      region: brief(await answer(text, 'region')),
    }).toEqual({ price: `not_found ${why}`, region: `not_found ${why}` });
  });

  it.each(NUMBERS)('"%s" is %s', async (text, why) => {
    expect(brief(await answer(text, 'region'))).toBe(`not_found ${why}`);
    expect(brief(await openPlaces().resolve(text, 'price'))).toBe(`not_found ${why}`);
  });

  it.each([
    ['Houston, CA', 'not CA. Use one of those'],
    ['Cook County, TX', 'Cook County is in GA, IL, and MN, not TX.'],
    ['98101', 'Send a city or county with its state'],
  ])('"%s" says what to send instead', async (text, words) => {
    expect(await answer(text, 'region')).toMatchObject({
      kind: 'not_found',
      guidance: expect.stringContaining(words),
    });
  });

  it('points national price requests to demand', async () => {
    expect(await answer('USA', 'price')).toMatchObject({
      kind: 'not_found',
      why: 'whole_country',
      guidance: expect.stringContaining('usgrid_get_load'),
    });
  });

  it('points a region at regions, and a name in another market at that market', async () => {
    expect(await answer('Xyzzyville', 'region')).toMatchObject({
      why: 'no_match',
      guidance: expect.stringContaining('topic "regions"'),
    });
    expect(await answer('CAISO:Houston', 'region')).toMatchObject({
      why: 'market_mismatch',
      guidance: 'This name exists in ERCOT, not CAISO. Drop the market or change it.',
    });
  });
});

describe('what an answer says about itself', () => {
  it('names the step and the entry that matched', async () => {
    const matchOf = async (text: string, want: Want = 'price') => {
      const found = await answer(text, want);
      return 'matchedOn' in found ? [found.matchedOn, found.matchedName] : found.kind;
    };
    expect(await matchOf('houston')).toEqual(['city', 'Houston, TX']);
    expect(await matchOf('hb_houston')).toEqual(['id', 'HB_HOUSTON']);
    expect(await matchOf('sp-15')).toEqual(['alias', 'SP15']);
    expect(await matchOf('portland maine')).toEqual(['city', 'Portland, ME']);
    expect(await matchOf('cook co il', 'region')).toEqual(['county', 'Cook County, IL']);
    expect(await matchOf('norfolk city, va')).toEqual(['county', 'Norfolk City, VA']);
    expect(await matchOf('orleans parish', 'region')).toEqual(['county', 'Orleans Parish, LA']);
    // Two counties of Virginia whose names end like those of its independent cities.
    expect(await matchOf('james city county va')).toEqual(['county', 'James City County, VA']);
    expect(await matchOf('Charles City County, VA')).toEqual(['county', 'Charles City County, VA']);
  });

  it('gives a city’s hub beside its zone, and a hub nothing', async () => {
    expect(await answer('Houston', 'price')).toMatchObject({
      alternates: [{ id: 'HB_HOUSTON', name: 'Houston hub', type: 'hub', market: 'ERCOT' }],
    });
    expect(await answer('West Texas', 'price')).toMatchObject({ alternates: [{ id: 'HB_WEST' }] });
    expect(await answer('Houston hub', 'price')).toMatchObject({ alternates: [] });
    expect(await answer('LZ_HOUSTON', 'price')).toMatchObject({ alternates: [] });
  });

  it('says what a region’s name covers and leaves out', async () => {
    expect(await answer('Texas', 'region')).toMatchObject({
      region: { note: expect.stringMatching(/El Paso \(EPE\).*Beaumont \(MISO\)/) },
    });
    // Someone who wrote PGE may have meant the other one.
    expect(await answer('PGE', 'region')).toMatchObject({
      region: { note: expect.stringContaining('PGAE') },
    });
    expect(await answer('Maine', 'region')).toMatchObject({
      region: { note: expect.stringMatching(/ISNE:4001.*New Brunswick/) },
    });
  });

  it('says that a price point’s region is all of its authority, and what is smaller', async () => {
    for (const text of ['SP15', 'sp-15', 'TH_SP15_GEN-APND', 'CAISO:SP15']) {
      expect(await answer(text, 'region')).toMatchObject({
        region: {
          key: 'CISO',
          note: 'SP15 hub is a price location. These figures are for all of California ISO. Its sub-regions are CISO:PGAE (Pacific Gas and Electric), CISO:SCE (Southern California Edison), CISO:SDGE (San Diego Gas and Electric), and CISO:VEA (Valley Electric Association).',
        },
      });
    }
    for (const text of ['HB_WEST', 'LZ_WEST', 'ERCOT West zone', 'Austin Energy']) {
      expect(await answer(text, 'region')).toMatchObject({
        region: {
          key: 'ERCO',
          note: expect.stringMatching(/ is a price location\. .*ERCO:FWES \(Far West\)/),
        },
      });
    }
    // These have an area of their own, or an authority with no smaller part.
    for (const text of ['Zone J', 'COMED', 'DLAP_SCE-APND', 'ELAP_PSEI-APND', 'ELAP_PNM-APND']) {
      const { region } = (await answer(text, 'region')) as { region: { note?: string } };
      expect([text, region.note ?? '']).toEqual([text, expect.not.stringContaining('price loc')]);
    }
    expect(await answer('SP15', 'price')).not.toHaveProperty('note');
  });

  it('says when a city’s only price point isn’t its own', async () => {
    expect(await answer('Colorado Springs', 'price')).toMatchObject({
      note: 'Colorado Springs, CO has no price zone of its own. This is the only price point in Southwest Power Pool West.',
    });
    expect(await answer('Seattle', 'price')).not.toHaveProperty('note');
  });

  it('tells the candidates of a split county apart by their utilities', async () => {
    const found = await answer('Harris County, TX', 'region');
    expect(found).toMatchObject({
      candidates: [
        { id: 'ERCO', utilities: expect.arrayContaining([expect.stringMatching(/CenterPoint/i)]) },
        { id: 'MISO', utilities: [expect.stringMatching(/Entergy Texas/i)] },
      ],
      guidance: expect.stringContaining('utility on an electricity bill'),
    });
  });

  it('says that no point stands for a city, and how to go on', async () => {
    expect(await answer('Minneapolis', 'price')).toMatchObject({
      total: 8,
      guidance:
        "No single price point represents Minneapolis, MN. These are the hubs of Midcontinent ISO. MINN.HUB is Minnesota's hub. Call again with the id of one candidate in place of this text.",
    });
    expect(await answer('Dearborn, MI', 'price')).toMatchObject({
      guidance: expect.stringContaining("MICHIGAN.HUB is Michigan's hub."),
    });
    // The state itself, between two markets.
    expect(await answer('Michigan', 'price')).toMatchObject({
      candidates: expect.arrayContaining([expect.objectContaining({ id: 'WESTERN HUB' })]),
      guidance: expect.stringContaining("MICHIGAN.HUB is Michigan's hub."),
    });
    expect(brief(await answer('Michigan', 'price'))).toMatch(/^one of MICHIGAN\.HUB, ARKANSAS/);
    expect(await answer('Milwaukee', 'price')).toMatchObject({
      guidance: expect.not.stringContaining("'s hub"),
    });
    expect(await answer('Columbus', 'price')).toMatchObject({
      guidance: expect.stringContaining('Columbus in OH, GA, and IN.'),
    });
  });
});

describe('a market this server has no prices for', () => {
  it('is named, with the region to ask about instead', async () => {
    const places = openPlaces({ disabled: ['ERCOT'] });
    expect(await places.resolve('Houston', 'price')).toMatchObject({
      kind: 'price_not_covered',
      market: 'ERCOT',
      region: { key: 'ERCO:COAS' },
    });
    // Every node of it too, without looking for a list.
    expect(await places.resolve('HB_NOWHERE', 'price')).toMatchObject({
      kind: 'price_not_covered',
      market: 'ERCOT',
    });
    expect(brief(await places.resolve('Houston', 'region'))).toBe('region ERCO:COAS');
    expect(places.asked()).toEqual([]);
  });

  it('is priced again once PJM has a key', async () => {
    const places = openPlaces({ pjmApiKey: 'TEST-KEY' });
    expect(await places.resolve('Chicago', 'price')).toMatchObject({
      kind: 'point',
      point: { id: 'COMED', market: 'PJM' },
      region: { key: 'PJM:CE' },
      alternates: [{ id: 'N ILLINOIS HUB' }],
    });
    const pjm = await places.resolve('PJM', 'price');
    // 12 hubs and 21 zones.
    expect(pjm).toMatchObject({ kind: 'ambiguous', total: 33 });
    expect(places.asked()).toEqual([]);
  });
});
