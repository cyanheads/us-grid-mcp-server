/**
 * @fileoverview EIA's half-year files read through the service, without a key: what a row becomes,
 * what is downloaded and when, and why hours are missing. Rows are EIA's own, cut from its files as
 * they stood on 2026-12-23 and 24. Sums and single values were taken from the uncut files with
 * another CSV reader.
 * @module tests/services/eia/eia-files
 */

import { logger } from '@cyanheads/mcp-ts-core/utils';
import { describe, expect, it, vi } from 'vitest';
import { totalMw } from '@/services/grid/intervals.js';
import type {
  CallScope,
  EiaService,
  GenerationRow,
  LoadRow,
  Series,
  Window,
} from '@/services/grid/types.js';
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
import { after, gapsOf, isoMinute, range, rowsOf } from '../../helpers/market.js';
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

/**
 * A 0 that EIA has where nothing was filed, beside values of the same hour that say otherwise. Every
 * row is one of EIA's.
 */
describe('a 0 that the hour does not bear out', () => {
  const all = {
    ...FILES,
    BALANCE_2025_Jan_Jun: eiaFile(eiaFixture('eia-balance-2025-jan-jun.csv')),
    BALANCE_2026_Jan_Jun: eiaFile(eiaFixture('eia-balance-2026-jan-jun.csv')),
  };
  /** The hour that starts at a time, and the time an hour later. */
  const hourFrom = (start: string): Window => ({
    kind: 'range',
    startMs: utc(start),
    endMs: utc(start) + 3_600_000,
  });
  const missing = (start: string): string[] => [
    `missing_upstream ${start}..${isoMinute(utc(start) + 3_600_000)}`,
  ];

  it('is no generation: the hour is missing between two that were filed', async () => {
    const window = range('2025-06-25T20:00Z', '2025-06-25T23:00Z');
    const series = await generation(open(all), 'ISNE', window);
    expect(rowsOf(series).map((row) => [isoMinute(row.startMs), totalMw(row)])).toEqual([
      ['2025-06-25T20:00Z', 22_066],
      ['2025-06-25T22:00Z', 22_892],
    ]);
    expect(gapsOf(series)).toEqual(missing('2025-06-25T21:00Z'));
  });

  it.each([
    // Generation 3,972, interchange 0.
    ['LGEE', '2026-08-12T13:00Z', 4_511, undefined],
    // Generation 2,983.
    ['NEVP', '2026-01-23T06:00Z', 3_836, -279],
    // Generation 1,157: 100 MW from the interchange, and no less missing.
    ['SEC', '2019-02-06T03:00Z', 123, 1_057],
    // Every value 0.
    ['NWMT', '2019-01-02T07:00Z', 1_310, undefined],
  ])(
    'is no demand for %s at %s, whose forecast stays',
    async (key, start, forecast, interchange) => {
      const series = await load(open(all), key, hourFrom(start));
      expect(rowsOf(series)).toEqual([
        {
          startMs: utc(start),
          lengthSec: 3600,
          dayAheadForecastMw: forecast,
          ...(interchange !== undefined && { netInterchangeMw: interchange }),
        },
      ]);
      expect(gapsOf(series)).toEqual(missing(start));
    },
  );

  it('is no generation either where demand and interchange are 0 beside a total of 0', async () => {
    const series = await generation(open(all), 'NWMT', hourFrom('2019-01-02T07:00Z'));
    expect(series.segments).toEqual([]);
    expect(gapsOf(series)).toEqual(missing('2019-01-02T07:00Z'));
  });

  it('is no interchange, beside demand that was filed', async () => {
    // Generation is 565 MW short of demand from 01:00, and 212 over it from 06:00.
    const eia = open(all);
    const [hour] = rowsOf(await load(eia, 'BPAT', hourFrom('2026-10-17T01:00Z')));
    expect(hour).toEqual({
      startMs: utc('2026-10-17T01:00Z'),
      lengthSec: 3600,
      demandMw: 7_002,
      dayAheadForecastMw: 7_271,
    });
    const [later] = rowsOf(await load(eia, 'BPAT', hourFrom('2026-10-17T06:00Z')));
    expect(later?.netInterchangeMw).toBe(212);
  });

  it('is no interchange where generation is blank, as before fuels had columns', async () => {
    // EIA put the 0 in place of 50 that was filed for the hour from 08:00.
    const eia = open({
      BALANCE_2015_Jul_Dec: eiaFile(eiaFixture('eia-balance-2015-jul-dec.csv')),
      BALANCE_2026_Jul_Dec: eiaFile(JUL_DEC_2026),
    });
    const window = range('2015-09-09T07:00Z', '2015-09-09T09:00Z');
    expect(rowsOf(await load(eia, 'WAUW', window))).toEqual([
      {
        startMs: utc('2015-09-09T07:00Z'),
        lengthSec: 3600,
        demandMw: 36,
        netInterchangeMw: -2,
      },
      { startMs: utc('2015-09-09T08:00Z'), lengthSec: 3600, demandMw: 38 },
    ]);
  });

  it('ends no series: the files run to the last hour that was filed', async () => {
    // PJM's last hour as if it was never filed: every fuel 0, and EIA's 0 in place of its demand. Its
    // total and interchange stay.
    const [header = '', ...rows] = JUL_DEC_2026.split('\n');
    const names = header.split(',').map((name) => name.replaceAll('"', ''));
    const isEmptied = (name: string) =>
      name === 'Demand (MW) (Adjusted)' || / from .*\(Adjusted\)$/.test(name);
    const unfiled = rows.map((row) =>
      row.startsWith('PJM,12/21/2026,24,')
        ? row
            .split(',')
            .map((cell, at) => (cell !== '' && isEmptied(names[at] ?? '') ? '0' : cell))
            .join(',')
        : row,
    );
    const eia = open({ BALANCE_2026_Jul_Dec: eiaFile([header, ...unfiled].join('\n')) });
    const window = range('2026-12-22T03:00Z', '2026-12-22T08:00Z');
    const demand = await load(eia, 'PJM', window);
    expect(rowsOf(demand)).toEqual([
      expect.objectContaining({ startMs: utc('2026-12-22T03:00Z'), demandMw: 99_884 }),
      {
        startMs: utc('2026-12-22T04:00Z'),
        lengthSec: 3600,
        dayAheadForecastMw: 93_610,
        netInterchangeMw: 803,
      },
      expect.objectContaining({ dayAheadForecastMw: 90_766 }),
      expect.objectContaining({ dayAheadForecastMw: 90_119 }),
    ]);
    expect(demand.gaps[0]).toMatchObject({ startMs: utc('2026-12-22T04:00Z') });
    expect(demand.gaps.at(-1)).toMatchObject({
      reason: 'needs_eia_key',
      availableThroughMs: utc('2026-12-22T04:00Z'),
    });
    const mix = await generation(eia, 'PJM', window);
    expect(rowsOf(mix).map(({ startMs }) => isoMinute(startMs))).toEqual(['2026-12-22T03:00Z']);
    expect(mix.gaps.at(-1)).toMatchObject({ availableThroughMs: utc('2026-12-22T04:00Z') });
  });
});

