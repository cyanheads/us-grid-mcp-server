/**
 * @fileoverview The pieces every data tool shares: inputs as people type and paste them, windows at
 * their edges, limits, outcomes, and the output pieces filled from service types.
 * @module tests/mcp-server/tools/shared/schemas
 */

import { z } from '@cyanheads/mcp-ts-core';
import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import { describe, expect, it } from 'vitest';
import {
  candidateOutput,
  clampLimit,
  fuelMwOutput,
  gapOutput,
  intervalInput,
  itemsInput,
  locationOutput,
  marketInput,
  nextStart,
  outcomeOutput,
  priceOutcome,
  ROW_LIMIT_CAP,
  regionOutput,
  resolveWindow,
  roundMinutes,
  roundMw,
  roundPrice,
  roundShare,
  rowFields,
  rowLimitInput,
  rowOffsetInput,
  seriesOutcome,
  sourceInput,
  sourceOutput,
  splitItems,
  stageInput,
  toCandidates,
  toGaps,
  toLocation,
  toRegion,
  toRowTimes,
  toSources,
  windowInputs,
} from '@/mcp-server/tools/shared/schemas.js';
import { FUELS } from '@/services/grid/fuels.js';
import type { GapReason } from '@/services/grid/types.js';
import { utc } from '../../../helpers/clock.js';
import { EASTERN, PACIFIC } from '../../../helpers/local-time.js';
import { gap, price, segment, series, sourceRef, span } from '../../../helpers/series.js';

const NOW = utc('2026-12-23T12:00Z');

const invalidWindow = (detail: string) =>
  expect.objectContaining({
    code: JsonRpcErrorCode.ValidationError,
    data: expect.objectContaining({ reason: 'invalid_window' }),
    message: expect.stringContaining(detail),
  });

describe('inputs', () => {
  const Input = z.object({
    ...windowInputs('the latest interval'),
    interval: intervalInput,
    limit: rowLimitInput,
    market: marketInput,
    offset: rowOffsetInput,
    source: sourceInput,
    stage: stageInput,
  });

  it('are all optional, in the schema a client sees and when they are parsed', () => {
    expect(z.toJSONSchema(Input, { io: 'input' }).required ?? []).toEqual([]);
    expect(Input.parse({})).toEqual({
      interval: 'hourly',
      limit: 24,
      offset: 0,
      source: 'auto',
      stage: false,
    });
  });

  it('take a field that a form left blank as not given', () => {
    const { end, market, start } = Input.parse({ end: ' ', market: '', start: '' });
    expect([end, market, start]).toEqual([undefined, undefined, undefined]);
  });

  it('say what the window is without start and end', () => {
    expect(windowInputs('the last 24 hours').start.description).toContain(
      'Omit start and end for the last 24 hours.',
    );
  });

  it.each([
    ['CAISO', 'CAISO'],
    [' caiso ', 'CAISO'],
    ['iso-ne', 'ISO-NE'],
    ['ISONE', 'ISO-NE'],
    ['ISO NE', 'ISO-NE'],
    ['ISO\u2011NE', 'ISO-NE'],
    ['ISO–NE', 'ISO-NE'],
    ['Iso\u00a0ne\u200b', 'ISO-NE'],
    ['pjm', 'PJM'],
  ])('read the market %j', (text, market) => {
    expect(marketInput.parse(text)).toBe(market);
  });

  it.each(['New England', 'EIA', 'constructor', 7])('refuse the market %j', (value) => {
    expect(marketInput.safeParse(value).success).toBe(false);
  });

  it('name the seven markets when one is refused', () => {
    const { error } = marketInput.safeParse('Texas');
    for (const id of ['CAISO', 'ERCOT', 'MISO', 'NYISO', 'ISO-NE', 'SPP', 'PJM']) {
      expect(error?.message).toContain(id);
    }
  });

  it('take any whole limit from 1, and any whole offset from 0', () => {
    expect(rowLimitInput.parse(5_000)).toBe(5_000);
    expect(rowOffsetInput.parse(0)).toBe(0);
    for (const limit of [0, -1, 1.5, '10']) {
      expect(rowLimitInput.safeParse(limit).success).toBe(false);
    }
    expect(rowOffsetInput.safeParse(-1).success).toBe(false);
  });
});

