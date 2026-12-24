/**
 * @fileoverview One request to one source: when it is sent, when it is sent again, what its reply
 * becomes, and the reason a gap carries when it fails. Only the network and the clock are faked.
 * @module tests/services/net/fetch
 */

import {
  internalError,
  JsonRpcErrorCode,
  McpError,
  serializationError,
} from '@cyanheads/mcp-ts-core/errors';
import { logger } from '@cyanheads/mcp-ts-core/utils';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import type { CallScope } from '@/services/grid/types.js';
import { checkLastBreak, splitRow } from '@/services/net/csv.js';
import {
  failedRead,
  fetchFrom,
  fetchRange,
  lastModifiedMs,
  outOfTime,
  type RangeRequest,
  type ReadScope,
  type SourceRequest,
  unexpectedReply,
  withoutStalls,
} from '@/services/net/fetch.js';
import { createPacers, type Pacers } from '@/services/net/pacers.js';
import { restoreClockAfterEach, startCall, stopClock, utc } from '../../helpers/clock.js';
import {
  csv,
  dropped,
  fakeNetwork,
  rejection,
  silence,
  stalled,
  status,
} from '../../helpers/upstream.js';

restoreClockAfterEach();

const REQUEST: SourceRequest = {
  costMs: 1_000,
  report: 'Zonal prices',
  url: 'https://mis.nyiso.com/public/csv/realtime/20261223realtime_zone.csv',
};

const text = (reply: Response) => reply.text();

interface SetUp {
  call: CallScope;
  leave: (reason?: unknown) => void;
  pacers: Pacers;
}

function setUp(): SetUp {
  stopClock('2026-12-23T12:00:00Z');
  // Retries wait 500 ms and then 1 s, give or take a quarter. This takes the give and take away.
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  const pacers = createPacers();
  onTestFinished(() => pacers[Symbol.dispose]());
  return { ...startCall(), pacers };
}

/** Lets everything that is going to happen in this call happen. */
const finish = () => vi.advanceTimersByTimeAsync(45_000);

