/**
 * @fileoverview EIA's half-year files read through the service, without a key: what a row becomes,
 * what is downloaded and when, and why hours are missing. Rows are EIA's own, cut from its
 * January–June 2019 and July–December 2026 files as they stood on 2026-12-23. Sums and single values
 * were taken from the uncut files with another CSV reader.
 * @module tests/services/eia/eia-files
 */

import { logger } from '@cyanheads/mcp-ts-core/utils';
import { describe, expect, it, vi } from 'vitest';
import type { GenerationRow, LoadRow, Series, Window } from '@/services/grid/types.js';
import { restoreClockAfterEach, utc } from '../../helpers/clock.js';
import {
  type Eia,
  type EiaSites,
  eiaFile,
  eiaFixture,
  noSuchFile,
  openEia,
  regionRef,
} from '../../helpers/eia.js';
import { gapsOf, range, rowsOf } from '../../helpers/market.js';
import { status } from '../../helpers/upstream.js';

restoreClockAfterEach();

const NOW = '2026-12-23T18:00:00Z';
const JUL_DEC_2026 = eiaFixture('eia-balance-2026-jul-dec.csv');
const JAN_JUN_2019 = eiaFixture('eia-balance-2019-jan-jun.csv');

const FILES: NonNullable<EiaSites['files']> = {
  BALANCE_2026_Jul_Dec: eiaFile(JUL_DEC_2026),
  BALANCE_2019_Jan_Jun: eiaFile(JAN_JUN_2019),
};

const open = (files = FILES, at = NOW) => openEia(at, { files });

async function load(eia: Eia, key: string, window: Window): Promise<Series<LoadRow>> {
  const found = await eia.call((service, call) => service.load([regionRef(key)], window, call));
  return found.get(key) ?? { gaps: [], segments: [] };
}

async function generation(eia: Eia, key: string, window: Window): Promise<Series<GenerationRow>> {
  const found = await eia.call((service, call) =>
    service.generation([regionRef(key)], window, call),
  );
  return found.get(key) ?? { gaps: [], segments: [] };
}

const sum = (values: readonly (number | undefined)[]): number =>
  values.reduce<number>((total, value) => total + (value ?? 0), 0);

const fuelSums = (rows: readonly GenerationRow[]): Record<string, number> => {
  const sums: Record<string, number> = {};
  for (const { mw } of rows) {
    for (const [fuel, value] of Object.entries(mw)) sums[fuel] = (sums[fuel] ?? 0) + value;
  }
  return sums;
};

/** ISO New England's local days on which the clocks change. */
const AUTUMN = range('2026-11-01T04:00Z', '2026-11-02T05:00Z');
const SPRING = range('2019-03-10T05:00Z', '2019-03-11T04:00Z');

describe('a day of one authority', () => {
  it('adds up to what the file has on the 25-hour day', async () => {
    const eia = open();
    const demand = await load(eia, 'ISNE', AUTUMN);
    const rows = rowsOf(demand);
    expect(rows).toHaveLength(25);
    expect(sum(rows.map((row) => row.demandMw))).toBe(275_395);
    expect(sum(rows.map((row) => row.dayAheadForecastMw))).toBe(267_310);
    expect(sum(rows.map((row) => row.netInterchangeMw))).toBe(-18_225);
    expect(demand.gaps).toEqual([]);

    const mix = rowsOf(await generation(eia, 'ISNE', AUTUMN));
    expect(mix).toHaveLength(25);
    // Two solar columns, 7,138 and 96, are one fuel. Columns without any value give no fuel.
    expect(fuelSums(mix)).toEqual({
      natural_gas: 137_049,
      nuclear: 58_681,
      hydro: 5_495,
      pumped_storage: 6_917,
      solar: 7_234,
      wind: 27_067,
      battery: 569,
      other: 14_156,
    });
  });

  it('adds up in the older layout, on the 23-hour day', async () => {
    const eia = open();
    const demand = await load(eia, 'ISNE', SPRING);
    const rows = rowsOf(demand);
    expect(rows).toHaveLength(23);
    expect(sum(rows.map((row) => row.demandMw))).toBe(319_184);
    expect(sum(rows.map((row) => row.dayAheadForecastMw))).toBe(309_340);
    expect(sum(rows.map((row) => row.netInterchangeMw))).toBe(-57_324);
    expect(demand.gaps).toEqual([]);
    expect(fuelSums(rowsOf(await generation(eia, 'ISNE', SPRING)))).toEqual({
      coal: 0,
      natural_gas: 116_435,
      nuclear: 92_470,
      oil: 0,
      hydro: 21_351,
      solar: 21,
      wind: 16_632,
      other: 14_955,
    });
  });

  it.each([
    ['autumn', AUTUMN],
    ['spring', SPRING],
  ])('has one row an hour with none twice in %s', async (_, window) => {
    const rows = rowsOf(await load(open(), 'ISNE', window));
    const steps = rows.slice(1).map(({ startMs }, index) => startMs - (rows[index]?.startMs ?? 0));
    expect(new Set(steps)).toEqual(new Set([3_600_000]));
    expect(rows.every(({ lengthSec }) => lengthSec === 3600)).toBe(true);
  });

  it('starts each row an hour before the label, which is the end of the hour', async () => {
    // Labeled 5:00, 6:00, and 7:00 AM UTC in the file.
    const rows = rowsOf(
      await load(open(), 'ISNE', range('2026-11-01T04:00Z', '2026-11-01T07:00Z')),
    );
    expect(rows.map(({ demandMw, startMs }) => [startMs, demandMw])).toEqual([
      [utc('2026-11-01T04:00Z'), 10_936],
      [utc('2026-11-01T05:00Z'), 10_685],
      [utc('2026-11-01T06:00Z'), 10_465],
    ]);
  });

  it('says where it is from, on what basis, and when EIA wrote the file', async () => {
    const { segments } = await load(open(), 'ISNE', AUTUMN);
    expect(segments).toMatchObject([
      {
        basis: 'eia_adjusted',
        nativeLengthSec: 3600,
        sources: [
          {
            source: 'EIA',
            url: 'https://www.eia.gov/electricity/gridmonitor/sixMonthFiles/EIA930_BALANCE_2026_Jul_Dec.csv',
            publishedAtMs: utc('2026-12-23T15:43:54Z'),
            retrievedAtMs: utc(NOW),
          },
        ],
      },
    ]);
  });
});

