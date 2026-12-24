/**
 * @fileoverview Hourly flows between neighboring authorities, from EIA's half-year files of them. They
 * need no key, and a key adds nothing: EIA's API ends at the same hour.
 * @module services/eia/interchange-files
 */

import { holesIn } from '@/services/grid/intervals.js';
import { hourOf } from '@/services/grid/series.js';
import type {
  EiaService,
  FlowSeries,
  Gap,
  Interval,
  NeighborFlows,
  RegionSpan,
  Segment,
  SourceRef,
  Span,
} from '@/services/grid/types.js';
import { numberAt } from '@/services/net/csv.js';
import type { Pacers } from '@/services/net/pacers.js';
import type { CacheBudget } from '@/services/net/unit-cache.js';
import { readFlowHeader } from './columns.js';
import {
  beforeHistory,
  createHalfYearFiles,
  EARLIEST_MIDNIGHT_MS,
  explainHoles,
  type FileKind,
  type FilesRead,
  type FileToRead,
  failedHours,
  type HalfYear,
  HOUR_MS,
  halfYearAt,
  halfYearStart,
  hoursInFile,
  readHalfYears,
  readRows,
  whereTimeRanOut,
} from './half-years.js';

const FIRST_HALF: HalfYear = halfYearAt(Date.UTC(2015, 6));
const HISTORY_MS = halfYearStart(FIRST_HALF) + EARLIEST_MIDNIGHT_MS;

function widen(span: Span, { endMs, startMs }: Span): void {
  span.startMs = Math.min(span.startMs, startMs);
  span.endMs = Math.max(span.endMs, endMs);
}

/* ── One file ───────────────────────────────────────────────────────── */

/** Flows with one neighbor. It spans the hours that EIA lists the pair for. */
interface Tie extends Span {
  /** By hour of the file, `NaN` where the cell is blank. */
  readonly mw: Float32Array;
}

/** One authority. It spans its rows, with or without figures. */
interface RegionTies extends Span {
  /** The end of the last hour with a flow. */
  filedEndMs?: number;
  /** By the neighbor's code, in the file's order. */
  readonly ties: Map<string, Tie>;
}

async function parseFlows(
  body: ReadableStream<Uint8Array>,
  file: FileToRead,
): Promise<ReadonlyMap<string, RegionTies>> {
  const { half, report } = file;
  const regions = new Map<string, RegionTies>();
  await readRows(
    body,
    file,
    (header) => readFlowHeader(header, report),
    ({ authority, cells, columns, hour }) => {
      const startMs = halfYearStart(half) + hour * HOUR_MS;
      const span = { startMs, endMs: startMs + HOUR_MS };
      let region = regions.get(authority);
      if (!region) {
        region = { ...span, ties: new Map() };
        regions.set(authority, region);
      }
      const neighbor = cells[columns.neighbor] ?? '';
      let tie = region.ties.get(neighbor);
      if (!tie) {
        tie = { ...span, mw: new Float32Array(hoursInFile(half)).fill(Number.NaN) };
        region.ties.set(neighbor, tie);
      }
      widen(region, span);
      widen(tie, span);
      const mw = numberAt(cells, columns.mw);
      if (mw === undefined) return;
      tie.mw[hour] = mw;
      region.filedEndMs = Math.max(region.filedEndMs ?? 0, span.endMs);
    },
  );
  return regions;
}

const FLOW_FILES: FileKind<RegionTies> = {
  name: 'INTERCHANGE',
  holds: 'interchange between balancing authorities',
  // Even the newest is large, and only some calls want it.
  isWhole: () => false,
  costMs: 5_000,
  // The largest has 109 MB, and is read as it comes.
  maxBytes: 160_000_000,
  bytes: ({ ties }) =>
    Array.from(ties.values(), ({ mw }) => 200 + mw.byteLength).reduce((a, b) => a + b, 200),
  parse: parseFlows,
};

/* ── One region ─────────────────────────────────────────────────────── */

/** Every neighbor that the files list in a span of whole hours, and the files that do. */
function neighborsIn(
  { results }: FilesRead<RegionTies>,
  key: string,
  { endMs, startMs }: Span,
): { neighbors: NeighborFlows[]; sources: SourceRef[] } {
  const hours = Math.max(0, (endMs - startMs) / HOUR_MS);
  const neighbors = new Map<string, NeighborFlows>();
  const sources = new Set<SourceRef>();
  for (const result of results.values()) {
    if (!result.ok) continue;
    const { baseMs, regions, source } = result.value;
    for (const [id, tie] of regions.get(key)?.ties ?? []) {
      const listed = {
        startMs: Math.max(tie.startMs, startMs),
        endMs: Math.min(tie.endMs, endMs),
      };
      if (listed.startMs >= listed.endMs) continue;
      let neighbor = neighbors.get(id);
      if (!neighbor) {
        neighbor = { id, ...listed, mw: new Float32Array(hours).fill(Number.NaN) };
        neighbors.set(id, neighbor);
      }
      widen(neighbor, listed);
      neighbor.mw.set(
        tie.mw.subarray((listed.startMs - baseMs) / HOUR_MS, (listed.endMs - baseMs) / HOUR_MS),
        (listed.startMs - startMs) / HOUR_MS,
      );
      sources.add(source);
    }
  }
  return { neighbors: [...neighbors.values()], sources: [...sources] };
}

