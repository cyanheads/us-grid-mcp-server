/**
 * @fileoverview The location search from arguments to both sides of its result, over the real place
 * tables and cuts of the operators' own lists: what a match says of itself and which tools have data
 * for it, pages, filters, lists that don't load, and why a search found nothing.
 * @module tests/mcp-server/tools/definitions/find-locations.tool
 */

import { describe, expect, it } from 'vitest';
import type { ServerConfig } from '@/config/server-config.js';
import { findLocationsTool } from '@/mcp-server/tools/definitions/find-locations.tool.js';
import { getConditionsTool } from '@/mcp-server/tools/definitions/get-conditions.tool.js';
import { restoreClockAfterEach } from '../../../helpers/clock.js';
import { fixtureBytes } from '../../../helpers/fixtures.js';
import type { Site } from '../../../helpers/market.js';
import { toldError } from '../../../helpers/surfaces.js';
import { checkedData, ERCOT_HOST, zipReply } from '../../../helpers/tool-sites.js';
import { csv, down } from '../../../helpers/upstream.js';
import { HOSTS, openGrid } from '../../../helpers/whole-grid.js';
import { buildZip } from '../../../helpers/zip.js';

restoreClockAfterEach();

/** The hour after the saved lists were taken. */
const NOW = '2026-12-24T07:00:00Z';

interface Match {
  available: string[];
  data_year?: number;
  id: string;
  market?: string;
  market_types: string[];
  matched_on: string;
  name: string;
  region?: { id: string };
  type?: string;
  utilities?: string[];
}
interface Found {
  cap?: number;
  guidance?: string;
  matches: Match[];
  next_offset?: number;
  notice?: string;
  outcome: string;
  shown?: number;
  total: number;
  truncated?: boolean;
  why?: string;
}

const foundIn = checkedData<Found>;

/* ── The operators' lists ───────────────────────────────────────────── */

/** CAISO's hubs, zones, and groups of nodes on 2026-12-23, 57 of them with `UNITS` in the name. */
const APNODES = fixtureBytes('caiso-apnode-20261223.csv');
const PNODES = [
  'PNODE_ID,PNODE_TYPE,DESCRIPTION,COMMENTS,EFF_START_DT,EFF_END_DT,EFF_START_DT_GMT,EFF_END_DT_GMT,CB_NODE_FLAG,MAX_CB_MW,MAX_CB_MW_EFF_START_DT,MAX_CB_MW_EFF_END_DT,MAX_CB_MW_EFF_START_DT_GMT,MAX_CB_MW_EFF_END_DT_GMT',
  '0096WD_7_N001,,0096WD_7_N001,,2015-07-23T00:00:00,2030-12-31T23:59:59,2015-07-23T07:00:00-00:00,2031-01-01T07:59:59-00:00,N,,,,,',
].join('\n');
const caisoLists: Site = ({ searchParams }) =>
  zipReply(
    buildZip([
      {
        name: 'list.csv',
        text: searchParams.get('queryname') === 'ATL_PNODE' ? PNODES : APNODES,
      },
    ]),
  );
const sppList = csv(`Interval,GMTIntervalEnd,Settlement Location,Pnode,LMP,MLC,MCC,MEC,BAA
12/23/2026 23:00:00,12/24/2026 05:00:00,NPPD.MEAN.CALLAWAYGEN,NPPDCALAWAYUNCALLAWAY_RA,6.5938,-1.7808,-9.0046,17.3792,SPP
12/23/2026 23:00:00,12/24/2026 05:00:00,SPPNORTH_HUB,SPPNORTH_H,14.4028,-0.8794,-2.0969,17.3791,SPP
`);

/** Every market without a key but these three, which are off. */
const SOME: Partial<ServerConfig> = { disabledMarkets: new Set(['ERCOT', 'ISO-NE', 'MISO']) };
const openSome = () =>
  openGrid(NOW, { [HOSTS.caisoOasis]: caisoLists, [HOSTS.spp]: sppList }, SOME);

const ALL_DOWN = {
  [HOSTS.caisoOasis]: down,
  [HOSTS.spp]: down,
  [ERCOT_HOST]: down,
  'docs.misoenergy.org': down,
  'www.iso-ne.com': down,
};

/* ── Matches ────────────────────────────────────────────────────────── */

