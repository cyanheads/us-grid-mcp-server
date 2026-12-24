/**
 * @fileoverview Each source's request budget: how many at once, how far apart, how long a rate limit
 * closes it, and what a refused wait says.
 * @module tests/services/net/pacers
 */

import { notFound, rateLimited, serviceUnavailable } from '@cyanheads/mcp-ts-core/errors';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { createPacers, type Pacers, refusedWait, type Upstream } from '@/services/net/pacers.js';
import { restoreClockAfterEach, stopClock } from '../../helpers/clock.js';
import { rejection } from '../../helpers/upstream.js';

restoreClockAfterEach();

function setUp(): Pacers {
  stopClock('2026-12-23T12:00:00Z');
  const pacers = createPacers();
  onTestFinished(() => pacers[Symbol.dispose]());
  return pacers;
}

const dropped = () =>
  serviceUnavailable('Network error', { errorSource: 'FetchNetworkErrorWrapper' });

/** Asks for `count` slots at once and records when each opens, in ms from now. */
function starts(upstream: Pick<Upstream, 'run'>, count: number, taskMs = 0) {
  const from = Date.now();
  const opened: number[] = [];
  const refusals: unknown[] = [];
  for (let index = 0; index < count; index++) {
    upstream
      .run(async () => {
        opened.push(Date.now() - from);
        if (taskMs > 0) await new Promise((resolve) => setTimeout(resolve, taskMs));
      }, {})
      .catch((error) => refusals.push(error));
  }
  return { opened, refusals };
}

describe('requests at once', () => {
  it.each([
    ['caisoOutlook', 4],
    ['eiaFiles', 2],
    ['ercot', 4],
    ['isone', 3],
    ['misoFiles', 4],
    ['nyiso', 3],
    ['spp', 6],
  ] as const)('%s runs %i', async (name, atOnce) => {
    const upstream = setUp()[name];
    expect(upstream.atOnce).toBe(atOnce);
    const { opened } = starts(upstream, atOnce + 1, 1_000);
    await vi.advanceTimersByTimeAsync(999);
    expect(opened).toHaveLength(atOnce);
    await vi.advanceTimersByTimeAsync(1);
    expect(opened).toHaveLength(atOnce + 1);
  });

  it('parses one heavy file at a time, whoever sent it', async () => {
    const { opened } = starts(setUp().heavyParse, 3, 1_000);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(opened).toEqual([0, 1_000, 2_000]);
  });
});

