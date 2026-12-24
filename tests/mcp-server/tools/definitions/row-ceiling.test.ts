/**
 * @fileoverview A window with more rows than one call returns, through each tool that reads rows: how
 * the first call says where it stopped, and that the call it asks for has exactly the rest. A call
 * has 120,000 rows, shared equally by its series before the first is read.
 * @module tests/mcp-server/tools/definitions/row-ceiling
 */

import type { AnyToolDefinition } from '@cyanheads/mcp-ts-core';
import { describe, expect, it } from 'vitest';
import { getGenerationTool } from '@/mcp-server/tools/definitions/get-generation.tool.js';
import { getLoadTool } from '@/mcp-server/tools/definitions/get-load.tool.js';
import { getPricesTool } from '@/mcp-server/tools/definitions/get-prices.tool.js';
import { restoreClockAfterEach, utc, withoutZeroSeconds } from '../../../helpers/clock.js';
import { steps } from '../../../helpers/market.js';
import { expectSame, nyisoSite } from '../../../helpers/tool-sites.js';
import {
  balanceFile,
  eiaGas,
  eiaHost,
  type Grid,
  HOSTS,
  openGrid,
} from '../../../helpers/whole-grid.js';

restoreClockAfterEach();

/** 17:15 on a Wednesday in New York. */
const NOW = '2026-12-23T22:15Z';
/** Writing and reading weeks of files takes real time on a busy machine. */
const HEAVY = { timeout: 60_000 };

interface Row {
  demand_mw?: number;
  interval_start: string;
  minutes: number;
  mw?: Record<string, number>;
  price?: number;
}
interface Result {
  days?: Record<string, unknown>[];
  gaps: { end: string; reason: string; start: string }[];
  guidance?: string;
  market_type?: string;
  next_start?: string;
  outcome: string;
  requested: string;
  rows: Row[];
  rows_total: number;
  summary: Record<string, unknown>;
}

/** The results of a call that worked, in the order asked. */
async function ask(
  grid: Grid,
  tool: AnyToolDefinition,
  input: Record<string, unknown>,
): Promise<Result[]> {
  const surfaces = await grid.run(tool, input);
  expect(surfaces.isError, surfaces.text).toBe(false);
  return surfaces.structured.results as Result[];
}
function first(results: readonly Result[]): Result {
  const [result] = results;
  if (!result) throw new Error('No results.');
  return result;
}

const startsOf = ({ rows }: Result): string[] => rows.map(({ interval_start }) => interval_start);

/** The time that the guidance says to send as `start`. */
const toldStart = ({ guidance = '' }: Result): string | undefined =>
  /^Reading stopped at (\S+)\. For the rest, call again for this item with start set to that time and the same end\.$/.exec(
    guidance,
  )?.[1];

/** How much of each clock hour the calls had between them, in minutes. */
function minutesByHour(calls: readonly Result[]): Map<string, number> {
  const minutes = new Map<string, number>();
  for (const { interval_start: hour, minutes: part } of calls.flatMap(({ rows }) => rows)) {
    minutes.set(hour, (minutes.get(hour) ?? 0) + part);
  }
  return minutes;
}

/** Every hour from one time up to another, each with all of its minutes. */
const wholeHours = (start: string, end: string): Map<string, number> =>
  new Map(steps(start, end, 60).map((hour) => [hour.replace('Z', ':00Z'), 60]));

