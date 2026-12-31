/**
 * @fileoverview Areas that people name and that no source reports under that name: parts of the
 * country, parts of a state, and parts of a state with nothing to offer. The answers were written from
 * the regions in EIA's reference tables and the operators' zone maps, not from the resolver.
 * @module tests/services/places/named-areas
 */

import { describe, expect, it } from 'vitest';
import { restoreClockAfterEach } from '../../helpers/clock.js';
import { brief, openPlaces, type Want } from '../../helpers/places.js';

restoreClockAfterEach();

/** An answer from the bundled tables alone. */
const ask = async (text: string, want: Want = 'region') => {
  const places = openPlaces();
  const answer = await places.resolve(text, want);
  expect(places.asked()).toEqual([]);
  return answer;
};

/** What an answer says beside the place, wherever it says it. */
const said = async (text: string, want: Want = 'region'): Promise<string> => {
  const answer = await ask(text, want);
  if ('guidance' in answer) return answer.guidance;
  return ('note' in answer ? answer.note : answer.region.note) ?? '';
};

type Row = [text: string, price: string, region: string];

const PARTS_OF_THE_COUNTRY: Row[] = [
  // The town of Southeast is in New York, and a utility in Nebraska begins with `Northwest`.
  [
    'Southeast',
    'no_market SOCO',
    'one of EIA:SE, SOCO, TVA, FPL, DUK, CPLE, FPC, EIA:SC, SCEG, TEC, FMPP, JEA, CPLW, TAL, SEC, GVL, HST',
  ],
  [
    'Pacific Northwest',
    'one of ELAP_BPAT-APND, ELAP_PSEI-APND, ELAP_PGE-APND, ELAP_PACW-APND, ELAP_IPCO-APND, ELAP_AVA-APND, ELAP_SCL-APND, ELAP_TPWR-APND',
    'one of BPAT, PSEI, PGE, PACW, IPCO, AVA, SCL, GCPD, TPWR, DOPD, CHPD',
  ],
  [
    'Midwest',
    'one of ILLINOIS.HUB, INDIANA.HUB, MICHIGAN.HUB, MINN.HUB',
    'one of EIA:MIDW, MISO, LGEE, AECI',
  ],
  ['Carolinas', 'no_market DUK', 'one of EIA:CAR, DUK, CPLE, EIA:SC, SCEG, CPLW'],
  [
    'Southwest',
    'one of ELAP_AZPS-APND, ELAP_SRP-APND, ELAP_TEPC-APND, ELAP_PNM-APND, ELAP_EPE-APND, ELAP_WALC-APND',
    'one of EIA:SW, AZPS, SRP, TEPC, PNM, EPE, WALC',
  ],
  // One authority, whose prices need a key.
  ['Mid-Atlantic', 'price_not_covered PJM', 'region PJM'],
  ['Front Range', 'one of SWPW_HUB', 'one of PSCO, SWPW'],
  ['Great Plains', 'one of SPPNORTH_HUB, SPPSOUTH_HUB', 'one of SWPP, SPA'],
  // Already the name of a market.
  [
    'New England',
    'one of .H.INTERNAL_HUB, .Z.MAINE, .Z.NEWHAMPSHIRE, .Z.VERMONT, .Z.CONNECTICUT, .Z.RHODEISLAND, .Z.SEMASS, .Z.WCMASS, .Z.NEMASSBOST',
    'region ISNE',
  ],
];

