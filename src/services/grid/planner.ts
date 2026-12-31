/**
 * @fileoverview Chooses, for each region and kind of data, which hours the operator's own feed
 * serves and which come from EIA, and joins the two: no hour twice, and none missing without a gap.
 * @module services/grid/planner
 */

import { internalError } from '@cyanheads/mcp-ts-core/errors';
import type { OperatorRegistry } from '@/services/operators/registry.js';
import { addDays, dayBounds, localDate, localDates } from './clock.js';
import { hourlyLoad } from './intervals.js';
import { cut, endOf, hourOf, isStop, mergeSources } from './series.js';
import type {
  CallScope,
  EiaService,
  Gap,
  GenerationRow,
  Interval,
  LoadRow,
  OperatorId,
  OperatorModule,
  Planner,
  RegionRef,
  Segment,
  Series,
  SourceId,
  SourceRef,
  Span,
  Window,
} from './types.js';

const HOUR_MS = 3_600_000;

export interface PlannerDeps {
  readonly eia: EiaService;
  readonly operators: OperatorRegistry;
}

type DataKind = Parameters<OperatorModule['coverage']>[0];

/** The operator whose own feed covers a region, and the time it covers. */
export function ownFeed(
  operators: OperatorRegistry,
  kind: DataKind,
  region: RegionRef,
  nowMs: number,
): { covered: Span; operator: OperatorModule } | undefined {
  for (const operator of operators.values()) {
    const covered = operator.coverage(kind, region, nowMs);
    if (covered) return { covered, operator };
  }
  return;
}

/* ── The switch ─────────────────────────────────────────────────────── */

/**
 * SPP's demand comes in month-long parts, but its day-ahead forecast is a file a day. They are small,
 * about ten a second, and worth it: the forecast that EIA has for SPP runs several percent high.
 */
export const SPP_LOAD_DAYS = 100;

/**
 * The feeds that take a file for each day, and the most days read of one. A longer window is left to
 * EIA, whose half-year file holds it all. The other feeds have month files, or reach back a day.
 */
const MAX_DAYS: ReadonlyMap<OperatorId, { readonly [Kind in DataKind]?: number }> = new Map([
  ['CAISO', { generation: 31, load: 31 }],
  ['ISO-NE', { generation: 31, load: 14 }],
  ['SPP', { load: SPP_LOAD_DAYS }],
]);

/**
 * The instant from which an operator's own feed serves a window. EIA serves the hours before it, as far
 * as its files go by then.
 */
function switchMs(
  kind: DataKind,
  { covered, operator: { id, timeZone } }: { covered: Span; operator: OperatorModule },
  window: Span,
  nowMs: number,
): number {
  const maxDays = MAX_DAYS.get(id)?.[kind];
  if (maxDays === undefined) return covered.startMs;
  const today = localDate(nowMs, timeZone);
  const past = { startMs: covered.startMs, endMs: dayBounds(today, timeZone).endMs };
  if (localDates(cut(window, past), timeZone).length <= maxDays) return covered.startMs;
  // EIA rewrites its files every day, and they reach the start of the day before yesterday.
  return Math.max(covered.startMs, dayBounds(addDays(today, -2), timeZone).startMs);
}

/** The end of EIA's part that its files haven't reached, when a rewrite of them is late. */
function lateSpan({ gaps }: Series<Interval>, endMs: number): Span {
  let startMs = endMs;
  for (const gap of gaps.toReversed()) {
    const isLate = gap.reason === 'needs_eia_key' || gap.reason === 'not_published_yet';
    if (!isLate || gap.endMs !== startMs) break;
    startMs = gap.startMs;
  }
  return { startMs, endMs };
}

/* ── Series ─────────────────────────────────────────────────────────── */

const isEmpty = ({ endMs, startMs }: Span): boolean => endMs <= startMs;

const overlaps = (a: Span, b: Span): boolean => a.startMs < b.endMs && b.startMs < a.endMs;

const spanOf = (row: Interval): Span => ({ startMs: row.startMs, endMs: endOf(row) });

const countRows = ({ segments }: Series<Interval>): number =>
  segments.reduce((total, { rows }) => total + rows.length, 0);

