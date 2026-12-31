/**
 * @fileoverview EIA file provenance and measurement caveats through every caller.
 * @module tests/mcp-server/tools/definitions/eia-notices
 */

import { describe, expect, it, vi } from 'vitest';
import { findPriceSpikesTool } from '@/mcp-server/tools/definitions/find-price-spikes.tool.js';
import { getGenerationTool } from '@/mcp-server/tools/definitions/get-generation.tool.js';
import { getLoadTool } from '@/mcp-server/tools/definitions/get-load.tool.js';
import { HOUR_MS, restoreClockAfterEach, startCall } from '../../../helpers/clock.js';
import { eiaFile, eiaFixture } from '../../../helpers/eia.js';
import { siteWith } from '../../../helpers/isone.js';
import { range } from '../../../helpers/market.js';
import { expectSame } from '../../../helpers/tool-sites.js';
import { status } from '../../../helpers/upstream.js';
import {
  balanceFile,
  eiaHost,
  HOSTS,
  openGrid,
  subRegionFile,
} from '../../../helpers/whole-grid.js';

restoreClockAfterEach();

const NOW = '2026-12-23T18:00:00Z';
const DAY = { regions: ['ISNE'], start: '2026-11-01', end: '2026-11-01', source: 'eia' };
const BALANCE = eiaFixture('eia-balance-2026-jul-dec.csv');
const FILE = 'BALANCE_2026_Jul_Dec';
const open = () =>
  openGrid(NOW, {
    [HOSTS.eiaFiles]: eiaHost({ [FILE]: BALANCE }),
    'www.iso-ne.com': siteWith(),
  });

