/**
 * @fileoverview The 45-second budget of a call, who ended it, and its share of the row ceiling.
 * @module tests/services/grid/call-scope
 */

import { describe, expect, it, vi } from 'vitest';
import { splitRows } from '@/services/grid/call-scope.js';
import { restoreClockAfterEach, startCall, stopClock, utc } from '../../helpers/clock.js';

restoreClockAfterEach();

describe('createCallScope', () => {
  it('counts down from 45 seconds and stops at zero', () => {
    stopClock('2026-12-23T12:00:00Z');
    const { call } = startCall();
    expect(call.deadlineMs).toBe(utc('2026-12-23T12:00:45Z'));
    expect(call.remainingMs()).toBe(45_000);
    vi.advanceTimersByTime(10_000);
    expect(call.remainingMs()).toBe(35_000);
    vi.advanceTimersByTime(60_000);
    expect(call.remainingMs()).toBe(0);
  });

  it('fires on the deadline without marking the caller as gone', () => {
    stopClock('2026-12-23T12:00:00Z');
    const { call } = startCall();
    vi.advanceTimersByTime(44_999);
    expect(call.signal.aborted).toBe(false);
    vi.advanceTimersByTime(1);
    expect(call.signal.reason).toMatchObject({ name: 'TimeoutError' });
    expect(() => call.ctx.signal.throwIfAborted()).not.toThrow();
  });

  it("fires on the caller's cancellation, with the caller's reason", () => {
    stopClock('2026-12-23T12:00:00Z');
    const { call, leave } = startCall();
    const reason = new Error('client disconnected');
    leave(reason);
    expect(call.signal.reason).toBe(reason);
    expect(() => call.ctx.signal.throwIfAborted()).toThrow(reason);
  });
});

describe('splitRows', () => {
  it.each([
    [1, 120_000],
    [7, 17_142],
    [20, 6_000],
    [0, 120_000],
  ])('gives each of %i series %i rows', (seriesCount, rows) => {
    stopClock('2026-12-23T12:00:00Z');
    expect(splitRows(startCall().call, seriesCount).rowsPerSeries).toBe(rows);
  });

  it('keeps the same clock and signal', () => {
    stopClock('2026-12-23T12:00:00Z');
    const { call, leave } = startCall();
    const share = splitRows(call, 4);
    vi.advanceTimersByTime(5_000);
    expect(share.remainingMs()).toBe(40_000);
    leave();
    expect(share.signal.aborted).toBe(true);
    expect(call.rowsPerSeries).toBe(120_000);
  });
});