const withSource = <Row extends Interval>(
  { gaps, segments }: Series<Row>,
  source: SourceId,
): Series<Row> => ({ segments, gaps: gaps.map((gap) => ({ ...gap, source })) });

/** The segments of a series, with only the rows that pass. */
function rowsWhere<Row extends Interval>(
  segments: readonly Segment<Row>[],
  passes: (span: Span) => boolean,
): Segment<Row>[] {
  return segments.flatMap((segment) => {
    const rows = segment.rows.filter((row) => passes(spanOf(row)));
    const [first] = rows;
    const last = rows.at(-1);
    if (!first || !last) return [];
    return [{ ...segment, rows, span: { startMs: first.startMs, endMs: endOf(last) } }];
  });
}

/** Keeps a row with any part in the span, as the sources do at the edges of a window. */
const partOf = <Row extends Interval>(
  { gaps, segments }: Series<Row>,
  span: Span,
): Series<Row> => ({
  segments: rowsWhere(segments, (row) => overlaps(row, span)),
  gaps: gaps.filter((gap) => overlaps(gap, span)).map((gap) => ({ ...gap, ...cut(gap, span) })),
});

/** Joins neighbors that hold the same kind of number, so that two segments mean two kinds. */
function joinLike<Row extends Interval>(segments: readonly Segment<Row>[]): Segment<Row>[] {
  const joined: Segment<Row>[] = [];
  for (const segment of segments) {
    const last = joined.at(-1);
    const isLike =
      last?.basis === segment.basis &&
      last.revision === segment.revision &&
      last.nativeLengthSec === segment.nativeLengthSec &&
      last.sources[0]?.source === segment.sources[0]?.source;
    if (!isLike) {
      joined.push(segment);
      continue;
    }
    joined[joined.length - 1] = {
      ...last,
      rows: [...last.rows, ...segment.rows],
      sources: mergeSources(last.sources, segment.sources),
      span: { startMs: last.span.startMs, endMs: segment.span.endMs },
    };
  }
  return joined;
}

/**
 * Two parts of one window as a series. When reading stopped in the earlier part, the later one goes
 * unused, since `next_start` would otherwise ask for it a second time.
 */
function follow<Row extends Interval>(
  earlier: Series<Row>,
  later: Series<Row>,
  endMs: number,
): Series<Row> {
  const stop = earlier.gaps.find(isStop);
  if (stop) {
    const gaps = earlier.gaps.map((gap) => (gap === stop ? { ...gap, endMs } : gap));
    return { gaps, segments: earlier.segments };
  }
  return {
    gaps: [...earlier.gaps, ...later.gaps],
    segments: joinLike([...earlier.segments, ...later.segments]),
  };
}

/* ── Holes that EIA fills ───────────────────────────────────────────── */

/** These gaps stay visible even when EIA supplies every missing hour. */
const isFeedFailure = ({ reason }: Gap): boolean =>
  reason === 'upstream_unavailable' || reason === 'key_rejected';

/** The whole clock hours that the operator failed on or lacks. A shorter hole stays a gap. */
function hoursToFill(gaps: readonly Gap[], includeForecasts = false): Span[] {
  return gaps
    .filter(
      (gap) =>
        isFeedFailure(gap) ||
        gap.reason === 'missing_upstream' ||
        (includeForecasts && gap.reason === 'not_published_yet'),
    )
    .map(({ endMs, startMs }) => ({
      startMs: Math.ceil(startMs / HOUR_MS) * HOUR_MS,
      endMs: hourOf(endMs),
    }))
    .filter((hours) => !isEmpty(hours));
}

/** The stretches that a series has an answer for: a row, and no gap beside it. */
function answered({ gaps, segments }: Series<Interval>): Span[] {
  const spans: Span[] = [];
  for (const row of segments.flatMap(({ rows }) => rows)) {
    const { endMs, startMs } = spanOf(row);
    if (gaps.some((gap) => overlaps(gap, { endMs, startMs }))) continue;
    const last = spans.at(-1);
    if (last?.endMs === startMs) last.endMs = endMs;
    else spans.push({ startMs, endMs });
  }
  return spans;
}

