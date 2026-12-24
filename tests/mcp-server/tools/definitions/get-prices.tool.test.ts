/**
 * @fileoverview The price tool from arguments to both sides of its result, over the real services and
 * a made-up network: windows, intervals, pages, lists of places, stored tables, and what is said of a
 * place or a source that gives no price. The design's own questions are in `questions.test.ts`.
 * @module tests/mcp-server/tools/definitions/get-prices.tool
 */

import { describe, expect, it } from 'vitest';
import { getPricesTool } from '@/mcp-server/tools/definitions/get-prices.tool.js';
import { restoreClockAfterEach, utc } from '../../../helpers/clock.js';
import { fixtureBytes } from '../../../helpers/fixtures.js';
import { after as delayed, type Site } from '../../../helpers/market.js';
import { absent, archiveOf, dayOf, endsIn, stamp } from '../../../helpers/nyiso.js';
import { priceFile, type Spikes } from '../../../helpers/nyiso-days.js';
import { type Surfaces, shownTables, toldError } from '../../../helpers/surfaces.js';
import { openTableStore, setCalendar } from '../../../helpers/table-store.js';
import {
  ERCOT_HOST,
  ercotHost,
  expectSame,
  flatOasis,
  nyisoSite,
  oasisHost,
} from '../../../helpers/tool-sites.js';
import { status } from '../../../helpers/upstream.js';
import { HOSTS, openGrid } from '../../../helpers/whole-grid.js';

restoreClockAfterEach();

/** 17:15 on a Wednesday in New York. */
const NOW = '2026-12-23T22:15Z';
const YESTERDAY = { start: '2026-12-22', end: '2026-12-22' };
const down: Site = status(503);

interface Row {
  congestion?: number;
  energy?: number;
  interval_start: string;
  interval_start_local: string;
  minutes: number;
  price: number;
}
interface Result {
  candidates?: { id: string }[];
  gaps?: { available_from?: string; end: string; reason: string; start: string }[];
  guidance?: string;
  location?: { id: string; matched_on: string };
  market_type?: string;
  next_start?: string;
  official_url?: string;
  outcome: string;
  region?: { id: string };
  requested: string;
  retry_after_seconds?: number;
  rows?: Row[];
  rows_total?: number;
  summary?: Record<string, unknown>;
  why?: string;
  window?: { end: string; start: string };
}
interface Prices {
  cap?: number;
  dataset?: { expires_at: string; name: string; row_count: number };
  deferred?: string[];
  next_offset?: number;
  notice?: string;
  results: Result[];
  shown?: number;
  truncated?: boolean;
}

/** The data of a result, once its text has been checked to hold the same. */
function pricesIn(surfaces: Surfaces): Prices {
  expectSame(surfaces);
  return surfaces.structured as unknown as Prices;
}
function only({ results }: Prices): Result {
  const [result, ...others] = results;
  if (!result || others.length > 0) throw new Error(`${results.length} results.`);
  return result;
}

const openNewYork = (spikes?: Spikes, now = NOW) =>
  openGrid(now, { [HOSTS.nyiso]: nyisoSite(now, spikes && { spikes }) });

/* ── Windows and intervals ──────────────────────────────────────────── */

describe('the latest interval', () => {
  it('is the newest real-time price and the day-ahead hour in progress, with no summary', async () => {
    const grid = openNewYork({ '2026-12-23T22:10Z': { 'N.Y.C.': 71.25 } });
    const {
      notice,
      results: [realTime, dayAhead],
    } = pricesIn(await grid.run(getPricesTool, { locations: ['Zone J'] }));
    // Nothing was averaged.
    expect(notice).toBe(
      'NYISO publishes no energy component: it is price minus congestion minus loss.',
    );
    expect(realTime).toMatchObject({
      outcome: 'ok',
      market_type: 'real_time',
      unit: 'USD/MWh',
      window: { start: '2026-12-23T22:10:00Z', end: '2026-12-23T22:15:00Z' },
      rows: [
        {
          interval_start: '2026-12-23T22:10:00Z',
          interval_start_local: '2026-12-23T17:10:00-05:00',
          minutes: 5,
          price: 71.25,
          congestion: 2,
          loss: 1,
        },
      ],
      rows_total: 1,
      gaps: [],
    });
    expect(dayAhead).toMatchObject({
      outcome: 'ok',
      market_type: 'day_ahead',
      window: { start: '2026-12-23T22:00:00Z', end: '2026-12-23T23:00:00Z' },
      rows: [{ minutes: 60, price: stamp(utc('2026-12-23T22:00Z')) }],
    });
    expect(realTime).not.toHaveProperty('summary');
    expect(dayAhead).not.toHaveProperty('summary');
  });

  it('stays at the length it was priced for, whatever interval says', async () => {
    const result = pricesIn(
      await openNewYork().run(getPricesTool, {
        locations: ['Zone J'],
        market_type: 'real_time',
        interval: 'hourly',
      }),
    );
    expect(only(result).rows).toMatchObject([{ minutes: 5 }]);
  });
});