describe('a request that is answered', () => {
  it('is sent once, with its headers, and gives what the reader makes of it', async () => {
    const { call, pacers } = setUp();
    const http = fakeNetwork(csv('a,1'));
    const read = await fetchFrom(
      pacers.nyiso,
      call,
      { ...REQUEST, headers: { 'User-Agent': 'us-grid-mcp-server/0.1.0' } },
      async (reply) => `${reply.status} ${await reply.text()}`,
    );
    expect(read).toBe('200 a,1');
    expect(http.calls).toHaveLength(1);
    const request = http.calls[0]?.request;
    expect(request?.url).toBe(REQUEST.url);
    expect(request?.method).toBe('GET');
    expect(request?.headers.get('user-agent')).toBe('us-grid-mcp-server/0.1.0');
  });

  it('hands an expected status to the reader, with its body and the headers kept', async () => {
    const { call, pacers } = setUp();
    const headers = {
      'content-type': 'text/html',
      'last-modified': 'Wed, 23 Dec 2026 10:00:00 GMT',
      'x-other': 'dropped',
    };
    const http = fakeNetwork(status(404, headers, 'BlobNotFound'));
    const read = await fetchFrom(pacers.misoFiles, call, { ...REQUEST, expect: [404] }, (reply) =>
      reply.text().then((body) => ({
        body,
        modified: lastModifiedMs(reply),
        other: reply.headers.get('x-other'),
        status: reply.status,
      })),
    );
    expect(read).toEqual({
      body: 'BlobNotFound',
      modified: utc('2026-12-23T10:00Z'),
      other: null,
      status: 404,
    });
    expect(http.calls).toHaveLength(1);
  });

  it('can be a HEAD, answered with no body', async () => {
    const { call, pacers } = setUp();
    const http = fakeNetwork(status(200, { 'last-modified': 'Wed, 23 Dec 2026 15:41:00 GMT' }));
    const request = { ...REQUEST, method: 'HEAD' } as const;
    expect(await fetchFrom(pacers.eiaFiles, call, request, lastModifiedMs)).toBe(
      utc('2026-12-23T15:41Z'),
    );
    expect(http.calls[0]?.request.method).toBe('HEAD');
  });

  it('gives back the connection when the reader leaves the body', async () => {
    const { call, pacers } = setUp();
    const cancel = vi.fn();
    const body = new ReadableStream({
      pull: (controller) => controller.enqueue(new Uint8Array(1_000)),
      cancel,
    });
    fakeNetwork(() => new Response(body));
    await fetchFrom(pacers.nyiso, call, REQUEST, () => 'not needed');
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('holds its slot until the reader is done', async () => {
    const { call, pacers } = setUp();
    const http = fakeNetwork(() => csv('a')());
    const held = Array.from({ length: 4 }, () => Promise.withResolvers<void>());
    const reads = held.map(({ promise }) => fetchFrom(pacers.nyiso, call, REQUEST, () => promise));
    await vi.advanceTimersByTimeAsync(0);
    expect(http.calls).toHaveLength(3);
    held[0]?.resolve();
    await reads[0];
    await vi.advanceTimersByTimeAsync(0);
    expect(http.calls).toHaveLength(4);
    for (const { resolve } of held) resolve();
    await Promise.all(reads);
  });
});

describe('the size of a reply', () => {
  const MB = 1_000_000;

  /** A body of so many pieces of 1 MB, which come as they are asked for. */
  function pieces(count: number) {
    const sent = { count: 0, isCancelled: false };
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent.count === count) return controller.close();
        sent.count++;
        controller.enqueue(new Uint8Array(MB).fill(65));
      },
      cancel: () => {
        sent.isCancelled = true;
      },
    });
    return { answer: () => new Response(body, { headers: { 'content-type': 'text/csv' } }), sent };
  }
  const length = async (reply: Response) => (await reply.bytes()).length;

  it('can be 32 MB', async () => {
    const { call, pacers } = setUp();
    fakeNetwork(pieces(32).answer);
    expect(await fetchFrom(pacers.nyiso, call, REQUEST, length)).toBe(32 * MB);
  });

  it('ends the reading past 32 MB, and the file is not asked for again', async () => {
    const { call, pacers } = setUp();
    const { answer, sent } = pieces(100);
    const http = fakeNetwork(answer);
    const failed = rejection(fetchFrom(pacers.nyiso, call, REQUEST, length));
    await finish();
    expect(await failed).toMatchObject({
      code: JsonRpcErrorCode.SerializationError,
      data: { reason: 'unexpected_reply', report: 'Zonal prices' },
      message: 'Zonal prices: the reply is over 32 MB.',
    });
    expect(sent.count).toBeLessThan(40);
    expect(sent.isCancelled).toBe(true);
    expect(http.calls).toHaveLength(1);
  });

  it('is the one the request names, for a file that is read as it comes', async () => {
    const { call, pacers } = setUp();
    fakeNetwork(pieces(40).answer, pieces(41).answer);
    const request = { ...REQUEST, maxBytes: 40 * MB };
    expect(await fetchFrom(pacers.nyiso, call, request, length)).toBe(40 * MB);
    const failed = rejection(fetchFrom(pacers.nyiso, call, request, length));
    await finish();
    expect(await failed).toMatchObject({ message: 'Zonal prices: the reply is over 40 MB.' });
  });

  it('leaves the status, the headers, and a missing body as they were', async () => {
    const { call, pacers } = setUp();
    fakeNetwork(status(206, { 'last-modified': 'Wed, 23 Dec 2026 11:00:00 GMT' }, 'part'));
    const read = await fetchFrom(pacers.nyiso, call, REQUEST, async (reply) => [
      reply.status,
      lastModifiedMs(reply),
      await reply.text(),
    ]);
    expect(read).toEqual([206, utc('2026-12-23T11:00:00Z'), 'part']);
  });
});

