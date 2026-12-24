/**
 * @fileoverview The parts of paging and hourly rows that need a series no single source gives: an
 * hour split between two segments, and several gaps that each name a wait.
 * @module tests/mcp-server/tools/shared/series-results
 */

import { describe, expect, it } from 'vitest';
import { atInterval, pageOf, retryAfter } from '@/mcp-server/tools/shared/series-results.js';
import { hourlyPrices } from '@/services/grid/intervals.js';
import { utc } from '../../../helpers/clock.js';
import { gap, price, segment, series } from '../../../helpers/series.js';

describe('an hour that two segments share', () => {
  // The source changes at 14:30: 100 before it, 200 after it, and 300 from 15:00.
  const split = {
    gaps: [],
    segments: [
      segment([price('2026-12-10T14:00Z', 30, 100)]),
      segment([price('2026-12-10T14:30Z', 30, 200), price('2026-12-10T15:00Z', 60, 300)]),
    ],
  };

  it('is one row of the first, with all of the hour in it', () => {
    const { segments } = atInterval(split, 'hourly', hourlyPrices);
    expect(segments.map(({ rows }) => rows)).toEqual([
      [{ startMs: utc('2026-12-10T14:00Z'), lengthSec: 3600, price: 150 }],
      [{ startMs: utc('2026-12-10T15:00Z'), lengthSec: 3600, price: 300 }],
    ]);
  });

  it('leaves out a segment that had nothing beside its part of that hour', () => {
    const [first, second] = split.segments;
    if (!first || !second) throw new Error('Two segments.');
    const short = { ...split, segments: [first, { ...second, rows: second.rows.slice(0, 1) }] };
    expect(atInterval(short, 'hourly', hourlyPrices).segments).toHaveLength(1);
  });

  it('stays two rows at the source’s own interval, each with its segment', () => {
    const page = pageOf(atInterval(split, 'native', hourlyPrices), { limit: 2, offset: 1 });
    expect(page.total).toBe(3);
    expect(page.rows.map(({ row, segment: from }) => [row.price, from])).toEqual([
      [200, 1],
      [300, 1],
    ]);
  });
});

describe('how long to wait', () => {
  const wait = (retryAfterSec: number, filledBy?: 'EIA') => ({
    ...gap('2026-12-10T14:00Z', '2026-12-10T15:00Z', 'upstream_unavailable'),
    retryAfterSec,
    ...(filledBy && { filledBy }),
  });

  it('is until every source that named a time should answer', () => {
    expect(retryAfter([wait(30), wait(120), wait(60)])).toBe(120);
  });

  it('leaves out a gap that EIA filled, and is unknown when no source said', () => {
    expect(retryAfter([wait(30), wait(120, 'EIA')])).toBe(30);
    expect(retryAfter([wait(120, 'EIA')])).toBeUndefined();
    expect(retryAfter(series([price('2026-12-10T14:00Z', 60, 1)]).gaps)).toBeUndefined();
  });
});
