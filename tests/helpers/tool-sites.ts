/**
 * @fileoverview What the data tools' tests need beside `whole-grid.ts`: ERCOT's and OASIS's hosts,
 * NYISO's with day-ahead prices and events, and a check that both sides of a result hold the same.
 * @module tests/helpers/tool-sites
 */

import { expect } from 'vitest';
import { FIVE_MIN_MS, HOUR_MS, MINUTE_MS, utc } from './clock.js';
import { fixtureBytes } from './fixtures.js';
import { EASTERN, localTime, two } from './local-time.js';
import { isoMinute, type Site } from './market.js';
import {
  type Answer,
  absent,
  compact,
  dayAheadFile,
  dayOf,
  LOAD_ZONES,
  sent,
  startsIn,
} from './nyiso.js';
import { nyisoDays, priceFile, type Spikes } from './nyiso-days.js';
import { type Surfaces, shownTables, shownText } from './surfaces.js';
import { buildWorkbook, type NewSheet } from './workbook.js';
import { buildZip } from './zip.js';

/* ── ERCOT ──────────────────────────────────────────────────────────── */

export const ERCOT_HOST = 'www.ercot.com';

/** A report type's id, as ERCOT numbers its lists of files. */
const REAL_TIME_BOOKS = '13061';

export interface ErcotFiles {
  /** By the dashboard's name, such as `system-wide-prices`. */
  dashboards?: Readonly<Record<string, string>>;
  /** The sheets of the real-time price workbook of 2026. */
  sheets?: readonly NewSheet[];
}

/** ERCOT's site with these dashboards and this workbook, and a 404 for all else. */
export function ercotHost({ dashboards = {}, sheets }: ErcotFiles): Site {
  // It is large, so it is packed once.
  const book =
    sheets && buildZip([{ name: 'RTMLZHBSPP_2026.xlsx', text: buildWorkbook([...sheets]) }]);
  return ({ pathname, searchParams }) => {
    const [, dashboard = ''] = /dashboards\/([\w-]+)\.json$/.exec(pathname) ?? [];
    const json = dashboards[dashboard];
    if (json !== undefined) return new Response(json);
    if (book && searchParams.get('reportTypeId') === REAL_TIME_BOOKS) {
      const Document = {
        ConstructedName: 'rpt.00013061.0000000000000000.20261220.0.RTMLZHBSPP_2026.zip',
        DocID: '1',
        Extension: 'zip',
        FriendlyName: 'RTMLZHBSPP_2026',
        PublishDate: '2026-12-20T03:02:09-06:00',
        ReportName: 'Historical RTM Load Zone and Hub Prices',
      };
      return new Response(
        JSON.stringify({ ListDocsByRptTypeRes: { DocumentList: [{ Document }] } }),
      );
    }
    if (book && searchParams.get('doclookupId') === '1') return new Response(new Uint8Array(book));
    return new Response('<html><body>Not found</body></html>', {
      status: 404,
      headers: { 'content-type': 'text/html' },
    });
  };
}

const PRICE_SHEET_HEADER = [
  'Delivery Date',
  'Delivery Hour',
  'Delivery Interval',
  'Repeated Hour Flag',
  'Settlement Point Name',
  'Settlement Point Type',
  'Settlement Point Price',
];

/** One quarter hour of a month's sheet: `11/11/2026`, hour 1 to 24, and interval 1 to 4. */
export interface QuarterHour {
  date: string;
  hour: string;
  interval: string;
  prices: Readonly<Record<string, string>>;
}

/** A sheet as ERCOT writes it, with a zone's `LZEW` twin, which isn't a price of the zone's load. */
export const priceSheet = (month: string, quarters: readonly QuarterHour[]): NewSheet => ({
  name: month,
  rows: [
    PRICE_SHEET_HEADER,
    ...quarters.flatMap(({ date, hour, interval, prices }) =>
      Object.entries(prices).flatMap(([point, price]) => {
        const cells = [date, hour, interval, 'N', point];
        const isZone = point.startsWith('LZ_');
        return [
          ...(isZone ? [[...cells, 'LZEW', '-999']] : []),
          [...cells, isZone ? 'LZ' : 'HU', price],
        ];
      }),
    ),
  ],
});

/* ── OASIS ──────────────────────────────────────────────────────────── */

