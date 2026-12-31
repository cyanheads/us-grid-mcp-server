/**
 * @fileoverview Turns native intervals into clock hours, and a series into its summary. Every mean
 * is weighted by interval length, because some sources publish uneven intervals. Nothing is rounded.
 * Rows are in time order and don't overlap, as the modules return them.
 * @module services/grid/intervals
 */

import type { Emissions } from './emissions.js';
import type { Fuel, GenerationRow, Interval, LoadRow, PriceRow, Series, Span } from './types.js';

const SECOND_MS = 1000;
const HOUR_SEC = 3600;
const HOUR_MS = HOUR_SEC * SECOND_MS;
const MINUTE_MS = 60 * SECOND_MS;

function endOf(row: Interval): number {
  return row.startMs + row.lengthSec * SECOND_MS;
}

/** A mean weighted by time. A missing value adds neither value nor time. */
class TimeMean {
  #seconds = 0;
  #sum = 0;

  add(value: number | undefined, seconds: number): void {
    if (value === undefined) return;
    this.#sum += value * seconds;
    this.#seconds += seconds;
  }

  get value(): number | undefined {
    return this.#seconds > 0 ? this.#sum / this.#seconds : undefined;
  }
}

/** A row, and how much of its time counts: what falls in one hour, or in a window. */
interface Part<Row> {
  row: Row;
  seconds: number;
}

/** The mean of each named field over the parts that have it. A field none has stays absent. */
function meansOf<Field extends string>(
  parts: readonly Part<{ readonly [Name in Field]?: number }>[],
  fields: readonly Field[],
): Partial<Record<Field, number>> {
  const means: Partial<Record<Field, number>> = {};
  for (const field of fields) {
    const mean = new TimeMean();
    for (const { row, seconds } of parts) mean.add(row[field], seconds);
    if (mean.value !== undefined) means[field] = mean.value;
  }
  return means;
}

function secondsIn(parts: readonly Part<unknown>[]): number {
  return parts.reduce((total, { seconds }) => total + seconds, 0);
}

/**
 * Groups rows by clock hour and merges each group. A row that crosses the hour is divided between
 * the two, so no time is lost or counted twice. Every US market is a whole number of hours from UTC,
 * so a UTC hour is a local hour, and a 25-hour day gives 25.
 */
function toHours<Row extends Interval>(
  rows: readonly Row[],
  merge: (startMs: number, parts: readonly Part<Row>[]) => Row,
): Row[] {
  const hours: { parts: Part<Row>[]; startMs: number }[] = [];
  for (const row of rows) {
    const endMs = endOf(row);
    for (let atMs = row.startMs; atMs < endMs; ) {
      const startMs = Math.floor(atMs / HOUR_MS) * HOUR_MS;
      const untilMs = Math.min(endMs, startMs + HOUR_MS);
      let hour = hours.at(-1);
      if (hour?.startMs !== startMs) {
        hour = { parts: [], startMs };
        hours.push(hour);
      }
      hour.parts.push({ row, seconds: (untilMs - atMs) / SECOND_MS });
      atMs = untilMs;
    }
  }
  return hours.map(({ parts, startMs }) => {
    const [only] = parts;
    // An hourly source's rows pass through as they are, with no arithmetic to disturb a digit.
    const isWhole = parts.length === 1 && only?.row.lengthSec === HOUR_SEC;
    return isWhole && only.row.startMs === startMs ? only.row : merge(startMs, parts);
  });
}

const PRICE_COMPONENTS = ['energy', 'congestion', 'loss', 'ghg'] as const;

/** Every price row has a price, so unlike a component's mean this one always exists. */
function meanPrice(parts: readonly Part<PriceRow>[]): number {
  return parts.reduce((sum, { row, seconds }) => sum + row.price * seconds, 0) / secondsIn(parts);
}

/** Hourly means. `lengthSec` is the time that had prices, so an hour with a hole shows less. */
export function hourlyPrices(rows: readonly PriceRow[]): PriceRow[] {
  return toHours(rows, (startMs, parts) => ({
    startMs,
    lengthSec: secondsIn(parts),
    price: meanPrice(parts),
    ...meansOf(parts, PRICE_COMPONENTS),
  }));
}

/** Hourly means of the clock hours that have all of their prices, which one under way has not. */
export const wholeHourPrices = (rows: readonly PriceRow[]): PriceRow[] =>
  hourlyPrices(rows).filter(({ lengthSec }) => lengthSec === HOUR_SEC);

