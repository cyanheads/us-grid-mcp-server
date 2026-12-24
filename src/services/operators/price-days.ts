/**
 * @fileoverview Days of prices, for the operators whose files or replies hold one day, or several.
 * @module services/operators/price-days
 */

import { setImmediate as nextTurn } from 'node:timers/promises';
import { JsonRpcErrorCode, McpError } from '@cyanheads/mcp-ts-core/errors';
import { logger, withExtra } from '@cyanheads/mcp-ts-core/utils';
import { type Block, endOf, type Why } from '@/services/grid/series.js';
import type {
  CallScope,
  OperatorId,
  PriceRow,
  Revision,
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

const HOUR_SEC = 3600;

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

function toPriceDay(parse: PriceParser, { asked, revision, source }: FileFacts): PriceDay {
  const { publishedAtMs = source.publishedAtMs, rows: parsed } = parse(asked);
  // The names in `parsed` were cut out of the file, and such a string can keep the whole text in
  // memory. The same names in `asked` don't.
  const rows = new Map<string, readonly PriceRow[]>();
  for (const point of asked) {
    const list = parsed.get(point);
    if (list) rows.set(point, list);
  }
  const ends = Array.from(rows.values(), (list) => list.at(-1)).map((row) =>
    row ? endOf(row) : 0,
  );
  return {
    asked,
    endMs: Math.max(0, ...ends),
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
      const source = {
        source: market,
        report,
        url,
        retrievedAtMs: Date.now(),
        ...(publishedAtMs !== undefined && { publishedAtMs }),
      };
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
