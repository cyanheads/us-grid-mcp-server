/**
 * @fileoverview The two failures that end a whole call in the data tools. Everything else that goes
 * wrong is an outcome of one item.
 * @module mcp-server/tools/shared/errors
 */

import { type ErrorContract, JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import type { SourceId } from '@/services/grid/types.js';

/** `resolveWindow` throws it. */
export const INVALID_WINDOW = {
  reason: 'invalid_window',
  code: JsonRpcErrorCode.ValidationError,
  when: 'start and end do not make a window: end is not after start, one does not parse, or end came without start.',
  recovery:
    'Send start and end as ISO 8601 times or bare dates with start before end, or omit both for the default window. usgrid_list_reference with topic "history" lists how far back each source goes.',
  thrownBy: 'service',
} as const satisfies ErrorContract;

/** Throw it with what `describeFailures` returns, when every item ended `upstream_unavailable`. */
export const ALL_SOURCES_UNAVAILABLE = {
  reason: 'all_sources_unavailable',
  code: JsonRpcErrorCode.ServiceUnavailable,
  when: 'Every source this call needed failed to answer.',
  retryable: true,
  recovery:
    'Every source this call needed failed to answer. Wait a few minutes and send the same call; usgrid_list_reference with topic "regions" shows which source serves each region.',
} as const satisfies ErrorContract;

export interface FailedItem {
  /** What the text resolved to. */
  id: string;
  requested: string;
  retryAfterSec?: number | undefined;
  source: SourceId;
}

export interface FailureReport {
  data: {
    items: { id: string; requested: string; retry_after_seconds?: number; source: SourceId }[];
    retryAfter?: number;
  };
  /** The values the message quotes, for the error's `literals`. */
  literals: string[];
  message: string;
}

/**
 * Names every item in the message itself, because a client that shows only text sees nothing else:
 * `CAISO did not answer for "SP15" (TH_SP15_GEN-APND); ERCOT did not answer for "Houston" (LZ_HOUSTON).`
 */
export function describeFailures(items: readonly FailedItem[]): FailureReport {
  const perSource = Array.from(
    Map.groupBy(items, ({ source }) => source),
    ([source, failed]) =>
      `${source} did not answer for ${failed.map(({ id, requested }) => `"${requested}" (${id})`).join(' or ')}`,
  );
  const waits = items.flatMap(({ retryAfterSec }) => retryAfterSec ?? []);
  return {
    message: `${perSource.join('; ')}.`,
    literals: [...new Set(items.flatMap(({ id, requested }) => [requested, id]))],
    data: {
      items: items.map(({ id, requested, retryAfterSec, source }) => ({
        requested,
        id,
        source,
        ...(retryAfterSec !== undefined && { retry_after_seconds: retryAfterSec }),
      })),
      ...(waits.length > 0 && { retryAfter: Math.min(...waits) }),
    },
  };
}
