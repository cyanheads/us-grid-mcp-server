/**
 * @fileoverview Towns that aren't among the bundled cities, by the counties the Census Bureau puts
 * them in, and utilities by the names on a bill. The authorities are those of Form EIA-861.
 * @module tests/services/places/towns
 */

import { describe, expect, it } from 'vitest';
import type { LocationType, OperatorId, OperatorModule } from '@/services/grid/types.js';
import { townsNamed } from '@/services/places/bundled-places.js';
import { CITIES } from '@/services/places/data/cities.data.js';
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

  it('is not the township of its name in another county', async () => {
    const guidance = async (text: string) => {
      const answer = await ask(text);
      return answer.kind === 'ambiguous' ? answer.guidance : brief(answer);
    };
    expect(await guidance('Clinton, MI')).toContain('Clinton, MI is in Lenawee County');
    expect(await guidance('Clinton Township, MI')).toContain(
      'Clinton Township, MI is in Lenawee, Macomb, and Oscoda Counties',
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

describe('a utility', () => {
  it.each([
    ['Con Edison', 'NYIS'],
    ['ConEd', 'NYIS'],
    ['Entergy', 'MISO'],
    ['Oncor Electric Delivery', 'ERCO'],
    ['DTE Energy', 'MISO'],
    ['Eversource', 'ISNE'],
    ['We Energies', 'MISO'],
    ['Ameren', 'MISO'],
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
    ['CMP', 'region ISNE'],
    ['AEP Ohio', 'region PJM:AEP'],
    ['AEP Texas', 'region ERCO'],
    ['Ameren Missouri', 'region MISO'],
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