describe('a window', () => {
  /** An hour at 38 but for one interval of 398, so its mean is (11 × 38 + 398) / 12. */
  const SPIKE: Spikes = {
    '2026-12-22T14:20Z': { 'N.Y.C.': 398 },
    '2026-12-22T20:00Z': { 'N.Y.C.': -10 },
    '2026-12-22T20:05Z': { 'N.Y.C.': -10 },
  };
  const ASK = { locations: ['Zone J'], market_type: 'real_time', ...YESTERDAY };

  it('is hourly means unless native is asked for, with one summary for both', async () => {
    const grid = openNewYork(SPIKE);
    const hourly = only(pricesIn(await grid.run(getPricesTool, ASK)));
    const native = only(
      pricesIn(await grid.run(getPricesTool, { ...ASK, interval: 'native', limit: 288 })),
    );
    expect(hourly.rows_total).toBe(24);
    expect(hourly.rows?.[9]).toMatchObject({
      interval_start: '2026-12-22T14:00:00Z',
      minutes: 60,
      price: 68,
    });
    expect(native.rows_total).toBe(288);
    expect(native.rows?.filter(({ price }) => price !== 38)).toMatchObject([
      { interval_start: '2026-12-22T14:20:00Z', minutes: 5, price: 398 },
      { interval_start: '2026-12-22T20:00:00Z', price: -10 },
      { interval_start: '2026-12-22T20:05:00Z', price: -10 },
    ]);
    // (285 × 38 + 398 − 20) / 288
    expect(hourly.summary).toMatchObject({
      intervals: 288,
      minutes_covered: 1440,
      minutes_expected: 1440,
      mean: 38.91667,
      mean_congestion: 2,
      mean_loss: 1,
      // One interval each, which an hourly row can be far from.
      min: { price: -10, interval_start: '2026-12-22T20:00:00Z', minutes: 5 },
      max: {
        price: 398,
        minutes: 5,
        interval_start: '2026-12-22T14:20:00Z',
        interval_start_local: '2026-12-22T09:20:00-05:00',
      },
      negative_intervals: 2,
      negative_minutes: 10,
    });
    expect(native.summary).toEqual(hourly.summary);
  });

  it('takes a bare date as each market’s own day', async () => {
    const grid = openGrid(NOW, {
      [HOSTS.nyiso]: nyisoSite(NOW),
      [HOSTS.caisoOasis]: oasisHost((ask) => flatOasis(ask, NOW)),
    });
    const { notice, results } = pricesIn(
      await grid.run(getPricesTool, { ...ASK, locations: ['Zone J', 'SP15'] }),
    );
    expect(results.map(({ window }) => window)).toEqual([
      { start: '2026-12-22T05:00:00Z', end: '2026-12-23T05:00:00Z' },
      { start: '2026-12-22T08:00:00Z', end: '2026-12-23T08:00:00Z' },
    ]);
    expect(results[1]?.summary).toMatchObject({
      intervals: 288,
      mean: 41.5,
      mean_energy: 40,
      mean_ghg: 0.25,
    });
    expect(notice).toContain('Means are weighted by time, not by load.');
    expect(notice).toContain('prices are not ranked across markets');
  });

  it('of one instant’s interval has its row and no summary', async () => {
    const result = only(
      pricesIn(
        await openNewYork(SPIKE).run(getPricesTool, {
          ...ASK,
          start: '2026-12-22T09:20',
          end: '2026-12-22T09:25',
          interval: 'native',
        }),
      ),
    );
    expect(result.rows).toMatchObject([{ interval_start: '2026-12-22T14:20:00Z', price: 398 }]);
    expect(result).not.toHaveProperty('summary');
  });

  it('without end has real-time prices to now, and day-ahead prices to the last hour published', async () => {
    const open = async (now: string) =>
      pricesIn(
        await openNewYork({}, now).run(getPricesTool, {
          locations: ['Zone J'],
          start: '2026-12-23',
          limit: 48,
        }),
      ).results.map(({ gaps, outcome, rows_total, window }) => ({
        end: window?.end,
        gaps,
        outcome,
        rows_total,
      }));
    // After 11:00 tomorrow's prices are out.
    expect(await open(NOW)).toEqual([
      { end: '2026-12-23T22:15:00Z', gaps: [], outcome: 'ok', rows_total: 18 },
      { end: '2026-12-25T05:00:00Z', gaps: [], outcome: 'ok', rows_total: 48 },
    ]);
  });

  it('without end stops at today’s last hour while tomorrow’s prices are not out', async () => {
    const [, dayAhead] = pricesIn(
      await openNewYork({}, '2026-12-23T13:00Z').run(getPricesTool, {
        locations: ['Zone J'],
        start: '2026-12-23',
      }),
    ).results;
    expect(dayAhead).toMatchObject({
      outcome: 'ok',
      window: { end: '2026-12-24T05:00:00Z' },
      gaps: [],
      rows_total: 24,
    });
  });

  it('that is still to come has no real-time price, and says when to ask', async () => {
    const [realTime, dayAhead] = pricesIn(
      await openNewYork().run(getPricesTool, {
        locations: ['Zone J'],
        start: '2026-12-24',
        end: '2026-12-24',
      }),
    ).results;
    expect(realTime).toMatchObject({ outcome: 'no_data', rows: [], rows_total: 0 });
    expect(realTime?.gaps).toMatchObject([
      {
        start: '2026-12-24T05:00:00Z',
        end: '2026-12-25T05:00:00Z',
        reason: 'not_published_yet',
      },
    ]);
    expect(realTime?.guidance).toMatch(/^NYISO has not published this window yet/);
    expect(realTime).not.toHaveProperty('summary');
    expect(dayAhead).toMatchObject({ outcome: 'ok', rows_total: 24 });
  });

  it('that starts after now and has no end is the same for both, up to the last price published', async () => {
    const { results } = pricesIn(
      await openNewYork().run(getPricesTool, { locations: ['Zone J'], start: '2026-12-24' }),
    );
    expect(results).toMatchObject([
      { market_type: 'real_time', outcome: 'no_data', window: { start: '2026-12-24T05:00:00Z' } },
      { market_type: 'day_ahead', outcome: 'ok', rows_total: 24 },
    ]);
    expect(results.map(({ window }) => window?.end)).toEqual([
      '2026-12-25T05:00:00Z',
      '2026-12-25T05:00:00Z',
    ]);
  });

  it('before NYISO’s first prices has nothing, and says where history is listed', async () => {
    const result = only(
      pricesIn(
        await openNewYork().run(getPricesTool, { ...ASK, start: '1998-03-01', end: '1998-03-02' }),
      ),
    );
    expect(result).toMatchObject({ outcome: 'no_data', rows: [] });
    expect(result.gaps).toMatchObject([{ reason: 'before_history' }]);
    expect(result.guidance).toContain('usgrid_list_reference with topic "history"');
  });

  it.each([
    ['reversed', { start: '2026-12-22', end: '2026-12-21' }, /end .* is not after start/],
    [
      'a single instant',
      { start: '2026-12-22T10:00Z', end: '2026-12-22T10:00Z' },
      /end \(2026-12-22T10:00:00Z\) is not after start \(2026-12-22T10:00:00Z\)/,
    ],
    ['an end alone', { end: '2026-12-22' }, /end was given without start/],
    ['a word', { start: 'yesterday' }, /start is not an ISO 8601 date/],
    ['no such day', { start: '2026-02-30', end: '2026-03-01' }, /start is not an ISO 8601 date/],
  ])('that is %s is refused before anything is read', async (_, window, message) => {
    const grid = openNewYork();
    const ask = { locations: ['Zone J'], ...window };
    const error = toldError(await grid.run(getPricesTool, ask));
    expect(error.data.reason).toBe('invalid_window');
    expect(error.message).toMatch(message);
    expect(grid.asked()).toEqual([]);
  });

  it.each([
    ['en dashes', { start: '2026–12–22', end: '2026–12–22' }],
    ['spaces and a mark that can’t be seen', { start: ' 2026-12-22 ', end: '\u200e2026-12-22' }],
    ['a time with an offset', { start: '2026-12-22T00:00-05:00', end: '2026-12-23T05:00Z' }],
    ['a local time without one', { start: '2026-12-22 00:00', end: '2026-12-23T00:00' }],
  ])('typed or pasted with %s is the day it says', async (_, window) => {
    const result = only(pricesIn(await openNewYork().run(getPricesTool, { ...ASK, ...window })));
    expect(result.window).toEqual({ start: '2026-12-22T05:00:00Z', end: '2026-12-23T05:00:00Z' });
  });

  it('with blanks for both ends is the latest interval', async () => {
    const result = pricesIn(
      await openNewYork().run(getPricesTool, { ...ASK, start: '', end: '  ' }),
    );
    expect(only(result).rows_total).toBe(1);
  });
});