describe('a request that fails and may be sent again', () => {
  it.each([408, 500, 502, 503, 504])('is retried after status %i', async (code) => {
    const { call, pacers } = setUp();
    const http = fakeNetwork(status(code), status(code), csv('a,1'));
    const read = fetchFrom(pacers.nyiso, call, REQUEST, text);
    await finish();
    expect(await read).toBe('a,1');
    expect(http.calls).toHaveLength(3);
  });

  it('is given up after three tries', async () => {
    const { call, pacers } = setUp();
    const http = fakeNetwork(status(503));
    const failure = rejection(fetchFrom(pacers.nyiso, call, REQUEST, text));
    await vi.advanceTimersByTimeAsync(10_000);
    const error = await failure;
    expect(http.calls).toHaveLength(3);
    expect(error).toMatchObject({
      code: JsonRpcErrorCode.ServiceUnavailable,
      data: { reason: 'source_failed', report: 'Zonal prices', status: 503 },
      message: expect.stringContaining('Zonal prices: the source answered with status 503.'),
    });
    expect(failedRead(error, call)).toEqual({ reason: 'upstream_unavailable' });
  });

  it('is retried after a dropped connection', async () => {
    const { call, pacers } = setUp();
    const http = fakeNetwork(dropped, csv('a,1'));
    const read = fetchFrom(pacers.ercot, call, REQUEST, text);
    await finish();
    expect(await read).toBe('a,1');
    expect(http.calls).toHaveLength(2);
  });

  it('is read again from the start when the body breaks off', async () => {
    const { call, pacers } = setUp();
    const broken = () => {
      const chunks = [new TextEncoder().encode('a,1\nb,')];
      return new Response(
        new ReadableStream({
          pull(controller) {
            const chunk = chunks.shift();
            if (chunk) controller.enqueue(chunk);
            else controller.error(new TypeError('terminated'));
          },
        }),
      );
    };
    const http = fakeNetwork(broken, csv('a,1\nb,2'));
    const read = fetchFrom(pacers.spp, call, REQUEST, text);
    await finish();
    expect(await read).toBe('a,1\nb,2');
    expect(http.calls).toHaveLength(2);
  });

  it('is read again when the file breaks off before its end', async () => {
    const { call, pacers } = setUp();
    const logged = vi.spyOn(logger, 'error');
    const http = fakeNetwork(csv('Name,LMP\nWEST,2'), csv('Name,LMP\nWEST,21.4\n'));
    const read = fetchFrom(pacers.spp, call, REQUEST, async (reply) => {
      const file = await reply.text();
      checkLastBreak(file, REQUEST.report);
      return file;
    });
    await finish();
    expect(await read).toBe('Name,LMP\nWEST,21.4\n');
    expect(http.calls).toHaveLength(2);
    expect(logged).not.toHaveBeenCalled();
  });

  it('is given up when the file breaks off three times', async () => {
    const { call, pacers } = setUp();
    const http = fakeNetwork(csv('Name,LMP\nWEST'));
    const failure = rejection(
      fetchFrom(pacers.spp, call, REQUEST, async (reply) =>
        splitRow((await reply.text()).split('\n')[1] ?? '', ['Name', 'LMP'], REQUEST.report),
      ),
    );
    await vi.advanceTimersByTimeAsync(10_000);
    const error = await failure;
    expect(http.calls).toHaveLength(3);
    expect(error).toMatchObject({
      code: JsonRpcErrorCode.SerializationError,
      data: { reason: 'cut_short', report: 'Zonal prices' },
      message: expect.stringContaining('Zonal prices: the file breaks off before its end.'),
    });
    expect(failedRead(error, call)).toEqual({ reason: 'upstream_unavailable' });
  });

  it.each([
    [1_000, 20_000],
    [15_000, 30_000],
  ])('is cut off when it usually takes %i ms and has taken %i', async (costMs, cutMs) => {
    const { call, pacers } = setUp();
    const http = fakeNetwork(silence);
    const failure = rejection(fetchFrom(pacers.nyiso, call, { ...REQUEST, costMs }, text));
    await vi.advanceTimersByTimeAsync(cutMs - 1);
    expect(http.calls[0]?.request.signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(http.calls[0]?.request.signal.aborted).toBe(true);
    await finish();
    expect(await failure).toMatchObject({
      message: expect.stringContaining('Zonal prices: the source did not answer.'),
    });
  });

  it('is sent again after it was cut off', async () => {
    const { call, pacers } = setUp();
    fakeNetwork(silence, csv('late'));
    const read = fetchFrom(pacers.nyiso, call, REQUEST, text);
    await vi.advanceTimersByTimeAsync(20_500);
    expect(await read).toBe('late');
  });

  it('waits as long as the source asks, if that is no more than 5 seconds', async () => {
    const { call, pacers } = setUp();
    const http = fakeNetwork(status(503, { 'retry-after': '4' }), csv('a,1'));
    const read = fetchFrom(pacers.nyiso, call, REQUEST, text);
    await vi.advanceTimersByTimeAsync(3_999);
    expect(http.calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(await read).toBe('a,1');
  });

  it('is not sent again when the source asks for a longer wait, and says how long', async () => {
    const { call, pacers } = setUp();
    const http = fakeNetwork(status(503, { 'retry-after': '120' }));
    const failure = rejection(fetchFrom(pacers.nyiso, call, REQUEST, text));
    await finish();
    expect(http.calls).toHaveLength(1);
    expect(failedRead(await failure, startCall().call)).toEqual({
      reason: 'upstream_unavailable',
      retryAfterSec: 120,
    });
  });

  it('is not sent again with less time left than it takes', async () => {
    const { call, pacers } = setUp();
    await vi.advanceTimersByTimeAsync(41_500);
    const http = fakeNetwork(async () => {
      await new Promise((resolve) => setTimeout(resolve, 1_000));
      return status(503)();
    });
    // 3.5 s are left for the first try and 2.5 s after it.
    const failure = rejection(fetchFrom(pacers.nyiso, call, { ...REQUEST, costMs: 3_000 }, text));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(failedRead(await failure, call)).toEqual({ reason: 'upstream_unavailable' });
    expect(http.calls).toHaveLength(1);
  });

  it('blames the source, not the queue, when a retry finds no slot in time', async () => {
    const { call, pacers } = setUp();
    await vi.advanceTimersByTimeAsync(33_000);
    const http = fakeNetwork(status(503));
    // 12 s are left. OASIS takes its next request in 5 s, and this one needs 10.
    const failure = rejection(
      fetchFrom(pacers.caisoOasis, call, { ...REQUEST, costMs: 10_000 }, text),
    );
    await vi.advanceTimersByTimeAsync(1_000);
    const error = await failure;
    expect(error).toMatchObject({
      data: { reason: 'source_failed', status: 503 },
      message: 'Zonal prices: the source answered with status 503.',
    });
    expect(failedRead(error, call)).toEqual({ reason: 'upstream_unavailable', retryAfterSec: 5 });
    expect(http.calls).toHaveLength(1);
  });

  it('tells the scope of each failure, and that it is over', async () => {
    const { call, pacers } = setUp();
    fakeNetwork(status(502), dropped, csv('a,1'));
    const noteFailure = vi.fn<NonNullable<ReadScope['noteFailure']>>();
    const read = fetchFrom(pacers.nyiso, { ...call, noteFailure }, REQUEST, text);
    await finish();
    await read;
    expect(noteFailure.mock.calls.map(([error]) => error?.message)).toEqual([
      'Zonal prices: the source answered with status 502.',
      'Zonal prices: the source did not answer.',
      undefined,
    ]);
  });

  it('says nothing about failures when there was none', async () => {
    const { call, pacers } = setUp();
    fakeNetwork(csv('a,1'));
    const noteFailure = vi.fn();
    await fetchFrom(pacers.nyiso, { ...call, noteFailure }, REQUEST, text);
    expect(noteFailure).not.toHaveBeenCalled();
  });
});

describe('a request that fails for good', () => {
  it.each([400, 401, 403, 404, 410, 501])('is not retried after status %i', async (code) => {
    const { call, pacers } = setUp();
    const http = fakeNetwork(status(code));
    const failure = rejection(fetchFrom(pacers.nyiso, call, REQUEST, text));
    await vi.advanceTimersByTimeAsync(10_000);
    const error = await failure;
    expect(http.calls).toHaveLength(1);
    expect(error).toMatchObject({ data: { reason: 'source_failed', retryable: false } });
    expect(failedRead(error, call)).toEqual({ reason: 'upstream_unavailable' });
  });

  it.each(['text/html', 'Text/HTML; charset=utf-8'])('got a %s page', async (type) => {
    const { call, pacers } = setUp();
    const http = fakeNetwork(status(200, { 'content-type': type }, '<!doctype html>'));
    const failure = rejection(fetchFrom(pacers.eiaFiles, call, REQUEST, text));
    await vi.advanceTimersByTimeAsync(10_000);
    const error = await failure;
    expect(http.calls).toHaveLength(1);
    expect(error).toMatchObject({
      code: JsonRpcErrorCode.SerializationError,
      data: { reason: 'unexpected_reply', report: 'Zonal prices' },
    });
    expect(failedRead(error, call)).toEqual({ reason: 'upstream_unavailable' });

    const page = { ...REQUEST, acceptsHtml: true };
    expect(await fetchFrom(pacers.eiaFiles, call, page, text)).toBe('<!doctype html>');
  });

  it('got a reply that the reader does not recognize', async () => {
    const { call, pacers } = setUp();
    const http = fakeNetwork(csv('Moved,Permanently'));
    const strange = serializationError('Zonal prices: the header lacks Name.');
    const failure = rejection(
      fetchFrom(pacers.nyiso, call, REQUEST, () => {
        throw strange;
      }),
    );
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await failure).toBe(strange);
    expect(http.calls).toHaveLength(1);
    expect(failedRead(strange, call)).toEqual({ reason: 'upstream_unavailable' });
  });

  it('met a bug in the reader, which is nobody else’s failure', async () => {
    const { call, pacers } = setUp();
    const http = fakeNetwork(csv('a'));
    const bug = new TypeError("Cannot read properties of undefined (reading 'price')");
    const failure = rejection(
      fetchFrom(pacers.nyiso, call, REQUEST, () => {
        throw bug;
      }),
    );
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await failure).toBe(bug);
    expect(http.calls).toHaveLength(1);
    expect(() => failedRead(bug, call)).toThrow(bug);
  });
});

