/**
 * @fileoverview Names as people type them and paste them: case, spacing, the quotes and dashes of a
 * word processor, both forms of an accent, `Saint` and `Co.`, and a state or a country at the end.
 * Each has to find what the plain name finds.
 * @module tests/services/places/typed-names
 */

import { describe, expect, it } from 'vitest';
import { CITIES } from '@/services/places/data/cities.data.js';
import { countyRows } from '@/services/places/data/counties.data.js';
import { normalizeName } from '@/services/places/normalize.js';
import { restoreClockAfterEach } from '../../helpers/clock.js';
import { brief, openPlaces, type Places, type Want } from '../../helpers/places.js';

restoreClockAfterEach();

/** The two forms of an accented letter: one character, or a letter and a combining mark. */
const composed = (text: string) => text.normalize('NFC');
const decomposed = (text: string) => text.normalize('NFD');

describe('the form names are compared in', () => {
  it.each([
    ['St. Louis', 'st louis'],
    ['Saint Louis', 'st louis'],
    ['ST  LOUIS', 'st louis'],
    ["Coeur d'Alene", 'coeur dalene'],
    ['Coeur d’Alene', 'coeur dalene'],
    ['Coeur d´Alene', 'coeur dalene'],
    ['Coeur d`Alene', 'coeur dalene'],
    ['Winston-Salem', 'winston salem'],
    ['Winston–Salem', 'winston salem'],
    ['Winston\u2011Salem', 'winston salem'],
    [composed('Doña Ana'), 'dona ana'],
    [decomposed('Doña Ana'), 'dona ana'],
    ['Dona Ana', 'dona ana'],
    ['N.Y.C.', 'nyc'],
    ['zone-j', 'zone j'],
    ['PG&E', 'pg and e'],
    ['Sault Ste. Marie', 'sault ste marie'],
    ['Sainte Genevieve', 'ste genevieve'],
    ['Fort Worth', 'ft worth'],
    ['Mount Vernon', 'mt vernon'],
    ['\u00a0New\u00a0York\u200b ', 'new york'],
    ['Ｈｏｕｓｔｏｎ', 'houston'],
    ['—', ''],
  ])('of %j is %j', (text, form) => {
    expect(normalizeName(text)).toBe(form);
  });
});

/** Checks each spelling against what the plain name gives, which has to be an answer. */
async function expectSame(places: Places, plain: string, spellings: readonly string[]) {
  const found: Record<string, string> = {};
  const wanted: Record<string, string> = {};
  for (const want of ['price', 'region'] satisfies Want[]) {
    const answer = brief(await places.resolve(plain, want));
    expect(answer).not.toMatch(/^not_found/);
    for (const spelling of spellings) {
      wanted[`${want} ${spelling}`] = answer;
      found[`${want} ${spelling}`] = brief(await places.resolve(spelling, want));
    }
  }
  expect(found).toEqual(wanted);
  expect(places.asked()).toEqual([]);
}

