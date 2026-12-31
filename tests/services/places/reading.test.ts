/**
 * @fileoverview Texts that hold more than one name: a market beside a place, two names of one place, and
 * words around a name. Each is asked for a price and a region, and searched for, since a text that the
 * data tools understand has to be found by the search too.
 * @module tests/services/places/reading
 */

import { describe, expect, it } from 'vitest';
import { restoreClockAfterEach } from '../../helpers/clock.js';
import { brief, openPlaces } from '../../helpers/places.js';
import { csv } from '../../helpers/upstream.js';

restoreClockAfterEach();

type Row = [text: string, price: string, region: string, found: readonly string[]];

const ZONE_J = ['NYISO:N.Y.C.', 'region NYIS:ZONJ', ['N.Y.C.', 'NYIS:ZONJ']] as const;

const BESIDE_A_MARKET: Row[] = [
  ['NYISO Capital (Zone F)', 'NYISO:CAPITL', 'region NYIS:ZONF', ['CAPITL', 'NYIS:ZONF']],
  ['Capital (Zone F), NYISO', 'NYISO:CAPITL', 'region NYIS:ZONF', ['CAPITL', 'NYIS:ZONF']],
  ['NYISO:Central (Zone C)', 'NYISO:CENTRL', 'region NYIS:ZONC', ['CENTRL', 'NYIS:ZONC']],
  ['NYISO Zone J', ...ZONE_J],
  ['Zone J, NYISO', ...ZONE_J],
  ['Zone J NYISO', ...ZONE_J],
  ['Zone J (NYISO)', ...ZONE_J],
  // The zone's own name, as results have it.
  ['NYISO New York City zone (Zone J)', 'NYISO:N.Y.C.', 'region NYIS:ZONJ', ['N.Y.C.']],
  ['New York City zone (Zone J), NYISO', 'NYISO:N.Y.C.', 'region NYIS:ZONJ', ['N.Y.C.']],
  ['NYISO - Zone J', ...ZONE_J],
  // `West` alone is ERCOT's and SPP's too.
  ['West (NYISO)', 'NYISO:WEST', 'region NYIS:ZONA', ['NYISO:WEST', 'NYIS:ZONA']],
  ['ERCOT Houston', 'ERCOT:LZ_HOUSTON', 'region ERCO:COAS', ['LZ_HOUSTON', 'ERCO:COAS']],
  ['Houston, ERCOT', 'ERCOT:LZ_HOUSTON', 'region ERCO:COAS', ['LZ_HOUSTON', 'ERCO:COAS']],
  ['SP15 CAISO', 'CAISO:TH_SP15_GEN-APND', 'region CISO', ['TH_SP15_GEN-APND']],
  ['PJM Western Hub', 'price_not_covered PJM', 'region PJM', ['WESTERN HUB']],
  ['Boston (ISO-NE)', 'ISO-NE:.Z.NEMASSBOST', 'region ISNE:4008', ['.Z.NEMASSBOST']],
];

const ALL_OF_A_MARKET: Row[] = [
  ['PJM RTO', 'price_not_covered PJM', 'region PJM', ['PJM']],
  ['the PJM region', 'price_not_covered PJM', 'region PJM', ['PJM']],
];

const TWO_NAMES: Row[] = [
  ['Zone J (NYC)', ...ZONE_J],
  ['New York City Zone J', ...ZONE_J],
  ['Zone J, New York City', ...ZONE_J],
  ['Commonwealth Edison (PJM:CE)', 'price_not_covered PJM:CE', 'region PJM:CE', ['PJM:CE']],
  ['Chicago ComEd', 'price_not_covered PJM:CE', 'region PJM:CE', ['PJM:CE']],
  // The zone's region is all of ERCOT, and the city is in one part of it.
  ['Houston LZ_HOUSTON', 'ERCOT:LZ_HOUSTON', 'region ERCO:COAS', ['LZ_HOUSTON']],
  // One zone, and one of ERCOT's areas.
  ['Dallas Fort Worth', 'ERCOT:LZ_NORTH', 'region ERCO:NCEN', ['LZ_NORTH', 'ERCO:NCEN']],
];

describe.each([
  ['a name with its market', BESIDE_A_MARKET],
  ['a market with a word for all of it', ALL_OF_A_MARKET],
  ['two names of one place', TWO_NAMES],
])('%s', (_, rows) => {
  it.each(rows)('%s', async (text, price, region, found) => {
    const places = openPlaces();
    expect({
      price: brief(await places.resolve(text, 'price')),
      region: brief(await places.resolve(text, 'region')),
    }).toEqual({ price, region });
    expect(places.asked()).toEqual([]);
    const { matches } = await openPlaces().search(text);
    expect(matches.map(({ id }) => id)).toEqual(expect.arrayContaining([...found]));
  });
});

