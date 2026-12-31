/**
 * @fileoverview SPP's generation, demand, and forecasts, each joined from the files that hold a window.
 * @module services/operators/spp-grid
 */

import {
  addDays,
  dayBounds,
  localDate,
  localDates,
  wallAt,
  wallOnDate,
  wallToUtc,
} from '@/services/grid/clock.js';
import { cut, endOf, type Why } from '@/services/grid/series.js';
import type {
  CallScope,
  GenerationRow,
  Interval,
  LoadRow,
  RenewableForecastRow,
  Series,
  SourceRef,
  Span,
} from '@/services/grid/types.js';
import {
  checkLastBreak,
  eachLine,
  findColumns,
  numberAt,
  splitCells,
  splitRow,
} from '@/services/net/csv.js';
import { fetchFrom, lastModifiedMs, type SourceRequest } from '@/services/net/fetch.js';
import { readUnits, UnitCache, type UnitResult } from '@/services/net/unit-cache.js';
import { withGapForecasts } from './load-rows.js';
import { sourceRef } from './reply.js';
import {
  type Area,
  createMix,
  demandIn,
  generationIn,
  type MixBlock,
  type MixPlan,
} from './spp-mix.js';
import {
  ceilTo,
  DAY_MS,
  dailyFilesStartMs,
  FIVE_MIN_MS,
  fileUrl,
  floorTo,
  HOUR_MS,
  parseUsTime,
  SECOND_MS,
  type SppDeps,
  stampOf,
  TTL_MS,
  ZONE,
} from './spp-portal.js';
import {
  emptyPart,
  endParts,
  isEmpty,
  MISSING,
  NOT_YET,
  type Part,
  readableSpan,
  stoppedAt,
  toSeries,
  type Unit,
} from './spp-series.js';

/** How long one file usually takes. */
const FILE_COST_MS = 1_000;

/** Forecast and actual load, or forecast wind and solar, by the start of the hour. */
type ForecastHours = ReadonlyMap<number, readonly [number | undefined, number | undefined]>;

interface ForecastFile {
  readonly areas: ReadonlyMap<string, ForecastHours>;
  readonly source: SourceRef;
}

/** The two hourly forecasts SPP rewrites each hour, 24 hours back and 7 days ahead. */
const FORECASTS = {
  load: {
    share: 'mtlf-vs-actual',
    prefix: 'OP-MTLF',
    name: 'load forecast',
    columns: { first: 'MTLF', second: 'Averaged Actual' },
  },
  renewables: {
    share: 'midterm-resource-forecast',
    prefix: 'OP-MTRF',
    name: 'wind and solar forecast',
    columns: { first: 'Wind Forecast MW', second: 'Solar Forecast MW' },
  },
} as const;

type ForecastKind = keyof typeof FORECASTS;

/** How far the newest forecast reaches. */
export const FORECAST_AHEAD_MS = 7 * DAY_MS;
/** Hours to go back for the newest file, which appears about five minutes into its hour. */
const NEWEST_TRIES = 3;

/**
 * The time in a forecast file's name. SPP names a file for the end of the hour before the one it was
 * made in, with a `d` when that hour was the second pass of the one repeated in autumn. So the files
 * of that night are 0100, 0200, 0200d, and 0300, and those of the night in spring are 0200 and 0400.
 */
function forecastStamp(fileMs: number): string {
  const hourMs = fileMs - HOUR_MS;
  const wall = wallAt(hourMs, ZONE);
  return `${stampOf(wall + HOUR_MS)}${wallToUtc(wall, ZONE) === hourMs ? '' : 'd'}`;
}

