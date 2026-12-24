/**
 * @fileoverview An EIA key that is refused partway through a demand call: the regions whose request
 * was answered are whole, the others end with EIA's files and say that the key has to work, and the
 * key itself is in nothing that a caller or a log is given.
 * @module tests/mcp-server/tools/definitions/get-load-refused-key
 */

import { logger } from '@cyanheads/mcp-ts-core/utils';
import { describe, expect, it, vi } from 'vitest';
import { getLoadTool } from '@/mcp-server/tools/definitions/get-load.tool.js';
import { restoreClockAfterEach, utc, withoutZeroSeconds } from '../../../helpers/clock.js';
import { apiWith, hourly } from '../../../helpers/eia-api.js';
import { type Site, steps } from '../../../helpers/market.js';
import { expectSame } from '../../../helpers/tool-sites.js';
import { status } from '../../../helpers/upstream.js';
import {
  balanceFile,
  eiaDemand,
  eiaHost,
  HOSTS,
  openGrid,
  subRegionFile,
} from '../../../helpers/whole-grid.js';

restoreClockAfterEach();

/** 17:15 on a Wednesday in New York. EIA's files end with the 21st. */
const NOW = '2026-12-23T22:15Z';
const KEY = 'MADE-UP-KEY-7f3a';
const FILES = { start: '2026-07-01T04:00Z', end: '2026-12-22T05:00Z' };
/** The last hour that the API has. */
const API_END = '2026-12-23T21:00Z';

const rows = hourly('2026-01-01T05:00Z', API_END, (period) => [
  { respondent: 'PJM', type: 'D', value: String(90_000 + Number(period.slice(-2))) },
  { respondent: 'PJM', type: 'DF', value: '91000' },
  { respondent: 'PJM', type: 'TI', value: '-100' },
  { parent: 'PJM', subba: 'CE', value: '9000' },
]);

/** Answers the first request and refuses the rest, repeating each with its key as EIA does. */
function refusingAfterFirst(): Site {
  let count = 0;
  return (url, request) =>
    ++count === 1
      ? apiWith(rows)(url, request)
      : new Response(
          JSON.stringify({
            error: { code: 'API_KEY_INVALID', message: `The key ${KEY} is not valid.` },
            request: { params: Object.fromEntries(url.searchParams) },
          }),
          { status: 403, headers: { 'content-type': 'application/json' } },
        );
}

const open = (files: Record<string, string | Site> = {}) =>
  openGrid(
    NOW,
    {
      [HOSTS.eiaApi]: refusingAfterFirst(),
      [HOSTS.eiaFiles]: eiaHost({
        BALANCE_2026_Jul_Dec: balanceFile([{ key: 'PJM', ...FILES }]),
        SUBREGION_2026_Jul_Dec: subRegionFile([{ key: 'PJM:CE', ...FILES }]),
        ...files,
      }),
    },
    { eiaApiKey: KEY },
  );

/** Every line logged from here on, at any level. */
function catchLog(): () => string {
  const logged = (['debug', 'info', 'notice', 'warning', 'error'] as const).map((level) =>
    vi.spyOn(logger, level),
  );
  return () => JSON.stringify(logged.flatMap((level) => level.mock.calls));
}

const NEEDS_KEY =
  "EIA's keyless files run through 2026-12-22T05:00:00Z. Ask for a window ending by then, or have the operator of this server set a working EIA_API_KEY to add later hours.";

interface Result {
  gaps: { end: string; reason: string; start: string }[];
  rows: { demand_mw?: number; interval_start: string }[];
  sources: { report: string }[];
}
const startsOf = ({ rows: own }: Result): string[] =>
  own.map(({ interval_start }) => withoutZeroSeconds(interval_start));