describe('a match', () => {
  it('is a hub with its market, its region, and every tool that has data for it', async () => {
    const { matches, outcome } = foundIn(
      await openSome().run(findLocationsTool, { query: 'SP15', market: 'CAISO' }),
    );
    expect(outcome).toBe('ok');
    expect(matches[0]).toMatchObject({
      id: 'TH_SP15_GEN-APND',
      name: 'SP15 hub',
      type: 'hub',
      market: 'CAISO',
      market_types: ['real_time', 'day_ahead'],
      matched_on: 'alias',
      region: { id: 'CISO', timezone: 'America/Los_Angeles' },
      available: [
        'usgrid_get_prices',
        'usgrid_find_price_spikes',
        'usgrid_get_load',
        'usgrid_get_generation',
        'usgrid_get_conditions',
      ],
    });
  });

  it('is a node without a region, which CAISO’s lists don’t say', async () => {
    const { matches, total } = foundIn(
      await openSome().run(findLocationsTool, { query: '0096wd_7_n001' }),
    );
    expect(total).toBe(1);
    expect(matches).toEqual([
      {
        id: 'CAISO:0096WD_7_N001',
        name: '0096WD_7_N001',
        type: 'node',
        market: 'CAISO',
        market_types: ['real_time', 'day_ahead'],
        matched_on: 'id',
        matched_name: '0096WD_7_N001',
        available: ['usgrid_get_prices', 'usgrid_find_price_spikes'],
      },
    ]);
  });

  it('is a node with its region, whose id is the one the region’s tools take', async () => {
    const line = (id: string, type: string) => `${id},${type},LMP${',18.4'.repeat(24)}`;
    const misoList = csv(
      [
        'Day Ahead Market ExPost LMPs',
        '12/24/2026',
        '',
        ',,,All Hours-Ending are Eastern Standard Time (EST)',
        `Node,Type,Value,${Array.from({ length: 24 }, (_, hour) => `HE ${hour + 1}`).join(',')}`,
        line('ALTE.ALTE', 'Loadzone'),
        line('ARKANSAS.HUB', 'Hub'),
        '',
      ].join('\r\n'),
    );
    const others = ['CAISO', 'ERCOT', 'NYISO', 'ISO-NE', 'SPP'] as const;
    const grid = openGrid(
      NOW,
      { 'docs.misoenergy.org': misoList },
      { disabledMarkets: new Set(others) },
    );
    const { matches } = foundIn(await grid.run(findLocationsTool, { query: 'ALTE.ALTE' }));
    expect(matches).toMatchObject([
      {
        id: 'MISO:ALTE.ALTE',
        region: { id: 'MISO' },
        available: ['usgrid_get_prices', 'usgrid_find_price_spikes'],
      },
    ]);
    // A region's tool doesn't know the node.
    const { structured } = await grid.run(getConditionsTool, { regions: ['MISO:ALTE.ALTE'] });
    expect(structured.results).toMatchObject([{ outcome: 'not_found' }]);
    const hub = foundIn(await grid.run(findLocationsTool, { query: 'Arkansas hub' })).matches[0];
    expect(hub?.available).toHaveLength(5);
  });

  it('is an area without a market, which has demand and no price', async () => {
    const { matches } = foundIn(await openSome().run(findLocationsTool, { query: 'Atlanta' }));
    const [first] = matches;
    expect(first).toMatchObject({
      id: 'SOCO',
      market_types: [],
      available: ['usgrid_get_load', 'usgrid_get_generation', 'usgrid_get_conditions'],
    });
    expect(first).not.toHaveProperty('type');
    expect(first).not.toHaveProperty('market');
  });

  it('is an authority that only generates, which has no demand either', async () => {
    const { matches } = foundIn(await openSome().run(findLocationsTool, { query: 'GRID' }));
    expect(matches.find(({ id }) => id === 'GRID')?.available).toEqual([
      'usgrid_get_generation',
      'usgrid_get_conditions',
    ]);
  });

  it('names no price tool where this server has no prices', async () => {
    const chicago = foundIn(await openSome().run(findLocationsTool, { query: 'Chicago, IL' }));
    expect(chicago.matches[0]).toMatchObject({
      region: { id: 'PJM:CE' },
      available: ['usgrid_get_load', 'usgrid_get_generation', 'usgrid_get_conditions'],
    });
  });

  it('in a county has the utilities that serve it and the year of those records', async () => {
    const { matches } = foundIn(
      await openSome().run(findLocationsTool, { query: 'Harris County, TX' }),
    );
    const byCounty = matches.filter(({ matched_on }) => matched_on === 'county');
    expect(byCounty.map(({ region }) => region?.id.split(':')[0]).toSorted()).toEqual([
      'ERCO',
      'MISO',
    ]);
    for (const match of byCounty) {
      // EIA's Form 861 for 2025 is the newest there was.
      expect(match.data_year).toBe(2025);
      expect(match.utilities?.length).toBeGreaterThan(0);
    }
  });
});

