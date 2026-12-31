/**
 * @fileoverview Every row of the bundled place tables, asked for by every name it has, and the tables
 * against each other. The rows say what each name means; the resolver has to agree, for all of them.
 * PJM has a key here, so that its points answer too.
 * @module tests/services/places/bundled-places
 */

import { describe, expect, it } from 'vitest';
import { AMBIGUOUS_NAMES } from '@/services/places/data/ambiguous-names.data.js';
import { CITIES } from '@/services/places/data/cities.data.js';
import { countyRows } from '@/services/places/data/counties.data.js';
import { NAMED_AREAS } from '@/services/places/data/named-areas.data.js';
import { REGIONS } from '@/services/places/data/regions.data.js';
import { SUB_REGIONS } from '@/services/places/data/sub-regions.data.js';
import { TRADING_POINTS } from '@/services/places/data/trading-points.data.js';
import { compactName } from '@/services/places/normalize.js';
import type { Candidate, CountyRow, Resolution } from '@/services/places/types.js';
import { restoreClockAfterEach } from '../../helpers/clock.js';
import { brief, openPlaces, type Want } from '../../helpers/places.js';

restoreClockAfterEach();

/** Answers from the tables alone, in the order of the texts. */
async function answers(texts: readonly string[], want: Want): Promise<Resolution[]> {
  const places = openPlaces({ pjmApiKey: 'TEST-KEY' });
  const found = await places.resolveAll(texts, want);
  expect(places.asked()).toEqual([]);
  return found;
}

/** The checks that fail, as `text: answer, not expected`. */
async function wrongOnes(
  rows: readonly (readonly [text: string, expected: string])[],
  want: Want,
  read: (answer: Resolution) => string = brief,
): Promise<string[]> {
  const found = await answers(
    rows.map(([text]) => text),
    want,
  );
  return rows.flatMap(([text, expected], index) => {
    const answer = found[index];
    const got = answer ? read(answer) : 'nothing';
    return got === expected ? [] : [`${text}: ${got}, not ${expected}`];
  });
}

/** A price for the others is only in an operator's own list, and none is loaded here. */
const PRICED_AREAS = NAMED_AREAS.filter(({ price }) => price.length > 0);

const ambiguousKeys = new Set(AMBIGUOUS_NAMES.map(({ text }) => compactName(text)));
const isAmbiguous = (text: string) => ambiguousKeys.has(compactName(text));

const keyOf = (authority: string, subRegion?: string) =>
  subRegion === undefined ? authority : `${authority}:${subRegion}`;

/** A county row as a person writes it. */
const labelOf = ({ county, state }: CountyRow): string => {
  if (state === 'DC') return county;
  // `Norfolk City` is outside any county. `James City` and `Charles City` are counties.
  if (/ City$/.test(county) && !/^(James|Charles) City$/.test(county)) return `${county}, ${state}`;
  return `${county} ${state === 'LA' ? 'Parish' : 'County'}, ${state}`;
};

/** What a caller is offered of some candidates: those with a price, or the first when none has one. */
function onlyPriced(answers: readonly string[]): string[] {
  const priced = answers.filter((answer) => !answer.startsWith('no_market'));
  return priced.length > 0 ? priced : answers.slice(0, 1);
}