describe('a 0 that the hour bears out', () => {
  const hour = (start: string): Window => ({
    kind: 'range',
    startMs: utc(start),
    endMs: utc(start) + 3_600_000,
  });

  it('is demand where generation and interchange are as good as equal', async () => {
    // 1,001 and 1,014. The -13 that was filed stays beside it.
    const series = await load(open(), 'SPA', hour('2026-11-24T12:00Z'));
    expect(rowsOf(series)).toEqual([
      {
        startMs: utc('2026-11-24T12:00Z'),
        lengthSec: 3600,
        demandMw: 0,
        dayAheadForecastMw: 31,
        netInterchangeMw: 1_014,
        estimated: true,
        reportedDemandMw: -13,
      },
    ]);
    expect(series.gaps).toEqual([]);
  });

  it('is generation where the total is 0 and demand is met from elsewhere', async () => {
    const series = await generation(open(), 'HST', hour('2026-11-24T05:00Z'));
    expect(rowsOf(series)).toEqual([
      { startMs: utc('2026-11-24T05:00Z'), lengthSec: 3600, mw: { natural_gas: 0 } },
    ]);
    expect(series.gaps).toEqual([]);
  });

  it('is generation where no total was filed, and nothing was sent out either', async () => {
    // Southeastern Power's dams at night, 2018. It has no demand, and EIA left its totals blank.
    const eia = open({
      BALANCE_2018_Jul_Dec: eiaFile(eiaFixture('eia-balance-2018-jul-dec.csv')),
    });
    const night = range('2018-07-04T01:00Z', '2018-07-04T04:00Z');
    const series = await generation(eia, 'SEPA', night);
    expect(rowsOf(series).map(({ mw }) => mw)).toEqual([{ hydro: 75 }, { hydro: 0 }, { hydro: 0 }]);
    expect(series.gaps).toEqual([]);

    // SPP's fuels stood at 0 for two months, beside a demand of 38,645 MW.
    const spp = await generation(eia, 'SWPP', hour('2018-08-16T15:00Z'));
    expect(rowsOf(spp)).toEqual([]);
  });

  it('is demand of a part of an authority, whose file has nothing to hold it against', async () => {
    const file = `"Balancing Authority","Data Date","Hour Number","Sub-Region","Demand (MW)","Local Time at End of Hour","UTC Time at End of Hour"
PNM,11/24/2026,1,KAFB,0,11/24/2026 1:00:00 AM,11/24/2026 8:00:00 AM
`;
    const eia = open({ SUBREGION_2026_Jul_Dec: eiaFile(file) });
    const series = await load(eia, 'PNM:KAFB', hour('2026-11-24T07:00Z'));
    expect(rowsOf(series).map(({ demandMw }) => demandMw)).toEqual([0]);
  });
});