describe('prices past the ceiling', HEAVY, () => {
  // Nine zones in two markets are 18 series of 6,666 rows each: 23 days, 3 hours, and 30 minutes of
  // real-time prices, and far more day-ahead hours than the 600 of these 25 days.
  const LOCATIONS = 'ABCDEFGHI'.split('').map((letter) => `Zone ${letter}`);
  const WINDOW = { start: '2026-11-16', end: '2026-12-10' };
  const START = '2026-11-16T05:00Z';
  const STOP = '2026-12-09T08:30:00Z';
  const END = '2026-12-11T05:00:00Z';
  const NATIVE = { locations: LOCATIONS, ...WINDOW, interval: 'native' };
  const open = () => openGrid(NOW, { [HOSTS.nyiso]: nyisoSite(NOW) });

  it('stop at the same time in every zone, and the shorter series are whole', async () => {
    const surfaces = await open().run(getPricesTool, { ...NATIVE, limit: 5 });
    expectSame(surfaces);
    const results = surfaces.structured.results as Result[];
    expect(results.map(({ market_type, requested }) => [requested, market_type])).toEqual(
      LOCATIONS.flatMap((zone) => [
        [zone, 'real_time'],
        [zone, 'day_ahead'],
      ]),
    );
    for (const result of results) {
      if (result.market_type === 'day_ahead') {
        expect(result).toMatchObject({ outcome: 'ok', rows_total: 600, gaps: [] });
        expect(result).not.toHaveProperty('next_start');
        expect(result).not.toHaveProperty('guidance');
        continue;
      }
      expect(result).toMatchObject({
        outcome: 'partial',
        rows_total: 6_666,
        next_start: STOP,
        gaps: [{ reason: 'row_ceiling', start: STOP, end: END }],
        summary: { intervals: 6_666, minutes_covered: 33_330, minutes_expected: 36_000 },
      });
      expect(toldStart(result)).toBe(STOP);
    }
    // Rows that were read are paged as ever, whatever was not.
    expect(surfaces.structured).toMatchObject({ next_offset: 5, truncated: true });
  });

  it('go on, in the call that the guidance names, at the first interval not served', async () => {
    const grid = open();
    // The last page of what the first call read.
    const stopped = first(
      await ask(grid, getPricesTool, { ...NATIVE, limit: 1000, offset: 6_000 }),
    );
    expect(startsOf(stopped).map(withoutZeroSeconds)).toEqual(steps('2026-12-07T01:00Z', STOP, 5));
    const rest = {
      ...NATIVE,
      locations: ['Zone A'],
      market_type: 'real_time',
      start: toldStart(stopped),
      limit: 1000,
    };
    const surfaces = await grid.run(getPricesTool, rest);
    expectSame(surfaces);
    const result = first(surfaces.structured.results as Result[]);
    expect(result).toMatchObject({ outcome: 'ok', gaps: [], rows_total: 534 });
    expect(result).not.toHaveProperty('next_start');
    expect(startsOf(result).map(withoutZeroSeconds)).toEqual(steps(STOP, END, 5));
    // The two calls have the 25 days between them.
    expect(stopped.rows_total + result.rows_total).toBe(steps(START, END, 5).length);
  });

  it('share the hour that the ceiling falls in, by the minutes that each call read', async () => {
    const grid = open();
    const hourly = { ...NATIVE, interval: 'hourly', limit: 1000 };
    const stopped = first(await ask(grid, getPricesTool, hourly));
    expect(stopped.rows.at(-1)).toMatchObject({
      interval_start: '2026-12-09T08:00:00Z',
      minutes: 30,
    });
    const rest = first(
      await ask(grid, getPricesTool, {
        ...hourly,
        locations: ['Zone A'],
        market_type: 'real_time',
        start: stopped.next_start,
      }),
    );
    expect(rest.rows[0]).toMatchObject({ interval_start: '2026-12-09T08:00:00Z', minutes: 30 });
    expect(minutesByHour([stopped, rest])).toEqual(wholeHours(START, END));
  });

  it('cut a day in two, and each call sums up the part it read', async () => {
    const grid = open();
    const daily = { ...NATIVE, include_days: true, limit: 1 };
    const stopped = await grid.run(getPricesTool, daily);
    expectSame(stopped);
    expect(stopped.structured.notice).toContain('is only part of that day.');
    const [realTime, dayAhead] = stopped.structured.results as Result[];
    expect(realTime?.next_start).toBe(STOP);
    expect(realTime?.days).toHaveLength(24);
    // Real time is at 40 in Zone A, and day ahead goes up by 0.60 an hour from 4,927.80. By 03:30
    // the mean of day ahead is 4,928.57143, and after it 4,935.74634.
    expect(realTime?.days?.slice(-2)).toMatchObject([
      { date: '2026-12-08', minutes_covered: 1440, minutes_in_day: 1440, spread_minutes: 1440 },
      {
        date: '2026-12-09',
        minutes_covered: 210,
        minutes_in_day: 1440,
        mean_spread: -4888.57143,
        spread_minutes: 210,
      },
    ]);
    // Day ahead was read to the end.
    expect(dayAhead?.days).toHaveLength(25);
    expect(dayAhead?.days?.at(-2)).toMatchObject({ date: '2026-12-09', minutes_covered: 1440 });

    const [rest] = await ask(grid, getPricesTool, {
      ...daily,
      locations: ['Zone A'],
      start: realTime?.next_start,
    });
    expect(rest?.days).toMatchObject([
      {
        date: '2026-12-09',
        minutes_covered: 1230,
        minutes_in_day: 1440,
        mean_spread: -4895.74634,
        spread_minutes: 1230,
      },
      { date: '2026-12-10', minutes_covered: 1440, minutes_in_day: 1440 },
    ]);
  });
});

// Ten regions have 12,000 rows each: 41 days and 16 hours of 5-minute values.
const WINDOW = { start: '2026-11-09', end: '2026-12-22' };
const START = '2026-11-09T05:00Z';
const STOP = '2026-12-20T21:00:00Z';
const END = '2026-12-23T05:00:00Z';