describe('values EIA replaced or left out', () => {
  it('gives the adjusted demand, and the reported one it replaced', async () => {
    const window = range('2026-12-03T14:00Z', '2026-12-03T17:00Z');
    expect(rowsOf(await load(open(), 'AZPS', window))).toMatchObject([
      { demandMw: 4_963 },
      { demandMw: 3_695, estimated: true, reportedDemandMw: 12_899 },
      { demandMw: 4_090 },
    ]);
  });

  it('marks only the replaced hours', async () => {
    const window = range('2026-12-03T14:00Z', '2026-12-03T17:00Z');
    const [before, , after] = rowsOf(await load(open(), 'AZPS', window));
    for (const row of [before, after]) {
      expect(row).not.toHaveProperty('estimated');
      expect(row).not.toHaveProperty('reportedDemandMw');
    }
  });

  it('has no reported value for an hour that EIA filled, and names the fuels it filled', async () => {
    const eia = open();
    const window = range('2026-10-31T07:00Z', '2026-10-31T08:00Z');
    const [row] = rowsOf(await load(eia, 'CISO', window));
    expect(row).toMatchObject({ demandMw: 21_925, estimated: true });
    expect(row).not.toHaveProperty('reportedDemandMw');
    expect(row).not.toHaveProperty('netInterchangeMw');
    const [mix] = rowsOf(await generation(eia, 'CISO', window));
    expect(mix?.mw).toEqual({
      coal: 2,
      natural_gas: 12_392,
      nuclear: 1_103,
      oil: 46,
      hydro: 1_544,
      solar: -6,
      wind: 2_093,
      geothermal: 787,
      other: 1_329,
    });
    expect(new Set(mix?.estimatedFuels)).toEqual(new Set(Object.keys(mix?.mw ?? {})));
  });

  it('adds both solar columns, and keeps 0 apart from blank', async () => {
    // TVA fills the column for solar with batteries (-6) beside the plain one (-2).
    const window = range('2026-12-22T05:00Z', '2026-12-22T06:00Z');
    const [row] = rowsOf(await generation(open(), 'TVA', window));
    expect(row?.mw).toMatchObject({ solar: -8, pumped_storage: -1, wind: 0, battery: 0 });
    const [isone] = rowsOf(
      await generation(open(), 'ISNE', range('2026-11-01T04:00Z', '2026-11-01T05:00Z')),
    );
    expect(isone?.mw).not.toHaveProperty('coal');
    expect(isone).not.toHaveProperty('estimatedFuels');
  });

  it('has generation and no demand for an authority that serves no customers', async () => {
    const eia = open();
    const window = range('2026-12-22T01:00Z', '2026-12-22T03:00Z');
    expect(rowsOf(await generation(eia, 'SEPA', window)).map(({ mw }) => mw)).toEqual([
      { hydro: 197 },
      { hydro: 172 },
    ]);
    const demand = await load(eia, 'SEPA', window);
    expect(demand.segments).toEqual([]);
    expect(gapsOf(demand)).toEqual(['missing_upstream 2026-12-22T01:00Z..2026-12-22T03:00Z']);
  });
});

