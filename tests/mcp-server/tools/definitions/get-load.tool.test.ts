/**
 * @fileoverview The demand tool from arguments to both sides of its result, over the real services
 * and a made-up network: the default day with its forecast, EIA's files and where they end, lists of
 * regions, pages, stored tables, and what is said when a region or a source has nothing.
 * @module tests/mcp-server/tools/definitions/get-load.tool
 */

import { describe, expect, it } from 'vitest';
import { getLoadTool } from '@/mcp-server/tools/definitions/get-load.tool.js';
import { restoreClockAfterEach } from '../../../helpers/clock.js';
import { eiaFixture } from '../../../helpers/eia.js';
import type { Site } from '../../../helpers/market.js';
import { sent, siteWith } from '../../../helpers/nyiso.js';
import { MIX, openSpp } from '../../../helpers/spp-portal.js';
import { only, toldError } from '../../../helpers/surfaces.js';
import { openTableStore, setCalendar } from '../../../helpers/table-store.js';
import { checkedData, nyisoSite } from '../../../helpers/tool-sites.js';
import { down } from '../../../helpers/upstream.js';
import {
  balanceFile,
  eiaHost,
  HOSTS,
  openGrid,
  outlookHost,
  subRegionFile,
  withFilledDemand,
} from '../../../helpers/whole-grid.js';

restoreClockAfterEach();

/** 17:15 on a Wednesday in New York. */
const NOW = '2026-12-23T22:15Z';
/** A day that is whole in EIA's files, which end with it. */
const DAY = { start: '2026-12-21', end: '2026-12-21' };

interface Result {
  available_through?: string;
  candidates?: { id: string }[];
  gaps?: { end: string; reason: string; start: string }[];
  guidance?: string;
  outcome: string;
  region?: { id: string; matched_on: string };
  requested: string;
  rows?: {
    day_ahead_forecast_mw?: number;
    demand_mw?: number;
    interval_start: string;
    minutes: number;
  }[];
  rows_total?: number;
  sources?: { basis: string; source: string }[];
  summary?: Record<string, unknown>;
  why?: string;
  window?: { end: string; start: string };
}
interface Load {
  dataset?: { row_count: number };
  deferred?: string[];
  next_offset?: number;
  notice?: string;
  results: Result[];
}

const loadIn = checkedData<Load>;

/** Hours of 2026-12-21 by local time in the east, the center, and the west. */
const DAYS = {
  eastern: { start: '2026-12-21T05:00Z', end: '2026-12-22T05:00Z' },
  central: { start: '2026-12-21T06:00Z', end: '2026-12-22T06:00Z' },
  pacific: { start: '2026-12-21T08:00Z', end: '2026-12-22T08:00Z' },
};
const eiaSite = (): Site =>
  eiaHost({
    BALANCE_2026_Jul_Dec: balanceFile([
      { key: 'CISO', ...DAYS.pacific },
      { key: 'DUK', ...DAYS.eastern },
      { key: 'ERCO', ...DAYS.central },
      { key: 'ISNE', ...DAYS.eastern },
      { key: 'NYIS', ...DAYS.eastern },
      { key: 'PJM', ...DAYS.eastern, forecastTo: '2026-12-23T05:00Z' },
      { key: 'SWPP', ...DAYS.central },
    ]),
    SUBREGION_2026_Jul_Dec: subRegionFile([
      { key: 'CISO:PGAE', ...DAYS.pacific },
      { key: 'ERCO:NCEN', ...DAYS.central },
      { key: 'NYIS:ZONJ', ...DAYS.eastern },
      { key: 'PJM:CE', ...DAYS.eastern },
    ]),
  });
const openAll = () =>
  openGrid(NOW, {
    [HOSTS.nyiso]: nyisoSite(NOW),
    [HOSTS.eiaFiles]: eiaSite(),
    [HOSTS.caisoOutlook]: outlookHost(NOW),
  });