describe('a rate limit', () => {
  it.each([
    ['no wait named', {}, 60],
    ['a short wait', { 'retry-after': '5' }, 60],
    ['a wait in seconds', { 'retry-after': '120' }, 120],
    ['a wait until a time', { 'retry-after': 'Wed, 23 Dec 2026 12:03:00 GMT' }, 180],
    ['a day', { 'retry-after': '86400' }, 600],
  ] as [string, Record<string, string>, number][])(
    'with %s is not retried and gives the time to come back',
    async (_, headers, retryAfterSec) => {
      const { call, pacers } = setUp();
      const http = fakeNetwork(status(429, headers));
      const failure = rejection(fetchFrom(pacers.nyiso, call, REQUEST, text));
      await vi.advanceTimersByTimeAsync(10_000);
      const error = await failure;
      expect(http.calls).toHaveLength(1);
      expect(error).toMatchObject({
        code: JsonRpcErrorCode.RateLimited,
        data: { reason: 'rate_limited' },
        message: 'Zonal prices: the source is limiting requests.',
      });
      expect(failedRead(error, call)).toEqual({ reason: 'upstream_unavailable', retryAfterSec });
    },
  );

  it('keeps the next request from being sent', async () => {
    const { call, pacers } = setUp();
    const http = fakeNetwork(status(429));
    await rejection(fetchFrom(pacers.nyiso, call, REQUEST, text));
    await vi.advanceTimersByTimeAsync(10_000);
    const refused = await rejection(fetchFrom(pacers.nyiso, call, REQUEST, text));
    expect(failedRead(refused, call)).toEqual({ reason: 'time_budget', retryAfterSec: 50 });
    expect(http.calls).toHaveLength(1);
  });

  it('includes a connection that CAISO drops soon after one', async () => {
    const { pacers } = setUp();
    const http = fakeNetwork(status(429), dropped);
    await rejection(fetchFrom(pacers.caisoOasis, startCall().call, REQUEST, text));
    await vi.advanceTimersByTimeAsync(180_000);
    const { call } = startCall();
    const error = await rejection(fetchFrom(pacers.caisoOasis, call, REQUEST, text));
    expect(failedRead(error, call)).toEqual({ reason: 'upstream_unavailable', retryAfterSec: 360 });
    expect(http.calls).toHaveLength(2);
  });
});

