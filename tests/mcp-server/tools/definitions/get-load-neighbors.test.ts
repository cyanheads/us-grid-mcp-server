/**
 * @fileoverview The demand tool with `include_neighbors`: flows between a region and each neighbor
 * beside its demand, on both sides of the result, and a demand that stays whole when the flows don't
 * come. Rows are EIA's own, cut from its files of 2026-12-24, unless a test builds them.
 * @module tests/mcp-server/tools/definitions/get-load-neighbors
 */

import { describe, expect, it } from 'vitest';
import { getLoadTool } from '@/mcp-server/tools/definitions/get-load.tool.js';
import { HOUR_MS, restoreClockAfterEach, utc } from '../../../helpers/clock.js';
import { eiaFile, eiaFixture, noSuchFile } from '../../../helpers/eia.js';
import { after, type Site } from '../../../helpers/market.js';
import { only } from '../../../helpers/surfaces.js';
import { checkedData, nyisoSite } from '../../../helpers/tool-sites.js';
import { down } from '../../../helpers/upstream.js';
import {
  balanceFile,
  eiaHost,
  HOSTS,
  openGrid,
  subRegionFile,
} from '../../../helpers/whole-grid.js';

restoreClockAfterEach();

const NOW = '2026-12-24T18:00Z';
const SIGNS = 'Flows to neighbors are above zero for an export and below zero for an import.';

interface Flow {
  interval_start: string;
  interval_start_local: string;
  mw: number;
}
interface Result {
  neighbor_gaps?: { available_through?: string; end: string; reason: string; start: string }[];
  neighbor_guidance?: string;
  neighbor_hours_apart?: number;
  neighbor_outcome?: string;
  neighbor_rows?: { interval_start: string; mw: Record<string, number> }[];
  neighbors?: {
    hours: number;
    id: string;
    is_region: boolean;
    largest_export?: Flow;
    largest_import?: Flow;
    mean_mw?: number;
    name: string;
  }[];
  outcome: string;
  rows?: { interval_start: string }[];
  [field: string]: unknown;
}
interface Load {
  next_offset?: number;
  notice?: string;
  results: Result[];
}

const loadIn = checkedData<Load>;

const FLOWS_2024 = eiaFixture('eia-interchange-2024-jan-jun.csv');
const FLOWS_2026 = eiaFixture('eia-interchange-2026-jul-dec.csv');
const [FLOW_HEADER = ''] = FLOWS_2026.split('\n');

/** `12/21/2026 6:00:00 AM`. */
function usTime(ms: number): string {
  const [year, month, day] = new Date(ms).toISOString().slice(0, 10).split('-');
  const hour = new Date(ms).getUTCHours();
  return `${month}/${day}/${year} ${hour % 12 || 12}:00:00 ${hour < 12 ? 'AM' : 'PM'}`;
}

/** A file of flows with these for every hour of a span, in which only the UTC time matters. */
function flowFile(flows: Record<string, Record<string, number>>, start: string, hours: number) {
  const lines = Object.entries(flows).flatMap(([authority, ties]) =>
    Array.from({ length: hours }, (_, hour) =>
      Object.entries(ties).map(([neighbor, mw]) => {
        const end = usTime(utc(start) + (hour + 1) * HOUR_MS);
        return `${authority},,,${neighbor},${mw},,${end},,`;
      }),
    ).flat(),
  );
  return `${[FLOW_HEADER, ...lines].join('\n')}\n`;
}

const FILES = {
  BALANCE_2024_Jan_Jun: eiaFixture('eia-balance-2024-jan-jun.csv'),
  BALANCE_2026_Jul_Dec: eiaFixture('eia-balance-2026-jul-dec.csv'),
  INTERCHANGE_2024_Jan_Jun: FLOWS_2024,
  INTERCHANGE_2026_Jul_Dec: FLOWS_2026,
};
const openEia = (files: Record<string, Site | string> = {}) =>
  openGrid(NOW, {
    [HOSTS.eiaFiles]: eiaHost({ ...FILES, ...files }),
    [HOSTS.nyiso]: nyisoSite(NOW),
  });

const withoutFlows = (result: Result) =>
  Object.fromEntries(Object.entries(result).filter(([name]) => !name.startsWith('neighbor')));

/** Three hours of the cold snap of January 2024, with the area's peak in the middle. */
const PEAK = { regions: ['BPAT'], start: '2024-01-13T09:00', end: '2024-01-13T12:00' };