describe('without a window', () => {
  it('is today, measured so far and forecast to its end', async () => {
    // The system's demand is 1,100 MW for every hour of the UTC day, and its forecast 1,000 and 7.
    const surfaces = await openAll().run(getLoadTool, { regions: ['New York'], limit: 100 });
    const result = only(loadIn(surfaces));
    expect(result).toMatchObject({
      outcome: 'ok',
      region: { id: 'NYIS', matched_on: 'alias' },
      // NYISO's forecast has six days.
      window: { start: '2026-12-23T05:00:00Z', end: '2026-12-29T05:00:00Z' },
      rows_total: 24,
      summary: {
        peak: {
          mw: 24_200,
          interval_start: '2026-12-23T22:00:00Z',
          interval_start_local: '2026-12-23T17:00:00-05:00',
          day_ahead_forecast_mw: 22_007,
          error_mw: 2_193,
        },
        forecast_peak: { mw: 23_007, interval_start: '2026-12-23T23:00:00Z' },
        // The hour of day over 207 intervals is 2,718 / 207 on average.
        mean_demand_mw: 14_443.478,
        mean_error_mw: 1_306.043,
        mean_absolute_error_mw: 1_306.043,
        error_rows: 207,
        error_forecast_kind: 'day_ahead',
        estimated_rows: 0,
      },
    });
    expect(result.rows?.[16]).toEqual({
      interval_start: '2026-12-23T21:00:00Z',
      interval_start_local: '2026-12-23T16:00:00-05:00',
      minutes: 60,
      segment: 0,
      demand_mw: 23_100,
      day_ahead_forecast_mw: 21_007,
      latest_forecast_mw: 21_007,
      error_mw: 2_093,
    });
    // Still to come, so a forecast and no error.
    expect(result.rows?.[18]).toEqual({
      interval_start: '2026-12-23T23:00:00Z',
      interval_start_local: '2026-12-23T18:00:00-05:00',
      minutes: 60,
      segment: 1,
      day_ahead_forecast_mw: 23_007,
      latest_forecast_mw: 23_007,
    });
    expect(surfaces.text).toContain('Net interchange comes only from EIA.');
  });

  it('ends for each region where its own forecasts do', async () => {
    const { results } = loadIn(
      await openAll().run(getLoadTool, { regions: ['California', 'New York'], limit: 1 }),
    );
    expect(results.map(({ window }) => window?.start)).toEqual([
      '2026-12-23T08:00:00Z',
      '2026-12-23T05:00:00Z',
    ]);
    expect(results.map(({ outcome }) => outcome)).toEqual(['ok', 'ok']);
  });
});

describe('a window without an end', () => {
  it('runs to each region’s own last forecast hour', async () => {
    const { results } = loadIn(
      await openAll().run(getLoadTool, {
        regions: ['PJM', 'New York', 'California'],
        start: '2026-12-21',
        limit: 1,
      }),
    );
    expect(results.map(({ window }) => window)).toEqual([
      { start: '2026-12-21T05:00:00Z', end: '2026-12-24T05:00:00Z' },
      { start: '2026-12-21T05:00:00Z', end: '2026-12-29T05:00:00Z' },
      { start: '2026-12-21T08:00:00Z', end: '2026-12-24T08:00:00Z' },
    ]);
    // Read over its own day too, and not over the first region's.
    expect(results.map(({ rows }) => rows?.[0]?.interval_start)).toEqual([
      '2026-12-21T05:00:00Z',
      '2026-12-21T05:00:00Z',
      '2026-12-21T08:00:00Z',
    ]);
  });
});

