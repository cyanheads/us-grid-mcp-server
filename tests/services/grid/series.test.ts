/**
 * @fileoverview Why each part of a window has no rows, on every side of an operator's history, the
 * time it has published up to, and now; and what counts as missing afterwards.
 * @module tests/services/grid/series
 */

import { describe, expect, it, vi } from 'vitest';
import { splitRows } from '@/services/grid/call-scope.js';
import {
  addGap,
  type Block,
  currentInterval,
  cut,
  endOf,
  explainHoles,
  type Horizon,
  hourOf,
  hoursIn,
  inside,
  missingGaps,
  newestOnly,
  type Piece,
  readable,
  toBlockSeries,
  toSegments,
  toSeries,
} from '@/services/grid/series.js';
import type { Gap, LoadRow, PriceRow, Span } from '@/services/grid/types.js';
import { HOUR_MS, restoreClockAfterEach, startCall, stopClock, utc } from '../../helpers/clock.js';
import { gap, price, segment, series, sourceRef, span } from '../../helpers/series.js';

restoreClockAfterEach();

const NOW = '2026-12-23T12:00:00Z';

/** Kept since 08:00 and published up to 11:00, with each hour posted 90 minutes after it starts. */
const horizon: Horizon = {
  historyMs: utc('2026-12-23T08:00Z'),
  settledMs: utc('2026-12-23T11:00Z'),
  expectedAtMs: (ms) => ms + 90 * 60_000,
};

function explain(rows: readonly PriceRow[], window: Span, at: Horizon = horizon): Gap[] {
  const gaps: Gap[] = [];
  explainHoles(gaps, rows, window, at);
  return gaps;
}

describe('explainHoles', () => {
  it('splits one hole at the start of history and at the settled time', () => {
    stopClock(NOW);
    expect(explain([], span('2026-12-23T06:00Z', '2026-12-23T14:00Z'))).toEqual([
      gap('2026-12-23T06:00Z', '2026-12-23T08:00Z', 'before_history'),
      gap('2026-12-23T08:00Z', '2026-12-23T11:00Z', 'missing_upstream'),
      gap('2026-12-23T11:00Z', '2026-12-23T14:00Z', 'not_published_yet', {
        availableFromMs: utc('2026-12-23T12:30Z'),
      }),
    ]);
  });

  it.each([
    ['before history', '2026-12-23T06:00Z', '2026-12-23T07:00Z', 'before_history'],
    ['up to the start of history', '2026-12-23T07:00Z', '2026-12-23T08:00Z', 'before_history'],
    ['from the start of history', '2026-12-23T08:00Z', '2026-12-23T09:00Z', 'missing_upstream'],
    ['up to the settled time', '2026-12-23T10:00Z', '2026-12-23T11:00Z', 'missing_upstream'],
  ] as const)('gives a hole %s one reason', (_, start, end, reason) => {
    stopClock(NOW);
    expect(explain([], span(start, end))).toEqual([gap(start, end, reason)]);
  });

  it('names a time only while it is still to come', () => {
    const window = span('2026-12-23T11:00Z', '2026-12-23T12:00Z');
    stopClock('2026-12-23T12:29:59Z');
    expect(explain([], window)).toEqual([
      gap('2026-12-23T11:00Z', '2026-12-23T12:00Z', 'not_published_yet', {
        availableFromMs: utc('2026-12-23T12:30Z'),
      }),
    ]);
    vi.setSystemTime('2026-12-23T12:30:00Z');
    expect(explain([], window)).toEqual([
      gap('2026-12-23T11:00Z', '2026-12-23T12:00Z', 'not_published_yet'),
    ]);
  });

  it('dates what is ahead from its own start, not from the hole that it ends', () => {
    stopClock(NOW);
    const [, ahead] = explain([], span('2026-12-23T10:00Z', '2026-12-23T13:00Z'));
    expect(ahead?.availableFromMs).toBe(utc('2026-12-23T12:30Z'));
  });

  it('never calls time before history published when nothing is settled yet', () => {
    stopClock(NOW);
    const unsettled = { historyMs: utc('2026-12-23T08:00Z'), settledMs: 0 };
    expect(explain([], span('2026-12-23T07:00Z', '2026-12-23T09:00Z'), unsettled)).toEqual([
      gap('2026-12-23T07:00Z', '2026-12-23T08:00Z', 'before_history'),
      gap('2026-12-23T08:00Z', '2026-12-23T09:00Z', 'not_published_yet'),
    ]);
  });

  it('leaves out what rows cover', () => {
    stopClock(NOW);
    const rows = [price('2026-12-23T08:00Z', 60, 1), price('2026-12-23T10:00Z', 60, 1)];
    expect(explain(rows, span('2026-12-23T08:00Z', '2026-12-23T11:00Z'))).toEqual([
      gap('2026-12-23T09:00Z', '2026-12-23T10:00Z', 'missing_upstream'),
    ]);
  });
});

