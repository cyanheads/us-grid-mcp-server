/**
 * @fileoverview Towns that aren't among the bundled cities, by the counties the Census Bureau puts
 * them in, and utilities by the names on a bill. The authorities are those of Form EIA-861.
 * @module tests/services/places/towns
 */

import { describe, expect, it } from 'vitest';
import type { LocationType, OperatorId, OperatorModule } from '@/services/grid/types.js';
import {
  readTownInCounty,
  townInCountyLabel,
  townsNamed,
} from '@/services/places/bundled-places.js';
import { CITIES } from '@/services/places/data/cities.data.js';
import { countyRows } from '@/services/places/data/counties.data.js';
import { townLines } from '@/services/places/data/towns.data.js';
import { compactName } from '@/services/places/normalize.js';
import { createPlaceResolver } from '@/services/places/resolver.js';
import { restoreClockAfterEach, startCall } from '../../helpers/clock.js';
import { brief, openPlaces } from '../../helpers/places.js';

restoreClockAfterEach();

const ask = async (text: string, want: 'price' | 'region' = 'region') => {
  const places = openPlaces();
  const answer = await places.resolve(text, want);
  expect(places.asked()).toEqual([]);
  return answer;
};

describe('a town with its state', () => {
  it.each([
    ['Hanover, NH', 'city', 'Hanover, NH (Grafton County)'],
    ['Rockingham County, NH', 'county', 'Rockingham County, NH'],
    ['Hanover, Grafton County, NH', 'city', 'Hanover, NH (Grafton County)'],
  ])('uses the single zone for %s', async (text, matchedOn, matchedName) => {
    expect(await ask(text)).toMatchObject({
      kind: 'region',
      matchedOn,
      matchedName,
      region: { key: 'ISNE:4002' },
    });
    expect(await ask(text, 'price')).toMatchObject({
      kind: 'point',
      matchedOn,
      matchedName,
      point: { id: '.Z.NEWHAMPSHIRE' },
      alternates: [{ id: '.H.INTERNAL_HUB' }],
    });
  });

  it.each(['Calais, ME', 'Washington County, ME'])(
    'keeps partial coverage on the price at %s',
    async (text) => {
      expect(await ask(text, 'price')).toMatchObject({
        kind: 'point',
        point: { id: '.Z.MAINE' },
        note: expect.stringContaining('New Brunswick'),
      });
    },
  );

  it.each([
    // The county of the same name is 400 miles away, in SPP.
    ['Sherman, TX', 'ERCO', 'Sherman, TX (Grayson County)'],
    ['Benton, AR', 'MISO', 'Benton, AR (Saline County)'],
    ['Lenoir, NC', 'DUK', 'Lenoir, NC (Caldwell County)'],
    // The bundled Columbus is in Ohio.
    ['Columbus, GA', 'SOCO', 'Columbus, GA (Muscogee County)'],
    ['Akron, Ohio', 'PJM', 'Akron, OH (Summit County)'],
    ['akron oh 44308', 'PJM', 'Akron, OH (Summit County)'],
    ['City of Akron, Ohio, USA', 'PJM', 'Akron, OH (Summit County)'],
    ['Cherry Hill Township, NJ', 'PJM', 'Cherry Hill, NJ (Camden County)'],
    ['Canton, MI', 'MISO', 'Canton, MI (Wayne County)'],
    ['Indiana, PA', 'PJM', 'Indiana, PA (Indiana County)'],
    // Outside any county, and missing from the form.
    ['Roanoke, VA', 'PJM', 'Roanoke, VA (Roanoke County)'],
    ['St Marys, Georgia', 'SOCO', 'St. Marys, GA (Camden County)'],
    // Run together with its state, this is Victoria, which is in Texas.
    ['Victor, IA', 'MISO', 'Victor, IA (Iowa and Poweshiek Counties)'],
    ['Victor IA', 'MISO', 'Victor, IA (Iowa and Poweshiek Counties)'],
    // The comma keeps it out of West Virginia and of West Texas.
    ['Kings Park West, Virginia', 'PJM', 'Kings Park West, VA (Fairfax County)'],
    ['West, Texas', 'ERCO', 'West, TX (McLennan County)'],
  ])('%s is in %s', async (text, key, matchedName) => {
    expect(await ask(text)).toMatchObject({
      kind: 'region',
      region: { key },
      matchedName,
      matchedOn: 'city',
    });
  });

  it('that several authorities serve has their utilities to tell them apart', async () => {
    expect(await ask('Glendale, CA')).toMatchObject({
      kind: 'ambiguous',
      candidates: [
        { id: 'CISO', utilities: expect.arrayContaining(['Southern California Edison Co']) },
        { id: 'LDWP', utilities: expect.arrayContaining(['City of Glendale']) },
      ],
      guidance: expect.stringMatching(
        /^Glendale, CA is in Los Angeles County, which several authorities serve\. The utility on an electricity bill/,
      ),
    });
  });

  it('is in Colorado after CO, which is only short for a company where no town has the name', async () => {
    // Genesee is also a zone of New York, around Rochester.
    expect(await ask('Genesee CO')).toEqual(await ask('Genesee, CO'));
    expect(brief(await ask('Genesee, CO'))).toBe('one of PSCO, SWPW');
    expect(brief(await ask('Georgia Power Co'))).toBe('region SOCO');
    expect(await ask('Consolidated Edison Co')).toEqual(await ask('Consolidated Edison'));
    expect(brief(await ask('Consolidated Edison Co.'))).toMatch(/^one of NYIS:ZON/);
  });

  it('is not the township of its name in another county', async () => {
    expect(await ask('Clinton, MI')).toMatchObject({
      guidance: expect.stringContaining('Clinton, MI is in Lenawee County'),
    });
    expect(brief(await ask('Clinton Township, MI'))).toBe(
      'one of Clinton Township, Lenawee County, MI, Clinton Township, Macomb County, MI, Clinton Township, Oscoda County, MI',
    );
  });

  it('has a price where its area has a market, and no market elsewhere', async () => {
    expect(brief(await ask('Sherman, TX', 'price'))).toMatch(/^one of HB_HOUSTON, .*LZ_NORTH/);
    expect(await ask('Miramar, Florida', 'price')).toMatchObject({ kind: 'no_market' });
  });

  it('comes first in a search, before a county of its name', async () => {
    const { matches } = await openPlaces().search('Sherman, TX');
    expect(matches.map(({ id, matchedName }) => [id, matchedName])).toEqual([
      ['ERCO', 'Sherman, TX (Grayson County)'],
      ['SWPP', 'Sherman County, TX'],
    ]);
  });

  it('is not found in a search as the name it makes with its state', async () => {
    const { matches } = await openPlaces().search('Victor, IA');
    expect(matches.map(({ matchedName }) => matchedName)).toEqual([
      'Victor, IA (Iowa and Poweshiek Counties)',
    ]);
  });

  it('says where the name is when that state has none', async () => {
    expect(await ask('Akron, TX')).toMatchObject({
      why: 'state_mismatch',
      guidance: expect.stringContaining('Akron is in AL, CO, IA, IN, MI, NY, OH, and PA, not TX.'),
    });
  });

  it('leaves a county its short name where no town has it', async () => {
    expect(await ask('Cook, IL')).toMatchObject({ matchedName: 'Cook County, IL' });
  });
});

