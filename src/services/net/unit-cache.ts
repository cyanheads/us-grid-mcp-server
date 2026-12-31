/**
 * @fileoverview What the sources sent, kept in memory: bounded by size, dropped by age, and read
 * once however many callers want the same thing at the same time. Also runs a series of reads.
 * @module services/net/unit-cache
 */

import type { McpError } from '@cyanheads/mcp-ts-core/errors';
import { CALL_BUDGET_MS } from '@/services/grid/call-scope.js';
import type { CallScope } from '@/services/grid/types.js';
import {
  type FailedRead,
  failedRead,
  fetchFrom,
  outOfTime,
  type ReadScope,
  type SourceRequest,
} from './fetch.js';
import { refusedWait, type Upstream } from './pacers.js';

/** How long a read may go on, whoever is waiting for it. */
const READ_LIMIT_MS = CALL_BUDGET_MS;

interface BudgetEntry {
  readonly bytes: number;
  evict(): void;
}

/** A size limit that any number of caches share. The entry used longest ago goes first. */
export class CacheBudget {
  /** In order of use. */
  readonly #entries = new Set<BudgetEntry>();
  #heldBytes = 0;
  readonly #maxBytes: number;

  constructor(maxBytes: number) {
    this.#maxBytes = maxBytes;
  }

  get heldBytes(): number {
    return this.#heldBytes;
  }

