/**
 * @fileoverview EIA's files of flows between neighbors read through the service: what a blank is, why
 * hours are missing, and what is downloaded when several callers want one file. Rows are EIA's own,
 * cut from its files of 2026-12-24.
 * @module tests/services/eia/interchange-files
 */

import { describe, expect, it, vi } from 'vitest';
import type { CallScope, EiaService, FlowSeries } from '@/services/grid/types.js';
import { FOREIGN_NEIGHBORS } from '@/services/places/data/foreign-neighbors.data.js';
import { REGIONS } from '@/services/places/data/regions.data.js';
import { restoreClockAfterEach, startCall, utc } from '../../helpers/clock.js';
import {
  type Eia,
  type EiaSites,
  eiaFile,
  eiaFixture,
  openEia,
  regionRef,
} from '../../helpers/eia.js';
import { after, gapsOf, range, rowsOf, type Site, startsOf } from '../../helpers/market.js';
import { span } from '../../helpers/series.js';
import { rejection, stalled } from '../../helpers/upstream.js';

restoreClockAfterEach();

const NOW = '2026-12-24T18:00:00Z';
const FLOWS_2024 = eiaFixture('eia-interchange-2024-jan-jun.csv');
const FLOWS_2026 = eiaFixture('eia-interchange-2026-jul-dec.csv');
const FILES: NonNullable<EiaSites['files']> = {
  INTERCHANGE_2015_Jul_Dec: eiaFile(eiaFixture('eia-interchange-2015-jul-dec.csv')),
  INTERCHANGE_2024_Jan_Jun: eiaFile(FLOWS_2024),
  INTERCHANGE_2026_Jul_Dec: eiaFile(FLOWS_2026),
};
const open = (files: EiaSites['files'] = {}, at = NOW) =>
  openEia(at, { files: { ...FILES, ...files } });

type Ask = readonly [key: string, start: string, end: string];

async function read(service: EiaService, call: CallScope, [key, start, end]: Ask) {
  const found = await service.flows([{ ...regionRef(key), ...span(start, end) }], call);
  const series = found.get(key);
  if (!series) throw new Error(`No flows for ${key}.`);
  return series;
}

const flowsOf = (eia: Eia, ...ask: Ask): Promise<FlowSeries> =>
  eia.call((service, call) => read(service, call, ask));

const idsOf = ({ neighbors }: FlowSeries): string[] => neighbors.map(({ id }) => id);

const PEAK = ['BPAT', '2024-01-13T17:00Z', '2024-01-13T20:00Z'] as const;
const LAST = ['PJM', '2026-12-23T03:00Z', '2026-12-23T05:00Z'] as const;

describe('a flow without a figure', () => {
  it('is no flow of 0: an hour with nothing but blanks is missing', async () => {
    // Every neighbor of MISO's is blank in the second hour.
    const series = await flowsOf(open(), 'MISO', '2024-06-30T04:00Z', '2024-06-30T06:00Z');
    expect(startsOf(rowsOf(series))).toEqual(['2024-06-30T04:00Z']);
    expect(gapsOf(series)).toEqual(['missing_upstream 2024-06-30T05:00Z..2024-06-30T06:00Z']);
    expect(series.neighbors.map(({ id, mw }) => [id, ...mw])).toContainEqual([
      'MHEB',
      -34,
      Number.NaN,
    ]);
  });

  it('leaves the neighbor listed where none of its hours has one', async () => {
    const series = await flowsOf(open(), 'WAUE', '2015-07-01T06:00Z', '2015-07-01T08:00Z');
    expect(idsOf(series)).toEqual(['AECI', 'MISO', 'SWPP', 'WACM', 'WAUW']);
    expect(rowsOf(series)).toEqual([]);
    expect(gapsOf(series)).toEqual(['missing_upstream 2015-07-01T06:00Z..2015-07-01T08:00Z']);
    // The list comes from a report, though no flow does.
    expect(series.segments[0]?.sources).toHaveLength(1);
  });

  it('is missing before the last hour filed, on a day that has 25 hours', async () => {
    // EIA had none of PJM's flows for that day.
    const series = await flowsOf(open(), 'PJM', '2026-11-01T04:00Z', '2026-11-01T07:00Z');
    expect(gapsOf(series)).toEqual(['missing_upstream 2026-11-01T04:00Z..2026-11-01T07:00Z']);
    expect(series.neighbors.every(({ endMs, startMs }) => endMs - startMs === 3 * 3_600_000)).toBe(
      true,
    );
  });
});

