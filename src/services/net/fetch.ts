/**
 * @fileoverview One request to one source: queued by its pacer, retried while the call has time, and
 * parsed before its slot is given back. Also turns a failed read into the reason a gap carries.
 * @module services/net/fetch
 */

import type { Context } from '@cyanheads/mcp-ts-core';
import {
  JsonRpcErrorCode,
  McpError,
  rateLimited,
  serializationError,
  serviceUnavailable,
  timeout,
} from '@cyanheads/mcp-ts-core/errors';
import {
  defaultIsTransient,
  fetchWithTimeout,
  isRecord,
  logger,
  withExtra,
  withRetry,
} from '@cyanheads/mcp-ts-core/utils';
import type { CallScope, GapReason } from '@/services/grid/types.js';
import { refusedWait, type Upstream } from './pacers.js';

/** What one read may spend. A `CallScope` is one, and a cached read gets the cache's own. */
export interface ReadScope {
  readonly ctx: Context;
  /**
   * Told of each failed attempt, so that a wait cut short can still say what went wrong, and given
   * `undefined` when a later attempt succeeds.
   */
  noteFailure?(error: McpError | undefined): void;
  remainingMs(): number;
  readonly signal: AbortSignal;
}

export interface SourceRequest {
  /** The source answers this request with a page. Without it, HTML means the data wasn't there. */
  acceptsHtml?: boolean;
  /** How long the request usually takes. It isn't sent when less than this is left. */
  costMs: number;
  /** Non-2xx statuses the reader handles. 429 is never one of them. */
  expect?: readonly number[];
  headers?: Readonly<Record<string, string>>;
  /** Raises the limit on the reply, unpacked, for a file that is read as it comes and never held. */
  maxBytes?: number;
  method?: 'GET' | 'HEAD';
  /**
   * Keeps the body of a non-2xx reply out of errors and logs, for a source whose error replies
   * repeat the request, key included.
   */
  omitErrorBody?: boolean;
  /** `error` follows no redirect. For a request with a key in its headers, which would go along. */
  redirect?: 'error';
  /** Names the request in logs and errors, where its URL never appears. */
  report: string;
  url: string;
}

/** A request is cut off after this long, or twice its cost if that is longer. */
const MIN_ATTEMPT_MS = 20_000;
const MAX_RETRIES = 2;
/** The largest file that is held whole is SPP's year of generation, 18 MB. */
const MOST_REPLY_BYTES = 32_000_000;
/** A source that asks for a longer wait than this isn't tried again in the same call. */
const MAX_RETRY_DELAY_MS = 5_000;
/** Bytes kept of the body of an expected non-2xx reply. A longer one loses its middle. */
const EXPECTED_BODY_BYTES = 2_000;
/** Headers kept on an expected non-2xx reply. A 2xx reply has them all. */
const KEPT_HEADERS = ['content-range', 'content-type', 'date', 'last-modified', 'retry-after'];

/** Codes that mean the source failed. Any other code is a mistake on this side, and is thrown. */
const SOURCE_FAILURES: ReadonlySet<JsonRpcErrorCode> = new Set([
  JsonRpcErrorCode.RateLimited,
  JsonRpcErrorCode.SerializationError,
  JsonRpcErrorCode.ServiceUnavailable,
  JsonRpcErrorCode.Timeout,
]);

/** The reply arrived and isn't what the source normally sends. Never retried. */
export function unexpectedReply(report: string, detail: string): McpError {
  return serializationError(`${report}: ${detail}.`, { reason: 'unexpected_reply', report });
}

/**
 * Whether a file broke off before its end, by `net/csv.ts`. A source that writes over a file does
 * this for a moment (SPP's hub trend, for about a second every 5 minutes), so it is read again.
 */
function isCutShort(error: McpError): boolean {
  return error.data?.reason === 'cut_short';
}

/**
 * Runs a parser on what was read, and logs what it doesn't recognize. `fetchFrom` does this for the
 * one reply it hands over; what several replies brought together is checked after it returns.
 */
export async function parseReply<T>(
  { ctx }: Pick<ReadScope, 'ctx'>,
  report: string,
  parse: () => Promise<T> | T,
): Promise<T> {
  try {
    return await parse();
  } catch (error) {
    if (error instanceof McpError && error.code === JsonRpcErrorCode.SerializationError) {
      const extra = withExtra(ctx, { report });
      if (isCutShort(error)) logger.warning(`Reply not whole. ${error.message}`, extra);
      else logger.error(`Reply not recognized. ${error.message}`, extra);
    }
    throw error;
  }
}

