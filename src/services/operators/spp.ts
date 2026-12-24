/**
 * @fileoverview SPP: prices, demand, generation, and forecasts for its two areas, from its portal.
 * @module services/operators/spp
 */

import { dayBounds } from '@/services/grid/clock.js';
import type { Interval, OperatorModule, Series, Span, Window } from '@/services/grid/types.js';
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
import { MISSING } from './spp-series.js';

export function createSpp(deps: SppDeps): OperatorModule {
  const { locations, prices } = createPrices(deps);
  const grid = createGrid(deps);
  const { atOnce } = deps.pacers.spp;

  const currentHour = (nowMs: number): Span => {
    const startMs = floorTo(nowMs, HOUR_MS);
    return { startMs, endMs: startMs + HOUR_MS };
  };

  const notCovered = <Row extends Interval>(window: Window): Series<Row> => {
    const { startMs, endMs } = window.kind === 'range' ? window : currentHour(Date.now());
    return { segments: [], gaps: [{ startMs, endMs, ...MISSING }] };
  };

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
      if (!area) return notCovered(window);
      const nowMs = Date.now();
      if (window.kind === 'range') {
        return readGeneration(grid, atOnce, area, window, nowMs, call);
      }
      const hour = currentHour(nowMs);
      const series = await readGeneration(
        grid,
        atOnce,
        area,
        { ...hour, startMs: hour.startMs - HOUR_MS },
        nowMs,
        call,
      );
      return newestRow(series, () => true);
    },

    async load(region, window, call) {
      const area = areaOf(region);
      if (!area) return notCovered(window);
      const nowMs = Date.now();
      if (window.kind === 'range') return readLoad(grid, atOnce, area, window, nowMs, call);
      const hour = currentHour(nowMs);
      const lately = { ...hour, startMs: hour.startMs - HOUR_MS };
      const series = await readLoad(grid, atOnce, area, lately, nowMs, call);
      return newestRow(series, ({ demandMw }) => demandMw !== undefined);
    },

    async renewableForecast(region, window, call) {
      const area = areaOf(region);
      if (!area) return notCovered(window);
      const nowMs = Date.now();
      const asked = window.kind === 'latest' ? currentHour(nowMs) : window;
      return await readRenewables(grid, atOnce, area, asked, nowMs, call);
    },
  };
}
