/**
 * @fileoverview NYISO's public site as far as a test fills it, and files written the way NYISO writes
 * them: the header, quotes, time labels, and line breaks are those of files saved in December 2026.
 * @module tests/helpers/nyiso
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
import { createNyiso } from '@/services/operators/nyiso.js';
import { utc } from './clock.js';
import { fixtureBytes } from './fixtures.js';
import { localTime, two } from './local-time.js';
import { type Market, openMarket, range, type Site } from './market.js';
import { buildZip, type NewFile } from './zip.js';

const ZONE = 'America/New_York';
const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** The names in NYISO's zone files with their numbers. The last four are neighbors, not load zones. */
const POINT_IDS = {
  CAPITL: 61757,
  CENTRL: 61754,
  DUNWOD: 61760,
  GENESE: 61753,
  'HUD VL': 61758,
  LONGIL: 61762,
  'MHK VL': 61756,
  MILLWD: 61759,
  'N.Y.C.': 61761,
  NORTH: 61755,
  WEST: 61752,
  'H Q': 61844,
  NPX: 61845,
  'O H': 61846,
  PJM: 61847,
};
export type Point = keyof typeof POINT_IDS;
export const POINTS = Object.keys(POINT_IDS) as Point[];
export const LOAD_ZONES = POINTS.slice(0, 11);

/* ── Time ───────────────────────────────────────────────────────────── */

/** Every step from one instant up to another. */
export function startsIn(start: string, end: string, minutes: number): number[] {
  const count = (utc(end) - utc(start)) / (minutes * MINUTE_MS);
  return Array.from({ length: count }, (_, step) => utc(start) + step * minutes * MINUTE_MS);
}

/** The ends of the same steps. */
export const endsIn = (start: string, end: string, minutes: number): number[] =>
  startsIn(start, end, minutes).map((ms) => ms + minutes * MINUTE_MS);

/**
 * The instants of a day's midnight and the next one. Eastern clocks are four hours behind UTC from
 * 2026-03-08T07:00Z to 2026-11-01T06:00Z, and five in the rest of that winter and the next.
 */
export function dayOf(date: string): [start: string, end: string] {
  const midnight = (dateMs: number) => {
    const ms = dateMs + 5 * 60 * MINUTE_MS;
    const isSummer = ms > utc('2026-03-08T07:00Z') && ms < utc('2026-11-01T06:00Z');
    return new Date(isSummer ? ms - 60 * MINUTE_MS : ms).toISOString();
  };
  return [midnight(utc(date)), midnight(utc(date) + DAY_MS)];
}

/** A date such as `2026-11-01`, and the ones after it. */
export const datesFrom = (first: string, count: number): string[] =>
  Array.from({ length: count }, (_, index) =>
    new Date(utc(first) + index * DAY_MS).toISOString().slice(0, 10),
  );

/** A number that names its instant, with two decimals: minutes since 2026 began, over a hundred. */
export const stamp = (ms: number): number => (ms - utc('2026-01-01T00:00Z')) / (100 * MINUTE_MS);

/* ── Files ──────────────────────────────────────────────────────────── */

/** `12/20/2026 12:05`, with `:00` for the seconds, and `EST`. */
function labelsAt(ms: number): { minute: string; second: string; zone: string } {
  const { hour, minute, second, usDate, zone } = localTime(ms, ZONE);
  const label = `${usDate} ${two(hour)}:${two(minute)}`;
  return { minute: label, second: `${label}:${two(second)}`, zone };
}

const quoted = (text: string): string => `"${text}"`;

/** What a file says for a name at a label. */
type ValueAt = (labelMs: number, name: string) => number | string;

const PRICE_COLUMNS = [
  'Time Stamp',
  'Name',
  'PTID',
  'LBMP ($/MWHr)',
  'Marginal Cost Losses ($/MWHr)',
  'Marginal Cost Congestion ($/MWHr)',
];

