/**
 * @fileoverview SPP's portal, made up. Every interval has one true price and one true demand, and
 * each file is written from them when it is asked for: under the name, in the layout, and with the
 * time labels that SPP's own files have. What the module returns can then be held against the truth,
 * whichever files it came from.
 * @module tests/helpers/spp-portal
 */

import { createSpp } from '@/services/operators/spp.js';
import { utc } from './clock.js';
import { localTime, two } from './local-time.js';
import { type Market, openMarket, type Site } from './market.js';

const MIN = 60_000;
export const FIVE_MIN = 5 * MIN;
export const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const CENTRAL = 'America/Chicago';

const encoder = new TextEncoder();

/** The folders of the portal. */
export const DAY_AHEAD = 'da-lmp-by-settlement-location';
export const REAL_TIME = 'rtbm-lmp-by-location';
export const MIX = 'generation-mix-historical';
export const LOAD_FORECAST = 'mtlf-vs-actual';
export const WIND_FORECAST = 'midterm-resource-forecast';

/** Where the hub trend is. Everything else is a folder and a path. */
export const TREND = 'lmp-trend/asFile';
export const LATEST_INTERVAL = `${REAL_TIME}/RTBM-LMP-SL-latestInterval.csv`;

export const dayAheadFile = (date: string): string =>
  `${DAY_AHEAD}/${date.slice(0, 4)}/${date.slice(5, 7)}/By_Day/DA-LMP-SL-${date.replaceAll('-', '')}0100.csv`;
export const realTimeFile = (date: string): string =>
  `${REAL_TIME}/${date.slice(0, 4)}/${date.slice(5, 7)}/By_Day/RTBM-LMP-DAILY-SL-${date.replaceAll('-', '')}.csv`;

/** The places of a made-up price file, the hubs among them. */
export const PLACES = ['AEC', 'SPPNORTH_HUB', 'SPPSOUTH_HUB', 'SWPW_HUB', 'WR_WR'];

/** The number of an interval. Its price, demand, and wind are made of it. */
const nth = (startMs: number): number => startMs / FIVE_MIN;

/** The true price of a place, to the cent. No two intervals of a month have the same one. */
export const priceAt = (startMs: number, place = 'SPPNORTH_HUB'): number =>
  ((nth(startMs) % 9_973) + 10_000 * PLACES.indexOf(place) - 11_000) / 100;

export const demandAt = (startMs: number): number => 20_000.125 + (nth(startMs) % 9_973);
export const windAt = (startMs: number): number => 1_000.25 + (nth(startMs) % 4_999);

/** `12/24/2026 05:00:00` */
const usTime = (ms: number, zone = 'UTC'): string => {
  const { hour, minute, second, usDate } = localTime(ms, zone);
  return `${usDate} ${two(hour)}:${two(minute)}:${two(second)}`;
};
const isoTime = (ms: number): string => `${new Date(ms).toISOString().slice(0, 19)}Z`;

export const priceHeader =
  'Interval,GMT Interval,Settlement Location Name,PNODE Name,LMP,MLC,MCC,MEC,BAA';

/** One interval of a price file: every place, labeled with the interval's end. */
export function priceLines(
  startMs: number,
  lengthMs: number,
  places: readonly string[] = PLACES,
): string {
  const endMs = startMs + lengthMs;
  const times = `${usTime(endMs, CENTRAL)},${usTime(endMs)}`;
  return places
    .map((place) => {
      const price = priceAt(startMs, place);
      const parts = [price, -0.25, -1, price + 1.25].map((value) => value.toFixed(4));
      return `${times},${place},${place}_NODE,${parts.join(',')},SPP\r\n`;
    })
    .join('');
}

export const priceFile = (starts: readonly number[], lengthMs: number): string =>
  `${priceHeader}\r\n${starts.map((startMs) => priceLines(startMs, lengthMs)).join('')}`;

/** A row as the module should return it. */
export const priceRow = (startMs: number, lengthMs: number, place?: string) => {
  const price = priceAt(startMs, place);
  // The file has four decimals, which cuts off what the addition leaves behind.
  const energy = Number((price + 1.25).toFixed(4));
  return { startMs, lengthSec: lengthMs / 1000, price, energy, congestion: -1, loss: -0.25 };
};

export function instants(startMs: number, endMs: number, stepMs: number): number[] {
  return Array.from(
    { length: Math.ceil((endMs - startMs) / stepMs) },
    (_, i) => startMs + i * stepMs,
  );
}

/** The instant a Central day starts: 06:00 UTC, or 05:00 while daylight time is in force. */
export function midnight(date: string): number {
  const early = utc(`${date}T05:00Z`);
  return localTime(early, CENTRAL).hour === 0 ? early : early + HOUR;
}
const dayAfter = (date: string, days = 1): string =>
  new Date(utc(`${date}T00:00Z`) + days * DAY).toISOString().slice(0, 10);

