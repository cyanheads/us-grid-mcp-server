/**
 * @fileoverview Demand, forecasts, interchange, and generation for every authority in Form EIA-930:
 * EIA's half-year files, then its API for later hours when there is a key.
 * @module services/eia/eia-service
 */

import { FUELS } from '@/services/grid/fuels.js';
import { holesIn } from '@/services/grid/intervals.js';
import { currentInterval, hourOf } from '@/services/grid/series.js';
import type {
  Basis,
  CallScope,
  EiaService,
  Gap,
  GenerationRow,
  Interval,
  LoadRow,
  RegionRef,
  Segment,
  Series,
  SourceRef,
  Span,
  Window,
} from '@/services/grid/types.js';
import type { Pacers } from '@/services/net/pacers.js';
import { CacheBudget } from '@/services/net/unit-cache.js';
import { aggregateHours, type Combine, combineGeneration, combineLoad } from './aggregate-hours.js';
import { byRespondent } from './aggregates.js';
import type { EiaFileKind } from './columns.js';
import { API_START_MS, type ApiRows, createEiaApi, type EiaApi } from './eia-api.js';
import {
  createEiaFiles,
  EIA_FILES,
  hourValue,
  isDemandEstimated,
  isFuelEstimated,
  type RegionHours,
} from './eia-files.js';
import {
  beforeHistory,
  DAY_MS,
  EARLIEST_MIDNIGHT_MS,
  explainHoles,
  type FilesRead,
  failedHours,
  type HalfYear,
  HOUR_MS,
  halfYearAt,
  halfYearStart,
  readHalfYears,
  whereTimeRanOut,
} from './half-years.js';
import { createFlowReader } from './interchange-files.js';

const MB = 1_000_000;

export interface EiaBudgets {
  /** The newest half-year file, every authority and sub-region. */
  readonly currentFile: CacheBudget;
  /** Files of flows, apart from the others so that they never push out the current demand. */
  readonly flowFiles: CacheBudget;
  /** Older files, with all members for aggregate reads. */
  readonly olderFiles: CacheBudget;
}

export function createEiaBudgets(): EiaBudgets {
  return {
    currentFile: new CacheBudget(24 * MB),
    flowFiles: new CacheBudget(8 * MB),
    // A full US48 history needs 180 MB of columns. Evicting its first half causes
    // a new download of every half-year, in order, on each subsequent page.
    olderFiles: new CacheBudget(256 * MB),
  };
}

export interface EiaDeps {
  /** Adds the hours after the files end. */
  readonly apiKey?: string | undefined;
  readonly budgets: EiaBudgets;
  readonly pacers: Pick<Pacers, 'eiaApi' | 'eiaFiles' | 'heavyParse'>;
}

/** How far back the API is asked for its newest hour. */
const LATEST_REACH_MS = 48 * HOUR_MS;

/** What differs between demand and generation. */
interface DataKind<Row extends Interval> {
  /** Whether a row settles its hour. One that doesn't is returned beside a gap. */
  answers(row: Row, nowMs: number): boolean;
  /** Where the API stops having anything to ask for. */
  apiEndMs(nowMs: number): number;
  combine: Combine<Row>;
  firstHalf: Record<EiaFileKind, HalfYear>;
  /** False for a row with nothing to show. */
  hasValues(row: Row): boolean;
  isMeasured(row: Row): boolean;
  /** Where a key stops adding anything, for a region this far ahead of UTC. */
  keyEndMs(nowMs: number, utcOffsetMs: number): number;
  /** The end of a region's last hour with measured values. */
  measuredEndMs(region: RegionHours): number | undefined;
  readApi(
    api: EiaApi,
    regions: readonly RegionRef[],
    span: Span,
    call: CallScope,
  ): Promise<ApiRows<Row>>;
  rowAt(region: RegionHours, hour: number, startMs: number): Row;
}