/**
 * What a filled hour leaves of a gap. The operator's rows may come back after a failure, so that gap
 * stays, marked. What the operator never had is no longer missing.
 */
function afterFill(gap: Gap, filled: readonly Span[]): Gap[] {
  const left: Gap[] = [];
  let { startMs } = gap;
  for (const answer of filled) {
    if (!overlaps(gap, answer)) continue;
    const span = cut(gap, answer);
    left.push({ ...gap, startMs, endMs: span.startMs });
    if (isFeedFailure(gap)) left.push({ ...gap, ...span, filledBy: 'EIA' });
    startMs = span.endMs;
  }
  left.push({ ...gap, startMs });
  return left.filter((part) => !isEmpty(part));
}

/** Keep each published forecast field when EIA supplies the demand for that UTC hour. */
function withOperatorForecasts<Row extends Interval>(
  own: Series<LoadRow>,
  filled: Series<Row>,
): Series<Row> {
  const hours = new Map(
    own.segments.flatMap(({ rows, sources }) => {
      const forecasts = hourlyLoad(rows.filter((row) => row.demandMw === undefined));
      return forecasts.map((row) => [row.startMs, { row, sources }] as const);
    }),
  );
  if (!hours.size) return filled;
  return {
    ...filled,
    segments: filled.segments.map((segment) => {
      if (segment.sources[0]?.source !== 'EIA') return segment;
      const used = new Set<SourceRef>();
      let eiaDayAhead = false;
      const rows = segment.rows.map((row) => {
        if (!('demandMw' in row)) return row;
        const forecast = hours.get(row.startMs);
        if (forecast?.row.dayAheadForecastMw === undefined && 'dayAheadForecastMw' in row)
          eiaDayAhead = true;
        if (!forecast) return row;
        const { dayAheadForecastMw, latestForecastMw } = forecast.row;
        for (const source of forecast.sources) {
          if (source.basis === 'forecast' || !source.supplies) used.add(source);
        }
        return {
          ...row,
          ...(dayAheadForecastMw !== undefined && { dayAheadForecastMw }),
          ...(latestForecastMw !== undefined && { latestForecastMw }),
        };
      });
      if (!used.size) return segment;
      const demand = segment.sources.map((source) => ({
        ...source,
        supplies: eiaDayAhead ? 'demand and day-ahead forecast' : 'demand',
      }));
      const forecasts = Array.from(used, (source) => ({
        ...source,
        basis: 'forecast' as const,
        supplies: source.supplies ?? (source.source === 'MISO' ? 'latest forecast' : 'forecast'),
      }));
      return { ...segment, rows, sources: mergeSources(demand, forecasts) };
    }),
  };
}

/** Puts EIA's hours in place of the operator's holes. */
function fill<Row extends Interval>(
  own: Series<Row>,
  fillers: readonly Series<Row>[],
): Series<Row> {
  const segments: Segment<Row>[] = [];
  const filled: Span[] = [];
  let atMs = Number.NEGATIVE_INFINITY;
  const ownUntil = (endMs: number) =>
    rowsWhere(own.segments, (row) => row.startMs >= atMs && row.endMs <= endMs);
  for (const filler of fillers) {
    for (const span of answered(filler)) {
      segments.push(...ownUntil(span.startMs), ...partOf(filler, span).segments);
      filled.push(span);
      atMs = span.endMs;
    }
  }
  segments.push(...ownUntil(Number.POSITIVE_INFINITY));
  return { gaps: own.gaps.flatMap((gap) => afterFill(gap, filled)), segments: joinLike(segments) };
}

/* ── EIA ────────────────────────────────────────────────────────────── */

/** `Planner['load']` and `Planner['generation']`, by the rows they give. */
type PlannedRead<Row extends Interval> = (
  regions: readonly RegionRef[],
  window: Window,
  source: 'auto' | 'eia',
  call: CallScope,
) => Promise<Map<string, Series<Row>>>;

type EiaRead<Row extends Interval> = (
  regions: readonly RegionRef[],
  window: Window,
  call: CallScope,
) => Promise<ReadonlyMap<string, Series<Row>>>;