describe('clampLimit', () => {
  it('uses a limit up to the maximum as it is', () => {
    expect(clampLimit(1, ROW_LIMIT_CAP)).toEqual({ limit: 1 });
    expect(clampLimit(1_000, ROW_LIMIT_CAP)).toEqual({ limit: 1_000 });
  });

  it('lowers a larger one, and says both numbers', () => {
    const { limit, notice } = clampLimit(1_001, ROW_LIMIT_CAP);
    expect(limit).toBe(1_000);
    // Whether there is a rest is known only once the rows are.
    expect(notice).toBe('limit 1001 is over the maximum, so 1000 was used.');
  });
});

describe('item lists', () => {
  const items = Array.from({ length: 50 }, (_, index) => `Zone ${index}`);

  it('hold from 1 to 50 items', () => {
    const schema = itemsInput('Places.');
    expect(schema.safeParse(items).success).toBe(true);
    expect(schema.safeParse([]).success).toBe(false);
    expect(schema.safeParse([...items, 'one more']).success).toBe(false);
  });

  it('are split into the first ten and the rest, in order', () => {
    expect(splitItems(items.slice(0, 10))).toEqual({
      processed: items.slice(0, 10),
      deferred: [],
    });
    expect(splitItems(items)).toEqual({
      processed: items.slice(0, 10),
      deferred: items.slice(10),
    });
  });

  it('finish in as many calls as the rest is sent again', () => {
    const read: string[] = [];
    let left: readonly string[] = items;
    let calls = 0;
    while (left.length > 0) {
      const { deferred, processed } = splitItems(left);
      read.push(...processed);
      left = deferred;
      calls++;
    }
    expect(read).toEqual(items);
    expect(calls).toBe(5);
  });

  it('count entries that differ in case or spacing once, as first typed', () => {
    const typed = ['San Diego', 'SP15', ' san  diego', 'San\u00a0Diego ', 'sp15', 'SP 15'];
    expect(splitItems(typed)).toEqual({ processed: ['San Diego', 'SP15', 'SP 15'], deferred: [] });
    // Repeats don't use up a place among the ten.
    const repeated = [...Array<string>(9).fill('SP15'), ...items.slice(0, 10)];
    expect(splitItems(repeated)).toEqual({
      processed: ['SP15', ...items.slice(0, 9)],
      deferred: items.slice(9, 10),
    });
  });
});