describe('flows beside demand', () => {
  it('are those EIA has for the hour, which add up to its net interchange', async () => {
    const { notice, results } = loadIn(
      await openEia().run(getLoadTool, { ...PEAK, include_neighbors: true }),
    );
    const result = only({ results });
    expect(result.neighbor_outcome).toBe('ok');
    expect(result.neighbor_rows).toHaveLength(3);
    const peak = result.neighbor_rows?.[1];
    expect(peak).toEqual({
      interval_start: '2024-01-13T18:00:00Z',
      interval_start_local: '2024-01-13T10:00:00-08:00',
      mw: {
        AVA: 1304,
        AVRN: -177,
        BANC: -1408,
        BCHA: 85,
        CHPD: -677,
        CISO: -2154,
        DOPD: 108,
        GCPD: -143,
        GRID: 14,
        IPCO: -168,
        LDWP: 0,
        NEVP: 0,
        NWMT: -676,
        PACW: 1782,
        PGE: 2660,
        PSEI: 3903,
        SCL: 1179,
        TPWR: 512,
      },
    });
    expect(Object.values(peak?.mw ?? {}).reduce((sum, mw) => sum + mw)).toBe(6_144);
    expect(result.rows?.[1]).toMatchObject({ net_interchange_mw: 6_144 });
    expect(result).not.toHaveProperty('neighbor_hours_apart');
    expect(notice).toContain(SIGNS);
  });

  it('are summed up for each neighbor, the largest first whichever way it goes', async () => {
    const result = only(
      loadIn(await openEia().run(getLoadTool, { ...PEAK, include_neighbors: true })),
    );
    expect(result.neighbors).toHaveLength(18);
    expect(result.neighbors?.[0]).toMatchObject({ id: 'PSEI', hours: 3, mean_mw: 3_903.333 });
    // 1,985, 2,154, and 1,932 MW came from California.
    expect(result.neighbors?.find(({ id }) => id === 'CISO')).toEqual({
      id: 'CISO',
      name: 'California ISO',
      is_region: true,
      hours: 3,
      mean_mw: -2_023.667,
      largest_import: {
        mw: -2_154,
        interval_start: '2024-01-13T18:00:00Z',
        interval_start_local: '2024-01-13T10:00:00-08:00',
      },
    });
    const sizes = result.neighbors?.map(({ mean_mw = 0 }) => Math.abs(mean_mw)) ?? [];
    expect(sizes).toEqual(sizes.toSorted((a, b) => b - a));
    expect(result.neighbors?.find(({ id }) => id === 'BCHA')).toMatchObject({
      name: 'British Columbia Hydro and Power Authority',
      is_region: false,
    });
    expect(result.neighbor_sources).toMatchObject([
      { source: 'EIA', basis: 'eia_as_reported', url: expect.stringContaining('INTERCHANGE_2024') },
    ]);
  });

  it('are not asked for, nor anything said of them, without the option', async () => {
    const grid = openEia();
    const plain = loadIn(await grid.run(getLoadTool, PEAK));
    expect(grid.asked()).toEqual(['www.eia.gov sixMonthFiles/EIA930_BALANCE_2024_Jan_Jun.csv']);
    expect(Object.keys(only(plain)).filter((name) => name.startsWith('neighbor'))).toEqual([]);
    expect(plain.notice).not.toContain('neighbors');
    const both = loadIn(await grid.run(getLoadTool, { ...PEAK, include_neighbors: true }));
    expect(grid.asked()).toEqual(['www.eia.gov sixMonthFiles/EIA930_INTERCHANGE_2024_Jan_Jun.csv']);
    expect(withoutFlows(only(both))).toEqual(only(plain));
  });

  it('count the hours that add up to something else, and leave out one with a blank', async () => {
    // From 6,221, 6,144, and 6,111 MW: 700 more in the first hour, 600 more in the second, which is
    // within 10%, and a blank in place of -1,932 in the third.
    const file = FLOWS_2024.replace(/^(BPAT,01\/13\/2024,10,PSEI,)3902/m, '$14602')
      .replace(/^(BPAT,01\/13\/2024,11,PSEI,)3903/m, '$14503')
      .replace(/^(BPAT,01\/13\/2024,12,CISO,)-1932/m, '$1');
    const result = only(
      loadIn(
        await openEia({ INTERCHANGE_2024_Jan_Jun: file }).run(getLoadTool, {
          ...PEAK,
          include_neighbors: true,
        }),
      ),
    );
    expect(result.neighbor_hours_apart).toBe(1);
    expect(result.neighbor_rows?.[2]?.mw).not.toHaveProperty('CISO');
    expect(result.neighbors?.find(({ id }) => id === 'CISO')).toMatchObject({ hours: 2 });
  });
});

