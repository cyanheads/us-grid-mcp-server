/**
 * @fileoverview The cache's one shared read: who starts it, who waits, who may end it, and what is
 * kept afterwards, for how long and in how much memory. Then a series of reads, oldest first.
 * @module tests/services/net/unit-cache
 */

import {
  internalError,
  notFound,
  rateLimited,
  serviceUnavailable,
} from '@cyanheads/mcp-ts-core/errors';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import type { CallScope } from '@/services/grid/types.js';
import { failedRead, outOfTime, type ReadScope } from '@/services/net/fetch.js';
import { createPacers } from '@/services/net/pacers.js';
import {
  CacheBudget,
  type CacheUnit,
  type Held,
  readCached,
  readUnits,
  UnitCache,
} from '@/services/net/unit-cache.js';
import { restoreClockAfterEach, startCall, stopClock } from '../../helpers/clock.js';
import { csv, fakeNetwork, rejection, status } from '../../helpers/upstream.js';

restoreClockAfterEach();

const START = '2026-12-23T12:00:00Z';
const MB = 1_000_000;

/** A load that a test finishes by hand, and a record of how it was called. */
function heldLoad<T>() {
  const reads: { fail: (error: unknown) => void; finish: (value: T) => void; scope: ReadScope }[] =
    [];
  const given: (Held<T> | undefined)[] = [];
  const load: CacheUnit<T>['load'] = (scope, held) => {
    const { promise, reject, resolve } = Promise.withResolvers<T>();
    reads.push({ scope, finish: resolve, fail: reject });
    given.push(held);
    return promise;
  };
  return { given, load, reads };
}

const unitOf = <T>(load: CacheUnit<T>['load'], values: Partial<CacheUnit<T>> = {}) => ({
  bytes: () => 100,
  costMs: 1_000,
  key: 'NYISO:real_time:2026-12-22',
  load,
  ttlMs: 60_000,
  ...values,
});

const settle = () => vi.advanceTimersByTimeAsync(0);

const refusal = (retryAfter: number) =>
  rateLimited('No nyiso request slot is open.', { reason: 'pacer_shed', retryAfter });