describe('every name of', () => {
  it('resolves all eleven New York sub-region labels to their load and price zones', async () => {
    const zones = SUB_REGIONS.filter(({ authority }) => authority === 'NYIS');
    expect(zones).toHaveLength(11);
    const names = zones.map(({ name }) => name);
    expect((await answers(names, 'region')).map(brief)).toEqual(
      zones.map(({ id }) => `region NYIS:${id}`),
    );
    expect((await answers(names, 'price')).map(brief)).toEqual(
      [
        'WEST',
        'GENESE',
        'CENTRL',
        'NORTH',
        'MHK VL',
        'CAPITL',
        'HUD VL',
        'MILLWD',
        'DUNWOD',
        'N.Y.C.',
        'LONGIL',
      ].map((id) => `NYISO:${id}`),
    );
  });

  it('a trading point finds it', async () => {
    const rows = TRADING_POINTS.filter(({ type }) => type !== 'interface').flatMap((point) =>
      [point.id, point.name, ...point.aliases]
        .filter((text) => !isAmbiguous(text) || text === 'TEXAS.HUB')
        .map((text) => [text, `${point.market}:${point.id}`] as const),
    );
    expect(rows.length).toBeGreaterThan(200);
    expect(await wrongOnes(rows, 'price')).toEqual([]);
  });

  it('a trading point finds it behind its market, borders included', async () => {
    const rows = TRADING_POINTS.map(
      ({ id, market }) => [`${market}:${id}`, `${market}:${id}`] as const,
    );
    expect(await wrongOnes(rows, 'price')).toEqual([]);
  });

  it('a region finds it', async () => {
    const rows = REGIONS.flatMap((region) =>
      [region.id, region.name, `EIA:${region.id}`, ...region.aliases, ...(region.utilities ?? [])]
        .filter((text) => !isAmbiguous(text))
        .map((text) => [text, `region ${region.id}`] as const),
    );
    expect(await wrongOnes(rows, 'region')).toEqual([]);
  });

  it('a sub-region finds it', async () => {
    const rows = SUB_REGIONS.flatMap(({ aliases, authority, id }) =>
      [`${authority}:${id}`, `EIA:${authority}:${id}`, ...aliases]
        .filter((text) => !isAmbiguous(text))
        .map((text) => [text, `region ${authority}:${id}`] as const),
    );
    expect(await wrongOnes(rows, 'region')).toEqual([]);
  });

  it('an ambiguous name gives all of its candidates, for a price those that have one', async () => {
    for (const want of ['price', 'region'] satisfies Want[]) {
      const found = await answers(
        AMBIGUOUS_NAMES.map(({ text }) => text),
        want,
      );
      for (const [index, row] of AMBIGUOUS_NAMES.entries()) {
        const answer = found[index];
        // An answer without candidates speaks for itself: none of them has a price.
        const ids =
          answer?.kind === 'ambiguous'
            ? answer.candidates.map(({ id }) => id)
            : row[want].slice(0, 1);
        // `PJM:DOM` in the table can come back as `DOM`, so both are compared by what they give.
        const [offered, listed] = [await answers(ids, want), await answers(row[want], want)];
        expect([row.text, ...offered.map(brief)]).toEqual([
          row.text,
          ...onlyPriced(listed.map(brief)),
        ]);
      }
    }
  });
});