describe('resolveWindow', () => {
  const start = (text: string, zone = EASTERN) => {
    const window = resolveWindow({ start: text, end: '2027-06-01' }, zone, NOW);
    return window.kind === 'range' ? window.startMs : undefined;
  };

  it('is the latest interval without either edge', () => {
    expect(resolveWindow({}, EASTERN, NOW)).toEqual({ kind: 'latest' });
  });

  it.each([
    ['2026-11-01', EASTERN, '2026-11-01T04:00Z', '2026-11-02T05:00Z'],
    ['2026-03-08', PACIFIC, '2026-03-08T08:00Z', '2026-03-09T07:00Z'],
    ['2026-07-04', 'EST', '2026-07-04T05:00Z', '2026-07-05T05:00Z'],
  ])('takes %s twice as that whole day in %s', (date, zone, from, to) => {
    expect(resolveWindow({ start: date, end: date }, zone, NOW)).toEqual({
      kind: 'range',
      ...span(from, to),
    });
  });

  it('ends before a time, and after a date', () => {
    expect(
      resolveWindow({ start: '2026-12-01T00:00', end: '2026-12-02T00:00' }, EASTERN, NOW),
    ).toEqual({ kind: 'range', ...span('2026-12-01T05:00Z', '2026-12-02T05:00Z') });
    expect(resolveWindow({ start: '2026-12-01T00:00', end: '2026-12-02' }, EASTERN, NOW)).toEqual({
      kind: 'range',
      ...span('2026-12-01T05:00Z', '2026-12-03T05:00Z'),
    });
  });

  it.each([
    ['2026-12-01T14:00Z', '2026-12-01T14:00Z'],
    ['2026-12-01t14:00z', '2026-12-01T14:00Z'],
    ['2026-12-01T14:00', '2026-12-01T19:00Z'],
    ['2026-12-01 14:00', '2026-12-01T19:00Z'],
    ['  2026-12-01T14:00 ', '2026-12-01T19:00Z'],
    ['2026-12-01T14', '2026-12-01T19:00Z'],
    ['2026-12-01T14:05:30', '2026-12-01T19:05:30Z'],
    ['2026-12-01T14:05:30.123456789Z', '2026-12-01T14:05:30Z'],
    ['2026-12-01T14:00-08:00', '2026-12-01T22:00Z'],
    ['2026-12-01T14:00-0800', '2026-12-01T22:00Z'],
    ['2026-12-01T14:00-08', '2026-12-01T22:00Z'],
    // As git and some databases print a time.
    ['2026-12-01 14:00:00 -0800', '2026-12-01T22:00Z'],
    ['2026-12-01T14:00+05:30', '2026-12-01T08:30Z'],
    ['2026-12-01T24:00', '2026-12-02T05:00Z'],
    ['2024-02-29', '2024-02-29T05:00Z'],
    // In the hour that repeats: without an offset the first pass, with one the pass it names.
    ['2026-11-01T01:30', '2026-11-01T05:30Z'],
    ['2026-11-01T01:30-04:00', '2026-11-01T05:30Z'],
    ['2026-11-01T01:30-05:00', '2026-11-01T06:30Z'],
    // In the hour that is skipped.
    ['2026-03-08T02:30', '2026-03-08T07:30Z'],
    // As pasted from a page: en dashes, a minus sign, and invisible marks.
    ['2026–12–01T14:00−08:00', '2026-12-01T22:00Z'],
    ['\u200e2026-12-01\u200b', '2026-12-01T05:00Z'],
  ])('reads %j', (text, instant) => {
    expect(start(text)).toBe(utc(instant));
  });

  it.each(['\u00a0', '\u202f'])('reads a time pasted with the space %j in it', (space) => {
    // It looks the same as the plain form, which is read, so a refusal could not be understood.
    expect(start(`2026-12-01${space}14:00`)).toBe(utc('2026-12-01T19:00Z'));
  });

  it.each([
    'yesterday',
    '12/01/2026',
    '20261201',
    '2026-12',
    '2026-1-1',
    '2026-13-01',
    '2026-00-10',
    '2026-02-29',
    '2026-02-30',
    '2026-11-31',
    '2026-12-01T',
    '2026-12-01Z',
    'T14:00',
    '2026-12-01T25:00',
    '2026-12-01T24:01',
    '2026-12-01T12:60',
    '2026-12-01T12:00:60',
    '2026-12-01T12:00+15:00',
    '2026-12-01T12:00+05:60',
    '2026-12-01T12:00 EST',
    '1899-12-31',
    '2100-01-01',
    '2026-12-01; DROP TABLE',
  ])('refuses %j in either place, and shows a form that works', (text) => {
    expect(() => resolveWindow({ start: text }, EASTERN, NOW)).toThrow(
      invalidWindow('start is not an ISO 8601 date or time'),
    );
    expect(() => resolveWindow({ start: '2026-01-01', end: text }, EASTERN, NOW)).toThrow(
      invalidWindow('end is not an ISO 8601 date or time'),
    );
    expect(() => resolveWindow({ start: text }, EASTERN, NOW)).toThrow(
      invalidWindow('2026-11-01T14:00-05:00'),
    );
  });

  it('refuses an end without a start', () => {
    expect(() => resolveWindow({ end: '2026-12-01' }, EASTERN, NOW)).toThrow(
      invalidWindow('end was given without start'),
    );
  });

  it('refuses an end that is not after the start, with both in UTC', () => {
    const at = '2026-12-01T14:00Z';
    expect(() => resolveWindow({ start: at, end: at }, EASTERN, NOW)).toThrow(
      invalidWindow('end (2026-12-01T14:00:00Z) is not after start (2026-12-01T14:00:00Z)'),
    );
    expect(() => resolveWindow({ start: '2026-12-02', end: '2026-12-01' }, EASTERN, NOW)).toThrow(
      invalidWindow('is not after start'),
    );
    // One second is a window.
    expect(resolveWindow({ start: at, end: '2026-12-01T14:00:01Z' }, EASTERN, NOW)).toMatchObject({
      kind: 'range',
    });
  });

  it('runs an open window to where the caller says, and refuses one that starts there', () => {
    expect(resolveWindow({ start: '2026-12-23T11:59:59Z' }, EASTERN, NOW)).toEqual({
      kind: 'range',
      startMs: NOW - 1_000,
      endMs: NOW,
    });
    for (const late of ['2026-12-23T12:00Z', '2026-12-24']) {
      expect(() => resolveWindow({ start: late }, EASTERN, NOW)).toThrow(
        invalidWindow(
          'is not before 2026-12-23T12:00:00Z, where a window without end stops. Send an earlier start, or an end as well.',
        ),
      );
    }
    // With an end of its own, a window may lie ahead: a forecast has one.
    expect(resolveWindow({ start: '2026-12-24', end: '2026-12-24' }, EASTERN, NOW)).toMatchObject({
      kind: 'range',
    });
  });
});

