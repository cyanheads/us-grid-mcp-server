/**
 * @fileoverview MISO's market reports: hourly prices, in a file for each day, or for older months in a
 * zip of the month's files. The newest day-ahead file is also MISO's list of locations.
 * @module services/operators/miso-reports
 */

import { addDays, dayBounds, localDate } from '@/services/grid/clock.js';
import type {
  CallScope,
  LocationRecord,
  LocationType,
  MarketType,
  PriceRow,
  Revision,
} from '@/services/grid/types.js';
import { checkLastBreak, eachLine, findColumns, numberAt, splitCells } from '@/services/net/csv.js';
import { type SourceRequest, unexpectedReply } from '@/services/net/fetch.js';
import { readCached, UnitCache } from '@/services/net/unit-cache.js';
import { openZip } from '@/services/net/zip.js';
import {
  DAY_MS,
  FILE_COST_MS,
  HOUR_MS,
  HOUR_SEC,
  MINUTE_MS,
  type MisoDeps,
  ZONE,
} from './miso-api.js';
import {
  createPriceArchives,
  createPriceDays,
  type ParsedPrices,
  type PriceDay,
  type PriceDays,
  type PriceParser,
} from './price-days.js';

const FILES = 'https://docs.misoenergy.org/marketreports/';

/** MISO opened its day-ahead and its real-time market on the same day. */
export const FIRST_PRICE_DATE = '2005-04-01';
/** Older months are zips. MISO wrote those of 2022 early in 2025, so later months will follow. */
const FIRST_DAILY_MONTH = '2023-01';
/** Day-ahead prices are ex-post from this month on, and the name of their files says so. */
const FIRST_EXPOST_MONTH = '2015-03';

/** A month is up to 7.7 MB. It takes 0.3 to 1.5 s alone and up to 2.1 s beside three others. */
const ARCHIVE_COST_MS = 3_000;
const RECHECK_MS = 5 * MINUTE_MS;
const KEEP_MS = 7 * DAY_MS;

const REPORTS = {
  da_lmp: {
    name: 'MISO day-ahead hourly prices',
    revision: 'not_stated',
    keepMs: KEEP_MS,
  },
  da_expost_lmp: {
    name: 'MISO day-ahead ex-post hourly prices',
    revision: 'not_stated',
    keepMs: KEEP_MS,
  },
  rt_lmp_prelim: {
    name: 'MISO real-time hourly prices, preliminary',
    revision: 'preliminary',
    keepMs: RECHECK_MS,
  },
  rt_lmp_final: {
    name: 'MISO real-time hourly prices, final',
    revision: 'final',
    keepMs: KEEP_MS,
  },
} as const satisfies Record<string, { keepMs: number; name: string; revision: Revision }>;

type ReportKind = keyof typeof REPORTS;

const monthOf = (date: string): string => date.slice(0, 7);

const reportName = (kind: ReportKind, period: string): string => `${REPORTS[kind].name}, ${period}`;

const dailyFile = (kind: ReportKind, date: string): SourceRequest => ({
  report: reportName(kind, date),
  url: `${FILES}${date.replaceAll('-', '')}_${kind}.csv`,
  costMs: FILE_COST_MS,
});

const monthFile = (kind: ReportKind, month: string): SourceRequest => ({
  report: reportName(kind, month),
  url: `${FILES}${month.replace('-', '')}_${kind}_csv.zip`,
  costMs: ARCHIVE_COST_MS,
});

function archivedKind(type: MarketType, month: string): ReportKind {
  if (type === 'real_time') return 'rt_lmp_final';
  return month < FIRST_EXPOST_MONTH ? 'da_lmp' : 'da_expost_lmp';
}

/* ── Parsing ────────────────────────────────────────────────────────── */

const HOUR_COLUMN = /^HE (\d{1,2})$/;

/** The hour in `HE 5`, which ends at 05:00. */
export function hourEnding(text: string): number | undefined {
  const [, hour] = HOUR_COLUMN.exec(text.trim()) ?? [];
  return hour === undefined ? undefined : Number(hour);
}

export function toPriceRow(
  startMs: number,
  lengthSec: number,
  price: number | undefined,
  congestion: number | undefined,
  loss: number | undefined,
): PriceRow | undefined {
  if (price === undefined) return;
  return {
    startMs,
    lengthSec,
    price,
    ...(congestion !== undefined && { congestion }),
    ...(loss !== undefined && { loss }),
  };
}

/** `02/15/2021`, or in many real-time files `2/15/2021`. */
const REPORT_DATE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/;

type HourValues = Partial<Record<'LMP' | 'MCC' | 'MLC', (number | undefined)[]>>;