describe('flows by the hour', () => {
  it('follow the page of demand, and change nothing about its pages', async () => {
    const grid = openEia();
    const page = async (paging: object, include_neighbors: boolean) =>
      loadIn(await grid.run(getLoadTool, { ...PEAK, ...paging, include_neighbors }));
    const second = await page({ limit: 1, offset: 1 }, true);
    expect(only(second).neighbor_rows?.map(({ interval_start }) => interval_start)).toEqual([
      '2024-01-13T18:00:00Z',
    ]);
    // The summary is of the window, whatever the page.
    expect(only(second).neighbors?.[0]).toMatchObject({ hours: 3 });
    expect(second.next_offset).toBe(2);
    expect((await page({ limit: 1, offset: 1 }, false)).next_offset).toBe(2);
    expect(only(await page({ offset: 3 }, true))).toMatchObject({ rows: [], neighbor_rows: [] });
  });

  it('are those of the clock hours that 5-minute rows touch', async () => {
    const grid = openEia({
      BALANCE_2026_Jul_Dec: balanceFile([]),
      INTERCHANGE_2026_Jul_Dec: flowFile(
        { NYIS: { PJM: -2_000, IESO: 300 } },
        '2026-12-21T05:00Z',
        24,
      ),
    });
    const ask = { regions: ['New York'], start: '2026-12-21', end: '2026-12-21' };
    const hoursAt = async (offset: number) => {
      const native = { ...ask, interval: 'native', limit: 24, offset, include_neighbors: true };
      const result = only(loadIn(await grid.run(getLoadTool, native)));
      expect(result.rows).toHaveLength(24);
      return result.neighbor_rows?.map(({ interval_start }) => interval_start.slice(11, 16));
    };
    expect(await hoursAt(0)).toEqual(['05:00', '06:00']);
    expect(await hoursAt(6)).toEqual(['05:00', '06:00', '07:00']);
  });
});

describe('flows of a region without a row of demand', () => {
  /** Two hours for which AVRN, which only generates, has flows. */
  const AVRN = { regions: ['AVRN'], start: '2026-12-23T06:00Z', end: '2026-12-23T08:00Z' };
  const startsOf = ({ neighbor_rows }: Result) =>
    neighbor_rows?.map(({ interval_start }) => interval_start.slice(11, 16));

  it('have pages of their own, by the same limit and offset', async () => {
    const grid = openEia();
    const page = async (offset: number) =>
      loadIn(await grid.run(getLoadTool, { ...AVRN, include_neighbors: true, limit: 1, offset }));
    const first = await page(0);
    expect(startsOf(only(first))).toEqual(['06:00']);
    expect(first).toMatchObject({ next_offset: 1, truncated: true, shown: 1, cap: 1 });
    const last = await page(1);
    expect(startsOf(only(last))).toEqual(['07:00']);
    expect(last).not.toHaveProperty('next_offset');
    expect(last).not.toHaveProperty('truncated');
    const past = await page(2);
    expect(startsOf(only(past))).toEqual([]);
    expect(past.notice).toContain('There are no rows at offset 2: the longest series has 2.');
  });

  it('turn the page with the rows of a region that has some', async () => {
    const grid = openEia({
      BALANCE_2026_Jul_Dec: balanceFile([{ key: 'BPAT', start: AVRN.start, end: AVRN.end }]),
    });
    const ask = { ...AVRN, regions: ['AVRN', 'BPAT'], include_neighbors: true };
    const page = { limit: 1, offset: 1 };
    const { next_offset, results } = loadIn(await grid.run(getLoadTool, { ...ask, ...page }));
    expect(results.map(({ rows }) => rows?.length)).toEqual([0, 1]);
    expect(results.map(startsOf)).toEqual([['07:00'], ['07:00']]);
    expect(next_offset).toBeUndefined();
  });

  it('offer no next page while the demand may still come', async () => {
    const grid = openEia({ BALANCE_2024_Jan_Jun: down });
    const ask = { ...PEAK, include_neighbors: true, limit: 2 };
    const data = loadIn(await grid.run(getLoadTool, ask));
    expect(startsOf(only(data))).toEqual(['17:00', '18:00']);
    expect(data).toMatchObject({ truncated: true, shown: 2 });
    expect(data).not.toHaveProperty('next_offset');
    expect(data.notice).toContain('Pages are off while EIA has a gap that may fill.');
  });

  it('offer no next page while more of the flows may come', async () => {
    const window = { start: '2024-06-30T00:00Z', end: '2024-07-02T00:00Z' };
    const grid = openEia({
      BALANCE_2024_Jul_Dec: balanceFile([]),
      INTERCHANGE_2024_Jan_Jun: flowFile({ AVRN: { BPAT: 66 } }, '2024-06-29T07:00Z', 48),
      INTERCHANGE_2024_Jul_Dec: down,
    });
    const ask = { regions: ['AVRN'], ...window, include_neighbors: true, limit: 2 };
    const data = loadIn(await grid.run(getLoadTool, ask));
    expect(only(data)).toMatchObject({ outcome: 'no_data', neighbor_outcome: 'partial' });
    expect(startsOf(only(data))).toEqual(['00:00', '01:00']);
    expect(data).not.toHaveProperty('next_offset');
    expect(data.notice).toContain('Pages are off while EIA has a gap that may fill.');
  });
});

