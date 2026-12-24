/**
 * @fileoverview MISO: prices from its data API and its market reports, and today's demand and fuel
 * mix. Its clock is Eastern Standard Time all year.
 * @module services/operators/miso
 */

import { addDays, dayBounds, localDate } from '@/services/grid/clock.js';
import { currentInterval, cut, newestOnly } from '@/services/grid/series.js';
import type { OperatorModule, RegionRef, Series, Span } from '@/services/grid/types.js';
import { FIVE_MIN_MS, FIVE_MIN_SEC, HOUR_MS, type MisoDeps, ZONE } from './miso-api.js';
import { createGrid } from './miso-grid.js';
import { createPrices } from './miso-prices.js';

/** The one region MISO has feeds for, by its EIA code. */
const REGION = 'MISO';

export function createMiso(deps: MisoDeps): OperatorModule {
  const { locations, readNewest, readRange } = createPrices(deps);
  const { readGeneration, readLoad } = createGrid(deps);

  const isSystem = ({ authority, subRegion }: RegionRef): boolean =>
    authority === REGION && subRegion === undefined;
  const notCovered = ({ endMs, startMs }: Span): Series<never> => ({
    segments: [],
    gaps: [{ startMs, endMs, reason: 'missing_upstream' }],
  });
  /** Where the newest sample is looked for. */
  const lately = (): Span => ({ startMs: Date.now() - 2 * HOUR_MS, endMs: Date.now() });

  return {
    id: 'MISO',
    timeZone: ZONE,
    locations,

    coverage(kind, region, nowMs) {
      if (!isSystem(region)) return;
      const today = localDate(nowMs, ZONE);
      if (kind === 'load') return dayBounds(today, ZONE);
      return { startMs: dayBounds(addDays(today, -1), ZONE).startMs, endMs: nowMs };
    },

    prices: (points, type, window, call) =>
      window.kind === 'latest'
        ? readNewest(points, type, call)
        : readRange(points, type, cut(window, window), call),

    async generation(region, window, call) {
      const isLatest = window.kind === 'latest';
      const span = isLatest ? currentInterval(FIVE_MIN_MS) : cut(window, window);
      if (!isSystem(region)) return notCovered(span);
      if (!isLatest) return await readGeneration(span, call);
      return newestOnly(await readGeneration(lately(), call), span);
    },

    async load(region, window, call) {
      const isLatest = window.kind === 'latest';
      const span = isLatest ? currentInterval(FIVE_MIN_MS) : cut(window, window);
      if (!isSystem(region)) return notCovered(span);
      if (!isLatest) return await readLoad(span, call);
      const { gaps, segments } = await readLoad(lately(), call);
      // The hourly rows after the newest demand are forecasts.
      const measured = segments.filter(({ nativeLengthSec }) => nativeLengthSec === FIVE_MIN_SEC);
      return newestOnly({ gaps, segments: measured }, span);
    },
  };
}