describe('a name typed another way', () => {
  it.each<[plain: string, spellings: string[]]>([
    ['Houston, TX', ['houston', 'HOUSTON', ' Houston ', 'Houston\n', '“Houston”', 'Houston.']],
    [
      'Houston, TX',
      [
        ...['Houston TX', 'Houston,TX', 'houston tx', 'Houston, Tx.', 'Houston, T.X.'],
        ...['Houston, Texas', 'Houston Texas', 'Houston (TX)', 'Houston - Texas', 'Houston/TX'],
      ],
    ],
    [
      'Houston, TX',
      [
        ...['Houston, TX, USA', 'Houston TX USA', 'Houston, Texas, USA', 'Houston, TX, US'],
        ...['Houston, TX, U.S.', 'Houston, U.S.A.', 'Houston, Texas, United States'],
        ...['Houston, Texas, United States of America', 'Houston, USA', 'Houston USA'],
      ],
    ],
    [
      'St. Louis, MO',
      ['St Louis', 'Saint Louis', 'ST. LOUIS', 'St.Louis', 'saint louis, missouri'],
    ],
    ['St. Paul, MN', ['Saint Paul', 'St Paul Minnesota', 'st.paul,mn']],
    ['Port St. Lucie, FL', ['Port Saint Lucie', 'port st lucie florida']],
    ['Fort Worth, TX', ['Ft. Worth', 'Ft Worth', 'FT WORTH, TEXAS']],
    ['Mount Vernon, NY', ['Mt. Vernon', 'Mt Vernon, New York']],
    [
      'Winston-Salem, NC',
      [
        'Winston Salem',
        'Winston–Salem',
        'Winston—Salem',
        'Winston\u2011Salem, NC',
        'Winston−Salem',
      ],
    ],
    ['Wilkes-Barre, PA', ['Wilkes Barre', 'Wilkes–Barre, Pennsylvania', 'WilkesBarre']],
    ['San Jose, CA', [composed('San José'), decomposed('San José'), 'San José, California']],
    [
      'New York, NY',
      ['NYC', 'N.Y.C.', 'New York City', 'New York City, NY', 'new york, new york', 'Manhattan'],
    ],
    [
      'Washington, DC',
      ['Washington DC', 'Washington D.C.', 'Washington, D.C.', 'washington, d.c.'],
    ],
    [
      'Dona Ana County, NM',
      [
        ...[composed('Doña Ana County, NM'), decomposed('Doña Ana County, NM')],
        ...[composed('DOÑA ANA, New Mexico'), 'Dona Ana Co., NM', 'Dona Ana Co NM'],
      ],
    ],
    [
      'Cook County, IL',
      [
        ...[
          'Cook County IL',
          'cook county, illinois',
          'Cook Co., IL',
          'Cook Co. IL',
          'Cook Co, IL',
        ],
        ...['COOK CO IL', 'Cook Co., Illinois', 'Cook County, Illinois, USA', 'Cook, IL'],
      ],
    ],
    [
      "Prince George's County, MD",
      ['Prince George’s County, MD', 'Prince Georges County MD', 'Prince George`s Co., Maryland'],
    ],
    ["O'Brien County, IA", ['O’Brien County, IA', 'OBrien Co. IA', 'O Brien County, Iowa']],
    ['LaSalle County, IL', ['La Salle County, IL', 'La Salle Co., IL', 'LASALLE CO IL']],
    ['St. Clair County, MO', ['Saint Clair County, MO', 'St Clair Co., Missouri']],
    ['Orleans Parish, LA', ['Orleans, LA', 'orleans parish louisiana', 'Orleans Parish']],
    ['SP15', ['SP-15', 'sp 15', 'SP–15', 'sp15 hub', 'SP15 Hub']],
    ['TH_SP15_GEN-APND', ['th_sp15_gen-apnd', ' TH_SP15_GEN–APND ', 'TH_SP15_GEN\u2011APND']],
    ['HB_HOUSTON', ['hb_houston', 'HB_HOUSTON ', 'Hb_Houston', 'HB HOUSTON', 'HB-HOUSTON']],
    ['Zone J', ['zone j', 'zone-j', 'ZONE J', 'ZoneJ']],
    ['PG&E', ['pg&e', 'PG and E', 'P.G.&E.', 'Pacific Gas & Electric', 'pacific gas and electric']],
    ['ComEd', ['COMED', 'comed', 'Com-Ed', 'Commonwealth Edison']],
    ['ISO-NE', ['iso ne', 'ISONE', 'iso-ne', 'ISO–NE', 'New England']],
    ['PJM:CE', ['pjm:ce', 'PJM: CE', ' PJM : CE ', 'PJM：CE']],
    ['NYISO:WEST', ['nyiso:west', 'NYISO: West', 'Zone A', 'zone a']],
    ['Texas', ['TX', 'texas', 'Tx.', 'Texas State', 'Texas, USA', 'US-TX']],
    ['New Hampshire', ['NH', 'N.H.', 'new  hampshire', 'New Hampshire, United States']],
  ])('%s', async (plain, spellings) => {
    await expectSame(openPlaces(), plain, spellings);
  });
});