describe('demand past the ceiling', HEAVY, () => {
  const REGIONS = 'ABCDEFGHIJ'.split('').map((letter) => `Zone ${letter}`);

  it('stops at the same time in every zone, and the next call has exactly the rest', async () => {
    const grid = openGrid(NOW, { [HOSTS.nyiso]: nyisoSite(NOW) });
    const native = { regions: REGIONS, ...WINDOW, interval: 'native' };
    const surfaces = await grid.run(getLoadTool, { ...native, limit: 5, offset: 11_990 });
    expectSame(surfaces);
    const results = surfaces.structured.results as Result[];
    expect(results.map(({ requested }) => requested)).toEqual(REGIONS);
    for (const result of results) {
      expect(result).toMatchObject({
        outcome: 'partial',
        rows_total: 12_000,
        next_start: STOP,
        gaps: [{ reason: 'row_ceiling', start: STOP, end: END }],
        summary: { minutes_covered: 60_000, minutes_expected: 63_360 },
      });
      expect(toldStart(result)).toBe(STOP);
    }
    expect(surfaces.structured.next_offset).toBe(11_995);

    // A thousand hours are what the first call read, so they fit on a page.
    const hourly = { ...native, interval: 'hourly', limit: 1000 };
    const stopped = first(await ask(grid, getLoadTool, hourly));
    const rest = await grid.run(getLoadTool, {
      ...hourly,
      regions: ['Zone A'],
      start: toldStart(first(results)),
    });
    expectSame(rest);
    const result = first(rest.structured.results as Result[]);
    expect(result).toMatchObject({ outcome: 'ok', gaps: [], rows_total: 56 });
    expect(result).not.toHaveProperty('next_start');
    // A zone's demand is 100 MW for every hour of the UTC day.
    expect(stopped.rows.at(-1)).toMatchObject({
      interval_start: '2026-12-20T20:00:00Z',
      demand_mw: 2_000,
    });
    expect(result.rows[0]).toMatchObject({ interval_start: STOP, demand_mw: 2_100 });
    expect([...startsOf(stopped), ...startsOf(result)].map(withoutZeroSeconds)).toEqual(
      steps(START, END, 60),
    );
    expect(minutesByHour([stopped, result])).toEqual(wholeHours(START, END));
  });
});

describe('generation past the ceiling', HEAVY, () => {
  // Nine authorities on Eastern time that EIA serves by the hour, beside New York's 5 minutes.
  const FROM_EIA = ['PJM', 'ISNE', 'DUK', 'CPLE', 'CPLW', 'FPL', 'FPC', 'TEC', 'JEA'];
  const REGIONS = ['NYIS', ...FROM_EIA];

  it('stops where rows are many, not where they are few, and the next call has the rest', async () => {
    const hours = FROM_EIA.map((key) => ({ key, start: START, end: END }));
    const grid = openGrid(NOW, {
      [HOSTS.nyiso]: nyisoSite(NOW),
      [HOSTS.eiaFiles]: eiaHost({ BALANCE_2026_Jul_Dec: balanceFile(hours) }),
    });
    const native = { regions: REGIONS, ...WINDOW, interval: 'native' };
    const surfaces = await grid.run(getGenerationTool, { ...native, limit: 5, offset: 1_050 });
    expectSame(surfaces);
    const [newYork, ...others] = surfaces.structured.results as Result[];
    if (!newYork) throw new Error('No results.');
    expect(newYork).toMatchObject({
      requested: 'NYIS',
      outcome: 'partial',
      rows_total: 12_000,
      next_start: STOP,
      gaps: [{ reason: 'row_ceiling', start: STOP, end: END }],
      summary: { minutes_covered: 60_000, minutes_expected: 63_360 },
    });
    expect(toldStart(newYork)).toBe(STOP);
    expect(others.map(({ requested }) => requested)).toEqual(FROM_EIA);
    for (const result of others) {
      expect(result).toMatchObject({ outcome: 'ok', rows_total: 1_056, gaps: [] });
      expect(result).not.toHaveProperty('next_start');
      expect(result.rows[0]?.mw).toMatchObject({
        natural_gas: eiaGas(utc(START) + 1_050 * 3_600_000),
      });
    }

    const hourly = { ...native, interval: 'hourly', limit: 1000 };
    const stopped = first(await ask(grid, getGenerationTool, hourly));
    const rest = await grid.run(getGenerationTool, {
      ...hourly,
      regions: ['NYIS'],
      start: toldStart(newYork),
    });
    expectSame(rest);
    const result = first(rest.structured.results as Result[]);
    expect(result).toMatchObject({ outcome: 'ok', gaps: [], rows_total: 56 });
    expect(result).not.toHaveProperty('next_start');
    // 50 MW of nuclear and 10 of wind for every hour of the UTC day.
    expect(result.rows[0]).toMatchObject({
      interval_start: STOP,
      mw: { nuclear: 1_050, wind: 210 },
    });
    expect([...startsOf(stopped), ...startsOf(result)].map(withoutZeroSeconds)).toEqual(
      steps(START, END, 60),
    );
    expect(minutesByHour([stopped, result])).toEqual(wholeHours(START, END));
  });
});