/* ── Pages ──────────────────────────────────────────────────────────── */

describe('pages', () => {
  // Four days of 288 intervals, so 1,152 rows.
  const ASK = {
    locations: ['Zone J'],
    market_type: 'real_time',
    start: '2026-12-18',
    end: '2026-12-21',
    interval: 'native',
  };

  it('hold a thousand rows at most, say so, and join up without a row lost or repeated', async () => {
    const grid = openNewYork();
    const first = pricesIn(await grid.run(getPricesTool, { ...ASK, limit: 5000 }));
    expect(first.notice).toContain('limit 5000 is over the maximum, so 1000 was used.');
    expect(first).toMatchObject({ next_offset: 1000, truncated: true, shown: 1000, cap: 1000 });
    const second = pricesIn(
      await grid.run(getPricesTool, { ...ASK, limit: 1000, offset: first.next_offset }),
    );
    expect(second.notice).not.toContain('over the maximum');
    expect(second).not.toHaveProperty('next_offset');
    expect(second).not.toHaveProperty('truncated');
    const starts = [first, second].flatMap((page) =>
      (only(page).rows ?? []).map(({ interval_start }) => utc(interval_start)),
    );
    const startMs = utc('2026-12-18T05:00Z');
    expect(starts).toEqual(Array.from({ length: 1152 }, (_, step) => startMs + step * 300_000));
    expect(only(second).summary).toEqual(only(first).summary);
  });

  it('end where the rows do, with no page after a full one', async () => {
    const result = pricesIn(
      await openNewYork().run(getPricesTool, { ...ASK, interval: 'hourly', limit: 96 }),
    );
    expect(only(result)).toMatchObject({ rows_total: 96 });
    expect(result).not.toHaveProperty('next_offset');
    expect(result).not.toHaveProperty('truncated');
  });

  it('go on until the longest series ends', async () => {
    const result = pricesIn(
      await openNewYork().run(getPricesTool, {
        locations: ['Zone J'],
        start: '2026-12-23',
        limit: 10,
        offset: 20,
      }),
    );
    // Real time has 18 rows by now, and day-ahead 48.
    expect(result.results.map(({ rows }) => rows?.length)).toEqual([0, 10]);
    expect(result).toMatchObject({ next_offset: 30, shown: 10 });
  });

  it('past the end are empty and say how many rows there are', async () => {
    const result = pricesIn(
      await openNewYork().run(getPricesTool, { ...ASK, interval: 'hourly', offset: 96 }),
    );
    expect(only(result)).toMatchObject({ outcome: 'ok', rows: [], rows_total: 96 });
    expect(result.notice).toContain('There are no rows at offset 96: the longest series has 96.');
    expect(result).not.toHaveProperty('next_offset');
  });

  it('are off while a day is missing that may still come', async () => {
    const site = nyisoSite(NOW, { others: { '20261220realtime_zone.csv': status(503) } });
    const grid = openGrid(NOW, { [HOSTS.nyiso]: site });
    const result = pricesIn(
      await grid.run(getPricesTool, { ...ASK, start: '2026-12-19', interval: 'hourly' }),
    );
    expect(only(result)).toMatchObject({
      outcome: 'partial',
      rows_total: 48,
      gaps: [
        {
          start: '2026-12-20T05:00:00Z',
          end: '2026-12-21T05:00:00Z',
          reason: 'upstream_unavailable',
        },
      ],
    });
    expect(result).not.toHaveProperty('next_offset');
    expect(result).toMatchObject({ truncated: true, shown: 24 });
    expect(result.notice).toContain('Pages are off while NYISO has a gap that may fill.');
  });

  it('keep the days of a month’s archive when a day it lacks fails', async () => {
    // The archive has three of the four days. NYISO adds a day to it on the next one.
    const days = ['2026-12-18', '2026-12-19', '2026-12-20'];
    const others = {
      '20261201realtime_zone_csv.zip': archiveOf(days, 'realtime_zone', (date) =>
        priceFile(endsIn(...dayOf(date), 5), {}),
      ),
      '20261221realtime_zone.csv': status(503),
    };
    const grid = openGrid(NOW, { [HOSTS.nyiso]: nyisoSite(NOW, { others }) });
    const result = only(pricesIn(await grid.run(getPricesTool, { ...ASK, interval: 'hourly' })));
    expect(result).toMatchObject({ outcome: 'partial', rows_total: 72 });
    expect(result.gaps).toMatchObject([
      {
        start: '2026-12-21T05:00:00Z',
        end: '2026-12-22T05:00:00Z',
        reason: 'upstream_unavailable',
      },
    ]);
  });
});