describe('fuels that add up to something other than EIA’s total', () => {
  it('stay as filed, with the total beside them', async () => {
    const files = {
      ...FILES,
      BALANCE_2025_Jan_Jun: eiaFile(eiaFixture('eia-balance-2025-jan-jun.csv')),
    };
    const window = range('2025-02-21T21:00Z', '2025-02-21T23:00Z');
    const rows = rowsOf(await generation(open(files), 'SOCO', window));
    expect(rows.map((row) => [totalMw(row), row.eiaTotalMw])).toEqual([
      [28_361, undefined],
      // Gas was filed as 69,216.
      [86_198, 28_360],
    ]);
    expect(rows[0]).not.toHaveProperty('eiaTotalMw');
  });

  it('may lack most of it, where fuels are blank', async () => {
    const window = range('2026-11-01T04:00Z', '2026-11-01T06:00Z');
    const rows = rowsOf(await generation(open(), 'FPL', window));
    expect(rows.map((row) => [totalMw(row), row.eiaTotalMw])).toEqual([
      [28, 16_156],
      [13_875, undefined],
    ]);
    expect(rows[0]?.mw).not.toHaveProperty('natural_gas');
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

  it('never holds two versions of an older file side by side', async () => {
    const eia = open();
    expect(rowsOf(await load(eia, 'WACM', old))[0]?.demandMw).toBe(3_105);
    // EIA writes the file again, with another demand for WACM, before the next authority is asked for.
    const revised = JAN_JUN_2019.replaceAll(',3105,4917,', ',3111,4917,');
    eia.sites = {
      files: { ...FILES, BALANCE_2019_Jan_Jun: eiaFile(revised, 'Thu, 24 Dec 2026 15:43:54 GMT') },
    };
    await load(eia, 'ISNE', SPRING);
    expect(rowsOf(await load(eia, 'WACM', old))[0]?.demandMw).toBe(3_111);
    expect(eia.asked()).toEqual(['GET BALANCE_2019_Jan_Jun', 'GET BALANCE_2019_Jan_Jun']);
  });

  it('reads an older file once more for all who came while it was being read', async () => {
    const whole = eiaFile(JAN_JUN_2019);
    const eia = open({
      ...FILES,
      BALANCE_2019_Jan_Jun: async (url, request) =>
        after(2_000, await whole(url, request), request),
    });
    const forecastOf = async (
      service: EiaService,
      call: CallScope,
      [key, window]: readonly [string, Window],
    ) => {
      const found = await service.load([regionRef(key)], window, call);
      return rowsOf(found.get(key) ?? { gaps: [], segments: [] })[0]?.dayAheadForecastMw;
    };
    const forecasts = await eia.call(async (service, call) => {
      const first = forecastOf(service, call, ['WACM', old]);
      await new Promise((resolve) => setTimeout(resolve, 1_000));
      const others = [
        ['ISNE', SPRING],
        ['SEC', range('2019-02-06T02:00Z', '2019-02-06T03:00Z')],
        ['NWMT', range('2019-01-02T07:00Z', '2019-01-02T08:00Z')],
      ] as const;
      return Promise.all([first, ...others.map((ask) => forecastOf(service, call, ask))]);
    });
    expect(forecasts).toEqual([3_289, 11_680, 141, 1_310]);
    expect(eia.asked()).toEqual(['GET BALANCE_2019_Jan_Jun', 'GET BALANCE_2019_Jan_Jun']);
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

  it('fails when it breaks off in the rows of an authority nobody asked for', async () => {
    // The rows of ISNE are whole, and those of WACM after them are cut inside a number.
    const [header, ...rows] = JAN_JUN_2019.trimEnd().split('\n');
    const of = (key: string) => rows.filter((row) => row.startsWith(`${key},`));
    const whole = `${[header, ...of('ISNE'), ...of('WACM')].join('\n')}\n`;
    const eia = only(whole.slice(0, -30));
    const series = await load(eia, 'ISNE', SPRING);
    expect(gapsOf(series)).toEqual(failed);
    expect(series.segments).toEqual([]);
    // Nothing of it was kept, so the file is read as soon as EIA has it whole.
    eia.sites = { files: { ...FILES, BALANCE_2019_Jan_Jun: eiaFile(whole) } };
    expect(rowsOf(await load(eia, 'ISNE', SPRING))).toHaveLength(23);
  });

  it('is not taken for a file without the authority when it breaks off before it', async () => {
    const [header, ...rows] = JAN_JUN_2019.trimEnd().split('\n');
    const before = rows.filter((row) => row.startsWith('ISNE,'));
    const eia = only([header, ...before].join('\n').slice(0, -30));
    expect(
      gapsOf(await load(eia, 'WACM', range('2019-01-01T07:00Z', '2019-01-01T09:00Z'))),
    ).toEqual(['upstream_unavailable 2019-01-01T07:00Z..2019-01-01T09:00Z']);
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
