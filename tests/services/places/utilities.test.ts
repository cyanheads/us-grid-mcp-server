/**
 * @fileoverview Utilities by the names on a bill or in the news. Each belongs to a zone or a balancing
 * area by its operator's zone map or its own site, so a name here never gives a whole market where a
 * smaller area is reported, and never another utility that shares a word with it.
 * @module tests/services/places/utilities
 */

import { describe, expect, it } from 'vitest';
import { restoreClockAfterEach } from '../../helpers/clock.js';
import { brief, openPlaces, type Want } from '../../helpers/places.js';

restoreClockAfterEach();

const answer = (text: string, want: Want = 'region') => openPlaces().resolve(text, want);

/** Texts for one region, by its key. */
const REGIONS: Record<string, string[]> = {
  'MISO:0001': [
    'Minnesota Power',
    'Otter Tail Power',
    'Great River Energy',
    'Xcel Energy Minnesota',
  ],
  'MISO:0004': ['Ameren Illinois', 'CWLP'],
  'MISO:0006': [
    'Duke Energy Indiana',
    'AES Indiana',
    'Indianapolis Power & Light',
    'NIPSCO',
    'Vectren',
  ],
  'MISO:0027': [
    ...['DTE', 'DTE Energy', 'Detroit Edison', 'Consumers Energy', 'We Energies', 'WPS'],
    ...['Wisconsin Public Service', 'Madison Gas & Electric', 'MGE'],
  ],
  'MISO:0035': ['Ameren Missouri', 'MidAmerican Energy', 'Mid-American Energy', 'MidAmerican'],
  'MISO:8910': ['Entergy', 'Entergy Texas', 'Entergy New Orleans', 'Cleco', 'LUS'],
  'NYIS:ZONB': ['RG&E', 'Rochester Gas and Electric'],
  'NYIS:ZONG': ['Central Hudson', 'Orange & Rockland'],
  'ISNE:4001': ['Central Maine Power', 'CMP', 'Versant Power', 'Emera Maine'],
  'ISNE:4003': ['Green Mountain Power', 'Burlington Electric'],
  'ISNE:4004': ['United Illuminating', 'CL&P'],
  'ISNE:4005': ['Rhode Island Energy', 'Narragansett Electric'],
  'PJM:AEP': ['Appalachian Power', 'Indiana Michigan Power', 'I&M', 'Kentucky Power', 'AEP Ohio'],
  'PJM:ATSI': [
    ...['Ohio Edison', 'Toledo Edison', 'Penn Power', 'The Illuminating Company'],
    'Cleveland Electric Illuminating',
  ],
  'PJM:DAY': ['AES Ohio', 'DP&L', 'Dayton Power & Light Co.'],
  'PJM:DOM': ['Virginia Power', 'NOVEC', 'Dominion Virginia Power'],
  'PJM:PEP': ['SMECO', 'Southern Maryland Electric Cooperative'],
  'SWPP:CSWS': ['PSO', 'SWEPCO'],
  'SWPP:EDE': ['Empire District'],
  'SWPP:SPS': ['Xcel Energy Texas'],
  'ERCO:COAS': ['CenterPoint Energy', 'Center Point Energy'],
  CISO: ['Silicon Valley Power', 'Riverside Public Utilities'],
  'CISO:PGAE': ['Pacific Gas & Electric Company', 'PG&E Corporation'],
  BPAT: ['SnoPUD', 'Snohomish PUD', 'EWEB', 'Clark Public Utilities'],
  CPLE: ['Fayetteville PWC', 'Greenville Utilities'],
  FMPP: ['OUC', 'Orlando Utilities Commission', 'Lakeland Electric'],
  FPL: ['FP&L', 'Gulf Power', 'Florida Power & Light Company'],
  LGEE: ['KU', 'LG&E'],
  SEC: ['Seminole Electric', 'SECO Energy'],
  SOCO: ['Jackson EMC', 'Cobb EMC', 'Sawnee EMC', 'Georgia Power Co.', 'Oglethorpe Power'],
  TVA: ['KUB', 'MLGW', 'Memphis Light, Gas & Water', 'EPB', 'Nashville Electric Service'],
  // The utility's own area, beside others that share a word with it.
  SWPP: ['Basin Electric', 'Basin Electric Power Cooperative'],
  MISO: ['Dakota Electric', 'Great Lakes Energy'],
  ERCO: ['CoServ', 'GVEC', 'Oncor'],
};