/** Every interval of a Central day. */
export const intervalsOf = (date: string, lengthMs: number): number[] =>
  instants(midnight(date), midnight(dayAfter(date)), lengthMs);

/**
 * A real-time day, with places enough to fill the six ranges that are asked for at once. A real one
 * has 1,300 and is four times as long. `edit` can change the rows of the places that count, one
 * interval at a time.
 */
export function realTimeDay(
  date: string,
  edit: (rows: string, startMs: number) => string = (rows) => rows,
  otherPlaces = 480,
): string {
  const others = Array.from({ length: otherPlaces }, (_, index) => `PLACE_${index}`);
  return [
    `${priceHeader}\r\n`,
    ...intervalsOf(date, FIVE_MIN).map((startMs) => {
      const endMs = startMs + FIVE_MIN;
      const times = `${usTime(endMs, CENTRAL)},${usTime(endMs)}`;
      const filler = others.map((place) => `${times},${place},SOME_NODE,1.5,0.1,0.2,1.2,SPP\r\n`);
      return edit(priceLines(startMs, FIVE_MIN), startMs) + filler.join('');
    }),
  ].join('');
}

/** The columns between wind and load that every row of a generation file has. */
const ZEROS = ',0.00'.repeat(16);
const MIX_NAMES =
  'Coal Market, Coal Self, Wind Self, Diesel Fuel Oil Market, Diesel Fuel Oil Self, Hydro Market, Hydro Self, Natural Gas Market, Gas Self, Nuclear Market, Nuclear Self, Solar Market, Solar Self, Waste Disposal Services Market, Waste Disposal Services Self, Waste Heat Market, Waste Heat Self, Other Market, Other Self, Load';

/** A generation file. `labelMs` is the time from an interval's start to its label. */
export function mixFile(starts: readonly number[], labelMs: number, area?: string): string {
  const rows = starts.map((startMs) => {
    const values = `100.50,200.25,${windAt(startMs).toFixed(2)}${ZEROS},${demandAt(startMs).toFixed(3)}`;
    return `${isoTime(startMs + labelMs)}${area ? `,${area}` : ''},${values}\n`;
  });
  return `GMT MKT Interval${area ? ',BAA' : ''}, ${MIX_NAMES}\n${rows.join('')}`;
}

/** The fuels of a made-up interval, as the module should return them. */
export const fuelsAt = (startMs: number) => ({
  coal: 300.75,
  wind: windAt(startMs),
  natural_gas: 0,
  nuclear: 0,
  solar: 0,
  hydro: 0,
  oil: 0,
  other: 0,
});

/** Where a yearly generation file starts, as its first row was seen to say. */
function mixYearStart(year: number): number {
  if (year === 2015) return utc('2015-01-01T00:00Z');
  return midnight(`${year}-01-01`) + (year > 2021 ? FIVE_MIN : 0);
}

/** The forecast of an hour, made some hours before it. */
export const forecastAt = (startMs: number, madeMs: number): number =>
  30_000 + (nth(startMs) % 997) + (nth(madeMs) % 89);

/** The load forecast rewritten each hour: a day back and a week ahead, newest first. */
function loadForecast(madeMs: number): string {
  const lines = instants(madeMs - DAY, madeMs + 7 * DAY, HOUR).map((startMs) => {
    const times = `${usTime(startMs + HOUR, CENTRAL)},${usTime(startMs + HOUR)}`;
    // The mean of the hour's twelve intervals, as SPP's is.
    const actual = instants(startMs, startMs + HOUR, FIVE_MIN).reduce(
      (sum, ms) => sum + demandAt(ms) / 12,
      0,
    );
    const shown = startMs < madeMs ? actual.toFixed(0) : '';
    return `${times},${forecastAt(startMs, madeMs)},${shown},SPP\n${times},3000,${shown && '3100'},SWPW\n`;
  });
  return `Interval,GMTIntervalEnd,MTLF,Averaged Actual,BAA\n${lines.reverse().join('')}`;
}

function windForecast(madeMs: number): string {
  const lines = instants(madeMs - DAY, madeMs + 7 * DAY, HOUR).map((startMs) => {
    const times = `${usTime(startMs + HOUR, CENTRAL)},${usTime(startMs + HOUR)}`;
    return `${times},${forecastAt(startMs, madeMs)}.500,12.000,SPP\n${times},500.000,0.000,SWPW\n`;
  });
  return `Interval,GMTIntervalEnd,Wind Forecast MW,Solar Forecast MW,BAA\n${lines.reverse().join('')}`;
}