describe('a call that ends first', () => {
  it('does not start a request it has no time for', async () => {
    const { call, pacers } = setUp();
    const http = fakeNetwork(csv('a'));
    await vi.advanceTimersByTimeAsync(44_001);
    const error = await rejection(fetchFrom(pacers.nyiso, call, REQUEST, text));
    expect(http.calls).toHaveLength(0);
    expect(error).toMatchObject({ data: { reason: 'out_of_time' } });
    expect(failedRead(error, call)).toEqual({ reason: 'time_budget' });
  });

  it('starts one it has exactly the time for', async () => {
    const { call, pacers } = setUp();
    fakeNetwork(csv('a'));
    await vi.advanceTimersByTimeAsync(44_000);
    expect(await fetchFrom(pacers.nyiso, call, REQUEST, text)).toBe('a');
  });

  it('runs out of time while the source is only slow', async () => {
    const { call, pacers } = setUp();
    await vi.advanceTimersByTimeAsync(40_000);
    const http = fakeNetwork(silence);
    const failure = rejection(fetchFrom(pacers.nyiso, call, REQUEST, text));
    await vi.advanceTimersByTimeAsync(5_000);
    expect(failedRead(await failure, call)).toEqual({ reason: 'time_budget' });
    expect(http.calls[0]?.request.signal.aborted).toBe(true);
  });

  it('runs out of time after the source failed, and says that instead', async () => {
    const { call, pacers } = setUp();
    await vi.advanceTimersByTimeAsync(40_000);
    fakeNetwork(status(503), silence);
    const failure = rejection(fetchFrom(pacers.nyiso, call, REQUEST, text));
    await vi.advanceTimersByTimeAsync(5_000);
    const error = await failure;
    expect(error).toMatchObject({ data: { reason: 'source_failed', status: 503 } });
    expect(failedRead(error, call)).toEqual({ reason: 'upstream_unavailable' });
  });

  it('runs out of time while it waits to try again', async () => {
    const { call, pacers } = setUp();
    await vi.advanceTimersByTimeAsync(42_000);
    fakeNetwork(status(503, { 'retry-after': '4' }));
    const failure = rejection(fetchFrom(pacers.nyiso, call, REQUEST, text));
    await vi.advanceTimersByTimeAsync(3_000);
    expect(failedRead(await failure, call)).toEqual({
      reason: 'upstream_unavailable',
      retryAfterSec: 4,
    });
  });

  it.each([
    ['during a request', [silence]],
    // The first retry comes after 500 ms.
    ['between two tries', [status(503), silence]],
  ])('is left by its caller %s, which is no gap', async (_, answers) => {
    const { call, leave, pacers } = setUp();
    const http = fakeNetwork(...answers);
    const failure = rejection(fetchFrom(pacers.nyiso, call, REQUEST, text));
    await vi.advanceTimersByTimeAsync(100);
    leave();
    const error = await failure;
    expect(() => failedRead(error, call)).toThrow();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(http.calls).toHaveLength(1);
  });
});