function createForecasts({ budgets, pacers: { spp } }: SppDeps) {
  const forecasts = new UnitCache<ForecastFile | undefined>(budgets.loadAndGeneration);

  const readForecast = (
    call: CallScope,
    kind: ForecastKind,
    fileMs: number,
  ): Promise<ForecastFile | undefined> => {
    const { columns: names, name, prefix, share } = FORECASTS[kind];
    const [year, month, day] = localDate(fileMs, ZONE).split('-');
    const hour = stampOf(wallAt(fileMs, ZONE)).slice(8, 10);
    const request: SourceRequest = {
      report: `SPP ${name}, ${localDate(fileMs, ZONE)} ${hour}:00 Central`,
      url: fileUrl(share, `/${year}/${month}/${day}/${prefix}-${forecastStamp(fileMs)}.csv`),
      costMs: FILE_COST_MS,
      expect: [404],
    };
    const { report } = request;
    return forecasts.read(call, {
      key: request.url,
      costMs: FILE_COST_MS,
      ttlMs: (file) => (file ? TTL_MS.day : TTL_MS.newest),
      bytes: (file) =>
        [...(file?.areas.values() ?? [])].reduce((sum, { size }) => sum + 100 * size, 1_000),
      load: (scope) =>
        fetchFrom(spp, scope, request, async (reply) => {
          if (!reply.ok) return;
          const areas = new Map<string, Map<number, [number | undefined, number | undefined]>>();
          let header: string[] | undefined;
          let columns: ReturnType<typeof readForecastHeader> | undefined;
          const text = await reply.text();
          checkLastBreak(text, report);
          eachLine(text, (line) => {
            if (!header || !columns) {
              header = splitCells(line);
              columns = readForecastHeader(header, report, names);
              return;
            }
            const cells = splitRow(line, header, report);
            const values: [number | undefined, number | undefined] = [
              numberAt(cells, columns.first),
              numberAt(cells, columns.second),
            ];
            if (values.every((value) => value === undefined)) return;
            // Before SPP's western area joined, the files had no column for it.
            const baa = columns.area === undefined ? 'SPP' : (cells[columns.area] ?? '');
            const hours = areas.get(baa) ?? new Map();
            areas.set(baa, hours);
            hours.set(parseUsTime(cells[columns.gmtEnd] ?? '', report) - HOUR_MS, values);
          });
          return { areas, source: sourceRef('SPP', request, lastModifiedMs(reply)) };
        }),
    });
  };

  const readNewest = async (
    call: CallScope,
    kind: ForecastKind,
    nowMs: number,
  ): Promise<ForecastFile | undefined> => {
    for (let back = 0; back < NEWEST_TRIES; back++) {
      const file = await readForecast(call, kind, floorTo(nowMs, HOUR_MS) - back * HOUR_MS);
      if (file) return file;
    }
    return;
  };

  /** The files that forecast each day of a span: the one made at 10:00 Central the day before. */
  const dayAhead = (
    call: CallScope,
    kind: ForecastKind,
    span: Span,
    nowMs: number,
  ): (Unit<ForecastFile | undefined> & { date: string })[] =>
    localDates(span, ZONE).flatMap((date) => {
      const fileMs = wallToUtc(wallOnDate(addDays(date, -1), 10 * 60), ZONE);
      if (fileMs > nowMs || fileMs < dailyFilesStartMs(nowMs)) return [];
      return [{ date, span: dayBounds(date, ZONE), read: () => readForecast(call, kind, fileMs) }];
    });

  /** The newest file, when the span reaches into the 24 hours it looks back, or past them. */
  const newestUnit = (
    call: CallScope,
    kind: ForecastKind,
    { endMs, startMs }: Span,
    nowMs: number,
  ): Unit<ForecastFile | undefined> | undefined =>
    endMs > nowMs - DAY_MS
      ? {
          span: { startMs: Math.max(startMs, nowMs - DAY_MS), endMs },
          read: () => readNewest(call, kind, nowMs),
        }
      : undefined;

  return { dayAhead, newestUnit };
}

function readForecastHeader(
  cells: readonly string[],
  report: string,
  names: { first: string; second: string },
) {
  return findColumns(cells, report, { gmtEnd: 'GMTIntervalEnd', ...names }, { area: 'BAA' });
}

export function createGrid(deps: SppDeps) {
  return { ...createForecasts(deps), ...createMix(deps) };
}

type Grid = ReturnType<typeof createGrid>;

