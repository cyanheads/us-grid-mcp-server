/**
 * @fileoverview The services behind the data tools, whole, over a network that answers by host: the
 * operators, EIA, the planner between them, and place names. Also files written the way EIA and
 * CAISO's Outlook write them, in which every number names its own time.
 * @module tests/helpers/whole-grid
 */

import type { AnyToolDefinition } from '@cyanheads/mcp-ts-core';
import { runToolContract } from '@cyanheads/mcp-ts-core/testing';
import { onTestFinished, vi } from 'vitest';
import type { ServerConfig } from '@/config/server-config.js';
import {
  disposeGridService,
  type GridService,
  getGridService,
  initGridService,
} from '@/services/grid/grid-service.js';
import type {
  CallScope,
  GenerationRow,
  LoadRow,
  RegionRef,
  Series,
  Window,
} from '@/services/grid/types.js';
import { startCall, stopClock, utc } from './clock.js';
import { eiaFile, eiaFixture, noSuchFile, regionRef } from './eia.js';
import { dayStart, localTime, two } from './local-time.js';
import { type Site, settle } from './market.js';
import { type Surfaces, surfacesOf } from './surfaces.js';
import { fakeNetwork } from './upstream.js';

const FIVE_MIN_MS = 300_000;
const HOUR_MS = 3_600_000;

/* ── The services ───────────────────────────────────────────────────── */

export const HOSTS = {
  caisoOasis: 'oasis.caiso.com',
  caisoOutlook: 'www.caiso.com',
  eiaApi: 'api.eia.gov',
  eiaFiles: 'www.eia.gov',
  nyiso: 'mis.nyiso.com',
  spp: 'portal.spp.org',
} as const;

export interface Grid {
  /** What was asked for since the last look: the host, and the last two parts of the path. */
  asked(): string[];
  /** One tool call from start to finish. `changes` shrinks what it may spend. */
  call<T>(
    ask: (service: GridService, call: CallScope) => Promise<T>,
    changes?: Partial<CallScope>,
  ): Promise<T>;
  generation(keys: readonly string[], window: Window, ask?: Ask): Promise<Series<GenerationRow>[]>;
  /** Demand of each region, in the order asked. */
  load(keys: readonly string[], window: Window, ask?: Ask): Promise<Series<LoadRow>[]>;
  /** A tool through its schemas, its handler, and both sides of its result. */
  run(tool: AnyToolDefinition, input: Record<string, unknown>): Promise<Surfaces>;
  /** What each host sends from now on. A host that isn't here fails the test that asks it. */
  sites: Partial<Record<string, Site>>;
}

export interface Ask {
  changes?: Partial<CallScope>;
  source?: 'auto' | 'eia';
}

const NO_SETTINGS: ServerConfig = {
  dataframeDropEnabled: false,
  disabledMarkets: new Set(),
  eiaApiKey: undefined,
  pjmApiKey: undefined,
};

/** Starts the services at an instant, with empty caches and rested pacers. */
export function openGrid(
  at: string,
  sites: Grid['sites'],
  settings: Partial<ServerConfig> = {},
): Grid {
  stopClock(at);
  // Takes the give and take out of the waits before a retry.
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  const strangers = new Set<string>();
  onTestFinished(() => {
    if (strangers.size > 0) throw new Error(`No site for ${[...strangers].join(', ')}`);
  });
  const http = fakeNetwork((request) => {
    const url = new URL(request.url);
    const site = grid.sites[url.host];
    if (site) return site(url, request);
    strangers.add(url.host);
    throw new Error(`No site for ${url.host}`);
  });
  initGridService({ ...NO_SETTINGS, ...settings });
  onTestFinished(disposeGridService);

  const inOrder = <T>(keys: readonly string[], found: ReadonlyMap<string, T>): T[] =>
    keys.map((key) => {
      const one = found.get(key);
      if (!one) throw new Error(`No series for ${key}.`);
      return one;
    });
  const refs = (keys: readonly string[]): RegionRef[] => keys.map(regionRef);
  let looked = 0;
  const grid: Grid = {
    sites,
    asked() {
      const fresh = http.calls.slice(looked).map(({ request }) => {
        const { host, pathname } = new URL(request.url);
        return `${host} ${pathname.split('/').slice(-2).join('/')}`;
      });
      looked = http.calls.length;
      return fresh;
    },
    call: (ask, changes) => settle(ask(getGridService(), { ...startCall().call, ...changes })),
    generation: async (keys, window, { changes, source = 'auto' } = {}) =>
      inOrder(
        keys,
        await grid.call(
          ({ planner }, call) => planner.generation(refs(keys), window, source, call),
          changes,
        ),
      ),
    load: async (keys, window, { changes, source = 'auto' } = {}) =>
      inOrder(
        keys,
        await grid.call(
          ({ planner }, call) => planner.load(refs(keys), window, source, call),
          changes,
        ),
      ),
    run: async (tool, input) => surfacesOf(await settle(runToolContract(tool, input))),
  };
  return grid;
}

