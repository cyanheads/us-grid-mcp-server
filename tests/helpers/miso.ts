/**
 * @fileoverview MISO's market reports and data API, made up. Every interval has one true price,
 * demand, and mix, and each reply is written from them when it is asked for: under the name, in the
 * layout, and with the time labels of the replies saved in December 2026. What the module returns can
 * then be held against the truth, whichever reply it came from.
 * @module tests/helpers/miso
 */

import type {
  CallScope,
  GenerationRow,
  LoadRow,
  MarketType,
  PriceRow,
  RegionRef,
  Series,
  Window,
} from '@/services/grid/types.js';
import { createMiso } from '@/services/operators/miso.js';
import { utc } from './clock.js';
import { fixtureBytes } from './fixtures.js';
import { dateAfter, two } from './local-time.js';
import { type Market, openMarket, range, type Site } from './market.js';
import { type Answer, compact, datesFrom, fileName } from './nyiso.js';
import { buildZip } from './zip.js';

const MINUTE = 60_000;
export const FIVE_MIN = 5 * MINUTE;
export const HOUR = 60 * MINUTE;
/** MISO's clock is five hours behind UTC all year. */
const BEHIND_UTC = 5 * HOUR;

/* ── Time ───────────────────────────────────────────────────────────── */

/** MISO's wall clock at an instant, as `2026-12-24T01:10:00`. */
const wallAt = (ms: number): string => new Date(ms - BEHIND_UTC).toISOString().slice(0, 19);
const dateAt = (ms: number): string => wallAt(ms).slice(0, 10);

export const midnight = (date: string): number => utc(`${date}T05:00Z`);

/** A day of MISO's, which has 24 hours on every date. */
export const dayOf = (date: string): Window => daysOf(date, date);
export const daysOf = (first: string, last: string): Window =>
  range(`${first}T05:00Z`, `${dateAfter(last, 1)}T05:00Z`);

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');

/** `24-Dec-2026 - Interval 01:10 EST` */
export function reference(ms: number): string {
  const [date = '', time = ''] = wallAt(ms).split('T');
  const [year, month, day] = date.split('-');
  return `${day}-${MONTHS[Number(month) - 1]}-${year} - Interval ${time.slice(0, 5)} EST`;
}

/** `2026-12-24 1:10:00 AM` */
function sampleTime(ms: number): string {
  const [date, time = ''] = wallAt(ms).split('T');
  const [hour = 0, minute = 0] = time.split(':').map(Number);
  return `${date} ${hour % 12 || 12}:${two(minute)}:00 ${hour < 12 ? 'AM' : 'PM'}`;
}

/* ── The truth ──────────────────────────────────────────────────────── */

/** The places of a made-up reply. The last two are in no table of the hubs. */
export const NODES = ['ILLINOIS.HUB', 'MINN.HUB', 'TEXAS.HUB', 'AECI', 'ZION.LONE'];
const IN_TABLE = NODES.slice(0, 3);

/** To the cent. No two hours of a year, and no two 5-minute intervals of a month, share a price. */
export function priceAt(startMs: number, node = 'MINN.HUB', type: MarketType = 'real_time') {
  const nth = (startMs / FIVE_MIN) % 105_121;
  return (nth + 200_000 * NODES.indexOf(node) + (type === 'day_ahead' ? 7 : 0)) / 100;
}
const CONGESTION = -2.5;
const LOSS = 0.25;

/** A row as the module should return it. */
export const priceRow = (
  startMs: number,
  lengthMs: number,
  node?: string,
  type?: MarketType,
): PriceRow => ({
  startMs,
  lengthSec: lengthMs / 1000,
  price: priceAt(startMs, node, type),
  congestion: CONGESTION,
  loss: LOSS,
});

export const demandAt = (startMs: number): number => 70_000 + ((startMs / FIVE_MIN) % 9973);
export const forecastAt = (startMs: number): number => 60_000 + (Math.floor(startMs / HOUR) % 9973);
export const windAt = (startMs: number): number => 1000 + ((startMs / FIVE_MIN) % 9973);

/** Every step from one instant up to another. */
export const instants = (startMs: number, endMs: number, stepMs: number): number[] =>
  Array.from({ length: (endMs - startMs) / stepMs }, (_, step) => startMs + step * stepMs);