/** What the units of a call gave, and where reading stopped. */
interface Readings {
  resultOf<T>(unit: Unit<T> | undefined): UnitResult<T> | undefined;
  stop: Part<never> | undefined;
}

/** Reads units of any kind as one series, oldest first. */
async function readTogether(
  call: CallScope,
  units: readonly Unit<unknown>[],
  atOnce: number,
): Promise<Readings> {
  const inOrder = units.toSorted((a, b) => a.span.startMs - b.span.startMs);
  const results = await readUnits(call, inOrder, atOnce, (unit) => unit.read());
  const byUnit = new Map(inOrder.map((unit, index) => [unit, results[index]]));
  return {
    // A unit's result has the type its own `read` gave.
    resultOf: <T>(unit: Unit<T> | undefined) =>
      unit && (byUnit.get(unit) as UnitResult<T> | undefined),
    stop: stoppedAt(inOrder, results),
  };
}

const readValue = <T>(result: UnitResult<T> | undefined): T | undefined =>
  result?.ok ? result.value : undefined;

const failureOf = (result: UnitResult<unknown> | undefined): Why | undefined =>
  result && !result.ok ? result.failed : undefined;

/** A row that began before a span is still part of it. */
const withRowBefore = ({ endMs, startMs }: Span): Span => ({
  startMs: startMs - FIVE_MIN_MS + 1,
  endMs,
});

/** The mix of a span, up to where the files that still grow begin. */
function mixHistory<Row extends Interval>(
  { units }: MixPlan,
  { resultOf }: Readings,
  rowsIn: (block: MixBlock, span: Span) => Row[],
): Part<Row>[] {
  return units.map((unit) => {
    const result = resultOf(unit);
    const block = readValue(result);
    return {
      rows: block ? rowsIn(block, withRowBefore(unit.span)) : [],
      sources: block ? [block.source] : [],
      span: unit.span,
      why: failureOf(result) ?? MISSING,
    };
  });
}

/** The mix since the start of yesterday: a file that ends hours ago, and one of the last two hours. */
function mixTail<Row extends Interval>(
  { live, recent }: MixPlan,
  { resultOf }: Readings,
  startMs: number,
  rowsIn: (block: MixBlock, span: Span) => Row[],
): {
  liveBlock?: MixBlock;
  liveRows: Row[];
  recentBlock?: MixBlock;
  recentEndMs: number;
  recentRows: Row[];
} {
  const recentBlock = readValue(resultOf(recent));
  const liveBlock = readValue(resultOf(live));
  const recentEndMs = Math.max(startMs, recentBlock?.table.endMs ?? startMs);
  const early = withRowBefore({ startMs, endMs: recentEndMs });
  const later = {
    startMs: Math.max(early.startMs, recentEndMs),
    endMs: Number.POSITIVE_INFINITY,
  };
  return {
    recentEndMs,
    recentRows: recentBlock ? rowsIn(recentBlock, early) : [],
    liveRows: liveBlock ? rowsIn(liveBlock, later) : [],
    ...(recentBlock && { recentBlock }),
    ...(liveBlock && { liveBlock }),
  };
}

export async function readGeneration(
  grid: Grid,
  atOnce: number,
  area: Area,
  window: Span,
  nowMs: number,
  call: CallScope,
): Promise<Series<GenerationRow>> {
  const historyMs = dayBounds(area.firstDate.generation, ZONE).startMs;
  const { after, before, span } = readableSpan(window, historyMs, FIVE_MIN_MS, call);
  if (isEmpty(span)) return toSeries('telemetry', [before, after], window);
  const plan = grid.planMix(call, area, span, nowMs);
  const { live, recent, recentMs, units } = plan;
  const readings = await readTogether(
    call,
    [...units, recent, live].filter((unit) => unit !== undefined),
    atOnce,
  );
  const startMs = Math.max(span.startMs, recentMs);
  const tail = mixTail(plan, readings, startMs, generationIn);
  const { liveBlock, liveRows, recentBlock, recentEndMs, recentRows } = tail;
  const liveMs = liveRows[0]?.startMs ?? span.endMs;
  const liveWhy = failureOf(readings.resultOf(live)) ?? NOT_YET;
  const parts = [
    before,
    ...mixHistory(plan, readings, generationIn),
    {
      rows: recentRows,
      sources: recentBlock ? [recentBlock.source] : [],
      span: { startMs, endMs: recentEndMs },
      why: MISSING,
    },
    emptyPart(
      { startMs: recentEndMs, endMs: liveMs },
      failureOf(readings.resultOf(recent)) ?? liveWhy,
    ),
    {
      rows: liveRows,
      sources: liveBlock ? [liveBlock.source] : [],
      span: { startMs: liveMs, endMs: span.endMs },
      why: NOT_YET,
    },
    after,
  ];
  return toSeries('telemetry', endParts(parts, readings.stop), window);
}