describe('a key in a request', () => {
  const KEY = 'SECRET-eia-key';
  const request: SourceRequest = {
    costMs: 1_000,
    omitErrorBody: true,
    report: 'EIA API region-data',
    url: `https://api.eia.gov/v2/electricity/rto/region-data/data?api_key=${KEY}&length=5000`,
  };

  /** All that an error and its causes say. */
  function everythingIn(error: unknown): string {
    const said: unknown[] = [];
    for (let at = error; at instanceof Error; at = at.cause) {
      said.push(at.message, at.stack, at instanceof McpError ? at.data : undefined);
    }
    return JSON.stringify(said);
  }

  it.each([
    ['a refusal that repeats it', status(403, {}, `{"request":{"params":{"api_key":"${KEY}"}}}`)],
    ['a failure that repeats it', status(500, {}, `api_key=${KEY}`)],
    ['a dropped connection', dropped],
    ['a silent server', silence],
  ])('reaches no error and no log after %s', async (_, answer) => {
    const { call, pacers } = setUp();
    const logged = (['debug', 'info', 'warning', 'error'] as const).map((level) =>
      vi.spyOn(logger, level),
    );
    fakeNetwork(answer);
    const failure = rejection(fetchFrom(pacers.eiaApi, call, request, text));
    await finish();
    expect(everythingIn(await failure)).not.toContain(KEY);
    const lines = logged.flatMap((level) => level.mock.calls);
    expect(lines.length).toBeGreaterThan(0);
    expect(JSON.stringify(lines)).not.toContain(KEY);
  });
});