describe('outcomes', () => {
  const rows = [price('2026-12-23T10:00Z', 60, 20)];
  const at = (reason: GapReason, filledBy?: 'EIA') =>
    gap('2026-12-23T11:00Z', '2026-12-23T12:00Z', reason, { ...(filledBy && { filledBy }) });

  it('is ok when all that is published was read, or EIA filled the rest', () => {
    expect(seriesOutcome(series(rows))).toBe('ok');
    expect(seriesOutcome(series(rows, [at('not_published_yet')]))).toBe('ok');
    expect(seriesOutcome(series(rows, [at('upstream_unavailable', 'EIA')]))).toBe('ok');
  });

  it.each([
    'before_history',
    'missing_upstream',
    'needs_eia_key',
    'upstream_unavailable',
    'key_rejected',
    'time_budget',
    'row_ceiling',
  ] as const)('is partial when rows came with a gap for %s', (reason) => {
    expect(seriesOutcome(series(rows, [at(reason)]))).toBe('partial');
  });

  it('is named by the first reason that applies when there are no rows', () => {
    const order: [GapReason, string][] = [
      ['time_budget', 'partial'],
      ['upstream_unavailable', 'upstream_unavailable'],
      ['needs_eia_key', 'needs_eia_key'],
      ['key_rejected', 'price_not_covered'],
      ['missing_upstream', 'no_data'],
    ];
    for (const [index, [, outcome]] of order.entries()) {
      // Later reasons come first in the list, which must not matter.
      const gaps = order.slice(index).map(([reason]) => at(reason));
      expect(priceOutcome(series([], gaps.toReversed()))).toBe(outcome);
    }
    expect(seriesOutcome(series([]))).toBe('no_data');
    // Only a price has a key that an operator can refuse.
    expect(seriesOutcome(series([], [at('key_rejected')]))).toBe('no_data');
  });

  it('does not take a segment without rows for data', () => {
    expect(seriesOutcome({ gaps: [], segments: [segment([])] })).toBe('no_data');
  });

  it('continues where reading stopped, and nowhere else', () => {
    expect(nextStart([at('missing_upstream'), at('time_budget')])).toBe('2026-12-23T11:00:00Z');
    expect(nextStart([at('row_ceiling')])).toBe('2026-12-23T11:00:00Z');
    expect(nextStart([at('upstream_unavailable'), at('not_published_yet')])).toBeUndefined();
  });

  it('lists only the outcomes a tool can return', () => {
    expect(outcomeOutput(['ok', 'partial']).options).toEqual(['ok', 'partial']);
  });
});

describe('numbers', () => {
  it.each(['34.79', '-15.19', '31.4430', '24.38106', '-0.00001', '1999.99999', '0'])(
    'keeps every digit of the published price %s',
    (published) => {
      expect(roundPrice(Number(published))).toBe(Number(published));
    },
  );

  it('drops the noise of binary sums, to the digits of each kind', () => {
    expect(roundPrice(12.340000000000002)).toBe(12.34);
    expect(roundMw(39_967.1004)).toBe(39_967.1);
    expect(roundMinutes(29 / 60)).toBe(0.48);
    expect(roundShare(1 / 3)).toBe(0.3333);
  });

  it('has no negative zero', () => {
    for (const round of [roundPrice, roundMw, roundMinutes, roundShare]) {
      expect(Object.is(round(-0.0000001), 0)).toBe(true);
    }
  });
});

