/**
 * @fileoverview MISO's demand, load forecast, and fuel mix: today's from the data API, and the fuel
 * mix of the day before.
 * @module services/operators/miso-grid
 */

import { z } from '@cyanheads/mcp-ts-core';
import { logger, withExtra } from '@cyanheads/mcp-ts-core/utils';
import { addDays, dayBounds, localDate, wallTime, wallToUtc } from '@/services/grid/clock.js';
import { fuelForLabel } from '@/services/grid/fuels.js';
import {
  type Block,
  cut,
  endOf,
  explainHoles,
  hourOf,
  hoursIn,
  toBlockSeries,
} from '@/services/grid/series.js';
import type {
  CallScope,
  GenerationRow,
  LoadRow,
  Series,
  SourceRef,
  Span,
} from '@/services/grid/types.js';
import { lastModifiedMs, unexpectedReply } from '@/services/net/fetch.js';
import { readCached, readUnits, UnitCache } from '@/services/net/unit-cache.js';
import {
  API,
  DAY_MS,
  FILE_COST_MS,
  FIVE_MIN_MS,
  FIVE_MIN_SEC,
  HOUR_MS,
  HOUR_SEC,
  MINUTE_MS,
  type MisoDeps,
  numberIn,
  parseJson,
  referenceMs,
  ZONE,
} from './miso-api.js';
import { notATime, sourceRef } from './reply.js';

/**
 * How far into its interval 5-minute demand is labeled: 0 is the start, `FIVE_MIN_MS` the end.
 * Read as ends, the labels agree with MISO's hourly actual load.
 */
const LOAD_LABEL_OFFSET_MS = FIVE_MIN_MS;
/**
 * The same for the fuel mix. The mix labeled T moves with the demand labeled T + 5 minutes, and read
 * as starts, the labels are closer to MISO's hourly fuel report than as ends.
 */
const FUEL_LABEL_OFFSET_MS = 0;

const TotalLoad = z.object({
  LoadInfo: z.object({
    RefId: z.string(),
    FiveMinTotalLoad: z.array(
      z.object({ Load: z.object({ Time: z.string(), Value: z.string() }) }),
    ),
    MediumTermLoadForecast: z.array(
      z.object({ Forecast: z.object({ HourEnding: z.string(), LoadForecast: z.string() }) }),
    ),
  }),
});

const FuelMix = z.object({
  Fuel: z.object({
    Type: z.array(z.object({ INTERVALEST: z.string(), CATEGORY: z.string(), ACT: z.string() })),
  }),
});

const CLOCK = /^(\d{2}):(\d{2})$/;

/** `23:55`, from the start of a day. */
function clockMs(text: string, report: string): number {
  const [, hour, minute] = CLOCK.exec(text) ?? [];
  if (minute === undefined) throw notATime(text, report);
  return Number(hour) * HOUR_MS + Number(minute) * MINUTE_MS;
}

const SAMPLE_TIME = /^(\d{4})-(\d{2})-(\d{2}) (\d{1,2}):(\d{2}):(\d{2}) ([AP])M$/;

/** `2026-12-23 12:05:00 AM` */
function sampleMs(text: string, report: string): number {
  const [, year, month, day, hour, minute, second, half] = SAMPLE_TIME.exec(text) ?? [];
  if (half === undefined) throw notATime(text, report);
  const hourOfDay = (Number(hour) % 12) + (half === 'P' ? 12 : 0);
  return wallToUtc(
    wallTime(Number(year), Number(month), Number(day), hourOfDay, Number(minute), Number(second)),
    ZONE,
  );
}

/** The day of a reply, its samples of demand, and the forecast for each of its hours. */
interface LoadDay {
  date: string;
  forecast: ReadonlyMap<number, number>;
  samples: readonly LoadRow[];
  source: SourceRef;
}

function parseLoad(
  { LoadInfo }: z.infer<typeof TotalLoad>,
  report: string,
): Omit<LoadDay, 'source'> {
  const date = localDate(referenceMs(LoadInfo.RefId, report), ZONE);
  const { startMs } = dayBounds(date, ZONE);
  const samples = LoadInfo.FiveMinTotalLoad.flatMap(({ Load }): LoadRow[] => {
    const demandMw = numberIn(Load.Value);
    if (demandMw === undefined) return [];
    const labelMs = startMs + clockMs(Load.Time, report);
    return [{ startMs: labelMs - LOAD_LABEL_OFFSET_MS, lengthSec: FIVE_MIN_SEC, demandMw }];
  });
  const forecast = new Map(
    LoadInfo.MediumTermLoadForecast.flatMap(({ Forecast }) => {
      const hourEnding = numberIn(Forecast.HourEnding);
      const mw = numberIn(Forecast.LoadForecast);
      if (hourEnding === undefined || mw === undefined) return [];
      return [[startMs + (hourEnding - 1) * HOUR_MS, mw] as const];
    }),
  );
  return { date, forecast, samples: samples.sort((a, b) => a.startMs - b.startMs) };
}

