/**
 * @fileoverview A fake network, and small helpers to watch work that is still going on.
 * @module tests/helpers/upstream
 */

import { createFetchMock, type FetchMockHarness } from '@cyanheads/mcp-ts-core/testing';
import { onTestFinished } from 'vitest';
import type { Site } from './market.js';

/** Replaces `fetch` until the test ends. A request no route expects is refused. */
export function fakeNetwork(...respond: ((request: Request) => Promise<Response> | Response)[]) {
  const http: FetchMockHarness = createFetchMock();
  for (const [index, answer] of respond.entries()) {
    // Each answer serves one request, and the last one serves all that follow.
    http.route({ match: () => true, once: index < respond.length - 1, respond: answer });
  }
  http.install();
  onTestFinished(() => http.restore());
  return http;
}

/** A server that accepts the connection and says nothing. */
export const silence = (request: Request): Promise<Response> =>
  new Promise((_, reject) => {
    request.signal.addEventListener('abort', () => reject(request.signal.reason), { once: true });
  });

/** A reply that begins like this and never goes on, until the request is given up. */
export const stalled =
  (start: string) =>
  ({ signal }: Request): Response => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(start));
        signal.addEventListener('abort', () => controller.error(signal.reason), { once: true });
      },
    });
    return new Response(body, { headers: { 'content-type': 'text/csv' } });
  };

/** A connection cut before any reply. */
export const dropped = (): Promise<Response> =>
  Promise.reject(new TypeError('fetch failed', { cause: new Error('read ECONNRESET') }));

export const status =
  (code: number, headers: Record<string, string> = {}, body = '') =>
  (): Response =>
    new Response(body, { status: code, headers });

/** A source that answers 503 to everything. */
export const down: Site = status(503);

export const csv = (text: string) => (): Response =>
  new Response(text, { headers: { 'content-type': 'text/csv' } });

/** What a promise rejects with. Attach it at once, so that no rejection goes unhandled. */
export function rejection(promise: Promise<unknown>): Promise<unknown> {
  return promise.then(
    (value) => {
      throw new Error(`Expected a rejection, got ${JSON.stringify(value)}`);
    },
    (error: unknown) => error,
  );
}