describe('two places of one name in a state', () => {
  it.each([
    // The other Burbank is a neighborhood of San Jose, and the other Mountain View is near Concord.
    ['Burbank, CA', 'Los Angeles County'],
    ['Mountain View, CA', 'Santa Clara County'],
  ])('are the city, and not a place without a government: %s', async (text, county) => {
    expect(await ask(text)).toMatchObject({
      guidance: expect.stringContaining(`${text} is in ${county}, which`),
    });
  });

  it('are not the area of the other one', async () => {
    // A Kingston on MISO, in Adams County, has no government.
    expect(await ask('Kingston, IL')).toMatchObject({
      region: { key: 'PJM' },
      matchedName: 'Kingston, IL (DeKalb County)',
    });
  });

  it('are a choice by county where their areas differ', async () => {
    expect(await ask('Wilmington, IL')).toEqual({
      kind: 'ambiguous',
      total: 2,
      candidates: [
        {
          id: 'Wilmington, Greene County, IL',
          name: 'Wilmington, IL (Greene County)',
          type: 'region',
          market: 'MISO',
        },
        {
          id: 'Wilmington, Will County, IL',
          name: 'Wilmington, IL (Will County)',
          type: 'region',
          market: 'PJM',
        },
      ],
      guidance:
        '2 towns in Illinois are called Wilmington. Call again with the id of one candidate in place of this text.',
    });
    expect(brief(await ask('Wilmington, IL', 'price'))).toBe(
      'one of Wilmington, Greene County, IL, Wilmington, Will County, IL',
    );
  });

  it('each keep the spelling of their own', async () => {
    expect(brief(await ask('Ladue, Missouri'))).toBe(
      'one of La Due, Henry County, MO, Ladue, St Louis County, MO',
    );
    // No other state has one, so the state goes without saying.
    expect(brief(await ask('Ladue'))).toBe(
      'one of La Due, Henry County, MO, Ladue, St Louis County, MO',
    );
  });

  it('are one answer where it is the same for both', async () => {
    expect(await ask('Coaldale, PA')).toMatchObject({
      region: { key: 'PJM' },
      matchedName: 'Coaldale, PA (Bedford or Schuylkill County)',
    });
    // Both in Florida, which has no market.
    expect(await ask('University, FL', 'price')).toMatchObject({
      kind: 'no_market',
      matchedName: 'University, FL (Hillsborough or Orange County)',
      region: { note: 'None of FPC, SEC, TEC, FMPP, and FPL has a market price.' },
    });
  });

  it('are each found again by the text that a choice gives for them', () => {
    const states = new Set(countyRows().map(({ state }) => state));
    const shared = [...states].flatMap((state) => {
      const names = townLines(state).flatMap((line) => line.split('|')[2]?.split(';') ?? []);
      const distinct = new Map(names.map((name) => [compactName(name), name]));
      return [...distinct.values()]
        .map((name) => townsNamed(name, state))
        .filter((towns) => towns.length > 1);
    });
    expect(shared.length).toBeGreaterThan(500);
    const lost = shared.flatMap((towns) =>
      towns
        .map((town) => ({ label: townInCountyLabel(town, towns), town }))
        .filter(({ label, town }) => readTownInCounty(label)?.town !== town)
        .map(({ label }) => label),
    );
    expect(lost).toEqual([]);
  });

  it('are one candidate beside those of other states', async () => {
    const answer = await ask('Coaldale');
    expect(answer).toMatchObject({
      guidance: expect.stringMatching(/^2 states have a town called Coaldale\./),
    });
    expect(brief(answer)).toBe('one of Coaldale, CO, Coaldale, PA');
  });

  it('are a match each in a search', async () => {
    const { matches } = await openPlaces().search('Wilmington, IL');
    expect(matches.map(({ id, matchedName }) => [id, matchedName])).toEqual([
      ['MISO', 'Wilmington, IL (Greene County)'],
      ['PJM', 'Wilmington, IL (Will County)'],
    ]);
  });
});

