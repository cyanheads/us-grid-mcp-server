/**
 * @fileoverview Demand, forecasts, interchange, and generation for every authority in Form EIA-930:
 * EIA's half-year files, then its API for later hours when there is a key.
 * @module services/eia/eia-service
 */

import { FUELS } from '@/services/grid/fuels.js';
import { holesIn } from '@/services/grid/intervals.js';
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
import { CacheBudget, readUnits, type UnitResult } from '@/services/net/unit-cache.js';
import type { EiaFileKind } from './columns.js';
import { API_START_MS, type ApiRows, createEiaApi, type EiaApi } from './eia-api.js';
import {
  createEiaFiles,
  type EiaFile,
  type EiaFiles,
  type HalfYear,
  HOUR_MS,
  halfYearAt,
  halfYearStart,
  hourValue,
  isDemandEstimated,
  isFuelEstimated,
  type RegionHours,
} from './eia-files.js';

const MB = 1_000_000;
const DAY_MS = 24 * HOUR_MS;

export interface EiaBudgets {
  /** The newest half-year file, every authority and sub-region. */
  readonly currentFile: CacheBudget;
  /** Older files, only the authorities that were asked for. */
  readonly olderFiles: CacheBudget;
}

export function createEiaBudgets(): EiaBudgets {
  return { currentFile: new CacheBudget(24 * MB), olderFiles: new CacheBudget(24 * MB) };
}

export interface EiaDeps {
  /** Adds the hours after the files end. */
  readonly apiKey?: string | undefined;
  readonly budgets: EiaBudgets;
  readonly pacers: Pick<Pacers, 'eiaApi' | 'eiaFiles' | 'heavyParse'>;
}

/** A file's dates are local, so it begins and ends 4 to 8 hours after midnight in UTC. */
const EARLIEST_MIDNIGHT_MS = 4 * HOUR_MS;
const LATEST_MIDNIGHT_MS = 8 * HOUR_MS;

/**
 * How far into a half-year the file before it is read too. Some sub-regions lag by weeks, so their
 * last hour can still be in the older file.
 */
const SETTLING_MS = 30 * 24 * HOUR_MS;

/** How far back the API is asked for its newest hour. */
const LATEST_REACH_MS = 48 * HOUR_MS;

/** What differs between demand and generation. */
interface DataKind<Row extends Interval> {
  /** Whether a row settles its hour. One that doesn't is returned beside a gap. */
  answers(row: Row, nowMs: number): boolean;
  /** Where the API stops having anything to ask for. */
  apiEndMs(nowMs: number): number;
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
  firstHalf: { BALANCE: halfYearAt(Date.UTC(2018, 6)), SUBREGION: halfYearAt(Date.UTC(2018, 6)) },
  answers: () => true,
  apiEndMs: (nowMs) => floorHour(nowMs) + HOUR_MS,
  hasValues: ({ mw }) => Object.keys(mw).length > 0,
  isMeasured: () => true,
  keyEndMs: (nowMs) => floorHour(nowMs) + HOUR_MS,
  measuredEndMs: ({ generationEndMs }) => generationEndMs,
  readApi: (api, regions, span, call) => api.generation(regions, span, call),
  rowAt: (region, hour, startMs) => {
    const mw: GenerationRow['mw'] = {};
    for (const fuel of FUELS) {
      const value = hourValue(region, fuel, hour);
      if (value !== undefined) mw[fuel] = value;
    }
    const estimatedFuels = FUELS.filter((fuel) => isFuelEstimated(region, fuel, hour));
    return { startMs, lengthSec: 3600, mw, ...(estimatedFuels.length > 0 && { estimatedFuels }) };
  },
};

function floorHour(ms: number): number {
  return Math.floor(ms / HOUR_MS) * HOUR_MS;
}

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

/**
 * Gives each hole the reason that applies to it, or several where it crosses from one to another.
 * `reasons` may overlap: the last one that covers an hour wins.
 */
function explainHoles(holes: readonly Span[], reasons: readonly Gap[]): Gap[] {
  return holes.flatMap((hole) => {
    const edges = reasons
      .flatMap(({ startMs, endMs }) => [startMs, endMs])
      .filter((ms) => ms > hole.startMs && ms < hole.endMs)
      .sort((a, b) => a - b);
    const gaps: Gap[] = [];
    let startMs = hole.startMs;
    let previous: Gap | undefined;
    for (const endMs of [...edges, hole.endMs]) {
      const reason = reasons.findLast((span) => span.startMs <= startMs && endMs <= span.endMs);
      const last = gaps.at(-1);
      if (last && reason === previous) last.endMs = endMs;
      else if (reason && startMs < endMs) gaps.push({ ...reason, startMs, endMs });
      previous = reason;
      startMs = endMs;
    }
    return gaps;
  });
}

