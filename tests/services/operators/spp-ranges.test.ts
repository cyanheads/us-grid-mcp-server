/**
 * @fileoverview SPP's full real-time day, read in byte ranges over several connections: whatever
 * order they arrive in and wherever they cut the file, it is the file, or it is nothing.
 * @module tests/services/operators/spp-ranges
 */

import { describe, expect, it, vi } from 'vitest';
import type { PriceRow, Series } from '@/services/grid/types.js';
import { restoreClockAfterEach, utc } from '../../helpers/clock.js';
import { gapsOf, range, rowsOf, type Site, after as sendAfter } from '../../helpers/market.js';
import {
  dayAheadFile,
  FIVE_MIN,
  instants,
  openSpp,
  type Portal,
  priceRow,
  REAL_TIME,
  realTimeDay,
  realTimeFile,
  sendFile,
} from '../../helpers/spp-portal.js';

restoreClockAfterEach();
/** Writing and reading files of many megabytes takes real time on a busy machine. */
vi.setConfig({ testTimeout: 30_000 });

const NORTH = 'SPPNORTH_HUB';
const RANGE_BYTES = 2_000_000;
const FILE = realTimeFile('2026-12-15');
const WINDOW = range('2026-12-15T06:00Z', '2026-12-16T06:00Z');
const FAILED = 'upstream_unavailable 2026-12-15T06:00Z..2026-12-16T06:00Z';

const TEXT = realTimeDay('2026-12-15', undefined, 600);
const BYTES = new TextEncoder().encode(TEXT);
const COUNT = Math.ceil(BYTES.length / RANGE_BYTES);

const starts = instants(utc('2026-12-15T06:00Z'), utc('2026-12-16T06:00Z'), FIVE_MIN);
const TRUTH = starts.map((startMs) => priceRow(startMs, FIVE_MIN));

/** Which range a request is for, counted from 0. */
const indexOf = (request: Request): number =>
  Number(/bytes=(\d+)-/.exec(request.headers.get('range') ?? '')?.[1]) / RANGE_BYTES;

const openDay = (site: Site): Portal => openSpp('2026-12-24T05:02:30Z', { [FILE]: site });

async function readDay(portal: Portal, points: readonly string[] = [NORTH]) {
  const found = await portal.call((module, call) =>
    module.prices(points, 'real_time', WINDOW, call),
  );
  return (point = NORTH): Series<PriceRow> => found.get(point) ?? { gaps: [], segments: [] };
}

