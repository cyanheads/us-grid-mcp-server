/**
 * @fileoverview The services of one process: which operators a setting leaves in use, and what
 * becomes of a call that waits when the server stops.
 * @module tests/services/grid/grid-service
 */

import { describe, expect, it, vi } from 'vitest';
import {
  disposeGridService,
  getGridService,
  initGridService,
} from '@/services/grid/grid-service.js';
import { restoreClockAfterEach, startCall } from '../../helpers/clock.js';
import { after, range, settle } from '../../helpers/market.js';
import { rejection, status } from '../../helpers/upstream.js';
import { HOSTS, openGrid } from '../../helpers/whole-grid.js';

restoreClockAfterEach();

const NOW = '2026-12-23T22:15Z';
const SETTINGS = {
  dataframeDropEnabled: false,
  disabledMarkets: new Set<never>(),
  eiaApiKey: undefined,
  pjmApiKey: undefined,
};

describe('the operators in use', () => {
  const idsWith = (settings: Parameters<typeof openGrid>[2]) => {
    openGrid(NOW, {}, settings);
    return [...getGridService().operators.keys()];
  };

  it('are all but PJM without settings, and PJM too with a key', () => {
    const all = ['CAISO', 'ERCOT', 'MISO', 'NYISO', 'ISO-NE', 'SPP'];
    expect(idsWith({})).toEqual(all);
    expect(idsWith({ pjmApiKey: 'MADE-UP-KEY' })).toEqual([...all, 'PJM']);
  });

  it('leave out what is switched off, a key or not', () => {
    const disabledMarkets = new Set(['CAISO', 'PJM'] as const);
    expect(idsWith({ disabledMarkets, pjmApiKey: 'MADE-UP-KEY' })).toEqual([
      'ERCOT',
      'MISO',
      'NYISO',
      'ISO-NE',
      'SPP',
    ]);
  });
});

describe('the life of the services', () => {
  it('begins with setup and ends with teardown', () => {
    disposeGridService();
    expect(() => getGridService()).toThrow('initGridService() has not run.');
    initGridService(SETTINGS);
    const service = getGridService();
    expect(getGridService()).toBe(service);
    disposeGridService();
    expect(() => getGridService()).toThrow('initGridService() has not run.');
    // A server that never got as far as setup is torn down as well.
    expect(() => disposeGridService()).not.toThrow();
  });

  it('sends nothing more once it has ended, for a call that still waits its turn', async () => {
    // Ten days of files are more than CAISO's host is asked for at once, and it answers slowly.
    const grid = openGrid(NOW, {
      [HOSTS.caisoOutlook]: (_, request) => after(3_000, status(404)(), request),
      [HOSTS.eiaFiles]: status(500),
    });
    const { call } = startCall();
    const waiting = getGridService().planner.load(
      [{ authority: 'CISO', key: 'CISO' }],
      range('2026-12-01T08:00Z', '2026-12-11T08:00Z'),
      'auto',
      call,
    );
    setTimeout(disposeGridService, 1_000);
    expect(await rejection(settle(waiting))).toMatchObject({
      message: expect.stringContaining('disposed'),
    });
    const asked = grid.asked().length;
    expect(asked).toBeGreaterThan(0);
    expect(asked).toBeLessThan(10);
    await vi.advanceTimersByTimeAsync(45_000);
    expect(grid.asked()).toEqual([]);
  });
});