function parseFuelMix(
  { Fuel }: z.infer<typeof FuelMix>,
  report: string,
  call: CallScope,
): GenerationRow[] {
  const rows = new Map<string, GenerationRow>();
  const unknown = new Set<string>();
  for (const { ACT, CATEGORY, INTERVALEST } of Fuel.Type) {
    let row = rows.get(INTERVALEST);
    if (!row) {
      const startMs = sampleMs(INTERVALEST, report) - FUEL_LABEL_OFFSET_MS;
      row = { startMs, lengthSec: FIVE_MIN_SEC, mw: {} };
      rows.set(INTERVALEST, row);
    }
    const mw = numberIn(ACT);
    const fuel = fuelForLabel('MISO', CATEGORY);
    if (!fuel) unknown.add(CATEGORY);
    if (mw === undefined || fuel === 'counted_elsewhere') continue;
    if (fuel === 'imports') row.importsMw = mw;
    else row.mw[fuel ?? 'unknown'] = (row.mw[fuel ?? 'unknown'] ?? 0) + mw;
  }
  if (unknown.size > 0) {
    logger.warning(
      `${report}: a fuel isn't in the vocabulary.`,
      withExtra(call.ctx, { fuels: [...unknown] }),
    );
  }
  return [...rows.values()]
    .filter(({ mw }) => Object.keys(mw).length > 0)
    .sort((a, b) => a.startMs - b.startMs);
}

interface FuelDay {
  rows: readonly GenerationRow[];
  source: SourceRef;
}

/** The time that a day's labels stand for. */
const labeledSpan = (date: string, offsetMs: number): Span => {
  const { endMs, startMs } = dayBounds(date, ZONE);
  return { startMs: startMs - offsetMs, endMs: endMs - offsetMs };
};