describe('a search as people type or paste it', () => {
  it.each([
    ['SP15', ['SP-15', 'sp–15', ' sp 15 ', '“SP15”']],
    ['Zone J', ['zone–j', 'ZONE\u00a0J', '‘Zone J’']],
    ['San Jose, CA', ['San José, CA', 'San Jose\u0301, CA', 'san jose, california']],
    ["Coeur d'Alene, ID", ['Coeur d’Alene, ID', 'Coeur dAlene, Idaho']],
    ['PG&E', ['Pacific Gas & Electric', 'Pacific Gas and Electric']],
  ])('finds for other forms what it finds for %s', async (plain, forms) => {
    const grid = openSome();
    const idsFor = async (query: string) =>
      foundIn(await grid.run(findLocationsTool, { query })).matches.map(({ id }) => id);
    const found = await idsFor(plain);
    expect(found.length).toBeGreaterThan(0);
    // Longer names of one thing can find more beside it, and never without it.
    for (const form of forms) expect((await idsFor(form))[0]).toBe(found[0]);
  });

  it.each([
    ['PJM RTO', ['PJM', 'PJM']],
    ['Zone J (NYC)', ['N.Y.C.', 'NYIS:ZONJ']],
    ['NYISO Zone J', ['N.Y.C.', 'NYIS:ZONJ']],
    ['Commonwealth Edison (PJM:CE)', ['PJM:CE', 'PJM:CE']],
    ['the ERCOT grid', ['ERCO', 'ERCO']],
    ['Dairyland Power Company', ['MISO:0001', 'MISO:0001']],
    ['Finger Lakes, NY', ['CENTRL', 'NYIS:ZONC']],
    ['Tampa Bay, Florida', ['FPC', 'FPC']],
  ])('finds %s, which the data tools take too', async (query, [id, regionId]) => {
    const { matches, outcome } = foundIn(
      await openGrid(NOW, ALL_DOWN).run(findLocationsTool, { query }),
    );
    expect(outcome).toBe('ok');
    expect(matches[0]).toMatchObject({ id, region: { id: regionId } });
  });

  it.each(['ISO-NE', 'isone', 'ISO NE', 'iso ne'])('takes %s for the market', async (market) => {
    const { matches } = foundIn(
      await openGrid(NOW, ALL_DOWN).run(findLocationsTool, { query: 'Maine', market }),
    );
    expect(matches.map(({ id }) => id)).toContain('.Z.MAINE');
    expect(new Set(matches.map((match) => match.market))).toEqual(new Set(['ISO-NE']));
  });

  it('takes a blank market and an empty list of types for none', async () => {
    const { matches } = foundIn(
      await openSome().run(findLocationsTool, { query: 'Zone J', market: '', types: [] }),
    );
    expect(matches[0]).toMatchObject({ id: 'N.Y.C.', market: 'NYISO' });
  });

  it('refuses a market that isn’t one', async () => {
    const { isError, text } = await openSome().run(findLocationsTool, {
      query: 'Zone J',
      market: 'AESO',
    });
    expect(isError).toBe(true);
    expect(text).toContain('market');
  });
});

/* ── Pages ──────────────────────────────────────────────────────────── */

describe('pages', () => {
  const ASK = { query: 'UNITS', market: 'CAISO' };

  it('are 25 matches unless told otherwise, and join up to all of them', async () => {
    const grid = openSome();
    const pages: Found[] = [];
    let offset: number | undefined = 0;
    while (offset !== undefined) {
      const page: Found = foundIn(await grid.run(findLocationsTool, { ...ASK, offset }));
      pages.push(page);
      offset = page.next_offset;
    }
    expect(pages.map(({ matches }) => matches.length)).toEqual([25, 25, 7]);
    expect(pages[0]).toMatchObject({ total: 57, truncated: true, shown: 25, cap: 25 });
    const ids = pages.flatMap(({ matches }) => matches.map(({ id }) => id));
    expect(new Set(ids).size).toBe(57);
    expect(ids.every((id) => id.includes('UNITS'))).toBe(true);
    expect(pages[2]).not.toHaveProperty('truncated');
  });

  it('hold 500 at most, and say when that is less than was asked', async () => {
    const grid = openSome();
    const over = foundIn(await grid.run(findLocationsTool, { ...ASK, limit: 501 }));
    expect(over.notice).toContain('limit 501 is over the maximum, so 500 was used.');
    expect(over.matches).toHaveLength(57);
    const at = foundIn(await grid.run(findLocationsTool, { ...ASK, limit: 500 }));
    expect(at).not.toHaveProperty('notice');
    // Exactly as many as there are leaves no page after it.
    const all = foundIn(await grid.run(findLocationsTool, { ...ASK, limit: 57 }));
    expect(all.matches).toHaveLength(57);
    expect(all).not.toHaveProperty('next_offset');
  });

  it('past the end are empty, say how many there are, and are no miss', async () => {
    const page = foundIn(await openSome().run(findLocationsTool, { ...ASK, offset: 57 }));
    expect(page).toMatchObject({ outcome: 'ok', matches: [], total: 57 });
    expect(page.notice).toContain('There are no matches at offset 57: there are 57 in all.');
    expect(page).not.toHaveProperty('next_offset');
  });
});