describe('a window', () => {
  it('before July 2015 asks for nothing, and part of one says where EIA begins', async () => {
    const eia = open();
    const old = await flowsOf(eia, 'BPAT', '1999-01-01T00:00Z', '2015-01-01T00:00Z');
    expect(gapsOf(old)).toEqual(['before_history 1999-01-01T00:00Z..2015-01-01T00:00Z']);
    expect(eia.asked()).toEqual([]);
    const part = await flowsOf(eia, 'WAUE', '2015-06-30T00:00Z', '2015-07-01T07:00Z');
    expect(gapsOf(part)).toEqual([
      'before_history 2015-06-30T00:00Z..2015-07-01T06:00Z',
      'missing_upstream 2015-07-01T06:00Z..2015-07-01T07:00Z',
    ]);
  });

  it('of a retired authority finds nothing, which is no sign of flows still to come', async () => {
    const series = await flowsOf(open(), 'WACM', '2026-12-22T00:00Z', '2026-12-24T00:00Z');
    expect(gapsOf(series)).toEqual(['missing_upstream 2026-12-22T00:00Z..2026-12-24T00:00Z']);
    expect(series.neighbors).toEqual([]);
  });

  it('across two half-years reads both, and joins each neighbor’s hours', async () => {
    const row = (neighbor: string, mw: number, end: string) => `BPAT,,,${neighbor},${mw},,${end},,`;
    const [header = ''] = FLOWS_2024.split('\n');
    const file = (...rows: string[]) => eiaFile(`${[header, ...rows].join('\n')}\n`);
    const eia = open({
      INTERCHANGE_2024_Jan_Jun: file(
        row('CISO', 100, '07/01/2024 7:00:00 AM'),
        row('HGMA', 5, '07/01/2024 7:00:00 AM'),
      ),
      INTERCHANGE_2024_Jul_Dec: file(
        row('CISO', -200, '07/01/2024 8:00:00 AM'),
        row('SIKE', 7, '07/01/2024 8:00:00 AM'),
      ),
    });
    const series = await flowsOf(eia, 'BPAT', '2024-07-01T06:00Z', '2024-07-01T08:00Z');
    expect(eia.asked().toSorted()).toEqual([
      'GET INTERCHANGE_2024_Jan_Jun',
      'GET INTERCHANGE_2024_Jul_Dec',
    ]);
    expect(series.gaps).toEqual([]);
    expect(series.neighbors.map(({ id, mw }) => [id, ...mw])).toEqual([
      ['CISO', 100, -200],
      ['HGMA', 5, Number.NaN],
      ['SIKE', Number.NaN, 7],
    ]);
  });

  it('stops at its share of the row ceiling', async () => {
    const found = await open().call((service, call) => read(service, call, PEAK), {
      rowsPerSeries: 2,
    });
    expect(rowsOf(found)).toHaveLength(2);
    expect(gapsOf(found)).toEqual(['row_ceiling 2024-01-13T19:00Z..2024-01-13T20:00Z']);
  });
});

