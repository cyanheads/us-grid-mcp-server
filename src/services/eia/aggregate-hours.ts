/**
 * @fileoverview Join BALANCE members on UTC start, after the authority-level checks for unfiled
 * values. The hours around a half-year boundary can need two files even for a one-hour request.
 * @module services/eia/aggregate-hours
 */
import { wallAt } from '@/services/grid/clock.js';
import { type Emissions, estimateEmissions } from '@/services/grid/emissions.js';
import { hourOf } from '@/services/grid/series.js';
import type {
  CallScope,
  Fuel,
  GenerationRow,
  Interval,
  LoadRow,
  SourceRef,
  Span,
} from '@/services/grid/types.js';
import { hourValue, type RegionHours } from './eia-files.js';
import {
  EARLIEST_MIDNIGHT_MS,
  type FilesRead,
  failedHours,
  type HalfYearFile,
  HOUR_MS,
  LATEST_MIDNIGHT_MS,
} from './half-years.js';
import { isFarApart } from './unfiled.js';

interface Member {
  authority: string;
  baseMs: number;
  hours: RegionHours;
}

/** Assembly of one aggregate hour, using the same row decoder as an individual request. */
export type Combine<Row> = (
  members: readonly Member[],
  startMs: number,
  measured: boolean,
  rowAt: (hours: RegionHours, hour: number, startMs: number) => Row,
) => Row | undefined;

/** A forecast compared with demand must cover exactly the same authorities. */
export const combineLoad: Combine<LoadRow> = (members, startMs, measured, rowAt) => {
  let demand = 0,
    forecast = 0,
    reported = 0,
    interchange = 0;
  let count = 0;
  let includesIsne = false;
  let completeForecast = true,
    completeReported = true,
    completeInterchange = true,
    estimated = false;
  const missing: string[] = [];
  for (const { authority, baseMs, hours } of members) {
    const row = rowAt(hours, (startMs - baseMs) / HOUR_MS, startMs);
    // Generation-only authorities do contribute interchange.
    if (row.netInterchangeMw === undefined) completeInterchange = false;
    else interchange += row.netInterchangeMw;
    const { demandStartMs, demandEndMs } = hours;
    if (demandStartMs === undefined || demandEndMs === undefined || startMs < demandStartMs)
      continue;
    if (measured) {
      if (startMs >= demandEndMs) continue;
      if (row.demandMw === undefined) {
        missing.push(authority);
        continue;
      }
      demand += row.demandMw;
      if (authority === 'ISNE') includesIsne = true;
      if (row.estimated) {
        estimated = true;
        if (row.reportedDemandMw === undefined) completeReported = false;
        else reported += row.reportedDemandMw;
      } else reported += row.demandMw;
    }
    count++;
    if (row.dayAheadForecastMw === undefined) completeForecast = false;
    else forecast += row.dayAheadForecastMw;
  }
  if (!count || (!measured && !completeForecast)) return;
  return {
    startMs,
    lengthSec: 3600,
    ...(measured && { demandMw: demand }),
    ...(estimated && { estimated: true }),
    ...(estimated && completeReported && { reportedDemandMw: reported }),
    ...(measured && completeInterchange && { netInterchangeMw: interchange }),
    ...(includesIsne && completeInterchange && { includesIsne: true }),
    ...(completeForecast && { dayAheadForecastMw: forecast }),
    ...(missing.length > 0 && { missingAuthorities: missing.sort() }),
  };
};

/** Sum positive energy and emissions before unlike authorities' storage or fuels can cancel. */
export const combineGeneration: Combine<GenerationRow> = (members, startMs, measured, rowAt) => {
  if (!measured) return;
  const mw: GenerationRow['mw'] = {};
  const estimated = new Set<Fuel>();
  const missing: string[] = [];
  let sum = 0,
    total = 0,
    completeTotal = true;
  let includesIsne = false;
  let emissions: Emissions | undefined = {
    pounds: 0,
    positiveMwh: 0,
  };
  for (const { authority, baseMs, hours } of members) {
    if (
      hours.generationStartMs === undefined ||
      hours.generationEndMs === undefined ||
      startMs < hours.generationStartMs ||
      startMs >= hours.generationEndMs
    )
      continue;
    const hour = (startMs - baseMs) / HOUR_MS;
    const row = rowAt(hours, hour, startMs);
    if (!Object.keys(row.mw).length) {
      missing.push(authority);
      continue;
    }
    for (const [fuel, value] of Object.entries(row.mw) as [Fuel, number][]) {
      mw[fuel] = (mw[fuel] ?? 0) + value;
      sum += value;
    }
    for (const fuel of row.estimatedFuels ?? []) estimated.add(fuel);
    if (authority === 'ISNE') includesIsne = true;
    const net = hourValue(hours, 'netGeneration', hour);
    if (net === undefined) completeTotal = false;
    else total += net;
    if (emissions) {
      const estimate = estimateEmissions(authority, row);
      if (estimate) {
        emissions.pounds += estimate.pounds;
        emissions.positiveMwh += estimate.positiveMwh;
      } else emissions = undefined;
    }
  }
  if (!Object.keys(mw).length) return;
  return {
    startMs,
    lengthSec: 3600,
    mw,
    ...(includesIsne && { includesIsne: true }),
    ...(estimated.size > 0 && { estimatedFuels: [...estimated] }),
    ...(missing.length > 0 && { missingAuthorities: missing.sort() }),
    ...(emissions && !missing.length && { emissions }),
    ...(completeTotal && total !== 0 && isFarApart(sum, total) && { eiaTotalMw: total }),
  };
};