/**
 * Demand every 5 minutes. Between the two mix files it comes from the hourly actuals of the newest
 * forecast file, and hours to come have only forecasts.
 */
export async function readLoad(
  grid: Grid,
  atOnce: number,
  area: Area,
  window: Span,
  nowMs: number,
  call: CallScope,
): Promise<Series<LoadRow>> {
  const historyMs = dayBounds(area.firstDate.load, ZONE).startMs;
  const { after, before, span } = readableSpan(window, historyMs, FIVE_MIN_MS, call);
  if (isEmpty(span)) return toSeries('telemetry', [before, after], window);
  const plan = grid.planMix(call, area, span, nowMs);
  const { live, recent, recentMs, units } = plan;
  const dayAhead = grid.dayAhead(call, 'load', span, nowMs);
  const newest = grid.newestUnit(call, 'load', span, nowMs);
  const readings = await readTogether(
    call,
    [...units, recent, live, newest, ...dayAhead].filter((unit) => unit !== undefined),
    atOnce,
  );

  const newestFile = readValue(readings.resultOf(newest));
  const newestHours = newestFile?.areas.get(area.baa);
  const newestDemand = newestFile && {
    ...newestFile.source,
    supplies: 'latest forecast and hourly demand',
  };
  const newestForecast: SourceRef | undefined = newestFile && {
    ...newestFile.source,
    basis: 'forecast',
    supplies: 'latest forecast',
  };
  const dayAheadHours = new Map<number, { mw: number; source: SourceRef }>();
  for (const unit of dayAhead) {
    const file = readValue(readings.resultOf(unit));
    if (!file) continue;
    const source: SourceRef = {
      ...file.source,
      basis: 'forecast',
      supplies: 'day-ahead forecast',
    };
    for (const [startMs, [mw]] of file.areas.get(area.baa) ?? []) {
      const isOwnDay = startMs >= unit.span.startMs && startMs < unit.span.endMs;
      if (mw !== undefined && isOwnDay) dayAheadHours.set(startMs, { mw, source });
    }
  }

  /** Adds each row's forecasts, and lists the reports the part drew on. */
  const toPart = (
    rows: readonly LoadRow[],
    demandSources: Iterable<SourceRef | undefined>,
    partSpan: Span,
    why: Why,
  ): Part<LoadRow> => {
    const sources = new Set([...demandSources].filter((source) => source !== undefined));
    const latestSource = newestDemand && sources.has(newestDemand) ? newestDemand : newestForecast;
    const withForecasts = rows.map((row): LoadRow => {
      const hourMs = floorTo(row.startMs, HOUR_MS);
      const early = dayAheadHours.get(hourMs);
      const latestForecastMw = newestHours?.get(hourMs)?.[0];
      if (early) sources.add(early.source);
      if (latestForecastMw !== undefined && latestSource) sources.add(latestSource);
      return {
        ...row,
        ...(early && { dayAheadForecastMw: early.mw }),
        ...(latestForecastMw !== undefined && { latestForecastMw }),
      };
    });
    return { rows: withForecasts.filter(hasLoad), sources: [...sources], span: partSpan, why };
  };
  const asDemand = (source: SourceRef | undefined): SourceRef | undefined =>
    source && { ...source, supplies: 'demand' };

  const history = mixHistory(plan, readings, demandIn).map((part) =>
    toPart(part.rows, part.sources.map(asDemand), part.span, part.why),
  );

  const startMs = Math.max(span.startMs, recentMs);
  const tail = mixTail(plan, readings, startMs, demandIn);
  const { liveBlock, liveRows, recentBlock, recentEndMs, recentRows } = tail;
  const recentDemand = asDemand(recentBlock?.source);
  const liveDemand = asDemand(liveBlock?.source);
  // The files change over on whole hours, so that no hour is counted in both lengths.
  const hourlyMs = Math.max(startMs, recentBlock ? floorTo(recentEndMs, HOUR_MS) : startMs);
  const firstLive = liveRows[0];
  const lastLive = liveRows.at(-1);
  const liveMs = firstLive && Math.max(hourlyMs, ceilTo(firstLive.startMs, HOUR_MS));
  const hourlyEndMs = Math.max(hourlyMs, liveMs ?? floorTo(nowMs, HOUR_MS));
  const hourly: LoadRow[] = [];
  const hourlySources = new Set<SourceRef | undefined>();
  for (let ms = floorTo(hourlyMs, HOUR_MS); ms < Math.min(hourlyEndMs, span.endMs); ms += HOUR_MS) {
    const demandMw = newestHours?.get(ms)?.[1];
    const isInHour = (row: LoadRow) => floorTo(row.startMs, HOUR_MS) === ms;
    const choices: [SourceRef | undefined, LoadRow[]][] =
      demandMw === undefined
        ? [
            [recentDemand, recentRows.filter(isInHour)],
            [liveDemand, liveRows.filter(isInHour)],
          ]
        : [[newestDemand, [{ startMs: ms, lengthSec: 3600, demandMw }]]];
    for (const [source, rows] of choices) {
      hourly.push(...rows);
      if (rows.length > 0) hourlySources.add(source);
    }
  }
  const aheadMs = Math.max(hourlyEndMs, lastLive ? endOf(lastLive) : hourlyEndMs);
  const ahead: LoadRow[] = [];
  for (let ms = aheadMs; ms < span.endMs; ) {
    const lengthMs = ms % HOUR_MS === 0 ? HOUR_MS : FIVE_MIN_MS;
    ahead.push({ startMs: ms, lengthSec: lengthMs / SECOND_MS });
    ms += lengthMs;
  }
  const newestWhy = failureOf(readings.resultOf(newest)) ?? NOT_YET;
  const liveFailure = failureOf(readings.resultOf(live));
  const thisHourEndMs = Math.min(span.endMs, Math.max(aheadMs, ceilTo(nowMs, HOUR_MS)));
  const parts = [
    before,
    ...history,
    toPart(
      recentRows.filter((row) => row.startMs < hourlyMs),
      [recentDemand],
      { startMs, endMs: hourlyMs },
      MISSING,
    ),
    toPart(
      hourly,
      hourlySources,
      { startMs: hourlyMs, endMs: hourlyEndMs },
      // Any of the three files could have had these hours.
      failureOf(readings.resultOf(recent)) ??
        failureOf(readings.resultOf(newest)) ??
        liveFailure ??
        NOT_YET,
    ),
    toPart(
      liveRows.filter((row) => row.startMs >= hourlyEndMs),
      [liveDemand],
      { startMs: hourlyEndMs, endMs: aheadMs },
      MISSING,
    ),
    // The hour in progress has demand in the file of the last two hours only.
    toPart(
      ahead.filter((row) => row.startMs < thisHourEndMs),
      [],
      { startMs: aheadMs, endMs: thisHourEndMs },
      liveFailure ?? newestWhy,
    ),
    toPart(
      ahead.filter((row) => row.startMs >= thisHourEndMs),
      [],
      { startMs: thisHourEndMs, endMs: span.endMs },
      newestWhy,
    ),
    after,
  ];
  const series = toSeries(
    'telemetry',
    endParts(parts, readings.stop),
    window,
    // An hour in progress can do without demand only while its file answers.
    (row) => row.demandMw !== undefined || (liveFailure ? row.startMs : endOf(row)) > nowMs,
  );
  return withGapForecasts(
    series,
    (ms) => {
      const early = dayAheadHours.get(ms);
      const latestForecastMw = newestHours?.get(ms)?.[0];
      if (!early && latestForecastMw === undefined) return;
      return {
        ...(early && { dayAheadForecastMw: early.mw }),
        ...(latestForecastMw !== undefined && { latestForecastMw }),
        sources: [
          ...(early ? [early.source] : []),
          ...(latestForecastMw !== undefined && newestForecast ? [newestForecast] : []),
        ],
      };
    },
    nowMs,
  );
}