describe('a town with its county and state', () => {
  it.each([
    ['Wilmington, Will County, IL', 'PJM', 'Wilmington, IL (Will County)'],
    ['Wilmington, Greene County, IL', 'MISO', 'Wilmington, IL (Greene County)'],
    ['wilmington, will co., illinois', 'PJM', 'Wilmington, IL (Will County)'],
    ['City of Wilmington, Will County, Illinois 60481, USA', 'PJM', 'Wilmington, IL (Will County)'],
    ['Ladue, Saint Louis County, MO', 'MISO', 'Ladue, MO (St Louis County)'],
    ['Houma, Terrebonne Parish, Louisiana', 'MISO', 'Houma, LA (Terrebonne Parish)'],
    ['Clinton Township, Macomb County, MI', 'MISO', 'Clinton Township, MI (Macomb County)'],
  ])('%s is in %s', async (text, key, matchedName) => {
    expect(await ask(text)).toMatchObject({ kind: 'region', region: { key }, matchedName });
  });

  it('is the listed city, with a price of its own', async () => {
    expect(brief(await ask('Brooklyn, Kings County, NY', 'price'))).toBe('NYISO:N.Y.C.');
    expect(brief(await ask('Dallas, Dallas County, TX', 'price'))).toBe('ERCOT:LZ_NORTH');
  });

  it('is that county when no town there has the name', async () => {
    // The Mesquite with a government is a suburb of Dallas.
    expect(await ask('Mesquite, Starr County, TX')).toMatchObject({
      region: { key: 'ERCO' },
      matchedName: 'Starr County, TX',
      matchedOn: 'county',
    });
    expect(await ask('Zzyzx Junction, DeKalb County, IL')).toMatchObject({
      region: { key: 'PJM' },
      matchedName: 'DeKalb County, IL',
    });
  });

  it('is found in a search, with its county after it', async () => {
    const { matches } = await openPlaces().search('Wilmington, Will County, IL');
    expect(matches.map(({ id, matchedName }) => [id, matchedName])).toEqual([
      ['PJM', 'Wilmington, IL (Will County)'],
      ['PJM', 'Will County, IL'],
    ]);
  });
});

