/**
 * @fileoverview What several operator modules make of a reply: the source that a result cites, its
 * JSON, and the times it writes.
 * @module services/operators/reply
 */

import type { z } from '@cyanheads/mcp-ts-core';
import { internalError } from '@cyanheads/mcp-ts-core/errors';
import { type WallTime, wallTime } from '@/services/grid/clock.js';
import type { CallScope, OperatorId, SourceRef } from '@/services/grid/types.js';
import { type SourceRequest, unexpectedReply } from '@/services/net/fetch.js';
import { readUnits, type UnitResult } from '@/services/net/unit-cache.js';

/** A reply that was just read, as a result cites it. */
export function sourceRef(
  source: OperatorId,
  { report, url }: Pick<SourceRequest, 'report' | 'url'>,
  publishedAtMs?: number,
): SourceRef {
  return {
    source,
    report,
    url,
    retrievedAtMs: Date.now(),
    ...(publishedAtMs !== undefined && { publishedAtMs }),
  };
}

/** One read, with a failure turned into the reason a gap gives. Throws what `readUnits` throws. */
export async function tryRead<T>(
  call: CallScope,
  read: (call: CallScope) => Promise<T>,
): Promise<UnitResult<T>> {
  const [result] = await readUnits(call, [read], 1, (run) => run(call));
  if (!result) throw internalError('A read ended without a result.');
  return result;
}

/** @throws {McpError} `reason: 'unexpected_reply'` when the reply isn't JSON of this shape. */
export async function readJson<T>(
  reply: Response,
  schema: z.ZodType<T>,
  report: string,
): Promise<T> {
  // A body that breaks off throws here, and is read again. Only a whole one is judged.
  const text = await reply.text();
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw unexpectedReply(report, 'the reply is not JSON');
  }
  const { data, error, success } = schema.safeParse(value);
  if (success) return data;
  const path = error.issues[0]?.path.join('.') ?? '';
  throw unexpectedReply(report, `the reply is not as expected at "${path}"`);
}

export const notATime = (text: string, report: string) =>
  unexpectedReply(report, `"${text.slice(0, 40)}" is not a time`);

/**
 * A US-style date and time, as its digits read. `pattern` captures month, day, year, hour, minute,
 * and if the file has them, seconds.
 *
 * @throws {McpError} `reason: 'unexpected_reply'` when the text doesn't match.
 */
export function usWallTime(pattern: RegExp, text: string, report: string): WallTime {
  const [, month, day, year, hour, minute, second = '0'] = pattern.exec(text) ?? [];
  if (minute === undefined) throw notATime(text, report);
  return wallTime(
    Number(year),
    Number(month),
    Number(day),
    Number(hour),
    Number(minute),
    Number(second),
  );
}