describe('addGap', () => {
  it('joins gaps that touch and give one reason, and keeps the first expected time', () => {
    const gaps: Gap[] = [];
    addGap(gaps, span('2026-12-23T08:00Z', '2026-12-23T09:00Z'), {
      reason: 'not_published_yet',
      availableFromMs: 5,
    });
    addGap(gaps, span('2026-12-23T09:00Z', '2026-12-23T10:00Z'), {
      reason: 'not_published_yet',
      availableFromMs: 9,
    });
    expect(gaps).toEqual([
      gap('2026-12-23T08:00Z', '2026-12-23T10:00Z', 'not_published_yet', { availableFromMs: 5 }),
    ]);
  });

  it('keeps gaps apart when their reasons differ or time lies between them', () => {
    const gaps: Gap[] = [];
    addGap(gaps, span('2026-12-23T08:00Z', '2026-12-23T09:00Z'), { reason: 'missing_upstream' });
    addGap(gaps, span('2026-12-23T09:00Z', '2026-12-23T10:00Z'), { reason: 'before_history' });
    addGap(gaps, span('2026-12-23T10:05Z', '2026-12-23T11:00Z'), { reason: 'before_history' });
    expect(gaps).toHaveLength(3);
  });

  it('ignores an empty span and one that ends before it starts', () => {
    const gaps: Gap[] = [];
    addGap(gaps, { startMs: 5, endMs: 5 }, { reason: 'missing_upstream' });
    addGap(gaps, { startMs: 6, endMs: 5 }, { reason: 'missing_upstream' });
    expect(gaps).toEqual([]);
  });
});

