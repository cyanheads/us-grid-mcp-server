/**
 * @fileoverview What `include_neighbors` adds to a region's demand: its flows to and from each
 * neighbor, summed up over the window and by the hour for the rows of the page.
 * @module mcp-server/tools/shared/neighbors
 */

import { z } from '@cyanheads/mcp-ts-core';
import { byRespondent } from '@/services/eia/aggregates.js';
import { isFarApart } from '@/services/eia/unfiled.js';
import { hourlyLoad } from '@/services/grid/intervals.js';
import { endOf, hourOf } from '@/services/grid/series.js';
import type {
  FlowSeries,
  Interval,
  LoadRow,
  NeighborFlows,
  Series,
} from '@/services/grid/types.js';
import { findRegion, regionText } from '@/services/places/bundled-places.js';
import { FOREIGN_NEIGHBORS } from '@/services/places/data/foreign-neighbors.data.js';
import type { RegionMatch } from '@/services/places/types.js';
import { seriesGuidance, wholeAuthorityFlowsGuidance } from './guidance.js';
import {
  gapOutput,
  optionalNumber,
  outcomeOutput,
  roundMw,
  rowFields,
  seriesOutcome,
  sourceOutput,
  toGaps,
  toSources,
  toStartTimes,
} from './schemas.js';

const HOUR_MS = 3_600_000;

export const FLOW_SIGNS =
  'Flows to neighbors are above zero for an export and below zero for an import.';

const extremeOutput = (description: string) =>
  z
    .object({
      mw: z.number().describe('The flow, in MW. An import is below zero.'),
      interval_start: rowFields.interval_start,
      interval_start_local: rowFields.interval_start_local,
    })
    .optional()
    .describe(description);

const neighborOutput = z
  .object({
    id: z.string().describe('EIA code of the neighbor.'),
    name: z.string().describe('Name of the neighbor.'),
    is_region: z
      .boolean()
      .describe(
        'True when id works in regions. Canadian and Mexican neighbors have no data of their own here.',
      ),
    hours: z.number().int().describe('Hours of the window with a figure for this flow.'),
    mean_mw: optionalNumber(
      'Mean flow over those hours, in MW. Above zero is a net export to this neighbor. Absent when EIA lists the neighbor without any figure.',
    ),
    largest_export: extremeOutput('The hour that sent it the most. Absent when none sent any.'),
    largest_import: extremeOutput('The hour that took the most from it. Absent when none did.'),
  })
  .describe('One neighbor, over the whole window.');

const neighborRowOutput = z
  .object({
    interval_start: rowFields.interval_start,
    interval_start_local: rowFields.interval_start_local,
    mw: z
      .record(z.string(), z.number())
      .describe(
        'MW by the id of each neighbor. Above zero is an export to it, below zero an import. A neighbor without a figure for the hour is absent.',
      ),
  })
  .describe('One hour.');

const NEIGHBOR_OUTCOMES = ['ok', 'partial', 'no_data', 'upstream_unavailable'] as const;

/** Spread it into the object of a region's result. */
export const neighborFields = {
  neighbor_outcome: outcomeOutput(NEIGHBOR_OUTCOMES)
    .optional()
    .describe('The same for the flows to neighbors. Present with include_neighbors.'),
  neighbor_guidance: z.string().optional().describe('What to do next about the flows.'),
  neighbors: z
    .array(neighborOutput)
    .optional()
    .describe(
      'Every neighbor EIA lists in the window, the largest mean flow first, whichever way it goes.',
    ),
  neighbor_hours_apart: z
    .number()
    .int()
    .optional()
    .describe(
      'Hours in which the flows add up to something other than net_interchange_mw, by more than 100 MW and 10% of it. Only hours with both, and no neighbor without a figure, are compared. Absent when there is none.',
    ),
  neighbor_rows: z
    .array(neighborRowOutput)
    .optional()
    .describe(
      'Flows in the clock hours that the rows on this page touch, or for a region with no rows at all, one page of its hours with flows. Hours without any are left out.',
    ),
  neighbor_sources: z.array(sourceOutput).optional().describe('The reports behind the flows.'),
  neighbor_gaps: z
    .array(gapOutput)
    .optional()
    .describe('Every stretch of the window without flows.'),
};

type NeighborResult = z.infer<z.ZodObject<typeof neighborFields>>;

/** A neighbor's id as input takes it. One in Canada or Mexico goes by EIA's code. */
function describeNeighbor(code: string) {
  const region = findRegion(code);
  return region
    ? { id: regionText(region), name: region.name, is_region: true }
    : { id: code, name: FOREIGN_NEIGHBORS.get(code) ?? code, is_region: false };
}

/** The hours of a flow that have a figure, summed up. */
function summarize({ mw }: NeighborFlows) {
  let hours = 0;
  let sum = 0;
  let highest = 0;
  let lowest = 0;
  for (const value of mw) {
    if (Number.isNaN(value)) continue;
    hours++;
    sum += value;
    highest = Math.max(highest, value);
    lowest = Math.min(lowest, value);
  }
  return { hours, highest, lowest, ...(hours > 0 && { meanMw: sum / hours }) };
}

