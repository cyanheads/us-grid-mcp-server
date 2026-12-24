/**
 * @fileoverview What several operator modules make of a reply: the source that a result cites, and
 * the times it writes.
 * @module services/operators/reply
 */

import { type WallTime, wallTime } from '@/services/grid/clock.js';
import type { OperatorId, SourceRef } from '@/services/grid/types.js';
import { type SourceRequest, unexpectedReply } from '@/services/net/fetch.js';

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