describe('a window that takes longer to read than a call has', () => {
  it('stops with where to go on, and the next call has exactly the rest', async () => {
    // Each request takes 15 of the 45 seconds that a call has.
    const slow = oasisHost((ask) => flatOasis(ask, NOW));
    const grid = openGrid(NOW, {
      [HOSTS.caisoOasis]: async (url, request) =>
        delayed(15_000, await slow(url, request), request),
    });
    const ask = {
      locations: ['SP15'],
      market_type: 'real_time',
      start: '2026-10-18',
      end: '2026-11-15',
      limit: 1000,
    };
    const starts: string[] = [];
    let from: string = ask.start;
    let calls = 0;
    for (;;) {
      calls++;
      const result = only(pricesIn(await grid.run(getPricesTool, { ...ask, start: from })));
      starts.push(...(result.rows ?? []).map(({ interval_start }) => interval_start));
      if (!result.next_start) {
        expect(result.outcome).toBe('ok');
        break;
      }
      expect(result.outcome).toBe('partial');
      expect(result.gaps).toMatchObject([
        { start: result.next_start, end: '2026-11-16T08:00:00Z', reason: 'time_budget' },
      ]);
      expect(result.guidance).toContain(`start set to that time and the same end`);
      from = result.next_start;
    }
    expect(calls).toBeGreaterThan(1);
    // 29 local days, one of them with 25 hours.
    expect(starts).toHaveLength(29 * 24 + 1);
    expect(new Set(starts).size).toBe(starts.length);
    expect(starts.toSorted()).toEqual(starts);
  });
});

