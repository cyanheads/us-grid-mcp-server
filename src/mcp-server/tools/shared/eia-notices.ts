/**
 * @fileoverview Warnings tied to EIA measurements used by a result, before paging.
 * @module mcp-server/tools/shared/eia-notices
 */

import { utcIso } from '@/services/grid/clock.js';
import type { FlowSeries, GenerationRow, LoadRow, Series } from '@/services/grid/types.js';

interface Reading {
  /** Conditions and spike context omit interchange even if it came with demand. */
  demandOnly?: Series<LoadRow>;
  flows?: FlowSeries | undefined;
  generation?: Series<GenerationRow>;
  key: string;
  load?: Series<LoadRow>;
}

/** Retire this comparison if EIA restates the affected files. Dates are Eastern midnights. */
const NEW_ENGLAND = {
  startMs: Date.parse('2026-01-16T05:00Z'),
  endMs: Date.parse('2026-12-24T05:00Z'),
  notice:
    'On several days from January 16 through December 23, 2026, EIA reported about 1,100 MW more net exports and generation in New England than ISO-NE. Fuel amounts and emissions estimates may be high. Files checked December 30, 2026.',
};

const inPeriod = (ms: number) => ms >= NEW_ENGLAND.startMs && ms < NEW_ENGLAND.endMs;

/** A forecast from EIA does not change the basis of the measured row alongside it. */
function affected({ key, load, generation, flows }: Reading): boolean {
  if (key !== 'ISNE' && key !== 'EIA:NE' && key !== 'US48') return false;
  const measured = [load, generation].some((series) =>
    series?.segments.some(
      ({ basis, rows }) =>
        (basis === 'eia_adjusted' || basis === 'eia_as_reported') &&
        rows.some(
          (row) =>
            inPeriod(row.startMs) &&
            (key === 'ISNE' || basis === 'eia_as_reported' || row.includesIsne === true) &&
            ('mw' in row || row.netInterchangeMw !== undefined),
        ),
    ),
  );
  if (measured || !flows) return measured;
  const quebec = flows.neighbors.find(({ id }) => id === 'HQT');
  return (
    quebec?.mw.some(
      (mw, hour) => Number.isFinite(mw) && inPeriod(flows.baseMs + hour * 3_600_000),
    ) === true
  );
}

/** Cite a failed refresh once even when many regions share the report. */
export function eiaNotices(readings: readonly Reading[]): string[] {
  const notices = new Set<string>();
  for (const reading of readings) {
    if (affected(reading)) notices.add(NEW_ENGLAND.notice);
    for (const series of [reading.load, reading.generation]) {
      if (reading.key !== 'US48' && !reading.key.startsWith('EIA:')) continue;
      const partial = series?.segments.reduce(
        (count, { rows }) =>
          count + rows.filter((row) => row.missingAuthorities !== undefined).length,
        0,
      );
      if (partial)
        notices.add(
          `${reading.key} has ${partial} ${partial === 1 ? 'hour' : 'hours'} with missing authorities. These sums include only the authorities with figures. See missing_authorities on each affected row.`,
        );
    }
    for (const series of [reading.load, reading.demandOnly, reading.generation, reading.flows]) {
      for (const { sources } of series?.segments ?? []) {
        for (const { refreshFailed, report, publishedAtMs, retrievedAtMs } of sources) {
          if (!refreshFailed) continue;
          const stamp =
            publishedAtMs === undefined
              ? `retrieved at ${utcIso(retrievedAtMs)}`
              : `published at ${utcIso(publishedAtMs)}`;
          notices.add(
            `The server could not refresh ${report}. These figures use the copy ${stamp}. The newest hours may be missing.`,
          );
        }
      }
    }
  }
  return [...notices];
}
