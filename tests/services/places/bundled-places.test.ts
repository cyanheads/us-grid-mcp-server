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

describe('every name of', () => {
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
      [region.id, region.name, `EIA:${region.id}`, ...region.aliases]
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

  it('an ambiguous name gives all of its candidates', async () => {
    for (const want of ['price', 'region'] satisfies Want[]) {
      const found = await answers(
        AMBIGUOUS_NAMES.map(({ text }) => text),
        want,
      );
      for (const [index, row] of AMBIGUOUS_NAMES.entries()) {
        const answer = found[index];
        const ids = answer?.kind === 'ambiguous' ? answer.candidates.map(({ id }) => id) : [];
        // `PJM:DOM` in the table can come back as `DOM`, so both are compared by what they give.
        const [offered, listed] = [await answers(ids, want), await answers(row[want], want)];
        expect([row.text, ...offered.map(brief)]).toEqual([row.text, ...listed.map(brief)]);
      }
    }
  });
});

describe('every city', () => {
  /** What an area gives for a price when no zone of it is known to hold the city. */
  const WITHOUT_ZONE: Record<string, string> = {
    CISO: 'one of TH_NP15_GEN-APND, TH_SP15_GEN-APND, TH_ZP26_GEN-APND',
    MISO: 'one of ARKANSAS.HUB, ILLINOIS.HUB, INDIANA.HUB, LOUISIANA.HUB, MICHIGAN.HUB, MINN.HUB, MS.HUB, TEXAS.HUB',
    SWPP: 'one of SPPNORTH_HUB, SPPSOUTH_HUB',
    SWPW: 'SPP:SWPW_HUB',
  };
  const texts = CITIES.map((row) => ({
    row,
    names: [row.city, ...row.aliases].map((name) => `${name}, ${row.state}`),
  }));

  it('is priced at the point its row records', async () => {
    expect(CITIES).toHaveLength(305);
    const rows = texts.flatMap(({ names, row: { candidates } }) => {
      const [only] = candidates;
      const marketOf = (id: string | undefined) =>
        TRADING_POINTS.find((point) => point.id === id)?.market;
      let expected = `one of ${candidates.map(({ pointId }) => pointId).join(', ')}`;
      if (candidates.every(({ pointId }) => pointId === undefined)) {
        expected =
          candidates.length > 1
            ? `one of ${candidates.map(({ authority, subRegion }) => keyOf(authority, subRegion)).join(', ')}`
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
    const texts = rows.map((row): [string, string] => {
      const codes = covered(row).map((code) => (code === 'SC' ? 'EIA:SC' : code));
      return [
        labelOf(row),
        codes.length === 1 ? `region ${codes[0]}` : `one of ${codes.join(', ')}`,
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
      ...TRADING_POINTS.filter(({ type }) => type !== 'interface').flatMap(
        ({ aliases, id, name }) => [id, name, ...aliases],
      ),
      ...REGIONS.flatMap(({ aliases, id, name }) => [id, name, ...aliases]),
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
      duplicates(countyRows().map(({ county, state }) => compactName(`${county} ${state}`))),
    ).toEqual([]);
    const cities = CITIES.flatMap(({ aliases, city, state }) =>
      [...new Set([city, ...aliases].map(compactName))].map((name) => `${name} ${state}`),
    );
    expect(duplicates(cities)).toEqual([]);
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