/**
 * One line for each node and each part of its price, with a column for each hour. Files through
 * 2005-06-15 have no `Value` column: they list the price alone, on one line a node, and pad names with
 * spaces.
 */
function parseReport(
  file: Uint8Array,
  date: string,
  report: string,
  asked: ReadonlySet<string>,
): ParsedPrices {
  checkLastBreak(file, report);
  let valueColumn: number | undefined;
  /** Empty until the header has been read. */
  let hours: { column: number; hour: number }[] = [];
  let width = 0;
  const nodes = new Map<string, HourValues>();
  eachLine(file, (line) => {
    if (hours.length === 0) {
      const [, month = '', day = '', year] = REPORT_DATE.exec(line) ?? [];
      if (
        year !== undefined &&
        `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}` !== date
      ) {
        throw unexpectedReply(report, 'the report is for another day');
      }
      const header = splitCells(line);
      if (header[0]?.trim() !== 'Node') return;
      hours = header.flatMap((name, column) => {
        const hour = hourEnding(name);
        return hour === undefined ? [] : [{ column, hour }];
      });
      if (hours.length !== 24) throw unexpectedReply(report, 'the header lacks 24 hours');
      width = header.length;
      // A file of prices alone has just the name and the type beside the hours.
      if (width > hours.length + 2) {
        valueColumn = findColumns(header, report, { value: 'Value' }).value;
      }
      return;
    }
    // The header begins with `Node`. Few lines are wanted, and splitting all takes 4 times as long.
    const node = line.slice(0, line.indexOf(',')).trim();
    if (!asked.has(node)) return;
    const cells = splitCells(line);
    if (cells.length !== width) throw unexpectedReply(report, 'a line breaks off');
    const part = valueColumn === undefined ? 'LMP' : cells[valueColumn]?.trim();
    if (part !== 'LMP' && part !== 'MCC' && part !== 'MLC') return;
    const values = nodes.get(node) ?? {};
    values[part] = hours.map(({ column }) => numberAt(cells, column));
    nodes.set(node, values);
  });
  if (hours.length === 0) throw unexpectedReply(report, 'the report has no header');
  const { startMs } = dayBounds(date, ZONE);
  const rows = new Map(
    Array.from(nodes, ([node, { LMP, MCC, MLC }]) => [
      node,
      hours.flatMap(({ hour }, index) => {
        const at = startMs + (hour - 1) * HOUR_MS;
        return toPriceRow(at, HOUR_SEC, LMP?.[index], MCC?.[index], MLC?.[index]) ?? [];
      }),
    ]),
  );
  return { rows };
}

/** `20210215_rt_lmp_final.csv` */
const ARCHIVED_FILE = /^(\d{4})(\d{2})(\d{2})_(\w+)\.csv$/;

/** A parser for each day in a month's zip. */
function openMonth(file: Uint8Array, kind: ReportKind, report: string): Map<string, PriceParser> {
  const days = new Map<string, PriceParser>();
  for (const entry of openZip(file)) {
    const [, year, month, day, entryKind] = ARCHIVED_FILE.exec(entry.name) ?? [];
    if (entryKind !== kind) continue;
    const date = `${year}-${month}-${day}`;
    days.set(date, (asked) => parseReport(entry.read(), date, reportName(kind, date), asked));
  }
  if (days.size === 0) throw unexpectedReply(report, 'the zip has no file named for a day');
  return days;
}

const LOCATION_TYPES: ReadonlyMap<string, LocationType> = new Map([
  ['Loadzone', 'load_zone'],
  ['Interface', 'interface'],
]);

/**
 * `Gennode` is a node. So is a `Hub` whose ID doesn't end like `MINN.HUB`: MISO also gives that type to
 * about 400 internal points, such as `AMIL.IP.AZ`, that nobody trades at.
 */
const locationType = (id: string, type = ''): LocationType =>
  type === 'Hub' && id.endsWith('.HUB') ? 'hub' : (LOCATION_TYPES.get(type) ?? 'node');

function parseLocations(file: Uint8Array, report: string): LocationRecord[] {
  checkLastBreak(file, report);
  let columns: { node: number; type: number } | undefined;
  const records = new Map<string, LocationRecord>();
  eachLine(file, (line) => {
    const cells = splitCells(line);
    if (!columns) {
      if (cells[0] === 'Node') {
        columns = findColumns(cells, report, { node: 'Node', type: 'Type' });
      }
      return;
    }
    const id = cells[columns.node] ?? '';
    if (id === '' || records.has(id)) return;
    records.set(id, {
      id,
      name: id,
      type: locationType(id, cells[columns.type]),
      market: 'MISO',
      marketTypes: ['real_time', 'day_ahead'],
    });
  });
  if (records.size === 0) throw unexpectedReply(report, 'the report lists no nodes');
  return [...records.values()];
}