describe('the whole grid of', () => {
  it.each(['CAISO', 'ERCOT', 'ISO NE', 'MISO', 'NYISO', 'PJM', 'SPP'])(
    '%s with a country suffix still names the market',
    async (market) => {
      const places = openPlaces();
      for (const want of ['region', 'price'] as const) {
        const plain = await places.resolve(market, want);
        expect(plain.kind).not.toBe('not_found');
        for (const suffix of [', USA', ' U.S.', ', United States', ', United States of America']) {
          expect(await places.resolve(market + suffix, want)).toEqual(plain);
        }
      }
      expect(places.asked()).toEqual([]);
    },
  );

  it.each([
    ['the ERCOT grid', 'ERCOT', 'ERCO'],
    ['Texas power grid', 'Texas', 'ERCO'],
    ['California grid', 'California', 'CISO'],
    ['the New England grid', 'New England', 'ISNE'],
  ])('%s is what %s is', async (text, plain, id) => {
    const places = openPlaces();
    for (const want of ['price', 'region'] as const) {
      expect(brief(await places.resolve(text, want))).toBe(
        brief(await places.resolve(plain, want)),
      );
    }
    const { matches } = await places.search(text);
    expect(matches.map((match) => match.id)).toContain(id);
  });

  it('a part of the country is no place of that name', async () => {
    expect(brief(await openPlaces().resolve('the Eastern grid', 'region'))).toBe(
      'not_found no_match',
    );
  });
});

describe('two names that don’t agree', () => {
  it('say where the name is, when one of them is a market', async () => {
    const places = openPlaces();
    for (const text of ['ERCOT Boston', 'Boston, ERCOT', 'Boston (ERCOT)']) {
      expect(await places.resolve(text, 'region')).toMatchObject({
        why: 'market_mismatch',
        guidance: 'This name exists in ISO-NE, not ERCOT. Drop the market or change it.',
      });
    }
  });

  it('are neither, when both are places', async () => {
    const places = openPlaces();
    for (const text of ['Boston Dallas', 'Cook County, IL Duquesne', 'Seattle Zone J']) {
      expect(brief(await places.resolve(text, 'region'))).toBe('not_found no_match');
    }
  });
});

describe('`the` in front', () => {
  it.each([
    ['the West', 'one of NYISO:WEST, HB_WEST, LZ_WEST, SWPW_HUB'],
    ['the South', 'one of HB_SOUTH, LZ_SOUTH, SPPSOUTH_HUB'],
    ['the Texas hub', 'one of TEXAS.HUB, HB_HOUSTON, HB_NORTH, HB_PAN, HB_SOUTH, HB_WEST'],
    ['the Western Hub', 'price_not_covered PJM'],
  ])('leaves %s as many meanings as it has without', async (text, expected) => {
    expect(brief(await openPlaces().resolve(text, 'price'))).toBe(expected);
  });

  it('stays where it is a part of the name', async () => {
    expect(await openPlaces().resolve('the Dalles', 'region')).toMatchObject({
      guidance: expect.stringMatching(/^The Dalles, OR is in Wasco County/),
    });
  });
});

describe('Mid-Columbia', () => {
  it.each(['Mid-Columbia', 'Mid-C', 'the Mid-C', 'Mid-Columbia, WA'])(
    '%s is a hub, whose region is the utility districts there',
    async (text) => {
      const answer = await openPlaces().resolve(text, 'region');
      expect(brief(answer)).toBe('one of GCPD, DOPD, CHPD');
      expect(answer).toMatchObject({
        guidance: expect.stringContaining('a trading hub with no demand of its own'),
      });
    },
  );
});