/** `realtime_zone`, labeled with the ends of its intervals. Each price is the `stamp` of its label. */
export function realTimeFile(ends: readonly number[], points: readonly Point[] = ['WEST']): string {
  const lines = ends.flatMap((ms) => {
    const time = quoted(labelsAt(ms).second);
    const price = stamp(ms).toFixed(2);
    return points.map((name) => `${time},"${name}",${POINT_IDS[name]},${price},1.00,-2.00\r\n`);
  });
  return `${PRICE_COLUMNS.map(quoted).join(',')}\r\n${lines.join('')}`;
}

/** `damlbmp_zone`, labeled with the starts of its hours. Each price is the `stamp` of its label. */
export function dayAheadFile(
  starts: readonly number[],
  points: readonly Point[] = ['WEST'],
): string {
  const lines = starts.flatMap((ms) => {
    const time = labelsAt(ms).minute;
    const price = stamp(ms).toFixed(2);
    return points.map((name) => `${time},${name},${POINT_IDS[name]},${price},1.00,-2.00\r\n`);
  });
  return `${PRICE_COLUMNS.join(',')}\r\n${lines.join('')}`;
}

/** `pal`, labeled with the ends of its intervals. */
export function loadFile(
  ends: readonly number[],
  mwAt: ValueAt,
  zones: readonly Point[] = LOAD_ZONES,
): string {
  const lines = ends.flatMap((ms) => {
    const { second, zone } = labelsAt(ms);
    const time = `"${second}","${zone}"`;
    return zones.map((name) => `${time},"${name}",${POINT_IDS[name]},${mwAt(ms, name)}\r\n`);
  });
  return `"Time Stamp","Time Zone","Name","PTID","Load"\r\n${lines.join('')}`;
}

const FORECAST_COLUMNS =
  'Capitl,Centrl,Dunwod,Genese,Hud Vl,Longil,Mhk Vl,Millwd,N.Y.C.,North,West,NYISO'.split(',');

/** `isolf`, labeled with the starts of its hours. The last column is the whole system. */
export function forecastFile(starts: readonly number[], mwAt: ValueAt): string {
  const lines = starts.map(
    (ms) =>
      `"${labelsAt(ms).minute}",${FORECAST_COLUMNS.map((name) => mwAt(ms, name)).join(',')}\n`,
  );
  return `${['Time Stamp', ...FORECAST_COLUMNS].map(quoted).join(',')}\n${lines.join('')}`;
}

/** `rtfuelmix`, labeled with the ends of its intervals. Its last line has no line break. */
export function fuelMixFile(
  ends: readonly number[],
  mwAt: ValueAt,
  fuels: readonly string[] = ['Nuclear', 'Wind'],
): string {
  const lines = ends.flatMap((ms) => {
    const { second, zone } = labelsAt(ms);
    const time = `${second},${zone}`;
    return fuels.map((name) => `${time},${name},${mwAt(ms, name)}`);
  });
  return ['Time Stamp,Time Zone,Fuel Category,Gen MW', ...lines].join('\r\n');
}

/** A file of a month's archive, `written` at a time on Eastern clocks such as `2026-11-01 23:57:06`. */
export function archived(name: string, text: string, written: string): NewFile {
  const [year = 0, month = 0, day = 0, hour = 0, minute = 0, second = 0] = written
    .split(/\D/)
    .map(Number);
  return {
    name,
    text,
    date: ((year - 1980) << 9) | (month << 5) | day,
    time: (hour << 11) | (minute << 5) | (second >> 1),
  };
}

/* ── The site ───────────────────────────────────────────────────────── */

export type Answer = (request: Request) => Promise<Response> | Response;

/** A file as it is sent. `written` is its `Last-Modified`. */
export const sent =
  (body: string | Uint8Array, written?: string): Answer =>
  () =>
    new Response(typeof body === 'string' ? body : new Uint8Array(body), {
      headers: {
        'content-type': typeof body === 'string' ? 'text/csv' : 'application/zip',
        ...(written && { 'last-modified': new Date(utc(written)).toUTCString() }),
      },
    });