describe('a shared read', () => {
  it('serves every caller who asks while it runs, and those who come after', async () => {
    stopClock(START);
    const cache = new UnitCache<string>(new CacheBudget(MB));
    const { load, reads } = heldLoad<string>();
    const waiting = Array.from({ length: 3 }, () => cache.read(startCall().call, unitOf(load)));
    await settle();
    expect(reads).toHaveLength(1);
    reads[0]?.finish('rows');
    expect(await Promise.all(waiting)).toEqual(['rows', 'rows', 'rows']);
    expect(await cache.read(startCall().call, unitOf(load))).toBe('rows');
    expect(reads).toHaveLength(1);
  });

  it('keeps one read per key', async () => {
    stopClock(START);
    const cache = new UnitCache<string>(new CacheBudget(MB));
    const read = (key: string) =>
      cache.read(
        startCall().call,
        unitOf(async () => `rows of ${key}`, { key }),
      );
    expect(await Promise.all([read('a'), read('b')])).toEqual(['rows of a', 'rows of b']);
  });

  it('goes on when the caller who began it leaves early', async () => {
    stopClock(START);
    const cache = new UnitCache<string>(new CacheBudget(MB));
    const { load, reads } = heldLoad<string>();
    const first = startCall();
    const early = rejection(cache.read(first.call, unitOf(load)));
    const patient = cache.read(startCall().call, unitOf(load));
    await settle();
    const reason = new Error('client disconnected');
    first.leave(reason);
    expect(await early).toBe(reason);
    expect(reads[0]?.scope.signal.aborted).toBe(false);
    reads[0]?.finish('rows');
    expect(await patient).toBe('rows');
  });

  it('ends when the last caller leaves, and the next one starts afresh', async () => {
    stopClock(START);
    const cache = new UnitCache<string>(new CacheBudget(MB));
    const { load, reads } = heldLoad<string>();
    const calls = [startCall(), startCall()];
    const failures = calls.map(({ call }) => rejection(cache.read(call, unitOf(load))));
    await settle();
    calls[0]?.leave();
    await settle();
    expect(reads[0]?.scope.signal.aborted).toBe(false);
    calls[1]?.leave();
    await Promise.all(failures);
    expect(reads[0]?.scope.signal.aborted).toBe(true);

    // The abandoned read may still finish. What it brings belongs to nobody.
    reads[0]?.finish('abandoned');
    await settle();
    const next = cache.read(startCall().call, unitOf(load));
    await settle();
    expect(reads).toHaveLength(2);
    reads[1]?.finish('rows');
    expect(await next).toBe('rows');
    expect(await cache.read(startCall().call, unitOf(load))).toBe('rows');
  });

  it('has as long as its most patient caller, and no longer than 45 seconds', async () => {
    stopClock(START);
    const cache = new UnitCache<string>(new CacheBudget(MB));
    const { load, reads } = heldLoad<string>();
    const begun = startCall().call;
    await vi.advanceTimersByTimeAsync(20_000);
    const first = rejection(cache.read(begun, unitOf(load)));
    await settle();
    expect(reads[0]?.scope.remainingMs()).toBe(25_000);
    await vi.advanceTimersByTimeAsync(5_000);
    const second = rejection(cache.read(startCall().call, unitOf(load)));
    await settle();
    // The new caller could wait 45 s, and the read has 40 s of its own 45 left.
    expect(reads[0]?.scope.remainingMs()).toBe(40_000);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(failedRead(await first, begun)).toEqual({ reason: 'time_budget' });
    expect(reads[0]?.scope.signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(reads[0]?.scope.signal.reason).toMatchObject({ name: 'TimeoutError' });
    reads[0]?.fail(reads[0].scope.signal.reason);
    expect(await second).toMatchObject({ message: 'The read took too long.' });
  });

  it('tells a caller whose time ends between tries what the source did', async () => {
    stopClock(START);
    const cache = new UnitCache<string>(new CacheBudget(MB));
    const { load, reads } = heldLoad<string>();
    const { call } = startCall();
    const failure = rejection(cache.read(call, unitOf(load)));
    await settle();
    const answered = serviceUnavailable('answered with status 503', { status: 503 });
    reads[0]?.scope.noteFailure?.(answered);
    await vi.advanceTimersByTimeAsync(45_000);
    expect(await failure).toBe(answered);
    expect(failedRead(answered, call)).toEqual({ reason: 'upstream_unavailable' });
  });

  it('gives a caller who left the reason for leaving, whatever the source did', async () => {
    stopClock(START);
    const cache = new UnitCache<string>(new CacheBudget(MB));
    const { load, reads } = heldLoad<string>();
    const { call, leave } = startCall();
    const failure = rejection(cache.read(call, unitOf(load)));
    await settle();
    reads[0]?.scope.noteFailure?.(serviceUnavailable('answered with status 503'));
    const reason = new Error('client disconnected');
    leave(reason);
    expect(await failure).toBe(reason);
  });

  it('is not begun without the time it takes, though one under way may be joined', async () => {
    stopClock(START);
    const cache = new UnitCache<string>(new CacheBudget(MB));
    const { load, reads } = heldLoad<string>();
    const hurried = startCall().call;
    await vi.advanceTimersByTimeAsync(44_500);
    expect(await rejection(cache.read(hurried, unitOf(load)))).toMatchObject({
      data: { reason: 'out_of_time' },
    });
    expect(reads).toHaveLength(0);

    const patient = cache.read(startCall().call, unitOf(load));
    const joined = cache.read(hurried, unitOf(load));
    await settle();
    reads[0]?.finish('rows');
    expect(await Promise.all([patient, joined])).toEqual(['rows', 'rows']);
  });
});

describe('a read that fails', () => {
  it('fails for everyone waiting, and is not kept', async () => {
    stopClock(START);
    const cache = new UnitCache<string>(new CacheBudget(MB));
    const { load, reads } = heldLoad<string>();
    const failures = [1, 2].map(() => rejection(cache.read(startCall().call, unitOf(load))));
    await settle();
    const error = serviceUnavailable('answered with status 503');
    reads[0]?.fail(error);
    expect(await Promise.all(failures)).toEqual([error, error]);

    const again = cache.read(startCall().call, unitOf(load));
    await settle();
    reads[1]?.finish('rows');
    expect(await again).toBe('rows');
  });

  it('for want of a slot binds only the call that began it', async () => {
    stopClock(START);
    const cache = new UnitCache<string>(new CacheBudget(MB));
    const { load, reads } = heldLoad<string>();
    const first = rejection(cache.read(startCall().call, unitOf(load)));
    const others = [1, 2].map(() => cache.read(startCall().call, unitOf(load)));
    await settle();
    const refused = refusal(7);
    reads[0]?.fail(refused);
    expect(await first).toBe(refused);
    await settle();
    // The two who joined share one read of their own.
    expect(reads).toHaveLength(2);
    reads[1]?.finish('rows');
    expect(await Promise.all(others)).toEqual(['rows', 'rows']);
  });
});

describe('what is kept', () => {
  it('is read again when its time is up, with the old value at hand', async () => {
    stopClock(START);
    const cache = new UnitCache<string>(new CacheBudget(MB));
    const { given, load, reads } = heldLoad<string>();
    const read = async (value: string) => {
      const result = cache.read(startCall().call, unitOf(load));
      await settle();
      reads.at(-1)?.finish(value);
      return result;
    };
    expect(await read('old')).toBe('old');
    await vi.advanceTimersByTimeAsync(59_999);
    expect(await read('unused')).toBe('old');
    await vi.advanceTimersByTimeAsync(1);
    expect(await read('new')).toBe('new');
    expect(given).toEqual([undefined, { isFresh: false, value: 'old' }]);
  });

  it('may set its own time by what it holds', async () => {
    stopClock(START);
    const cache = new UnitCache<string>(new CacheBudget(MB));
    const load = vi.fn(async () => 'preliminary');
    const unit = unitOf(load, {
      ttlMs: (value) => (value === 'preliminary' ? 5_000 : 60_000),
    });
    await cache.read(startCall().call, unit);
    await vi.advanceTimersByTimeAsync(4_999);
    await cache.read(startCall().call, unit);
    expect(load).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await cache.read(startCall().call, unit);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('is nothing when its time is zero, though those waiting share it', async () => {
    stopClock(START);
    const budget = new CacheBudget(MB);
    const cache = new UnitCache<string>(budget);
    const { load, reads } = heldLoad<string>();
    const waiting = [1, 2].map(() => cache.read(startCall().call, unitOf(load, { ttlMs: 0 })));
    await settle();
    reads[0]?.finish('now');
    expect(await Promise.all(waiting)).toEqual(['now', 'now']);
    expect(budget.heldBytes).toBe(0);
    const next = cache.read(startCall().call, unitOf(load, { ttlMs: 0 }));
    await settle();
    expect(reads).toHaveLength(2);
    reads[1]?.finish('later');
    expect(await next).toBe('later');
  });

  describe('when it lacks what a caller needs', () => {
    type Day = Readonly<Record<string, number>>;
    const wanting = (point: string, fetched: string[], values: Partial<CacheUnit<Day>> = {}) =>
      unitOf<Day>(
        async (_scope, held) => {
          fetched.push(point);
          return { ...held?.value, [point]: fetched.length };
        },
        { covers: (day) => point in day, ...values },
      );

    it('is read again and merged, and keeps the age of its oldest part', async () => {
      stopClock(START);
      const cache = new UnitCache<Day>(new CacheBudget(MB));
      const fetched: string[] = [];
      const read = (point: string) => cache.read(startCall().call, wanting(point, fetched));
      expect(await read('CAPITL')).toEqual({ CAPITL: 1 });
      await vi.advanceTimersByTimeAsync(40_000);
      expect(await read('WEST')).toEqual({ CAPITL: 1, WEST: 2 });
      expect(await read('CAPITL')).toEqual({ CAPITL: 1, WEST: 2 });
      // 60 s after CAPITL was read, and 20 s after WEST was.
      await vi.advanceTimersByTimeAsync(20_000);
      expect(await read('WEST')).toEqual({ CAPITL: 1, WEST: 3 });
      expect(fetched).toEqual(['CAPITL', 'WEST', 'WEST']);
    });

    it('is read again by a caller who joined a read of another part', async () => {
      stopClock(START);
      const cache = new UnitCache<Day>(new CacheBudget(MB));
      const fetched: string[] = [];
      const days = ['CAPITL', 'WEST', 'CAPITL'].map((point) =>
        cache.read(startCall().call, wanting(point, fetched)),
      );
      expect(await Promise.all(days)).toEqual([
        { CAPITL: 1 },
        { CAPITL: 1, WEST: 2 },
        { CAPITL: 1 },
      ]);
      expect(fetched).toEqual(['CAPITL', 'WEST']);
    });

    it('goes to the caller who read it, covered or not', async () => {
      stopClock(START);
      const cache = new UnitCache<Day>(new CacheBudget(MB));
      const load = vi.fn(async (): Promise<Day> => ({}));
      const unit = unitOf<Day>(load, { covers: (day) => 'NOWHERE' in day });
      expect(await cache.read(startCall().call, unit)).toEqual({});
      expect(load).toHaveBeenCalledTimes(1);
    });
  });
});

describe('the byte limit', () => {
  function setUp(maxBytes: number) {
    stopClock(START);
    const budget = new CacheBudget(maxBytes);
    const reads: string[] = [];
    const readFrom = (cache: UnitCache<number>) => (key: string, bytes: number) =>
      cache.read(
        startCall().call,
        unitOf(
          async () => {
            reads.push(key);
            return bytes;
          },
          { bytes: (value) => value, key },
        ),
      );
    return { budget, read: readFrom(new UnitCache<number>(budget)), readFrom, reads };
  }

  it('drops what was used longest ago', async () => {
    const { budget, read, reads } = setUp(100);
    await read('a', 40);
    await read('b', 40);
    await read('a', 40);
    await read('c', 40);
    expect(budget.heldBytes).toBe(80);
    await read('a', 40);
    await read('c', 40);
    expect(reads).toEqual(['a', 'b', 'c']);
    await read('b', 40);
    expect(reads).toEqual(['a', 'b', 'c', 'b']);
  });

  it('is filled exactly, and drops as many as one large value needs', async () => {
    const { budget, read, reads } = setUp(100);
    for (const key of ['a', 'b', 'c', 'd']) await read(key, 25);
    expect(budget.heldBytes).toBe(100);
    await read('e', 60);
    expect(budget.heldBytes).toBe(85);
    await read('d', 25);
    expect(reads).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('hands over a value larger than all of it without keeping it or dropping others', async () => {
    const { budget, read, reads } = setUp(100);
    await read('a', 40);
    expect(await read('huge', 101)).toBe(101);
    expect(budget.heldBytes).toBe(40);
    await read('a', 40);
    await read('huge', 101);
    expect(reads).toEqual(['a', 'huge', 'huge']);
  });

  it('is shared by caches, whose keys stay apart', async () => {
    const { budget, read, readFrom, reads } = setUp(100);
    const readOther = readFrom(new UnitCache<number>(budget));
    await read('a', 60);
    await readOther('a', 30);
    expect(budget.heldBytes).toBe(90);
    await readOther('b', 30);
    expect(budget.heldBytes).toBe(60);
    await readOther('a', 30);
    expect(reads).toEqual(['a', 'a', 'b']);
    await read('a', 60);
    expect(reads).toEqual(['a', 'a', 'b', 'a']);
  });

  it('counts a value that replaces another once', async () => {
    const { budget, read } = setUp(100);
    await read('a', 40);
    await vi.advanceTimersByTimeAsync(60_000);
    await read('a', 70);
    expect(budget.heldBytes).toBe(70);
    await vi.advanceTimersByTimeAsync(60_000);
    await read('a', 500);
    expect(budget.heldBytes).toBe(0);
  });
});

describe('readCached', () => {
  it('sends one request for a file and parses it once, until its time is up', async () => {
    stopClock(START);
    const pacers = createPacers();
    onTestFinished(() => pacers[Symbol.dispose]());
    const http = fakeNetwork(csv('one'), status(503), csv('two'));
    const cache = new UnitCache<string>(new CacheBudget(MB));
    const held: (string | undefined)[] = [];
    const read = (call: CallScope) =>
      readCached(
        call,
        cache,
        pacers.nyiso,
        {
          bytes: (text) => text.length,
          costMs: 1_000,
          key: 'nyiso-latest',
          report: 'Zonal prices',
          ttlMs: 60_000,
          url: 'https://mis.nyiso.com/public/realtime/realtime_zone_lbmp.csv',
        },
        (reply, old) => {
          held.push(old?.value);
          return reply.text();
        },
      );
    expect(await Promise.all([read(startCall().call), read(startCall().call)])).toEqual([
      'one',
      'one',
    ]);
    expect(await read(startCall().call)).toBe('one');
    expect(http.calls).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(60_000);
    const second = read(startCall().call);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await second).toBe('two');
    expect(http.calls).toHaveLength(3);
    expect(held).toEqual([undefined, 'one']);
  });
});

describe('readUnits', () => {
  const UNITS = ['12-01', '12-02', '12-03', '12-04', '12-05'];

  it('reads oldest first, so many at a time, and answers in order', async () => {
    stopClock(START);
    const started: string[] = [];
    let running = 0;
    let most = 0;
    const results = readUnits(startCall().call, UNITS, 2, async (unit) => {
      started.push(unit);
      most = Math.max(most, ++running);
      // The first unit is the slowest.
      await new Promise((resolve) => setTimeout(resolve, unit === '12-01' ? 5_000 : 1_000));
      running--;
      return `rows of ${unit}`;
    });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await results).toEqual(UNITS.map((unit) => ({ ok: true, value: `rows of ${unit}` })));
    expect(started).toEqual(UNITS);
    expect(most).toBe(2);
  });

  it('leaves a hole where the source failed, and reads on', async () => {
    stopClock(START);
    const results = await readUnits(startCall().call, UNITS.slice(0, 3), 1, async (unit) => {
      if (unit === '12-02') throw serviceUnavailable('503', { retryAfter: '120' });
      return unit;
    });
    expect(results).toEqual([
      { ok: true, value: '12-01' },
      { ok: false, failed: { reason: 'upstream_unavailable', retryAfterSec: 120 } },
      { ok: true, value: '12-03' },
    ]);
  });

  it('ends at the first unit that runs out of time, even past units already read', async () => {
    stopClock(START);
    const started: string[] = [];
    const results = readUnits(startCall().call, UNITS, 3, async (unit) => {
      started.push(unit);
      if (unit !== '12-02') return unit;
      await new Promise((resolve) => setTimeout(resolve, 1_000));
      throw refusal(30);
    });
    await vi.advanceTimersByTimeAsync(1_000);
    const stopped = { ok: false, failed: { reason: 'time_budget', retryAfterSec: 30 } };
    expect(await results).toEqual([
      { ok: true, value: '12-01' },
      stopped,
      stopped,
      stopped,
      stopped,
    ]);
    expect(started).toEqual(UNITS);
  });

  it('starts no unit after one that ran out of time, and stops at the earliest', async () => {
    stopClock(START);
    const started: string[] = [];
    const results = await readUnits(startCall().call, UNITS, 2, async (unit) => {
      started.push(unit);
      throw unit === '12-01' ? refusal(9) : outOfTime();
    });
    expect(results).toEqual(
      UNITS.map(() => ({ ok: false, failed: { reason: 'time_budget', retryAfterSec: 9 } })),
    );
    expect(started).toEqual(['12-01', '12-02']);
  });

  it.each([
    ['a mistake of this server', () => internalError('bad query')],
    ['an answer nobody classified', () => notFound('404')],
    ['a bug', () => new TypeError('undefined is not a function')],
  ])('throws %s and starts nothing more', async (_, create) => {
    stopClock(START);
    const error = create();
    const started: string[] = [];
    const failure = rejection(
      readUnits(startCall().call, UNITS, 2, async (unit) => {
        started.push(unit);
        if (unit === '12-01') throw error;
        await new Promise((resolve) => setTimeout(resolve, 1_000));
        return unit;
      }),
    );
    expect(await failure).toBe(error);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(started).toEqual(['12-01', '12-02']);
  });

  it('throws when the caller leaves', async () => {
    stopClock(START);
    const { call, leave } = startCall();
    const reason = new Error('client disconnected');
    const failure = rejection(
      readUnits(call, UNITS, 1, async () => {
        leave(reason);
        throw call.signal.reason;
      }),
    );
    expect(await failure).toBe(reason);
  });

  it('has nothing for no units', async () => {
    stopClock(START);
    expect(await readUnits(startCall().call, [], 3, async () => 1)).toEqual([]);
  });
});