describe('toSeries', () => {
  const window = span('2026-12-23T08:00Z', '2026-12-23T12:00Z');
  const shape = { basis: 'market_result', lengthMs: HOUR_MS } as const;
  const hour = (start: string, usd: number) => price(start, 60, usd);
  const piece = (start: string, end: string, values: Partial<Piece<PriceRow>> = {}) => ({
    ...span(start, end),
    ...values,
  });

  it('joins pieces into one segment and explains the holes inside and between them', () => {
    stopClock(NOW);
    const rows = [
      hour('2026-12-23T08:00Z', 1),
      hour('2026-12-23T10:00Z', 2),
      hour('2026-12-23T11:00Z', 3),
    ];
    const source = sourceRef();
    const built = toSeries(
      [
        piece('2026-12-23T08:00Z', '2026-12-23T10:00Z', { rows: rows.slice(0, 1), source }),
        piece('2026-12-23T10:00Z', '2026-12-23T12:00Z', { rows: rows.slice(1), source }),
      ],
      window,
      shape,
      horizon,
    );
    expect(built).toEqual({
      gaps: [gap('2026-12-23T09:00Z', '2026-12-23T10:00Z', 'missing_upstream')],
      segments: [
        {
          basis: 'market_result',
          nativeLengthSec: 3600,
          revision: 'not_stated',
          rows,
          sources: [source],
          span: window,
        },
      ],
    });
  });

  it('leaves a failed piece as its own hole, with the rows after it', () => {
    stopClock(NOW);
    const why = { reason: 'upstream_unavailable', retryAfterSec: 30 } as const;
    const last = hour('2026-12-23T10:00Z', 2);
    const built = toSeries(
      [
        piece('2026-12-23T08:00Z', '2026-12-23T10:00Z', { why }),
        piece('2026-12-23T10:00Z', '2026-12-23T11:00Z', { rows: [last], source: sourceRef() }),
      ],
      window,
      shape,
      horizon,
    );
    expect(built.gaps).toEqual([{ ...span('2026-12-23T08:00Z', '2026-12-23T10:00Z'), ...why }]);
    expect(built.segments[0]?.rows).toEqual([last]);
  });

  it.each(['time_budget', 'row_ceiling'] as const)(
    'ends at a %s piece and drops rows read past it',
    (reason) => {
      stopClock(NOW);
      const kept = hour('2026-12-23T08:00Z', 1);
      const built = toSeries(
        [
          piece('2026-12-23T08:00Z', '2026-12-23T09:00Z', { rows: [kept], source: sourceRef() }),
          piece('2026-12-23T09:00Z', '2026-12-23T10:00Z', { why: { reason } }),
          piece('2026-12-23T10:00Z', '2026-12-23T11:00Z', {
            rows: [hour('2026-12-23T10:00Z', 2)],
            source: sourceRef(),
          }),
        ],
        window,
        shape,
        horizon,
      );
      expect(built.gaps).toEqual([gap('2026-12-23T09:00Z', '2026-12-23T12:00Z', reason)]);
      expect(built.segments.flatMap((part) => part.rows)).toEqual([kept]);
    },
  );

  it('cuts pieces to the window and skips those outside it', () => {
    stopClock(NOW);
    const rows = ['07', '08', '11', '12'].map((at) => hour(`2026-12-23T${at}:00Z`, 1));
    const built = toSeries(
      [
        piece('2026-12-23T05:00Z', '2026-12-23T07:00Z', { why: { reason: 'key_rejected' } }),
        piece('2026-12-23T07:00Z', '2026-12-23T13:00Z', { rows, source: sourceRef() }),
        piece('2026-12-23T13:00Z', '2026-12-23T15:00Z', { why: { reason: 'time_budget' } }),
      ],
      window,
      shape,
      horizon,
    );
    expect(built.segments[0]?.rows).toEqual([rows[1], rows[2]]);
    expect(built.gaps).toEqual([gap('2026-12-23T09:00Z', '2026-12-23T11:00Z', 'missing_upstream')]);
  });

  it('lists a report once, as old as its oldest read, and none that gave no rows', () => {
    stopClock(NOW);
    const newer = sourceRef({ retrievedAtMs: utc('2026-12-23T11:00Z') });
    const older = sourceRef({ retrievedAtMs: utc('2026-12-23T10:00Z') });
    const other = sourceRef({ url: 'https://mis.nyiso.com/other.csv' });
    const built = toSeries(
      [
        piece('2026-12-23T08:00Z', '2026-12-23T09:00Z', {
          rows: [hour('2026-12-23T08:00Z', 1)],
          source: newer,
        }),
        piece('2026-12-23T09:00Z', '2026-12-23T10:00Z', {
          rows: [hour('2026-12-23T09:00Z', 1)],
          source: older,
        }),
        piece('2026-12-23T10:00Z', '2026-12-23T11:00Z', { rows: [], source: other }),
      ],
      window,
      shape,
      horizon,
    );
    expect(built.segments[0]?.sources).toEqual([older]);
  });

  it('has gaps and no segment when nothing was read', () => {
    stopClock(NOW);
    expect(toSeries([window], window, shape, horizon)).toEqual({
      gaps: [
        gap('2026-12-23T08:00Z', '2026-12-23T11:00Z', 'missing_upstream'),
        gap('2026-12-23T11:00Z', '2026-12-23T12:00Z', 'not_published_yet', {
          availableFromMs: utc('2026-12-23T12:30Z'),
        }),
      ],
      segments: [],
    });
  });

  it("uses the operator's own rule when it is given one", () => {
    stopClock(NOW);
    const built = toSeries(
      [window],
      window,
      {
        ...shape,
        explain: (gaps, _rows, part) => addGap(gaps, part, { reason: 'key_rejected' }),
      },
      horizon,
    );
    expect(built.gaps).toEqual([{ ...window, reason: 'key_rejected' }]);
  });
});