describe('demand from EIA', () => {
  it('has EIA’s own figures: demand, forecast, error, and net interchange', async () => {
    // PJM's rows of 2026-12-21 in EIA's file, saved on the 23rd.
    const grid = openGrid(NOW, {
      [HOSTS.eiaFiles]: eiaHost({
        BALANCE_2026_Jul_Dec: eiaFixture('eia-balance-20261221-three-regions.csv'),
      }),
    });
    const ask = { regions: ['PJM'], ...DAY, source: 'eia' };
    const result = only(loadIn(await grid.run(getLoadTool, ask)));
    expect(result.rows?.[0]).toEqual({
      interval_start: '2026-12-21T05:00:00Z',
      interval_start_local: '2026-12-21T00:00:00-05:00',
      minutes: 60,
      demand_mw: 93_516,
      day_ahead_forecast_mw: 90_412,
      error_mw: 3_104,
      net_interchange_mw: 1_089,
    });
    expect(result.summary).toMatchObject({
      peak: {
        mw: 106_183,
        interval_start: '2026-12-21T23:00:00Z',
        day_ahead_forecast_mw: 107_553,
        error_mw: -1_370,
      },
      mean_demand_mw: 99_285.083,
      mean_error_mw: -998.042,
      mean_absolute_error_mw: 2_714.792,
      error_rows: 24,
    });
    expect(result.sources).toMatchObject([{ source: 'EIA', basis: 'eia_adjusted' }]);
  });

  it('has no demand and no error for an hour whose 0 is contradicted, and keeps its forecast', async () => {
    const grid = openGrid(NOW, {
      [HOSTS.eiaFiles]: eiaHost({
        BALANCE_2026_Jul_Dec: eiaFixture('eia-balance-2026-jul-dec.csv'),
      }),
    });
    const window = { start: '2026-08-12T12:00Z', end: '2026-08-12T14:00Z' };
    const result = only(
      loadIn(await grid.run(getLoadTool, { regions: ['LGEE'], ...window, source: 'eia' })),
    );
    expect(result.rows?.[1]).toEqual({
      interval_start: '2026-08-12T13:00:00Z',
      interval_start_local: '2026-08-12T08:00:00-05:00',
      minutes: 60,
      day_ahead_forecast_mw: 4_511,
    });
    expect(result).toMatchObject({
      outcome: 'partial',
      summary: { mean_demand_mw: 4_280, error_rows: 1, estimated_rows: 0, minutes_covered: 60 },
      gaps: [{ start: '2026-08-12T13:00:00Z', reason: 'missing_upstream' }],
      guidance:
        'EIA has no usable figures for LGEE from 2026-08-12T13:00:00Z to 2026-08-12T14:00:00Z. Asking again will not add them.',
    });
  });

  it('stops with the files when there is no key, and says how far they go', async () => {
    const { results } = loadIn(
      await openAll().run(getLoadTool, {
        regions: ['PJM', 'Chicago'],
        start: '2026-12-21',
        end: '2026-12-22',
        limit: 48,
      }),
    );
    // The authority's forecast runs a day past its demand. A part of one has none.
    expect(results.map(({ outcome, rows_total }) => [outcome, rows_total])).toEqual([
      ['partial', 48],
      ['partial', 24],
    ]);
    for (const result of results) {
      expect(result).toMatchObject({
        available_through: '2026-12-22T05:00:00Z',
        gaps: [
          {
            start: '2026-12-22T05:00:00Z',
            end: '2026-12-23T05:00:00Z',
            reason: 'needs_eia_key',
          },
        ],
      });
      expect(result.guidance).toContain('EIA_API_KEY');
      expect(result.guidance).not.toContain('fuel mix');
    }
  });

  it('is of no use after the files end, and says so in place of rows', async () => {
    const result = only(
      loadIn(
        await openAll().run(getLoadTool, {
          regions: ['Chicago'],
          start: '2026-12-22',
          end: '2026-12-22',
        }),
      ),
    );
    expect(result).toMatchObject({
      outcome: 'needs_eia_key',
      rows: [],
      rows_total: 0,
      available_through: '2026-12-22T05:00:00Z',
    });
    expect(result).not.toHaveProperty('summary');
  });

  it('comes with what to know of a region’s figures', async () => {
    const { notice } = loadIn(
      await openAll().run(getLoadTool, {
        regions: ['California', 'SPP', 'PJM'],
        ...DAY,
        source: 'eia',
      }),
    );
    expect(notice).toContain("EIA's demand for CISO and its sub-regions counts batteries");
    expect(notice).toContain("EIA's day-ahead forecast for SPP's regions is a poor benchmark:");
    // These forecasts are 200,000 MW too high.
    expect(notice).toMatch(/The forecast for PJM missed demand by 200000 MW on average/);
    const pjm = loadIn(
      await openAll().run(getLoadTool, { regions: ['PJM'], ...DAY, source: 'eia' }),
    );
    expect(pjm.notice).not.toMatch(/batteries|SPP/);
  });

  it('has no error where EIA filled in the demand, and says for how many hours', async () => {
    const filled = withFilledDemand(eiaFixture('eia-balance-20261221-three-regions.csv'), 'PJM', [
      '2026-12-21T07:00Z',
      '2026-12-21T08:00Z',
    ]);
    const grid = openGrid(NOW, {
      [HOSTS.eiaFiles]: eiaHost({ BALANCE_2026_Jul_Dec: filled }),
    });
    const ask = { regions: ['PJM'], ...DAY, source: 'eia' };
    const { notice, results } = loadIn(await grid.run(getLoadTool, ask));
    const [pjm] = results;
    for (const row of pjm?.rows?.slice(2, 4) ?? []) {
      expect(row).toMatchObject({ estimated: true });
      expect(row.demand_mw).toBe(row.day_ahead_forecast_mw);
      expect(row).not.toHaveProperty('error_mw');
    }
    expect(pjm?.summary).toMatchObject({ error_rows: 22, estimated_rows: 2 });
    expect(notice).toContain(
      'EIA filled in the demand of PJM for 2 hours, often with the forecast itself, so those hours have no error.',
    );
    expect(notice).not.toContain('has no forecast');
  });

  it('has no forecast where the file has 0 for one, and says for how many hours', async () => {
    // EIA's file has 46 such hours for New York in the second half of 2026, among real forecasts.
    const file = eiaFixture('eia-balance-20261221-three-regions.csv')
      .replace(/^(PJM,12\/21\/2026,(?:3|4),[^,]*,[^,]*),\d+,/gm, '$1,0,')
      .replace(/^(ERCO,12\/21\/2026,5,[^,]*,[^,]*),\d+,/m, '$1,-46,');
    const grid = openGrid(NOW, {
      [HOSTS.eiaFiles]: eiaHost({ BALANCE_2026_Jul_Dec: file }),
    });
    const ask = { regions: ['PJM', 'ERCOT'], ...DAY, source: 'eia' };
    const { notice, results } = loadIn(await grid.run(getLoadTool, ask));
    const [pjm, ercot] = results;
    expect(pjm?.rows?.[1]).toHaveProperty('day_ahead_forecast_mw');
    for (const row of pjm?.rows?.slice(2, 4) ?? []) {
      expect(row).toMatchObject({ demand_mw: expect.any(Number) });
      expect(row).not.toHaveProperty('day_ahead_forecast_mw');
      expect(row).not.toHaveProperty('error_mw');
    }
    expect(pjm?.summary).toMatchObject({ error_rows: 22 });
    // Below zero is what the authority filed, however odd.
    expect(ercot?.rows?.[4]).toMatchObject({ day_ahead_forecast_mw: -46 });
    expect(notice).toContain('PJM has no forecast for 2 of its 24 hours with demand');
    expect(notice).not.toContain('ERCO has no forecast');
  });

  it('comes with which way its signs point', async () => {
    const grid = openGrid(NOW, {
      [HOSTS.eiaFiles]: eiaHost({
        BALANCE_2026_Jul_Dec: eiaFixture('eia-balance-20261221-three-regions.csv'),
      }),
    });
    const { notice } = loadIn(
      await grid.run(getLoadTool, { regions: ['PJM'], ...DAY, source: 'eia' }),
    );
    expect(notice).toContain('error_mw is demand minus forecast.');
    expect(notice).toContain(
      'net_interchange_mw is generation minus demand: above zero is a net export.',
    );
    const zone = loadIn(
      await openAll().run(getLoadTool, { regions: ['Chicago'], ...DAY, source: 'eia' }),
    );
    expect(zone.notice ?? '').not.toMatch(/net_interchange_mw|error_mw/);
  });

  it('has the net interchange that an operator’s lacks, but not that of a zone', async () => {
    const noticeFor = async (region: string) =>
      loadIn(await openAll().run(getLoadTool, { regions: [region], ...DAY })).notice ?? '';
    expect(await noticeFor('New York')).toContain('Net interchange comes only from EIA.');
    expect(await noticeFor('Zone J')).not.toContain('interchange');
  });

  it('is told apart from an operator’s own in one call', async () => {
    const { notice } = loadIn(
      await openAll().run(getLoadTool, { regions: ['New York', 'PJM'], ...DAY }),
    );
    expect(notice).toContain(
      'These rows come from NYISO and EIA, which measure on different bases.',
    );
  });

  it('is asked for where an authority only generates, which has none', async () => {
    const result = only(loadIn(await openAll().run(getLoadTool, { regions: ['GRID'], ...DAY })));
    expect(result).toMatchObject({
      outcome: 'no_data',
      guidance: 'GRID reports generation only. Call usgrid_get_generation with regions ["GRID"].',
    });
  });
});