type OwnRead<Row extends Interval> = (
  operator: OperatorModule,
  region: RegionRef,
  window: Window,
  call: CallScope,
) => Promise<Series<Row>> | undefined;

const byKey = (regions: readonly RegionRef[]): RegionRef[] => [
  ...new Map(regions.map((region) => [region.key, region])).values(),
];

/** @throws {McpError} `InternalError` when EIA's service leaves out a region it was asked for. */
function seriesOf<Row extends Interval>(
  found: ReadonlyMap<string, Series<Row>>,
  { key }: RegionRef,
): Series<Row> {
  const series = found.get(key);
  if (!series) throw internalError(`EIA gave no series for ${key}.`);
  return withSource(series, 'EIA');
}

/** One region over part of a window. */
interface EiaPart {
  region: RegionRef;
  /** The share of rows of the scope that asked. */
  rowsPerSeries: number;
  span: Span;
}

/** Parts this close are read as one. EIA's files hold half a year, so a day more costs nothing. */
const NEAR_MS = 24 * HOUR_MS;

/** Groups parts whose spans overlap or nearly do, each with the span that holds them all. */
function groupNear(parts: readonly EiaPart[]): { members: EiaPart[]; span: Span }[] {
  const groups: { members: EiaPart[]; span: Span }[] = [];
  for (const part of parts.toSorted((a, b) => a.span.startMs - b.span.startMs)) {
    const last = groups.at(-1);
    if (last && part.span.startMs <= last.span.endMs + NEAR_MS) {
      last.members.push(part);
      last.span.endMs = Math.max(last.span.endMs, part.span.endMs);
    } else {
      groups.push({ members: [part], span: { ...part.span } });
    }
  }
  return groups;
}

/**
 * Reads EIA once for all that a call asks of it at the same moment. The same dates are other instants
 * in each time zone, so regions compared by date come as several windows, hours apart. Read apart,
 * each would download an older half-year file again, since only the regions asked for are kept of it.
 */
function gatherEia<Row extends Interval>(
  read: EiaRead<Row>,
): (parts: readonly EiaPart[], call: CallScope) => Promise<Series<Row>[]> {
  interface Batch {
    found: Promise<ReadonlyMap<EiaPart, Series<Row>>>;
    parts: EiaPart[];
  }
  /** By the call's own signal, which every scope made from it shares. */
  const open = new Map<AbortSignal, Batch>();

  const readAll = async (parts: readonly EiaPart[], call: CallScope) => {
    const groups = await Promise.all(
      groupNear(parts).map(async ({ members, span }) => {
        const regions = byKey(members.map(({ region }) => region));
        // Rows are counted from the start of the read, and a part can begin hours after it.
        const rowsPerSeries = Math.max(
          ...members.map(
            (part) => part.rowsPerSeries + Math.ceil((part.span.startMs - span.startMs) / HOUR_MS),
          ),
        );
        const found = await read(regions, { kind: 'range', ...span }, { ...call, rowsPerSeries });
        return members.map((part) => {
          const series = partOf(seriesOf(found, part.region), part.span);
          return [part, series] as const;
        });
      }),
    );
    return new Map(groups.flat());
  };

  return async (parts, call) => {
    let batch = open.get(call.signal);
    if (!batch) {
      const gathered: EiaPart[] = [];
      // Runs once the code that is asking now has asked for everything.
      const found = Promise.resolve().then(() => {
        open.delete(call.signal);
        return readAll(gathered, call);
      });
      batch = { found, parts: gathered };
      open.set(call.signal, batch);
    }
    batch.parts.push(...parts);
    const found = await batch.found;
    return parts.flatMap((part) => found.get(part) ?? []);
  };
}

/* ── The planner ────────────────────────────────────────────────────── */

