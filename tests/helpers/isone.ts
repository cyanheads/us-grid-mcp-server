/**
 * @fileoverview ISO New England's daily price files, made up. Every hour has one true price, and each
 * file is written from it when it is asked for: under the name, in the layout, and with the hour labels
 * of the files saved in November and December 2026. What the module returns can then be held against
 * the truth, whichever file it came from.
 * @module tests/helpers/isone
 */

import type { CallScope, MarketType, PriceRow, Series, Window } from '@/services/grid/types.js';
import { createIsone } from '@/services/operators/isone.js';
import { utc } from './clock.js';
import { fixtureBytes } from './fixtures.js';
import { dateAfter, dayStart, localTime, two } from './local-time.js';
import { type Market, openMarket, range, type Site } from './market.js';
import { type Answer, absent, compact, fileName, sent } from './nyiso.js';

const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
const ZONE = 'America/New_York';

/* ── Time ───────────────────────────────────────────────────────────── */

const midnight = (date: string): number => dayStart(date, ZONE);

/** Days on Eastern clocks, which have 23 to 25 hours. */
export const daysOf = (first: string, last: string): Window =>
  range(
    new Date(midnight(first)).toISOString(),
    new Date(midnight(dateAfter(last, 1))).toISOString(),
  );
export const dayOf = (date: string): Window => daysOf(date, date);

const hoursFrom = (startMs: number, endMs: number): number[] =>
  Array.from({ length: (endMs - startMs) / HOUR }, (_, hour) => startMs + hour * HOUR);

/** Every hour of a day, by its start. */
export const hoursOf = (date: string): number[] =>
  hoursFrom(midnight(date), midnight(dateAfter(date, 1)));

/** `01` to `24` by the end of the hour, and `02X` for the second pass of the hour that ends at 2. */
export function hourLabel(startMs: number): string {
  const { hour } = localTime(startMs, ZONE);
  const isSecond = localTime(startMs - HOUR, ZONE).hour === hour;
  return `${two(hour + 1)}${isSecond ? 'X' : ''}`;
}

/* ── The truth ──────────────────────────────────────────────────────── */

export const HUB = '.H.INTERNAL_HUB';
/** The places of a made-up file, with the types that ISO-NE gives them. */
const NODES = {
  'UN.FRNKLNSQ13.810CC': 'NETWORK NODE',
  [HUB]: 'HUB',
  '.Z.MAINE': 'LOAD ZONE',
  '.I.ROSETON 345 1': 'EXT. NODE',
  'LD.JEPSON  69  ': 'NETWORK NODE',
};
export type Node = keyof typeof NODES;
export const NODE_IDS = Object.keys(NODES) as Node[];

/** To the cent. No two hours of a year share a price, and neither do the two markets. */
export const priceAt = (startMs: number, node: Node = HUB, type: MarketType = 'real_time') =>
  (((startMs / HOUR) % 9973) * 4 +
    40_000 * NODE_IDS.indexOf(node) +
    (type === 'day_ahead' ? 1 : 0)) /
  100;
const CONGESTION = -1.5;
const LOSS = 0.25;
const energyAt = (startMs: number, node?: Node, type?: MarketType): number =>
  Number((priceAt(startMs, node, type) - CONGESTION - LOSS).toFixed(2));

/** A row as the module should return it. */
export const priceRow = (startMs: number, node?: Node, type?: MarketType): PriceRow => ({
  startMs,
  lengthSec: 3600,
  price: priceAt(startMs, node, type),
  energy: energyAt(startMs, node, type),
  congestion: CONGESTION,
  loss: LOSS,
});

/** The rows of a node from one UTC time up to another. */
export const pricesIn = (start: string, end: string, node?: Node, type?: MarketType): PriceRow[] =>
  hoursFrom(utc(start), utc(end)).map((ms) => priceRow(ms, node, type));

/* ── Files ──────────────────────────────────────────────────────────── */

export type FileKind = 'dayahead' | 'final' | 'prelim';

export const nameOf = (kind: FileKind, date: string): string =>
  kind === 'dayahead' ? `WW_DALMP_ISO_${compact(date)}.csv` : `lmp_rt_${kind}_${compact(date)}.csv`;