describe('every named area', () => {
  /** A text for each name, plain and with each of its states. */
  const texts = PRICED_AREAS.flatMap((row) =>
    row.names.map((name) => ({ name, row, states: row.states ?? [] })),
  );

  it('offers its own candidates, by each of its names', async () => {
    for (const want of ['price', 'region'] satisfies Want[]) {
      const found = await answers(
        texts.map(({ name }) => `the ${name}`),
        want,
      );
      const offered = found.map((answer) =>
        answer.kind === 'ambiguous' ? answer.candidates.map(({ id }) => id) : [],
      );
      // `PJM:DOM` in the table can come back as `DOM`, so both are compared by what they give.
      const ids = [...new Set([...offered.flat(), ...texts.flatMap(({ row }) => row[want])])];
      const alone = await answers(ids, want);
      const given = new Map(ids.map((id, index) => [id, alone[index]] as const));
      const readAll = (of: readonly string[]) =>
        of.map((id) => given.get(id)).map((answer) => (answer ? brief(answer) : 'nothing'));
      const wrong = texts.flatMap(({ name, row }, index) => {
        const answer = found[index];
        const listed = readAll(row[want]);
        const aggregate = new Map([
          ['Northwest', 'NW'],
          ['Southwest', 'SW'],
          ['Southeast', 'SE'],
          ['Carolinas', 'CAR'],
          ['Midwest', 'MIDW'],
        ]).get(name);
        if (want === 'region' && aggregate) listed.unshift(`region EIA:${aggregate}`);
        const got =
          answer?.kind === 'ambiguous' ? readAll(offered[index] ?? []) : [answer && brief(answer)];
        return got.join() === onlyPriced(listed).join()
          ? []
          : [`${name}: ${answer && brief(answer)}`];
      });
      expect(wrong).toEqual([]);
    }
  });

  it('is found with its state in any form', async () => {
    const rows = texts.flatMap(({ name, states }) =>
      states.flatMap((state) =>
        [`${name}, ${state}`, `${name} ${state}`].map((text) => ({ name, text })),
      ),
    );
    expect(rows.length).toBeGreaterThan(80);
    const plain = await answers(
      rows.map(({ name }) => name),
      'region',
    );
    const withState = await answers(
      rows.map(({ text }) => text),
      'region',
    );
    const wrong = rows.flatMap(({ text }, index) => {
      const [bare, full] = [plain[index], withState[index]];
      return bare && full && brief(bare) === brief(full) ? [] : [`${text}: ${full && brief(full)}`];
    });
    // A town of that name in that state comes first.
    expect(wrong).toEqual([]);
  });

  it('lists ids that each mean one place, with nothing twice', async () => {
    const twice = NAMED_AREAS.flatMap(({ names, price, region }) =>
      [price, region].some((ids) => new Set(ids).size !== ids.length) || region.length === 0
        ? [names[0]]
        : [],
    );
    expect(twice).toEqual([]);
    const unpriced = NAMED_AREAS.filter(({ price }) => price.length === 0);
    expect(unpriced.map(({ names }) => names[0])).toEqual(['Mid-Columbia']);
    const regions = [...new Set(NAMED_AREAS.flatMap(({ region }) => region))];
    const areas = await wrongOnes(
      regions.map((id) => [id, `region ${id.replace('EIA:', '')}`] as const),
      'region',
    );
    expect(areas).toEqual([]);
    const points = [...new Set(NAMED_AREAS.flatMap(({ price }) => price))];
    const kinds = await wrongOnes(
      points.map((id) => [id, 'one place'] as const),
      'price',
      (answer) => (['no_market', 'point'].includes(answer.kind) ? 'one place' : brief(answer)),
    );
    expect(kinds).toEqual([]);
  });

  it('leaves out authorities that only generate, and those that have retired', () => {
    const idle = new Set(
      REGIONS.filter(({ note = '' }) => /^Retired|Generation only/.test(note)).map(({ id }) => id),
    );
    expect(NAMED_AREAS.flatMap(({ region }) => region).filter((id) => idle.has(id))).toEqual([]);
  });
});