/** A read that wasn't started, because the call has less time left than it usually takes. */
export function outOfTime(): McpError {
  return timeout('Not enough time is left in this call for another read.', {
    reason: 'out_of_time',
  });
}

/** `cause` is what the request failed with. An unexpected 4xx is final: it would only come again. */
function sourceFailed(report: string, cause: McpError): McpError {
  const { retryAfter, status } = cause.data ?? {};
  const detail = status === undefined ? 'did not answer' : `answered with status ${status}`;
  return serviceUnavailable(
    `${report}: the source ${detail}.`,
    {
      reason: 'source_failed',
      report,
      retryable: defaultIsTransient(cause),
      ...(status !== undefined && { status }),
      ...(retryAfter !== undefined && { retryAfter }),
    },
    { cause },
  );
}

/** Whether a reply is a page, whatever it was asked for. */
export function isHtml(reply: Response): boolean {
  return reply.headers.get('content-type')?.toLowerCase().startsWith('text/html') ?? false;
}

/** A signal's reason when it fired on a deadline and not because the caller left. */
function isDeadline(reason: unknown): boolean {
  return isRecord(reason) && reason.name === 'TimeoutError';
}

/** Rebuilds the reply that `fetchWithTimeout` turned into an error, when its status is expected. */
function expectedReply(error: unknown, expect: readonly number[]): Response | undefined {
  if (!(error instanceof McpError)) return;
  const { body, headers: kept, status } = error.data ?? {};
  if (typeof status !== 'number' || !expect.includes(status)) return;
  const headers = new Headers();
  if (isRecord(kept)) {
    for (const [name, value] of Object.entries(kept)) headers.set(name, String(value));
  }
  return new Response(typeof body === 'string' && body !== '' ? body : null, { status, headers });
}

/** The same reply, whose body fails once more than `maxBytes` of it came. */
function limitBody(reply: Response, maxBytes: number, report: string): Response {
  if (!reply.body) return reply;
  let receivedBytes = 0;
  const counted = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      receivedBytes += chunk.length;
      if (receivedBytes > maxBytes) {
        throw unexpectedReply(report, `the reply is over ${maxBytes / 1_000_000} MB`);
      }
      controller.enqueue(chunk);
    },
  });
  const { headers, status } = reply;
  return new Response(reply.body.pipeThrough(counted), { headers, status });
}

/**
 * The same body, which fails when it is being read and nothing of it comes for `stallMs`. For a large
 * file whose reader holds a lock that others wait for. `fetchFrom` then sends the request again.
 */
export function withoutStalls(
  body: ReadableStream<Uint8Array>,
  { report, stallMs }: { report: string; stallMs: number },
): ReadableStream<Uint8Array> {
  const reader = body.getReader();
  return new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        const { promise: stall, reject } = Promise.withResolvers<never>();
        const timer = setTimeout(() => {
          const stalled = timeout(`${report}: nothing came for ${stallMs / 1000} seconds.`, {
            report,
          });
          reject(stalled);
          // Gives the connection back.
          reader.cancel(stalled).catch(() => undefined);
        }, stallMs);
        try {
          const { done, value } = await Promise.race([reader.read(), stall]);
          if (done) controller.close();
          else controller.enqueue(value);
        } finally {
          clearTimeout(timer);
        }
      },
      cancel: (reason) => reader.cancel(reason),
    },
    // Without a queue of its own it asks for a piece only when its reader does.
    { highWaterMark: 0 },
  );
}