/** Hours whose flows, all of them known, add up to something far from the net interchange read. */
function hoursApart({ baseMs, neighbors }: FlowSeries, loads: readonly LoadRow[]): number {
  const hourly = hourlyLoad(loads.filter(({ netInterchangeMw }) => netInterchangeMw !== undefined));
  return hourly.filter(({ netInterchangeMw, startMs, lengthSec }) => {
    if (lengthSec !== 3600) return false;
    const listed = neighbors.filter((own) => own.startMs <= startMs && startMs < own.endMs);
    if (netInterchangeMw === undefined || listed.length === 0) return false;
    // A flow without a figure makes the sum NaN, which is never far from anything.
    const sum = listed.reduce(
      (total, { mw }) => total + (mw[(startMs - baseMs) / HOUR_MS] ?? Number.NaN),
      0,
    );
    return isFarApart(sum, netInterchangeMw);
  }).length;
}

/** The clock hours that rows touch, each once. A row of an operator's can be 5 minutes long. */
function hoursOf(rows: readonly Interval[]): number[] {
  const hours = new Set<number>();
  for (const row of rows) {
    for (let ms = hourOf(row.startMs); ms < endOf(row); ms += HOUR_MS) hours.add(ms);
  }
  return [...hours];
}

/**
 * What a region's pages are cut from: its rows of demand, or without a single one, the hours of its
 * flows. A region that only generates has flows and no demand.
 */
export function seriesToPage(
  demand: Series<Interval>,
  flows: FlowSeries | undefined,
): Series<Interval> {
  if (!flows || demand.segments.some(({ rows }) => rows.length > 0)) return demand;
  // Gaps of either can still fill, and move the pages.
  const gaps = flows.gaps.map((gap) => ({ ...gap, source: 'EIA' as const }));
  return { gaps: [...demand.gaps, ...gaps], segments: flows.segments };
}

/**
 * The flows of one region. `flows` is absent for a sub-region. `page` is the hours to show, and
 * `loads` all rows of demand that were read, as their source has them.
 */
export function toNeighborResult(
  region: RegionMatch,
  flows: FlowSeries | undefined,
  { loads, page }: { loads: readonly LoadRow[]; page: readonly Interval[] },
): NeighborResult {
  if (!flows) {
    return {
      neighbor_outcome: 'no_data',
      neighbor_guidance: byRespondent.has(region.authority)
        ? 'Neighbor flows are available for individual balancing authorities only. Choose one from usgrid_list_reference with topic "regions".'
        : wholeAuthorityFlowsGuidance(regionText({ key: region.authority })),
    };
  }
  const { baseMs } = flows;
  const { timeZone } = region;
  const ranked = flows.neighbors
    .map((flow) => ({ ...describeNeighbor(flow.id), mw: flow.mw, ...summarize(flow) }))
    // One without any figure comes last.
    .sort((a, b) => Math.abs(b.meanMw ?? 0) - Math.abs(a.meanMw ?? 0) || b.hours - a.hours);
  const extreme = (mw: Float32Array, value: number) => ({
    mw: roundMw(value),
    ...toStartTimes(baseMs + mw.indexOf(value) * HOUR_MS, timeZone),
  });
  const rows = hoursOf(page).flatMap((startMs) => {
    const known = ranked.flatMap(({ id, mw }): [string, number][] => {
      const value = mw[(startMs - baseMs) / HOUR_MS] ?? Number.NaN;
      return Number.isNaN(value) ? [] : [[id, roundMw(value)]];
    });
    return known.length > 0
      ? [{ ...toStartTimes(startMs, timeZone), mw: Object.fromEntries(known) }]
      : [];
  });
  const outcome = seriesOutcome(flows);
  const guidance = seriesGuidance({
    asked: 'flows',
    gapsIn: 'neighbor_gaps',
    id: regionText(region),
    series: flows,
    source: 'EIA',
  });
  const apart = hoursApart(flows, loads);
  return {
    // A key adds nothing to flows, so no gap of theirs asks for one.
    neighbor_outcome: outcome === 'needs_eia_key' ? 'no_data' : outcome,
    ...(guidance !== undefined && { neighbor_guidance: guidance }),
    neighbors: ranked.map(({ highest, hours, id, is_region, lowest, meanMw, mw, name }) => ({
      id,
      name,
      is_region,
      hours,
      ...(meanMw !== undefined && { mean_mw: roundMw(meanMw) }),
      ...(highest > 0 && { largest_export: extreme(mw, highest) }),
      ...(lowest < 0 && { largest_import: extreme(mw, lowest) }),
    })),
    ...(apart > 0 && { neighbor_hours_apart: apart }),
    neighbor_rows: rows,
    neighbor_sources: toSources(flows.segments),
    neighbor_gaps: toGaps(flows.gaps),
  };
}