describe('toBlockSeries', () => {
  const window = span('2026-12-23T08:00Z', '2026-12-23T12:00Z');
  const block = (start: string, end: string, values: Partial<Block<PriceRow>>) => ({
    ...span(start, end),
    lengthSec: 3_600,
    ...values,
  });
  const at = (hour: string, minutes = 60) => price(`2026-12-23T${hour}Z`, minutes, 1);
  const build = (blocks: readonly Block<PriceRow>[]) =>
    toBlockSeries(blocks, window, { basis: 'market_result' }, horizon);

  it('starts a segment where the revision or the length of a row changes', () => {
    stopClock(NOW);
    const final = sourceRef({ url: 'https://example.test/final' });
    const preliminary = sourceRef({ url: 'https://example.test/prelim' });
    const live = sourceRef({ url: 'https://example.test/live' });
    const built = build([
      block('2026-12-23T08:00Z', '2026-12-23T09:00Z', {
        revision: 'final',
        rows: [at('08:00')],
        sources: [final],
      }),
      block('2026-12-23T09:00Z', '2026-12-23T10:00Z', {
        revision: 'preliminary',
        rows: [at('09:00')],
        sources: [preliminary],
      }),
      block('2026-12-23T10:00Z', '2026-12-23T12:00Z', {
        lengthSec: 300,
        revision: 'preliminary',
        rows: [at('10:00', 5), at('10:05', 5)],
        sources: [live],
      }),
    ]);
    const { segments } = built;
    expect(segments.map(({ nativeLengthSec, revision }) => [nativeLengthSec, revision])).toEqual([
      [3_600, 'final'],
      [3_600, 'preliminary'],
      [300, 'preliminary'],
    ]);
    expect(segments.map((part) => part.sources)).toEqual([[final], [preliminary], [live]]);
    expect(segments.map((part) => part.span)).toEqual([
      span('2026-12-23T08:00Z', '2026-12-23T09:00Z'),
      span('2026-12-23T09:00Z', '2026-12-23T10:00Z'),
      span('2026-12-23T10:00Z', '2026-12-23T10:10Z'),
    ]);
    expect(built.gaps.map(({ reason }) => reason)).toEqual([
      'missing_upstream',
      'not_published_yet',
    ]);
  });

  it('joins blocks of one kind across a failed one, with each report once per thing it supplies', () => {
    stopClock(NOW);
    const demand = sourceRef({ supplies: 'demand', retrievedAtMs: 9 });
    const forecast = sourceRef({ supplies: 'forecast', retrievedAtMs: 9 });
    const built = build([
      block('2026-12-23T08:00Z', '2026-12-23T09:00Z', {
        rows: [at('08:00')],
        sources: [demand, forecast],
      }),
      block('2026-12-23T09:00Z', '2026-12-23T10:00Z', { why: { reason: 'upstream_unavailable' } }),
      block('2026-12-23T10:00Z', '2026-12-23T12:00Z', {
        rows: [at('10:00'), at('11:00')],
        sources: [{ ...demand, retrievedAtMs: 5 }],
      }),
    ]);
    expect(built.segments).toEqual([
      {
        basis: 'market_result',
        nativeLengthSec: 3_600,
        revision: 'not_stated',
        rows: [at('08:00'), at('10:00'), at('11:00')],
        sources: [{ ...demand, retrievedAtMs: 5 }, forecast],
        span: window,
      },
    ]);
    expect(built.gaps).toEqual([
      gap('2026-12-23T09:00Z', '2026-12-23T10:00Z', 'upstream_unavailable'),
    ]);
  });

  it('ends at the block that ran out of time, and has no segment without rows', () => {
    stopClock(NOW);
    const stopped = block('2026-12-23T08:00Z', '2026-12-23T09:00Z', {
      why: { reason: 'time_budget' },
    });
    const unread = block('2026-12-23T09:00Z', '2026-12-23T12:00Z', {
      rows: [at('09:00')],
      sources: [sourceRef()],
    });
    expect(build([stopped, unread])).toEqual({
      gaps: [gap('2026-12-23T08:00Z', '2026-12-23T12:00Z', 'time_budget')],
      segments: [],
    });
  });
});