describe('a window', () => {
  const ASK = { regions: ['New York'], ...DAY };

  it('is hourly means unless native is asked for, with one summary for both', async () => {
    const grid = openAll();
    const hourly = only(loadIn(await grid.run(getLoadTool, ASK)));
    const native = only(
      loadIn(await grid.run(getLoadTool, { ...ASK, interval: 'native', limit: 1000 })),
    );
    expect([hourly.rows_total, native.rows_total]).toEqual([24, 288]);
    expect(native.rows?.[1]).toMatchObject({
      interval_start: '2026-12-21T05:05:00Z',
      minutes: 5,
      demand_mw: 5_500,
    });
    expect(hourly.rows?.[23]).toMatchObject({ minutes: 60, demand_mw: 4_400 });
    expect(native.summary).toEqual(hourly.summary);
    // The mean hour of a day is 11.5.
    expect(hourly.summary).toMatchObject({ mean_demand_mw: 12_650, minutes_covered: 1440 });
  });

  it('past every forecast is empty, and not an error', async () => {
    const result = only(
      loadIn(await openAll().run(getLoadTool, { ...ASK, start: '2027-02-01', end: '2027-02-01' })),
    );
    expect(result).toMatchObject({ outcome: 'no_data', rows: [], rows_total: 0 });
    expect(result.gaps).toMatchObject([
      { start: '2027-02-01T05:00:00Z', end: '2027-02-02T05:00:00Z', reason: 'not_published_yet' },
    ]);
    expect(result.guidance).toMatch(/has not published this window yet/);
  });

  it.each([
    ['reversed', { start: '2026-12-22', end: '2026-12-21' }],
    ['a single instant', { start: '2026-12-21T10:00Z', end: '2026-12-21T10:00Z' }],
    ['an end alone', { start: '', end: '2026-12-21' }],
    ['a start past every forecast, with no end', { start: '2027-06-01', end: '' }],
  ])('that is %s is refused before anything is read', async (_, window) => {
    const grid = openAll();
    const error = toldError(await grid.run(getLoadTool, { ...ASK, ...window }));
    expect(error.data.reason).toBe('invalid_window');
    expect(grid.asked()).toEqual([]);
  });
});