const LOAD: DataKind<LoadRow> = {
  combine: combineLoad,
  firstHalf: { BALANCE: halfYearAt(Date.UTC(2015, 6)), SUBREGION: halfYearAt(Date.UTC(2018, 6)) },
  answers: ({ dayAheadForecastMw, demandMw, startMs }, nowMs) =>
    demandMw !== undefined || (dayAheadForecastMw !== undefined && startMs + HOUR_MS > nowMs),
  apiEndMs: () => Number.POSITIVE_INFINITY,
  hasValues: ({ dayAheadForecastMw, demandMw }) =>
    demandMw !== undefined || dayAheadForecastMw !== undefined,
  isMeasured: ({ demandMw }) => demandMw !== undefined,
  // Authorities file tomorrow's forecast today.
  keyEndMs: (nowMs, utcOffsetMs) =>
    (Math.floor((nowMs + utcOffsetMs) / DAY_MS) + 2) * DAY_MS - utcOffsetMs,
  measuredEndMs: ({ demandEndMs }) => demandEndMs,
  readApi: (api, regions, span, call) => api.load(regions, span, call),
  rowAt: (region, hour, startMs) => {
    const demandMw = hourValue(region, 'demand', hour);
    const dayAheadForecastMw = hourValue(region, 'forecast', hour);
    const netInterchangeMw = hourValue(region, 'interchange', hour);
    const reportedDemandMw = hourValue(region, 'reportedDemand', hour);
    return {
      startMs,
      lengthSec: 3600,
      ...(demandMw !== undefined && { demandMw }),
      ...(dayAheadForecastMw !== undefined && { dayAheadForecastMw }),
      ...(netInterchangeMw !== undefined && { netInterchangeMw }),
      ...(isDemandEstimated(region, hour) && { estimated: true }),
      ...(reportedDemandMw !== undefined && { reportedDemandMw }),
    };
  },
};

const GENERATION: DataKind<GenerationRow> = {
  combine: combineGeneration,
  firstHalf: { BALANCE: halfYearAt(Date.UTC(2018, 6)), SUBREGION: halfYearAt(Date.UTC(2018, 6)) },
  answers: () => true,
  apiEndMs: (nowMs) => hourOf(nowMs) + HOUR_MS,
  hasValues: ({ mw }) => Object.keys(mw).length > 0,
  isMeasured: () => true,
  keyEndMs: (nowMs) => hourOf(nowMs) + HOUR_MS,
  measuredEndMs: ({ generationEndMs }) => generationEndMs,
  readApi: (api, regions, span, call) => api.generation(regions, span, call),
  rowAt: (region, hour, startMs) => {
    const mw: GenerationRow['mw'] = {};
    for (const fuel of FUELS) {
      const value = hourValue(region, fuel, hour);
      if (value !== undefined) mw[fuel] = value;
    }
    const eiaTotalMw = hourValue(region, 'eiaTotal', hour);
    const estimatedFuels = FUELS.filter((fuel) => isFuelEstimated(region, fuel, hour));
    return {
      startMs,
      lengthSec: 3600,
      mw,
      ...(eiaTotalMw !== undefined && { eiaTotalMw }),
      ...(estimatedFuels.length > 0 && { estimatedFuels }),
    };
  },
};

const isWhole = ({ subRegion }: RegionRef): boolean => subRegion === undefined;
const isPart = ({ subRegion }: RegionRef): boolean => subRegion !== undefined;

/** Merges spans that touch, oldest first. */
function joinSpans(spans: readonly Span[]): Span[] {
  const joined: Span[] = [];
  for (const { startMs, endMs } of spans.toSorted((a, b) => a.startMs - b.startMs)) {
    const last = joined.at(-1);
    if (last && startMs <= last.endMs) last.endMs = Math.max(last.endMs, endMs);
    else joined.push({ startMs, endMs });
  }
  return joined;
}

/** Whether hours that failed are a region's: its own, or those of a page for every region. */
const isFor = (hours: { key?: string }, key: string): boolean =>
  hours.key === undefined || hours.key === key;

/** Rows read together. */
interface Batch<Row> {
  basis: Basis;
  rows: readonly Row[];
  sources: readonly SourceRef[];
}