/** The ISO-NE feed gives the latest forecast. Keep EIA's day-ahead value by UTC hour. */
function withDayAhead<Row extends Interval>(
  series: Series<Row>,
  eia: Series<LoadRow>,
): Series<Row> {
  const hours = new Map(
    eia.segments.flatMap(({ rows, sources }) =>
      rows.flatMap(({ startMs, dayAheadForecastMw }) =>
        dayAheadForecastMw === undefined
          ? []
          : [[startMs, { dayAheadForecastMw, sources }] as const],
      ),
    ),
  );
  return {
    ...series,
    segments: series.segments.map((segment) => {
      if (segment.sources[0]?.source === 'EIA') return segment;
      const used = new Set<SourceRef>();
      const rows = segment.rows.map((row) => {
        const hour = hours.get(hourOf(row.startMs));
        if (!hour) return row;
        for (const source of hour.sources) used.add(source);
        return { ...row, dayAheadForecastMw: hour.dayAheadForecastMw };
      });
      const added = Array.from(used, (source) => ({
        ...source,
        basis: 'forecast' as const,
        supplies: 'day-ahead forecast',
      }));
      return { ...segment, rows, sources: mergeSources(segment.sources, added) };
    }),
  };
}

/** An entirely unavailable feed can fall back even for a fraction of an hour or a latest read. */
function fallback<Row extends Interval>(series: Series<Row>, eia: Series<Row>): Series<Row> {
  const failed = series.gaps.filter(isFeedFailure);
  if (!failed.length) return eia;
  const covered = answered(eia);
  const gaps = failed.flatMap((gap) => afterFill(gap, covered));
  return { ...eia, gaps: [...gaps, ...eia.gaps].sort((a, b) => a.startMs - b.startMs) };
}