describe('an authority that has retired', () => {
  it('still has its history, and nothing after it', async () => {
    const eia = open();
    const then = await load(eia, 'WACM', range('2019-01-01T07:00Z', '2019-01-01T09:00Z'));
    expect(rowsOf(then).map(({ demandMw }) => demandMw)).toEqual([3_105, 3_037]);
    // No key would bring it back, so the reason isn't a missing key.
    const now = await load(eia, 'WACM', range('2026-12-20T07:00Z', '2026-12-23T07:00Z'));
    expect(now.segments).toEqual([]);
    expect(gapsOf(now)).toEqual(['missing_upstream 2026-12-20T07:00Z..2026-12-23T07:00Z']);
  });
});

describe('the end of the files', () => {
  it('returns the forecast that runs a day past demand, and still lists the hours as missing', async () => {
    const series = await load(open(), 'PJM', range('2026-12-22T03:00Z', '2026-12-22T08:00Z'));
    expect(
      rowsOf(series).map(({ dayAheadForecastMw, demandMw }) => [demandMw, dayAheadForecastMw]),
    ).toEqual([
      [99_884, 96_973],
      [97_757, 93_610],
      [undefined, 90_766],
      [undefined, 90_119],
    ]);
    expect(series.gaps).toEqual([
      {
        startMs: utc('2026-12-22T05:00Z'),
        endMs: utc('2026-12-22T08:00Z'),
        reason: 'needs_eia_key',
        availableThroughMs: utc('2026-12-22T05:00Z'),
      },
    ]);
  });

  it('has no latest hour without a key, and says how far it runs', async () => {
    const eia = open();
    const series = await load(eia, 'PJM', { kind: 'latest' });
    expect(series.segments).toEqual([]);
    expect(series.gaps).toMatchObject([
      { reason: 'needs_eia_key', availableThroughMs: utc('2026-12-22T05:00Z') },
    ]);
    expect(eia.requests.every(({ url }) => new URL(url).host === 'www.eia.gov')).toBe(true);
  });
});

describe('downloads', () => {
  const day = range('2026-11-01T04:00Z', '2026-11-02T05:00Z');
  const old = range('2019-01-01T07:00Z', '2019-01-01T09:00Z');

  it('is one for several authorities, demand and generation together', async () => {
    const eia = open();
    const regions = ['PJM', 'ISNE', 'CISO', 'AZPS'].map(regionRef);
    await eia.call((service, call) =>
      Promise.all([service.load(regions, day, call), service.generation(regions, day, call)]),
    );
    expect(eia.asked()).toEqual(['GET BALANCE_2026_Jul_Dec']);
  });

  it('names this server and its address, which the host requires', async () => {
    const eia = open();
    await load(eia, 'ISNE', day);
    expect(eia.requests[0]?.headers.get('user-agent')).toMatch(
      /^us-grid-mcp-server\/\S+ \(\+https:\/\/github\.com\/cyanheads\/us-grid-mcp-server\)$/,
    );
  });

  it('checks the current file by HEAD after an hour, and downloads it only when it changed', async () => {
    const eia = open();
    await load(eia, 'ISNE', day);
    vi.advanceTimersByTime(59 * 60_000);
    await load(eia, 'ISNE', day);
    expect(eia.asked()).toEqual(['GET BALANCE_2026_Jul_Dec']);

    vi.advanceTimersByTime(2 * 60_000);
    await load(eia, 'ISNE', day);
    expect(eia.asked()).toEqual(['HEAD BALANCE_2026_Jul_Dec']);

    const revised = JUL_DEC_2026.replaceAll(',10936,', ',10999,');
    eia.sites = {
      files: { BALANCE_2026_Jul_Dec: eiaFile(revised, 'Thu, 24 Dec 2026 15:43:54 GMT') },
    };
    vi.advanceTimersByTime(61 * 60_000);
    expect(rowsOf(await load(eia, 'ISNE', day))[0]?.demandMw).toBe(10_999);
    expect(eia.asked()).toEqual(['HEAD BALANCE_2026_Jul_Dec', 'GET BALANCE_2026_Jul_Dec']);
  });

  it('reads an older file again for another authority, and keeps the first', async () => {
    const eia = open();
    await load(eia, 'WACM', old);
    await load(eia, 'ISNE', SPRING);
    expect(eia.asked()).toEqual(['GET BALANCE_2019_Jan_Jun', 'GET BALANCE_2019_Jan_Jun']);
    expect(rowsOf(await load(eia, 'WACM', old))).toHaveLength(2);
    expect(rowsOf(await load(eia, 'ISNE', SPRING))).toHaveLength(23);
    expect(eia.asked()).toEqual([]);
  });
});