describe('flows that end before the demand asked for', () => {
  it('say how far they run, and leave the demand as it is', async () => {
    const grid = openEia();
    const ask = { regions: ['PJM'], start: '2026-12-23T05:00Z', end: '2026-12-23T09:00Z' };
    const [plain, result] = [false, true].map(async (include_neighbors) =>
      only(loadIn(await grid.run(getLoadTool, { ...ask, include_neighbors }))),
    );
    const flows = await result;
    expect(flows).toMatchObject({
      neighbor_outcome: 'no_data',
      neighbors: [],
      neighbor_rows: [],
      neighbor_guidance:
        "EIA's flows between PJM and its neighbors run through 2026-12-23T05:00:00Z. Ask for a window that ends by then.",
      neighbor_gaps: [
        {
          start: '2026-12-23T05:00:00Z',
          end: '2026-12-23T09:00:00Z',
          reason: 'not_published_yet',
          available_through: '2026-12-23T05:00:00Z',
        },
      ],
    });
    expect(withoutFlows(flows ?? { outcome: '' })).toEqual(await plain);
  });

  it('are whole where they were filed, with the rest of the window still to come', async () => {
    const ask = { regions: ['BPAT'], start: '2026-12-23T06:00Z', end: '2026-12-24T06:00Z' };
    const result = only(
      loadIn(await openEia().run(getLoadTool, { ...ask, include_neighbors: true })),
    );
    expect(result).toMatchObject({
      neighbor_outcome: 'ok',
      neighbor_gaps: [{ available_through: '2026-12-23T08:00:00Z', reason: 'not_published_yet' }],
    });
    expect(result).not.toHaveProperty('neighbor_guidance');
    expect(result.neighbors?.[0]).toMatchObject({ hours: 2 });
  });
});

