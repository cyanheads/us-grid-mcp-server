/**
 * @fileoverview Days of prices, for the operators whose files or replies hold one day, or several.
 * @module services/operators/price-days
 */

import { setImmediate as nextTurn } from 'node:timers/promises';
import { JsonRpcErrorCode, McpError } from '@cyanheads/mcp-ts-core/errors';
import { logger, withExtra } from '@cyanheads/mcp-ts-core/utils';
import { addDays, localDate, wallOnDate, wallToUtc } from '@/services/grid/clock.js';
import { type Block, endOf, toSegments, type Why } from '@/services/grid/series.js';
import type {
  CallScope,
  LocationRecord,
  OperatorId,
  PriceRow,
  Revision,
  Series,
  SourceRef,
  Span,
} from '@/services/grid/types.js';
import { type FailedRead, lastModifiedMs, type SourceRequest } from '@/services/net/fetch.js';
import type { Upstream } from '@/services/net/pacers.js';
import {
  type CacheUnit,
  readCached,
  type UnitCache,
  type UnitResult,
} from '@/services/net/unit-cache.js';
import { bundledPoints } from '@/services/places/bundled-places.js';
import { sourceRef, tryRead } from './reply.js';

const HOUR_SEC = 3600;
const DAY_MS = 86_400_000;
/** How long a location list's missing file stays missing. */
const RECHECK_MS = 300_000;

/** The prices of some points over one day, from one file. */
export interface PriceDay {
  /** The points looked for, whether or not the file has them. */
  readonly asked: ReadonlySet<string>;
  /** The end of the last interval that any of them has a price for. */
  readonly endMs: number;
  /** Why the file wasn't read again for the points that aren't in `asked`. */
  readonly missed?: FailedRead;
  readonly revision: Revision;
  readonly rows: ReadonlyMap<string, readonly PriceRow[]>;
  readonly source: SourceRef;
}

/** What a parser makes of a file. */
export interface ParsedPrices {
  /** When the operator says it wrote the file. */
  publishedAtMs?: number | undefined;
  rows: ReadonlyMap<string, readonly PriceRow[]>;
}

/** Prices of several days that came in one file. */
export interface PriceDays {
  /** The points looked for, whether or not the file has them. */
  readonly asked: ReadonlySet<string>;
  /**
   * By local date. A day that the file lacks has no entry. One that can't be read says so, and the
   * others stay.
   */
  readonly days: ReadonlyMap<string, UnitResult<PriceDay>>;
}

export interface PriceFileRequest<T>
  extends SourceRequest,
    Pick<CacheUnit<T | undefined>, 'key' | 'ttlMs'> {
  revision: Revision;
}

/** Parses one day, keeping the points asked for. */
export type PriceParser = (asked: ReadonlySet<string>) => ParsedPrices;

/** What is known of a file before it is parsed. */
interface FileFacts extends Pick<PriceDay, 'asked' | 'revision' | 'source'> {
  call: CallScope;
}

/** About what one row takes in memory. */
const ROW_BYTES = 120;

const countRows = ({ rows }: PriceDay): number =>
  Array.from(rows.values()).reduce((sum, { length }) => sum + length, 0);

/** The end of the last interval that any point has a price for, and 0 when none has one. */
export function lastEndMs(rows: ReadonlyMap<string, readonly PriceRow[]>): number {
  const ends = Array.from(rows.values(), (list) => list.at(-1)).map((row) =>
    row ? endOf(row) : 0,
  );
  return Math.max(0, ...ends);
}

/** A time of day in `zone`, `daysBefore` days before the local date of `ms`: when a day is posted. */
export function postedBeforeMs(
  ms: number,
  zone: string,
  minuteOfDay: number,
  daysBefore = 1,
): number {
  return wallToUtc(wallOnDate(addDays(localDate(ms, zone), -daysBefore), minuteOfDay), zone);
}

function toPriceDay(parse: PriceParser, { asked, revision, source }: FileFacts): PriceDay {
  const { publishedAtMs = source.publishedAtMs, rows: parsed } = parse(asked);
  // The names in `parsed` were cut out of the file, and such a string can keep the whole text in
  // memory. The same names in `asked` don't.
  const rows = new Map<string, readonly PriceRow[]>();
  for (const point of asked) {
    const list = parsed.get(point);
    if (list) rows.set(point, list);
  }
  return {
    asked,
    endMs: lastEndMs(rows),
    revision,
    rows,
    source: { ...source, ...(publishedAtMs !== undefined && { publishedAtMs }) },
  };
}

/**
 * Reads price files into a cache. A file lists thousands of points, so only those asked for are kept,
 * with the market's hubs and zones beside them: a scan of those finds them cached. A file that lacks a
 * point is read again. `undefined` means the operator has no such file.
 */
function createFileReader<T extends { readonly asked: ReadonlySet<string> }>(
  cache: UnitCache<T | undefined>,
  market: OperatorId,
  rowsIn: (value: T) => number,
) {
  const hubs = bundledPoints(market).map(({ id }) => id);
  return (
    call: CallScope,
    upstream: Upstream,
    request: PriceFileRequest<T>,
    points: readonly string[],
    toValue: (file: Uint8Array, facts: FileFacts) => Promise<T> | T,
  ): Promise<T | undefined> => {
    const { report, revision, url } = request;
    const unit = {
      ...request,
      expect: [404],
      bytes: (value: T | undefined) => (10 + (value ? rowsIn(value) : 0)) * ROW_BYTES,
      covers: (value: T | undefined) => !value || points.every((point) => value.asked.has(point)),
    };
    return readCached(call, cache, upstream, unit, async (reply, held) => {
      if (!reply.ok) return;
      const asked = new Set([...hubs, ...points, ...((held?.isFresh && held.value?.asked) || [])]);
      const publishedAtMs = lastModifiedMs(reply);
      const file = await reply.bytes();
      const source = sourceRef(market, { report, url }, publishedAtMs);
      return toValue(file, { asked, call, revision, source });
    });
  };
}