/* ── Lists of places ────────────────────────────────────────────────── */

const ZONES = 'ABCDEFGHIJK'.split('').map((letter) => `Zone ${letter}`);

describe('a list of places', () => {
  it('is read in order up to ten, and the eleventh is handed back', async () => {
    const grid = openNewYork();
    const { deferred, results } = pricesIn(
      await grid.run(getPricesTool, { locations: ZONES, market_type: 'real_time' }),
    );
    expect(results.map(({ requested }) => requested)).toEqual(ZONES.slice(0, 10));
    expect(results.map(({ location }) => location?.id)).toEqual([
      'NYISO:WEST',
      'GENESE',
      'CENTRL',
      'NYISO:NORTH',
      'MHK VL',
      'CAPITL',
      'HUD VL',
      'MILLWD',
      'DUNWOD',
      'N.Y.C.',
    ]);
    expect(deferred).toEqual(['Zone K']);
  });

  it('of ten hands nothing back', async () => {
    const result = pricesIn(
      await openNewYork().run(getPricesTool, {
        locations: ZONES.slice(0, 10),
        market_type: 'real_time',
      }),
    );
    expect(result.results).toHaveLength(10);
    expect(result).not.toHaveProperty('deferred');
  });

  it('counts a place typed twice once, and reads one named two ways once', async () => {
    const grid = openNewYork();
    const { results } = pricesIn(
      await grid.run(getPricesTool, {
        locations: ['Zone J', ' zone  j ', 'New York City', 'ZONE J'],
        market_type: 'real_time',
        ...YESTERDAY,
      }),
    );
    expect(results.map(({ location, requested }) => [requested, location?.id])).toEqual([
      ['Zone J', 'N.Y.C.'],
      ['New York City', 'N.Y.C.'],
    ]);
    expect(results[1]?.rows).toEqual(results[0]?.rows);
    expect(grid.asked()).toEqual(['mis.nyiso.com realtime/20261222realtime_zone.csv']);
  });

  it.each([
    ['none', []],
    ['more than fifty', Array.from({ length: 51 }, (_, index) => `Place ${index}`)],
  ])('with %s is refused', async (_, locations) => {
    const { isError, text } = await openNewYork().run(getPricesTool, { locations });
    expect(isError).toBe(true);
    expect(text).toContain('Invalid arguments for tool usgrid_get_prices: locations: Too');
  });
});