describe('a key that EIA refuses after its first answer', () => {
  it('leaves the region that was answered whole, and ends the other with the files', async () => {
    const logged = catchLog();
    const grid = open();
    const surfaces = await grid.run(getLoadTool, {
      // Demand of an authority and of a part of it are in two tables of the API.
      regions: ['PJM', 'Chicago'],
      start: '2026-12-21',
      end: '2026-12-23',
      limit: 100,
    });
    expectSame(surfaces);
    expect(grid.asked().filter((line) => line.startsWith(HOSTS.eiaApi))).toHaveLength(2);

    const [pjm, chicago] = surfaces.structured.results as [Result, Result];
    expect(pjm).toMatchObject({
      outcome: 'ok',
      rows_total: 64,
      gaps: [{ start: '2026-12-23T21:00:00Z', reason: 'not_published_yet' }],
    });
    expect(startsOf(pjm)).toEqual(steps('2026-12-21T05:00Z', API_END, 60));
    expect(pjm.rows.at(-1)).toMatchObject({ demand_mw: 90_021 });
    expect(pjm).not.toHaveProperty('guidance');

    expect(chicago).toMatchObject({
      region: { id: 'PJM:CE' },
      outcome: 'partial',
      rows_total: 24,
      available_through: '2026-12-22T05:00:00Z',
      gaps: [
        {
          start: '2026-12-22T05:00:00Z',
          end: '2026-12-24T05:00:00Z',
          reason: 'needs_eia_key',
          available_through: '2026-12-22T05:00:00Z',
        },
      ],
      guidance: NEEDS_KEY,
    });
    expect(startsOf(chicago)).toEqual(steps('2026-12-21T05:00Z', '2026-12-22T05:00Z', 60));
    expect(chicago.rows.at(-1)).toMatchObject({ demand_mw: eiaDemand(utc('2026-12-22T04:00Z')) });

    for (const side of [JSON.stringify(surfaces.structured), surfaces.text, logged()]) {
      expect(side).not.toContain(KEY);
    }
    // Whoever runs the server is told, by the name of the setting.
    expect(logged()).toContain('EIA refused the key in EIA_API_KEY.');
  });

  it('keeps the first page when the newest file failed too', async () => {
    const grid = open({ BALANCE_2026_Jul_Dec: status(503) });
    const surfaces = await grid.run(getLoadTool, {
      regions: ['PJM'],
      start: '2026-07-01',
      end: '2026-12-23',
      limit: 5,
    });
    expectSame(surfaces);
    const [pjm] = surfaces.structured.results as [Result];
    expect(pjm).toMatchObject({ outcome: 'partial', rows_total: 1_666 });
  });

  it('keeps the rows of the files when it is one region’s second page that is refused', async () => {
    const logged = catchLog();
    // Half a year that its file can't give takes three pages of the API.
    const grid = open({ BALANCE_2026_Jan_Jun: status(503) });
    const surfaces = await grid.run(getLoadTool, {
      regions: ['PJM'],
      start: '2026-01-02',
      end: '2026-12-23',
      limit: 5,
      offset: 0,
    });
    expectSame(surfaces);
    const [pjm] = surfaces.structured.results as [Result & { guidance: string }];
    expect(pjm).toMatchObject({ outcome: 'partial' });
    // The first page, 1,666 hours of three values each, was answered.
    expect(startsOf(pjm)[0]).toBe('2026-01-02T05:00Z');
    expect(pjm.gaps[0]).toMatchObject({
      start: '2026-03-12T15:00:00Z',
      end: '2026-07-01T04:00:00Z',
      reason: 'upstream_unavailable',
    });
    expect(pjm.gaps.at(-1)).toMatchObject({
      start: '2026-12-22T05:00:00Z',
      end: '2026-12-24T05:00:00Z',
      reason: 'needs_eia_key',
    });
    expect(pjm.sources.map(({ report }) => report)).toContain(
      'Form EIA-930 balancing authorities, Jul-Dec 2026',
    );
    expect(pjm.guidance).toContain(NEEDS_KEY);
    for (const side of [JSON.stringify(surfaces.structured), surfaces.text, logged()]) {
      expect(side).not.toContain(KEY);
    }
  });
});