/** Reads files that hold one day each. */
export function createPriceDays(cache: UnitCache<PriceDay | undefined>, market: OperatorId) {
  const readFile = createFileReader(cache, market, countRows);
  return (
    call: CallScope,
    upstream: Upstream,
    request: PriceFileRequest<PriceDay>,
    points: readonly string[],
    parse: (file: Uint8Array, asked: ReadonlySet<string>) => ParsedPrices,
  ): Promise<PriceDay | undefined> =>
    readFile(call, upstream, request, points, (file, facts) =>
      toPriceDay((asked) => parse(file, asked), facts),
    );
}

/** Parses one day of a file with several. What isn't recognized costs that day alone. */
function tryDay(parse: PriceParser, facts: FileFacts): UnitResult<PriceDay> {
  try {
    return { ok: true, value: toPriceDay(parse, facts) };
  } catch (error) {
    if (!(error instanceof McpError) || error.code !== JsonRpcErrorCode.SerializationError) {
      throw error;
    }
    logger.error(
      `Part of a reply not recognized. ${error.message}`,
      withExtra(facts.call.ctx, { report: facts.source.report }),
    );
    return { ok: false, failed: { reason: 'upstream_unavailable' } };
  }
}

/**
 * Reads files that hold several days each. `open` gives a parser for every day in the file. All of
 * them run, wanted or not: the days beside the wanted one are then in the cache.
 */
export function createPriceArchives(cache: UnitCache<PriceDays | undefined>, market: OperatorId) {
  const readFile = createFileReader(cache, market, ({ days }: PriceDays) =>
    Array.from(days.values()).reduce((sum, day) => sum + (day.ok ? countRows(day.value) : 0), 0),
  );
  return (
    call: CallScope,
    upstream: Upstream,
    request: PriceFileRequest<PriceDays>,
    points: readonly string[],
    open: (file: Uint8Array) => ReadonlyMap<string, PriceParser>,
  ): Promise<PriceDays | undefined> =>
    readFile(call, upstream, request, points, async (file, facts) => {
      const days = new Map<string, UnitResult<PriceDay>>();
      for (const [date, parse] of open(file)) {
        days.set(date, tryDay(parse, facts));
        // Together the days take a tenth of a second or more. Other calls get a turn in between.
        await nextTurn();
      }
      return { asked: facts.asked, days };
    });
}

/**
 * The locations in today's day-ahead file, or in yesterday's while today's isn't there. `undefined`
 * when the operator has neither.
 */
export async function readDayLocations(
  call: CallScope,
  cache: UnitCache<readonly LocationRecord[] | undefined>,
  upstream: Upstream,
  {
    fileFor,
    market,
    parse,
    zone,
  }: {
    fileFor(date: string): SourceRequest;
    market: OperatorId;
    parse(file: Uint8Array, report: string): readonly LocationRecord[];
    zone: string;
  },
): Promise<readonly LocationRecord[] | undefined> {
  const today = localDate(Date.now(), zone);
  for (const date of [today, addDays(today, -1)]) {
    const request = fileFor(date);
    const unit = {
      ...request,
      key: `${market}:locations:${date}`,
      expect: [404],
      ttlMs: (records: readonly LocationRecord[] | undefined) => (records ? DAY_MS : RECHECK_MS),
      bytes: (records: readonly LocationRecord[] | undefined) =>
        1_000 + (records?.length ?? 0) * 200,
    };
    const found = await readCached(call, cache, upstream, unit, async (reply) =>
      reply.ok ? parse(await reply.bytes(), request.report) : undefined,
    );
    if (found) return found;
  }
  return;
}

/** The newest price at every point, in one reply. */
export interface NewestPrices {
  rowAt(point: string): PriceRow | undefined;
  readonly source: SourceRef;
}

/** Each point's newest price, or why there is none. `current` is the interval in progress. */
export async function readNewestPrices(
  call: CallScope,
  points: readonly string[],
  current: Span,
  read: (call: CallScope) => Promise<NewestPrices>,
): Promise<Map<string, Series<PriceRow>>> {
  const result = await tryRead(call, read);
  const why: Why = result.ok ? { reason: 'missing_upstream' } : result.failed;
  const lengthSec = (current.endMs - current.startMs) / 1000;
  return new Map(
    points.map((point): [string, Series<PriceRow>] => {
      const row = result.ok ? result.value.rowAt(point) : undefined;
      if (!result.ok || !row) return [point, { gaps: [{ ...current, ...why }], segments: [] }];
      const segments = toSegments([row], 'market_result', lengthSec, [result.value.source]);
      return [point, { gaps: [], segments }];
    }),
  );
}

/**
 * One point's part of a day that was read, or why there is none. `whyAbsent` is for a day without a
 * file. Unless given, the series' horizon decides it.
 */
export function priceBlock(
  result: UnitResult<PriceDay | undefined> | undefined,
  point: string,
  span: Span,
  whyAbsent?: Why,
): Block<PriceRow> {
  const block = { startMs: span.startMs, endMs: span.endMs, lengthSec: HOUR_SEC };
  if (!result) return block;
  if (!result.ok) return { ...block, why: result.failed };
  const day = result.value;
  if (!day) return { ...block, ...(whyAbsent && { why: whyAbsent }) };
  const { asked, missed, revision, rows, source } = day;
  if (missed && !asked.has(point)) return { ...block, why: missed };
  return { ...block, revision, rows: rows.get(point) ?? [], sources: [source] };
}