describe('a source that fails', () => {
  const BOTH = { locations: ['Zone J', 'Houston'], market_type: 'real_time' };

  it('leaves the other markets’ prices, and says what to do for its own', async () => {
    const grid = openGrid(NOW, { [HOSTS.nyiso]: nyisoSite(NOW), [ERCOT_HOST]: down });
    const { results } = pricesIn(await grid.run(getPricesTool, BOTH));
    expect(results).toMatchObject([
      { requested: 'Zone J', outcome: 'ok', rows_total: 1 },
      {
        requested: 'Houston',
        outcome: 'upstream_unavailable',
        location: { id: 'LZ_HOUSTON' },
        rows: [],
        guidance: 'ERCOT did not answer. Call again for this item in a few minutes.',
      },
    ]);
  });

  it('ends the call when no other place has an answer, and names each', async () => {
    const grid = openGrid(NOW, { [HOSTS.nyiso]: down, [ERCOT_HOST]: down });
    const error = toldError(await grid.run(getPricesTool, { ...BOTH, market_type: 'both' }));
    expect(error.data).toMatchObject({
      reason: 'all_sources_unavailable',
      items: [
        { requested: 'Zone J', id: 'N.Y.C.', source: 'NYISO' },
        { requested: 'Houston', id: 'LZ_HOUSTON', source: 'ERCOT' },
      ],
    });
    expect(error.message).toBe(
      'NYISO did not answer for "Zone J" (N.Y.C.); ERCOT did not answer for "Houston" (LZ_HOUSTON).',
    );
  });

  it('is an outcome and no error beside a place that isn’t clear', async () => {
    const grid = openGrid(NOW, { [HOSTS.nyiso]: down });
    const { results } = pricesIn(
      await grid.run(getPricesTool, {
        locations: ['Zone J', 'Portland'],
        market_type: 'real_time',
      }),
    );
    expect(results.map(({ outcome }) => outcome)).toEqual(['upstream_unavailable', 'ambiguous']);
  });

  it('passes on how long it asks to be left alone', async () => {
    const busy: Site = status(429, { 'retry-after': '120' });
    const grid = openGrid(NOW, { [HOSTS.nyiso]: nyisoSite(NOW), [ERCOT_HOST]: busy });
    const { results } = pricesIn(await grid.run(getPricesTool, BOTH));
    expect(results[1]?.outcome).toBe('upstream_unavailable');
    expect(results[1]?.retry_after_seconds).toBeGreaterThan(100);
    expect(results[1]?.retry_after_seconds).toBeLessThanOrEqual(120);
  });

  it('for good says that asking again will not help', async () => {
    const site = nyisoSite(NOW, { others: { '20261222realtime_zone.csv': absent } });
    const grid = openGrid(NOW, { [HOSTS.nyiso]: site });
    const result = only(
      pricesIn(
        await grid.run(getPricesTool, {
          locations: ['Zone J'],
          market_type: 'real_time',
          start: '2026-12-21',
          end: '2026-12-22',
        }),
      ),
    );
    expect(result).toMatchObject({ outcome: 'partial', rows_total: 24 });
    expect(result.gaps).toMatchObject([{ start: '2026-12-22T05:00:00Z' }]);
    expect(result.guidance).toBeTruthy();
  });
});