  /** False when the entry is larger than the whole budget, and isn't kept. */
  add(entry: BudgetEntry): boolean {
    if (entry.bytes > this.#maxBytes) return false;
    this.#entries.add(entry);
    this.#heldBytes += entry.bytes;
    for (const oldest of this.#entries) {
      if (this.#heldBytes <= this.#maxBytes) break;
      this.remove(oldest);
      oldest.evict();
    }
    return true;
  }

  remove(entry: BudgetEntry): void {
    if (this.#entries.delete(entry)) this.#heldBytes -= entry.bytes;
  }

  touch(entry: BudgetEntry): void {
    if (this.#entries.delete(entry)) this.#entries.add(entry);
  }
}

/** What the cache already has under a key that it is reading again. */
export interface Held<T> {
  /** False once its time is up. True when it is current but lacks what this caller needs. */
  isFresh: boolean;
  value: T;
}

export interface CachePolicy<T> {
  /** Memory the value takes, counted against the cache's budget. */
  bytes(value: T): number;
  /** How long the read usually takes. It isn't started with less than this left in the call. */
  costMs: number;
  /** False when a value lacks something this caller needs, such as one location of a day. */
  covers?(value: T): boolean;
  key: string;
  /** How long the value stays current. 0 keeps it for the callers already waiting, and no longer. */
  ttlMs: number | ((value: T) => number);
}

export interface CacheUnit<T> extends CachePolicy<T> {
  /**
   * Reads the unit. `held` is the value being replaced: return it as it is when the source says it
   * hasn't changed, or merge into a copy of it. Never change it, since other callers have it.
   */
  load(scope: ReadScope, held: Held<T> | undefined): Promise<T>;
}

interface Entry<T> extends BudgetEntry {
  readonly expiresAtMs: number;
  readonly value: T;
}

type Settled<T> = { error: unknown; ok: false } | { ok: true; value: T };

/** One read in progress and the calls waiting for it. */
interface SharedRead<T> {
  readonly controller: AbortController;
  /** The last failed attempt, for a waiter whose deadline comes before the next one ends. */
  failure?: McpError | undefined;
  /** Never rejects, so it needs no handler once every waiter has left. */
  readonly settled: Promise<Settled<T>>;
  /** One entry per wait: a call that waits twice for the same read counts twice. */
  readonly waiters: Set<{ readonly call: CallScope }>;
}

/** Waits for `promise` until `signal` fires, then rejects with the signal's reason. */
async function untilAborted<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  signal.throwIfAborted();
  const { promise: aborted, reject } = Promise.withResolvers<never>();
  const onAbort = () => reject(signal.reason);
  signal.addEventListener('abort', onAbort, { once: true });
  try {
    return await Promise.race([promise, aborted]);
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
}

/** Values of one type, under keys of their own, sharing a budget with other caches. */
export class UnitCache<T> {
  readonly #budget: CacheBudget;
  readonly #entries = new Map<string, Entry<T>>();
  readonly #reads = new Map<string, SharedRead<T>>();

  constructor(budget: CacheBudget) {
    this.#budget = budget;
  }

  /** Last successful read, even if expired. Looking does not extend its lifetime or prevent eviction. */
  held(key: string): T | undefined {
    return this.#entries.get(key)?.value;
  }

  /**
   * Returns the value under `unit.key`, reading it if it is missing, out of date, or doesn't cover
   * this caller. Callers that ask for the same key while it is being read share that one read. It
   * ends when the last of them leaves, or 45 seconds after it began. A failed read isn't kept.
   *
   * @throws The read's own error, or this call's abort reason. `failedRead` reads either.
   */
  async read(call: CallScope, unit: CacheUnit<T>): Promise<T> {
    const isCovered = (value: T) => unit.covers?.(value) ?? true;
    for (;;) {
      const entry = this.#entries.get(unit.key);
      const isFresh = entry !== undefined && Date.now() < entry.expiresAtMs;
      if (isFresh && isCovered(entry.value)) {
        this.#budget.touch(entry);
        return entry.value;
      }
      const running = this.#reads.get(unit.key);
      if (!running && call.remainingMs() < unit.costMs) throw outOfTime();
      const settled = await this.#wait(running ?? this.#begin(call, unit), call, unit.key);
      if (settled.ok) {
        // A read that another call began may have fetched other parts of the unit.
        if (!running || isCovered(settled.value)) return settled.value;
      } else if (!running || !refusedWait(settled.error)) {
        // A refused wait binds only the call that began the read, whose time set how long to queue.
        throw settled.error;
      }
    }
  }

  async #wait(read: SharedRead<T>, call: CallScope, key: string): Promise<Settled<T>> {
    const waiter = { call };
    read.waiters.add(waiter);
    try {
      return await untilAborted(read.settled, call.signal);
    } catch (reason) {
      // The deadline passed while the source was failing, and the failure says more.
      if (read.failure && !call.ctx.signal.aborted) throw read.failure;
      throw reason;
    } finally {
      read.waiters.delete(waiter);
      if (read.waiters.size === 0 && this.#reads.get(key) === read) {
        // Forgotten before it ends, so that the next caller starts a read of its own.
        this.#reads.delete(key);
        read.controller.abort(call.signal.reason);
      }
    }
  }

  #begin(call: CallScope, unit: CacheUnit<T>): SharedRead<T> {
    const read: SharedRead<T> = {
      controller: new AbortController(),
      waiters: new Set(),
      // Starts a microtask later, once the caller is among the waiters that set the time left.
      settled: Promise.resolve().then(() => this.#run(read, call, unit)),
    };
    this.#reads.set(unit.key, read);
    return read;
  }

  async #run(read: SharedRead<T>, call: CallScope, unit: CacheUnit<T>): Promise<Settled<T>> {
    const { controller, waiters } = read;
    const endsAtMs = Date.now() + READ_LIMIT_MS;
    const timer = setTimeout(
      () => controller.abort(new DOMException('The read took too long.', 'TimeoutError')),
      READ_LIMIT_MS,
    );
    const scope: ReadScope = {
      ctx: call.ctx,
      signal: controller.signal,
      noteFailure: (error) => {
        read.failure = error;
      },
      // As long as the most patient waiter has, so a later caller extends an earlier one's read.
      remainingMs: () => {
        const patienceMs = Math.max(
          0,
          ...Array.from(waiters, (waiter) => waiter.call.remainingMs()),
        );
        return Math.min(endsAtMs - Date.now(), patienceMs);
      },
    };
    const entry = this.#entries.get(unit.key);
    const held = entry && { isFresh: Date.now() < entry.expiresAtMs, value: entry.value };
    try {
      const value = await unit.load(scope, held);
      if (this.#reads.get(unit.key) === read) {
        // What was merged into a value still current keeps that value's age.
        this.#store(unit, value, held?.isFresh ? entry?.expiresAtMs : undefined);
      }
      return { ok: true, value };
    } catch (error) {
      return { ok: false, error };
    } finally {
      clearTimeout(timer);
      if (this.#reads.get(unit.key) === read) this.#reads.delete(unit.key);
    }
  }

  #store(unit: CacheUnit<T>, value: T, latestExpiryMs = Number.POSITIVE_INFINITY): void {
    const { key, ttlMs } = unit;
    const replaced = this.#entries.get(key);
    if (replaced) {
      this.#budget.remove(replaced);
      this.#entries.delete(key);
    }
    const lifeMs = typeof ttlMs === 'function' ? ttlMs(value) : ttlMs;
    if (lifeMs <= 0) return;
    const entry: Entry<T> = {
      bytes: unit.bytes(value),
      evict: () => this.#entries.delete(key),
      expiresAtMs: Math.min(Date.now() + lifeMs, latestExpiryMs),
      value,
    };
    if (this.#budget.add(entry)) this.#entries.set(key, entry);
  }
}

/**
 * The common case, one file under one key: this unit, this cost, this cache key, this parser.
 *
 * @throws As `UnitCache.read`.
 */
export function readCached<T>(
  call: CallScope,
  cache: UnitCache<T>,
  upstream: Upstream,
  unit: CachePolicy<T> & SourceRequest,
  parse: (reply: Response, held: Held<T> | undefined) => Promise<T> | T,
): Promise<T> {
  return cache.read(call, {
    ...unit,
    load: (scope, held) => fetchFrom(upstream, scope, unit, (reply) => parse(reply, held)),
  });
}

/** `failed` is the part of a gap that says why; the unit's own span is the rest. */
export type UnitResult<T> = { failed: FailedRead; ok: false } | { ok: true; value: T };

/**
 * Runs the reads of one series, oldest first and `atOnce` at a time, and returns one result per unit
 * in the same order. The first unit that runs out of time ends the series: every unit after it gets
 * the same result, even one already read, so a `time_budget` gap always reaches the window's end. A
 * unit the source failed on leaves only its own hole.
 *
 * Call it once per series, or per group of series that share their units.
 *
 * @throws The caller's cancellation, and any error that isn't the source's.
 */
export async function readUnits<U, T>(
  call: CallScope,
  units: readonly U[],
  atOnce: number,
  read: (unit: U) => Promise<T>,
): Promise<UnitResult<T>[]> {
  const results: UnitResult<T>[] = [];
  const queue = units.entries();
  let stopAt = units.length;
  const runInTurn = async (): Promise<void> => {
    for (const [index, unit] of queue) {
      if (index >= stopAt) return;
      const result = await read(unit).then(
        (value): UnitResult<T> => ({ ok: true, value }),
        (error): UnitResult<T> => ({ ok: false, failed: failedRead(error, call) }),
      );
      results[index] = result;
      if (!result.ok && result.failed.reason === 'time_budget') stopAt = Math.min(stopAt, index);
    }
  };
  try {
    await Promise.all(Array.from({ length: Math.min(atOnce, units.length) }, runInTurn));
  } catch (error) {
    // The other runners are still going. This keeps them from starting another unit.
    stopAt = 0;
    throw error;
  }
  const stopped = results[stopAt];
  if (stopped) {
    results.length = units.length;
    results.fill(stopped, stopAt);
  }
  return results;
}