/** Sends the request once and reads the reply, both inside the pacer's slot. */
async function sendOnce<T>(
  request: SourceRequest,
  scope: ReadScope,
  signal: AbortSignal,
  read: (reply: Response) => Promise<T> | T,
): Promise<T> {
  const {
    acceptsHtml,
    costMs,
    expect = [],
    headers,
    maxBytes = MOST_REPLY_BYTES,
    method = 'GET',
    omitErrorBody,
    redirect,
    report,
    url,
  } = request;
  const context = withExtra(scope.ctx, { report });
  let reply: Response;
  try {
    const sent = await fetchWithTimeout(url, Math.max(MIN_ATTEMPT_MS, 2 * costMs), context, {
      method,
      signal,
      ...(headers && { headers: { ...headers } }),
      ...(redirect && { redirect }),
      errorBodyLimit: omitErrorBody ? 0 : EXPECTED_BODY_BYTES,
      errorHeaders: KEPT_HEADERS,
      expectedStatuses: [...expect],
    });
    reply = limitBody(sent, maxBytes, report);
  } catch (error) {
    const expected = expectedReply(error, expect);
    if (!expected) throw error;
    reply = expected;
  }
  try {
    return await parseReply(scope, report, () => {
      if (reply.ok && !acceptsHtml && isHtml(reply)) {
        throw unexpectedReply(report, 'an HTML page came in place of data');
      }
      return read(reply);
    });
  } finally {
    // A body nobody read would hold its connection until the attempt's time limit.
    if (reply.body && !reply.body.locked) await reply.body.cancel().catch(() => undefined);
  }
}

/**
 * Sends one request to a source and returns what `read` makes of the reply. `read` runs inside the
 * pacer's slot and inside each attempt, so a body that breaks off midway is read again, and so is a
 * file that `read` finds cut short. It gets a plain `Response`: take its text, its bytes, or its
 * stream.
 *
 * @throws {McpError} `reason: 'source_failed'`, `'rate_limited'`, or `'unexpected_reply'` when the
 * source is at fault; `'out_of_time'` or a pacer's refusal when the call can't wait for it. Whatever
 * `read` throws, and the caller's cancellation, pass through. `failedRead` tells them apart.
 */
export async function fetchFrom<T>(
  upstream: Upstream,
  scope: ReadScope,
  request: SourceRequest,
  read: (reply: Response) => Promise<T> | T,
): Promise<T> {
  const { costMs, report } = request;
  if (scope.remainingMs() < costMs) throw outOfTime();
  let earlier: McpError | undefined;

  const attempt = async (signal: AbortSignal): Promise<T> => {
    try {
      return await upstream.run((slotSignal) => sendOnce(request, scope, slotSignal, read), {
        signal,
        maxWaitMs: Math.max(0, scope.remainingMs() - costMs),
      });
    } catch (error) {
      if (scope.signal.aborted || !(error instanceof McpError)) throw error;
      const refused = refusedWait(error);
      if (refused) {
        if (!earlier) throw error;
        // This was a retry. What the source did explains the failure; the full queue only ends it.
        throw serviceUnavailable(
          earlier.message,
          { ...earlier.data, retryable: false, retryAfter: refused.retryAfterSec },
          { cause: earlier },
        );
      }
      if (error.code === JsonRpcErrorCode.RateLimited) {
        earlier = rateLimited(
          `${report}: the source is limiting requests.`,
          { reason: 'rate_limited', report, retryAfter: Math.max(1, upstream.cooldownSec()) },
          { cause: error },
        );
      } else if (isCutShort(error)) {
        earlier = error;
      } else if (error.data?.status !== undefined || defaultIsTransient(error)) {
        earlier = sourceFailed(report, error);
      } else {
        throw error;
      }
      scope.noteFailure?.(earlier);
      throw earlier;
    }
  };

  try {
    // No `deadlineMs`: the signal carries the deadline, and a shared read's can move later.
    const value = await withRetry(({ signal }) => attempt(signal), {
      operation: report,
      context: withExtra(scope.ctx, { report }),
      signal: scope.signal,
      maxRetries: MAX_RETRIES,
      baseDelayMs: 500,
      maxDelayMs: MAX_RETRY_DELAY_MS,
      // Every cooldown is longer than a call, so a rate limit can't clear in time for a retry.
      isTransient: (error) =>
        error instanceof McpError &&
        error.code !== JsonRpcErrorCode.RateLimited &&
        (isCutShort(error) || defaultIsTransient(error)) &&
        scope.remainingMs() > costMs,
    });
    if (earlier) scope.noteFailure?.(undefined);
    return value;
  } catch (error) {
    if (earlier && isDeadline(scope.signal.reason)) throw earlier;
    throw error;
  }
}

/** Part of a file, in bytes. */
export interface ByteRange {
  lengthBytes: number;
  startByte: number;
}