describe('PJM, whose prices need a key', () => {
  it('refuses this server’s key without ending the call', async () => {
    const grid = openGrid(
      NOW,
      { [HOSTS.nyiso]: nyisoSite(NOW), 'api.pjm.com': status(401) },
      { pjmApiKey: 'made-up-key-6f1d2c' },
    );
    const surfaces = await grid.run(getPricesTool, {
      locations: ['Chicago', 'Zone J'],
      market_type: 'real_time',
    });
    const { results } = pricesIn(surfaces);
    expect(results).toMatchObject([
      {
        requested: 'Chicago',
        outcome: 'price_not_covered',
        region: { id: 'PJM:CE' },
        official_url: 'https://dataviewer.pjm.com/',
      },
      { requested: 'Zone J', outcome: 'ok' },
    ]);
    expect(results[0]?.guidance).toMatch(/^PJM prices need a working PJM key on this server\./);
    expect(surfaces.text).not.toContain('made-up-key');
  });

  it('is switched off like any market that the server leaves out', async () => {
    const grid = openGrid(NOW, {}, { disabledMarkets: new Set(['ERCOT'] as const) });
    const result = only(pricesIn(await grid.run(getPricesTool, { locations: ['Houston'] })));
    expect(result).toMatchObject({ outcome: 'price_not_covered', region: { id: 'ERCO:COAS' } });
    expect(result.guidance).toMatch(/^ERCOT prices are switched off on this server\./);
  });
});

/* ── Places as people type them ─────────────────────────────────────── */