describe('every city', () => {
  /** What an area gives for a price when no zone of it is known to hold the city. */
  const OWN_HUBS: Record<string, string> = {
    AR: 'ARKANSAS.HUB',
    IL: 'ILLINOIS.HUB',
    IN: 'INDIANA.HUB',
    LA: 'LOUISIANA.HUB',
    MI: 'MICHIGAN.HUB',
    MN: 'MINN.HUB',
    MS: 'MS.HUB',
    TX: 'TEXAS.HUB',
  };
  const misoHubs = (state: string) => {
    const own = OWN_HUBS[state];
    const others = Object.values(OWN_HUBS).filter((id) => id !== own);
    return `one of ${[...(own ? [own] : []), ...others].join(', ')}`;
  };
  const WITHOUT_ZONE: Record<string, string> = {
    CISO: 'one of TH_NP15_GEN-APND, TH_SP15_GEN-APND, TH_ZP26_GEN-APND',
    SWPP: 'one of SPPNORTH_HUB, SPPSOUTH_HUB',
    SWPW: 'SPP:SWPW_HUB',
  };
  const texts = CITIES.map((row) => ({
    row,
    names: [row.city, ...row.aliases].map((name) => `${name}, ${row.state}`),
  }));

  it('is priced at the point its row records', async () => {
    expect(CITIES).toHaveLength(307);
    const rows = texts.flatMap(({ names, row: { candidates, state } }) => {
      const [only] = candidates;
      const marketOf = (id: string | undefined) =>
        TRADING_POINTS.find((point) => point.id === id)?.market;
      let expected = `one of ${candidates.map(({ pointId }) => pointId).join(', ')}`;
      if (candidates.every(({ pointId }) => pointId === undefined)) {
        expected =
          candidates.length > 1
            ? `one of ${candidates.map(({ authority, subRegion }) => keyOf(authority, subRegion)).join(', ')}`
            : only?.authority === 'MISO'
              ? misoHubs(state)
              : (WITHOUT_ZONE[only?.authority ?? ''] ??
                `no_market ${keyOf(only?.authority ?? '', only?.subRegion)}`);
      } else if (candidates.length === 1) {
        expected = `${marketOf(only?.pointId)}:${only?.pointId}`;
      }
      return names.map((name) => [name, expected] as const);
    });
    expect(await wrongOnes(rows, 'price')).toEqual([]);
  });

  it('is in the region its row records', async () => {
    const rows = texts.flatMap(({ names, row: { candidates } }) => {
      const keys = [
        ...new Set(candidates.map(({ authority, subRegion }) => keyOf(authority, subRegion))),
      ];
      const expected = candidates.length === 1 ? `region ${keys[0]}` : `one of ${keys.join(', ')}`;
      return names.map((name) => [name, expected] as const);
    });
    expect(await wrongOnes(rows, 'region')).toEqual([]);
  });

  it('is in a county one of its utilities serves', () => {
    // A city in the table of Virginia's independent cities has a row of its own among the counties.
    const byName = new Map(countyRows().map((row) => [`${row.county}|${row.state}`, row]));
    const wrong = CITIES.flatMap(({ candidates, city, state }) => {
      const own = byName.get(`${city} City|${state}`);
      if (!own) return [];
      const served = own.authorities.map(({ authority }) => authority);
      return candidates.every(({ authority }) => served.includes(authority)) ? [] : [city];
    });
    expect(wrong).toEqual([]);
  });
});

describe('every county', () => {
  const rows = countyRows();
  const covered = (row: CountyRow) =>
    row.authorities.map(({ authority }) => authority).filter((code) => code !== 'NBSO');

  it('gives the authorities its row records', async () => {
    expect(rows).toHaveLength(3_106);
    const zones: Record<string, string> = {
      ME: 'ISNE:4001',
      NH: 'ISNE:4002',
      VT: 'ISNE:4003',
      CT: 'ISNE:4004',
      RI: 'ISNE:4005',
    };
    const texts = rows.map((row): [string, string] => {
      const codes = covered(row).map((code) => (code === 'SC' ? 'EIA:SC' : code));
      return [
        labelOf(row),
        // Aroostook alone is wholly on New Brunswick's system.
        codes.length === 0
          ? 'not_found not_covered'
          : codes.length === 1
            ? `region ${zones[row.state] ?? codes[0]}`
            : `one of ${codes.join(', ')}`,
      ];
    });
    expect(await wrongOnes(texts, 'region')).toEqual([]);
  });

  it('with a name in several states gives all of them, and each works as typed back', async () => {
    const counties = rows.filter((row) => / (County|Parish), /.test(labelOf(row)));
    const shared = [...Map.groupBy(counties, (row) => compactName(row.county))]
      .map(([, group]) => group)
      .filter((group) => group.length > 1);
    expect(shared.length).toBeGreaterThan(400);
    const texts = shared.flatMap((group): [string, string][] => {
      // Louisiana's go by the other word.
      const own = group.filter(({ state }) => state !== 'LA');
      const [first] = own;
      if (!first || own.length < 2) return [];
      return [[`${first.county} County`, `one of ${own.map(labelOf).join(', ')}`]];
    });
    expect(await wrongOnes(texts, 'region')).toEqual([]);
    const labels = shared.flatMap((group) => group.map(labelOf));
    const matched = await wrongOnes(
      labels.map((label) => [label, label] as const),
      'region',
      (answer) => {
        if ('matchedName' in answer) return answer.matchedName;
        // One county, and several authorities in it.
        const [, label] = /^Several authorities serve (.*?)\. /.exec(
          answer.kind === 'ambiguous' ? answer.guidance : '',
        ) ?? [undefined, brief(answer)];
        return label ?? '';
      },
    );
    expect(matched).toEqual([]);
  });
});