describe('a region that', () => {
  it('is a part of an authority has none, and nothing is asked for it', async () => {
    const day = { start: '2026-12-21T05:00Z', end: '2026-12-22T05:00Z' };
    const grid = openEia({
      SUBREGION_2026_Jul_Dec: subRegionFile([{ key: 'PJM:CE', ...day }]),
    });
    const ask = { regions: ['PJM:CE'], ...day };
    const result = only(loadIn(await grid.run(getLoadTool, { ...ask, include_neighbors: true })));
    expect(result).toMatchObject({
      neighbor_outcome: 'no_data',
      neighbor_guidance: 'EIA publishes flows for whole balancing authorities only. Ask for PJM.',
    });
    expect(result).not.toHaveProperty('neighbors');
    expect(grid.asked().filter((name) => name.includes('INTERCHANGE'))).toEqual([]);
  });

  it('only generates has flows beside no demand', async () => {
    const ask = { regions: ['AVRN'], start: '2026-12-23T06:00Z', end: '2026-12-23T08:00Z' };
    const result = only(
      loadIn(await openEia().run(getLoadTool, { ...ask, include_neighbors: true })),
    );
    expect(result).toMatchObject({ outcome: 'no_data', neighbor_outcome: 'ok', rows: [] });
    // 66 and 135 MW to BPAT, 257 and 259 to PACW.
    expect(result.neighbors?.map(({ id, mean_mw }) => [id, mean_mw])).toEqual([
      ['PACW', 258],
      ['BPAT', 100.5],
    ]);
    expect(result.neighbor_rows).toMatchObject([
      { interval_start: '2026-12-23T06:00:00Z', mw: { PACW: 257, BPAT: 66 } },
      { interval_start: '2026-12-23T07:00:00Z', mw: { PACW: 259, BPAT: 135 } },
    ]);
  });

  it('is one of ten shares one download with them, also when named twice', async () => {
    const keys = ['PJM', 'BPAT', 'CISO', 'DUK', 'MISO', 'SOCO', 'TVA', 'AZPS', 'PSCO'];
    const flows = Object.fromEntries(keys.map((key) => [key, { AVA: 10 }]));
    const grid = openEia({
      INTERCHANGE_2026_Jul_Dec: flowFile(flows, '2026-12-20T05:00Z', 72),
    });
    const { results } = loadIn(
      await grid.run(getLoadTool, {
        regions: [...keys, 'Bonneville'],
        start: '2026-12-21',
        end: '2026-12-21',
        source: 'eia',
        include_neighbors: true,
      }),
    );
    expect(results.map(({ neighbors }) => neighbors?.[0]?.hours)).toEqual(Array(10).fill(24));
    expect(results[9]?.neighbors).toEqual(results[1]?.neighbors);
    expect(grid.asked().filter((name) => name.includes('INTERCHANGE'))).toHaveLength(1);
  });
});

describe('flows that do not come', () => {
  /** A body that gives the start of the file and then nothing. */
  const stalled: Site = (_, { signal }) =>
    new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(FLOWS_2024.slice(0, 2_000)));
          signal.addEventListener('abort', () => controller.error(signal.reason), { once: true });
        },
      }),
    );

  it.each<[string, Site, string]>([
    ['a 503', down, 'upstream_unavailable'],
    ['a page', noSuchFile, 'upstream_unavailable'],
    ['a file cut inside a row', eiaFile(FLOWS_2024.slice(0, -40)), 'upstream_unavailable'],
    ['a body that stalls', stalled, 'upstream_unavailable'],
  ])('for %s leave the demand whole', async (_, site, outcome) => {
    const plain = only(loadIn(await openEia().run(getLoadTool, PEAK)));
    const grid = openEia({ INTERCHANGE_2024_Jan_Jun: site });
    const result = only(loadIn(await grid.run(getLoadTool, { ...PEAK, include_neighbors: true })));
    expect(result).toMatchObject({
      outcome: 'ok',
      rows: plain.rows,
      summary: plain.summary,
      neighbor_outcome: outcome,
      neighbors: [],
      neighbor_rows: [],
    });
    expect(result.neighbor_guidance).toBe(
      'EIA did not answer. Call again for this item in a few minutes.',
    );
  });

  it('for want of time leave the demand whole', async () => {
    const whole = eiaFile(FILES.BALANCE_2024_Jan_Jun);
    // Two failures after 19.9 seconds each, then the file: less is left of the 45 than flows take.
    let tries = 0;
    const slow: Site = async (url, request) =>
      after(
        ++tries < 3 ? 19_900 : 2_000,
        tries < 3 ? (down(url, request) as Response) : await whole(url, request),
        request,
      );
    const grid = openEia({ BALANCE_2024_Jan_Jun: slow });
    const result = only(loadIn(await grid.run(getLoadTool, { ...PEAK, include_neighbors: true })));
    expect(result).toMatchObject({ outcome: 'ok', neighbor_outcome: 'partial', neighbors: [] });
    expect(result.neighbor_gaps).toMatchObject([{ reason: 'time_budget' }]);
    expect(result.neighbor_guidance).toContain('Send the same call again');
    expect(grid.asked().filter((name) => name.includes('INTERCHANGE'))).toEqual([]);
  });

  it('are still given when it is the demand that fails', async () => {
    const grid = openEia({ BALANCE_2024_Jan_Jun: down });
    const result = only(loadIn(await grid.run(getLoadTool, { ...PEAK, include_neighbors: true })));
    expect(result).toMatchObject({ outcome: 'upstream_unavailable', neighbor_outcome: 'ok' });
    expect(result.neighbors).toHaveLength(18);
  });
});