describe('pages', () => {
  it('go from measured hours into forecast ones without a seam', async () => {
    const grid = openAll();
    const today = { regions: ['New York'] };
    const all = only(loadIn(await grid.run(getLoadTool, { ...today, limit: 24 })));
    const some = only(loadIn(await grid.run(getLoadTool, { ...today, limit: 5, offset: 16 })));
    expect(some.rows).toEqual(all.rows?.slice(16, 21));
    // 17:00 is under way, with a quarter of it measured. Its forecast makes no second row.
    const underWay = all.rows?.[17];
    expect(underWay).toMatchObject({
      interval_start: '2026-12-23T22:00:00Z',
      minutes: 15,
      segment: 0,
      demand_mw: 24_200,
      day_ahead_forecast_mw: 22_007,
      error_mw: 2_193,
    });
    expect(
      all.rows?.filter(({ interval_start }) => interval_start.startsWith('2026-12-23T22')),
    ).toHaveLength(1);
  });

  const ASK = { regions: ['New York', 'Zone J'], ...DAY };

  it('follow one another to the end, with the same summary', async () => {
    const grid = openAll();
    const pages: Load[] = [];
    let offset: number | undefined = 0;
    while (offset !== undefined) {
      const page: Load = loadIn(await grid.run(getLoadTool, { ...ASK, limit: 10, offset }));
      pages.push(page);
      offset = page.next_offset;
    }
    expect(pages).toHaveLength(3);
    for (const index of [0, 1]) {
      const starts = pages.flatMap(({ results }) =>
        (results[index]?.rows ?? []).map(({ interval_start }) => interval_start),
      );
      expect(starts).toHaveLength(24);
      expect(new Set(starts).size).toBe(24);
      expect(
        new Set(pages.map(({ results }) => JSON.stringify(results[index]?.summary))).size,
      ).toBe(1);
    }
  });

  it('past the end are empty and say how many rows there are', async () => {
    const result = loadIn(await openAll().run(getLoadTool, { ...ASK, offset: 24 }));
    expect(result.results.map(({ rows }) => rows)).toEqual([[], []]);
    expect(result.notice).toContain('There are no rows at offset 24: the longest series has 24.');
  });

  it('hold a thousand rows at most, and say when that is less than was asked', async () => {
    const grid = openAll();
    const over = loadIn(await grid.run(getLoadTool, { ...ASK, limit: 1001 }));
    const at = loadIn(await grid.run(getLoadTool, { ...ASK, limit: 1000 }));
    expect(over.notice).toContain('limit 1001 is over the maximum, so 1000 was used.');
    expect(at.notice).not.toContain('over the maximum');
  });
});

