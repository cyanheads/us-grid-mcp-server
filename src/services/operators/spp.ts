/**
 * @fileoverview SPP: prices, demand, generation, and forecasts for its two areas, from its portal.
 * @module services/operators/spp
 */

import { dayBounds } from '@/services/grid/clock.js';
import { currentInterval } from '@/services/grid/series.js';
import type { OperatorModule, Series, Span, Window } from '@/services/grid/types.js';
import { notCovered } from './operator-deps.js';
import {
  createGrid,
  FORECAST_AHEAD_MS,
  newestRow,
  readGeneration,
  readLoad,
  readRenewables,
} from './spp-grid.js';
import { areaOf } from './spp-mix.js';
import { floorTo, HOUR_MS, type SppDeps, ZONE } from './spp-portal.js';
import { createPrices } from './spp-prices.js';

export function createSpp(deps: SppDeps): OperatorModule {
  const { locations, prices } = createPrices(deps);
  const grid = createGrid(deps);
  const { atOnce } = deps.pacers.spp;

  const currentHour = (nowMs: number): Span => {
    const startMs = floorTo(nowMs, HOUR_MS);
    return { startMs, endMs: startMs + HOUR_MS };
  };
  /** The hour in progress and the one before, where the newest row is looked for. */
  const lately = (nowMs: number): Span => {
    const { endMs, startMs } = currentHour(nowMs);
    return { startMs: startMs - HOUR_MS, endMs };
  };
  const uncovered = (window: Window): Series<never> =>
    notCovered(window.kind === 'range' ? window : currentInterval(HOUR_MS));

  return {
    id: 'SPP',
    timeZone: ZONE,
    locations,
    prices,

    coverage(kind, region, nowMs) {
      const area = areaOf(region);
      if (!area) return;
      return {
        startMs: dayBounds(area.firstDate[kind], ZONE).startMs,
        endMs: kind === 'load' ? floorTo(nowMs, HOUR_MS) + FORECAST_AHEAD_MS : nowMs,
      };
    },

    async generation(region, window, call) {
      const area = areaOf(region);
      if (!area) return uncovered(window);
      const nowMs = Date.now();
      if (window.kind === 'range') {
        return readGeneration(grid, atOnce, area, window, nowMs, call);
      }
      const series = await readGeneration(grid, atOnce, area, lately(nowMs), nowMs, call);
      return newestRow(series, () => true);
    },

    async load(region, window, call) {
      const area = areaOf(region);
      if (!area) return uncovered(window);
      const nowMs = Date.now();
      if (window.kind === 'range') return readLoad(grid, atOnce, area, window, nowMs, call);
      const series = await readLoad(grid, atOnce, area, lately(nowMs), nowMs, call);
      return newestRow(series, ({ demandMw }) => demandMw !== undefined);
    },

    async renewableForecast(region, window, call) {
      const area = areaOf(region);
      if (!area) return uncovered(window);
      const nowMs = Date.now();
      const asked = window.kind === 'latest' ? currentHour(nowMs) : window;
      return await readRenewables(grid, atOnce, area, asked, nowMs, call);
    },
  };
}