describe('a place as people type or paste it', () => {
  /** When the last price of the saved dashboard was new. */
  const AT = '2026-12-23T23:33Z';
  const dashboards = {
    'system-wide-prices': new TextDecoder().decode(
      fixtureBytes('ercot-prices-dashboard-20261223.json'),
    ),
  };
  const sites = () => ({
    [HOSTS.nyiso]: nyisoSite(AT),
    [HOSTS.caisoOasis]: oasisHost((ask) => flatOasis(ask, AT)),
    [ERCOT_HOST]: ercotHost({ dashboards }),
  });

  it.each([
    ['N.Y.C.', ['New York City', 'NEW\u00a0YORK  CITY, NY', 'N.Y.C.', 'NYC', 'Zone-J', '“Zone J”']],
    ['LZ_HOUSTON', ['Houston', 'Houston, TX', 'Houston TX', 'houston , texas', 'LZ_HOUSTON']],
    ['HB_HOUSTON', ['Houston hub', 'hb houston', 'HB–HOUSTON', '“Houston Hub”', 'HB_HOUSTON']],
    ['LZ_NORTH', ['Ft. Worth, TX', 'Fort Worth', 'Dallas–Fort Worth', 'Dallas-Fort Worth']],
    ['DLAP_PGAE-APND', ['San José, CA', 'San Jose\u0301, CA', 'San Jose, California']],
    ['TH_SP15_GEN-APND', ['SP15', 'SP-15', 'sp 15', 'SP–15 ', 'TH_SP15_GEN-APND']],
  ])('is %s however it is written', async (id, locations) => {
    const { results } = pricesIn(
      await openGrid(AT, sites()).run(getPricesTool, { locations, market_type: 'real_time' }),
    );
    expect(results.map(({ location, requested }) => [requested, location?.id])).toEqual(
      locations.map((text) => [text, id]),
    );
    expect(new Set(results.map(({ outcome }) => outcome))).toEqual(new Set(['ok']));
  });

  it('is one answer in every form when it could be several', async () => {
    const forms = [
      ["Coeur d'Alene, ID", 'Coeur d’Alene, ID', 'Coeur dAlene, Idaho'],
      ['Espanola, NM', 'Española, NM', 'Espan\u0303ola, New Mexico'],
    ];
    const { results } = pricesIn(
      await openGrid(AT, sites()).run(getPricesTool, { locations: forms.flat() }),
    );
    expect(results.map(({ outcome }) => outcome)).toEqual(forms.flat().map(() => 'ambiguous'));
    const found = results.map(({ candidates }) => candidates?.map(({ id }) => id));
    expect(found[0]).toEqual(['AVA', 'BPAT']);
    expect(found).toEqual([found[0], found[0], found[0], found[3], found[3], found[3]]);
    expect(found[3]).toContain('PNM');
  });

  it('is shown back as it was typed, with nothing in it taken for markup', async () => {
    const typed = '**Xyzzy|ville** <b>`';
    const site = { ...sites(), ...listsDown };
    const surfaces = await openGrid(AT, site).run(getPricesTool, {
      locations: [typed, 'Zone J'],
      market_type: 'real_time',
    });
    const [first] = pricesIn(surfaces).results;
    expect(first).toMatchObject({ requested: typed, outcome: 'not_found' });
    // One table each for rows and sources, of the zone alone.
    expect(shownTables(surfaces.text)).toHaveLength(2);
  });

  it('that no list knows says so, and which lists could not be looked in', async () => {
    const result = only(
      pricesIn(
        await openGrid(AT, { ...sites(), ...listsDown }).run(getPricesTool, {
          locations: ['Xyzzyville'],
        }),
      ),
    );
    expect(result).toMatchObject({ outcome: 'not_found', why: 'no_match' });
    expect(result.guidance).toContain('usgrid_find_locations');
    expect(result.guidance).toMatch(/MISO/);
    expect(result).not.toHaveProperty('market_type');
  });
});

/** The markets' own lists of nodes, none of which answers. */
const listsDown = Object.fromEntries(
  [
    HOSTS.caisoOasis,
    HOSTS.spp,
    ERCOT_HOST,
    'docs.misoenergy.org',
    'www.misoenergy.org',
    'www.iso-ne.com',
  ].map((host) => [host, down]),
);

/* ── Tables ─────────────────────────────────────────────────────────── */

describe('a table stored beside the prices', () => {
  const ASK = { locations: ['Zone J', 'Zone K'], ...YESTERDAY, limit: 5, stage: true };

  it('has every row read, both market types, and not only the page', async () => {
    const grid = openNewYork();
    // Read on made-up time first, since the store works on real time.
    await grid.run(getPricesTool, { ...ASK, stage: false });
    grid.asked();
    const store = openTableStore();
    setCalendar(NOW);
    const result = await store.run(getPricesTool, ASK);
    const { dataset, notice, results } = result.structuredContent as unknown as Prices;
    expect(grid.asked()).toEqual([]);
    expect(results.map(({ rows }) => rows?.length)).toEqual([5, 5, 5, 5]);
    expect(dataset).toMatchObject({ row_count: 96, expires_at: '2026-12-24T22:15:00.000Z' });
    expect(dataset?.name).toMatch(/^df_[A-Z0-9]{5}_[A-Z0-9]{5}$/);
    expect(notice).not.toContain('table');
    const [text] = result.content as { text: string }[];
    expect(text?.text.replaceAll('\\', '')).toContain(dataset?.name);
  });

  it('that can’t be stored leaves the prices, and a notice in its place', async () => {
    const grid = openNewYork();
    await grid.run(getPricesTool, { ...ASK, stage: false });
    const store = openTableStore({ provider: 'none' });
    setCalendar(NOW);
    const result = await store.run(getPricesTool, ASK);
    const prices = result.structuredContent as unknown as Prices;
    expect(prices).not.toHaveProperty('dataset');
    expect(prices.results.map(({ outcome }) => outcome)).toEqual(['ok', 'ok', 'ok', 'ok']);
    expect(prices.notice).toMatch(/no table/i);
  });
});