describe('the source used to answer a call', () => {
  it('keeps the publication and retrieval times distinct across the repeated hour', async () => {
    const result = await open().run(getLoadTool, DAY);
    expectSame(result);
    expect(result.structured).toMatchObject({
      results: [
        {
          outcome: 'ok',
          rows_total: 25,
          sources: [
            expect.objectContaining({
              published_at: '2026-12-23T15:43:54Z',
              retrieved_at: NOW,
            }),
          ],
        },
      ],
    });
    expect(result.text).not.toContain('refresh');
  });

  it('does not renew a failed refresh or lose the original source', async () => {
    const grid = open();
    const first = await grid.run(getLoadTool, DAY);
    grid.sites[HOSTS.eiaFiles] = eiaHost({
      [FILE]: eiaFile('bad,header\n', 'Wed, 23 Dec 2026 18:30:00 GMT'),
    });
    vi.advanceTimersByTime(HOUR_MS);
    const held = await grid.run(getLoadTool, DAY);
    expectSame(held);
    expect(held.structured.results).toEqual(first.structured.results);
    expect(held.structured.notice).toContain('could not refresh');
    expect(held.structured.notice).toContain('2026-12-23T15:43:54Z');
    vi.advanceTimersByTime(23 * HOUR_MS - 1);
    const last = await grid.run(getGenerationTool, DAY);
    expectSame(last);
    expect(last.structured.notice).toContain('could not refresh');
    vi.advanceTimersByTime(1);
    expect((await grid.run(getLoadTool, DAY)).isError).toBe(true);
    grid.sites[HOSTS.eiaFiles] = eiaHost({
      [FILE]: eiaFile(BALANCE, 'Thu, 24 Dec 2026 15:43:54 GMT'),
    });
    const fresh = await grid.run(getLoadTool, DAY);
    expectSame(fresh);
    expect(fresh.text).not.toContain('could not refresh');
    expect(fresh.structured).toMatchObject({
      results: [{ sources: [expect.objectContaining({ published_at: '2026-12-24T15:43:54Z' })] }],
    });
  });

  it('uses the file after a failed HEAD, then retries when the source returns', async () => {
    const grid = open();
    await grid.run(getLoadTool, DAY);
    vi.advanceTimersByTime(HOUR_MS);
    grid.sites[HOSTS.eiaFiles] = status(403);
    const reply = await grid.run(getGenerationTool, DAY);
    expectSame(reply);
    expect(reply.text).toContain('could not refresh');
    grid.sites[HOSTS.eiaFiles] = eiaHost({ [FILE]: BALANCE });
    const fresh = await grid.run(getLoadTool, DAY);
    expectSame(fresh);
    expect(fresh.text).not.toContain('could not refresh');
  });

  it('never substitutes a held file for cancellation', async () => {
    const grid = open();
    await grid.run(getLoadTool, DAY);
    vi.advanceTimersByTime(HOUR_MS);
    const { call, leave } = startCall();
    const reason = new DOMException('Cancelled', 'AbortError');
    grid.sites[HOSTS.eiaFiles] = () => {
      leave(reason);
      return new Response(null, { status: 503 });
    };
    await expect(
      grid.load(['ISNE'], range('2026-11-01T04:00Z', '2026-11-01T05:00Z'), {
        changes: call,
        source: 'eia',
      }),
    ).rejects.toBe(reason);
  });

  it('names the retrieval time without inventing a publication date in spike context', async () => {
    const grid = open();
    grid.sites[HOSTS.eiaFiles] = () => new Response(BALANCE);
    const first = await grid.run(getLoadTool, DAY);
    expectSame(first);
    expect(first.text).not.toContain('published_at');
    vi.advanceTimersByTime(HOUR_MS);
    grid.sites[HOSTS.eiaFiles] = status(403);
    const scan = await grid.run(findPriceSpikesTool, {
      where: ['ISO-NE'],
      start: DAY.start,
      end: DAY.end,
      limit: 1,
    });
    expectSame(scan);
    expect(scan.structured).toMatchObject({
      markets: [
        {
          events: [
            expect.objectContaining({
              context_guidance: expect.stringContaining('retrieved at 2026-12-23T18:00:00Z'),
            }),
          ],
        },
      ],
    });
    expect(scan.text.match(/could not refresh/g)).toHaveLength(1);
  });

  it('identifies held sub-region and interchange reports separately', async () => {
    const grid = open();
    const [header] = eiaFixture('eia-interchange-2026-jul-dec.csv').split('\n');
    const ties = `${header}\nISNE,,,HQT,42,,11/01/2026 5:00:00 AM,,\n`;
    const zones = subRegionFile([
      { key: 'NYIS:ZONJ', start: '2026-11-01T04:00Z', end: '2026-11-01T05:00Z' },
    ]);
    grid.sites[HOSTS.eiaFiles] = eiaHost({
      [FILE]: BALANCE,
      INTERCHANGE_2026_Jul_Dec: ties,
      SUBREGION_2026_Jul_Dec: zones,
    });
    const args = {
      ...DAY,
      regions: ['ISNE', 'NYIS:ZONJ'],
      include_neighbors: true,
      start: '2026-11-01T04:00Z',
      end: '2026-11-01T05:00Z',
    };
    const first = await grid.run(getLoadTool, args);
    expectSame(first);
    expect(first.structured).toMatchObject({
      results: [{ neighbor_rows: [{ mw: { HQT: 42 } }] }, { rows_total: 1 }],
    });
    vi.advanceTimersByTime(HOUR_MS);
    grid.sites[HOSTS.eiaFiles] = status(403);
    const held = await grid.run(getLoadTool, args);
    expectSame(held);
    expect(held.structured.results).toEqual(first.structured.results);
    expect(String(held.structured.notice).match(/could not refresh/g)).toHaveLength(3);
    expect(String(held.structured.notice).match(/more net exports/g)).toHaveLength(1);
    const uncovered = await grid.run(getLoadTool, { ...args, regions: ['PJM'] });
    expectSame(uncovered);
    expect(uncovered.structured).toMatchObject({
      results: [{ neighbor_outcome: 'upstream_unavailable' }],
    });
    expect(uncovered.text).not.toContain('could not refresh Form EIA-930 interchange');
  });
});