describe('a list of regions', () => {
  const ZONES = 'ABCDEFGHIJK'.split('').map((letter) => `Zone ${letter}`);

  it('is read in order up to ten, counting one typed twice once', async () => {
    const grid = openAll();
    const { deferred, results } = loadIn(
      await grid.run(getLoadTool, {
        regions: ['Zone A', 'zone  a', ...ZONES],
        ...DAY,
        limit: 1,
      }),
    );
    expect(results.map(({ region }) => region?.id)).toEqual(
      'ABCDEFGHIJ'.split('').map((letter) => `NYIS:ZON${letter}`),
    );
    expect(deferred).toEqual(['Zone K']);
    // A file holds every zone. A day's last interval is in the next day's.
    expect(grid.asked().filter((text) => text.endsWith('pal.csv'))).toEqual([
      'mis.nyiso.com pal/20261221pal.csv',
      'mis.nyiso.com pal/20261222pal.csv',
    ]);
    expect(results[0]?.rows).toMatchObject([{ demand_mw: 500 }]);
  });

  it('keeps what one region has beside names that aren’t clear or known', async () => {
    const { results } = loadIn(
      await openAll().run(getLoadTool, {
        regions: ['Xyzzyville', 'New York', 'Los Angeles'],
        ...DAY,
      }),
    );
    expect(results.map(({ outcome, requested }) => [requested, outcome])).toEqual([
      ['Xyzzyville', 'not_found'],
      ['New York', 'ok'],
      ['Los Angeles', 'ambiguous'],
    ]);
    expect(results[0]).toMatchObject({ why: 'no_match' });
    expect(results[0]?.guidance).toBeTruthy();
    expect(results[2]?.candidates?.map(({ id }) => id).toSorted()).toEqual(['CISO:SCE', 'LDWP']);
  });
});