export const sentFixture = (name: string, written?: string): Answer =>
  sent(new TextDecoder().decode(fixtureBytes(name)), written);

export const sentArchive = (files: readonly NewFile[]): Answer => sent(buildZip(files));

/** NYISO's answer for a file it doesn't have. */
export const absent: Answer = () =>
  new Response(
    '<!DOCTYPE HTML PUBLIC "-//IETF//DTD HTML 2.0//EN">\n<html><head>\n<title>404 Not Found</title>\n</head><body>\n<h1>Not Found</h1>\n<p>The requested URL was not found on this server.</p>\n</body></html>\n',
    { status: 404, headers: { 'content-type': 'text/html; charset=iso-8859-1' } },
  );

export const fileName = ({ pathname }: URL): string =>
  pathname.slice(pathname.lastIndexOf('/') + 1);

/** NYISO's site with these files, by name, and no others. */
export const siteWith =
  (files: Readonly<Record<string, Answer>>): Site =>
  (url, request) =>
    (files[fileName(url)] ?? absent)(request);

export const openNyiso = (at: string, files: Readonly<Record<string, Answer>>): Market =>
  openMarket(createNyiso, at, siteWith(files));

/** The names of the files asked for since the last look, in order. */
export const askedFiles = (market: Market): string[] => market.asked().map(fileName);

/** The prices of one point, West Zone's in real time unless told otherwise. */
export async function readPrices(
  market: Market,
  window: Window,
  { point = 'WEST', type = 'real_time' }: { point?: string; type?: MarketType } = {},
  changes?: Partial<CallScope>,
): Promise<Series<PriceRow>> {
  const found = await market.call(
    (module, call) => module.prices([point], type, window, call),
    changes,
  );
  const series = found.get(point);
  if (!series) throw new Error(`No series for ${point}.`);
  return series;
}

/* ── Whole days ─────────────────────────────────────────────────────── */

/** `20261101`, as it stands in file names. */
export const compact = (date: string): string => date.replaceAll('-', '');

export const wholeDay = (date: string): Window => range(...dayOf(date));
export const realTimeDay = (date: string): string => realTimeFile(endsIn(...dayOf(date), 5));
export const dayAheadDay = (date: string): string => dayAheadFile(startsIn(...dayOf(date), 60));

/** When NYISO last writes a day's file while it fills, on Eastern clocks. */
const atMidnight = (date: string): string => `${date} 23:57:06`;

/** When NYISO writes a day-ahead price file: on the morning before. */
export const morningBefore = (date: string): string =>
  `${new Date(utc(date) - DAY_MS).toISOString().slice(0, 10)} 09:32:12`;

/** Files of these dates as a month's archive has them. */
export const archiveOf = (
  dates: readonly string[],
  file: string,
  textOf: (date: string) => string,
  writtenAt = atMidnight,
): Answer =>
  sentArchive(
    dates.map((date) => archived(`${compact(date)}${file}.csv`, textOf(date), writtenAt(date))),
  );

const SYSTEM: RegionRef = { authority: 'NYIS', key: 'NYIS' };

/** Demand and its forecasts, for the whole system unless told otherwise. */
export async function readLoad(
  market: Market,
  window: Window,
  region = SYSTEM,
  changes?: Partial<CallScope>,
): Promise<Series<LoadRow>> {
  const series = await market.call(
    async (module, call) => module.load?.(region, window, call),
    changes,
  );
  if (!series) throw new Error('The module reads no load.');
  return series;
}

/** Generation by fuel, for the whole system unless told otherwise. */
export async function readGeneration(
  market: Market,
  window: Window,
  region = SYSTEM,
): Promise<Series<GenerationRow>> {
  const series = await market.call(async (module, call) =>
    module.generation?.(region, window, call),
  );
  if (!series) throw new Error('The module reads no generation.');
  return series;
}