/**
 * Hourly means. In an hour with any demand, every field is averaged over the intervals that have it,
 * and `lengthSec` counts those, so an hour in progress compares demand with the forecast for the
 * same minutes. An hour with no demand averages its forecasts.
 */
export function hourlyLoad(rows: readonly LoadRow[]): LoadRow[] {
  return toHours(rows, (startMs, parts) => {
    const measured = parts.filter(({ row }) => row.demandMw !== undefined);
    const used = measured.length > 0 ? measured : parts;
    return {
      startMs,
      lengthSec: secondsIn(used),
      ...meansOf(used, ['demandMw', 'dayAheadForecastMw', 'latestForecastMw', 'reportedDemandMw']),
      ...(used.every(({ row }) => row.netInterchangeMw !== undefined) &&
        meansOf(used, ['netInterchangeMw'])),
      ...(used.some(({ row }) => row.estimated) && { estimated: true }),
    };
  });
}

/** A missing estimate anywhere would make the mass look too small. */
function emissionsIn(parts: readonly Part<GenerationRow>[]): Pick<GenerationRow, 'emissions'> {
  let pounds = 0;
  let positiveMwh = 0;
  for (const { row, seconds } of parts) {
    if (!row.emissions) return {};
    const fraction = seconds / row.lengthSec;
    pounds += row.emissions.pounds * fraction;
    positiveMwh += row.emissions.positiveMwh * fraction;
  }
  return { emissions: { pounds, positiveMwh } };
}

/** Hourly means. A fuel is averaged over the intervals that report it. */
export function hourlyGeneration(rows: readonly GenerationRow[]): GenerationRow[] {
  return toHours(rows, (startMs, parts) => {
    const estimated = new Set(parts.flatMap(({ row }) => row.estimatedFuels ?? []));
    return {
      startMs,
      lengthSec: secondsIn(parts),
      mw: Object.fromEntries(meanByFuel(parts)),
      ...emissionsIn(parts),
      ...meansOf(parts, ['importsMw']),
      ...(estimated.size > 0 && { estimatedFuels: [...estimated] }),
    };
  });
}

function fuelsOf(row: GenerationRow): [Fuel, number][] {
  return Object.entries(row.mw) as [Fuel, number][];
}

/** In the order the fuels first appear. */
function meanByFuel(parts: readonly Part<GenerationRow>[]): [Fuel, number][] {
  const means = new Map<Fuel, TimeMean>();
  for (const { row, seconds } of parts) {
    for (const [fuel, mw] of fuelsOf(row)) {
      const mean = means.get(fuel) ?? new TimeMean();
      mean.add(mw, seconds);
      means.set(fuel, mean);
    }
  }
  return [...means].flatMap(([fuel, { value }]) => (value === undefined ? [] : [[fuel, value]]));
}

/** All fuels, storage included and imports not. */
export function totalMw(row: GenerationRow): number {
  return fuelsOf(row).reduce((total, [, mw]) => total + mw, 0);
}

export interface ForecastError {
  basis: 'day_ahead' | 'latest';
  /** Demand minus the forecast. Positive means demand came in above it. */
  errorMw: number;
}

/**
 * Against the day-ahead forecast, or the latest one where there is no day-ahead forecast. Demand that
 * EIA filled in has none: it was never measured, and is often the forecast itself.
 */
export function forecastError(row: LoadRow): ForecastError | undefined {
  const { dayAheadForecastMw, demandMw, estimated, latestForecastMw } = row;
  if (demandMw === undefined || estimated) return;
  if (dayAheadForecastMw !== undefined) {
    return { basis: 'day_ahead', errorMw: demandMw - dayAheadForecastMw };
  }
  return latestForecastMw === undefined
    ? undefined
    : { basis: 'latest', errorMw: demandMw - latestForecastMw };
}

/** How much of the window the summary speaks for. */
export interface Coverage {
  minutesCovered: number;
  minutesExpected: number;
}

const coverageOf = (parts: readonly Part<unknown>[], window: Span): Coverage => ({
  minutesCovered: secondsIn(parts) / 60,
  minutesExpected: (window.endMs - window.startMs) / MINUTE_MS,
});