describe('a utility by its everyday name', () => {
  it.each([
    ['Eastern', 'MISO', ['Eastern Illinois Elec Coop', 'Eastern Iowa Light & Power Coop']],
    ['Northeastern', 'PJM', ['Northeastern Rural E M C']],
  ] as const)(
    'offers a choice even when %s has just one covered authority',
    async (text, id, utilities) => {
      expect(await answer(text)).toMatchObject({
        kind: 'ambiguous',
        candidates: [{ id, utilities }],
        total: 1,
        guidance: expect.stringContaining('Call again'),
      });
      expect(brief(await answer('Northern States Power'))).toBe('region MISO:0001');
    },
  );

  it.each(Object.entries(REGIONS))('in %s', async (key, texts) => {
    const found = await openPlaces().resolveAll(texts, 'region');
    expect(found.map((one, index) => [texts[index], brief(one)])).toEqual(
      texts.map((text) => [text, `region ${key}`]),
    );
  });

  it.each([
    ['FirstEnergy', 'one of ATSI, PJM:JC, PJM:AP, PJM:PN, PJM:ME'],
    ['First Energy', 'one of ATSI, PJM:JC, PJM:AP, PJM:PN, PJM:ME'],
    ['Con Edison', 'one of NYIS:ZONJ, NYIS:ZONI, NYIS:ZONH'],
    ['ConEd', 'one of NYIS:ZONJ, NYIS:ZONI, NYIS:ZONH'],
    ['Ameren', 'one of MISO:0035, MISO:0004'],
    ['Alliant Energy', 'one of MISO:0027, MISO:0035'],
    ['Exelon', 'one of PJM:CE, PJM:PE, PJM:BC, PJM:PEP, DPL, PJM:AE'],
    ['Tri-State Generation', 'one of SWPW, PSCO, PNM:TSGT'],
    // Kansas and Michigan each have one.
    ['Midwest Energy', 'one of PJM, SWPP'],
  ])('%s is several areas', async (text, expected) => {
    expect(brief(await answer(text))).toBe(expected);
  });

  it.each([
    ['Silicon Valley Power', 'CISO'],
    ['Bryan Texas Utilities', 'ERCO'],
    ['Old Dominion Electric Cooperative', 'PJM'],
    ['Georgia Power Company', 'SOCO'],
    ['EWEB', 'BPAT'],
  ])('%s is a utility inside its area, and not another name for it', async (text, key) => {
    expect(await answer(text)).toMatchObject({ matchedOn: 'utility', region: { key } });
  });

  it.each([
    ['CAISO', 'CISO'],
    ['Bonneville', 'BPAT'],
    ['NV Energy', 'NEVP'],
    ['LG&E and KU', 'LGEE'],
  ])('%s is another name for its whole area', async (text, key) => {
    expect(await answer(text)).toMatchObject({ matchedOn: 'alias', region: { key } });
  });

  it('has the price of its own zone', async () => {
    const prices = await openPlaces().resolveAll(
      ['CenterPoint Energy', 'CMP', 'RG&E', 'Rhode Island Energy', 'PSO'],
      'price',
    );
    expect(prices.map(brief)).toEqual([
      'ERCOT:LZ_HOUSTON',
      'ISO-NE:.Z.MAINE',
      'NYISO:GENESE',
      'ISO-NE:.Z.RHODEISLAND',
      'one of SPPNORTH_HUB, SPPSOUTH_HUB',
    ]);
  });

  it('says that part of Versant is on another system', async () => {
    expect(await answer('Versant')).toMatchObject({
      region: { key: 'ISNE:4001', note: expect.stringContaining("New Brunswick's system") },
    });
  });
});

describe('a name that is only a part of a utility’s', () => {
  it('gives the county of that name, and never the utility', async () => {
    // Loudoun County is in Virginia. Fort Loudoun Electric is in Tennessee.
    expect(await answer('Loudoun')).toMatchObject({
      kind: 'region',
      matchedName: 'Loudoun County, VA',
      matchedOn: 'county',
      region: { key: 'PJM' },
    });
    expect(await answer('Loudoun', 'price')).toMatchObject({ matchedName: 'Loudoun County, VA' });
  });

  it('is a candidate where nothing else has it', async () => {
    const found = await answer('Coast Electric Power');
    expect(found).toMatchObject({ kind: 'region', matchedOn: 'utility' });
    expect(await answer('Dells')).toMatchObject({
      kind: 'ambiguous',
      candidates: [{ id: 'MISO', utilities: ['Wisconsin Dells Electric Util'] }],
      guidance: expect.stringContaining('These utilities have it in their name.'),
    });
  });

  it('keeps a word such as City that tells the text apart', async () => {
    const kept = brief(await answer('Ocean City Electric'));
    expect(kept).not.toMatch(/^region/);
  });
});

