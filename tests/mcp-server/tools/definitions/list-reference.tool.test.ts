/**
 * @fileoverview The reference lists: every entry on both sides of the result, every name in them
 * good as input to the other tools, and what they say about this server's keys and switched-off
 * markets. Figures are those of the source tables in `docs/design.md`.
 * @module tests/mcp-server/tools/definitions/list-reference
 */

import { runToolContract } from '@cyanheads/mcp-ts-core/testing';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { inputHandling } from '@/config/server-config.js';
import { restoreClockAfterEach } from '../../../helpers/clock.js';
import { brief, openPlaces } from '../../../helpers/places.js';
import { shownTables, surfacesOf } from '../../../helpers/surfaces.js';
import { fakeNetwork } from '../../../helpers/upstream.js';

restoreClockAfterEach();

interface Entry {
  aliases?: string[];
  description: string;
  id: string;
  name: string;
  [field: string]: unknown;
}

interface Listing {
  entries: Entry[];
  notice?: string;
  text: string;
  total: number;
}

type Input = { market?: string; topic: string };

/** The tool on a server that starts with these settings. They are read once per process. */
async function startWith(env: Record<string, string> = {}): Promise<{
  /** One entry, by its id. */
  entry(input: Input, id: string): Promise<Entry | undefined>;
  list(input: Input): Promise<Listing>;
  run(input: Input): ReturnType<typeof runToolContract>;
}> {
  const settings = {
    EIA_API_KEY: '',
    PJM_API_KEY: '',
    ISONE_USERNAME: '',
    ISONE_PASSWORD: '',
    USGRID_DISABLED_MARKETS: '',
    ...env,
  };
  for (const [name, value] of Object.entries(settings)) vi.stubEnv(name, value);
  vi.resetModules();
  const { listReferenceTool } = await import(
    '@/mcp-server/tools/definitions/list-reference.tool.js'
  );
  const { getServerConfig } = await import('@/config/server-config.js');
  getServerConfig();
  vi.unstubAllEnvs();
  const run = async (input: Input) => {
    // Nothing it lists comes from a source.
    const http = fakeNetwork(() => {
      throw new TypeError('A reference list sent a request.');
    });
    const result = await runToolContract(listReferenceTool, input as never, {
      input: inputHandling,
    });
    expect(http.calls).toHaveLength(0);
    return result;
  };
  const list = async (input: Input): Promise<Listing> => {
    const { isError, structured, text } = surfacesOf(await run(input));
    if (isError) throw new Error(text);
    return { ...(structured as unknown as Listing), text };
  };
  return {
    run,
    list,
    entry: async (input, id) => (await list(input)).entries.find((entry) => entry.id === id),
  };
}

let server: Awaited<ReturnType<typeof startWith>>;
beforeAll(async () => {
  server = await startWith();
});

const TOPICS = ['regions', 'trading_points', 'fuels', 'history', 'terms', 'glossary'];