describe('the 2026 New England discrepancy', () => {
  it('warns for the Quebec flow even when the demand file has no interchange', async () => {
    const [header] = eiaFixture('eia-interchange-2026-jul-dec.csv').split('\n');
    const start = '2026-11-01T04:00Z';
    const end = '2026-11-01T05:00Z';
    const grid = openGrid(NOW, {
      [HOSTS.eiaFiles]: eiaHost({
        [FILE]: balanceFile([{ key: 'ISNE', start, end }]),
        INTERCHANGE_2026_Jul_Dec: `${header}\nISNE,,,HQT,-120,,11/01/2026 5:00:00 AM,,\n`,
      }),
    });
    const result = await grid.run(getLoadTool, { ...DAY, start, end, include_neighbors: true });
    expectSame(result);
    expect(result.structured).toMatchObject({
      results: [{ neighbor_rows: [{ mw: { HQT: -120 } }] }],
    });
    expect(result.text).toContain('more net exports');
  });

  it('keeps the warning off spike context showing only demand', async () => {
    const [header = '', ...lines] = BALANCE.trimEnd().split(/\r?\n/);
    const demandOnly = [
      header,
      ...lines.map((line) =>
        line
          .split(',')
          .map((value, index) => (index >= 16 ? '' : value))
          .join(','),
      ),
    ].join('\n');
    const grid = open();
    grid.sites[HOSTS.eiaFiles] = eiaHost({ [FILE]: `${demandOnly}\n` });
    const scan = await grid.run(findPriceSpikesTool, {
      where: ['ISO-NE'],
      start: DAY.start,
      end: DAY.end,
      limit: 1,
    });
    expectSame(scan);
    expect(scan.text).toContain('demand_mw');
    expect(scan.text).not.toContain('more net exports');
  });

  it.each([
    ['2026-01-16T04:00Z', '2026-01-16T05:00Z', false],
    ['2026-01-16T05:00Z', '2026-01-16T06:00Z', true],
    ['2026-12-24T04:00Z', '2026-12-24T05:00Z', true],
    ['2026-12-24T05:00Z', '2026-12-24T06:00Z', false],
  ] as const)('checks contributing intervals starting %s', async (start, end, inside) => {
    const file = balanceFile(['ISNE', 'PJM'].map((key) => ({ key, start, end })));
    const grid = openGrid('2026-12-30T18:00Z', {
      [HOSTS.eiaFiles]: eiaHost({ BALANCE_2026_Jan_Jun: file, [FILE]: file }),
    });
    for (const region of ['ISNE', 'PJM']) {
      const args = { ...DAY, start, end, regions: [region] };
      const generation = await grid.run(getGenerationTool, args);
      expectSame(generation);
      expect(generation.structured).toMatchObject({ results: [{ rows_total: 1 }] });
      expect(generation.text.includes('more net exports')).toBe(inside && region === 'ISNE');
      const load = await grid.run(getLoadTool, args);
      expectSame(load);
      expect(load.text).not.toContain('more net exports');
    }
  });

  it('warns on the full window, even past the last page, and beside a spike', async () => {
    const grid = open();
    for (const tool of [getLoadTool, getGenerationTool]) {
      const result = await grid.run(tool, { ...DAY, offset: 25, limit: 1 });
      expectSame(result);
      expect(result.structured.notice).toContain('more net exports');
      expect(result.structured.notice).toContain('offset');
    }
    const scan = await grid.run(findPriceSpikesTool, {
      where: ['ISO-NE'],
      start: DAY.start,
      end: DAY.end,
      limit: 1,
    });
    expectSame(scan);
    expect(scan.structured).toMatchObject({
      markets: [
        {
          events: [
            expect.objectContaining({
              context_guidance: expect.stringContaining('more net exports'),
            }),
          ],
        },
      ],
    });
  });
});