describe('a real-time day in ranges', () => {
  it('is longer than the six ranges asked for at once, and not a whole number of them', () => {
    expect(COUNT).toBe(8);
    expect(BYTES.length % RANGE_BYTES).toBeGreaterThan(0);
  });

  it.each([
    ['as they were asked for', [1, 2, 3, 4, 5, 6, 7, 8]],
    ['last first', [8, 7, 6, 5, 4, 3, 2, 1]],
    ['with the header after the others', [6, 1, 2, 3, 4, 5, 7, 6]],
    ['with the header first and the rest backward', [1, 6, 5, 4, 3, 2, 7, 1]],
    ['from the middle out', [5, 3, 1, 2, 4, 6, 7, 1]],
    ['with the last range before most of those sent earlier', [1, 20, 21, 22, 23, 24, 9, 2]],
  ])('is the same when they arrive %s', async (_, delays) => {
    const arrived: number[] = [];
    const portal = openDay(async (_url, request) => {
      const index = indexOf(request);
      const reply = await sendAfter(delays[index] ?? 1, sendFile(BYTES, request), request);
      arrived.push(index);
      return reply;
    });
    const series = (await readDay(portal))();
    expect(arrived.toSorted()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(gapsOf(series)).toEqual([]);
    expect(rowsOf(series)).toEqual(TRUTH);
  });

  it('keeps the rows that an edge cuts in two', async () => {
    const cut = Array.from({ length: COUNT - 1 }, (_, index) => {
      const edge = (index + 1) * RANGE_BYTES;
      const from = TEXT.lastIndexOf('\n', edge - 1) + 1;
      const row = TEXT.slice(from, TEXT.indexOf('\r', edge));
      return { inRow: edge - from, place: row.split(',')[2] ?? '' };
    });
    // The edges do fall inside rows.
    expect(cut.filter(({ inRow }) => inRow > 0).length).toBeGreaterThanOrEqual(5);
    const places = [...new Set(cut.map(({ place }) => place))];

    const of = await readDay(
      openDay((_, request) => sendFile(BYTES, request)),
      places,
    );
    for (const place of places) {
      expect(gapsOf(of(place))).toEqual([]);
      expect(rowsOf(of(place)).map(({ price, startMs }) => [startMs, price])).toEqual(
        TRUTH.map(({ startMs, price }) => [
          startMs,
          place.startsWith('PLACE_') ? 1.5 : place === NORTH ? price : expect.any(Number),
        ]),
      );
    }
  });

  it('asks for every byte once, six ranges at a time', async () => {
    let [open, most] = [0, 0];
    const portal = openDay(async (_, request) => {
      open += 1;
      most = Math.max(most, open);
      const reply = await sendAfter(500, sendFile(BYTES, request), request);
      open -= 1;
      return reply;
    });
    await readDay(portal);
    expect(most).toBe(6);
    expect(portal.reads()).toEqual([
      `list ${REAL_TIME}/2026`,
      ...Array.from({ length: COUNT }, (_, index) => {
        const from = index * RANGE_BYTES;
        return `${FILE} bytes=${from}-${from + RANGE_BYTES - 1}`;
      }),
    ]);
  });

  it('reads a range again after a failure that passes', async () => {
    const failed = new Set<number>();
    const portal = openDay((_, request) => {
      const index = indexOf(request);
      if (index % 2 === 0 && !failed.has(index)) {
        failed.add(index);
        return new Response('Bad gateway', { status: 502 });
      }
      return sendFile(BYTES, request);
    });
    const series = (await readDay(portal))();
    expect(failed).toEqual(new Set([0, 2, 4, 6]));
    expect(gapsOf(series)).toEqual([]);
    expect(rowsOf(series)).toEqual(TRUTH);
  });
});

/** Sends the day, except that one range is answered in another way. */
const spoil =
  (
    index: number,
    answer: (sent: Response, request: Request) => Promise<Response> | Response,
  ): Site =>
  (_, request) => {
    const sent = sendFile(BYTES, request);
    return indexOf(request) === index ? answer(sent, request) : sent;
  };

const rewritten =
  (contentRange: (stated: string) => string, bytes = (sent: Uint8Array) => sent) =>
  async (sent: Response): Promise<Response> =>
    new Response(bytes(new Uint8Array(await sent.arrayBuffer())).slice(), {
      status: 206,
      headers: {
        'content-type': 'text/csv',
        'content-range': contentRange(sent.headers.get('content-range') ?? ''),
      },
    });

describe('a real-time day that is not all of one file', () => {
  const total = `/${BYTES.length}`;
  const spoiled: Record<string, Site> = {
    'grows between two ranges': spoil(
      3,
      rewritten((stated) => stated.replace(total, `/${BYTES.length + 110}`)),
    ),
    'shrinks before the last range': spoil(
      7,
      rewritten((stated) => stated.replace(total, `/${BYTES.length - 110}`)),
    ),
    'is taken away between two ranges': spoil(4, () => new Response(null, { status: 404 })),
    'comes whole, from a server that ignores ranges': () =>
      new Response(BYTES.slice(), { headers: { 'content-type': 'text/csv' } }),
    'comes whole in place of one range': spoil(2, () => new Response(BYTES.slice())),
    'comes with a range nobody asked for': spoil(
      2,
      rewritten((stated) => stated.replace(/^bytes \d+/, 'bytes 0')),
    ),
    'comes with a range that says nothing of its place': spoil(
      2,
      rewritten(() => 'bytes */*'),
    ),
    'breaks off inside a range': spoil(
      5,
      rewritten(
        (stated) => stated,
        (sent) => sent.subarray(0, 1_000_000),
      ),
    ),
    'has a page in place of one range': spoil(
      1,
      () =>
        new Response('<html>Down for maintenance</html>', {
          status: 206,
          headers: { 'content-type': 'text/html' },
        }),
    ),
    'keeps failing on one range': spoil(5, () => new Response(null, { status: 503 })),
  };

  it.each(Object.entries(spoiled))('gives no rows when it %s', async (_, site) => {
    const portal = openDay(site);
    const series = (await readDay(portal))();
    expect(gapsOf(series)).toEqual([FAILED]);
    expect(rowsOf(series)).toEqual([]);

    // Nothing of it is kept: the next call reads the day in full.
    portal.files.set(FILE, BYTES);
    expect(rowsOf((await readDay(portal))())).toEqual(TRUTH);
  });

  it('leaves the days around it alone', async () => {
    const portal = openSpp('2026-12-24T05:02:30Z', {
      [FILE]: () => new Response(null, { status: 403 }),
    });
    const window = range('2026-12-15T05:00Z', '2026-12-16T07:00Z');
    const found = await portal.call((module, call) =>
      module.prices([NORTH], 'real_time', window, call),
    );
    const series = found.get(NORTH) ?? { gaps: [], segments: [] };
    expect(gapsOf(series)).toEqual([FAILED]);
    expect(rowsOf(series)).toEqual(
      [
        ...instants(utc('2026-12-15T05:00Z'), utc('2026-12-15T06:00Z'), FIVE_MIN),
        ...instants(utc('2026-12-16T06:00Z'), utc('2026-12-16T07:00Z'), FIVE_MIN),
      ].map((startMs) => priceRow(startMs, FIVE_MIN)),
    );
    // The status is final, so the range isn't asked for again.
    const reads = portal.reads().filter((read) => read.startsWith(FILE));
    expect(new Set(reads).size).toBe(reads.length);
  });
});

describe('days read side by side', () => {
  it.each([
    ['in order', (index: number) => index + 1],
    ['last first', (index: number) => 100 - index],
    ['shuffled', (index: number) => (index * 7) % 11],
  ])('come out in order of time when their files arrive %s', async (_, delayOf) => {
    let count = 0;
    const dates = Array.from({ length: 9 }, (_day, index) => `2026-12-0${index + 1}`);
    const portal = openSpp('2026-12-24T05:02:30Z');
    const { site } = portal;
    portal.site = async (url, request) => {
      const reply = await site(url, request);
      if (!url.href.includes('DA-LMP')) return reply;
      return sendAfter(delayOf(count++), reply, request);
    };
    const window = range('2026-12-01T06:00Z', '2026-12-10T06:00Z');
    const found = await portal.call((module, call) =>
      module.prices([NORTH], 'day_ahead', window, call),
    );
    const series = found.get(NORTH) ?? { gaps: [], segments: [] };
    expect(gapsOf(series)).toEqual([]);
    expect(series.segments).toHaveLength(1);
    expect(rowsOf(series)).toEqual(
      instants(utc('2026-12-01T06:00Z'), utc('2026-12-10T06:00Z'), 12 * FIVE_MIN).map((startMs) =>
        priceRow(startMs, 12 * FIVE_MIN),
      ),
    );
    expect(portal.reads().slice(1).toSorted()).toEqual(dates.map(dayAheadFile));
  });
});