/* ── EIA's files ────────────────────────────────────────────────────── */

const ZONES: Readonly<Record<string, string>> = {
  CISO: 'America/Los_Angeles',
  ERCO: 'America/Chicago',
  ISNE: 'America/New_York',
  MISO: 'America/New_York',
  NYIS: 'America/New_York',
  PJM: 'America/New_York',
  SCL: 'America/Los_Angeles',
  SWPP: 'America/Chicago',
};

/** Hours from the start of 2018, which a file's numbers count from. */
const hourNumber = (ms: number): number => Math.floor((ms - utc('2018-01-01T00:00Z')) / HOUR_MS);

/** What a test's EIA file says for the hour that holds an instant. No operator's file says it. */
export const eiaDemand = (ms: number): number => 200_000 + hourNumber(ms);
export const eiaForecast = (ms: number): number => 400_000 + hourNumber(ms);
export const eiaGas = (ms: number): number => 600_000 + hourNumber(ms);

/** Hours of one authority, or of a part of it such as `NYIS:ZONJ`. */
export interface EiaHours {
  end: string;
  /** Hours for which only the forecast is there yet, after `end`. */
  forecastTo?: string;
  key: string;
  start: string;
}

/** `07/01/2026 6:00:00 AM`. */
const usTime = (usDate: string, hour: number): string =>
  `${usDate} ${hour % 12 || 12}:00:00 ${hour < 12 ? 'AM' : 'PM'}`;

function eiaLines(
  hours: readonly EiaHours[],
  valuesAt: (key: string, ms: number, isMeasured: boolean) => (column: string) => string | number,
  columns: readonly string[],
): string {
  const lines: string[] = [];
  for (const { end, forecastTo = end, key, start } of hours) {
    const [authority = ''] = key.split(':');
    const timeZone = ZONES[authority] ?? 'America/New_York';
    let local = localTime(utc(start), timeZone);
    for (let ms = utc(start); ms < utc(forecastTo); ms += HOUR_MS) {
      const localEnd = localTime(ms + HOUR_MS, timeZone);
      const [year, month, day] = new Date(ms + HOUR_MS).toISOString().slice(0, 10).split('-');
      const known: Record<string, string | number> = {
        'Balancing Authority': authority,
        'Data Date': local.usDate,
        'Hour Number': local.hour + 1,
        'Local Time at End of Hour': usTime(localEnd.usDate, localEnd.hour),
        'UTC Time at End of Hour': usTime(
          `${month}/${day}/${year}`,
          new Date(ms + HOUR_MS).getUTCHours(),
        ),
      };
      const valueAt = valuesAt(key, ms, ms < utc(end));
      lines.push(columns.map((column) => known[column] ?? valueAt(column)).join(','));
      local = localEnd;
    }
  }
  return lines.join('\n');
}

/** The first line of EIA's own file, in the layout since July 2024 or the one before it. */
const headerOf = (fixture: string): string => eiaFixture(fixture).split(/\r?\n/, 1)[0] ?? '';

/** A `BALANCE` file, demand and gas as reported and as adjusted, under EIA's own header. */
export function balanceFile(
  hours: readonly EiaHours[],
  { isOldLayout = false }: { isOldLayout?: boolean } = {},
): string {
  const header = headerOf(
    isOldLayout ? 'eia-balance-2019-jan-jun.csv' : 'eia-balance-2026-jul-dec.csv',
  );
  const columns = header.split(',').map((cell) => cell.replaceAll('"', ''));
  const lines = eiaLines(
    hours,
    (_, ms, isMeasured) => (column) => {
      if (column === 'Demand Forecast (MW)') return eiaForecast(ms);
      if (!isMeasured) return '';
      if (column === 'Demand (MW)' || column === 'Demand (MW) (Adjusted)') return eiaDemand(ms);
      if (/ from Natural Gas(?: \(Adjusted\))?$/.test(column)) return eiaGas(ms);
      return '';
    },
    columns,
  );
  return `${header}\n${lines}\n`;
}

/**
 * The same file where an authority sent no demand for the hours that start at these times. EIA then
 * often puts the forecast in its place, as it did for MISO on the morning of 2026-01-24.
 */
export function withFilledDemand(
  file: string,
  authority: string,
  starts: readonly string[],
): string {
  const [header = '', ...lines] = file.split(/\r?\n/);
  const names = header.split(',').map((cell) => cell.replaceAll('"', ''));
  const at = (name: string) => names.indexOf(name);
  const ends = new Set(
    starts.map((start) => {
      const end = new Date(utc(start) + HOUR_MS);
      const [year, month, day] = end.toISOString().slice(0, 10).split('-');
      return usTime(`${month}/${day}/${year}`, end.getUTCHours());
    }),
  );
  const filled = lines.map((line) => {
    const cells = line.split(',');
    if (cells[0] !== authority || !ends.has(cells[at('UTC Time at End of Hour')] ?? ''))
      return line;
    cells[at('Demand (MW)')] = '';
    cells[at('Demand (MW) (Adjusted)')] = cells[at('Demand Forecast (MW)')] ?? '';
    return cells.join(',');
  });
  return [header, ...filled].join('\n');
}