describe('one file for several callers', () => {
  const slow = (text: string): Site => {
    const whole = eiaFile(text);
    return async (url, request) => after(2_000, await whole(url, request), request);
  };

  it('gives each its own region, in one download when they come together', async () => {
    const eia = open({ INTERCHANGE_2026_Jul_Dec: slow(FLOWS_2026) });
    const found = await eia.call((service, call) =>
      Promise.all([
        read(service, call, LAST),
        read(service, startCall().call, ['AVRN', '2026-12-23T06:00Z', '2026-12-23T08:00Z']),
      ]),
    );
    expect(found.map(idsOf)).toEqual([
      ['CPLE', 'CPLW', 'DUK', 'LGEE', 'MISO', 'NYIS', 'TVA'],
      ['BPAT', 'PACW'],
    ]);
    expect(found.map(({ gaps }) => gaps)).toEqual([[], []]);
    expect(eia.asked()).toEqual(['GET INTERCHANGE_2026_Jul_Dec']);
  });

  it('goes on for one when the other leaves, whose leaving is an error', async () => {
    const eia = open({ INTERCHANGE_2026_Jul_Dec: slow(FLOWS_2026) });
    const [left, stayed] = await eia.call(async (service, call) => {
      const { call: theirs, leave } = startCall();
      const leaving = rejection(read(service, theirs, LAST));
      const staying = read(service, call, ['AVRN', '2026-12-23T06:00Z', '2026-12-23T08:00Z']);
      setTimeout(leave, 1_000);
      return Promise.all([leaving, staying]);
    });
    expect(left).toMatchObject({ name: 'AbortError' });
    expect(rowsOf(stayed)).toHaveLength(2);
    expect(eia.asked()).toEqual(['GET INTERCHANGE_2026_Jul_Dec']);
  });

  it('holds nobody up for long when it stalls, and is asked for again', async () => {
    const [header = ''] = FLOWS_2026.split('\n');
    const eia = open({
      BALANCE_2026_Jul_Dec: eiaFile(eiaFixture('eia-balance-2026-jul-dec.csv')),
      INTERCHANGE_2026_Jul_Dec: (_, request) => stalled(`${header}\n`)(request),
    });
    const startMs = Date.now();
    const [flows, demand] = await eia.call(async (service, call) => {
      const waiting = read(service, call, LAST).then((series) => ({
        ms: Date.now() - startMs,
        series,
      }));
      await new Promise((resolve) => setTimeout(resolve, 1_000));
      const { call: other } = startCall();
      const window = range('2026-12-22T03:00Z', '2026-12-22T05:00Z');
      const found = await service.load([regionRef('PJM')], window, other);
      const ms = Date.now() - startMs;
      return [await waiting, { ms, rows: rowsOf(found.get('PJM') ?? { gaps: [], segments: [] }) }];
    });
    // Another caller's demand waits for its turn to be read, and no longer than one stall.
    expect(demand.rows).toHaveLength(2);
    expect(demand.ms).toBeLessThanOrEqual(6_000);
    expect(eia.asked().filter((name) => name.includes('INTERCHANGE'))).toHaveLength(3);
    expect(gapsOf(flows.series)).toEqual([
      'upstream_unavailable 2026-12-23T03:00Z..2026-12-23T05:00Z',
    ]);
    expect(flows.ms).toBeLessThanOrEqual(20_000);
  });

  it('is read again for a region it lacks, then asked by HEAD after an hour', async () => {
    const eia = open();
    await flowsOf(eia, ...LAST);
    await flowsOf(eia, 'AVRN', '2026-12-23T06:00Z', '2026-12-23T08:00Z');
    expect(rowsOf(await flowsOf(eia, ...LAST))).toHaveLength(2);
    expect(eia.asked()).toEqual(['GET INTERCHANGE_2026_Jul_Dec', 'GET INTERCHANGE_2026_Jul_Dec']);
    vi.advanceTimersByTime(61 * 60_000);
    expect(rowsOf(await flowsOf(eia, ...LAST))).toHaveLength(2);
    expect(eia.asked()).toEqual(['HEAD INTERCHANGE_2026_Jul_Dec']);
  });
});

it('without a column it needs fails, and leaves the hours open', async () => {
  const eia = open({
    INTERCHANGE_2024_Jan_Jun: eiaFile(FLOWS_2024.replace('"Interchange (MW)"', '"Flow (MW)"')),
  });
  const { gaps } = await flowsOf(eia, ...PEAK);
  expect(gaps).toMatchObject([
    {
      reason: 'upstream_unavailable',
      startMs: utc('2024-01-13T17:00Z'),
      endMs: utc('2024-01-13T20:00Z'),
    },
  ]);
});

it('the neighbors abroad are no regions, which have names of their own', () => {
  const regions = new Set(REGIONS.map(({ id }) => id));
  // Every code in the files of five half-years from 2015 to 2026 that isn't a region.
  expect([...FOREIGN_NEIGHBORS.keys()]).toEqual([
    'AESO',
    'BCHA',
    'CEN',
    'CFE',
    'HQT',
    'IESO',
    'MHEB',
    'NBSO',
    'SPC',
  ]);
  expect([...FOREIGN_NEIGHBORS.keys()].filter((id) => regions.has(id))).toEqual([]);
});