/** Puts batches in time order, and joins neighbors on the same basis into one segment. */
function toSegments<Row extends Interval>(batches: readonly Batch<Row>[]): Segment<Row>[] {
  const segments: Segment<Row>[] = [];
  const inOrder = batches
    .flatMap((batch) => {
      const [first] = batch.rows;
      const last = batch.rows.at(-1);
      if (!first || !last) return [];
      return [{ ...batch, span: { startMs: first.startMs, endMs: last.startMs + HOUR_MS } }];
    })
    .sort((a, b) => a.span.startMs - b.span.startMs);
  for (const { basis, rows, sources, span } of inOrder) {
    const last = segments.at(-1);
    if (last?.basis === basis) {
      last.rows = [...last.rows, ...rows];
      last.sources = [...new Set([...last.sources, ...sources])];
      last.span = { startMs: last.span.startMs, endMs: span.endMs };
    } else {
      segments.push({
        basis,
        nativeLengthSec: 3600,
        revision: 'not_stated',
        rows,
        sources,
        span,
      });
    }
  }
  return segments;
}

/** What the files gave for one region. */
interface RegionFiles<Row> {
  /** Measured hours, and hours before the last of them that have only a forecast. */
  batches: Batch<Row>[];
  /** The hours of files that couldn't be read. */
  failed: Gap[];
  /** Forecasts past the last measured hour. */
  forecasts: Batch<Row>[];
  /** Set when the window comes near the newest files and they know the region. */
  tail?: Tail;
}

interface Tail {
  /** The region's midnight after the last day on which any authority has demand. */
  dayEndMs: number;
  /** The end of the region's last measured hour. */
  startMs: number;
  /** Local time minus UTC. */
  utcOffsetMs: number;
}

function regionInFiles<Row extends Interval>(
  data: DataKind<Row>,
  basis: Basis,
  key: string,
  read: FilesRead<RegionHours>,
  span: Span,
): RegionFiles<Row> {
  const { recentFrom = Number.POSITIVE_INFINITY, results } = read;
  let demandDaysEndWall = 0;
  let last: { measuredEndMs: number; utcOffsetMs: number } | undefined;
  for (const [half, result] of results) {
    // Files that still grow are kept whole, so they speak for every authority.
    if (!result.ok || half < recentFrom) continue;
    const { regions } = result.value;
    for (const { demandDaysEndWall: wall = 0 } of regions.values()) {
      demandDaysEndWall = Math.max(demandDaysEndWall, wall);
    }
    const region = regions.get(key);
    const measuredEndMs = region && data.measuredEndMs(region);
    if (region && measuredEndMs !== undefined) {
      last = { measuredEndMs, utcOffsetMs: region.utcOffsetMs };
    }
  }
  const tail = last && {
    startMs: last.measuredEndMs,
    utcOffsetMs: last.utcOffsetMs,
    // The offset is the one at the region's last row, so a clock change since then moves this by an
    // hour. It only decides which of two reasons that hour is given.
    dayEndMs: Math.max(last.measuredEndMs, demandDaysEndWall - last.utcOffsetMs),
  };

  const batches: Batch<Row>[] = [];
  const forecasts: Batch<Row>[] = [];
  for (const result of results.values()) {
    const region = result.ok ? result.value.regions.get(key) : undefined;
    if (!result.ok || !region) continue;
    const { baseMs, source } = result.value;
    const measured: Row[] = [];
    const later: Row[] = [];
    const endMs = Math.min(region.endMs, span.endMs);
    let startMs = Math.max(region.startMs, hourOf(span.startMs));
    for (; startMs < endMs; startMs += HOUR_MS) {
      const row = data.rowAt(region, (startMs - baseMs) / HOUR_MS, startMs);
      if (!data.hasValues(row)) continue;
      (tail && startMs >= tail.startMs ? later : measured).push(row);
    }
    batches.push({ basis, rows: measured, sources: [source] });
    forecasts.push({ basis, rows: later, sources: [source] });
  }
  return { batches, failed: failedHours(read, key), forecasts, ...(tail && { tail }) };
}