describe('an id beside others', () => {
  it('works as typed back, and is the same place', async () => {
    const texts = [
      ...AMBIGUOUS_NAMES.map(({ text }) => text),
      ...PRICED_AREAS.flatMap(({ names }) => names),
      ...TRADING_POINTS.filter(({ type }) => type !== 'interface').flatMap(
        ({ aliases, id, name }) => [id, name, ...aliases],
      ),
      ...REGIONS.flatMap(({ aliases, id, name, utilities = [] }) => [
        id,
        name,
        ...aliases,
        ...utilities,
      ]),
      ...CITIES.flatMap(({ city, state }) => [city, `${city}, ${state}`]),
      ...countyRows().map(labelOf),
      ...new Set(countyRows().map(({ state }) => state)),
    ];
    const offered = new Map<string, Candidate>();
    for (const want of ['price', 'region'] satisfies Want[]) {
      for (const answer of await answers(texts, want)) {
        const beside =
          answer.kind === 'ambiguous'
            ? answer.candidates
            : answer.kind === 'point'
              ? answer.alternates
              : [];
        for (const candidate of beside) offered.set(candidate.id, candidate);
      }
    }
    const candidates = [...offered.values()];
    expect(candidates.length).toBeGreaterThan(150);

    const points = candidates.filter(({ type }) => type !== 'region');
    const priced = await wrongOnes(
      points.map(({ id, market, name }) => [id, `${market} ${name}`] as const),
      'price',
      (answer) =>
        answer.kind === 'point' ? `${answer.point.market} ${answer.point.name}` : brief(answer),
    );
    expect(priced).toEqual([]);

    // A town goes by its name, `Columbus, GA`, and gives the area it is in.
    const towns = candidates.filter(({ id, name }) => id === name);
    expect(towns.length).toBeGreaterThan(30);
    const lost = await wrongOnes(
      towns.map(({ id }) => [id, 'an area'] as const),
      'region',
      (answer) => (answer.kind === 'not_found' ? brief(answer) : 'an area'),
    );
    expect(lost).toEqual([]);

    const areas = candidates.filter(({ id, name, type }) => type === 'region' && id !== name);
    const found = await wrongOnes(
      areas.map(({ id, name }) => [id, name] as const),
      'region',
      (answer) => {
        if (answer.kind !== 'region') return brief(answer);
        const { name, subRegionName } = answer.region;
        return subRegionName === undefined ? name : `${name}, ${subRegionName}`;
      },
    );
    expect(found).toEqual([]);
  });
});