describe('readable', () => {
  const published = span('2026-12-20T00:00Z', '2026-12-23T12:00Z');

  it('stops at what is published, and leaves the time after it unexplained', () => {
    stopClock(NOW);
    const window = span('2026-12-23T10:00Z', '2026-12-23T15:00Z');
    expect(readable(window, published, HOUR_MS, startCall().call)).toEqual({
      read: span('2026-12-23T10:00Z', '2026-12-23T12:00Z'),
      rest: span('2026-12-23T12:00Z', '2026-12-23T15:00Z'),
    });
  });

  it("stops at the series' share of rows, and says so", () => {
    stopClock(NOW);
    // 120,000 rows over 60,000 series is 2 each.
    const call = splitRows(startCall().call, 60_000);
    const window = span('2026-12-23T07:00Z', '2026-12-23T15:00Z');
    expect(readable(window, published, HOUR_MS, call)).toEqual({
      read: span('2026-12-23T07:00Z', '2026-12-23T09:00Z'),
      rest: { ...span('2026-12-23T09:00Z', '2026-12-23T15:00Z'), why: { reason: 'row_ceiling' } },
    });
    // Two rows that just fit are no ceiling.
    const fits = span('2026-12-23T07:00Z', '2026-12-23T09:00Z');
    expect(readable(fits, published, HOUR_MS, call).rest).not.toHaveProperty('why');
  });

  it('reads nothing of a window that is all ahead, and starts one that is part history there', () => {
    stopClock(NOW);
    const { call } = startCall();
    const ahead = span('2026-12-24T00:00Z', '2026-12-25T00:00Z');
    const { read, rest } = readable(ahead, published, HOUR_MS, call);
    expect(read.endMs - read.startMs).toBe(0);
    expect(rest).toEqual(ahead);

    const early = readable(
      span('2026-12-19T00:00Z', '2026-12-21T00:00Z'),
      published,
      HOUR_MS,
      call,
    );
    expect(early.read).toEqual(span('2026-12-20T00:00Z', '2026-12-21T00:00Z'));
  });
});

describe('newestOnly', () => {
  const current = span('2026-12-23T11:55Z', '2026-12-23T12:00Z');

  it('keeps the last row of the last segment and drops the gaps', () => {
    const rows = [price('2026-12-23T11:45Z', 5, 1), price('2026-12-23T11:50Z', 5, 2)];
    const whole = segment(rows);
    const newest = newestOnly(
      {
        gaps: [gap('2026-12-23T11:55Z', '2026-12-23T12:00Z', 'not_published_yet')],
        segments: [segment([price('2026-12-23T11:00Z', 5, 9)]), whole],
      },
      current,
    );
    expect(newest).toEqual({
      gaps: [],
      segments: [
        {
          ...whole,
          rows: rows.slice(1),
          span: span('2026-12-23T11:50Z', '2026-12-23T11:55Z'),
        },
      ],
    });
  });

  it('says why there is none, about the interval in progress', () => {
    const failed = gap('2026-12-23T00:00Z', '2026-12-23T12:00Z', 'upstream_unavailable', {
      retryAfterSec: 60,
    });
    expect(newestOnly(series([], [failed]), current)).toEqual({
      gaps: [{ ...current, reason: 'upstream_unavailable', retryAfterSec: 60 }],
      segments: [],
    });
    expect(newestOnly(series([]), current).gaps).toEqual([
      { ...current, reason: 'not_published_yet' },
    ]);
  });
});

