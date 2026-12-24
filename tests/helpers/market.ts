/**
 * @fileoverview Runs one operator module the way a tool call does: on a stopped clock, over a network
 * that answers from the test, with time that passes only while something waits for it.
 * @module tests/helpers/market
 */

import { onTestFinished, vi } from 'vitest';
import type {
  CallScope,
  GenerationRow,
  Interval,
  LoadRow,
  MarketType,
  OperatorModule,
  PriceRow,
  RegionRef,
  Series,
  Window,
} from '@/services/grid/types.js';
import { createPacers, type Pacers } from '@/services/net/pacers.js';
import { createOperatorBudgets, type OperatorBudgets } from '@/services/operators/operator-deps.js';
import { startCall, stopClock } from './clock.js';
import { span } from './series.js';
import { fakeNetwork } from './upstream.js';

/** What the source sends for an address. */
export type Site = (url: URL, request: Request) => Promise<Response> | Response;

/** The runtime's own, taken before any test replaces it. */
const nextTurn = globalThis.setImmediate;

/**
 * Lets time pass, from one timer to the next, until the promise settles. Its rejection passes on.
 * Before each timer, work that needs none gets `turns` of the event loop.
 */
export async function settle<T>(promise: Promise<T>, turns = 3): Promise<T> {
  let isPending = true;
  const end = () => {
    isPending = false;
  };
  promise.then(end, end);
  for (;;) {
    // Work that needs no timer, such as reading a body, comes first.
    for (let turn = 0; turn < turns; turn++)
      await new Promise<void>((resolve) => nextTurn(resolve));
    if (!isPending) return promise;
    await vi.advanceTimersToNextTimerAsync();
  }
}

/** A reply that takes a while, unless the request is given up first. */
export function after(ms: number, reply: Response, { signal }: Request): Promise<Response> {
  return new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    setTimeout(() => resolve(reply), ms);
  });
}

export interface Market {
  /** The addresses asked for since the last look, in order. */
  asked(): URL[];
  /** One tool call from start to finish. `changes` shrinks what it may spend. */
  call<T>(
    ask: (module: OperatorModule, call: CallScope) => Promise<T>,
    changes?: Partial<CallScope>,
  ): Promise<T>;
  readonly module: OperatorModule;
  /** What the source sends from now on. */
  site: Site;
}

/** Opens a market at an instant, with empty caches and rested pacers. `turns` is for `settle()`. */
export function openMarket(
  create: (deps: { budgets: OperatorBudgets; pacers: Pacers }) => OperatorModule,
  at: string,
  site: Site,
  turns?: number,
): Market {
  stopClock(at);
  // Takes the give and take out of the waits before a retry.
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  const pacers = createPacers();
  onTestFinished(() => pacers[Symbol.dispose]());
  const http = fakeNetwork((request) => market.site(new URL(request.url), request));
  const module = create({ budgets: createOperatorBudgets(), pacers });
  let looked = 0;
  const market: Market = {
    module,
    site,
    asked() {
      const urls = http.calls.slice(looked).map(({ request }) => new URL(request.url));
      looked = http.calls.length;
      return urls;
    },
    call: (ask, changes) => settle(ask(module, { ...startCall().call, ...changes }), turns),
  };
  return market;
}

/** The series of one place out of a `prices` call. Throws when the module gave it none. */
export async function priceSeries(
  market: Market,
  point: string,
  type: MarketType,
  window: Window,
  changes?: Partial<CallScope>,
): Promise<Series<PriceRow>> {
  const found = await market.call(
    (module, call) => module.prices([point], type, window, call),
    changes,
  );
  const series = found.get(point);
  if (!series) throw new Error(`No series for ${point}.`);
  return series;
}

/** A region's demand, from a module that has to read some. */
export async function loadSeries(
  market: Market,
  region: RegionRef,
  window: Window,
  changes?: Partial<CallScope>,
): Promise<Series<LoadRow>> {
  const series = await market.call(
    async (module, call) => module.load?.(region, window, call),
    changes,
  );
  if (!series) throw new Error('The module reads no load.');
  return series;
}

/** A region's generation by fuel, from a module that has to read some. */
export async function generationSeries(
  market: Market,
  region: RegionRef,
  window: Window,
  changes?: Partial<CallScope>,
): Promise<Series<GenerationRow>> {
  const series = await market.call(
    async (module, call) => module.generation?.(region, window, call),
    changes,
  );
  if (!series) throw new Error('The module reads no generation.');
  return series;
}

export const range = (start: string, end: string): Window => ({
  kind: 'range',
  ...span(start, end),
});

export const LATEST: Window = { kind: 'latest' };

export const rowsOf = <Row extends Interval>({ segments }: Series<Row>): Row[] =>
  segments.flatMap(({ rows }) => [...rows]);

/** `2026-11-01T06:00Z`, with seconds only where there are any. */
export function isoMinute(ms: number): string {
  const text = new Date(ms).toISOString();
  return text.endsWith(':00.000Z') ? `${text.slice(0, 16)}Z` : `${text.slice(0, 19)}Z`;
}

/** When each row starts, as `isoMinute` writes it. */
export const startsOf = (rows: readonly Interval[]): string[] =>
  rows.map(({ startMs }) => isoMinute(startMs));

/** Every step from one instant up to another, as `isoMinute` writes it. */
export function steps(start: string, end: string, minutes: number): string[] {
  const { startMs, endMs } = span(start, end);
  const found: string[] = [];
  for (let ms = startMs; ms < endMs; ms += minutes * 60_000) found.push(isoMinute(ms));
  return found;
}

/**
 * Asks for a window, and again from where the reading stopped until no gap says it stopped, nine
 * calls at most. `stopOf` picks that gap.
 */
export async function readOn<Row extends Interval>(
  [start, end]: readonly [string, string],
  read: (window: Window) => Promise<Series<Row>>,
  stopOf = (gaps: Series<Row>['gaps']) => gaps.at(-1),
): Promise<{ gaps: string[]; rows: Row[] }[]> {
  const calls: { gaps: string[]; rows: Row[] }[] = [];
  for (let from: string | undefined = start; from && calls.length < 9; ) {
    const series = await read(range(from, end));
    calls.push({ gaps: gapsOf(series), rows: rowsOf(series) });
    const stop = stopOf(series.gaps);
    from = stop && isoMinute(stop.startMs);
  }
  return calls;
}

/** `supplies: basis` for every report of each segment, with the basis a result gives it. */
export const basesOf = ({ segments }: Series<Interval>): string[][] =>
  segments.map(({ basis, sources }) =>
    sources.map((source) => `${source.supplies ?? 'all'}: ${source.basis ?? basis}`),
  );

/** Gaps as `reason start..end`, which reads better in a failure than epoch milliseconds. */
export const gapsOf = ({ gaps }: Series<Interval>): string[] =>
  gaps.map(({ endMs, reason, startMs }) => `${reason} ${isoMinute(startMs)}..${isoMinute(endMs)}`);