export const zipReply = (bytes: Uint8Array): Response =>
  new Response(new Uint8Array(bytes), {
    headers: { 'content-type': 'application/x-zip-compressed' },
  });

export type OasisMarket = 'day_ahead' | 'real_time';

/** What a request asks OASIS for. */
export interface OasisAsk {
  endMs: number;
  market: OasisMarket;
  nodes: string[];
  /** The report's name, such as `PRC_LMP`. */
  report: string;
  startMs: number;
}

/** `20261222T08:00-0000`, as OASIS takes a time. */
const oasisTime = (text: string): number =>
  utc(text.replace(/^(\d{4})(\d{2})(\d{2})T(\d{2}:\d{2})-0000$/, '$1-$2-$3T$4Z'));

/** OASIS, which sends an archive for each market type and nodes' set asked for. */
export const oasisHost =
  (archiveFor: (ask: OasisAsk) => Uint8Array): Site =>
  ({ searchParams }) =>
    zipReply(
      archiveFor({
        endMs: oasisTime(searchParams.get('enddatetime') ?? ''),
        market: searchParams.get('queryname') === 'PRC_LMP' ? 'day_ahead' : 'real_time',
        nodes: searchParams.get('node')?.split(',') ?? [],
        report: searchParams.get('queryname') ?? '',
        startMs: oasisTime(searchParams.get('startdatetime') ?? ''),
      }),
    );

/** OASIS's answer for nodes or hours without a price: error 1000. */
export const noOasisData = (): Uint8Array => fixtureBytes('caiso-no-data.zip');

const OASIS_HEADERS = {
  day_ahead:
    'INTERVALSTARTTIME_GMT,INTERVALENDTIME_GMT,OPR_DT,OPR_HR,OPR_INTERVAL,NODE_ID_XML,NODE_ID,NODE,MARKET_RUN_ID,LMP_TYPE,XML_DATA_ITEM,PNODE_RESMRID,GRP_TYPE,POS,MW,GROUP',
  real_time:
    'INTERVALSTARTTIME_GMT,INTERVALENDTIME_GMT,OPR_DT,OPR_HR,NODE_ID_XML,NODE_ID,NODE,MARKET_RUN_ID,LMP_TYPE,XML_DATA_ITEM,PNODE_RESMRID,GRP_TYPE,POS,VALUE,OPR_INTERVAL,GROUP',
} as const;

/** An archive with one price, 41.5, for every interval up to `until`: 40 + 1 + 0.25 + 0.25. */
export function flatOasis({ endMs, market, nodes, startMs }: OasisAsk, until: string): Uint8Array {
  const isDayAhead = market === 'day_ahead';
  const lengthMs = isDayAhead ? HOUR_MS : 5 * MINUTE_MS;
  const parts = { LMP: 41.5, MCC: 1, MCE: 40, MCL: 0.25, MGHG: 0.25 };
  const lines: string[] = [];
  for (let ms = startMs; ms < Math.min(endMs, utc(until)); ms += lengthMs) {
    const [start, end] = [ms, ms + lengthMs].map(
      (at) => `${new Date(at).toISOString().slice(0, 19)}-00:00`,
    );
    for (const node of nodes) {
      for (const [part, value] of Object.entries(parts)) {
        lines.push(
          isDayAhead
            ? `${start},${end},,,0,${node},${node},${node},DAM,${part},,${node},ALL_APNODES,0,${value},1`
            : `${start},${end},,,${node},${node},${node},RTM,${part},,${node},ALL_APNODES,0,${value},1,1`,
        );
      }
    }
  }
  if (lines.length === 0) return noOasisData();
  const text = `${[OASIS_HEADERS[market], ...lines].join('\n')}\n`;
  return buildZip([{ name: 'prices_v12.csv', text }]);
}

/* ── NYISO ──────────────────────────────────────────────────────────── */

/** The file with the newest interval alone. */
const NEWEST = 'realtime_zone_lbmp.csv';

/**
 * NYISO's site as in `nyisoDays()`, with day-ahead prices for every zone and today's events. A
 * day-ahead price is the `stamp()` of its hour, with a loss of 1 and 2 of congestion.
 */
