/**
 * @fileoverview NYISO: daily files and month archives of prices, zone load, load forecast, and fuel mix.
 * @module services/operators/nyiso
 */

import { logger, withExtra } from '@cyanheads/mcp-ts-core/utils';
import {
  addDays,
  dayBounds,
  localDate,
  localDates,
  type WallTime,
  walkLabels,
  wallOnDate,
  wallTime,
  wallToUtc,
} from '@/services/grid/clock.js';
import { fuelForLabel } from '@/services/grid/fuels.js';
import {
  type Block,
  currentInterval,
  cut,
  endOf,
  explainHoles,
  hourOf,
  hoursIn,
  newestOnly,
  readable,
  toBlockSeries,
  toSegments,
  type Why,
} from '@/services/grid/series.js';
import type {
  CallScope,
  Fuel,
  GenerationRow,
  Interval,
  LoadRow,
  MarketType,
  OperatorModule,
  OperatorStatus,
  PriceRow,
  RegionRef,
  Segment,
  Series,
  SourceRef,
  Span,
} from '@/services/grid/types.js';
import {
  checkLastBreak,
  eachLine,
  findColumns,
  type HeaderText,
  numberAt,
  splitCells,
  splitRow,
} from '@/services/net/csv.js';
import {
  type FailedRead,
  failedRead,
  lastModifiedMs,
  type SourceRequest,
  unexpectedReply,
} from '@/services/net/fetch.js';
import type { Pacers } from '@/services/net/pacers.js';
import { type CachePolicy, readCached, readUnits, UnitCache } from '@/services/net/unit-cache.js';
import { openZip } from '@/services/net/zip.js';
import { bundledPoints } from '@/services/places/bundled-places.js';
import type { OperatorBudgets } from './operator-deps.js';

export interface NyisoDeps {
  readonly budgets: OperatorBudgets;
  readonly pacers: Pick<Pacers, 'nyiso'>;
}

const ZONE = 'America/New_York';
const SITE = 'http://mis.nyiso.com/public/';
/** The whole system, by its EIA code. */
const AUTHORITY = 'NYIS';

const SECOND_MS = 1_000;
const MINUTE_MS = 60 * SECOND_MS;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const HOUR_SEC = HOUR_MS / SECOND_MS;
const FIVE_MIN_MS = 5 * MINUTE_MS;
const FIVE_MIN_SEC = FIVE_MIN_MS / SECOND_MS;
/** Labels can be a second or more off their mark. Two that are further apart have a hole between them. */
const LONGEST_MS = FIVE_MIN_MS + 30 * SECOND_MS;

const FILE_COST_MS = 1_000;
const ARCHIVE_COST_MS = 2_000;
/** Past days needed from one month before its archive is read instead of a file for each. */
const ARCHIVE_DAYS = 4;
/** A day's files can still grow this long after midnight. */
const CLOSING_MS = HOUR_MS;

/** NYISO opened its markets on this day. */
const FIRST_PRICE_DATE = '1999-11-18';
const FIRST_FUEL_DATE = '2016-01-01';
/** The oldest month whose load archive was checked. */
const FIRST_LOAD_DATE = '2018-06-01';

/** A forecast file covers its own date and the five after it. */
const FORECAST_DAYS_AHEAD = 5;
/**
 * A forecast file is posted about 07:10 Eastern on the day before its date and isn't changed after
 * that. For its own date it is the day-ahead forecast, the one NYISO reports to EIA.
 */
const FORECAST_POSTED_MINUTE = 7 * 60 + 15;
/** Day-ahead prices are posted about 09:33 Eastern on the day before. */
const DAY_AHEAD_POSTED_MINUTE = 9 * 60 + 35;

/** The load zones by EIA's sub-region code: their name in the price and load files, and in the forecast's header. */
const LOAD_ZONES: ReadonlyMap<string, { forecast: string; name: string }> = new Map([
  ['ZONA', { name: 'WEST', forecast: 'West' }],
  ['ZONB', { name: 'GENESE', forecast: 'Genese' }],
  ['ZONC', { name: 'CENTRL', forecast: 'Centrl' }],
  ['ZOND', { name: 'NORTH', forecast: 'North' }],
  ['ZONE', { name: 'MHK VL', forecast: 'Mhk Vl' }],
  ['ZONF', { name: 'CAPITL', forecast: 'Capitl' }],
  ['ZONG', { name: 'HUD VL', forecast: 'Hud Vl' }],
  ['ZONH', { name: 'MILLWD', forecast: 'Millwd' }],
  ['ZONI', { name: 'DUNWOD', forecast: 'Dunwod' }],
  ['ZONJ', { name: 'N.Y.C.', forecast: 'N.Y.C.' }],
  ['ZONK', { name: 'LONGIL', forecast: 'Longil' }],
]);
const ZONE_NAMES = Array.from(LOAD_ZONES.values(), ({ name }) => name);
/** The forecast's column for the whole system. */
const SYSTEM = 'NYISO';

/* ── Tables ─────────────────────────────────────────────────────────── */

/** Numbers by column over a run of uneven intervals, packed: a month has 9,000 at 15 points. */
class Table {
  readonly #columns: ReadonlyMap<string, Float64Array>;
  readonly #lengthsSec: Float64Array;
  readonly #startsMs: Float64Array;