describe('requests over time', () => {
  it('starts CAISO OASIS requests 5 seconds apart, and refuses the tenth in line', async () => {
    const { caisoOasis } = setUp();
    // One runs and eight wait.
    const { opened, refusals } = starts(caisoOasis, 10);
    await vi.advanceTimersByTimeAsync(0);
    expect(refusals).toHaveLength(1);
    // Eight wait ahead of it, so its turn would be the ninth start from now.
    expect(refusedWait(refusals[0])).toEqual({ retryAfterSec: 45 });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(opened).toEqual([0, 5, 10, 15, 20, 25, 30, 35, 40].map((sec) => sec * 1_000));
  });

  it('lets no second CAISO request start while a slow one runs', async () => {
    const { opened } = starts(setUp().caisoOasis, 2, 12_000);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(opened).toEqual([0, 12_000]);
  });

  it('starts EIA API requests 200 ms apart, two at a time', async () => {
    const { opened } = starts(setUp().eiaApi, 3, 1_000);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(opened).toEqual([0, 200, 1_000]);
  });

  it('starts six PJM requests a minute', async () => {
    const { opened } = starts(setUp().pjm, 7);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(opened).toEqual([0, 0, 0, 0, 0, 0, 60_000]);
  });

  it('gives each MISO link a budget of its own, one request a minute', async () => {
    const pacers = setUp();
    const fuel = pacers.misoApi('/api/FuelMix/Today');
    expect(pacers.misoApi('/api/FuelMix/Today')).toBe(fuel);
    const first = starts(fuel, 2);
    const other = starts(pacers.misoApi('/api/RealTimeTotalLoad'), 1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(first.opened).toEqual([0, 60_000]);
    expect(other.opened).toEqual([0]);
  });
});

describe('a rate limit', () => {
  const limit = (upstream: Upstream, data = {}) =>
    rejection(upstream.run(() => Promise.reject(rateLimited('429', data)), {}));

  it('closes a source for a minute, then for twice as long, and opens it after', async () => {
    const { nyiso } = setUp();
    expect(nyiso.cooldownSec()).toBe(0);
    await limit(nyiso);
    expect(nyiso.cooldownSec()).toBe(60);
    const { opened } = starts(nyiso, 1);
    await vi.advanceTimersByTimeAsync(59_999);
    expect(opened).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(opened).toEqual([60_000]);
    expect(nyiso.cooldownSec()).toBe(0);
  });

  it('doubles while the source keeps refusing, up to ten minutes', async () => {
    const { nyiso } = setUp();
    const waits: number[] = [];
    for (let round = 0; round < 5; round++) {
      await limit(nyiso);
      waits.push(nyiso.cooldownSec());
      await vi.advanceTimersByTimeAsync(nyiso.cooldownSec() * 1_000);
    }
    expect(waits).toEqual([60, 120, 240, 480, 600]);
  });

  it('closes CAISO OASIS for three minutes', async () => {
    const { caisoOasis } = setUp();
    await limit(caisoOasis);
    expect(caisoOasis.cooldownSec()).toBe(180);
  });

  it.each([
    ['5', 60],
    ['120', 120],
    ['86400', 600],
  ])('honors a Retry-After of %s seconds between its own bounds', async (retryAfter, seconds) => {
    const { nyiso } = setUp();
    await limit(nyiso, { retryAfter });
    expect(nyiso.cooldownSec()).toBe(seconds);
  });

  it('refuses a caller who cannot wait that long, with the time to come back', async () => {
    const { nyiso } = setUp();
    await limit(nyiso);
    const task = vi.fn(async () => 'sent');
    const refused = await rejection(nyiso.run(task, { maxWaitMs: 40_000 }));
    expect(refusedWait(refused)).toEqual({ retryAfterSec: 60 });
    expect(task).not.toHaveBeenCalled();
  });

  it("makes CAISO's dropped connection another rate limit, until a request succeeds", async () => {
    const { caisoOasis } = setUp();
    const drop = () => rejection(caisoOasis.run(() => Promise.reject(dropped()), {}));

    expect(await drop()).toMatchObject({ message: 'Network error' });
    expect(caisoOasis.cooldownSec()).toBe(0);
    await vi.advanceTimersByTimeAsync(5_000);

    await limit(caisoOasis);
    await vi.advanceTimersByTimeAsync(180_000);
    expect(await drop()).toMatchObject({ message: 'caiso-oasis is still limiting requests.' });
    expect(caisoOasis.cooldownSec()).toBe(360);
    await vi.advanceTimersByTimeAsync(360_000);

    await caisoOasis.run(async () => 'ok', {});
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await drop()).toMatchObject({ message: 'Network error' });
    expect(caisoOasis.cooldownSec()).toBe(0);
  });

  it('takes nothing else for a rate limit after one', async () => {
    const { caisoOasis, ercot } = setUp();
    await limit(caisoOasis);
    await limit(ercot);
    await vi.advanceTimersByTimeAsync(180_000);
    const answered = serviceUnavailable('answered', { status: 503 });
    expect(await rejection(caisoOasis.run(() => Promise.reject(answered), {}))).toBe(answered);
    // Only CAISO is known to drop connections while it limits a client.
    const drop = dropped();
    expect(await rejection(ercot.run(() => Promise.reject(drop), {}))).toBe(drop);
  });
});

describe('refusedWait', () => {
  it('knows only a refusal of the pacer', () => {
    expect(refusedWait(rateLimited('429', { retryAfter: 9 }))).toBeUndefined();
    expect(refusedWait(notFound('404'))).toBeUndefined();
    expect(refusedWait(new Error('pacer_shed'))).toBeUndefined();
    expect(refusedWait(undefined)).toBeUndefined();
  });

  it('never says to come back in less than a second', () => {
    const refusal = (retryAfter?: number) =>
      rateLimited('full', {
        reason: 'pacer_shed',
        ...(retryAfter !== undefined && { retryAfter }),
      });
    expect(refusedWait(refusal(0))).toEqual({ retryAfterSec: 1 });
    expect(refusedWait(refusal())).toEqual({ retryAfterSec: 1 });
    expect(refusedWait(refusal(7))).toEqual({ retryAfterSec: 7 });
  });
});

it('refuses everything still waiting when it is disposed', async () => {
  const pacers = setUp();
  const upstreams = [pacers.caisoOasis, pacers.nyiso, pacers.misoApi('/link'), pacers.heavyParse];
  const waiting = upstreams.map((upstream) => {
    for (let index = 0; index < 3; index++) {
      upstream.run(() => new Promise(() => undefined), {}).catch(() => undefined);
    }
    return rejection(upstream.run(async () => 'late', {}));
  });
  pacers[Symbol.dispose]();
  for (const error of await Promise.all(waiting)) {
    expect(error).toMatchObject({ message: expect.stringContaining('disposed') });
  }
  expect(await rejection(pacers.spp.run(async () => 'new', {}))).toMatchObject({
    message: expect.stringContaining('disposed'),
  });
});