describe('a town without its state', () => {
  it('is a choice between the states that have it', async () => {
    expect(await ask('Akron')).toMatchObject({
      kind: 'ambiguous',
      total: 8,
      candidates: expect.arrayContaining([
        { id: 'Akron, OH', name: 'Akron, OH', type: 'region', market: 'PJM' },
      ]),
      guidance: expect.stringContaining('8 states have a town called Akron. Add the state'),
    });
    expect(brief(await ask('PJM:Akron'))).toBe('one of Akron, OH, Akron, PA');
  });

  it('is there for every state that a bundled city says has one', () => {
    const missing = CITIES.flatMap(({ city, sameNameIn }) =>
      sameNameIn
        .filter((state) => townsNamed(city, state).length === 0)
        .map((state) => `${city}, ${state}`),
    );
    expect(missing).toEqual([]);
  });
});

describe('a place whose utility reports another authority than its own', () => {
  it.each([
    // Duke Energy Progress has two areas, and reports the eastern one for both.
    ['Asheville, NC', 'region CPLW'],
    ['Asheville', 'region CPLW'],
    ['Burnsville, NC', 'region CPLW'],
    ['Hendersonville, NC', 'one of CPLW, DUK'],
    ['Rutherford County, NC', 'one of CPLW, DUK'],
    ['Raleigh, NC', 'region CPLE'],
    ['Goldsboro, NC', 'region CPLE'],
    // Liberty reports California's grid operator, and buys all its power from NV Energy.
    ['South Lake Tahoe, CA', 'region NEVP'],
    ['Lake Tahoe', 'region NEVP'],
    ['Markleeville, CA', 'one of CISO, NEVP'],
    ['El Dorado County, CA', 'one of CISO, NEVP'],
    ['Liberty Utilities', 'one of NEVP, ISNE'],
    // Montana-Dakota is in MISO in both Dakotas, and in Montana.
    ['Sidney, MT', 'one of MISO, SWPP, SWPW'],
    ['Montana-Dakota Utilities', 'one of MISO, SWPW'],
  ])('%s is %s', async (text, expected) => {
    expect(brief(await ask(text))).toBe(expected);
  });

  it('has the price of its own area, or none', async () => {
    expect(brief(await ask('South Lake Tahoe, CA', 'price'))).toBe('CAISO:ELAP_NEVP-APND');
    expect(await ask('Asheville, NC', 'price')).toMatchObject({
      kind: 'no_market',
      region: { key: 'CPLW' },
    });
  });
});

describe('northern Maine, on New Brunswick’s system', () => {
  it.each([
    ['Presque Isle, ME', 'Aroostook County, ME is'],
    ['Caribou, Maine', 'Aroostook County, ME is'],
    ['Fort Kent, ME', 'Aroostook County, ME is'],
    ['Aroostook County, ME', 'Aroostook County, ME is'],
    ['Houlton Water Company', 'Houlton Water Company is'],
    ['Eastern Maine Electric Coop', 'Eastern Maine Electric Coop is'],
  ])('has no figure, and says why: %s', async (text, subject) => {
    for (const want of ['region', 'price'] as const) {
      expect(await openPlaces().resolve(text, want)).toEqual({
        kind: 'not_found',
        why: 'not_covered',
        guidance: `${subject} on New Brunswick's system, which isn't covered.`,
      });
    }
  });

  it('is only part of the counties below it, and none of the coast', async () => {
    expect(await ask('Calais, ME')).toMatchObject({
      region: {
        key: 'ISNE:4001',
        note: "Part of Washington County, ME is on New Brunswick's system, which isn't covered: customers there of Eastern Maine Electric Coop.",
      },
    });
    const { region } = (await ask('Bar Harbor, ME')) as { region?: { key: string; note?: string } };
    expect(region).toMatchObject({ key: 'ISNE:4001' });
    expect(region?.note).toBeUndefined();
  });
});