const hasLoad = ({ dayAheadForecastMw, demandMw, latestForecastMw }: LoadRow): boolean =>
  demandMw !== undefined || dayAheadForecastMw !== undefined || latestForecastMw !== undefined;

/** Cuts a series down to its newest row that passes. */
export function newestRow<Row extends Interval>(
  { gaps, segments }: Series<Row>,
  passes: (row: Row) => boolean,
): Series<Row> {
  const segment = segments.findLast(({ rows }) => rows.some(passes));
  const row = segment?.rows.findLast(passes);
  if (!segment || !row) return { gaps, segments: [] };
  const span = { startMs: row.startMs, endMs: endOf(row) };
  return { gaps: [], segments: [{ ...segment, rows: [row], span }] };
}

/** Two rows an hour where both forecasts are out: the one of the morning before, and the newest. */
export async function readRenewables(
  grid: Grid,
  atOnce: number,
  area: Area,
  window: Span,
  nowMs: number,
  call: CallScope,
): Promise<Series<RenewableForecastRow>> {
  // An hour can have two rows, which the ceiling has to count.
  const { after, before, span } = readableSpan(window, dailyFilesStartMs(nowMs), HOUR_MS / 2, call);
  if (isEmpty(span)) return toSeries('forecast', [before, after], window);
  const dayAhead = grid.dayAhead(call, 'renewables', span, nowMs);
  const newest = grid.newestUnit(call, 'renewables', span, nowMs);
  const units = [newest, ...dayAhead].filter((unit) => unit !== undefined);
  const readings = await readTogether(call, units, atOnce);
  const newestFile = readValue(readings.resultOf(newest));
  const newestFailure = failureOf(readings.resultOf(newest));
  /** Hours whose day-ahead forecast could not be read. The newest one's row doesn't settle them. */
  const lacksDayAhead = new Set<number>();
  const parts = localDates(span, ZONE).map((date): Part<RenewableForecastRow> => {
    const day = cut(dayBounds(date, ZONE), span);
    const early = readings.resultOf(dayAhead.find((unit) => unit.date === date));
    const files = [
      { file: readValue(early), forecast: 'day_ahead' as const },
      { file: newestFile, forecast: 'latest' as const },
    ];
    const rows: RenewableForecastRow[] = [];
    const sources = new Set<SourceRef>();
    for (let startMs = floorTo(day.startMs, HOUR_MS); startMs < day.endMs; startMs += HOUR_MS) {
      for (const { file, forecast } of files) {
        const hour = file?.areas.get(area.baa)?.get(startMs);
        if (!file || !hour) continue;
        const [windMw, solarMw] = hour;
        sources.add(file.source);
        if (failureOf(early)) lacksDayAhead.add(startMs);
        rows.push({
          startMs,
          lengthSec: 3600,
          forecast,
          ...(windMw !== undefined && { windMw }),
          ...(solarMw !== undefined && { solarMw }),
        });
      }
    }
    const isPast = day.endMs <= nowMs;
    const why = failureOf(early) ?? (isPast ? MISSING : (newestFailure ?? NOT_YET));
    return { rows, sources: [...sources], span: day, why };
  });
  return toSeries(
    'forecast',
    endParts([before, ...parts, after], readings.stop),
    window,
    (row) => !lacksDayAhead.has(row.startMs) && !(newestFailure && endOf(row) > nowMs),
  );
}