function planKind<Row extends Interval>(
  kind: DataKind,
  operators: OperatorRegistry,
  readOwn: OwnRead<Row>,
  readEia: EiaRead<Row>,
): PlannedRead<Row> {
  const gather = gatherEia(readEia);

  const own = async (
    operator: OperatorModule,
    region: RegionRef,
    window: Window,
    call: CallScope,
  ): Promise<Series<Row>> => {
    const series = await readOwn(operator, region, window, call);
    if (!series) throw internalError(`${operator.id} covers ${kind} but doesn't read it.`);
    return withSource(series, operator.id);
  };

  const eiaPart = async (region: RegionRef, span: Span, call: CallScope): Promise<Series<Row>> => {
    const { rowsPerSeries } = call;
    const [series] = isEmpty(span) ? [] : await gather([{ region, rowsPerSeries, span }], call);
    return series ?? { gaps: [], segments: [] };
  };

  /** The operator's part of a window, with its holes filled. */
  const ownPart = async (
    operator: OperatorModule,
    region: RegionRef,
    span: Span,
    call: CallScope,
  ): Promise<Series<Row>> => {
    const isone = operator.id === 'ISO-NE';
    const [series, hourly] = await Promise.all([
      own(operator, region, { kind: 'range', ...span }, call),
      isone && kind === 'load' ? eiaPart(region, span, call) : undefined,
    ]);
    if (isone && !series.segments.length && !series.gaps.some(isStop)) {
      return fallback(series, hourly ?? (await eiaPart(region, span, call)));
    }
    const { rowsPerSeries } = call;
    const holes = hoursToFill(series.gaps, hourly !== undefined).map((hours) => ({
      region,
      rowsPerSeries,
      span: hours,
    }));
    if (hourly) {
      // A failed day can still have ISO-NE forecasts. Keep the same edge-hour fallback as
      // an empty reply, without replacing any native readings or forecasts for hours to come.
      const onlyPastForecasts =
        !series.gaps.some(isStop) &&
        series.segments.every(({ rows }) =>
          rows.every((row) => !('demandMw' in row) && endOf(row) <= Date.now()),
        );
      const fillers = onlyPastForecasts ? [hourly] : holes.map((hole) => partOf(hourly, hole.span));
      const joined = fillers.length ? withOperatorForecasts(series, fill(series, fillers)) : series;
      return withDayAhead(joined, hourly);
    }
    if (!holes.length) return series;
    const filled = fill(series, await gather(holes, call));
    return kind === 'load' ? withOperatorForecasts(series, filled) : filled;
  };

  const readRange = async (
    region: RegionRef,
    window: Span,
    source: 'auto' | 'eia',
    nowMs: number,
    call: CallScope,
  ): Promise<Series<Row>> => {
    const feed = source === 'auto' ? ownFeed(operators, kind, region, nowMs) : undefined;
    if (!feed) return eiaPart(region, window, call);
    const { covered, operator } = feed;
    const fromMs = switchMs(kind, feed, window, nowMs);
    const before = { startMs: window.startMs, endMs: Math.min(window.endMs, fromMs) };
    const after = { startMs: Math.max(window.startMs, fromMs), endMs: window.endMs };
    if (isEmpty(before)) return ownPart(operator, region, after, call);

    /** A later part of the operator's, with the rows of the series that the parts before it leave. */
    const ownRest = (span: Span, rowsPerSeries: number): Promise<Series<Row>> | Series<Row> => {
      if (isEmpty(span)) return { gaps: [], segments: [] };
      if (rowsPerSeries > 0) return ownPart(operator, region, span, { ...call, rowsPerSeries });
      return { gaps: [{ ...span, reason: 'row_ceiling', source: operator.id }], segments: [] };
    };
    // EIA's rows come first, one an hour.
    const eiaRows = Math.ceil((before.endMs - hourOf(before.startMs)) / HOUR_MS);
    const [earlier, later] = await Promise.all([
      eiaPart(region, before, call),
      ownRest(after, call.rowsPerSeries - eiaRows),
    ]);
    const late = cut(lateSpan(earlier, before.endMs), covered);
    const lateDays = localDates(late, operator.timeZone).length;
    if (lateDays === 0 || lateDays > (MAX_DAYS.get(operator.id)?.[kind] ?? 0)) {
      return follow(earlier, later, window.endMs);
    }
    // EIA's file has the forecast for hours whose demand it lacks. The operator has both.
    const known = partOf(earlier, { startMs: window.startMs, endMs: late.startMs });
    const rowsLeft = call.rowsPerSeries - countRows(known) - countRows(later);
    const between = await ownRest(late, rowsLeft);
    return follow(follow(known, between, late.endMs), later, window.endMs);
  };

  const readLatest = async (
    regions: readonly RegionRef[],
    source: 'auto' | 'eia',
    nowMs: number,
    call: CallScope,
  ): Promise<Map<string, Series<Row>>> => {
    const window = { kind: 'latest' } as const;
    const feeds = regions.map((region) => ({
      region,
      operator: source === 'auto' ? ownFeed(operators, kind, region, nowMs)?.operator : undefined,
    }));
    const others = feeds.flatMap(({ operator, region }) => (operator ? [] : [region]));
    const fromEia = others.length > 0 ? readEia(others, window, call) : undefined;
    const series = await Promise.all(
      feeds.map(async ({ operator, region }) => {
        let found = operator
          ? await own(operator, region, window, call)
          : fromEia && seriesOf(await fromEia, region);
        if (found && operator?.id === 'ISO-NE') {
          const latest = found.segments.at(-1)?.rows.at(-1);
          if (!latest) {
            const eia = seriesOf(await readEia([region], window, call), region);
            found = fallback(found, eia);
          } else if (kind === 'load') {
            found = withDayAhead(found, await eiaPart(region, spanOf(latest), call));
          }
        }
        return found && ([region.key, found] as const);
      }),
    );
    return new Map(series.filter((entry) => entry !== undefined));
  };

  return async (regions, window, source, call) => {
    const nowMs = Date.now();
    const distinct = byKey(regions);
    if (window.kind === 'latest') return readLatest(distinct, source, nowMs, call);
    return new Map(
      await Promise.all(
        distinct.map(
          async (region) =>
            [region.key, await readRange(region, window, source, nowMs, call)] as const,
        ),
      ),
    );
  };
}

/**
 * EIA serves a whole window for `source: 'eia'`, and where no operator in use covers the region.
 * Otherwise it serves the hours before the operator's feed begins, and whole hours that the operator
 * fails on or lacks. Every gap names the source that was asked.
 */
export function createPlanner({ eia, operators }: PlannerDeps): Planner {
  return {
    generation: planKind<GenerationRow>(
      'generation',
      operators,
      (operator, ...rest) => operator.generation?.(...rest),
      (...args) => eia.generation(...args),
    ),
    load: planKind<LoadRow>(
      'load',
      operators,
      (operator, ...rest) => operator.load?.(...rest),
      (...args) => eia.load(...args),
    ),
  };
}