const PARTS_OF_STATES: Row[] = [
  ['West Texas', 'ERCOT:LZ_WEST', 'one of ERCO:FWES, ERCO:WEST'],
  ['North Texas', 'ERCOT:LZ_NORTH', 'one of ERCO:NCEN, ERCO:NRTH'],
  ['South Texas', 'ERCOT:LZ_SOUTH', 'region ERCO:SOUT'],
  ['ERCOT North', 'one of LZ_NORTH, HB_NORTH', 'region ERCO:NRTH'],
  ['ERCOT South', 'one of LZ_SOUTH, HB_SOUTH', 'region ERCO:SOUT'],
  ['ERCOT West', 'one of LZ_WEST, HB_WEST', 'region ERCO:WEST'],
  // Oncor, Entergy Texas, and SWEPCO.
  [
    'East Texas',
    'one of LZ_NORTH, TEXAS.HUB, SPPSOUTH_HUB',
    'one of ERCO:EAST, MISO:8910, SWPP:CSWS',
  ],
  ['Permian Basin', 'ERCOT:LZ_WEST', 'region ERCO:FWES'],
  ['Rio Grande Valley', 'ERCOT:LZ_SOUTH', 'region ERCO:SOUT'],
  ['Texas Panhandle', 'one of SPPSOUTH_HUB, HB_PAN', 'region SWPP:SPS'],
  [
    'Southern California',
    'one of DLAP_SCE-APND, TH_SP15_GEN-APND, ELAP_LADWP-APND, DLAP_SDGE-APND',
    'one of CISO:SCE, LDWP, CISO:SDGE, IID',
  ],
  ['Bay Area', 'CAISO:DLAP_PGAE-APND', 'region CISO:PGAE'],
  // A town in Utah has this name too.
  [
    'Central Valley',
    'one of DLAP_PGAE-APND, TH_ZP26_GEN-APND, ELAP_BANC-APND, DLAP_SCE-APND, ELAP_TIDC-APND',
    'one of CISO:PGAE, BANC, CISO:SCE, TIDC',
  ],
  // The town of Western is in Oneida County.
  ['Western New York', 'NYISO:WEST', 'region NYIS:ZONA'],
  [
    'Upstate New York',
    'one of NYISO:WEST, CENTRL, CAPITL, GENESE, MHK VL, NYISO:NORTH',
    'one of NYIS:ZONA, NYIS:ZONC, NYIS:ZONF, NYIS:ZONB, NYIS:ZONE, NYIS:ZOND',
  ],
  ['Hudson Valley', 'NYISO:HUD VL', 'region NYIS:ZONG'],
  ['Capital Region', 'NYISO:CAPITL', 'region NYIS:ZONF'],
  ['Finger Lakes', 'one of CENTRL, GENESE', 'one of NYIS:ZONC, NYIS:ZONB'],
  ['South Jersey', 'price_not_covered PJM:AE', 'one of PJM:AE, PJM:PS'],
  ['Northern Virginia', 'price_not_covered PJM:DOM', 'region PJM:DOM'],
  ['South Florida', 'no_market FPL', 'region FPL'],
  ['Upper Peninsula', 'one of MICHIGAN.HUB, MINN.HUB', 'region MISO:0027'],
  ['Cape Cod', 'ISO-NE:.Z.SEMASS', 'region ISNE:4006'],
  ['Research Triangle', 'no_market CPLE', 'one of CPLE, DUK'],
  // Priced like Minneapolis.
  [
    'Twin Cities',
    'one of MINN.HUB, ARKANSAS.HUB, ILLINOIS.HUB, INDIANA.HUB, LOUISIANA.HUB, MICHIGAN.HUB, MS.HUB, TEXAS.HUB',
    'region MISO:0001',
  ],
];

describe.each([
  ['a part of the country', PARTS_OF_THE_COUNTRY],
  ['a part of a state', PARTS_OF_STATES],
])('%s', (_, rows) => {
  it.each(rows)('%s', async (text, price, region) => {
    expect({ price: brief(await ask(text, 'price')), region: brief(await ask(text)) }).toEqual({
      price,
      region,
    });
  });
});