describe('the tables', () => {
  const duplicates = (keys: readonly string[]) =>
    keys.filter((key, index) => keys.indexOf(key) !== index);

  it('have no ID twice', () => {
    expect(duplicates(TRADING_POINTS.map(({ id, market }) => `${market}:${id}`))).toEqual([]);
    expect(duplicates(REGIONS.map(({ id }) => id))).toEqual([]);
    expect(duplicates(SUB_REGIONS.map(({ authority, id }) => `${authority}:${id}`))).toEqual([]);
    expect(duplicates(AMBIGUOUS_NAMES.map(({ text }) => compactName(text)))).toEqual([]);
    expect(
      duplicates(NAMED_AREAS.flatMap(({ names }) => names.map((name) => compactName(name)))),
    ).toEqual([]);
    expect(
      duplicates(countyRows().map(({ county, state }) => compactName(`${county} ${state}`))),
    ).toEqual([]);
    const cities = CITIES.flatMap(({ aliases, city, state }) =>
      [...new Set([city, ...aliases].map(compactName))].map((name) => `${name} ${state}`),
    );
    expect(duplicates(cities)).toEqual([]);
  });

  it('give no area the name of something else', () => {
    const others = new Set(
      [
        ...AMBIGUOUS_NAMES.map(({ text }) => text),
        ...TRADING_POINTS.flatMap(({ aliases, id, name }) => [id, name, ...aliases]),
        ...REGIONS.flatMap(({ aliases, id, name, utilities = [] }) => [
          id,
          name,
          ...aliases,
          ...utilities,
        ]),
        ...SUB_REGIONS.flatMap(({ aliases }) => aliases),
        ...CITIES.flatMap(({ aliases, city }) => [city, ...aliases]),
        ...countyRows().flatMap(({ county, state }) => [`${county} County`, state]),
      ].map(compactName),
    );
    const taken = NAMED_AREAS.flatMap(({ names }) => names).filter((name) =>
      others.has(compactName(name)),
    );
    expect(taken).toEqual([]);
  });

  it('list each name with two meanings among the ambiguous ones', () => {
    /** What a text can mean, as the area it is in. A zone and its own area are one meaning. */
    const meanings = new Map<string, Set<string>>();
    const add = (text: string, meaning: string) => {
      const key = compactName(text);
      meanings.set(key, (meanings.get(key) ?? new Set()).add(meaning));
    };
    for (const point of TRADING_POINTS) {
      if (point.type === 'interface') continue;
      const area = keyOf(point.authority, point.subRegion);
      for (const text of [point.id, point.name, ...point.aliases]) {
        add(text, point.type === 'hub' && point.authority !== 'SWPW' ? point.id : area);
      }
    }
    for (const { aliases, id, name } of REGIONS) {
      for (const text of [id, name, ...aliases]) add(text, id);
    }
    for (const { aliases, authority, id } of SUB_REGIONS) {
      for (const text of aliases) add(text, `${authority}:${id}`);
    }
    // A state is a meaning too. These four codes are IDs or names of something else as well.
    const STATE_CODES =
      'AL AR AZ CA CO CT DC DE FL GA IA ID IL IN KS KY LA MA MD ME MI MN MO MS MT NC ND NE NH NJ NM NV NY OH OK OR PA RI SC SD TN TX UT VA VT WA WI WV WY';
    for (const code of STATE_CODES.split(' ')) add(code, `state ${code}`);

    const unlisted = [...meanings]
      .filter(([key, places]) => places.size > 1 && !ambiguousKeys.has(key))
      .map(([key, places]) => `${key}: ${[...places].join(' or ')}`);
    expect(unlisted).toEqual([]);
  });

  it('refer only to regions and points that are there', async () => {
    const regions = new Set([
      ...REGIONS.map(({ id }) => id),
      ...SUB_REGIONS.map(({ authority, id }) => `${authority}:${id}`),
    ]);
    const points = new Set(TRADING_POINTS.map(({ id }) => id));
    const areas = [
      ...TRADING_POINTS,
      ...CITIES.flatMap(({ candidates }) => candidates),
      ...SUB_REGIONS.map(({ authority }) => ({ authority, subRegion: undefined })),
    ].map(({ authority, subRegion }) => keyOf(authority, subRegion));
    expect(areas.filter((key) => !regions.has(key))).toEqual([]);
    const counties = countyRows().flatMap((row) =>
      row.authorities.map(({ authority }) => authority),
    );
    // Northern Maine is on New Brunswick's system, which EIA has no data for.
    expect([...new Set(counties)].filter((code) => !regions.has(code))).toEqual(['NBSO']);
    const named = CITIES.flatMap(({ candidates }) =>
      candidates.flatMap(({ hubId, pointId }) => [hubId ?? [], pointId ?? []].flat()),
    );
    expect(named.filter((id) => !points.has(id))).toEqual([]);

    const ids = AMBIGUOUS_NAMES.flatMap(({ price, region }) => [...price, ...region]);
    const places = await answers([...new Set(ids)], 'price');
    expect(places.filter(({ kind }) => kind === 'not_found')).toEqual([]);
  });

  it('put a city’s point in the city’s own area', () => {
    const wrong = CITIES.flatMap(({ candidates, city }) =>
      candidates.flatMap(({ authority, hubId, pointId }) =>
        [pointId, hubId].flatMap((id) => {
          const point = TRADING_POINTS.find((row) => row.id === id);
          return point && point.authority !== authority ? [`${city}: ${id}`] : [];
        }),
      ),
    );
    expect(wrong).toEqual([]);
  });

  it('name every utility where a county has several authorities', () => {
    const wrong = countyRows().filter(
      ({ authorities }) =>
        authorities.length === 0 ||
        (authorities.length > 1 &&
          authorities.some(
            ({ utilities }) => utilities.length === 0 || utilities.some((name) => name === ''),
          )),
    );
    expect(wrong.map(labelOf)).toEqual([]);
  });

  it('keep the clock of EIA’s file, in July and in December', () => {
    // Local minus UTC at the end of an hour in EIA's July–December 2026 file, read with Python.
    const OFFSETS: Record<string, string> = {
      '-4 -5': 'CPLE CPLW DUK FMPP FPC FPL GVL HST ISNE JEA NYIS PJM SC SCEG SEC TAL TEC YAD',
      // Eastern Standard Time all year.
      '-5 -5': 'LGEE MISO',
      '-5 -6': 'AECI ERCO SEPA SIKE SOCO SPA SWPP SWPW TVA',
      '-6 -7': 'BHBA GWA NWMT PACE PSCO',
      '-7 -7': 'AZPS DEAA EPE PNM SRP TEPC WALC',
      '-7 -8':
        'AVA AVRN BANC BPAT CHPD CISO DOPD GCPD GRID IID IPCO LDWP NEVP PACW PGE PSEI SCL TIDC TPWR',
    };
    const offsetAt = (timeZone: string, at: string): string => {
      const parts = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' });
      const name = parts.formatToParts(new Date(at)).find(({ type }) => type === 'timeZoneName');
      return String(Number(/GMT([+-]\d\d):00/.exec(name?.value ?? '')?.[1]));
    };
    const zones = new Map(REGIONS.map(({ id, timeZone }) => [id, timeZone]));
    const wrong = Object.entries(OFFSETS).flatMap(([offsets, codes]) =>
      codes.split(' ').flatMap((code) => {
        const zone = zones.get(code) ?? 'missing';
        const found = ['2026-07-15T12:00Z', '2026-12-15T12:00Z'].map((at) => offsetAt(zone, at));
        return found.join(' ') === offsets ? [] : [`${code} ${zone}: ${found.join(' ')}`];
      }),
    );
    expect(wrong).toEqual([]);
    // The rest retired before this file. Each still needs a zone the runtime knows.
    for (const { timeZone } of REGIONS) {
      expect(offsetAt(timeZone, '2026-12-15T12:00Z')).toMatch(/^-[5-8]$/);
    }
  });

  it('date each city’s check, and name other states only', () => {
    const wrong = CITIES.filter(
      ({ checkedOn, checkedUrl, sameNameIn, state }) =>
        !/^2026-\d\d-\d\d$/.test(checkedOn) ||
        !checkedUrl.startsWith('https://') ||
        sameNameIn.includes(state),
    );
    expect(wrong).toEqual([]);
  });
});