describe('a bare name that a town and a county share', () => {
  it('offers both when they are apart', async () => {
    // A village in Illinois, and the county around Asheville.
    expect(await answer('Buncombe')).toMatchObject({
      kind: 'ambiguous',
      candidates: [{ id: 'Buncombe, IL' }, { id: 'Buncombe County, NC' }],
      guidance: expect.stringContaining('a town and of a county'),
    });
  });

  it('is the town when it lies in that county', async () => {
    expect(await answer('Coshocton')).toMatchObject({
      kind: 'region',
      matchedName: 'Coshocton, OH (Coshocton County)',
    });
  });
});

describe('a price for a place where some of the utilities have none', () => {
  it('leaves those out, and says so', async () => {
    const found = await answer('Mississippi', 'price');
    expect(found).toMatchObject({
      kind: 'ambiguous',
      guidance: expect.stringMatching(/The parts served by [^.]*SOCO[^.]* have no market price\./),
    });
    expect(brief(found)).not.toMatch(/SOCO|TVA/);
    // The whole company, of which two parts are in a market.
    expect(await answer('Duke Energy', 'price')).toMatchObject({
      candidates: [{ id: 'MISO:0006' }, { id: 'DEOK' }],
      guidance: expect.stringContaining(
        'The parts served by CPLE, CPLW, DUK, and FPC have no market price.',
      ),
    });
  });

  it('is no_market when none has one, with all of them named', async () => {
    // A town in Florida between two utilities.
    for (const text of ['Atlantis', 'Atlantis, FL']) {
      expect(await answer(text, 'price')).toMatchObject({
        kind: 'no_market',
        matchedName: 'Atlantis, FL (Palm Beach County)',
        region: { note: expect.stringContaining('None of FMPP and FPL has a market price.') },
      });
      expect(brief(await answer(text))).toBe('one of FMPP, FPL');
    }
    expect(await answer('Duke Energy Progress', 'price')).toMatchObject({
      kind: 'no_market',
      region: { note: 'None of CPLE and CPLW has a market price.' },
    });
  });

  it('is price_not_covered when the only market among them is one without a key', async () => {
    expect(await answer('Dominion Energy', 'price')).toMatchObject({
      kind: 'price_not_covered',
      market: 'PJM',
      region: {
        key: 'PJM:DOM',
        note: 'The parts served by SCEG have no market price.',
      },
    });
  });
});

describe('a city outside the Lower 48', () => {
  it('is said to be one, with the small town of its name beside it', async () => {
    expect(await answer('Anchorage')).toMatchObject({
      kind: 'not_found',
      why: 'outside_lower_48',
      guidance:
        'Alaska, Hawaii, US territories, Canada, and Mexico are not covered. For the town, send "Anchorage, KY".',
    });
    expect(brief(await answer('Anchorage, KY'))).toMatch(/LGEE/);
    expect(await answer('Toronto', 'price')).toMatchObject({
      why: 'outside_lower_48',
      guidance: expect.stringContaining('Towns have this name too.'),
    });
  });
});

describe('a misspelled name', () => {
  it.each([
    ['Pheonix', ['Phoenix, AZ']],
    ['Tuscon', ['Tucson, AZ']],
    ['Sacremento', ['Sacramento, CA']],
    ['Cincinatti', ['Cincinnati, OH']],
    ['Philidelphia', ['Philadelphia, PA']],
    ['Pittsburg, PA', ['Pittsburgh, PA']],
    ['Akorn, OH', ['Akron, OH']],
    ['Pensylvania', ['Pennsylvania']],
  ])('%s is asked about, never taken for the other', async (text, labels) => {
    for (const want of ['price', 'region'] as const) {
      expect(await answer(text, want)).toMatchObject({
        kind: 'ambiguous',
        candidates: labels.map((id) => ({ id })),
        guidance: expect.stringContaining('spelled much like it'),
      });
    }
    // What it offers works.
    for (const label of labels) expect((await answer(label)).kind).not.toBe('not_found');
  });

  it('is still a real place where there is one', async () => {
    expect(await answer('Huston, PA')).toMatchObject({ kind: 'region', matchedOn: 'city' });
  });

  it.each(['Xyzzyville', 'Bosto', 'asdf', 'Zone Q', 'Texs'])(
    '%s gets no guess that is far from it',
    async (text) => {
      const found = await answer(text);
      const near = found.kind === 'ambiguous' ? found.candidates.map(({ id }) => id) : [];
      expect(near).toEqual(text === 'Bosto' ? ['Boston, MA'] : []);
    },
  );
});