/** The rows of a node from one UTC time up to another. */
export const pricesIn = (
  start: string,
  end: string,
  lengthMs: number,
  node?: string,
  type?: MarketType,
): PriceRow[] =>
  instants(utc(start), utc(end), lengthMs).map((ms) => priceRow(ms, lengthMs, node, type));

/* ── Market reports ─────────────────────────────────────────────────── */

export type ReportKind = 'da_lmp' | 'da_expost_lmp' | 'rt_lmp_prelim' | 'rt_lmp_final';

const TITLES: Record<ReportKind, string> = {
  da_lmp: 'Day Ahead Market LMPs',
  da_expost_lmp: 'Day Ahead Market ExPost LMPs',
  rt_lmp_prelim: 'Realtime Market LMPs',
  rt_lmp_final: 'Realtime Market LMPs',
};

/** One day: all prices, then all congestion, then all losses. Every line ends with a line break. */
export function reportFile(kind: ReportKind, date: string, nodes = NODES): string {
  const isRealTime = kind.startsWith('rt');
  const [year, month, day] = date.split('-');
  const usDate = isRealTime ? `${Number(month)}/${Number(day)}/${year}` : `${month}/${day}/${year}`;
  const hours = instants(midnight(date), midnight(date) + 24 * HOUR, HOUR);
  const type = isRealTime ? 'real_time' : 'day_ahead';
  const lines = (part: string, valueAt: (ms: number, node: string) => number): string[] =>
    nodes.map((node) => {
      const kindOfNode = node.endsWith('.HUB') ? 'Hub' : 'Gennode';
      return `${node},${kindOfNode},${part},${hours.map((ms) => valueAt(ms, node).toFixed(2)).join(',')}`;
    });
  return [
    TITLES[kind],
    usDate,
    '',
    ',,,All Hours-Ending are Eastern Standard Time (EST)',
    `Node,Type,Value,${hours.map((_, hour) => `HE ${hour + 1}`).join(',')}`,
    ...lines('LMP', (ms, node) => priceAt(ms, node, type)),
    ...lines('MCC', () => CONGESTION),
    ...lines('MLC', () => LOSS),
    '',
  ].join(isRealTime ? '\r\n' : '\n');
}

export const dailyName = (kind: ReportKind, date: string): string => `${compact(date)}_${kind}.csv`;
export const monthName = (kind: ReportKind, month: string): string =>
  `${compact(month)}_${kind}_csv.zip`;

/** Every date of a month such as `2022-12`. */
export const datesOf = (month: string): string[] =>
  datesFrom(`${month}-01`, 31).filter((date) => date.startsWith(month));

/** A month's zip, with one report for each of these dates. */
export const monthZip = (
  kind: ReportKind,
  dates: readonly string[],
  textOf = (date: string) => reportFile(kind, date),
): Uint8Array =>
  buildZip(dates.map((date) => ({ name: dailyName(kind, date), text: textOf(date) })));

/* ── Data API ───────────────────────────────────────────────────────── */

const quote = (texts: readonly string[]): string => `["${texts.join('","')}"]`;

/** `Rolling` or `Current`: every node at every label, which is the end of its interval. */
export const tuples = (labels: readonly number[], nodes = NODES): string => {
  const lists = labels.flatMap((ms) =>
    nodes.map((node) =>
      quote([
        wallAt(ms),
        node,
        priceAt(ms - FIVE_MIN, node).toFixed(2),
        LOSS.toFixed(2),
        CONGESTION.toFixed(2),
      ]),
    ),
  );
  return `{"headers":["INTERVAL","CPNODE","LMP","MLC","MCC"],"data":[${lists.join(',')}]}`;
};

/** Labels from midnight to the newest one. */
const labelsUntil = (newestMs: number): number[] =>
  instants(midnight(dateAt(newestMs)), newestMs + FIVE_MIN, FIVE_MIN);