export interface RangeRequest extends SourceRequest {
  range: ByteRange;
  /** The size an earlier range gave. A different one means the file changed in between. */
  totalBytes?: number;
}

export interface RangeReply {
  /** Shorter than asked for only at the end of the file. */
  bytes: Uint8Array;
  lastModifiedMs?: number;
  totalBytes: number;
}

const CONTENT_RANGE = /^bytes (\d+)-(\d+)\/(\d+)$/;

/**
 * Reads part of a file. `undefined` means the source answered with a status listed in `expect`.
 *
 * @throws {McpError} As `fetchFrom`, and `'unexpected_reply'` when the source sends anything but the
 * range asked for, or a file of another size than `totalBytes`.
 */
export function fetchRange(
  upstream: Upstream,
  scope: ReadScope,
  request: RangeRequest,
): Promise<RangeReply | undefined> {
  const { range, report, totalBytes: expectedBytes } = request;
  const { lengthBytes, startByte } = range;
  // Places in a file come from what the source says of it.
  if (lengthBytes > MOST_REPLY_BYTES) {
    return Promise.reject(unexpectedReply(report, `the part to read has ${lengthBytes} bytes`));
  }
  const headers = {
    ...request.headers,
    // A range of a compressed reply would be a range of other bytes.
    'Accept-Encoding': 'identity',
    Range: `bytes=${startByte}-${startByte + lengthBytes - 1}`,
  };
  return fetchFrom(upstream, scope, { ...request, headers }, async (reply) => {
    if (!reply.ok) return;
    const [, first, last, total] =
      CONTENT_RANGE.exec(reply.headers.get('content-range') ?? '') ?? [];
    if (reply.status !== 206 || Number(first) !== startByte) {
      throw unexpectedReply(report, `asked for a range, got status ${reply.status}`);
    }
    const totalBytes = Number(total);
    if (expectedBytes !== undefined && totalBytes !== expectedBytes) {
      throw unexpectedReply(report, `the file went from ${expectedBytes} to ${totalBytes} bytes`);
    }
    const bytes = await reply.bytes();
    if (bytes.length !== Number(last) - startByte + 1) {
      throw unexpectedReply(report, `a range of ${bytes.length} bytes has the wrong length`);
    }
    const lastModified = lastModifiedMs(reply);
    return {
      bytes,
      totalBytes,
      ...(lastModified !== undefined && { lastModifiedMs: lastModified }),
    };
  });
}

/** When the source says the file last changed. */
export function lastModifiedMs(reply: Response): number | undefined {
  const stated = Date.parse(reply.headers.get('last-modified') ?? '');
  return Number.isNaN(stated) ? undefined : stated;
}

/** Why a unit has no rows, in the words a gap uses. */
export interface FailedRead {
  reason: Extract<GapReason, 'time_budget' | 'upstream_unavailable'>;
  /** Seconds to wait before asking again, when the source or its queue named a time. */
  retryAfterSec?: number;
}

/** `Retry-After` is seconds or a date. */
function retrySeconds(value: unknown): number | undefined {
  if (value === undefined) return;
  const text = String(value).trim();
  const seconds = text === '' ? Number.NaN : Number(text);
  const wait = Number.isNaN(seconds) ? (Date.parse(text) - Date.now()) / 1000 : seconds;
  return Number.isFinite(wait) ? Math.max(1, Math.ceil(wait)) : undefined;
}

/**
 * Turns what a read threw into a gap's reason: the call ran out of time, or the source failed.
 * Throws the error again, untouched, when it is neither: the caller left, or this server has a bug.
 */
export function failedRead(error: unknown, call: CallScope): FailedRead {
  if (call.ctx.signal.aborted) throw error;
  const refused = refusedWait(error);
  if (refused) return { reason: 'time_budget', retryAfterSec: refused.retryAfterSec };
  const { code, data } = error instanceof McpError ? error : {};
  const isTimeout = code === JsonRpcErrorCode.Timeout || isDeadline(error);
  if (isTimeout && (call.signal.aborted || data?.reason === 'out_of_time')) {
    return { reason: 'time_budget' };
  }
  if (!isTimeout && (code === undefined || !SOURCE_FAILURES.has(code))) throw error;
  const retryAfterSec = retrySeconds(data?.retryAfter);
  return {
    reason: 'upstream_unavailable',
    ...(retryAfterSec !== undefined && { retryAfterSec }),
  };
}