describe('missingGaps', () => {
  const rows = [price('2026-12-23T09:00Z', 60, 1), price('2026-12-23T11:00Z', 60, 1)];
  const inBetween = gap('2026-12-23T10:00Z', '2026-12-23T11:00Z', 'not_published_yet');
  const ahead = gap('2026-12-23T12:00Z', '2026-12-23T13:00Z', 'not_published_yet');

  it('leaves out a gap that EIA filled', () => {
    const filled = gap('2026-12-23T10:00Z', '2026-12-23T11:00Z', 'upstream_unavailable', {
      filledBy: 'EIA',
    });
    expect(missingGaps(series(rows, [filled]))).toEqual([]);
    const { filledBy: _, ...unfilled } = filled;
    expect(missingGaps(series(rows, [unfilled]))).toEqual([unfilled]);
  });

  it('leaves out hours to come after the last row, and keeps those before it', () => {
    expect(missingGaps(series(rows, [inBetween, ahead]))).toEqual([inBetween]);
  });

  it('goes by the last row with demand, whatever forecasts come after it', () => {
    const hour = (start: string, values: Partial<LoadRow>): LoadRow => ({
      startMs: utc(start),
      lengthSec: 3600,
      ...values,
    });
    const demand = [
      hour('2026-12-23T09:00Z', { demandMw: 1 }),
      hour('2026-12-23T11:00Z', { dayAheadForecastMw: 2, demandMw: 1 }),
    ];
    const forecasts = [
      hour('2026-12-23T12:00Z', { dayAheadForecastMw: 2 }),
      hour('2026-12-23T13:00Z', { latestForecastMw: 2 }),
    ];
    expect(missingGaps(series([...demand, ...forecasts], [inBetween, ahead]))).toEqual([inBetween]);
    // Without any demand, it goes by the last forecast.
    expect(missingGaps(series(forecasts, [ahead]))).toEqual([ahead]);
    const later = gap('2026-12-23T14:00Z', '2026-12-23T15:00Z', 'not_published_yet');
    expect(missingGaps(series(forecasts, [later]))).toEqual([]);
  });

  it('keeps any other reason after the last row', () => {
    for (const reason of ['time_budget', 'missing_upstream', 'needs_eia_key'] as const) {
      const late = gap('2026-12-23T12:00Z', '2026-12-23T13:00Z', reason);
      expect(missingGaps(series(rows, [late]))).toEqual([late]);
    }
  });

  it('keeps every gap of a series with no rows', () => {
    expect(missingGaps(series([], [ahead]))).toEqual([ahead]);
  });

  it('goes by the last segment that has rows', () => {
    const empty = segment<PriceRow>([]);
    expect(missingGaps({ gaps: [ahead], segments: [segment(rows), empty] })).toEqual([]);
  });
});

describe('small pieces', () => {
  const window = span('2026-12-23T10:00Z', '2026-12-23T12:00Z');

  it('cuts a span to its limits, or to nothing', () => {
    expect(cut(span('2026-12-23T09:00Z', '2026-12-23T11:00Z'), window)).toEqual(
      span('2026-12-23T10:00Z', '2026-12-23T11:00Z'),
    );
    const none = cut(span('2026-12-23T07:00Z', '2026-12-23T08:00Z'), window);
    expect(none.endMs).toBeLessThan(none.startMs);
  });

  it('keeps rows with any part in the span, and not those that only touch it', () => {
    const rows = [
      price('2026-12-23T09:00Z', 60, 1),
      price('2026-12-23T09:30Z', 31, 2),
      price('2026-12-23T11:59Z', 60, 3),
      price('2026-12-23T12:00Z', 60, 4),
    ];
    expect(inside(rows, window).map((row) => row.price)).toEqual([2, 3]);
  });

  it('finds an end, an hour, and the interval in progress', () => {
    expect(endOf(price('2026-12-23T10:25:29Z', 4.5, 1))).toBe(utc('2026-12-23T10:29:59Z'));
    expect(hourOf(utc('2026-12-23T10:59:59Z'))).toBe(utc('2026-12-23T10:00Z'));
    stopClock('2026-12-23T12:04:59Z');
    expect(currentInterval(300_000)).toEqual(span('2026-12-23T12:00Z', '2026-12-23T12:05Z'));
    vi.setSystemTime('2026-12-23T12:05:00Z');
    expect(currentInterval(300_000)).toEqual(span('2026-12-23T12:05Z', '2026-12-23T12:10Z'));
  });

  it('breaks a span at each clock hour', () => {
    const at = (start: string, minutes: number) => ({
      startMs: utc(`2026-12-23T${start}Z`),
      lengthSec: minutes * 60,
    });
    expect(hoursIn(span('2026-12-23T10:20Z', '2026-12-23T12:15Z'))).toEqual([
      at('10:20', 40),
      at('11:00', 60),
      at('12:00', 15),
    ]);
    expect(hoursIn(span('2026-12-23T10:20Z', '2026-12-23T10:20Z'))).toEqual([]);
  });

  it('makes no segment without rows', () => {
    expect(toSegments([], 'telemetry', 300, [sourceRef()])).toEqual([]);
  });
});