/** The consolidated table, with the interval that ends at `labelMs` and the hour from `hourMs`. */
export function table(labelMs: number, hourMs: number, nodes = IN_TABLE): object {
  const hourAt = Number(wallAt(hourMs).slice(11, 13)) + 1;
  const board = (HourAndMin: string, startMs: number, type: MarketType) => ({
    HourAndMin,
    PricingNode: nodes.map((name) => ({
      name,
      region: 'Midwest',
      LMP: priceAt(startMs, name, type).toFixed(2),
      MLC: LOSS.toFixed(2),
      MCC: CONGESTION.toFixed(2),
    })),
  });
  return {
    LMPData: {
      RefId: reference(labelMs),
      FiveMinLMP: board(wallAt(labelMs).slice(11, 16), labelMs - FIVE_MIN, 'real_time'),
      DayAheadExPostLMP: board(`HE ${hourAt}`, hourMs, 'day_ahead'),
    },
  };
}

/** Demand, labeled with the ends of its intervals, and a forecast for each hour of the day. */
export function totalLoad(labels: readonly number[], refMs = labels.at(-1) ?? 0): object {
  const startMs = midnight(dateAt(refMs));
  return {
    LoadInfo: {
      RefId: reference(refMs),
      ClearedMW: [],
      MediumTermLoadForecast: instants(startMs, startMs + 24 * HOUR, HOUR).map((ms, hour) => ({
        Forecast: { HourEnding: String(hour + 1), LoadForecast: String(forecastAt(ms)) },
      })),
      FiveMinTotalLoad: labels.map((ms) => ({
        Load: { Time: wallAt(ms).slice(11, 16), Value: String(demandAt(ms - FIVE_MIN)) },
      })),
    },
  };
}

/** The fuel mix, labeled with the starts of its intervals. */
export const fuelMix = (labels: readonly number[]): object => ({
  RefId: reference(labels.at(-1) ?? 0),
  TotalMW: '0',
  Fuel: {
    Type: labels.flatMap((ms) =>
      Object.entries({ Coal: 15_000, Imports: 600, Wind: windAt(ms) }).map(([CATEGORY, mw]) => ({
        INTERVALEST: sampleTime(ms),
        CATEGORY,
        ACT: String(mw),
      })),
    ),
  },
});

/** The mix of an interval as the module should return it. */
export const mixRow = (startMs: number): GenerationRow => ({
  startMs,
  lengthSec: 300,
  mw: { coal: 15_000, wind: windAt(startMs) },
  importsMw: 600,
});

/* ── The site ───────────────────────────────────────────────────────── */

export const sent =
  (body: string | Uint8Array, type = 'application/octet-stream'): Answer =>
  () =>
    new Response(typeof body === 'string' ? body : new Uint8Array(body), {
      headers: { 'content-type': type },
    });
export const sentJson = (value: object | string): Answer =>
  sent(typeof value === 'string' ? value : JSON.stringify(value), 'application/json');
export const sentFixture = (name: string, type?: string): Answer => sent(fixtureBytes(name), type);

/** MISO's answer for a file it doesn't have, as saved on 2026-12-24. */
export const absent: Answer = () =>
  new Response(
    '\ufeff<?xml version="1.0" encoding="utf-8"?><Error><Code>BlobNotFound</Code><Message>The specified blob does not exist.\nRequestId:35ede7c1-b01e-0071-0561-93356e000000\nTime:2026-12-24T04:46:51.7643720Z</Message></Error>',
    { status: 404, headers: { 'content-type': 'application/xml' } },
  );

/** Which reports MISO has. */
export interface Posted {
  /** The last date with a day-ahead report. */
  dayAhead: string;
  /** The last date with final real-time prices. */
  final: string;
  /** The first date with a file of its own. Earlier ones are in their month's zip. */
  firstDaily?: string;
  /** The last date with preliminary ones. */
  preliminary: string;
}

/** On the morning of 2026-12-24, yesterday's real-time report wasn't there yet. */
export const POSTED: Posted = {
  dayAhead: '2026-12-24',
  final: '2026-12-18',
  preliminary: '2026-12-22',
};

const DAILY = /^(\d{4})(\d{2})(\d{2})_(\w+)\.csv$/;
const MONTHLY = /^(\d{4})(\d{2})_(\w+)_csv\.zip$/;