/** The end of a region's last hour with a flow, when files that still grow were read and have one. */
const filedThrough = (
  { recentFrom = Number.POSITIVE_INFINITY, results }: FilesRead<RegionTies>,
  key: string,
): number | undefined =>
  Array.from(results)
    .flatMap(([half, result]) =>
      result.ok && half >= recentFrom ? (result.value.regions.get(key)?.filedEndMs ?? []) : [],
    )
    .at(-1);

/** Why hours of a region's window can lack a flow. The last reason that covers an hour is its own. */
function reasonsFor(
  read: FilesRead<RegionTies>,
  { ceilingMs, region: { endMs, key, startMs } }: Plan,
): Gap[] {
  const reasons: Gap[] = [
    { startMs, endMs, reason: 'missing_upstream' },
    beforeHistory(read, key, FIRST_HALF, startMs),
  ];
  const throughMs = filedThrough(read, key);
  if (throughMs !== undefined) {
    const reason = 'not_published_yet';
    reasons.push({ startMs: throughMs, endMs, reason, availableThroughMs: throughMs });
  }
  reasons.push(...failedHours(read, key), { startMs: ceilingMs, endMs, reason: 'row_ceiling' });
  const stop = whereTimeRanOut(reasons);
  if (stop) reasons.push({ ...stop, endMs });
  return reasons.map((gap) => ({ ...gap, endMs: Math.min(gap.endMs, endMs) }));
}

/** What is read for one region. */
interface Plan {
  /** Where its share of rows ends. */
  ceilingMs: number;
  region: RegionSpan;
  /** The hours of its window that the files can have, whole. */
  span: Span;
}

function planFor(region: RegionSpan, rowsPerSeries: number): Plan {
  const startMs = hourOf(Math.max(region.startMs, HISTORY_MS));
  const ceilingMs = startMs + rowsPerSeries * HOUR_MS;
  const endMs = Math.min(Math.ceil(region.endMs / HOUR_MS) * HOUR_MS, ceilingMs);
  return { ceilingMs, region, span: { startMs, endMs } };
}

function toFlowSeries(read: FilesRead<RegionTies>, plan: Plan): FlowSeries {
  const { region, span } = plan;
  const { neighbors, sources } = neighborsIn(read, region.key, span);
  const rows: Interval[] = [];
  for (let { startMs } = span; startMs < span.endMs; startMs += HOUR_MS) {
    const hour = (startMs - span.startMs) / HOUR_MS;
    if (neighbors.some(({ mw }) => !Number.isNaN(mw[hour]))) {
      rows.push({ startMs, lengthSec: 3600 });
    }
  }
  // Neighbors that are listed without any figure come from a report too, so they make a segment.
  const segment = (): Segment<Interval> => ({
    basis: 'eia_as_reported',
    nativeLengthSec: 3600,
    revision: 'not_stated',
    rows,
    sources,
    span: {
      startMs: Math.min(...neighbors.map(({ startMs }) => startMs)),
      endMs: Math.max(...neighbors.map(({ endMs }) => endMs)),
    },
  });
  return {
    baseMs: span.startMs,
    neighbors,
    segments: neighbors.length > 0 ? [segment()] : [],
    gaps: explainHoles(holesIn(rows, region), reasonsFor(read, plan)),
  };
}

export interface FlowReaderDeps {
  readonly budget: CacheBudget;
  readonly pacers: Pick<Pacers, 'eiaFiles' | 'heavyParse'>;
}

/** `EiaService.flows`, with a cache of its own. */
export function createFlowReader({ budget, pacers }: FlowReaderDeps): EiaService['flows'] {
  const files = createHalfYearFiles<RegionTies>({
    budgets: { recent: budget, older: budget },
    pacers,
  });
  return async (regions, call) => {
    const plans = regions.map((region) => planFor(region, call.rowsPerSeries));
    const wanted = plans.flatMap(({ region: { endMs, ...region }, span }) => {
      const startMs = Math.max(region.startMs, span.startMs);
      const own = { ...region, startMs, endMs: Math.min(endMs, span.endMs) };
      return own.startMs < own.endMs ? [own] : [];
    });
    const history = { firstHalf: FIRST_HALF, nowMs: Date.now() };
    const read: FilesRead<RegionTies> =
      wanted.length > 0
        ? await readHalfYears(files, FLOW_FILES, wanted, history, call)
        : { results: new Map() };
    return new Map(plans.map((plan) => [plan.region.key, toFlowSeries(read, plan)]));
  };
}