/* ── Reading ────────────────────────────────────────────────────────── */

export function createReports({ budgets, pacers: { misoFiles } }: MisoDeps) {
  const locationLists = new UnitCache<readonly LocationRecord[] | undefined>(budgets.locations);
  const readFile = createPriceDays(new UnitCache(budgets.priceDays), 'MISO');
  const readZip = createPriceArchives(new UnitCache(budgets.priceDays), 'MISO');
  /** Months since `FIRST_DAILY_MONTH` that were found in a zip, each as `real_time:2023-01`. */
  const zipped = new Set<string>();

  const isZipped = (type: MarketType, month: string): boolean =>
    month < FIRST_DAILY_MONTH || zipped.has(`${type}:${month}`);

  const readReport = (
    call: CallScope,
    kind: ReportKind,
    date: string,
    points: readonly string[],
  ): Promise<PriceDay | undefined> => {
    const request = dailyFile(kind, date);
    const { keepMs, revision } = REPORTS[kind];
    return readFile(
      call,
      misoFiles,
      {
        ...request,
        key: `MISO:${kind}:${date}`,
        revision,
        ttlMs: (day) => (day ? keepMs : RECHECK_MS),
      },
      points,
      (file, asked) => parseReport(file, date, request.report, asked),
    );
  };

  const readMonth = (
    call: CallScope,
    kind: ReportKind,
    month: string,
    points: readonly string[],
  ): Promise<PriceDays | undefined> => {
    const request = monthFile(kind, month);
    const { keepMs, revision } = REPORTS[kind];
    return readZip(
      call,
      misoFiles,
      {
        ...request,
        key: `MISO:${kind}:${month}`,
        revision,
        ttlMs: (days) => (days ? keepMs : RECHECK_MS),
      },
      points,
      (file) => openMonth(file, kind, request.report),
    );
  };

  const readDaily = async (
    call: CallScope,
    type: MarketType,
    date: string,
    points: readonly string[],
  ): Promise<PriceDay | undefined> => {
    if (type === 'day_ahead') return readReport(call, 'da_expost_lmp', date, points);
    // Final prices come days later, so yesterday has none.
    const hasFinal = date < addDays(localDate(Date.now(), ZONE), -1);
    const final = hasFinal ? await readReport(call, 'rt_lmp_final', date, points) : undefined;
    return final ?? readReport(call, 'rt_lmp_prelim', date, points);
  };

  return {
    /** Splits dates in time order into those that one file brings: the days of a zipped month, or one. */
    groupDates: (type: MarketType, dates: readonly string[]): string[][] => [
      ...Map.groupBy(dates, (date) => {
        const month = monthOf(date);
        return isZipped(type, month) ? month : date;
      }).values(),
    ],

    /** Reads one of those groups. A date that MISO has nothing for is left out. */
    async readDates(
      call: CallScope,
      type: MarketType,
      dates: readonly string[],
      points: readonly string[],
    ): Promise<PriceDays['days']> {
      const [date] = dates;
      if (date === undefined) return new Map();
      const month = monthOf(date);
      if (!isZipped(type, month)) {
        const day = await readDaily(call, type, date, points);
        if (day) return new Map([[date, { ok: true, value: day }]]);
        // Only a month that is over can be zipped.
        if (month >= monthOf(localDate(Date.now(), ZONE))) return new Map();
      }
      const found = await readMonth(call, archivedKind(type, month), month, points);
      // A zip can hold one stray day, as the ex-post one of February 2015 does, and not the month.
      if (found && found.days.size >= 28) zipped.add(`${type}:${month}`);
      return found?.days ?? new Map();
    },

    async locations(call: CallScope): Promise<readonly LocationRecord[]> {
      const today = localDate(Date.now(), ZONE);
      for (const date of [today, addDays(today, -1)]) {
        const request = dailyFile('da_expost_lmp', date);
        const unit = {
          ...request,
          key: `MISO:locations:${date}`,
          expect: [404],
          ttlMs: (records: readonly LocationRecord[] | undefined) =>
            records ? DAY_MS : RECHECK_MS,
          bytes: (records: readonly LocationRecord[] | undefined) =>
            1_000 + (records?.length ?? 0) * 200,
        };
        const found = await readCached(call, locationLists, misoFiles, unit, async (reply) =>
          reply.ok ? parseLocations(await reply.bytes(), request.report) : undefined,
        );
        if (found) return found;
      }
      throw unexpectedReply('MISO locations', 'two days have no day-ahead report');
    },
  };
}