describe('fetchRange', () => {
  const BYTES = Uint8Array.from({ length: 100 }, (_, index) => index);
  const request: RangeRequest = {
    ...REQUEST,
    range: { startByte: 100, lengthBytes: 100 },
    report: 'Daily LMP',
  };

  const part =
    (range: string, bytes = BYTES, headers: Record<string, string> = {}) =>
    () =>
      new Response(bytes, { status: 206, headers: { 'content-range': range, ...headers } });

  it('asks for the bytes and gives them with the size and date of the file', async () => {
    const { call, pacers } = setUp();
    const http = fakeNetwork(
      part('bytes 100-199/5000', BYTES, { 'last-modified': 'Wed, 23 Dec 2026 10:00:00 GMT' }),
    );
    expect(await fetchRange(pacers.spp, call, { ...request, totalBytes: 5_000 })).toEqual({
      bytes: BYTES,
      lastModifiedMs: utc('2026-12-23T10:00Z'),
      totalBytes: 5_000,
    });
    const headers = http.calls[0]?.request.headers;
    expect(headers?.get('range')).toBe('bytes=100-199');
    expect(headers?.get('accept-encoding')).toBe('identity');
  });

  it('takes a shorter part at the end of the file', async () => {
    const { call, pacers } = setUp();
    fakeNetwork(part('bytes 100-149/150', BYTES.slice(0, 50)));
    expect(await fetchRange(pacers.spp, call, request)).toEqual({
      bytes: BYTES.slice(0, 50),
      totalBytes: 150,
    });
  });

  it('does not ask for a part of more than 32 MB', async () => {
    const { call, pacers } = setUp();
    const http = fakeNetwork(csv('a,1'));
    const range = { startByte: 0, lengthBytes: 32_000_001 };
    const failed = rejection((async () => fetchRange(pacers.spp, call, { ...REQUEST, range }))());
    await finish();
    expect(await failed).toMatchObject({ data: { reason: 'unexpected_reply' } });
    expect(http.calls).toHaveLength(0);
  });

  it('is undefined for a status the caller expects', async () => {
    const { call, pacers } = setUp();
    fakeNetwork(status(404), status(416, { 'content-range': 'bytes */90' }));
    const expecting = { ...request, expect: [404, 416] };
    expect(await fetchRange(pacers.spp, call, expecting)).toBeUndefined();
    expect(await fetchRange(pacers.spp, call, expecting)).toBeUndefined();
  });

  it.each([
    ['the whole file', status(200, {}, 'Interval,LMP'), 'got status 200'],
    ['another range', part('bytes 0-99/5000'), 'got status 206'],
    ['a range it does not name', () => new Response(BYTES, { status: 206 }), 'got status 206'],
    ['a file of another size', part('bytes 100-199/6000'), 'from 5000 to 6000 bytes'],
    ['fewer bytes than it names', part('bytes 100-199/5000', BYTES.slice(1)), '99 bytes'],
  ])('refuses %s, and does not ask again', async (_, answer, detail) => {
    const { call, pacers } = setUp();
    const http = fakeNetwork(answer);
    const failure = rejection(fetchRange(pacers.spp, call, { ...request, totalBytes: 5_000 }));
    await vi.advanceTimersByTimeAsync(10_000);
    const error = await failure;
    expect(error).toMatchObject({
      data: { reason: 'unexpected_reply', report: 'Daily LMP' },
      message: expect.stringContaining(detail),
    });
    expect(failedRead(error, call)).toEqual({ reason: 'upstream_unavailable' });
    expect(http.calls).toHaveLength(1);
  });
});