const SUBREGION_HEADER =
  '"Balancing Authority","Data Date","Hour Number","Sub-Region","Demand (MW)","Local Time at End of Hour","UTC Time at End of Hour"';

/** A `SUBREGION` file, under the header that EIA's had on 2026-12-24. */
export function subRegionFile(hours: readonly EiaHours[]): string {
  const columns = SUBREGION_HEADER.split(',').map((cell) => cell.replaceAll('"', ''));
  const lines = eiaLines(
    hours,
    (key, ms, isMeasured) => (column) => {
      if (column === 'Sub-Region') return key.split(':')[1] ?? '';
      return isMeasured ? eiaDemand(ms) : '';
    },
    columns,
  );
  return `${SUBREGION_HEADER}\n${lines}\n`;
}

/** EIA's file host with these files, keyed as in `BALANCE_2026_Jul_Dec`, and its page for others. */
export const eiaHost =
  (files: Readonly<Record<string, string | Site>>): Site =>
  (url, request) => {
    const file = files[/EIA930_(\w+)\.csv$/.exec(url.pathname)?.[1] ?? ''];
    if (file === undefined) return noSuchFile();
    return typeof file === 'string' ? eiaFile(file)(url, request) : file(url, request);
  };

/* ── CAISO's Outlook ────────────────────────────────────────────────── */

const PACIFIC = 'America/Los_Angeles';

/** Five-minute steps from the start of 2018. */
const stepNumber = (ms: number): number => (ms - utc('2018-01-01T00:00Z')) / FIVE_MIN_MS;

/** What a test's Outlook files say for the five minutes that start at an instant. */
export const caisoDemand = (startMs: number): number => 1_000_000 + stepNumber(startMs);
export const caisoForecast = (startMs: number): number => 3_000_000 + stepNumber(startMs);
export const caisoNuclear = (startMs: number): number => 5_000_000 + stepNumber(startMs);

/** The rows of an Outlook file for a day without a clock change, labeled with the interval's end. */
function outlookLines(
  date: string,
  rowAt: (startMs: number) => string,
  nowMs = Number.POSITIVE_INFINITY,
): string {
  const lines: string[] = [];
  const firstMs = dayStart(date, PACIFIC);
  for (let step = 0; step < 288; step++) {
    const labelMs = firstMs + step * FIVE_MIN_MS;
    if (labelMs > nowMs) break;
    const { hour, minute } = localTime(labelMs, PACIFIC);
    lines.push(`${two(hour)}:${two(minute)},${rowAt(labelMs - FIVE_MIN_MS)}\r\n`);
  }
  return lines.join('');
}

/** `demand.csv` for a date, measured up to `nowMs`. */
export const outlookDemand = (date: string, nowMs = Number.POSITIVE_INFINITY): string =>
  `Time,Day ahead forecast,Hour ahead forecast,Current demand,Demand response\r\n${outlookLines(
    date,
    (startMs) =>
      `${caisoForecast(startMs)},${caisoForecast(startMs)},${startMs + FIVE_MIN_MS <= nowMs ? caisoDemand(startMs) : ''},`,
  )}`;

/** `fuelsource.csv` for a date, with only nuclear running, as it stands at `nowMs`. */
export const outlookFuel = (date: string, nowMs?: number): string =>
  `Time,Solar,Wind,Geothermal,Biomass,Biogas,Small hydro,Coal,Nuclear,Natural Gas,Large Hydro,Batteries,Imports,Other\r\n${outlookLines(
    date,
    (startMs) => `0,0,0,0,0,0,0,${caisoNuclear(startMs)},0,0,0,0,0`,
    nowMs,
  )}`;

/**
 * Outlook as it stands at `now`: today's file under `current`, every day's under `history`. `days`
 * replaces what it sends for a date.
 */
export function outlookHost(now: string, days: Readonly<Record<string, Site>> = {}): Site {
  const today = localTime(utc(now), PACIFIC).date;
  return (url, request) => {
    const [folder = '', file = ''] = url.pathname.split('/').slice(-2);
    const date =
      folder === 'current'
        ? today
        : `${folder.slice(0, 4)}-${folder.slice(4, 6)}-${folder.slice(6, 8)}`;
    const other = days[date];
    if (other) return other(url, request);
    const text =
      file === 'demand.csv' ? outlookDemand(date, utc(now)) : outlookFuel(date, utc(now));
    return new Response(text, { headers: { 'content-type': 'text/csv' } });
  };
}
