/**
 * @fileoverview A clock the tests move by hand, and the times and calls they write down.
 * @module tests/helpers/clock
 */

import { createMockContext } from '@cyanheads/mcp-ts-core/testing';
import { afterEach, vi } from 'vitest';
import { createCallScope } from '@/services/grid/call-scope.js';
import type { WallTime } from '@/services/grid/clock.js';
import type { CallScope } from '@/services/grid/types.js';

export const MINUTE_MS = 60_000;
export const FIVE_MIN_MS = 5 * MINUTE_MS;
export const HOUR_MS = 60 * MINUTE_MS;

/** A time as a tool result writes it, such as `2026-11-01T06:00:00Z`, cut to the minute when on it. */
export const withoutZeroSeconds = (time: string): string => time.replace(/:00Z$/, 'Z');

/**
 * Stops the clock at an instant until the test ends. `AbortSignal.timeout` runs on a timer of the
 * runtime's own that fake timers don't reach, so it is rebuilt on `setTimeout`.
 */
export function stopClock(at: string): void {
  vi.useFakeTimers({ now: Date.parse(at) });
  vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
    const controller = new AbortController();
    setTimeout(
      () => controller.abort(new DOMException('The operation timed out.', 'TimeoutError')),
      ms,
    );
    return controller.signal;
  });
}

/** Call it once at the top of a file that stops the clock. */
export function restoreClockAfterEach(): void {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });
}

/** One tool call that starts now, with a caller who can leave. */
export function startCall(): { call: CallScope; leave: (reason?: unknown) => void } {
  const caller = new AbortController();
  const call = createCallScope(createMockContext({ signal: caller.signal }));
  return {
    call,
    leave: (reason = new DOMException('The caller left.', 'AbortError')) => caller.abort(reason),
  };
}

/** Epoch milliseconds of a UTC time such as `2026-11-01T06:00Z`. */
export const utc = (text: string): number => Date.parse(text);

/** A wall reading written as `2026-11-01 01:30` or `2026-11-01 01:30:29`. */
export const wall = (text: string): WallTime =>
  Date.parse(`${text.replace(' ', 'T')}Z`) as WallTime;