describe('output pieces', () => {
  it('gives a row its start on both clocks, and its minutes', () => {
    const second = { startMs: utc('2026-11-01T07:15Z'), lengthSec: 29 };
    expect(toRowTimes(second, 'America/Chicago')).toEqual({
      interval_start: '2026-11-01T07:15:00Z',
      interval_start_local: '2026-11-01T01:15:00-06:00',
      minutes: 0.48,
    });
    const row = toRowTimes(second, 'America/Chicago', 0);
    expect(row.segment).toBe(0);
    expect(z.strictObject(rowFields).parse(row)).toEqual(row);
  });

  it('gives one entry per report, and numbers segments only when there are several', () => {
    const demand = sourceRef({ supplies: 'demand', publishedAtMs: utc('2026-12-23T10:05Z') });
    const forecast = sourceRef({
      basis: 'forecast',
      supplies: 'forecast',
      url: 'https://mis.nyiso.com/isolf.csv',
    });
    const first = segment([price('2026-12-23T10:00Z', 60, 1)], { sources: [demand, forecast] });
    const entry = {
      source: 'NYISO',
      report: 'Real-Time Market LBMP - Zonal',
      retrieved_at: '2026-11-01T12:00:00Z',
      basis: 'market_result',
      revision: 'not_stated',
      native_minutes: 5,
      start: '2026-12-23T10:00:00Z',
      end: '2026-12-23T11:00:00Z',
    };
    const alone = toSources([first]);
    expect(alone).toEqual([
      {
        ...entry,
        supplies: 'demand',
        published_at: '2026-12-23T10:05:00Z',
        url: 'https://mis.nyiso.com/public/csv/realtime/20261101realtime_zone.csv',
      },
      {
        ...entry,
        basis: 'forecast',
        supplies: 'forecast',
        url: 'https://mis.nyiso.com/isolf.csv',
      },
    ]);
    expect(z.array(sourceOutput.strict()).parse(alone)).toEqual(alone);

    const eia = segment([price('2026-12-23T11:00Z', 60, 1)], {
      basis: 'eia_adjusted',
      nativeLengthSec: 3_600,
      sources: [sourceRef({ source: 'EIA' })],
    });
    expect(toSources([first, eia]).map((item) => [item.source, item.segment])).toEqual([
      ['NYISO', 0],
      ['NYISO', 0],
      ['EIA', 1],
    ]);
  });

  it('gives one entry for files that differ only in their date, with how many there are', () => {
    const days = ['2026-12-20', '2026-12-21', '2026-12-22'];
    const files = days.flatMap((day, index) => [
      sourceRef({
        report: `NYISO real-time actual load, ${day}`,
        url: `https://mis.nyiso.com/${day}pal.csv`,
        supplies: 'demand',
        publishedAtMs: utc(`${day}T23:00Z`),
        // The first was read last.
        retrievedAtMs: utc('2026-12-23T12:00Z') - index * 60_000,
      }),
      sourceRef({
        report: `NYISO load forecast, ${day}`,
        url: `https://mis.nyiso.com/${day}isolf.csv`,
        supplies: 'forecast',
      }),
    ]);
    const month = sourceRef({ report: 'NYISO real-time actual load, archive of 2026-11' });
    const rows = [price('2026-11-20T10:00Z', 60, 1), price('2026-12-22T10:00Z', 60, 1)];
    const all = segment(rows, { sources: [month, ...files] });
    expect(
      toSources([all]).map(({ files, published_at, report, retrieved_at, url }) => ({
        files,
        published_at,
        report,
        retrieved_at,
        url,
      })),
    ).toEqual([
      expect.objectContaining({ report: 'NYISO real-time actual load, archive of 2026-11' }),
      // The newest file's name, address, and time, and the oldest read.
      {
        files: 3,
        published_at: '2026-12-22T23:00:00Z',
        report: 'NYISO real-time actual load, 2026-12-22',
        retrieved_at: '2026-12-23T11:58:00Z',
        url: 'https://mis.nyiso.com/2026-12-22pal.csv',
      },
      expect.objectContaining({ files: 3, report: 'NYISO load forecast, 2026-12-22' }),
    ]);
    const [alone, several] = toSources([all]);
    expect(alone).not.toHaveProperty('files');
    expect(alone).not.toHaveProperty('oldest_url');
    expect(several).toHaveProperty('oldest_url', 'https://mis.nyiso.com/2026-12-20pal.csv');
  });

  it('names only files from the time of the segment', () => {
    const archive = (month: string) =>
      sourceRef({
        report: `NYISO real-time actual load, archive of ${month}`,
        url: `https://mis.nyiso.com/${month}pal.zip`,
      });
    const half = (name: string) =>
      sourceRef({
        source: 'EIA',
        report: `Form EIA-930 balancing authorities, ${name}`,
        url: name,
      });
    // One read of three months gives both segments the same list.
    const sources = [archive('2026-10'), archive('2026-11'), archive('2026-12')];
    const [october, november, eia] = toSources([
      segment([price('2026-10-24T04:00Z', 60, 1), price('2026-10-31T23:00Z', 60, 1)], { sources }),
      segment([price('2026-11-19T05:00Z', 60, 1), price('2026-12-22T05:00Z', 60, 1)], { sources }),
      segment([price('2026-07-01T04:00Z', 60, 1)], {
        sources: [half('Jan-Jun 2026'), half('Jul-Dec 2026')],
      }),
    ]);
    // The month beside it stays when the segment comes within a day of it.
    expect(october).toMatchObject({
      files: 2,
      oldest_url: 'https://mis.nyiso.com/2026-10pal.zip',
      url: 'https://mis.nyiso.com/2026-11pal.zip',
    });
    expect(november).toMatchObject({
      files: 2,
      oldest_url: 'https://mis.nyiso.com/2026-11pal.zip',
      url: 'https://mis.nyiso.com/2026-12pal.zip',
    });
    expect(eia).toMatchObject({ files: 2 });
  });

  it('keeps a forecast that was issued days before, and a file with no date in its name', () => {
    const rows = [price('2026-12-23T10:00Z', 60, 1)];
    const issued = sourceRef({ report: 'NYISO load forecast, 2026-12-17', url: 'early' });
    const later = sourceRef({ report: 'NYISO load forecast, 2026-12-26', url: 'late' });
    const undated = sourceRef({ report: 'Real-time dashboard', url: 'none' });
    const named = toSources([segment(rows, { sources: [issued, later, undated] })]);
    expect(named.map(({ url }) => url)).toEqual(['early', 'none']);
    // Files that are all from another time are still the ones the rows came from.
    expect(toSources([segment(rows, { sources: [later] })]).map(({ url }) => url)).toEqual([
      'late',
    ]);
  });

  it.each([
    [
      'Form EIA-930 balancing authorities, Jan-Jun 2026',
      'Form EIA-930 balancing authorities, Jul-Dec 2026',
    ],
    ['SPP real-time prices, 2024', 'SPP real-time prices, 2025'],
    ['Real-time prices, 2026-12-21 to 2026-12-22', 'Real-time prices, 2026-12-23'],
  ])('takes %s and %s for one report', (older, newer) => {
    const sources = [older, newer].map((report) =>
      sourceRef({ report, url: `https://x/${report}` }),
    );
    const span = { startMs: utc('2024-12-01T00:00Z'), endMs: utc('2026-12-24T00:00Z') };
    const rows = [price('2026-12-23T10:00Z', 60, 1)];
    const entries = toSources([segment(rows, { sources, span })]);
    expect(entries).toMatchObject([{ files: 2, report: newer }]);
  });

  it('gives a gap its reason and the times that go with it', () => {
    const gaps = toGaps([
      gap('2026-12-23T10:00Z', '2026-12-23T11:00Z', 'not_published_yet', {
        availableFromMs: utc('2026-12-23T12:30Z'),
      }),
      gap('2026-12-23T11:00Z', '2026-12-23T12:00Z', 'needs_eia_key', {
        availableThroughMs: utc('2026-12-22T05:00Z'),
        source: 'EIA',
      }),
      gap('2026-12-23T12:00Z', '2026-12-23T13:00Z', 'upstream_unavailable', {
        filledBy: 'EIA',
        retryAfterSec: 60,
      }),
    ]);
    expect(gaps).toEqual([
      {
        start: '2026-12-23T10:00:00Z',
        end: '2026-12-23T11:00:00Z',
        reason: 'not_published_yet',
        available_from: '2026-12-23T12:30:00Z',
      },
      {
        start: '2026-12-23T11:00:00Z',
        end: '2026-12-23T12:00:00Z',
        reason: 'needs_eia_key',
        available_through: '2026-12-22T05:00:00Z',
      },
      {
        start: '2026-12-23T12:00:00Z',
        end: '2026-12-23T13:00:00Z',
        reason: 'upstream_unavailable',
        filled_by: 'EIA',
      },
    ]);
    expect(z.array(gapOutput.strict()).parse(gaps)).toEqual(gaps);
  });

  it('has a field for every fuel', () => {
    expect(Object.keys(fuelMwOutput.shape).toSorted()).toEqual([...FUELS].toSorted());
  });

  it('gives a location with what it matched and its other points', () => {
    const location = toLocation(
      {
        alternates: [{ id: 'TH_SP15_GEN-APND', market: 'CAISO', name: 'SP15 hub', type: 'hub' }],
        matchedName: 'Los Angeles, CA',
        matchedOn: 'city',
        note: 'Priced at the load zone.',
        point: {
          id: 'DLAP_SCE-APND',
          market: 'CAISO',
          marketTypes: ['real_time', 'day_ahead'],
          name: 'Southern California Edison',
          type: 'load_zone',
        },
      },
      PACIFIC,
    );
    expect(location).toEqual({
      id: 'DLAP_SCE-APND',
      name: 'Southern California Edison',
      type: 'load_zone',
      market: 'CAISO',
      timezone: PACIFIC,
      matched_on: 'city',
      matched_name: 'Los Angeles, CA',
      note: 'Priced at the load zone.',
      alternates: [{ id: 'TH_SP15_GEN-APND', market: 'CAISO', name: 'SP15 hub', type: 'hub' }],
    });
    expect(locationOutput.strict().parse(location)).toEqual(location);
  });

  it('gives a region an id that means it alone', () => {
    const match = { matchedName: 'Chicago, IL', matchedOn: 'city' } as const;
    const zone = toRegion({
      ...match,
      region: {
        authority: 'PJM',
        key: 'PJM:CE',
        name: 'PJM Interconnection',
        subRegion: 'CE',
        subRegionName: 'Commonwealth Edison',
        timeZone: EASTERN,
      },
      utilities: ['Commonwealth Edison Co'],
    });
    expect(zone).toEqual({
      id: 'PJM:CE',
      name: 'PJM Interconnection',
      authority: 'PJM',
      sub_region: 'CE',
      sub_region_name: 'Commonwealth Edison',
      timezone: EASTERN,
      matched_on: 'city',
      matched_name: 'Chicago, IL',
      utilities: ['Commonwealth Edison Co'],
    });
    expect(regionOutput.strict().parse(zone)).toEqual(zone);

    // SC alone is South Carolina.
    const utility = toRegion({
      ...match,
      region: { authority: 'SC', key: 'SC', name: 'Santee Cooper', timeZone: EASTERN },
    });
    expect(utility.id).toBe('EIA:SC');
    expect(utility).not.toHaveProperty('sub_region');
  });

  it('gives candidates without the fields they lack', () => {
    const candidates = toCandidates([
      { id: 'PSCO', name: 'Public Service Company of Colorado', type: 'region' },
      { id: 'WACM', name: 'WAPA Rocky Mountain', type: 'region', utilities: ['Poudre Valley REA'] },
    ]);
    expect(candidates).toEqual([
      { id: 'PSCO', name: 'Public Service Company of Colorado', type: 'region' },
      { id: 'WACM', name: 'WAPA Rocky Mountain', type: 'region', utilities: ['Poudre Valley REA'] },
    ]);
    expect(z.array(candidateOutput.strict()).parse(candidates)).toEqual(candidates);
  });
});