describe('an area typed another way', () => {
  it('keeps state codes and one-letter inputs distinct from compass abbreviations', async () => {
    expect(brief(await ask('NE'))).toBe('one of SWPP, SWPW, BHBA');
    expect(brief(await ask('NY'))).toBe('region NYIS');
    for (const text of ['N', 'S', 'E', 'W']) {
      expect(brief(await ask(text))).toBe('not_found too_short');
    }
  });

  it.each<[plain: string, spellings: string[]]>([
    [
      'Southeast',
      [
        'the Southeast',
        'THE SOUTHEAST',
        'South East',
        'south-east',
        ' the  Southeast ',
        'SE',
        'S.E.',
      ],
    ],
    ['Southwest', ['SW', 'the SW']],
    ['Northwest', ['NW', 'N.W.']],
    ['Pacific Northwest', ['the Pacific Northwest', 'PNW', 'Pacific NW']],
    ['Mid-Atlantic', ['Mid–Atlantic', 'mid atlantic', 'the Middle Atlantic']],
    ['Bay Area', ['the Bay Area', 'SF Bay Area', 'San Francisco Bay Area', 'Bay Area, CA']],
    ['Southern California', ['SoCal', 'So Cal', 'Southern CA', 'southern california, USA']],
    ['Northern California', ['NorCal', 'Northern CA']],
    ['West Texas', ['West TX', 'Western Texas', 'the west Texas']],
    ['Western New York', ['Western NY', 'WNY']],
    ['Upstate New York', ['Upstate NY', 'upstate, New York', 'Upstate, NY']],
    ['South Florida', ['S Florida', 'S. FL', 'the South Florida']],
    ['Northern Virginia', ['NoVA', 'Northern VA', 'Nova']],
    ['Upper Peninsula', ['the U.P.', 'Michigan’s Upper Peninsula', "Michigan's Upper Peninsula"]],
    ['Cape Cod', ['the Cape Cod', 'Cape Cod, MA', 'Cape Cod, Massachusetts', 'Cape Cod MA']],
    ['Hudson Valley', ['the Hudson Valley', 'Hudson Valley, NY', 'Hudson–Valley']],
    ['Twin Cities', ['the Twin Cities', 'Twin Cities, MN', 'Minneapolis–St. Paul']],
  ])('%s', async (plain, spellings) => {
    for (const want of ['price', 'region'] satisfies Want[]) {
      const expected = brief(await ask(plain, want));
      for (const text of spellings) {
        expect([text, brief(await ask(text, want))]).toEqual([text, expected]);
      }
    }
  });
});

describe('what an area’s answer says', () => {
  it('names what the text was taken for when that is one place', async () => {
    expect(await said('Bay Area')).toMatch(
      /^"Bay Area" was taken for California ISO, Pacific Gas and Electric\. .*Bakersfield/,
    );
    expect(await said('SF Bay Area', 'price')).toMatch(
      /^"SF Bay Area" was taken for Pacific Gas and Electric load zone\./,
    );
    expect(await said('West Texas', 'price')).toMatch(
      /^"West Texas" was taken for West load zone\./,
    );
    expect(await said('Mid-Atlantic')).toMatch(/PJM Interconnection\. .*Chicago/);
    // With no price, and with one that needs a key.
    expect(await said('South Florida', 'price')).toMatch(/taken for Florida Power and Light\./);
    expect(await said('Northern Virginia', 'price')).toMatch(/Dominion Energy Virginia zone\./);
  });

  it('says that several places make it up, and which of them have no price', async () => {
    expect(await said('Midwest')).toMatch(
      /^"Midwest" takes in several regions\. Chicago .* PJM.* Call again with the id/,
    );
    expect(await said('Pacific Northwest', 'price')).toContain(
      'The parts served by GCPD, DOPD, and CHPD have no market price.',
    );
    expect(await said('Carolinas', 'price')).toContain(
      'None of DUK, CPLE, EIA:SC, SCEG, and CPLW has a market price.',
    );
  });

  it('gives the way to a town of the same name', async () => {
    expect(await said('Southeast')).toContain('For the town, send "Southeast, NY".');
    expect(await said('Western New York')).toContain('For the town, send "Western, NY".');
    expect(await said('West TX', 'price')).toContain('For the town, send "West, TX".');
    expect(await said('Central Valley')).toContain('For the town, send "Central Valley, UT".');
    expect(await said('Carolina')).toContain(
      'Towns have this name too. Add the state, such as "Carolina, AL".',
    );
    expect(await said('Cape Cod')).not.toContain('town');
    // And that way works.
    for (const [text, matchedName] of [
      ['Southeast, NY', 'Southeast, NY (Putnam County)'],
      ['Western, NY', 'Western, NY (Oneida County)'],
      ['West, Texas', 'West, TX (McLennan County)'],
      ['Central Valley, UT', undefined],
    ] as const) {
      const answer = await ask(text);
      if (matchedName) expect(answer).toMatchObject({ kind: 'region', matchedName });
      else expect(answer).toMatchObject({ guidance: expect.stringMatching(/^Central Valley, UT/) });
    }
  });

  it('keeps an area to its own state', async () => {
    expect(brief(await ask('Cape Cod, TX'))).toBe('not_found no_match');
    expect(brief(await ask('Bay Area, Texas'))).toBe('not_found no_match');
  });
});