describe('a half-year that is not there', () => {
  it('is not asked for before the first file', async () => {
    const eia = open();
    const window = range('2015-01-01T00:00Z', '2015-02-01T00:00Z');
    expect(gapsOf(await load(eia, 'ISNE', window))).toEqual([
      'before_history 2015-01-01T00:00Z..2015-02-01T00:00Z',
    ]);
    // Fuels begin three years after demand.
    const later = range('2016-01-01T00:00Z', '2016-02-01T00:00Z');
    expect(gapsOf(await generation(eia, 'ISNE', later))).toEqual([
      'before_history 2016-01-01T00:00Z..2016-02-01T00:00Z',
    ]);
    expect(eia.asked()).toEqual([]);
  });

  it('leaves the one before it to answer in the first days of January', async () => {
    const eia = open(FILES, '2027-01-03T18:00:00Z');
    const series = await load(eia, 'PJM', range('2026-12-22T03:00Z', '2027-01-03T05:00Z'));
    expect(eia.asked().sort()).toEqual(['GET BALANCE_2026_Jul_Dec', 'GET BALANCE_2027_Jan_Jun']);
    expect(rowsOf(series)[0]?.demandMw).toBe(99_884);
    expect(gapsOf(series)).toEqual(['needs_eia_key 2026-12-22T05:00Z..2027-01-03T05:00Z']);
  });

  it('is a failure when the file should have been there', async () => {
    const eia = open({ ...FILES, BALANCE_2019_Jan_Jun: noSuchFile });
    expect(gapsOf(await load(eia, 'ISNE', SPRING))).toEqual([
      'upstream_unavailable 2019-03-10T05:00Z..2019-03-11T04:00Z',
    ]);
  });
});

describe('a file that is not as it should be', () => {
  const failed = ['upstream_unavailable 2019-03-10T05:00Z..2019-03-11T04:00Z'];
  const only = (text: string) => open({ ...FILES, BALANCE_2019_Jan_Jun: eiaFile(text) });

  it('fails without a column it needs', async () => {
    const renamed = JAN_JUN_2019.replace('"Demand (MW) (Adjusted)"', '"Load (MW)"');
    expect(renamed).not.toBe(JAN_JUN_2019);
    expect(gapsOf(await load(only(renamed), 'ISNE', SPRING))).toEqual(failed);
  });

  it('fails when it is empty, or refused', async () => {
    expect(gapsOf(await load(only(''), 'ISNE', SPRING))).toEqual(failed);
    const refused = open({ ...FILES, BALANCE_2019_Jan_Jun: status(403) });
    expect(gapsOf(await load(refused, 'ISNE', SPRING))).toEqual(failed);
  });

  it('counts a fuel it does not know as unknown, and logs its name', async () => {
    const warning = vi.spyOn(logger, 'warning');
    const fusion = JAN_JUN_2019.replaceAll('from Nuclear', 'from Fusion');
    const rows = rowsOf(await generation(only(fusion), 'ISNE', SPRING));
    expect(fuelSums(rows)).toMatchObject({ unknown: 92_470, natural_gas: 116_435 });
    expect(fuelSums(rows)).not.toHaveProperty('nuclear');
    expect(warning.mock.calls.map(([message]) => message).join()).toContain('Fusion');
  });
});

describe('what one call may spend', () => {
  const day = range('2026-11-01T04:00Z', '2026-11-02T05:00Z');

  it('stops at its share of the row ceiling', async () => {
    const found = await open().call(
      (service, call) => service.load([regionRef('ISNE')], day, call),
      { rowsPerSeries: 10 },
    );
    const series = found.get('ISNE') ?? { gaps: [], segments: [] };
    expect(rowsOf(series)).toHaveLength(10);
    expect(gapsOf(series)).toEqual(['row_ceiling 2026-11-01T14:00Z..2026-11-02T05:00Z']);
  });

  it('sends nothing when the time left is less than a file takes', async () => {
    const eia = open();
    const found = await eia.call((service, call) => service.load([regionRef('ISNE')], day, call), {
      remainingMs: () => 2_000,
    });
    expect(gapsOf(found.get('ISNE') ?? { gaps: [], segments: [] })).toEqual([
      'time_budget 2026-11-01T04:00Z..2026-11-02T05:00Z',
    ]);
    expect(eia.asked()).toEqual([]);
  });
});
