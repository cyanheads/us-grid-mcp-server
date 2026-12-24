/**
 * @fileoverview A real-time day whose full file SPP never posted, as 2026-12-10 is, while the files of
 * its single intervals are there.
 * @module tests/services/operators/spp-missing-day
 */

import { describe, expect, it, vi } from 'vitest';
import type { PriceRow, Series, Window } from '@/services/grid/types.js';
import { restoreClockAfterEach, utc } from '../../helpers/clock.js';
import { gapsOf, range, rowsOf, after as sendAfter } from '../../helpers/market.js';
import {
  FIVE_MIN,
  instants,
  openSpp,
  type Portal,
  priceRow,
  REAL_TIME,
  realTimeFile,
} from '../../helpers/spp-portal.js';

restoreClockAfterEach();
/** Writing and reading files of many megabytes takes real time on a busy machine. */
vi.setConfig({ testTimeout: 30_000 });

const NOW = '2026-12-24T05:02:30Z';
const NORTH = 'SPPNORTH_HUB';
const NO_FILE = { [realTimeFile('2026-12-10')]: undefined };
const DAY = range('2026-12-10T06:00Z', '2026-12-11T06:00Z');

const readPrices = async (portal: Portal, window: Window, point = NORTH) =>
  (await portal.call((module, call) => module.prices([point], 'real_time', window, call))).get(
    point,
  ) as Series<PriceRow>;

const truth = (start: string, end: string, place?: string) =>
  instants(utc(start), utc(end), FIVE_MIN).map((ms) => priceRow(ms, FIVE_MIN, place));

const intervalReads = (portal: Portal) =>
  portal.reads().filter((read) => read.includes('/By_Interval/'));

describe('a day without a full file', () => {
  it.each([NORTH, 'WR_WR'])('comes from the files of its intervals for %s', async (point) => {
    const portal = openSpp(NOW, NO_FILE);
    const series = await readPrices(portal, DAY, point);
    expect(gapsOf(series)).toEqual([]);
    expect(rowsOf(series)).toEqual(truth('2026-12-10T06:00Z', '2026-12-11T06:00Z', point));
    expect(intervalReads(portal)).toHaveLength(288);
  });

  it('reads only the hours of a short window', async () => {
    const portal = openSpp(NOW, NO_FILE);
    const series = await readPrices(portal, range('2026-12-10T10:00Z', '2026-12-10T11:00Z'));
    expect(rowsOf(series)).toEqual(truth('2026-12-10T10:00Z', '2026-12-10T11:00Z'));
    expect(gapsOf(series)).toEqual([]);
    expect(intervalReads(portal)).toHaveLength(12);
  });

  it('stands between its neighbors, each read from its own file', async () => {
    const portal = openSpp(NOW, NO_FILE);
    const series = await readPrices(portal, range('2026-12-10T03:00Z', '2026-12-11T09:00Z'));
    expect(gapsOf(series)).toEqual([]);
    expect(rowsOf(series)).toEqual(truth('2026-12-10T03:00Z', '2026-12-11T09:00Z'));
  });

  it('takes a second call for what the first had no time for', async () => {
    const portal = openSpp(NOW, NO_FILE);
    const { site } = portal;
    portal.site = async (url, request) => {
      const reply = await site(url, request);
      return url.pathname.endsWith(REAL_TIME) ? sendAfter(1_500, reply, request) : reply;
    };
    const first = await readPrices(portal, DAY);
    const stopMs = first.gaps[0]?.startMs ?? 0;
    expect(first.gaps).toEqual([
      expect.objectContaining({ reason: 'time_budget', endMs: utc('2026-12-11T06:00Z') }),
    ]);
    expect(rowsOf(first).length).toBeGreaterThan(100);
    const rest = await readPrices(portal, {
      kind: 'range',
      startMs: stopMs,
      endMs: utc('2026-12-11T06:00Z'),
    });
    expect(rest.gaps).toEqual([]);
    expect([...rowsOf(first), ...rowsOf(rest)]).toEqual(
      truth('2026-12-10T06:00Z', '2026-12-11T06:00Z'),
    );
  });

  it('is missing where an interval has no file either', async () => {
    const portal = openSpp(NOW, {
      ...NO_FILE,
      [`${REAL_TIME}/2026/12/By_Interval/10/RTBM-LMP-SL-202612100430.csv`]: undefined,
    });
    const series = await readPrices(portal, range('2026-12-10T10:00Z', '2026-12-10T11:00Z'));
    expect(gapsOf(series)).toEqual(['missing_upstream 2026-12-10T10:25Z..2026-12-10T10:30Z']);
  });

  it('is read by the interval as well while the file is late', async () => {
    // Three hours after the 10th should have been posted.
    const portal = openSpp('2026-12-16T03:00:00Z', NO_FILE);
    const series = await readPrices(portal, DAY);
    expect(gapsOf(series)).toEqual([]);
    expect(rowsOf(series)).toEqual(truth('2026-12-10T06:00Z', '2026-12-11T06:00Z'));
  });
});