  /** `values` holds a list for each column with an entry for each interval, `NaN` where it has none. */
  constructor(intervals: readonly (Interval | undefined)[], values: ReadonlyMap<string, number[]>) {
    const kept = intervals.flatMap((interval, row) => (interval ? [{ ...interval, row }] : []));
    this.#startsMs = Float64Array.from(kept, ({ startMs }) => startMs);
    this.#lengthsSec = Float64Array.from(kept, ({ lengthSec }) => lengthSec);
    this.#columns = new Map(
      Array.from(values, ([column, list]) => [
        column,
        Float64Array.from(kept, ({ row }) => list[row] ?? Number.NaN),
      ]),
    );
  }

  get bytes(): number {
    return 1_000 + (this.#columns.size + 2) * (100 + this.#startsMs.byteLength);
  }

  get columnNames(): string[] {
    return [...this.#columns.keys()];
  }

  /** The end of the last interval, if there is any. */
  get endMs(): number | undefined {
    const startMs = this.#startsMs.at(-1);
    return startMs && startMs + (this.#lengthsSec.at(-1) ?? 0) * SECOND_MS;
  }

  /** Reads one column by row number. */
  column(name: string): (row: number) => number | undefined {
    const values = this.#columns.get(name);
    return (row) => {
      const value = values?.[row];
      return value === undefined || Number.isNaN(value) ? undefined : value;
    };
  }

  /** What `toRow` makes of each interval, in time order. */
  toRows<Row>(toRow: (interval: Interval, row: number) => Row | undefined): Row[] {
    const rows: Row[] = [];
    for (const [index, startMs] of this.#startsMs.entries()) {
      const row = toRow({ startMs, lengthSec: this.#lengthsSec[index] ?? 0 }, index);
      if (row !== undefined) rows.push(row);
    }
    return rows;
  }
}

/** The values of a table being read, by column and row number. */
class Columns extends Map<string, number[]> {
  /** Adds to what is there, as when several labels are one fuel. A missing value makes the sum missing. */
  add(column: string, row: number, value: number | undefined): void {
    let values = this.get(column);
    if (!values) {
      values = [];
      this.set(column, values);
    }
    values[row] = (values[row] ?? 0) + (value ?? Number.NaN);
  }
}

/* ── File formats ───────────────────────────────────────────────────── */

/** What a parser is told beside the text. */
interface FileFacts {
  call: CallScope;
  day: Span;
  report: string;
  /** When NYISO wrote the file. */
  writtenMs: number;
}

type Instants = readonly (number | undefined)[];

const US_TIME = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})(?::(\d{2}))?$/;

/** `12/23/2026 00:05:00`, or without seconds, on Eastern clocks. */
function parseTime(text: string, report: string): WallTime {
  const [, month, day, year, hour, minute, second = '0'] = US_TIME.exec(text) ?? [];
  if (minute === undefined) {
    throw unexpectedReply(report, `"${text.slice(0, 40)}" is not a time`);
  }
  return wallTime(
    Number(year),
    Number(month),
    Number(day),
    Number(hour),
    Number(minute),
    Number(second),
  );
}

/** Hours to add for UTC, by the text of a `Time Zone` column. */
const HOURS_TO_UTC: ReadonlyMap<string, number> = new Map([
  ['EST', 5],
  ['EDT', 4],
]);

/**
 * Reads a file that lists every name at one time, then every name at the next, and hands on each line
 * with its row number. Returns each row's instant. A row begins where the time changes or a name comes
 * again: the day-ahead file writes both passes of the repeated hour with one label.
 */
function readRows<Column extends string>(
  text: Uint8Array,
  report: string,
  headers: Readonly<Record<Column | 'name' | 'time', HeaderText>>,
  onLine: (row: number, name: string, valueIn: (column: Column) => number | undefined) => void,
): Instants {
  let header: string[] | undefined;
  let columns: (Record<Column | 'name' | 'time', number> & { clock?: number }) | undefined;
  const labels: WallTime[] = [];
  const clocks: string[] = [];
  const names = new Set<string>();
  let time = '';
  eachLine(text, (line) => {
    if (!header || !columns) {
      header = splitCells(line);
      columns = findColumns(header, report, headers, { clock: 'Time Zone' });
      return;
    }
    const cells = splitRow(line, header, report);
    const at = columns;
    const name = cells[at.name] ?? '';
    const lineTime = cells[at.time] ?? '';
    if (lineTime !== time || names.has(name)) {
      time = lineTime;
      names.clear();
      labels.push(parseTime(time, report));
      if (at.clock !== undefined) clocks.push(cells[at.clock] ?? '');
    }
    names.add(name);
    onLine(labels.length - 1, name, (column) => numberAt(cells, at[column]));
  });
  if (!header) throw unexpectedReply(report, 'the file is empty');
  if (clocks.length === 0) return walkLabels(labels, ZONE);
  return labels.map((label, row) => {
    const hours = HOURS_TO_UTC.get(clocks[row] ?? '');
    if (hours === undefined) throw unexpectedReply(report, 'a row names no known time zone');
    return label + hours * HOUR_MS;
  });
}

/** Returns a day's instants. Every file starts with a label of its own day, or has no rows yet. */
function onDay(instants: Instants, { day, report }: FileFacts): Instants {
  const first = instants.find((instant) => instant !== undefined);
  if (first !== undefined && (first < day.startMs || first >= day.endMs)) {
    throw unexpectedReply(report, 'the file is for another day');
  }
  return instants;
}

/**
 * Intervals that end at their labels. Each begins at the label before it, because NYISO adds intervals
 * between the 5-minute marks. One longer than `longestMs` is taken for 5 minutes after a hole.
 */
function endingAt(
  instants: Instants,
  limits: Span,
  longestMs = LONGEST_MS,
): (Interval | undefined)[] {
  const intervals: (Interval | undefined)[] = [];
  let previousMs = limits.startMs;
  for (const endMs of instants) {
    if (endMs === undefined || endMs <= previousMs || endMs > limits.endMs) {
      intervals.push(undefined);
      continue;
    }
    const startMs = endMs - previousMs <= longestMs ? previousMs : endMs - FIVE_MIN_MS;
    intervals.push({ startMs, lengthSec: (endMs - startMs) / SECOND_MS });
    previousMs = endMs;
  }
  return intervals;
}

/** Intervals that begin at their labels and last until the next one. */
function startingAt(instants: Instants, limits: Span): (Interval | undefined)[] {
  const intervals: (Interval | undefined)[] = [];
  let nextMs = limits.endMs;
  for (const startMs of instants.toReversed()) {
    if (startMs === undefined || startMs >= nextMs) {
      intervals.push(undefined);
      continue;
    }
    intervals.push({ startMs, lengthSec: (nextMs - startMs) / SECOND_MS });
    nextMs = startMs;
  }
  return intervals.reverse();
}

/**
 * The intervals of a real-time price file. Through 2005-01-30 a label is when its interval begins, so
 * a file starts at midnight. Since then it is when it ends, and a file never does. Either way a price
 * holds until the next label or since the last, however far: NYISO's hourly prices are these averages.
 */
const pricedIntervals = (instants: Instants, limits: Span): (Interval | undefined)[] =>
  instants[0] === limits.startMs
    ? startingAt(instants, limits)
    : endingAt(instants, limits, Number.POSITIVE_INFINITY);

const hoursFrom = (instants: Instants): (Interval | undefined)[] =>
  instants.map((startMs) => (startMs === undefined ? undefined : { startMs, lengthSec: HOUR_SEC }));

const priceColumn = (point: string, field: 'congestion' | 'loss' | 'price'): string =>
  `${point}|${field}`;

function parsePrices(
  text: Uint8Array,
  report: string,
  toIntervals: (instants: Instants) => (Interval | undefined)[],
): Table {
  checkLastBreak(text, report);
  const values = new Columns();
  const headers = {
    time: 'Time Stamp',
    name: 'Name',
    price: 'LBMP ($/MWHr)',
    loss: 'Marginal Cost Losses ($/MWHr)',
    congestion: 'Marginal Cost Congestion ($/MWHr)',
  };
  const instants = readRows(text, report, headers, (row, name, valueIn) => {
    // NYISO's price is energy + losses − congestion.
    const congestion = 0 - (valueIn('congestion') ?? Number.NaN);
    values.add(priceColumn(name, 'price'), row, valueIn('price'));
    values.add(priceColumn(name, 'loss'), row, valueIn('loss'));
    values.add(priceColumn(name, 'congestion'), row, congestion);
  });
  return new Table(toIntervals(instants), values);
}

/**
 * Real-time files of today and tomorrow end with rows for intervals that haven't happened, which are
 * left out: those that end more than 5 minutes after the file was written.
 */
const parseRealTime = (text: Uint8Array, facts: FileFacts): Table =>
  parsePrices(text, facts.report, (instants) => {
    const { day, writtenMs } = facts;
    const limits = { ...day, endMs: Math.min(day.endMs, writtenMs + FIVE_MIN_MS) };
    return pricedIntervals(onDay(instants, facts), limits);
  });

const parseDayAhead = (text: Uint8Array, facts: FileFacts): Table =>
  parsePrices(text, facts.report, (instants) => hoursFrom(onDay(instants, facts)));

/**
 * A load file runs from the label 00:00 through 23:55. Labels are interval ends, so its first row is
 * the last interval of the day before.
 */
function parseLoad(text: Uint8Array, facts: FileFacts): Table {
  const { day, report } = facts;
  checkLastBreak(text, report);
  const values = new Columns();
  const headers = { time: 'Time Stamp', name: 'Name', load: 'Load' };
  const instants = readRows(text, report, headers, (row, name, valueIn) =>
    values.add(name, row, valueIn('load')),
  );
  const limits = { startMs: day.startMs - FIVE_MIN_MS, endMs: day.endMs };
  return new Table(endingAt(onDay(instants, facts), limits), values);
}

/** The columns are fuels. This is the one report whose last line has no line break. */
function parseFuelMix(text: Uint8Array, facts: FileFacts): Table {
  const { call, day, report } = facts;
  const values = new Columns();
  const unknown = new Set<string>();
  // Older files say MWh over the same numbers.
  const headers = { time: 'Time Stamp', name: 'Fuel Category', mw: ['Gen MW', 'Gen MWh'] };
  const instants = readRows(text, report, headers, (row, name, valueIn) => {
    const fuel = fuelForLabel('NYISO', name);
    if (!fuel) unknown.add(name);
    values.add(fuel ?? 'unknown', row, valueIn('mw'));
  });
  if (unknown.size > 0) {
    logger.warning(
      `${report}: a fuel isn't in the vocabulary.`,
      withExtra(call.ctx, { fuels: [...unknown] }),
    );
  }
  return new Table(endingAt(onDay(instants, facts), day), values);
}

/** One line an hour, one column a zone. */
function parseForecast(text: Uint8Array, facts: FileFacts): Table {
  const { report } = facts;
  checkLastBreak(text, report);
  const values = new Columns();
  const labels: WallTime[] = [];
  let header: string[] | undefined;
  let timeColumn = 0;
  const nameColumns: [name: string, column: number][] = [];
  eachLine(text, (line) => {
    if (!header) {
      header = splitCells(line);
      timeColumn = findColumns(header, report, { time: 'Time Stamp' }).time;
      for (const { forecast, name } of [
        { name: SYSTEM, forecast: SYSTEM },
        ...LOAD_ZONES.values(),
      ]) {
        nameColumns.push([name, findColumns(header, report, { load: forecast }).load]);
      }
      return;
    }
    const cells = splitRow(line, header, report);
    const row = labels.push(parseTime(cells[timeColumn] ?? '', report)) - 1;
    for (const [name, column] of nameColumns) values.add(name, row, numberAt(cells, column));
  });
  return new Table(hoursFrom(onDay(walkLabels(labels, ZONE), facts)), values);
}

/* ── Files and archives ─────────────────────────────────────────────── */

/** One day of one report. */
interface DayFile {
  /** A month archive's copy from before the day was over, which lacks the rest of it. */
  isEarly?: boolean;
  /** The file has all it will ever have up to here. Later intervals may still come. */
  settledMs: number;
  source: SourceRef;
  table: Table;
}

type PriceTable = Pick<DayFile, 'source' | 'table'>;
type DayFiles = ReadonlyMap<string, DayFile>;

/** Days of one report by date. A day the source failed on leaves the others as they are. */
interface DaysRead {
  failed: Map<string, FailedRead>;
  files: Map<string, DayFile>;
}

/** One of NYISO's reports: a file a day, and an archive a month. */
interface FileSet {
  cache: UnitCache<DayFiles>;
  /** The name of its files after the date. */
  file: string;
  folder: string;
  /** Written all day long, unlike a file that is posted once and complete. */
  grows: boolean;
  /** How long a finished day is kept. */
  keepMs: number;
  parse(text: Uint8Array, facts: FileFacts): Table;
  /** How long a day that may change is kept. */
  recheckMs: number;
  report: string;
}

const ARCHIVED_FILE = /^(\d{4})(\d{2})(\d{2})\w+\.csv$/;

const monthOf = (date: string): string => date.slice(0, 7);

const isClosed = (date: string): boolean => dayBounds(date, ZONE).endMs + CLOSING_MS <= Date.now();

/** The last date of the month that `date` is in. */
function monthEnd(date: string): string {
  const [year = 0, month = 0] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

/**
 * Groups dates the way they are best read: the past days of one month together when there are enough
 * of them to be worth its archive, and every other day alone.
 */
function groupDates(dates: readonly string[]): string[][] {
  const groups = Map.groupBy(dates, (date) => (isClosed(date) ? monthOf(date) : date));
  return [...groups.values()].flatMap((group) =>
    group.length >= ARCHIVE_DAYS ? [group] : group.map((date) => [date]),
  );
}

function createFiles({ budgets, pacers: { nyiso } }: NyisoDeps) {
  const prices = {
    cache: new UnitCache<DayFiles>(budgets.priceDays),
    keepMs: 7 * DAY_MS,
    recheckMs: 5 * MINUTE_MS,
  };
  const grid = {
    cache: new UnitCache<DayFiles>(budgets.loadAndGeneration),
    keepMs: DAY_MS,
    recheckMs: MINUTE_MS,
  };
  const sets = {
    realTime: {
      ...prices,
      folder: 'realtime',
      file: 'realtime_zone',
      report: 'NYISO real-time zone prices',
      grows: true,
      parse: parseRealTime,
    },
    dayAhead: {
      ...prices,
      folder: 'damlbmp',
      file: 'damlbmp_zone',
      report: 'NYISO day-ahead zone prices',
      grows: false,
      parse: parseDayAhead,
    },
    load: {
      ...grid,
      folder: 'pal',
      file: 'pal',
      report: 'NYISO real-time actual load',
      grows: true,
      parse: parseLoad,
    },
    forecast: {
      ...grid,
      folder: 'isolf',
      file: 'isolf',
      report: 'NYISO load forecast',
      grows: false,
      parse: parseForecast,
    },
    fuelMix: {
      ...grid,
      folder: 'rtfuelmix',
      file: 'rtfuelmix',
      report: 'NYISO real-time fuel mix',
      grows: true,
      parse: parseFuelMix,
    },
  } satisfies Record<string, FileSet>;

  /** Reads a file or an archive. A 404 has no days. */
  const read = (
    call: CallScope,
    { cache }: FileSet,
    unit: Omit<CachePolicy<DayFiles>, 'bytes'> & SourceRequest,
    toDays: (bytes: Uint8Array, source: SourceRef) => DayFiles,
  ): Promise<DayFiles> => {
    const bytes = (days: DayFiles): number =>
      Array.from(days.values()).reduce((sum, { table }) => sum + table.bytes, 1_000);
    return readCached(call, cache, nyiso, { ...unit, bytes, expect: [404] }, async (reply) =>
      reply.ok ? toDays(await reply.bytes(), sourceOf(unit, reply)) : new Map(),
    );
  };

  const toDayFile = (
    { grows, parse, report }: FileSet,
    date: string,
    text: Uint8Array,
    writtenMs: number,
    source: SourceRef,
    call: CallScope,
  ): DayFile => {
    const day = dayBounds(date, ZONE);
    const table = parse(text, { call, day, report, writtenMs });
    const isWhole = !grows || isClosed(date);
    return { settledMs: isWhole ? day.endMs : (table.endMs ?? day.startMs), source, table };
  };

  const readSingle = async (
    call: CallScope,
    set: FileSet,
    date: string,
  ): Promise<DayFile | undefined> => {
    const { file, folder, grows, keepMs, recheckMs, report } = set;
    const unit = {
      key: `NYISO:${file}:${date}`,
      report: `${report}, ${date}`,
      url: `${SITE}csv/${folder}/${date.replaceAll('-', '')}${file}.csv`,
      costMs: FILE_COST_MS,
      ttlMs: (days: DayFiles) => (days.size > 0 && (!grows || isClosed(date)) ? keepMs : recheckMs),
    };
    const days = await read(call, set, unit, (bytes, source) => {
      const writtenMs = source.publishedAtMs ?? source.retrievedAtMs;
      return new Map([[date, toDayFile(set, date, bytes, writtenMs, source, call)]]);
    });
    return days.get(date);
  };

  /** The finished days of a month's archive. It is rewritten during its month, and can lack days. */
  const readArchive = (call: CallScope, set: FileSet, month: string): Promise<DayFiles> => {
    const { file, folder, grows, keepMs, recheckMs, report } = set;
    const unit = {
      key: `NYISO:${file}:${month}`,
      report: `${report}, archive of ${month}`,
      url: `${SITE}csv/${folder}/${month.replace('-', '')}01${file}_csv.zip`,
      costMs: ARCHIVE_COST_MS,
      ttlMs: (days: DayFiles) => {
        if (days.size === 0) return recheckMs;
        return isClosed(monthEnd(`${month}-01`)) ? keepMs : DAY_MS;
      },
    };
    return read(call, set, unit, (bytes, source) => {
      const days = new Map<string, DayFile>();
      for (const entry of openZip(bytes)) {
        const [, year, monthDigits, dayDigits] = ARCHIVED_FILE.exec(entry.name) ?? [];
        if (dayDigits === undefined) continue;
        const date = `${year}-${monthDigits}-${dayDigits}`;
        const { endMs } = dayBounds(date, ZONE);
        const writtenMs = entry.modified === undefined ? endMs : wallToUtc(entry.modified, ZONE);
        if (grows && !isClosed(date)) continue;
        const dayFile = toDayFile(set, date, entry.read(), writtenMs, source, call);
        days.set(date, { ...dayFile, isEarly: grows && writtenMs + FIVE_MIN_MS < endMs });
      }
      return days;
    });
  };

  /** The days of one group of dates that NYISO has, in its single files or its archive. */
  const readGroup = async (
    call: CallScope,
    set: FileSet,
    dates: readonly string[],
  ): Promise<DaysRead> => {
    const [first] = dates;
    const archive =
      first !== undefined && dates.length >= ARCHIVE_DAYS
        ? await readArchive(call, set, monthOf(first))
        : undefined;
    const read: DaysRead = { failed: new Map(), files: new Map() };
    const readDay = async (date: string): Promise<DayFile | undefined> => {
      const single = await readSingle(call, set, date);
      if (single || archive || !isClosed(date)) return single;
      return (await readArchive(call, set, monthOf(date))).get(date);
    };
    await Promise.all(
      dates.map(async (date) => {
        const copy = archive?.get(date);
        if (copy) read.files.set(date, copy);
        if (copy && !copy.isEarly) return;
        try {
          const file = await readDay(date);
          if (file) read.files.set(date, file);
        } catch (error) {
          read.failed.set(date, sourceFailure(error, call));
        }
      }),
    );
    return read;
  };

  /** @throws The caller's cancellation, and the end of the call's time. */
  const readDates = async (
    call: CallScope,
    set: FileSet,
    dates: readonly string[],
  ): Promise<DaysRead> => {
    const groups = await Promise.all(
      groupDates(dates).map((group) =>
        readGroup(call, set, group).catch((error: unknown): DaysRead => {
          const failed = sourceFailure(error, call);
          return { failed: new Map(group.map((date) => [date, failed])), files: new Map() };
        }),
      ),
    );
    return {
      failed: new Map(groups.flatMap(({ failed }) => [...failed])),
      files: new Map(groups.flatMap(({ files }) => [...files])),
    };
  };

  return { readDates, sets };
}

type Files = ReturnType<typeof createFiles>;

/**
 * Why the source has nothing for a day. Running out of time is thrown again: it ends the whole read,
 * so that its gap reaches the end of the window.
 */
function sourceFailure(error: unknown, call: CallScope): FailedRead {
  const failed = failedRead(error, call);
  if (failed.reason === 'time_budget') throw error;
  return failed;
}

function sourceOf({ report, url }: SourceRequest, reply: Response): SourceRef {
  const publishedAtMs = lastModifiedMs(reply);
  return {
    source: 'NYISO',
    report,
    url,
    retrievedAtMs: Date.now(),
    ...(publishedAtMs !== undefined && { publishedAtMs }),
  };
}

/* ── Rows ───────────────────────────────────────────────────────────── */

function pricesOf(table: Table, point: string): PriceRow[] {
  const priceAt = table.column(priceColumn(point, 'price'));
  const congestionAt = table.column(priceColumn(point, 'congestion'));
  const lossAt = table.column(priceColumn(point, 'loss'));
  return table.toRows((interval, row) => {
    const price = priceAt(row);
    if (price === undefined) return;
    const congestion = congestionAt(row);
    const loss = lossAt(row);
    return {
      ...interval,
      price,
      ...(congestion !== undefined && { congestion }),
      ...(loss !== undefined && { loss }),
    };
  });
}

function generationOf(table: Table): GenerationRow[] {
  const fuels = table.columnNames.map((name) => [name as Fuel, table.column(name)] as const);
  return table.toRows((interval, row) => {
    const mw: GenerationRow['mw'] = {};
    for (const [fuel, valueAt] of fuels) {
      const value = valueAt(row);
      if (value !== undefined) mw[fuel] = value;
    }
    return Object.keys(mw).length > 0 ? { ...interval, mw } : undefined;
  });
}

/** A zone's demand, or the sum of all eleven. A zone without a value leaves the sum without one. */
function demandOf(table: Table, zone: string | undefined): LoadRow[] {
  const zones = (zone === undefined ? ZONE_NAMES : [zone]).map((name) => table.column(name));
  return table.toRows((interval, row) => {
    const demandMw = zones.reduce((sum, valueAt) => sum + (valueAt(row) ?? Number.NaN), 0);
    return Number.isNaN(demandMw) ? undefined : { ...interval, demandMw };
  });
}

/** The forecast for a zone, or for the system, by the hour that `ms` is in. */
function forecastOf(table: Table | undefined, zone: string | undefined) {
  const valueAt = table?.column(zone ?? SYSTEM);
  const hours = new Map(
    table?.toRows(({ startMs }, row) => {
      const mw = valueAt?.(row);
      return mw === undefined ? undefined : ([startMs, mw] as const);
    }),
  );
  return (ms: number): number | undefined => hours.get(hourOf(ms));
}

/* ── The module ─────────────────────────────────────────────────────── */

/** A 5-minute report has an interval by the time it ends. */
const realTimeExpectedAtMs = (ms: number): number => ms + FIVE_MIN_MS;

const dayAheadExpectedAtMs = (ms: number): number =>
  wallToUtc(wallOnDate(addDays(localDate(ms, ZONE), -1), DAY_AHEAD_POSTED_MINUTE), ZONE);

/** When the first forecast file that reaches this far is posted. */
const forecastExpectedAtMs = (ms: number): number =>
  wallToUtc(
    wallOnDate(addDays(localDate(ms, ZONE), -FORECAST_DAYS_AHEAD - 1), FORECAST_POSTED_MINUTE),
    ZONE,
  );

/** The end of the last day that NYISO's files no longer change for. */
function closedMs(): number {
  const today = localDate(Date.now(), ZONE);
  const yesterday = addDays(today, -1);
  return dayBounds(isClosed(yesterday) ? yesterday : addDays(yesterday, -1), ZONE).endMs;
}

/** One day of a span, and what was read for it. */
interface Day {
  file?: DayFile | undefined;
  span: Span;
  why?: Why;
}

/** Each day of a span from one report, oldest first. */
async function readDaysOf(
  { readDates }: Files,
  set: FileSet,
  span: Span,
  atOnce: number,
  call: CallScope,
): Promise<{ days: Day[]; settledMs: number }> {
  const groups = groupDates(localDates(span, ZONE));
  const results = await readUnits(call, groups, atOnce, (dates) => readDates(call, set, dates));
  let settledMs = closedMs();
  const days = groups.flatMap((dates, index) => {
    const result = results[index];
    return dates.map((date): Day => {
      const day = { span: cut(dayBounds(date, ZONE), span) };
      if (!result?.ok) return { ...day, ...(result && { why: result.failed }) };
      const { failed, files } = result.value;
      const file = files.get(date);
      settledMs = Math.max(settledMs, file?.settledMs ?? 0);
      const why = failed.get(date);
      return { ...day, file, ...(why && { why }) };
    });
  });
  return { days, settledMs };
}

const toBlock = <Row>(
  { file, span, why }: Day,
  lengthSec: number,
  toRows: (table: Table) => Row[],
): Block<Row> => ({
  ...span,
  lengthSec,
  ...(why && { why }),
  ...(file && { rows: toRows(file.table), sources: [file.source] }),
});

async function readPrices(
  files: Files,
  points: readonly string[],
  type: MarketType,
  window: Span,
  atOnce: number,
  call: CallScope,
): Promise<Map<string, Series<PriceRow>>> {
  const isRealTime = type === 'real_time';
  const lengthMs = isRealTime ? FIVE_MIN_MS : HOUR_MS;
  const lengthSec = lengthMs / SECOND_MS;
  const today = localDate(Date.now(), ZONE);
  const historyMs = dayBounds(FIRST_PRICE_DATE, ZONE).startMs;
  const { endMs } = dayBounds(isRealTime ? today : addDays(today, 1), ZONE);
  const { read, rest } = readable(window, { startMs: historyMs, endMs }, lengthMs, call);
  const set = isRealTime ? files.sets.realTime : files.sets.dayAhead;
  const { days, settledMs } = await readDaysOf(files, set, read, atOnce, call);
  const before = { startMs: window.startMs, endMs: read.startMs, lengthSec };
  const horizon = {
    historyMs,
    settledMs,
    expectedAtMs: isRealTime ? realTimeExpectedAtMs : dayAheadExpectedAtMs,
  };
  return new Map(
    points.map((point) => {
      const blocks = days.map((day) => toBlock(day, lengthSec, (table) => pricesOf(table, point)));
      const all = [before, ...blocks, { ...rest, lengthSec }];
      return [point, toBlockSeries(all, window, { basis: 'market_result' }, horizon)];
    }),
  );
}

async function readGeneration(
  files: Files,
  window: Span,
  atOnce: number,
  call: CallScope,
): Promise<Series<GenerationRow>> {
  const lengthSec = FIVE_MIN_SEC;
  const historyMs = dayBounds(FIRST_FUEL_DATE, ZONE).startMs;
  const { endMs } = dayBounds(localDate(Date.now(), ZONE), ZONE);
  const { read, rest } = readable(window, { startMs: historyMs, endMs }, FIVE_MIN_MS, call);
  const { days, settledMs } = await readDaysOf(files, files.sets.fuelMix, read, atOnce, call);
  const blocks = days.map((day) => toBlock(day, lengthSec, generationOf));
  const before = { startMs: window.startMs, endMs: read.startMs, lengthSec };
  return toBlockSeries(
    [before, ...blocks, { ...rest, lengthSec }],
    window,
    { basis: 'telemetry' },
    { historyMs, settledMs, expectedAtMs: realTimeExpectedAtMs },
  );
}

/** What was read for some dates of load. Either part can fail alone. */
interface LoadReads {
  demand: DaysRead;
  forecast: DaysRead;
}

/** One date of load: demand every 5 minutes, then the hours to come, both with their forecasts. */
function loadBlocks(
  { demand, forecast }: LoadReads,
  date: string,
  zone: string | undefined,
  nowMs: number,
): { ahead: Block<LoadRow>; measured: Block<LoadRow> } {
  const today = localDate(nowMs, ZONE);
  const day = dayBounds(date, ZONE);
  const nextDate = addDays(date, 1);
  const dayAhead = forecast.files.get(date);
  // Up to today nothing newer covers the day, so its own file is the latest forecast too.
  const latestDates = date <= today ? [date] : [addDays(today, 1), today];
  const [latest] = latestDates.flatMap((name) => forecast.files.get(name) ?? []);
  const [noForecast] = latestDates.flatMap((name) => forecast.failed.get(name) ?? []);
  const noDemand = demand.failed.get(date) ?? demand.failed.get(nextDate);
  const forecastSources = latest ? [{ ...latest.source, supplies: 'forecast' }] : [];
  const dayAheadAt = forecastOf(dayAhead?.table, zone);
  const latestAt = forecastOf(latest?.table, zone);
  const withForecasts = (row: LoadRow): LoadRow => {
    const dayAheadForecastMw = dayAheadAt(row.startMs);
    const latestForecastMw = latestAt(row.startMs);
    return {
      ...row,
      ...(dayAheadForecastMw !== undefined && { dayAheadForecastMw }),
      ...(latestForecastMw !== undefined && { latestForecastMw }),
    };
  };

  const rows: LoadRow[] = [];
  const sources: SourceRef[] = [];
  // The day's last interval is the first row of the next day's file.
  for (const file of [demand.files.get(date), demand.files.get(nextDate)]) {
    const found = file
      ? demandOf(file.table, zone).filter(
          ({ startMs }) => startMs >= day.startMs && startMs < day.endMs,
        )
      : [];
    rows.push(...found.map(withForecasts));
    if (file && found.length > 0) sources.push({ ...file.source, supplies: 'demand' });
  }
  const last = rows.at(-1);
  // Without demand, a day under way has forecasts from the current hour on.
  const openMs = last ? endOf(last) : Math.max(day.startMs, hourOf(nowMs));
  const splitMs = isClosed(date) ? day.endMs : openMs;
  const toCome = { startMs: splitMs, endMs: day.endMs };
  return {
    measured: {
      startMs: day.startMs,
      endMs: splitMs,
      lengthSec: FIVE_MIN_SEC,
      rows,
      sources: [...sources, ...forecastSources],
      ...(noDemand && { why: noDemand }),
    },
    ahead: {
      ...toCome,
      lengthSec: HOUR_SEC,
      rows: hoursIn(toCome).map(withForecasts).filter(hasForecast),
      sources: forecastSources,
      ...(noForecast && { why: noForecast }),
    },
  };
}

async function readLoad(
  { readDates, sets }: Files,
  zone: string | undefined,
  window: Span,
  atOnce: number,
  call: CallScope,
): Promise<Series<LoadRow>> {
  const nowMs = Date.now();
  const today = localDate(nowMs, ZONE);
  const tomorrow = addDays(today, 1);
  const historyMs = dayBounds(FIRST_LOAD_DATE, ZONE).startMs;
  const { endMs } = dayBounds(addDays(tomorrow, FORECAST_DAYS_AHEAD), ZONE);
  const { read, rest } = readable(window, { startMs: historyMs, endMs }, FIVE_MIN_MS, call);

  const readUpTo = (lastDate: string, set: FileSet, wanted: readonly string[]) =>
    readDates(
      call,
      set,
      [...new Set(wanted)].filter((date) => date <= lastDate),
    );

  const dates = localDates(read, ZONE);
  const ahead = dates.filter((date) => date > today);
  const groups = groupDates(dates.filter((date) => date <= today));
  if (ahead.length > 0) groups.push(ahead);
  const results = await readUnits(call, groups, atOnce, async (group): Promise<LoadReads> => {
    const nextDates = group.map((date) => addDays(date, 1));
    const forecastDates = group.flatMap((date) => (date > today ? [today, tomorrow] : [date]));
    const [demand, forecast] = await Promise.all([
      readUpTo(today, sets.load, [...group, ...nextDates]),
      readUpTo(tomorrow, sets.forecast, forecastDates),
    ]);
    return { demand, forecast };
  });

  const lengthSec = FIVE_MIN_SEC;
  const blocks: Block<LoadRow>[] = [{ startMs: window.startMs, endMs: read.startMs, lengthSec }];
  let settledMs = closedMs();
  for (const [index, group] of groups.entries()) {
    const result = results[index];
    for (const date of group) {
      if (result?.ok) {
        const { ahead: toCome, measured } = loadBlocks(result.value, date, zone, nowMs);
        if (measured.rows?.length) settledMs = Math.max(settledMs, measured.endMs);
        blocks.push({ ...measured, ...cut(measured, read) }, { ...toCome, ...cut(toCome, read) });
      } else if (result) {
        blocks.push({ ...cut(dayBounds(date, ZONE), read), lengthSec, why: result.failed });
      }
    }
  }
  blocks.push({ ...rest, lengthSec });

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
      historyMs,
      settledMs,
      expectedAtMs: (ms) =>
        localDate(ms, ZONE) <= today ? realTimeExpectedAtMs(ms) : forecastExpectedAtMs(ms),
    },
  );
}

const hasForecast = ({ dayAheadForecastMw, latestForecastMw }: LoadRow): boolean =>
  dayAheadForecastMw !== undefined || latestForecastMw !== undefined;

/** What a region that NYISO doesn't publish gets in place of a series. */
const notCovered = ({ endMs, startMs }: Span): Series<never> => ({
  segments: [],
  gaps: [{ startMs, endMs, reason: 'missing_upstream' }],
});

export function createNyiso(deps: NyisoDeps): OperatorModule {
  const files = createFiles(deps);
  const { nyiso } = deps.pacers;
  const latestPrices = new UnitCache<PriceTable>(deps.budgets.latest);
  const statuses = new UnitCache<OperatorStatus | undefined>(deps.budgets.latest);

  const isSystem = ({ authority, subRegion }: RegionRef): boolean =>
    authority === AUTHORITY && subRegion === undefined;
  const isZone = ({ authority, subRegion }: RegionRef): boolean =>
    authority === AUTHORITY && subRegion !== undefined && LOAD_ZONES.has(subRegion);

  /** The newest row of today or, just after midnight, of yesterday. */
  const newestOf = async <Row extends Interval>(
    readDay: (span: Span) => Promise<Series<Row>>,
    current: Span,
  ): Promise<Series<Row>> => {
    const nowMs = Date.now();
    const today = localDate(nowMs, ZONE);
    const found = await readDay({ ...dayBounds(today, ZONE), endMs: nowMs });
    const hasFailed = found.gaps.some(
      ({ reason }) => reason === 'time_budget' || reason === 'upstream_unavailable',
    );
    if (hasFailed || found.segments.length > 0) return newestOnly(found, current);
    const earlier = await readDay(dayBounds(addDays(today, -1), ZONE));
    return newestOnly(earlier.segments.length > 0 ? earlier : found, current);
  };

  /** The newest real-time interval, alone in its file. */
  const readNewest = (call: CallScope): Promise<PriceTable> => {
    const unit = {
      key: 'NYISO:real_time',
      report: 'NYISO real-time zone prices, latest interval',
      url: `${SITE}realtime/realtime_zone_lbmp.csv`,
      costMs: FILE_COST_MS,
      ttlMs: MINUTE_MS,
      bytes: ({ table }: PriceTable) => table.bytes,
    };
    return readCached(call, latestPrices, nyiso, unit, async (reply) => {
      const table = parsePrices(await reply.bytes(), unit.report, (instants) =>
        instants.map((endMs): Interval | undefined => {
          if (endMs === undefined) return undefined;
          // The label before this one isn't in the file. It is no older than the last 5-minute mark.
          const startMs = Math.floor((endMs - 1) / FIVE_MIN_MS) * FIVE_MIN_MS;
          return { startMs, lengthSec: (endMs - startMs) / SECOND_MS };
        }),
      );
      return { source: sourceOf(unit, reply), table };
    });
  };

  const newestPrices = async (
    points: readonly string[],
    call: CallScope,
  ): Promise<Map<string, Series<PriceRow>>> => {
    const current = currentInterval(FIVE_MIN_MS);
    const [result] = await readUnits(call, [readNewest], 1, (read) => read(call));
    const newest = result?.ok ? result.value : undefined;
    const why: Why = result && !result.ok ? result.failed : { reason: 'missing_upstream' };
    return new Map(
      points.map((point) => {
        const rows = newest ? pricesOf(newest.table, point) : [];
        const sources = newest ? [newest.source] : [];
        const segments = toSegments(rows, 'market_result', FIVE_MIN_SEC, sources);
        return [point, newestOnly({ segments, gaps: [{ ...current, ...why }] }, current)];
      }),
    );
  };

  /** The newest message of a day. `undefined` when it has none yet. */
  const readEvents = (call: CallScope, date: string): Promise<OperatorStatus | undefined> => {
    const stamp = date.replaceAll('-', '');
    const unit = {
      key: `NYISO:events:${date}`,
      report: 'NYISO real-time events',
      url: `${SITE}csv/RealTimeEvents/${stamp}RealTimeEvents.csv`,
      costMs: FILE_COST_MS,
      expect: [404],
      ttlMs: MINUTE_MS,
      bytes: () => 1_000,
    };
    return readCached(call, statuses, nyiso, unit, async (reply) => {
      if (!reply.ok) return;
      let columns: { message: number; time: number } | undefined;
      let newest: { condition: string; label: WallTime } | undefined;
      const text = await reply.text();
      checkLastBreak(text, unit.report);
      eachLine(text, (line) => {
        const cells = splitCells(line);
        if (!columns) {
          columns = findColumns(cells, unit.report, { time: 'Timestamp', message: 'Message' });
          return;
        }
        const label = parseTime(cells[columns.time] ?? '', unit.report);
        // The message is the last column, and isn't quoted, so one with commas is several cells.
        const condition = cells.slice(columns.message).join(',').trim();
        if (label >= (newest?.label ?? 0)) newest = { condition, label };
      });
      if (!newest) return;
      return {
        condition: newest.condition,
        asOfMs: wallToUtc(newest.label, ZONE),
        source: sourceOf(unit, reply),
      };
    });
  };

  return {
    id: 'NYISO',
    timeZone: ZONE,

    coverage(kind, region, nowMs) {
      if (kind === 'generation') {
        if (!isSystem(region)) return;
        return { startMs: dayBounds(FIRST_FUEL_DATE, ZONE).startMs, endMs: nowMs };
      }
      if (!isSystem(region) && !isZone(region)) return;
      const lastDate = addDays(localDate(nowMs, ZONE), FORECAST_DAYS_AHEAD);
      return {
        startMs: dayBounds(FIRST_LOAD_DATE, ZONE).startMs,
        endMs: dayBounds(lastDate, ZONE).endMs,
      };
    },

    // The zone files hold these points and no others.
    locations: () => Promise.resolve(bundledPoints('NYISO')),

    async prices(points, type, window, call) {
      if (window.kind === 'range') {
        return readPrices(files, points, type, cut(window, window), nyiso.atOnce, call);
      }
      if (type === 'real_time') return newestPrices(points, call);
      const hour = currentInterval(HOUR_MS);
      const found = await readPrices(files, points, type, hour, nyiso.atOnce, call);
      return new Map(Array.from(found, ([point, series]) => [point, newestOnly(series, hour)]));
    },

    async generation(region, window, call) {
      const isLatest = window.kind === 'latest';
      const span = isLatest ? currentInterval(FIVE_MIN_MS) : cut(window, window);
      if (!isSystem(region)) return notCovered(span);
      const read = (asked: Span) => readGeneration(files, asked, nyiso.atOnce, call);
      return isLatest ? await newestOf(read, span) : await read(span);
    },

    async load(region, window, call) {
      const isLatest = window.kind === 'latest';
      const span = isLatest ? currentInterval(FIVE_MIN_MS) : cut(window, window);
      if (!isSystem(region) && !isZone(region)) return notCovered(span);
      const zone = region.subRegion && LOAD_ZONES.get(region.subRegion)?.name;
      const read = (asked: Span) => readLoad(files, zone, asked, nyiso.atOnce, call);
      if (!isLatest) return await read(span);
      return await newestOf(async (asked) => {
        const { gaps, segments } = await read(asked);
        // The hourly rows after the newest demand are forecasts.
        const isMeasured = (segment: Segment<LoadRow>) => segment.nativeLengthSec === FIVE_MIN_SEC;
        return { gaps, segments: segments.filter(isMeasured) };
      }, span);
    },

    async status(call) {
      const today = localDate(Date.now(), ZONE);
      const status =
        (await readEvents(call, today)) ?? (await readEvents(call, addDays(today, -1)));
      if (!status) throw unexpectedReply('NYISO real-time events', 'two days hold no message');
      return status;
    },
  };
}