describe('a source that fails', () => {
  it('leaves the other regions their rows', async () => {
    const grid = openGrid(NOW, { [HOSTS.nyiso]: nyisoSite(NOW), [HOSTS.eiaFiles]: down });
    const { results } = loadIn(
      await grid.run(getLoadTool, { regions: ['New York', 'PJM'], ...DAY }),
    );
    expect(results).toMatchObject([
      { outcome: 'ok', rows_total: 24 },
      {
        outcome: 'upstream_unavailable',
        rows: [],
        guidance: 'EIA did not answer. Call again for this item in a few minutes.',
      },
    ]);
  });

  it('is stood in for by EIA, and the result says who did', async () => {
    const grid = openGrid(NOW, { [HOSTS.nyiso]: down, [HOSTS.eiaFiles]: eiaSite() });
    const result = only(loadIn(await grid.run(getLoadTool, { regions: ['New York'], ...DAY })));
    expect(result).toMatchObject({ outcome: 'ok', rows_total: 24 });
    expect(result.sources).toMatchObject([{ source: 'EIA' }]);
    expect(result.gaps).toMatchObject([{ reason: 'upstream_unavailable', filled_by: 'EIA' }]);
  });

  it('ends the call when no region has anything, and names each', async () => {
    const grid = openGrid(NOW, { [HOSTS.nyiso]: down, [HOSTS.eiaFiles]: down });
    const error = toldError(
      await grid.run(getLoadTool, { regions: ['Chicago', 'New York'], ...DAY }),
    );
    expect(error.data).toMatchObject({
      reason: 'all_sources_unavailable',
      items: [
        { requested: 'Chicago', id: 'PJM:CE', source: 'EIA' },
        { requested: 'New York', id: 'NYIS' },
      ],
    });
    expect(error.message).toContain('"Chicago" (PJM:CE)');
  });
});

describe('a region as people type or paste it', () => {
  it.each([
    ['NYIS', ['New York ISO', 'NYISO', 'New York State', 'NYSEG']],
    ['NYIS:ZONJ', ['New York, NY', 'New York City', 'N.Y.C.', 'Zone J', 'zone‑j', 'NYIS:ZONJ']],
    ['CISO:PGAE', ['PG&E', 'Pacific Gas and Electric', 'San José, CA', 'San Jose\u0301, CA']],
    ['ERCO:NCEN', ['Ft. Worth, TX', 'Fort Worth', 'Dallas–Fort Worth', 'Dallas-Fort Worth']],
    [
      'ERCO',
      ['Texas', 'Peñitas, TX', 'Pen\u0303itas, TX', 'Penitas, Texas', 'D’Hanis, TX', "D'Hanis, TX"],
    ],
    ['ISNE', ['ISO–NE', 'ISO-NE', 'iso ne', 'ISONE', '“New England”', 'ISO New England']],
    ['DUK', ['Winston–Salem, NC', 'Winston-Salem', 'winston salem, north carolina']],
    ['PJM:CE', ['Chicago', 'Chicago, IL', 'Chicago Illinois', 'pjm:ce', 'ComEd']],
  ])('is %s however it is written', async (id, regions) => {
    const { results } = loadIn(
      await openAll().run(getLoadTool, { regions, ...DAY, source: 'eia', limit: 1 }),
    );
    expect(results.map(({ region, requested }) => [requested, region?.id])).toEqual(
      regions.map((text) => [text, id]),
    );
    expect(new Set(results.map(({ outcome }) => outcome))).toEqual(new Set(['ok']));
  });
});