describe('a utility', () => {
  it.each([
    ['Oncor Electric Delivery', 'ERCO'],
    ['Eversource', 'ISNE'],
    ['NYSEG', 'NYIS'],
    ['Pedernales Electric', 'ERCO'],
    ['Rappahannock Electric', 'PJM'],
  ])('%s is in %s', async (text, key) => {
    expect(await ask(text)).toMatchObject({
      kind: 'region',
      region: { key },
      matchedOn: 'utility',
    });
  });

  it.each([
    ['SoCal Edison', 'region CISO:SCE'],
    ['LIPA', 'region NYIS:ZONK'],
    ['PSEG Long Island', 'region NYIS:ZONK'],
    ['Mon Power', 'region PJM:AP'],
    ['Monongahela Power', 'region PJM:AP'],
    ['Westar', 'region SWPP:WR'],
    ['TNMP', 'region ERCO'],
    ['Oncor', 'region ERCO'],
    ['AEP Ohio', 'region PJM:AEP'],
    ['AEP Texas', 'region ERCO'],
    ['Cal ISO', 'region CISO'],
    ['Cal-ISO', 'region CISO'],
  ])('goes by its everyday name: %s is %s', async (text, expected) => {
    expect(brief(await ask(text))).toBe(expected);
  });

  it('is one candidate for each authority it is in, and beside towns of its name', async () => {
    expect(brief(await ask('National Grid'))).toBe('one of ISNE, NYIS');
    expect(brief(await ask('CenterPoint'))).toMatch(/^one of ERCO, Center Point, AL, /);
    // `Village of Akron` is no other meaning of Akron.
    expect(brief(await ask('Akron'))).not.toContain('NYIS');
  });

  it('is not what South Carolina’s has to itself', async () => {
    expect(brief(await ask('Dominion'))).toBe('one of DOM, SCEG');
  });

  it('needs a word of its own', async () => {
    expect(await ask('Municipal Electric Utility Co')).toMatchObject({ why: 'no_match' });
  });
});

describe('a search with a state', () => {
  it('has only the locations of markets that serve the state', async () => {
    const lists = new Map<OperatorId, string>([
      ['ISO-NE', 'UN.LINCOLN 34.5'],
      ['SPP', 'NPPD.LINCOLN.LD'],
    ]);
    const operators = new Map(
      [...lists].map(([id, node]): [OperatorId, OperatorModule] => [
        id,
        {
          id,
          timeZone: 'UTC',
          coverage: () => undefined,
          locations: async () => [
            { id: node, name: node, type: 'node', market: id, marketTypes: ['real_time'] },
          ],
          prices: async () => new Map(),
        },
      ]),
    );
    const search = async (text: string) => {
      const { call } = startCall();
      const { matches } = await createPlaceResolver({ operators }).search(text, {}, call);
      return matches.filter(({ type }) => type === 'node').map(({ name }) => name);
    };
    expect(await search('Lincoln, NE')).toEqual(['NPPD.LINCOLN.LD']);
    expect(await search('Lincoln, NH')).toEqual(['UN.LINCOLN 34.5']);
    expect(await search('Lincoln')).toEqual(['UN.LINCOLN 34.5', 'NPPD.LINCOLN.LD']);
  });
});

describe('a market in front without a colon', () => {
  it.each([
    ['ERCOT Houston', 'ERCOT:LZ_HOUSTON'],
    ['NYISO Zone J', 'NYISO:N.Y.C.'],
    ['ISO NE Boston', 'ISO-NE:.Z.NEMASSBOST'],
  ])('%s is %s', async (text, point) => {
    expect(brief(await ask(text, 'price'))).toBe(point);
  });
});

describe('an id in two lists', () => {
  it('is never picked for the caller, a border beside a node included', async () => {
    // Manitoba Hydro is a border point to MISO and a plain location to SPP.
    const listing = (id: OperatorId, type: LocationType): [OperatorId, OperatorModule] => [
      id,
      {
        id,
        timeZone: 'UTC',
        coverage: () => undefined,
        locations: async () => [
          { id: 'MHEB', name: 'MHEB', type, market: id, marketTypes: ['real_time'] },
        ],
        prices: async () => new Map(),
      },
    ];
    const operators = new Map([listing('MISO', 'interface'), listing('SPP', 'node')]);
    const { call } = startCall();
    const answer = await createPlaceResolver({ operators }).resolve('MHEB', 'price', call);
    expect(brief(answer)).toBe('one of MISO:MHEB, SPP:MHEB');
  });
});