/** A local midnight can fall between 04:00 and 08:00 UTC across the Lower 48. */
const MIDNIGHT_SPREAD_MS = LATEST_MIDNIGHT_MS - EARLIEST_MIDNIGHT_MS;

/** Each file supplies its own roster, including historical authorities that have since retired. */
export function aggregateHours<Row extends Interval>(
  read: FilesRead<RegionHours>,
  span: Span,
  call: CallScope,
  { key, authority, timeZone }: { key: string; authority: string; timeZone: string },
  {
    combine,
    measuredEndMs,
    rowAt,
  }: {
    combine: Combine<Row>;
    measuredEndMs: (region: RegionHours) => number | undefined;
    rowAt: Parameters<Combine<Row>>[3];
  },
) {
  const failed = failedHours(read, key);
  const members = new Map<HalfYearFile<RegionHours>, { list: Member[]; endMs: number }>();
  const ends: number[] = [];
  const starts: number[] = [];
  const forecastEnds: number[] = [];
  let recent = false;
  for (const [half, result] of read.results) {
    if (!result.ok) continue;
    const file = result.value;
    const own: Member[] = [];
    for (const [code, hours] of file.regions) {
      if (
        key !== 'US48' &&
        hours.region !== authority &&
        !hours.regionChanges?.values().some((code) => code === authority)
      )
        continue;
      own.push({ authority: code, baseMs: file.baseMs, hours });
      const end = measuredEndMs(hours);
      if (end !== undefined) {
        ends.push(end);
        if (read.recentFrom !== undefined && half >= read.recentFrom) recent = true;
      }
      starts.push(hours.startMs);
      if (hours.demandEndMs !== undefined) forecastEnds.push(hours.endMs);
    }
    if (own.length)
      members.set(file, { list: own, endMs: Math.max(...own.map((member) => member.hours.endMs)) });
  }
  // Cut off the staggered leading and trailing local days. A retirement earlier in a
  // half-year changes membership instead of cutting off the rest of the region's history.
  const firstFile = members.keys().next().value;
  if (!firstFile || !ends.length) return { batches: [], forecasts: [], failed };
  const first = Math.min(...starts);
  // Later starts are changes of membership, not a reason to discard earlier demand.
  const from = Math.max(
    first,
    ...starts.filter((start) => start <= firstFile.baseMs + LATEST_MIDNIGHT_MS),
  );
  const commonEnd = (values: number[]) => {
    const latest = Math.max(...values);
    // If another member takes over at the same instant, its hours continue the series.
    return Math.min(
      latest,
      ...values.filter((end) => end >= latest - MIDNIGHT_SPREAD_MS && !starts.includes(end)),
    );
  };
  const end = commonEnd(ends);
  const offset = recent ? wallAt(end, timeZone) - end : 0;
  const tail = recent ? { startMs: end, dayEndMs: end, utcOffsetMs: offset } : undefined;
  const rows: Row[] = [],
    later: Row[] = [];
  const used = new Set<SourceRef>();
  const through = Math.min(
    span.endMs,
    forecastEnds.length ? Math.max(end, commonEnd(forecastEnds)) : end,
  );
  const active = new Map<string, Member>();
  for (let ms = Math.max(hourOf(span.startMs), from); ms < through; ms += HOUR_MS) {
    if (call.remainingMs() <= 0 || call.signal.aborted) {
      call.ctx.signal.throwIfAborted();
      failed.push({ startMs: ms, endMs: span.endMs, reason: 'time_budget' });
      break;
    }
    if (failed.some((gap) => gap.startMs <= ms && ms < gap.endMs)) continue;
    active.clear();
    for (const [file, { list, endMs }] of members) {
      if (ms < file.baseMs || ms >= endMs) continue;
      for (const member of list) {
        if (member.hours.startMs <= ms && ms < member.hours.endMs) {
          const { region, regionChanges } = member.hours;
          if (
            key !== 'US48' &&
            regionChanges &&
            (regionChanges.get((ms - member.baseMs) / HOUR_MS) ?? region) !== authority
          )
            continue;
          active.set(member.authority, member);
          used.add(file.source);
        }
      }
    }
    const row = combine([...active.values()], ms, ms < end, rowAt);
    if (row) (ms < end ? rows : later).push(row);
  }
  const sources = [...used];
  const batch = (values: Row[]) =>
    values.length ? [{ basis: 'eia_adjusted' as const, rows: values, sources }] : [];
  return { batches: batch(rows), forecasts: batch(later), failed, ...(tail && { tail }) };
}