/** The instant that a file's name gives in Central time, where a `d` marks an hour's second pass. */
function instantOf(date: string, clock: string, mark = ''): number {
  const [hour, minute] = [Number(clock.slice(0, 2)), Number(clock.slice(2))];
  const passes = [5, 6]
    .map((offset) => utc(`${date}T00:00Z`) + (hour + offset) * HOUR + minute * MIN)
    .filter((ms) => localTime(ms, CENTRAL).hour === hour && localTime(ms, CENTRAL).date === date);
  return (mark === 'd' ? passes[1] : passes[0]) ?? Number.NaN;
}

const dashed = (digits = ''): string =>
  `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;

/** Written once, however many tests ask for it. */
const written = new Map<string, Uint8Array>();

function once(key: string, write: () => string): Uint8Array {
  const bytes = written.get(key) ?? encoder.encode(write());
  written.set(key, bytes);
  return bytes;
}

/**
 * The file at a path, as the portal has it at an instant. `undefined` for one that isn't there: not
 * posted yet, or already part of a year's zip.
 */
function makeUp(key: string, nowMs: number): Uint8Array | string | undefined {
  const thisYear = Number(localTime(nowMs, CENTRAL).date.slice(0, 4));
  const isZipped = (date: string) => Number(date.slice(0, 4)) < thisYear - 1;
  const newestMs = Math.floor(nowMs / FIVE_MIN) * FIVE_MIN;
  const name = key.slice(key.lastIndexOf('/') + 1);

  let match = /^RTBM-LMP-DAILY-SL-(\d{8})\.csv$/.exec(name);
  if (match) {
    const date = dashed(match[1]);
    const postedMs = midnight(dayAfter(date, 5)) + 18 * HOUR + 17_000;
    if (key !== realTimeFile(date) || isZipped(date) || nowMs < postedMs) return;
    return once(key, () => realTimeDay(date));
  }
  match = /^DA-LMP-SL-(\d{8})0100\.csv$/.exec(name);
  if (match) {
    const date = dashed(match[1]);
    const postedMs = midnight(dayAfter(date, -1)) + 13 * HOUR;
    if (key !== dayAheadFile(date) || isZipped(date) || nowMs < postedMs) return;
    return priceFile(intervalsOf(date, HOUR), HOUR);
  }
  match = /^RTBM-LMP-SL-(\d{8})(\d{4})(d?)\.csv$/.exec(name);
  if (match) {
    const startMs = instantOf(dashed(match[1]), match[2] ?? '', match[3]) - FIVE_MIN;
    if (Number.isNaN(startMs)) return;
    const { date } = localTime(startMs, CENTRAL);
    const folder = `${REAL_TIME}/${date.slice(0, 4)}/${date.slice(5, 7)}/By_Interval/${date.slice(8)}`;
    // Posted three minutes before the interval ends.
    if (key !== `${folder}/${name}` || nowMs < startMs + 2 * MIN) return;
    return priceFile([startMs], FIVE_MIN);
  }
  if (key === LATEST_INTERVAL) return priceFile([newestMs], FIVE_MIN);
  if (key === TREND) {
    const lines = instants(newestMs - DAY + FIVE_MIN, newestMs + FIVE_MIN, FIVE_MIN).map(
      (ms) =>
        `${isoTime(ms)},${priceAt(ms).toFixed(2)},${priceAt(ms, 'SPPSOUTH_HUB').toFixed(2)},1.00\n`,
    );
    return `GMTTime,SPP North,SPP South,AECI\n${lines.reverse().join('')}`;
  }
  match = /^GenMix2Hour_(SPP|SWPW)\.csv$/.exec(name);
  if (match) return mixFile(instants(newestMs - 2 * HOUR, newestMs, FIVE_MIN), FIVE_MIN, match[1]);
  match = /^GenMix365_(SPP|SWPW)\.csv$/.exec(name);
  if (match) {
    // Rewritten late in the afternoon, to about half an hour before.
    const { date, hour } = localTime(nowMs, CENTRAL);
    const endMs = midnight(hour < 17 ? dayAfter(date, -1) : date) + 16 * HOUR + 35 * MIN;
    const firstMs = match[1] === 'SWPW' ? utc('2026-04-01T06:00Z') : endMs - 365 * DAY + 30 * MIN;
    const [, area] = match;
    return once(`${key} ${endMs}`, () =>
      mixFile(instants(firstMs, endMs, FIVE_MIN), FIVE_MIN, area),
    );
  }
  match = /^GenMix_(\d{4})\.csv$/.exec(name);
  if (match) {
    const year = Number(match[1]);
    if (year < 2011 || year >= thisYear) return;
    return once(key, () =>
      mixFile(instants(mixYearStart(year), mixYearStart(year + 1), FIVE_MIN), 0),
    );
  }
  match = /^OP-(MTLF|MTRF)-(\d{8})(\d{4})\.csv$/.exec(name);
  if (match) {
    const date = dashed(match[2]);
    const madeMs = instantOf(date, match[3] ?? '');
    if (isZipped(date) || !(nowMs >= madeMs + 5 * MIN)) return;
    return match[1] === 'MTLF' ? loadForecast(madeMs) : windForecast(madeMs);
  }
  return;
}

/** What a test puts in place of a file: its content, a reply of its own, or no file at all. */
export type PortalFile = Site | Uint8Array | string | undefined;

/** Sends a file the way the portal does, whole or the range asked for. */
export function sendFile(content: Uint8Array | string, request: Request): Response {
  const bytes = typeof content === 'string' ? encoder.encode(content) : content;
  const headers = { 'content-type': 'text/csv' };
  const [, from, to] = /^bytes=(\d+)-(\d+)$/.exec(request.headers.get('range') ?? '') ?? [];
  if (from === undefined) return new Response(bytes.slice(), { headers });
  const startByte = Number(from);
  if (startByte >= bytes.length || Number(to) < startByte) {
    return new Response(null, {
      status: 416,
      headers: { 'content-range': `bytes */${bytes.length}` },
    });
  }
  const part = bytes.slice(startByte, Number(to) + 1);
  const range = `bytes ${startByte}-${startByte + part.length - 1}/${bytes.length}`;
  return new Response(part, { status: 206, headers: { ...headers, 'content-range': range } });
}

export interface Portal extends Market {
  /** By folder and path. A key set to `undefined` is a file the portal doesn't have. */
  readonly files: Map<string, PortalFile>;
  /** What was asked for since the last look: the file, then the range, if one was named. */
  reads(): string[];
}

/** The portal, made up except for the `files` given, and what was read of it. */
function portalWith(files: Record<string, PortalFile>): Pick<Portal, 'files' | 'reads' | 'site'> {
  const given = new Map(Object.entries(files));
  const contentOf = (key: string): PortalFile =>
    given.has(key) ? given.get(key) : makeUp(key, Date.now());

  /** The entries of a year's folder: one for each month, and the zip, whichever there are. */
  const list = (share: string, path: string): object[] => {
    const year = path.slice(1);
    const thisYear = Number(localTime(Date.now(), CENTRAL).date.slice(0, 4));
    const months = [...given.keys()].flatMap(
      (key) => new RegExp(`^${share}/${year}/(\\d\\d)/`).exec(key)?.[1] ?? [],
    );
    const isRecent = Number(year) >= thisYear - 1 && Number(year) <= thisYear;
    const entry = { fsName: share, hasSubfolders: null, items: null };
    const zip = given.get(`${share}/${year}/${year}.zip`);
    return [
      ...[...new Set(isRecent ? ['01', '12'] : months)].map((name) => ({
        ...entry,
        modified: null,
        name,
        path: `${path}/${name}`,
        size: null,
        type: 'folder',
      })),
      ...(zip instanceof Uint8Array
        ? [
            {
              ...entry,
              modified: `02/15/${Number(year) + 2} 04:23:26 AM`,
              name: `${year}.zip`,
              path: `${path}/${year}.zip`,
              size: zip.length,
              type: 'file',
            },
          ]
        : []),
    ];
  };

  const keyOf = (url: URL): string => {
    const path = url.searchParams.get('path') ?? '';
    const share = url.searchParams.get('fsName');
    if (share) return `list ${share}${path}`;
    if (url.pathname.endsWith(TREND)) return TREND;
    return `${url.pathname.slice(url.pathname.lastIndexOf('/') + 1)}${path}`;
  };

  const log: string[] = [];
  const site: Site = (url, request) => {
    const key = keyOf(url);
    log.push([key, request.headers.get('range')].filter(Boolean).join(' '));
    const content = contentOf(key);
    if (typeof content === 'function') return content(url, request);
    if (content !== undefined) return sendFile(content, request);
    const [, share, path] = /^list ([^/]+)(\/.*)$/.exec(key) ?? [];
    if (share !== undefined && path !== undefined) return Response.json(list(share, path));
    return new Response(null, { status: 404 });
  };
  return { files: given, reads: () => log.splice(0), site };
}

/** The portal alone, for a test that runs more than SPP's module. */
export const sppSite = (files: Record<string, PortalFile> = {}): Site => portalWith(files).site;

/** Opens SPP at an instant, over a portal that is made up except for the `files` given. */
export function openSpp(at: string, files: Record<string, PortalFile> = {}): Portal {
  const { site, ...portal } = portalWith(files);
  return Object.assign(openMarket(createSpp, at, site), portal);
}