function reportNamed(name: string, posted: Posted): Answer | undefined {
  const { firstDaily = '2023-01-01' } = posted;
  const lastOf = (kind: string): string => {
    if (kind.startsWith('da')) return posted.dayAhead;
    return kind === 'rt_lmp_final' ? posted.final : posted.preliminary;
  };
  // The name of the day-ahead report changed with March 2015.
  const isNamedRight = (kind: string, month: string): boolean =>
    !kind.startsWith('da') || (kind === 'da_lmp') === month < '2015-03';
  const daily = DAILY.exec(name);
  if (daily) {
    const [, year, month, day, kind = ''] = daily;
    const date = `${year}-${month}-${day}`;
    if (date < firstDaily || date > lastOf(kind) || !isNamedRight(kind, date)) return;
    return sent(reportFile(kind as ReportKind, date));
  }
  const [, year, number, kind = ''] = MONTHLY.exec(name) ?? [];
  const month = `${year}-${number}`;
  if (number === undefined || !isNamedRight(kind, month) || kind === 'rt_lmp_prelim') return;
  const dates = datesOf(month).filter((date) => date >= '2005-04-01' && date < firstDaily);
  return dates.length > 0 ? sent(monthZip(kind as ReportKind, dates)) : undefined;
}

/** A reply of the data API. The newest interval is the last one that has ended. */
function apiReply(link: string): Answer | undefined {
  const newestMs = Math.floor(Date.now() / FIVE_MIN) * FIVE_MIN;
  const labels = labelsUntil(newestMs);
  const today = midnight(dateAt(newestMs));
  switch (link) {
    case 'Rolling':
      return sentJson(tuples(labels));
    case 'Current':
      return sentJson(tuples([newestMs]));
    case 'GetLmpConsolidatedTable':
      return sentJson(table(newestMs, Math.floor(Date.now() / HOUR) * HOUR));
    case 'RealTimeTotalLoad':
      return sentJson(totalLoad(labels));
    case 'Today':
      return sentJson(fuelMix(labels));
    case 'Yesterday':
      return sentJson(fuelMix(instants(today - 24 * HOUR, today, FIVE_MIN)));
    default:
      return;
  }
}

/** Replies by file name, or by the last part of an API link. */
export type Answers = Readonly<Record<string, Answer>>;

export const replyOf = (name: string, posted: Posted, answers: Answers = {}): Answer =>
  answers[name] ?? reportNamed(name, posted) ?? apiReply(name) ?? absent;

/** The module gives other calls a turn after each day of a month's zip. */
export const TURNS = 40;

/** MISO's two hosts as they were when `posted` was all they had, except where `answers` says otherwise. */
export const misoSite =
  (answers: Answers = {}, posted = POSTED): Site =>
  (url, request) =>
    replyOf(fileName(url), posted, answers)(request);

/** MISO's module over `misoSite()`. */
export const openMiso = (at: string, answers: Answers = {}, posted = POSTED): Market =>
  openMarket(createMiso, at, misoSite(answers, posted), TURNS);

/** What was asked for since the last look, in order: file names, or the last part of a link. */
export const askedFor = (market: Market): string[] => market.asked().map(fileName);

/* ── Asking ─────────────────────────────────────────────────────────── */

export interface Ask {
  changes?: Partial<CallScope>;
  node?: string;
  type?: MarketType;
}

/** The prices of one node, in real time unless told otherwise. */
export async function readPrices(
  market: Market,
  window: Window,
  { changes, node = 'MINN.HUB', type = 'real_time' }: Ask = {},
): Promise<Series<PriceRow>> {
  const found = await market.call(
    (module, call) => module.prices([node], type, window, call),
    changes,
  );
  const series = found.get(node);
  if (!series) throw new Error(`No series for ${node}.`);
  return series;
}

const SYSTEM: RegionRef = { authority: 'MISO', key: 'MISO' };

export async function readLoad(
  market: Market,
  window: Window,
  { changes, region = SYSTEM }: { changes?: Partial<CallScope>; region?: RegionRef } = {},
): Promise<Series<LoadRow>> {
  const series = await market.call(
    async (module, call) => module.load?.(region, window, call),
    changes,
  );
  if (!series) throw new Error('The module reads no load.');
  return series;
}

export async function readGeneration(
  market: Market,
  window: Window,
  { changes, region = SYSTEM }: { changes?: Partial<CallScope>; region?: RegionRef } = {},
): Promise<Series<GenerationRow>> {
  const series = await market.call(
    async (module, call) => module.generation?.(region, window, call),
    changes,
  );
  if (!series) throw new Error('The module reads no generation.');
  return series;
}