/** Every row of a series with its time in the window, since an interval can reach past either end. */
function partsIn<Row extends Interval>({ segments }: Series<Row>, window: Span): Part<Row>[] {
  return segments.flatMap(({ rows }) =>
    rows.flatMap((row) => {
      const fromMs = Math.max(row.startMs, window.startMs);
      const seconds = (Math.min(endOf(row), window.endMs) - fromMs) / SECOND_MS;
      return seconds > 0 ? [{ row, seconds }] : [];
    }),
  );
}

export interface PriceSummary extends Coverage {
  intervals: number;
  /** The earliest row on a tie, as is `min`. */
  max: PriceRow;
  mean: number;
  meanCongestion?: number;
  meanEnergy?: number;
  meanGhg?: number;
  meanLoss?: number;
  min: PriceRow;
  negativeIntervals: number;
  negativeMinutes: number;
}

/** Summarizes native rows, so no spike is averaged away. `undefined` when there are none. */
export function summarizePrices(series: Series<PriceRow>, window: Span): PriceSummary | undefined {
  const parts = partsIn(series, window);
  const [first] = parts;
  if (!first) return;
  let max = first.row;
  let min = first.row;
  for (const { row } of parts) {
    if (row.price > max.price) max = row;
    if (row.price < min.price) min = row;
  }
  const negative = parts.filter(({ row }) => row.price < 0);
  const means = meansOf(parts, PRICE_COMPONENTS);
  return {
    intervals: parts.length,
    ...coverageOf(parts, window),
    mean: meanPrice(parts),
    ...(means.energy !== undefined && { meanEnergy: means.energy }),
    ...(means.congestion !== undefined && { meanCongestion: means.congestion }),
    ...(means.loss !== undefined && { meanLoss: means.loss }),
    ...(means.ghg !== undefined && { meanGhg: means.ghg }),
    min,
    max,
    negativeIntervals: negative.length,
    negativeMinutes: secondsIn(negative) / 60,
  };
}

export interface LoadPeak {
  dayAheadForecastMw?: number;
  errorMw?: number;
  /** EIA filled in this interval's demand. */
  estimated?: true;
  mw: number;
  netInterchangeMw?: number;
  startMs: number;
}

export interface ForecastPeak {
  basis: ForecastError['basis'];
  mw: number;
  startMs: number;
}

export interface LoadSummary extends Coverage {
  /** `mixed` when some rows had only the latest forecast to compare with. */
  errorBasis?: ForecastError['basis'] | 'mixed';
  errorRows: number;
  estimatedRows: number;
  /** The highest forecast, taking each interval's newest one. */
  forecastPeak?: ForecastPeak;
  meanAbsoluteErrorMw?: number;
  meanDemandMw?: number;
  meanErrorMw?: number;
  /** Highest demand. The earliest on a tie, as is `forecastPeak`. */
  peak?: LoadPeak;
}

/** The latest forecast of a row, else the one made the day before. */
export function newestForecast({
  dayAheadForecastMw,
  latestForecastMw,
  startMs,
}: LoadRow): ForecastPeak | undefined {
  if (latestForecastMw !== undefined) return { basis: 'latest', mw: latestForecastMw, startMs };
  if (dayAheadForecastMw !== undefined) {
    return { basis: 'day_ahead', mw: dayAheadForecastMw, startMs };
  }
  return;
}

function toPeak(row: LoadRow, mw: number): LoadPeak {
  const { dayAheadForecastMw, netInterchangeMw, startMs } = row;
  const error = forecastError(row);
  return {
    startMs,
    mw,
    ...(dayAheadForecastMw !== undefined && { dayAheadForecastMw }),
    ...(error && { errorMw: error.errorMw }),
    ...(netInterchangeMw !== undefined && { netInterchangeMw }),
    ...(row.estimated && { estimated: true }),
  };
}

/**
 * Summarizes native rows. Coverage counts an interval that has demand, or one not over yet at
 * `nowMs` that has a forecast: past time with only a forecast is a hole. `undefined` when there are
 * no rows.
 */