export function createGrid({ budgets, pacers: { misoApi } }: MisoDeps) {
  const loads = new UnitCache<LoadDay>(budgets.loadAndGeneration);
  const mixes = new UnitCache<FuelDay>(budgets.loadAndGeneration);

  const readLoadDay = (call: CallScope): Promise<LoadDay> => {
    const link = 'RealTimeTotalLoad';
    const unit = {
      key: 'MISO:load',
      report: 'MISO real-time total load and medium-term forecast',
      url: `${API}${link}`,
      costMs: FILE_COST_MS,
      ttlMs: MINUTE_MS,
      bytes: () => 50_000,
    };
    return readCached(call, loads, misoApi(link), unit, async (reply) => {
      const day = parseLoad(await parseJson(reply, TotalLoad, unit.report), unit.report);
      return { ...day, source: sourceRef('MISO', unit, lastModifiedMs(reply)) };
    });
  };

  const readMix = (call: CallScope, date: string, isToday: boolean): Promise<FuelDay> => {
    const link = `FuelMix/${isToday ? 'Today' : 'Yesterday'}`;
    const { startMs } = labeledSpan(date, FUEL_LABEL_OFFSET_MS);
    const unit = {
      key: `MISO:fuel:${isToday ? 'today' : date}`,
      report: `MISO fuel mix, ${date}`,
      url: `${API}${link}`,
      costMs: FILE_COST_MS,
      ttlMs: () => (isToday ? MINUTE_MS : DAY_MS),
      bytes: ({ rows }: FuelDay) => 1_000 + rows.length * 300,
    };
    return readCached(call, mixes, misoApi(link), unit, async (reply) => {
      const mix = await parseJson(reply, FuelMix, unit.report);
      const rows = parseFuelMix(mix, unit.report, call);
      // Just after midnight, the reply for yesterday can still be the one for the day before.
      if (!isToday && !rows.some((row) => row.startMs >= startMs)) {
        throw unexpectedReply(unit.report, 'the reply is for another day');
      }
      return { rows, source: sourceRef('MISO', unit, lastModifiedMs(reply)) };
    });
  };

  const readLoad = async (window: Span, call: CallScope): Promise<Series<LoadRow>> => {
    const nowMs = Date.now();
    const [result] = await readUnits(call, [readLoadDay], 1, (read) => read(call));
    const reply = result?.ok ? result.value : undefined;
    // Just after midnight, the reply can still be for the day before.
    const date = reply?.date ?? localDate(nowMs, ZONE);
    // The day's last interval is labeled midnight, so its demand comes with the next day's reply.
    const day = {
      startMs: labeledSpan(date, LOAD_LABEL_OFFSET_MS).startMs,
      endMs: dayBounds(date, ZONE).endMs,
    };
    const withForecast = (row: LoadRow): LoadRow => {
      const latestForecastMw = reply?.forecast.get(hourOf(row.startMs));
      return { ...row, ...(latestForecastMw !== undefined && { latestForecastMw }) };
    };
    const last = reply?.samples.at(-1);
    const splitMs = last ? endOf(last) : day.startMs;
    const ahead = { startMs: splitMs, endMs: day.endMs };
    const sources = reply ? [reply.source] : [];
    const why = result && !result.ok ? { why: result.failed } : {};
    const blocks: Block<LoadRow>[] = [
      { startMs: window.startMs, endMs: day.startMs, lengthSec: FIVE_MIN_SEC },
      {
        startMs: day.startMs,
        endMs: splitMs,
        lengthSec: FIVE_MIN_SEC,
        rows: reply?.samples.map(withForecast) ?? [],
        sources,
      },
      {
        ...ahead,
        lengthSec: HOUR_SEC,
        rows: hoursIn(ahead)
          .map(withForecast)
          .filter(({ latestForecastMw }) => latestForecastMw !== undefined),
        sources,
        ...why,
      },
      { startMs: day.endMs, endMs: window.endMs, lengthSec: HOUR_SEC },
    ];
    // A forecast answers for time to come, and only demand for time gone by.
    const settles = (row: LoadRow) => row.demandMw !== undefined || endOf(row) > nowMs;
    return toBlockSeries(
      blocks,
      window,
      {
        basis: 'telemetry',
        explain: (gaps, rows, span, horizon) =>
          explainHoles(gaps, rows.filter(settles), span, horizon),
      },
      {
        historyMs: day.startMs,
        settledMs: splitMs,
        // The forecast covers one day, and moves on at midnight.
        expectedAtMs: (ms) =>
          Math.max(ms + FIVE_MIN_MS, dayBounds(localDate(ms, ZONE), ZONE).startMs),
      },
    );
  };

  const readGeneration = async (window: Span, call: CallScope): Promise<Series<GenerationRow>> => {
    const today = localDate(Date.now(), ZONE);
    const days = [addDays(today, -1), today].map((date) => ({
      date,
      span: cut(labeledSpan(date, FUEL_LABEL_OFFSET_MS), window),
    }));
    const wanted = days.filter(({ span }) => span.startMs < span.endMs);
    const results = await readUnits(call, wanted, 2, ({ date }) =>
      readMix(call, date, date === today),
    );
    const lengthSec = FIVE_MIN_SEC;
    const historyMs = labeledSpan(addDays(today, -1), FUEL_LABEL_OFFSET_MS).startMs;
    let settledMs = labeledSpan(today, FUEL_LABEL_OFFSET_MS).startMs;
    const blocks = wanted.map(({ span }, index): Block<GenerationRow> => {
      const result = results[index];
      if (!result?.ok) return { ...span, lengthSec, ...(result && { why: result.failed }) };
      const { rows, source } = result.value;
      const last = rows.at(-1);
      if (last) settledMs = Math.max(settledMs, endOf(last));
      return { ...span, lengthSec, rows, sources: [source] };
    });
    const [first] = wanted;
    const lastDay = wanted.at(-1);
    const all: Block<GenerationRow>[] =
      first && lastDay
        ? [
            { startMs: window.startMs, endMs: first.span.startMs, lengthSec },
            ...blocks,
            { startMs: lastDay.span.endMs, endMs: window.endMs, lengthSec },
          ]
        : [{ ...window, lengthSec }];
    return toBlockSeries(
      all,
      window,
      { basis: 'telemetry' },
      { historyMs, settledMs, expectedAtMs: (ms) => ms + 2 * FIVE_MIN_MS },
    );
  };

  return { readGeneration, readLoad };
}