export function nyisoSite(
  now: string,
  { others = {}, spikes }: { others?: Readonly<Record<string, Answer>>; spikes?: Spikes } = {},
): Site {
  const today = localTime(utc(now), EASTERN).date;
  const { hour } = localTime(utc(now), EASTERN);
  // Tomorrow's prices are out at 11:00 on the day before.
  const last = hour >= 11 ? utc(dayOf(today)[1]) + 24 * HOUR_MS : utc(dayOf(today)[1]);
  const newest = priceFile([Math.floor(utc(now) / FIVE_MIN_MS) * FIVE_MIN_MS], spikes ?? {});
  const files = new Proxy(others, {
    get(given, name: string) {
      const own = given[name];
      if (own) return own;
      if (name === NEWEST) return sent(newest);
      const [, y, m, d] = /^(\d{4})(\d{2})(\d{2})damlbmp_zone\.csv$/.exec(name) ?? [];
      if (!y) return;
      const [start, end] = dayOf(`${y}-${m}-${d}`);
      if (utc(end) > last) return absent;
      return sent(dayAheadFile(startsIn(start, end, 60), LOAD_ZONES), isoMinute(utc(start)));
    },
  });
  return nyisoDays(now, spikes ?? {}, files);
}

/** NYISO's file of messages, newest last. */
export const eventsFile = (now: string, message: string): Record<string, Answer> => {
  const { date, hour, minute, usDate } = localTime(utc(now) - 5 * MINUTE_MS, EASTERN);
  return {
    [`${compact(date)}RealTimeEvents.csv`]: sent(
      `Timestamp,Message\r\n${usDate} ${two(hour)}:${two(minute)}:00,${message}\r\n`,
    ),
  };
};

/* ── Both sides ─────────────────────────────────────────────────────── */

/** `name=value`, for each value of a record, with nested records written as `peak.price`. */
function entriesOf(fields: object, prefix = ''): string[] {
  return Object.entries(fields).flatMap(([key, value]): string[] => {
    const name = `${prefix}${key}`;
    if (value === undefined) return [];
    if (Array.isArray(value)) {
      if (value.length === 0) return [`${name}=none`];
      if (value.every((item) => typeof item === 'object')) {
        return value.flatMap((item) => entriesOf(item));
      }
      return [`${name}=${value.join('; ')}`];
    }
    return value && typeof value === 'object' ? entriesOf(value, `${name}.`) : [`${name}=${value}`];
  });
}

/** The same, read from the text: its lines of `**name:** value`, and the cells of its tables. */
function entriesIn(text: string): string[] {
  const lines = text.matchAll(/^(?:- )?\*\*([\w.]+):\*\* (.*(?:\n(?![-|#*\n]).*)*)/gm);
  return [
    ...Array.from(lines, ([, name, value = '']) => `${name}=${shownText(value)}`),
    ...shownTables(text).flatMap(({ columns, rows }) =>
      rows.flatMap((cells) =>
        cells.flatMap((cell, at) => (cell === '' ? [] : `${columns[at]}=${cell}`)),
      ),
    ),
  ];
}

const CONTEXT = ['notice', 'truncated', 'shown', 'cap'];

/**
 * Checks that a call worked, and that its text has every value of the data under the same name and
 * as often, and nothing more. What to know about the call (`notice` and the like) is checked by itself.
 */
export function expectSame({ isError, structured, text }: Surfaces): void {
  expect(isError, text).toBe(false);
  const data = Object.fromEntries(
    Object.entries(structured).filter(([name]) => !CONTEXT.includes(name)),
  );
  const shown = entriesIn(text).filter((entry) => !CONTEXT.includes(entry.split('=')[0] ?? ''));
  // An empty list is an empty cell in a table, whose column says which one.
  const columns = new Set(shownTables(text).flatMap((table) => table.columns));
  const isBlankCell = (entry: string): boolean =>
    entry.endsWith('=none') && columns.has(entry.slice(0, -'=none'.length));
  const both = [shown, entriesOf(data)].map((entries) =>
    entries.filter((entry) => !isBlankCell(entry)).toSorted(),
  );
  expect(both[0]).toEqual(both[1]);
  const plain = text.replace(/\\([!-/:-@[-`{-~])/g, '$1');
  for (const name of CONTEXT) {
    if (structured[name] !== undefined) expect(plain).toContain(String(structured[name]));
  }
}

/** The data of a result, once `expectSame` has passed on it. `T` is asserted, not checked. */
export function checkedData<T>(surfaces: Surfaces): T {
  expectSame(surfaces);
  return surfaces.structured as unknown as T;
}