export function summarizeLoad(
  series: Series<LoadRow>,
  window: Span,
  nowMs: number,
): LoadSummary | undefined {
  const parts = partsIn(series, window);
  if (parts.length === 0) return;
  const demand = new TimeMean();
  const error = new TimeMean();
  const absoluteError = new TimeMean();
  const bases = new Set<ForecastError['basis']>();
  const covered: Part<LoadRow>[] = [];
  let errorRows = 0;
  let estimatedRows = 0;
  let forecastPeak: ForecastPeak | undefined;
  let peak: LoadPeak | undefined;
  for (const part of parts) {
    const { row, seconds } = part;
    const { demandMw, estimated } = row;
    const forecast = newestForecast(row);
    if (demandMw !== undefined || (forecast && endOf(row) > nowMs)) covered.push(part);
    if (forecast && forecast.mw > (forecastPeak?.mw ?? Number.NEGATIVE_INFINITY)) {
      forecastPeak = forecast;
    }
    if (estimated) estimatedRows++;
    if (demandMw === undefined) continue;
    demand.add(demandMw, seconds);
    if (demandMw > (peak?.mw ?? Number.NEGATIVE_INFINITY)) peak = toPeak(row, demandMw);
    const miss = forecastError(row);
    if (!miss) continue;
    errorRows++;
    bases.add(miss.basis);
    error.add(miss.errorMw, seconds);
    absoluteError.add(Math.abs(miss.errorMw), seconds);
  }
  const [basis] = bases;
  return {
    ...coverageOf(covered, window),
    errorRows,
    estimatedRows,
    ...(peak && { peak }),
    ...(forecastPeak && { forecastPeak }),
    ...(demand.value !== undefined && { meanDemandMw: demand.value }),
    ...(error.value !== undefined && { meanErrorMw: error.value }),
    ...(absoluteError.value !== undefined && { meanAbsoluteErrorMw: absoluteError.value }),
    ...(basis && { errorBasis: bases.size > 1 ? 'mixed' : basis }),
  };
}

export interface FuelAverage {
  averageMw: number;
  fuel: Fuel;
  /** Of the sum of the positive averages. Absent for a fuel whose own average is negative. */
  share?: number;
}

export interface GenerationSummary extends Coverage {
  /** Set only when every row lists imports, so that it speaks for the same time as the total. */
  averageImportsMw?: number;
  averageTotalMw: number;
  /** Only when every second of the requested window has an estimate. */
  emissions?: Emissions;
  /** Largest average first. */
  fuels: FuelAverage[];
}

/**
 * Summarizes native rows. `undefined` when there are none. A fuel's average is over all of them, with
 * nothing added where a row lacks it, so that the fuels make up the total. A row lacks a fuel that
 * wasn't running (EIA leaves New England's coal blank then), and one that its source doesn't list, such as
 * hydropower in MISO's own feed.
 */
export function summarizeGeneration(
  series: Series<GenerationRow>,
  window: Span,
): GenerationSummary | undefined {
  const parts = partsIn(series, window);
  if (parts.length === 0) return;
  const mwSeconds = new Map<Fuel, number>();
  for (const { row, seconds } of parts) {
    for (const [fuel, mw] of fuelsOf(row)) {
      mwSeconds.set(fuel, (mwSeconds.get(fuel) ?? 0) + mw * seconds);
    }
  }
  const seconds = secondsIn(parts);
  const averages = Array.from(mwSeconds, ([fuel, sum]): [Fuel, number] => [fuel, sum / seconds]);
  averages.sort(([, a], [, b]) => b - a);
  const positiveMw = averages.reduce((sum, [, mw]) => sum + Math.max(0, mw), 0);
  const { importsMw } = parts.every(({ row }) => row.importsMw !== undefined)
    ? meansOf(parts, ['importsMw'])
    : {};
  return {
    ...coverageOf(parts, window),
    averageTotalMw: averages.reduce((sum, [, mw]) => sum + mw, 0),
    ...(seconds * SECOND_MS === window.endMs - window.startMs && emissionsIn(parts)),
    ...(importsMw !== undefined && { averageImportsMw: importsMw }),
    fuels: averages.map(([fuel, averageMw]) => ({
      fuel,
      averageMw,
      ...(averageMw >= 0 && positiveMw > 0 && { share: averageMw / positiveMw }),
    })),
  };
}

/** The parts of `window` that no row covers, oldest first: the spans a series' gaps have to explain. */
export function holesIn(rows: readonly Interval[], window: Span): Span[] {
  const holes: Span[] = [];
  let coveredToMs = window.startMs;
  for (const row of rows) {
    if (row.startMs >= window.endMs) break;
    if (row.startMs > coveredToMs) holes.push({ startMs: coveredToMs, endMs: row.startMs });
    coveredToMs = Math.max(coveredToMs, endOf(row));
  }
  if (coveredToMs < window.endMs) holes.push({ startMs: coveredToMs, endMs: window.endMs });
  return holes;
}
