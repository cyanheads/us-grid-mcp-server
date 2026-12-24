/**
 * @fileoverview SPP's prices, read through the operator module with only the network faked.
 * @module tests/services/operators/spp
 */

import { createMockContext } from '@cyanheads/mcp-ts-core/testing';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { createCallScope } from '@/services/grid/call-scope.js';
import { createPacers } from '@/services/net/pacers.js';
import { createOperatorBudgets } from '@/services/operators/operator-deps.js';
import { createSpp } from '@/services/operators/spp.js';
import { restoreClockAfterEach } from '../../helpers/clock.js';
import { span } from '../../helpers/series.js';
import { fakeNetwork } from '../../helpers/upstream.js';

function openSpp() {
  const pacers = createPacers();
  onTestFinished(() => pacers[Symbol.dispose]());
  return createSpp({ budgets: createOperatorBudgets(), pacers });
}

const HEADER = 'Interval,GMT Interval,Settlement Location Name,PNODE Name,LMP,MLC,MCC,MEC,BAA\r\n';

/**
 * A real-time day in the layout of SPP's: every location of an interval, then the next interval. The
 * North hub's price is the number of its interval. A real day has some 1,300 locations and 51 MB;
 * this one has enough to fill the six ranges that are asked for at once.
 */
function realTimeDay(): Uint8Array {
  const lines = [HEADER];
  const stamp = (hour: number, minute: number, day: number) =>
    `12/${day}/2026 ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00`;
  for (let interval = 1; interval <= 288; interval++) {
    const minutes = interval * 5;
    const local = stamp(Math.floor(minutes / 60) % 24, minutes % 60, minutes < 1_440 ? 15 : 16);
    const gmt = stamp(Math.floor(minutes / 60 + 6) % 24, minutes % 60, minutes < 1_080 ? 15 : 16);
    for (let place = 0; place < 480; place++) {
      lines.push(`${local},${gmt},PLACE_${place},SOME_LONG_NODE_NAME_RA,1.5,0.1,0.2,1.2,SPP\r\n`);
    }
    lines.push(`${local},${gmt},SPPNORTH_HUB,SPPNORTH_HUB,${interval},0,0,${interval},SPP\r\n`);
  }
  return new TextEncoder().encode(lines.join(''));
}

/** The portal with one day file. `hold` can keep the reply to a range back. */
function portalWith(file: Uint8Array, hold: (startByte: number) => Promise<void> | undefined) {
  return fakeNetwork(async (request) => {
    if (request.url.includes('type=folder')) {
      const folder = { modified: null, name: '12', path: '/2026/12', size: null, type: 'folder' };
      return Response.json([folder]);
    }
    const [, from = '', to = ''] =
      /bytes=(\d+)-(\d+)/.exec(request.headers.get('range') ?? '') ?? [];
    const startByte = Number(from);
    await hold(startByte);
    const bytes = file.slice(startByte, Number(to) + 1);
    return new Response(bytes, {
      status: 206,
      headers: {
        'content-range': `bytes ${startByte}-${startByte + bytes.length - 1}/${file.length}`,
      },
    });
  });
}

const DAY = { kind: 'range', ...span('2026-12-15T06:00Z', '2026-12-16T06:00Z') } as const;

restoreClockAfterEach();

describe('a real-time day read in ranges', () => {
  it('is the same when the range with the header arrives after the others', async () => {
    // Only the date is set: replies still arrive in real turns of the event loop.
    vi.useFakeTimers({ now: Date.parse('2026-12-24T07:30Z'), toFake: ['Date'] });
    const file = realTimeDay();
    expect(file.length).toBeGreaterThan(10_000_000);
    let answered = 0;
    const othersIn = Promise.withResolvers<void>();
    portalWith(file, (startByte) => {
      if (startByte === 0) return othersIn.promise;
      answered += 1;
      // The reader has the bodies of all five before the event loop comes back to this.
      if (answered === 5) setImmediate(() => setImmediate(() => othersIn.resolve()));
      return;
    });

    const call = createCallScope(createMockContext());
    const found = await openSpp().prices(['SPPNORTH_HUB'], 'real_time', DAY, call);
    const { gaps = [], segments = [] } = found.get('SPPNORTH_HUB') ?? {};
    expect(gaps).toEqual([]);
    expect(segments.flatMap(({ rows }) => rows.map(({ price }) => price))).toEqual(
      Array.from({ length: 288 }, (_, index) => index + 1),
    );
  });
});