/** Rows from one report. */
interface Batch<Row> {
  basis: Basis;
  rows: readonly Row[];
  source: SourceRef;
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
  for (const { basis, rows, source, span } of inOrder) {
    const last = segments.at(-1);
    if (last?.basis === basis) {
      last.rows = [...last.rows, ...rows];
      last.sources = [...new Set([...last.sources, source])];
      last.span = { startMs: last.span.startMs, endMs: span.endMs };
    } else {
      segments.push({
        basis,
        nativeLengthSec: 3600,
        revision: 'not_stated',
        rows,
        sources: [source],
        span,
      });
    }
  }
  return segments;
}

interface FilesRead {
  /** The first half-year whose file still grows. Absent when the window ends before it. */
  recentFrom?: HalfYear;
  /** In time order. A half-year without a file yet has no entry. */
  results: ReadonlyMap<HalfYear, UnitResult<EiaFile>>;
}

/** Reads the files that hold a span, and the newest ones when the span comes near them. */
async function readFiles(
  files: EiaFiles,
  kind: EiaFileKind,
  regions: readonly RegionRef[],
  span: Span,
  { firstHalf, nowMs }: { firstHalf: HalfYear; nowMs: number },
  call: CallScope,
): Promise<FilesRead> {
  const newest = halfYearAt(nowMs - EARLIEST_MIDNIGHT_MS);
  const recentFrom = nowMs < halfYearStart(newest) + SETTLING_MS ? newest - 1 : newest;
  const isRecent = span.endMs > halfYearStart(recentFrom) + EARLIEST_MIDNIGHT_MS;

  const halvesFrom = (firstWall: number, lastWall: number): HalfYear[] => {
    const first = Math.max(firstHalf, halfYearAt(firstWall));
    const last = Math.min(newest, halfYearAt(lastWall));
    return Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => first + index);
  };
  const lastMs = span.endMs - 1;
  /** With an hour of the span in at least one time zone, and in all of them. */
  const possible = halvesFrom(span.startMs - LATEST_MIDNIGHT_MS, lastMs - EARLIEST_MIDNIGHT_MS);
  const certain = new Set(
    halvesFrom(span.startMs - EARLIEST_MIDNIGHT_MS, lastMs - LATEST_MIDNIGHT_MS),
  );
  if (isRecent) for (let half = recentFrom; half <= newest; half++) certain.add(half);
  const lastPossible = possible.at(-1);
  if (certain.size === 0 && lastPossible !== undefined) certain.add(lastPossible);

  const authorities = [...new Set(regions.map(({ authority }) => authority))];
  const read = new Map<HalfYear, UnitResult<EiaFile | undefined>>();
  const readAll = async (halves: readonly HalfYear[]) => {
    const results = await readUnits(call, halves, files.atOnce, (half) =>
      files.read({ authorities, half, isRecent: half >= recentFrom, kind }, call),
    );
    for (const [index, result] of results.entries()) read.set(halves[index] ?? newest, result);
  };
  await readAll([...certain].sort((a, b) => a - b));

  // A window that begins or ends at a local midnight between two files needs both only in some time
  // zones. Where a region begins and ends in the file already read shows which.
  const reaches = (half: HalfYear, isReached: (region: RegionHours) => boolean) => {
    const result = read.get(half);
    return regions.every(({ key }) => {
      const region = result?.ok ? result.value?.regions.get(key) : undefined;
      return region !== undefined && isReached(region);
    });
  };
  const isNeeded = (half: HalfYear) =>
    certain.has(half + 1)
      ? !reaches(half + 1, ({ startMs }) => startMs <= span.startMs)
      : !reaches(half - 1, ({ endMs }) => endMs >= span.endMs);
  await readAll(possible.filter((half) => !certain.has(half) && isNeeded(half)));

  const results = new Map<HalfYear, UnitResult<EiaFile>>();
  let stopped: UnitResult<EiaFile> | undefined;
  for (const [half, result] of [...read].sort(([a], [b]) => a - b)) {
    if (!stopped && !result.ok && result.failed.reason === 'time_budget') stopped = result;
    if (stopped) results.set(half, stopped);
    else if (!result.ok) results.set(half, result);
    else if (result.value) results.set(half, { ok: true, value: result.value });
  }
  return { results, ...(isRecent && { recentFrom }) };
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
  { recentFrom, results }: FilesRead,
  span: Span,
): RegionFiles<Row> {
  const regionIn = (half: HalfYear) => {
    const result = results.get(half);
    return result?.ok ? result.value.regions.get(key) : undefined;
  };
  const failed: Gap[] = [];
  let demandDaysEndWall = 0;
  let last: { measuredEndMs: number; utcOffsetMs: number } | undefined;
  for (const [half, result] of results) {
    const isGrowing = recentFrom !== undefined && half >= recentFrom;
    if (result.ok) {
      if (!isGrowing) continue;
      demandDaysEndWall = Math.max(demandDaysEndWall, result.value.demandDaysEndWall ?? 0);
      const region = regionIn(half);
      const measuredEndMs = region && data.measuredEndMs(region);
      if (region && measuredEndMs !== undefined) {
        last = { measuredEndMs, utcOffsetMs: region.utcOffsetMs };
      }
    } else {
      const lastMidnightMs = halfYearStart(half + 1) + LATEST_MIDNIGHT_MS;
      failed.push({
        ...result.failed,
        startMs: regionIn(half - 1)?.endMs ?? halfYearStart(half) + EARLIEST_MIDNIGHT_MS,
        endMs:
          isGrowing && !results.has(half + 1)
            ? Number.POSITIVE_INFINITY
            : Math.min(regionIn(half + 1)?.startMs ?? lastMidnightMs, lastMidnightMs),
      });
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
  for (const [half, result] of results) {
    const region = regionIn(half);
    if (!result.ok || !region) continue;
    const { baseMs, source } = result.value;
    const measured: Row[] = [];
    const later: Row[] = [];
    const endMs = Math.min(region.endMs, span.endMs);
    let startMs = Math.max(region.startMs, floorHour(span.startMs));
    for (; startMs < endMs; startMs += HOUR_MS) {
      const row = data.rowAt(region, (startMs - baseMs) / HOUR_MS, startMs);
      if (!data.hasValues(row)) continue;
      (tail && startMs >= tail.startMs ? later : measured).push(row);
    }
    batches.push({ basis, rows: measured, source });
    forecasts.push({ basis, rows: later, source });
  }
  return { batches, failed, forecasts, ...(tail && { tail }) };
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
    const endMs = floorHour(nowMs) + HOUR_MS;
    const reach = { startMs: endMs - LATEST_REACH_MS, endMs };
    const read = await data.readApi(withKey, regions, reach, call);
    if (read.isRefused) return;
    const failed = read.failures.at(-1)?.failed;
    return new Map(
      regions.map(({ key }): [string, Series<Row>] => {
        const row = read.rows.get(key)?.findLast(data.isMeasured);
        if (failed || !row) {
          const gap: Gap = { ...reach, ...(failed ?? { reason: 'not_published_yet' }) };
          return [key, { segments: [], gaps: [gap] }];
        }
        const batch: Batch<Row> = { basis: 'eia_as_reported', rows: [row], source: read.source };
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
    const ceilingMs = floorHour(startMs) + call.rowsPerSeries * HOUR_MS;
    const span = { startMs, endMs: Math.min(window.endMs, ceilingMs) };
    const read: FilesRead =
      span.startMs < span.endMs
        ? await readFiles(files, fileKind, regions, span, { firstHalf, nowMs }, call)
        : { results: new Map() };
    // A sub-region file has one demand column, with nothing adjusted in it.
    const basis = fileKind === 'BALANCE' ? 'eia_adjusted' : 'eia_as_reported';
    const apiSpan = {
      startMs: Math.max(API_START_MS, floorHour(span.startMs)),
      endMs: Math.min(Math.ceil(span.endMs / HOUR_MS) * HOUR_MS, data.apiEndMs(nowMs)),
    };
    const answers = regions.map((region) => {
      const inFiles = regionInFiles(data, basis, region.key, read, span);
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
        const added = fromApi.map(({ rows, source }): Batch<Row> => {
          const isWanted = ({ startMs: ms }: Row) =>
            wanted.some((own) => own.startMs <= ms && ms < own.endMs);
          const own = (rows.get(key) ?? []).filter((row) => data.hasValues(row) && isWanted(row));
          return { basis: 'eia_as_reported', rows: own, source };
        });
        const hasLaterRows = added.some(({ rows }) =>
          rows.some((row) => tail && row.startMs >= tail.startMs),
        );

        const { startMs: windowStartMs, endMs } = window;
        const reasons: Gap[] = [
          { startMs: windowStartMs, endMs, reason: 'missing_upstream' },
          {
            startMs: windowStartMs,
            endMs: firstHourMs(read.results.get(firstHalf), key) ?? historyMs,
            reason: 'before_history',
          },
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
            failures.map(({ failed: why, ...hours }) => ({ ...hours, ...why })),
          ),
          { startMs: ceilingMs, endMs, reason: 'row_ceiling' },
        );
        // Reading stops for good at the first of these, whatever is known past it.
        const [stop] = reasons
          .filter(({ reason }) => reason === 'time_budget')
          .sort((a, b) => a.startMs - b.startMs);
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
    const hour = { startMs: floorHour(nowMs), endMs: floorHour(nowMs) + HOUR_MS };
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
      const hourMs = floorHour(Date.now());
      const { startMs, endMs } =
        window.kind === 'range' ? window : { startMs: hourMs, endMs: hourMs + HOUR_MS };
      const none: Series<GenerationRow> = {
        segments: [],
        gaps: [{ startMs, endMs, reason: 'missing_upstream' }],
      };
      return new Map([...whole, ...regions.filter(isPart).map(({ key }) => [key, none] as const)]);
    },
  };
}

/**
 * Where a region begins in a source's first file. One that joined later than the file's first day is
 * missing until then, not older than the source.
 */
function firstHourMs(result: UnitResult<EiaFile> | undefined, key: string): number | undefined {
  if (!result?.ok) return;
  const region = result.value.regions.get(key);
  return region && Math.min(region.startMs, result.value.baseMs + LATEST_MIDNIGHT_MS);
}