describe('a part of a state with nothing to offer', () => {
  it.each([
    'East Tennessee',
    'Western Pennsylvania',
    'Northeast Ohio',
    'Central Illinois',
    'Central IL',
    'NE Ohio',
    'northern  Indiana',
    'North–Eastern Pennsylvania',
    'the Southern Maryland',
    'Middle Georgia',
    'coastal Oregon',
    'Greater Minnesota',
    'East-Central Iowa',
    'Eastern Kentucky, USA',
    'the southern half of Illinois',
    'eastern Oregon state',
    // Utilities begin with this.
    'Southern Indiana',
    // A town has this name, and the state in full means more than it.
    'Central Louisiana',
  ])('%s says that, and what to send', async (text) => {
    for (const want of ['price', 'region'] satisfies Want[]) {
      expect(await ask(text, want)).toMatchObject({ kind: 'not_found', why: 'no_bounds' });
    }
  });

  it('names the state, and asks for a place in it', async () => {
    expect(await said('East Tennessee')).toBe(
      'East Tennessee is a part of Tennessee with no bounds of its own here. Send a city or county in it with the state, or "Tennessee" for all of it.',
    );
    expect(await said('Western PA', 'price')).toMatch(/^Western Pennsylvania is a part of/);
    expect(await said('Central Louisiana')).toContain('For the town, send "Central, LA".');
  });

  it('is not said of a town, a state, or a place outside', async () => {
    expect(await ask('West, Texas')).toMatchObject({ matchedName: 'West, TX (McLennan County)' });
    expect(await ask('Central, SC')).toMatchObject({ kind: 'region', region: { key: 'DUK' } });
    expect(await ask('Central SC')).toMatchObject({ kind: 'region', region: { key: 'DUK' } });
    expect(await ask('West Virginia')).toMatchObject({ matchedName: 'West Virginia' });
    expect(await ask('Northern Ontario')).toMatchObject({ why: 'outside_lower_48' });
    // With a comma it is the name of a town, which two other states have.
    expect(await ask('Western, Pennsylvania')).toMatchObject({ why: 'state_mismatch' });
  });

  it('is said of a part of the country too', async () => {
    expect(await said('Western US')).toBe(
      'There is no figure for this part of the country. Ask for regions in it, such as "Pacific Northwest", "PJM", and "Texas". usgrid_list_reference with topic "regions" lists them all.',
    );
    expect(await ask('the eastern United States', 'price')).toMatchObject({ why: 'no_bounds' });
    // This one is listed.
    expect(brief(await ask('Southwest US'))).toBe(brief(await ask('Southwest')));
  });
});

describe('a search for an area', () => {
  it('lists what makes it up, for a price and for a region', async () => {
    const { matches } = await openPlaces().search('the Bay Area');
    expect(matches.map(({ id, matchedName }) => [id, matchedName])).toEqual([
      ['CISO:PGAE', 'Bay Area'],
      ['DLAP_PGAE-APND', 'Bay Area'],
    ]);
    const southeast = await openPlaces().search('Southeast');
    expect(southeast.matches.map(({ id }) => id)).toEqual(
      expect.arrayContaining(['SOCO', 'TVA', 'FPL', 'NYIS']),
    );
  });
});