describe('a search', () => {
  it('offers the Central EIA region alongside its namesake utilities and towns', async () => {
    const places = openPlaces();
    const result = await places.resolve('Central', 'region');
    expect(result).toMatchObject({
      kind: 'ambiguous',
      candidates: expect.arrayContaining([
        expect.objectContaining({ id: 'EIA:CENT' }),
        expect.objectContaining({ id: 'ISNE', utilities: ['Central Maine Power Co'] }),
        expect.objectContaining({ id: 'Central, LA' }),
      ]),
    });
    expect(places.asked()).toEqual([]);
  });

  it('distinguishes a market from the neighboring interface named after it', async () => {
    const places = openPlaces();
    expect(brief(await places.resolve('PJM', 'region'))).toBe('region PJM');
    expect(brief(await places.resolve('NYISO:PJM', 'price'))).toBe('NYISO:PJM');
    const filtered = await places.search('PJM interface', { market: 'PJM' });
    expect(filtered.matches.map(({ id }) => id)).toEqual(['WEST INT HUB']);
  });

  it('has the location that prices a name, where that goes by another name', async () => {
    const { matches } = await openPlaces().search('NV Energy', { market: 'CAISO' });
    expect(matches).toMatchObject([
      { id: 'ELAP_NEVP-APND', matchedName: 'NV Energy', matchedOn: 'alias' },
    ]);
  });

  it('has the area whose demand a city is in, where its price zone is in none', async () => {
    const { matches } = await openPlaces().search('Dallas, TX');
    expect(matches.map(({ id, matchedOn }) => [id, matchedOn])).toEqual(
      expect.arrayContaining([
        ['LZ_NORTH', 'city'],
        ['ERCO:NCEN', 'city'],
      ]),
    );
    // Boston's zone is one of ISO New England's areas, and says so itself.
    const boston = await openPlaces().search('Boston, MA');
    expect(boston.matches.map(({ id }) => id)).not.toContain('ISNE:4008');
    expect(boston.matches[0]).toMatchObject({ region: { key: 'ISNE:4008' } });
  });
});

describe('a node with its market in front', () => {
  const LIST = csv(`Interval,GMTIntervalEnd,Settlement Location,Pnode,LMP,MLC,MCC,MEC,BAA
12/23/2026 23:00:00,12/24/2026 05:00:00,NPPD.MEAN.CALLAWAYGEN,NPPDCALAWAYUNCALLAWAY_RA,6.5938,-1.7808,-9.0046,17.3792,SPP
12/23/2026 23:00:00,12/24/2026 05:00:00,SPP.SOUTH.TIE,SPPSOUTHTIE,14.4028,-0.8794,-2.0969,17.3791,SPP
`);
  const open = () =>
    openPlaces({ disabled: ['CAISO', 'ERCOT', 'ISO-NE', 'MISO'], sites: { 'spp.org': LIST } });

  it('takes SPP hub for the bundled hubs, even when a node includes that word', async () => {
    const places = open();
    places.sites['spp.org'] =
      csv(`Interval,GMTIntervalEnd,Settlement Location,Pnode,LMP,MLC,MCC,MEC,BAA
12/23/2026 23:00:00,12/24/2026 05:00:00,NPPD.HUB.PY2018,NPPD.HUB.PY2018,6.5938,-1.7808,-9.0046,17.3792,SPP
`);
    expect(brief(await places.resolve('SPP hub', 'price'))).toBe(
      'one of SPPNORTH_HUB, SPPSOUTH_HUB, SWPW_HUB',
    );
    expect(places.asked()).toEqual([]);
    expect(brief(await places.resolve('SPP West hub', 'price'))).toBe('SPP:SWPW_HUB');
    for (const text of ['SPP NPPD.HUB.PY2018', 'SPP:NPPD.HUB.PY2018']) {
      expect(brief(await places.resolve(text, 'price'))).toBe('SPP:NPPD.HUB.PY2018');
    }
  });

  it('is looked for in that market’s list, by the rest of the text', async () => {
    const places = open();
    expect(brief(await places.resolve('SPP Callaway gen', 'price'))).toBe(
      'one of SPP:NPPD.MEAN.CALLAWAYGEN',
    );
    expect(await places.resolve('SPP NPPD.MEAN.CALLAWAYGEN', 'price')).toMatchObject({
      point: { id: 'NPPD.MEAN.CALLAWAYGEN' },
    });
    const { matches } = await places.search('SPP Callaway gen');
    expect(matches.map(({ id }) => id)).toEqual(['SPP:NPPD.MEAN.CALLAWAYGEN']);
  });

  it('is found by all of the text, when the market’s name is a part of its own', async () => {
    const places = open();
    expect(brief(await places.resolve('SPP South Tie', 'price'))).toBe('one of SPP:SPP.SOUTH.TIE');
    expect((await places.search('SPP South Tie')).matches.map(({ id }) => id)).toEqual([
      'SPP:SPP.SOUTH.TIE',
    ]);
  });
});