describe('every topic', () => {
  it.each(TOPICS)('%s has the same entries in its text as in its data', async (topic) => {
    const { entries, notice, text, total } = await server.list({ topic });
    expect(total).toBe(entries.length);
    expect(total).toBeGreaterThan(0);
    expect(text).toMatch(new RegExp(`^## ${topic}: ${total} entries\n`));
    if (notice) expect(text).toContain(notice);
    const tables = shownTables(text);
    expect(tables).toHaveLength(1);
    const [table] = tables;
    // Cell by cell: a value in the wrong row or under another name is a loss too.
    const shown = table?.rows.map((row) =>
      Object.fromEntries(
        row.flatMap((cell, index) => (cell === '' ? [] : [[table.columns[index], cell]])),
      ),
    );
    const told = entries.map((entry) =>
      Object.fromEntries(
        Object.entries(entry).flatMap(([field, value]) => {
          const cell = Array.isArray(value) ? value.join('; ') : String(value);
          return cell === '' ? [] : [[field, cell]];
        }),
      ),
    );
    expect(shown).toEqual(told);
  });

  it.each(TOPICS)('%s gives each entry an id of its own and something to say', async (topic) => {
    const { entries } = await server.list({ topic });
    expect(new Set(entries.map(({ id }) => id)).size).toBe(entries.length);
    for (const entry of entries) {
      const { description, id, name } = entry;
      expect([id, description.endsWith('.')]).toEqual([id, true]);
      // A field without a value is left out, never blank.
      expect(Object.entries(entry).filter(([, value]) => value === '')).toEqual([]);
      expect(`${name} ${description}`).not.toMatch(/undefined|null|NaN| {2}/);
    }
  });

  it('says one entry where there is one', async () => {
    const { text, total } = await server.list({ topic: 'terms', market: 'SPP' });
    expect(total).toBe(1);
    expect(text).toMatch(/^## terms: 1 entry\n/);
  });
});

describe('the market filter', () => {
  it.each(['ISO-NE', 'isone', 'ISO NE', ' iso-ne '])('reads "%s" as ISO-NE', async (market) => {
    const { entries } = await server.list({ topic: 'history', market });
    expect(entries.map(({ id }) => id)).toEqual([
      'iso-ne_real_time_price',
      'iso-ne_day_ahead_price',
    ]);
  });

  it('left blank keeps everything', async () => {
    const all = await server.list({ topic: 'terms' });
    expect(await server.list({ topic: 'terms', market: '' })).toEqual(all);
    expect(all.entries.map(({ id }) => id).sort()).toEqual([
      'CAISO',
      'EIA',
      'ERCOT',
      'ISO-NE',
      'MISO',
      'NYISO',
      'PJM',
      'SPP',
    ]);
  });

  it('keeps the regions a market prices, not only the one it is named for', async () => {
    const { entries } = await server.list({ topic: 'regions', market: 'CAISO' });
    const ids = entries.map(({ id }) => id);
    // CAISO's western market prices the areas of utilities outside California.
    expect(ids).toEqual(expect.arrayContaining(['CISO', 'SCL', 'AZPS', 'BPAT']));
    expect(ids).not.toContain('ERCO');
    expect(ids).not.toContain('SOCO');
  });

  it('keeps the points of that market and no others', async () => {
    const { entries } = await server.list({ topic: 'trading_points', market: 'ERCOT' });
    expect(new Set(entries.map(({ market }) => market))).toEqual(new Set(['ERCOT']));
    expect(entries.map(({ id }) => id)).toEqual(
      expect.arrayContaining(['HB_NORTH', 'HB_HOUSTON', 'LZ_HOUSTON', 'LZ_WEST']),
    );
  });

  it('changes nothing in the glossary, and says so', async () => {
    const all = await server.list({ topic: 'glossary' });
    const one = await server.list({ topic: 'glossary', market: 'PJM' });
    expect(one.entries).toEqual(all.entries);
    expect(all.notice).toBeUndefined();
    expect(one.notice).toBe('The glossary is the same for every market.');
  });

  it.each([
    [{ topic: 'terms', market: 'EIA' }, 'market', '"SPP"'],
    [{ topic: 'prices' }, 'topic', '"trading_points"'],
  ])('refuses %j and names what it takes', async (input, field, choice) => {
    const { isError, structured, text } = surfacesOf(await server.run(input));
    expect(isError).toBe(true);
    expect(structured).toMatchObject({
      error: { code: -32602, data: { reason: 'invalid_arguments' } },
    });
    expect(text).toContain(`${field}: Invalid option`);
    expect(text).toContain(choice);
  });
});

describe('regions and trading points', () => {
  it('have ids and aliases that the other tools find', async () => {
    const { entries } = await server.list({ topic: 'regions' });
    const typed = entries.flatMap(({ aliases = [], id }) =>
      [id, ...aliases].map((text) => ({
        text,
        want: `region ${id === 'EIA:SC' || id === 'EIA:OVEC' ? id.slice(4) : id}`,
      })),
    );
    // 72 authorities, the Lower 48 and EIA's 13 regions.
    expect(entries).toHaveLength(86);
    const answers = await openPlaces().resolveAll(
      typed.map(({ text }) => text),
      'region',
    );
    const others = answers.flatMap((answer, index) => {
      const { text, want } = typed[index] ?? {};
      return brief(answer) === want ? [] : [[text, brief(answer)]];
    });
    // It is Allegheny Power's name in PJM as well, so the caller chooses.
    expect(others).toEqual([['APS', 'one of AZPS, PJM:AP']]);
  });

  it('list sub-regions by an id that the other tools find, and a name', async () => {
    const { entries } = await server.list({ topic: 'regions' });
    const rows = entries.flatMap(({ sub_regions = [] }) => sub_regions as string[]);
    const ids = rows.map((row) => /^(\S+) \S/.exec(row)?.[1] ?? '');
    expect(rows).toHaveLength(89);
    expect(rows).toContain('PJM:CE Commonwealth Edison');
    const answers = await openPlaces().resolveAll(ids, 'region');
    expect(answers.map(brief)).toEqual(ids.map((id) => `region ${id}`));
  });

  it('have points whose ids and aliases have a price to find', async () => {
    const { entries } = await server.list({ topic: 'trading_points' });
    expect(entries).toHaveLength(113);
    const typed = entries.flatMap(({ aliases = [], id, market }) => {
      const bare = id.startsWith(`${market}:`) ? id.slice(`${market}:`.length) : id;
      return [id, ...aliases].map((text) => ({ text, want: `${market}:${bare}` }));
    });
    const places = openPlaces({ pjmApiKey: 'a key' });
    const answers = await places.resolveAll(
      typed.map(({ text }) => text),
      'price',
    );
    expect(answers.map((answer, index) => [typed[index]?.text, brief(answer)])).toEqual(
      typed.map(({ text, want }) => [text, want]),
    );
    expect(places.asked()).toEqual([]);
  });

  it('put each point in a region that is listed', async () => {
    const regions = await server.list({ topic: 'regions' });
    const listed = new Set(
      regions.entries.flatMap(({ id, sub_regions = [] }) => [
        id,
        ...(sub_regions as string[]).map((row) => row.split(' ')[0]),
      ]),
    );
    const { entries } = await server.list({ topic: 'trading_points' });
    expect(entries.filter(({ region }) => !listed.has(region as string))).toEqual([]);
  });

  it('say what kind of point it is, and which prices it has', async () => {
    expect(await server.entry({ topic: 'trading_points' }, 'TH_SP15_GEN-APND')).toEqual({
      id: 'TH_SP15_GEN-APND',
      name: 'SP15 hub',
      description: 'Trading hub. Prices come from CAISO.',
      market: 'CAISO',
      type: 'hub',
      market_types: ['real_time', 'day_ahead'],
      region: 'CISO',
      scanned: true,
      aliases: ['SP15', 'SP15 hub'],
    });
    // Seattle's utility is in CAISO's real-time market only.
    expect(await server.entry({ topic: 'trading_points' }, 'ELAP_SCL-APND')).toMatchObject({
      type: 'western_load_point',
      market_types: ['real_time'],
      region: 'SCL',
      description: 'Western load point. Prices come from CAISO.',
      // A spike scan of CAISO reads the points in California.
      scanned: false,
    });
  });
});

describe('who serves a region', () => {
  const region = (id: string) => server.entry({ topic: 'regions' }, id);

  it('is the operator for its own feeds, and EIA for the rest', async () => {
    const { entries } = await server.list({ topic: 'regions' });
    const feeds = entries.filter(({ generation_source }) => generation_source !== 'EIA');
    // This deployment has no ISO Express account.
    expect(
      feeds.map(({ demand_source, generation_source, id }) => [
        id,
        demand_source,
        generation_source,
      ]),
    ).toEqual([
      ['CISO', 'CAISO', 'CAISO'],
      ['ERCO', 'ERCOT', 'ERCOT'],
      ['MISO', 'MISO', 'MISO'],
      ['NYIS', 'NYISO', 'NYISO'],
      ['SWPP', 'SPP', 'SPP'],
      ['SWPW', 'SPP', 'SPP'],
    ]);
    expect(await region('ISNE')).toMatchObject({ demand_source: 'EIA', price_source: 'ISO-NE' });
    expect((await region('NYIS'))?.description).toMatch(
      /^Demand and generation come from NYISO, and from EIA for older hours\. Prices come from NYISO\./,
    );
  });

  it('is nobody for the demand of an authority that only generates', async () => {
    const { entries } = await server.list({ topic: 'regions' });
    const silent = entries.filter(({ demand_source }) => demand_source === undefined);
    // Those without demand in any row of EIA's file for July to December 2026, as of 12-22.
    expect(silent.map(({ id }) => id)).toEqual([
      'AVRN',
      'DEAA',
      'GRID',
      'GWA',
      'SEPA',
      'SIKE',
      'YAD',
    ]);
    expect((await region('SEPA'))?.description).toMatch(
      /^Generation comes from EIA by the hour\. It reports no demand\. It has no locational price\./,
    );
  });

  it('is CAISO for prices in the west, and nobody in the southeast', async () => {
    expect(await region('SCL')).toMatchObject({ demand_source: 'EIA', price_source: 'CAISO' });
    const southern = await region('SOCO');
    expect(southern).not.toHaveProperty('price_source');
    expect(southern?.description).toContain('It has no locational price.');
  });

  it('is nobody for PJM’s prices until the server has a key', async () => {
    const pjm = await region('PJM');
    expect(pjm).not.toHaveProperty('price_source');
    expect(pjm?.description).toContain('PJM prices need a PJM key on this server.');
    const keyed = await startWith({ PJM_API_KEY: 'pjm-secret' });
    expect(await keyed.entry({ topic: 'regions' }, 'PJM')).toMatchObject({
      demand_source: 'EIA',
      price_source: 'PJM',
      description: expect.stringContaining('Prices come from PJM.'),
    });
    expect((await keyed.list({ topic: 'regions' })).text).not.toContain('pjm-secret');
  });

  it('is EIA, without prices, for a market that is switched off', async () => {
    const without = await startWith({ USGRID_DISABLED_MARKETS: 'miso, caiso' });
    const miso = await without.entry({ topic: 'regions' }, 'MISO');
    expect(miso).toMatchObject({ demand_source: 'EIA', generation_source: 'EIA' });
    expect(miso).not.toHaveProperty('price_source');
    expect(miso?.description).toMatch(
      /^Demand and generation come from EIA by the hour\. MISO prices are switched off on this server\./,
    );
    // The western points go with CAISO.
    const seattle = await without.entry({ topic: 'regions' }, 'SCL');
    expect(seattle).not.toHaveProperty('price_source');
    expect(seattle?.description).toContain('CAISO prices are switched off on this server.');
    const hub = await without.entry({ topic: 'trading_points' }, 'INDIANA.HUB');
    expect(hub?.description).toBe('Trading hub. MISO prices are switched off on this server.');
    // The others are as they were.
    expect(await without.entry({ topic: 'regions' }, 'ERCO')).toMatchObject({
      demand_source: 'ERCOT',
      price_source: 'ERCOT',
    });
  });

  it('comes with how far EIA’s data runs, which a key changes', async () => {
    const without = "This server has no EIA key, so EIA's data ends about two days ago.";
    const withKey = "This server has an EIA key, which adds the hours after EIA's files end.";
    expect((await server.list({ topic: 'regions' })).notice).toBe(without);
    expect((await server.list({ topic: 'history' })).notice).toBe(without);
    expect((await server.list({ topic: 'history', market: 'MISO' })).notice).toBe(
      `EIA also serves demand and generation for this market, and is listed without market. ${without}`,
    );
    const keyed = await startWith({ EIA_API_KEY: 'eia-secret' });
    for (const topic of ['regions', 'history']) {
      const { notice, text } = await keyed.list({ topic });
      expect(notice).toBe(withKey);
      expect(text).toContain(withKey);
      expect(text).not.toContain('eia-secret');
    }
  });
});

describe('ISO Express coverage', () => {
  it.each([
    ['user', 'pass', '', true],
    ['user', '', '', false],
    ['', 'pass', '', false],
    ['user', 'pass', 'ISO-NE', false],
  ] as const)(
    'reports sources for %s / %s with %s disabled',
    async (username, password, disabled, enabled) => {
      const local = await startWith({
        ISONE_USERNAME: username,
        ISONE_PASSWORD: password,
        USGRID_DISABLED_MARKETS: disabled,
      });
      const source = enabled ? 'ISO-NE' : 'EIA';
      expect(await local.entry({ topic: 'regions' }, 'ISNE')).toMatchObject({
        demand_source: source,
        generation_source: source,
      });
      const history = await local.list({ topic: 'history', market: 'ISO-NE' });
      expect(history.entries.some((row) => row.data === 'generation')).toBe(enabled);
      expect(
        history.entries.some((row) => row.data === 'real_time_price' && row.native_minutes === 5),
      ).toBe(enabled);
      expect(history.text.includes('ISO Express')).toBe(enabled);
      const fuels = await local.list({ topic: 'fuels', market: 'ISO-NE' });
      expect(fuels.text.includes('Landfill Gas')).toBe(enabled);
      expect((await local.list({ topic: 'fuels' })).text.includes('ISO-NE: Wood')).toBe(enabled);
    },
  );
});

describe('fuels', () => {
  it('list each source’s own labels', async () => {
    const { entries, notice } = await server.list({ topic: 'fuels' });
    expect(entries.map(({ id }) => id).sort()).toEqual([
      'battery',
      'biomass',
      'coal',
      'dual_fuel',
      'geothermal',
      'hydro',
      'natural_gas',
      'nuclear',
      'oil',
      'other',
      'other_storage',
      'pumped_storage',
      'solar',
      'unknown',
      'wind',
    ]);
    expect(notice).toBeUndefined();
    const labels = (id: string) => entries.find((entry) => entry.id === id)?.native_labels;
    expect(labels('coal')).toEqual(
      expect.arrayContaining(['ERCOT: Coal and Lignite', 'SPP: Coal', 'EIA: Coal']),
    );
    expect(labels('hydro')).toEqual(
      expect.arrayContaining(['CAISO: Small hydro, Large Hydro', 'NYISO: Hydro']),
    );
    expect(labels('dual_fuel')).toEqual(['NYISO: Dual Fuel']);
  });

  it('of one market are those it reports, with where the older hours come from', async () => {
    const { entries, notice } = await server.list({ topic: 'fuels', market: 'NYISO' });
    // Every category in its file for 2026-12-23.
    expect(entries.map(({ id, native_labels }) => [id, native_labels])).toEqual([
      ['natural_gas', ['NYISO: Natural Gas']],
      ['nuclear', ['NYISO: Nuclear']],
      ['wind', ['NYISO: Wind']],
      ['hydro', ['NYISO: Hydro']],
      ['dual_fuel', ['NYISO: Dual Fuel']],
      ['other', ['NYISO: Other Fossil Fuels, Other Renewables']],
    ]);
    expect(notice).toBe(
      "These are NYISO's own labels. Older hours come from EIA, whose labels are listed without market.",
    );
  });

  it.each(['ISO-NE', 'PJM'])('of %s are none, and the text says where they are', async (market) => {
    const { entries, text, total } = await server.list({ topic: 'fuels', market });
    expect([entries, total]).toEqual([[], 0]);
    expect(text).toContain('## fuels: 0 entries');
    expect(text).toContain(
      `${market} has no feed by fuel here. Its generation comes from EIA, whose labels are listed without market.`,
    );
  });
});

describe('history', () => {
  it('gives the first day and the interval of each source', async () => {
    const { entries } = await server.list({ topic: 'history' });
    const facts = Object.fromEntries(
      entries.map(({ id, native_minutes, starts }) => [id, [starts, native_minutes]]),
    );
    expect(facts).toMatchObject({
      caiso_real_time_price: ['39 months ago', 5],
      caiso_day_ahead_price: ['39 months ago', 60],
      ercot_real_time_price_hubs_and_load_zones: ['2010-12-01', 15],
      ercot_real_time_price_all_other_points: ['7 days ago', 15],
      ercot_day_ahead_price_all_other_points: ['31 days ago', 60],
      miso_real_time_price: ['2005-04-01', 5],
      miso_day_ahead_price: ['2005-04-01', 60],
      nyiso_real_time_price: ['1999-11-18', 5],
      nyiso_day_ahead_price: ['1999-11-18', 60],
      'iso-ne_real_time_price': ['2017-06-30', 60],
      'iso-ne_day_ahead_price': ['2015-11-30', 60],
      spp_real_time_price: ['2014-03-01', 5],
      spp_day_ahead_price: ['2014-03-01', 60],
      pjm_real_time_price: [undefined, 5],
      eia_demand_balancing_authorities: ['2015-07-01', 60],
      'eia_demand_sub-regions': ['2018-07-01', 60],
      eia_neighbor_flows: ['2015-07-01', 60],
      eia_generation: ['2018-07-01', 60],
    });
    // Both kinds of price for each of the seven markets, and ERCOT's nodes apart from its hubs.
    expect(entries.filter(({ data }) => String(data).endsWith('_price'))).toHaveLength(16);
  });

  it('says that SPP’s newest full days are slower to read, and how many fit in a call', async () => {
    const spp = await server.entry({ topic: 'history', market: 'SPP' }, 'spp_real_time_price');
    expect(spp).toMatchObject({
      name: 'SPP real-time prices',
      source: 'SPP',
      data: 'real_time_price',
      per_call: '3 days, or 1 of the last 5',
    });
    expect(spp?.description).toContain('SPP posts a full day about five days late');
    expect(spp?.description).toContain('the last 24 hours without components');
  });
});

it('says how much of SPP’s demand fits in a call before EIA serves the rest', async () => {
  const demand = await server.entry({ topic: 'history', market: 'SPP' }, 'spp_demand');
  // As in the planner: SPP's forecast is a file for each day.
  expect(demand?.per_call).toBe(
    '100 days at 5 minutes. EIA serves most of a longer window by the hour',
  );
});

describe('terms', () => {
  it('name whom to credit and link to the page of each source that has one', async () => {
    const { entries } = await server.list({ topic: 'terms' });
    for (const { credit, id, reuse, url } of entries) {
      expect([id, Boolean(credit), Boolean(reuse)]).toEqual([id, true, true]);
      if (id === 'PJM') expect(url).toBeUndefined();
      else expect(url).toMatch(/^https:\/\/(?:www|portal)\.[a-z-]+\.(?:com|org|gov)\/\S+$/);
    }
    const reuse = (id: string) => entries.find((entry) => entry.id === id)?.reuse;
    expect(reuse('SPP')).toContain("Commercial use needs SPP's written authorization.");
    expect(reuse('MISO')).toContain('at most one request a minute per link');
    expect(reuse('EIA')).toContain('Public domain.');
    expect(reuse('PJM')).toContain('Non-members may not republish PJM data.');
  });
});

describe('the glossary', () => {
  it('explains the words the results use', async () => {
    const { entries } = await server.list({ topic: 'glossary' });
    expect(entries.map(({ id }) => id)).toEqual(
      expect.arrayContaining([
        'lmp',
        'hub',
        'load_zone',
        'node',
        'energy',
        'congestion',
        'loss',
        'day_ahead',
        'real_time',
        'preliminary',
        'adjusted',
        'balancing_authority',
        'emergency_levels',
        // The kinds of point that trading_points lists.
        'western_load_point',
        'interface',
      ]),
    );
  });
});