/** The spellings that don't give their plain name's region, over many names. */
async function wrongOnes(
  rows: readonly { plain: string; spellings: readonly string[] }[],
): Promise<string[]> {
  const places = openPlaces();
  const answers = async (texts: readonly string[]) =>
    (await places.resolveAll(texts, 'region')).map(brief);
  const plain = await answers(rows.map((row) => row.plain));
  const typed = await answers(rows.flatMap(({ spellings }) => spellings));
  expect(places.asked()).toEqual([]);
  return rows.flatMap((row, index) => {
    const answer = plain[index] ?? '';
    const others = typed.splice(0, row.spellings.length);
    return [
      ...(answer.startsWith('not_found') ? [`${row.plain}: ${answer}`] : []),
      ...row.spellings.flatMap((spelling, at) =>
        others[at] === answer ? [] : [`${spelling}: ${others[at]}, not ${answer}`],
      ),
    ];
  });
}

/** State names spelled out, from the Census Bureau's list. */
const STATES = Object.fromEntries(
  'AL Alabama,AR Arkansas,AZ Arizona,CA California,CO Colorado,CT Connecticut,DC District of Columbia,DE Delaware,FL Florida,GA Georgia,IA Iowa,ID Idaho,IL Illinois,IN Indiana,KS Kansas,KY Kentucky,LA Louisiana,MA Massachusetts,MD Maryland,ME Maine,MI Michigan,MN Minnesota,MO Missouri,MS Mississippi,MT Montana,NC North Carolina,ND North Dakota,NE Nebraska,NH New Hampshire,NJ New Jersey,NM New Mexico,NV Nevada,NY New York,OH Ohio,OK Oklahoma,OR Oregon,PA Pennsylvania,RI Rhode Island,SC South Carolina,SD South Dakota,TN Tennessee,TX Texas,UT Utah,VA Virginia,VT Vermont,WA Washington,WI Wisconsin,WV West Virginia,WY Wyoming'
    .split(',')
    .map((entry) => [entry.slice(0, 2), entry.slice(3)]),
);

describe('every city', () => {
  it('is found with its state in any form', async () => {
    const wrong = await wrongOnes(
      CITIES.map(({ city, state }) => ({
        plain: `${city}, ${state}`,
        spellings: [
          `${city} ${state}`,
          `${city.toUpperCase()},${state}`,
          `${city.toLowerCase()}, ${state.toLowerCase()}`,
          `  ${city.replaceAll(' ', '\u00a0 ')} ,  ${STATES[state]} `,
          `${city} ${STATES[state]?.toUpperCase()}`,
          `${city.replaceAll('-', '–').replace('St.', 'Saint')}, ${state}, USA`,
          `${city.replaceAll('.', '')} ${STATES[state]} United States`,
        ],
      })),
    );
    expect(wrong).toEqual([]);
  });
});

describe('every state', () => {
  it('is found as a state, however it is called one', async () => {
    const wrong = await wrongOnes(
      Object.values(STATES)
        .filter((name) => name !== 'District of Columbia')
        .map((name) => ({
          plain: `${name} State`,
          spellings: [
            `State of ${name}`,
            `the state of ${name.toUpperCase()}`,
            `Commonwealth of ${name}`,
          ],
        })),
    );
    expect(wrong).toEqual([]);
  });
});

describe('every county', () => {
  it('is found with its state in any form', async () => {
    const wrong = await wrongOnes(
      countyRows()
        // The District has no counties, a city outside any county isn't called one, and Aroostook is
        // on another country's system.
        .filter(
          ({ county, state }) => state !== 'DC' && !/ City$/.test(county) && county !== 'Aroostook',
        )
        .map(({ county, state }) => {
          const word = state === 'LA' ? 'Parish' : 'County';
          return {
            plain: `${county} ${word}, ${state}`,
            spellings: [
              `${county.toUpperCase()} ${word.toUpperCase()} ${state}`,
              `${county.replaceAll("'", '’')} ${word}, ${STATES[state]}`,
              ...(state === 'LA' ? [] : [`${county} Co., ${state}`, `${county} co ${state}`]),
              `${county.replace(/^St\. /, 'Saint ')} ${word}, ${STATES[state]}, USA`,
            ],
          };
        }),
    );
    expect(wrong).toEqual([]);
    // Some 15,000 names take real time on a busy machine.
  }, 30_000);
});