describe('failedRead', () => {
  it('throws again what neither the clock nor the source caused', () => {
    stopClock('2026-12-23T12:00:00Z');
    const { call } = startCall();
    for (const error of [internalError('bad query'), new RangeError('bug'), undefined, 'text']) {
      let thrown: unknown = 'nothing';
      try {
        failedRead(error, call);
      } catch (again) {
        thrown = again;
      }
      expect(thrown).toBe(error);
    }
  });

  it('throws even a source’s failure once the caller has left', () => {
    stopClock('2026-12-23T12:00:00Z');
    const { call, leave } = startCall();
    leave();
    const error = unexpectedReply('Zonal prices', 'empty');
    expect(() => failedRead(error, call)).toThrow(error);
  });

  it('takes a time limit for the source’s failure until the call itself is out of time', () => {
    stopClock('2026-12-23T12:00:00Z');
    const { call } = startCall();
    const late = new DOMException('The read took too long.', 'TimeoutError');
    expect(failedRead(late, call)).toEqual({ reason: 'upstream_unavailable' });
    expect(failedRead(outOfTime(), call)).toEqual({ reason: 'time_budget' });
    vi.advanceTimersByTime(45_000);
    expect(failedRead(late, call)).toEqual({ reason: 'time_budget' });
  });
});

describe('lastModifiedMs', () => {
  it.each([
    ['Mon, 02 Nov 2026 03:57:12 GMT', Date.UTC(2026, 10, 2, 3, 57, 12)],
    ['yesterday', undefined],
    ['', undefined],
  ])('%j', (stated, ms) => {
    expect(lastModifiedMs(new Response(null, { headers: { 'last-modified': stated } }))).toBe(ms);
  });

  it('is absent when the source does not say', () => {
    expect(lastModifiedMs(new Response(null))).toBeUndefined();
  });
});

describe('a body that stops coming', () => {
  /** Reads the reply's text, and gives up on it after 5 seconds of silence. */
  const brisk = ({ body }: Response): Promise<string> =>
    new Response(body && withoutStalls(body, { report: REQUEST.report, stallMs: 5_000 })).text();

  it('is given up after 5 seconds, and asked for again', async () => {
    const { call, pacers } = setUp();
    const cancelled = vi.fn();
    const hangs = () =>
      new Response(
        new ReadableStream<Uint8Array>({
          start: (controller) => controller.enqueue(new TextEncoder().encode('a,')),
          cancel: cancelled,
        }),
      );
    const http = fakeNetwork(hangs, csv('a,1'));
    const read = fetchFrom(pacers.nyiso, call, REQUEST, brisk);
    await vi.advanceTimersByTimeAsync(4_999);
    expect(cancelled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(cancelled).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(500);
    expect(await read).toBe('a,1');
    expect(http.calls).toHaveLength(2);
  });

  it('is the source’s failure when it does so every time', async () => {
    const { call, pacers } = setUp();
    fakeNetwork(stalled('a,'));
    const failure = rejection(fetchFrom(pacers.nyiso, call, REQUEST, brisk));
    await finish();
    const error = await failure;
    expect(error).toMatchObject({ data: { reason: 'source_failed', report: 'Zonal prices' } });
    expect(failedRead(error, call)).toEqual({ reason: 'upstream_unavailable' });
  });

  it('is waited for while no pause is that long, and while nobody reads it', async () => {
    const { call, pacers } = setUp();
    const pieces = ['a', ',', '1', '\n'];
    fakeNetwork(
      () =>
        new Response(
          new ReadableStream<Uint8Array>({
            async pull(controller) {
              await new Promise((resolve) => setTimeout(resolve, 4_000));
              const piece = pieces.shift();
              if (piece === undefined) controller.close();
              else controller.enqueue(new TextEncoder().encode(piece));
            },
          }),
        ),
    );
    const slow = fetchFrom(pacers.nyiso, call, { ...REQUEST, costMs: 20_000 }, async (reply) => {
      const { body } = reply;
      if (!body) throw new Error('No body');
      const own = withoutStalls(body, { report: REQUEST.report, stallMs: 5_000 });
      await new Promise((resolve) => setTimeout(resolve, 10_000));
      return new Response(own).text();
    });
    await finish();
    expect(await slow).toBe('a,1\n');
  });

  it('is left at once by a caller who leaves, which is no gap', async () => {
    const { call, leave, pacers } = setUp();
    const http = fakeNetwork(stalled('a,'));
    const failure = rejection(fetchFrom(pacers.nyiso, call, REQUEST, brisk));
    await vi.advanceTimersByTimeAsync(1_000);
    leave();
    const error = await failure;
    expect(() => failedRead(error, call)).toThrow();
    await finish();
    expect(http.calls).toHaveLength(1);
  });
});