const LONG_HEADER =
  '"H","Date","Hour Ending","Location ID","Location Name","Location Type","Locational Marginal Price","Energy Component","Congestion Component","Marginal Loss Component"\n"H","Date","HE","String","String","String","Number","Number","Number","Number"';
const SHORT_HEADER =
  '"H","Date",Hour Ending,Location,LMP,Energy,Congestion,Loss\n"H","Date","HE","String","Number","Number","Number","Number"';

/** One day. The preliminary file has neither numbers nor types for its places. */
export function priceFile(
  kind: FileKind,
  date: string,
  { hours = hoursOf(date), writtenAt }: { hours?: readonly number[]; writtenAt?: string } = {},
): string {
  const [year, month, day] = date.split('-');
  const usDate = `${month}/${day}/${year}`;
  const type = kind === 'dayahead' ? 'day_ahead' : 'real_time';
  const lines = hours.flatMap((ms) =>
    NODE_IDS.map((node, index) => {
      // Only the final file leaves the hour bare.
      const hour = kind === 'final' ? hourLabel(ms) : `"${hourLabel(ms)}"`;
      const place =
        kind === 'prelim' ? `"${node}"` : `"${4000 + index}","${node}","${NODES[node]}"`;
      const parts = [priceAt(ms, node, type), energyAt(ms, node, type), CONGESTION, LOSS];
      return `"D","${usDate}",${hour},${place},${parts.join(',')}`;
    }),
  );
  return [
    `"C","${kind === 'dayahead' ? 'Day-Ahead' : 'Real-Time'} Energy Market Hourly LMP Report"`,
    `"C","Filename: ${nameOf(kind, date)}"`,
    `"C","Report for: ${usDate} - ${usDate}"`,
    ...(writtenAt ? [`"C","Report generated: ${writtenAt}"`] : []),
    kind === 'prelim' ? SHORT_HEADER : LONG_HEADER,
    ...lines,
    `"T","${lines.length} lines"`,
  ].join('\n');
}

export const sentFixture = (name: string): Answer =>
  sent(new TextDecoder().decode(fixtureBytes(name)));

/* ── The site ───────────────────────────────────────────────────────── */

/** The last date that ISO-NE has each kind of file for. */
export type Posted = Record<FileKind, string>;

/** On the morning of 2026-12-24, before tomorrow's day-ahead prices. */
export const POSTED: Posted = {
  dayahead: '2026-12-24',
  final: '2026-12-21',
  prelim: '2026-12-24',
};

const NAME = /^(?:(WW_DALMP_ISO)|lmp_rt_(final|prelim))_(\d{4})(\d{2})(\d{2})\.csv$/;

function fileNamed(name: string, posted: Posted): Answer | undefined {
  const [, dayAhead, realTime, year, month, day] = NAME.exec(name) ?? [];
  if (day === undefined) return;
  const kind = dayAhead ? 'dayahead' : (realTime as 'final' | 'prelim');
  const date = `${year}-${month}-${day}`;
  if (date > posted[kind]) return;
  // An hour is there about 7 minutes after it ends.
  const hours =
    kind === 'prelim'
      ? hoursOf(date).filter((ms) => ms + HOUR + 7 * MINUTE <= Date.now())
      : hoursOf(date);
  return hours.length > 0 ? sent(priceFile(kind, date, { hours })) : undefined;
}

/** Answers by file name, in place of the files made up here. */
export type Answers = Readonly<Record<string, Answer>>;

export const siteWith =
  (answers: Answers = {}, posted: Posted = POSTED): Site =>
  (url, request) => {
    const name = fileName(url);
    return (answers[name] ?? fileNamed(name, posted) ?? absent)(request);
  };

export const openIsone = (at: string, answers?: Answers, posted?: Posted): Market =>
  openMarket(createIsone, at, siteWith(answers, posted));

/** The prices of one place, the hub's in real time unless told otherwise. */
export async function readPrices(
  market: Market,
  window: Window,
  {
    changes,
    node = HUB,
    type = 'real_time',
  }: { changes?: Partial<CallScope>; node?: string; type?: MarketType } = {},
): Promise<Series<PriceRow>> {
  const found = await market.call(
    (module, call) => module.prices([node], type, window, call),
    changes,
  );
  const series = found.get(node);
  if (!series) throw new Error(`No series for ${node}.`);
  return series;
}