describe('a table stored beside the rows', () => {
  it('keeps the NYISO forecast and error with EIA demand on both pages and in storage', async () => {
    const start = '2026-11-10T05:00Z';
    const end = '2026-11-10T07:00Z';
    const key = 'NYIS:ZONJ';
    // First two rows of NYISO's 20261110isolf.csv and corresponding EIA sub-region values.
    const forecast = `"Time Stamp","Capitl","Centrl","Dunwod","Genese","Hud Vl","Longil","Mhk Vl","Millwd","N.Y.C.","North","West","NYISO"
"11/10/2026 00:00",1107,1441,512,878,894,1718,682,217,4352,586,1365,13752
"11/10/2026 01:00",1082,1408,495,854,864,1643,664,209,4185,583,1345,13332
`;
    const grid = openGrid(NOW, {
      [HOSTS.nyiso]: siteWith({ '20261110isolf.csv': sent(forecast) }),
      [HOSTS.eiaFiles]: eiaHost({
        SUBREGION_2026_Jul_Dec: subRegionFile([{ key, start, end }])
          .replace('277645', '4348')
          .replace('277646', '4173'),
      }),
    });
    const ask = { regions: [key], start, end, limit: 1 };
    const first = loadIn(await grid.run(getLoadTool, ask));
    expect(first.notice).not.toMatch(/different bases|no forecast/);
    expect(first.next_offset).toBe(1);
    const expected = [
      { demand_mw: 4348, day_ahead_forecast_mw: 4352, latest_forecast_mw: 4352, error_mw: -4 },
      { demand_mw: 4173, day_ahead_forecast_mw: 4185, latest_forecast_mw: 4185, error_mw: -12 },
    ];
    expect(only(first)).toMatchObject({
      rows: [expected[0]],
      summary: {
        error_rows: 2,
        mean_error_mw: -8,
        mean_absolute_error_mw: 8,
        minutes_covered: 120,
      },
      sources: [
        { source: 'EIA', supplies: 'demand' },
        { source: 'NYISO', basis: 'forecast' },
      ],
    });
    const second = loadIn(await grid.run(getLoadTool, { ...ask, offset: 1 }));
    expect(only(second).rows).toMatchObject([expected[1]]);
    const store = openTableStore();
    setCalendar(NOW);
    const staged = await store.run(getLoadTool, { ...ask, stage: true });
    const [table] = await store.bridge.describe(store.start());
    expect(staged.structuredContent).toMatchObject({ dataset: { row_count: 2 } });
    const result = await store.bridge.query(
      store.start(),
      `SELECT demand_mw, day_ahead_forecast_mw, latest_forecast_mw, error_mw FROM ${table?.name} ORDER BY interval_start`,
      { limit: 2, offset: 0 },
    );
    expect(result.rows).toEqual(expected);
  });

  it('does not warn about EIA forecasts where SPP supplied the forecast', async () => {
    const portal = openSpp(NOW, {
      [`${MIX}/SPP/GenMix365_SPP.csv`]: () => new Response(null, { status: 403 }),
    });
    const grid = openGrid(NOW, { [HOSTS.spp]: portal.site, [HOSTS.eiaFiles]: eiaSite() });
    const data = loadIn(await grid.run(getLoadTool, { regions: ['SWPP'], ...DAY, limit: 1 }));
    expect(only(data).sources).toMatchObject([
      { source: 'EIA', supplies: 'demand' },
      { source: 'SPP', supplies: 'day-ahead forecast', basis: 'forecast' },
    ]);
    expect(data.notice).not.toMatch(/different bases|EIA's day-ahead forecast/);
  });

  const ASK = { regions: ['New York', 'Zone J'], ...DAY, limit: 5 };

  it('has every row read, at the interval asked for', async () => {
    const grid = openAll();
    await grid.run(getLoadTool, ASK);
    const store = openTableStore();
    setCalendar(NOW);
    for (const [interval, row_count] of [
      ['hourly', 48],
      ['native', 576],
    ] as const) {
      const result = await store.run(getLoadTool, { ...ASK, interval, stage: true });
      const { dataset, results } = result.structuredContent as unknown as Load;
      expect(dataset).toMatchObject({ row_count });
      expect(results.map(({ rows }) => rows?.length)).toEqual([5, 5]);
    }
  });

  it('that can’t be stored leaves the rows, and a notice in its place', async () => {
    const grid = openAll();
    await grid.run(getLoadTool, ASK);
    const store = openTableStore({ provider: 'none' });
    setCalendar(NOW);
    const result = await store.run(getLoadTool, { ...ASK, stage: true });
    const load = result.structuredContent as unknown as Load;
    expect(load).not.toHaveProperty('dataset');
    expect(load.results.map(({ outcome }) => outcome)).toEqual(['ok', 'ok']);
    expect(load.notice).toMatch(/no table/i);
  });
});