/* ── Nothing found ──────────────────────────────────────────────────── */

describe('a search that finds nothing', () => {
  it.each([
    [
      'in the market asked for',
      { query: 'Zone J', market: 'CAISO' },
      'market_mismatch',
      /^This name exists in .*NYISO.*, not CAISO\. Drop the market or change it\.$/,
    ],
    [
      'of the kinds asked for',
      { query: 'Zone J', types: ['interface'] },
      'no_match',
      /^This name matches only these kinds: .*load_zone.*\. Drop types to see them\.$/,
    ],
    [
      // ERCOT and New York have load zones of this name.
      'of the kinds asked for, in the market asked for',
      { query: 'North', market: 'SPP', types: ['load_zone'] },
      'no_match',
      /^This name matches only these kinds in SPP: hub and region\. Drop types to see them\.$/,
    ],
    ['at all', { query: 'Xyzzyville' }, 'no_match', /^No hub, zone, city, county, or node matches/],
    [
      'spelled that way',
      { query: 'Pheonix' },
      'no_match',
      /^Nothing has this name\. Names spelled much like it: Phoenix, AZ\. Search for one of those\.$/,
    ],
  ])('%s says so, and what to change', async (_, input, why, guidance) => {
    const found = foundIn(await openSome().run(findLocationsTool, input));
    expect(found).toMatchObject({ outcome: 'not_found', matches: [], total: 0, why });
    expect(found.guidance).toMatch(guidance);
    expect(found).not.toHaveProperty('notice');
  });

  it.each([
    ['?!', 'too_short'],
    ['', 'too_short'],
    ['77002', 'not_a_name'],
    ['29.76, -95.37', 'not_a_name'],
    ['Honolulu, HI', 'outside_lower_48'],
    ['Presque Isle, ME', 'not_covered'],
  ])('for %j says why', async (query, why) => {
    const found = foundIn(await openSome().run(findLocationsTool, { query }));
    expect(found).toMatchObject({ outcome: 'not_found', why });
    expect(found.guidance).toBeTruthy();
  });

  it('is an error when no list of nodes could be looked in', async () => {
    const error = toldError(
      await openGrid(NOW, ALL_DOWN).run(findLocationsTool, { query: 'Xyzzyville' }),
    );
    expect(error.data).toMatchObject({ reason: 'location_list_unavailable', retryable: true });
    expect(error.message).toBe(
      'No bundled name matches, and the location list of CAISO, ERCOT, MISO, ISO-NE, and SPP did not load.',
    );
  });

  it('is an error when the one market asked for could not be looked in', async () => {
    const grid = openGrid(NOW, { [HOSTS.spp]: down });
    const error = toldError(
      await grid.run(findLocationsTool, { query: 'Xyzzyville', market: 'SPP' }),
    );
    expect(error.message).toContain('the location list of SPP did not load.');
  });

  it('is a miss, with a notice, when one list of several could not be looked in', async () => {
    const grid = openGrid(NOW, { [HOSTS.caisoOasis]: caisoLists, [HOSTS.spp]: down }, SOME);
    const found = foundIn(await grid.run(findLocationsTool, { query: 'Xyzzyville' }));
    expect(found).toMatchObject({ outcome: 'not_found', why: 'no_match' });
    expect(found.notice).toBe(
      'The location list of SPP did not load, so nodes there were not searched.',
    );
  });

  it('is a miss and no error in New York, whose zones are the whole list', async () => {
    const found = foundIn(
      await openSome().run(findLocationsTool, { query: 'Xyzzyville', market: 'NYISO' }),
    );
    expect(found).toMatchObject({ outcome: 'not_found', why: 'no_match' });
  });
});

describe('a list that does not load', () => {
  it('leaves the hubs and zones, which are known without it', async () => {
    const found = foundIn(
      await openGrid(NOW, ALL_DOWN).run(findLocationsTool, { query: 'Houston', market: 'ERCOT' }),
    );
    expect(found.outcome).toBe('ok');
    expect(found.matches.map(({ id }) => id)).toEqual(
      expect.arrayContaining(['HB_HOUSTON', 'LZ_HOUSTON']),
    );
    expect(found.notice).toBe(
      'The location list of ERCOT did not load, so nodes there were not searched.',
    );
  });
});