export function createEiaService({ apiKey, budgets, pacers }: EiaDeps): EiaService {
  const files = createEiaFiles({ budgets, pacers });
  const api = apiKey === undefined ? undefined : createEiaApi(apiKey, pacers.eiaApi);

  /** The newest measured hour the API has. `undefined` when EIA refuses the key. */
  const readLatest = async <Row extends Interval>(
    withKey: EiaApi,
    data: DataKind<Row>,
    regions: readonly RegionRef[],
    nowMs: number,
    call: CallScope,
  ): Promise<Map<string, Series<Row>> | undefined> => {
    const endMs = hourOf(nowMs) + HOUR_MS;
    const reach = { startMs: endMs - LATEST_REACH_MS, endMs };
    const read = await data.readApi(withKey, regions, reach, call);
    if (read.isRefused) return;
    return new Map(
      regions.map(({ key }): [string, Series<Row>] => {
        const row = read.rows.get(key)?.findLast(data.isMeasured);
        // Hours that failed can hide a newer one only after the newest that was read.
        const failed = read.failures.findLast(
          (hours) => isFor(hours, key) && (!row || hours.endMs > row.startMs),
        )?.failed;
        if (failed || !row) {
          const gap: Gap = { ...reach, ...(failed ?? { reason: 'not_published_yet' }) };
          return [key, { segments: [], gaps: [gap] }];
        }
        const rows = [row];
        const batch: Batch<Row> = { basis: 'eia_as_reported', rows, sources: read.sourcesOf(rows) };
        return [key, { segments: toSegments([batch]), gaps: [] }];
      }),
    );
  };

  /** Serves regions that share their files: all of them whole authorities, or all sub-regions. */
  const readRange = async <Row extends Interval>(
    withKey: EiaApi | undefined,
    data: DataKind<Row>,
    fileKind: EiaFileKind,
    regions: readonly RegionRef[],
    window: Span,
    nowMs: number,
    call: CallScope,
  ): Promise<Map<string, Series<Row>>> => {
    const firstHalf = data.firstHalf[fileKind];
    const historyMs = halfYearStart(firstHalf) + EARLIEST_MIDNIGHT_MS;
    const startMs = Math.max(window.startMs, historyMs);
    const ceilingMs = hourOf(startMs) + call.rowsPerSeries * HOUR_MS;
    const span = { startMs, endMs: Math.min(window.endMs, ceilingMs) };
    const asked = regions.map((region) => ({ ...region, ...span }));
    const kind = EIA_FILES[fileKind];
    const needsWhole = regions.some(({ authority }) => byRespondent.has(authority));
    const read: FilesRead<RegionHours> =
      span.startMs < span.endMs
        ? await readHalfYears(
            files,
            needsWhole ? { ...kind, isWhole: () => true } : kind,
            asked,
            { firstHalf, nowMs },
            call,
          )
        : { results: new Map() };
    // A sub-region file has one demand column, with nothing adjusted in it.
    const basis = fileKind === 'BALANCE' ? 'eia_adjusted' : 'eia_as_reported';
    const apiSpan = {
      startMs: Math.max(API_START_MS, hourOf(span.startMs)),
      endMs: Math.min(Math.ceil(span.endMs / HOUR_MS) * HOUR_MS, data.apiEndMs(nowMs)),
    };
    const answers = regions.map((region) => {
      const aggregate = byRespondent.get(region.authority);
      const inFiles: RegionFiles<Row> = aggregate
        ? aggregateHours(read, span, call, { ...region, timeZone: aggregate.timeZone }, data)
        : regionInFiles(data, basis, region.key, read, span);
      const { failed, tail } = inFiles;
      /** The hours to ask the API for: those past the files, and those of files that failed. */
      const wanted = [
        ...failed.filter(({ reason }) => reason === 'upstream_unavailable'),
        ...(tail ? [{ startMs: tail.startMs, endMs: Number.POSITIVE_INFINITY }] : []),
      ]
        .map((hours) => ({
          startMs: Math.max(hours.startMs, apiSpan.startMs),
          endMs: Math.min(hours.endMs, apiSpan.endMs),
        }))
        .filter((hours) => hours.startMs < hours.endMs);
      return { inFiles, region, wanted };
    });

    const fromApi: ApiRows<Row>[] = [];
    let isKeyWorking = withKey !== undefined;
    const isOutOfTime = answers.some(({ inFiles: { failed } }) =>
      failed.some(({ reason }) => reason === 'time_budget'),
    );
    if (withKey && !isOutOfTime) {
      for (const hours of joinSpans(answers.flatMap(({ wanted }) => wanted))) {
        const asked = answers.filter(({ wanted }) =>
          wanted.some((own) => own.startMs < hours.endMs && hours.startMs < own.endMs),
        );
        const given = await data.readApi(
          withKey,
          asked.map(({ region }) => region),
          hours,
          call,
        );
        fromApi.push(given);
        if (given.isRefused) {
          isKeyWorking = false;
          break;
        }
      }
    }

    return new Map(
      answers.map(({ inFiles, region: { key }, wanted }) => {
        const { batches, failed, forecasts, tail } = inFiles;
        const added = fromApi.map(({ rows, sourcesOf }): Batch<Row> => {
          const isWanted = ({ startMs: ms }: Row) =>
            wanted.some((own) => own.startMs <= ms && ms < own.endMs);
          const own = (rows.get(key) ?? []).filter((row) => data.hasValues(row) && isWanted(row));
          return { basis: 'eia_as_reported', rows: own, sources: sourcesOf(own) };
        });
        const hasLaterRows = added.some(({ rows }) =>
          rows.some((row) => tail && row.startMs >= tail.startMs),
        );

        const { startMs: windowStartMs, endMs } = window;
        const reasons: Gap[] = [
          { startMs: windowStartMs, endMs, reason: 'missing_upstream' },
          beforeHistory(read, key, firstHalf, windowStartMs),
        ];
        if (tail) reasons.push({ startMs: tail.startMs, endMs, reason: 'not_published_yet' });
        if (tail && !isKeyWorking) {
          reasons.push({
            startMs: tail.dayEndMs,
            // Nobody has the hours after that yet.
            endMs: Math.min(endMs, data.keyEndMs(nowMs, tail.utcOffsetMs)),
            reason: 'needs_eia_key',
            availableThroughMs: tail.startMs,
          });
        }
        reasons.push(
          ...failed,
          ...fromApi.flatMap(({ failures }) =>
            failures
              .filter((hours) => isFor(hours, key))
              .map(({ endMs, failed: why, startMs }) => ({ startMs, endMs, ...why })),
          ),
          { startMs: ceilingMs, endMs, reason: 'row_ceiling' },
        );
        const stop = whereTimeRanOut(reasons);
        if (stop) reasons.push({ ...stop, endMs });

        const kept = [...batches, ...added, ...(hasLaterRows ? [] : forecasts)].map((batch) => ({
          ...batch,
          rows: stop ? batch.rows.filter((row) => row.startMs < stop.startMs) : batch.rows,
        }));
        const segments = toSegments(kept);
        const settled = segments.flatMap(({ rows }) =>
          rows.filter((row) => data.answers(row, nowMs)),
        );
        const within = reasons.map((gap) => ({ ...gap, endMs: Math.min(gap.endMs, endMs) }));
        return [key, { segments, gaps: explainHoles(holesIn(settled, window), within) }];
      }),
    );
  };

  const serve = async <Row extends Interval>(
    data: DataKind<Row>,
    fileKind: EiaFileKind,
    regions: readonly RegionRef[],
    window: Window,
    call: CallScope,
  ): Promise<Map<string, Series<Row>>> => {
    if (regions.length === 0) return new Map();
    const nowMs = Date.now();
    if (window.kind === 'range') {
      return readRange(api, data, fileKind, regions, window, nowMs, call);
    }
    const latest = api && (await readLatest(api, data, regions, nowMs, call));
    if (latest) return latest;
    // The files have nothing near now. Reading them says how far they run.
    const hour = { startMs: hourOf(nowMs), endMs: hourOf(nowMs) + HOUR_MS };
    const range = await readRange(undefined, data, fileKind, regions, hour, nowMs, call);
    return new Map(Array.from(range, ([key, { gaps }]) => [key, { segments: [], gaps }]));
  };

  return {
    load: async (regions, window, call) => {
      const [whole, parts] = await Promise.all([
        serve(LOAD, 'BALANCE', regions.filter(isWhole), window, call),
        serve(LOAD, 'SUBREGION', regions.filter(isPart), window, call),
      ]);
      return new Map([...whole, ...parts]);
    },
    generation: async (regions, window, call) => {
      const whole = await serve(GENERATION, 'BALANCE', regions.filter(isWhole), window, call);
      // EIA publishes no fuel mix below an authority.
      const { startMs, endMs } = window.kind === 'range' ? window : currentInterval(HOUR_MS);
      const none: Series<GenerationRow> = {
        segments: [],
        gaps: [{ startMs, endMs, reason: 'missing_upstream' }],
      };
      return new Map([...whole, ...regions.filter(isPart).map(({ key }) => [key, none] as const)]);
    },
    flows: createFlowReader({ budget: budgets.flowFiles, pacers }),
  };
}
