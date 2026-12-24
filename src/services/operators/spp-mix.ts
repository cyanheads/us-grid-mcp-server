/**
 * @fileoverview SPP's generation mix files, which also have its demand: which file holds a span, and
 * reading only the bytes of it that are needed.
 * @module services/operators/spp-mix
 */

import { logger, withExtra } from '@cyanheads/mcp-ts-core/utils';
import {
  addDays,
  dayBounds,
  localDate,
  localDates,
  wallAt,
  wallTime,
  wallToUtc,
} from '@/services/grid/clock.js';
import { fuelForLabel } from '@/services/grid/fuels.js';
import { cut } from '@/services/grid/series.js';
import type {
  CallScope,
  Fuel,
  GenerationRow,
  LoadRow,
  RegionRef,
  SourceRef,
  Span,
} from '@/services/grid/types.js';
import {
  checkLastBreak,
  eachLine,
  findColumns,
  numberAt,
  splitCells,
  splitRow,
} from '@/services/net/csv.js';
import {
  fetchFrom,
  fetchRange,
  lastModifiedMs,
  parseReply,
  type ReadScope,
  type SourceRequest,
  unexpectedReply,
} from '@/services/net/fetch.js';
import { UnitCache } from '@/services/net/unit-cache.js';
import { sourceRef } from './reply.js';
import {
  FIVE_MIN_MS,
  fileUrl,
  floorTo,
  HOUR_MS,
  MINUTE_MS,
  parseIsoTime,
  type SppDeps,
  TTL_MS,
  ZONE,
} from './spp-portal.js';
import { isEmpty, TimeTable, type Unit } from './spp-series.js';

/** How long each read usually takes. */
const COST_MS = { file: 1_000, month: 2_000 } as const;

/** SPP's two areas: its own market, and the western one, each an authority of its own to EIA. */
export interface Area {
  /** As SPP's files name it. */
  readonly baa: 'SPP' | 'SWPW';
  /** The first whole day of 5-minute generation, and of 5-minute load. */
  readonly firstDate: { readonly generation: string; readonly load: string };
  /** Whether the yearly files are for this area. */
  readonly hasYearFiles: boolean;
}

const AREAS: ReadonlyMap<string, Area> = new Map([
  [
    'SWPP',
    {
      baa: 'SPP',
      // The yearly files have a load column since 2017.
      firstDate: { generation: '2011-01-01', load: '2017-01-01' },
      hasYearFiles: true,
    },
  ],
  [
    'SWPW',
    {
      baa: 'SWPW',
      firstDate: { generation: '2026-04-02', load: '2026-04-02' },
      hasYearFiles: false,
    },
  ],
]);

export const areaOf = ({ authority, subRegion }: RegionRef): Area | undefined =>
  subRegion === undefined ? AREAS.get(authority) : undefined;

/** SPP publishes MW to three decimals or fewer since 2016. Older files are rounded to three. */
const MW_SCALE = 1_000;

interface MixColumns {
  area?: number;
  fuels: readonly { column: number; fuel: Fuel }[];
  label: number;
  load?: number;
}

/**
 * Reads the header of a generation mix file. The layout changed several times: one column a fuel at
 * first, then most of them split into `Market` and `Self`, which add up.
 */
function readMixHeader(cells: readonly string[], report: string, call: CallScope): MixColumns {
  const columns = findColumns(
    cells,
    report,
    { label: ['GMT MKT Interval', 'GMTTime'] },
    { area: 'BAA', load: ['Load', 'Average Actual Load'] },
  );
  const known = new Set([columns.label, columns.area, columns.load]);
  const unrecognized: string[] = [];
  const fuels = cells.flatMap((text, column) => {
    if (known.has(column)) return [];
    const name = text.trim();
    const fuelName = [' Market', ' Self'].reduce(
      (rest, suffix) => (rest.endsWith(suffix) ? rest.slice(0, -suffix.length) : rest),
      name,
    );
    const meaning = fuelForLabel('SPP', fuelName);
    const fuel = meaning === 'imports' || meaning === 'counted_elsewhere' ? undefined : meaning;
    if (!fuel) unrecognized.push(name);
    return [{ column, fuel: fuel ?? ('unknown' as const) }];
  });
  if (unrecognized.length > 0) {
    logger.warning(
      `${report}: fuels not recognized, counted as unknown: ${unrecognized.join(', ')}.`,
      withExtra(call.ctx, { report }),
    );
  }
  return { ...columns, fuels };
}

type MixTable = TimeTable<Fuel | 'load'>;

/** Rows of a mix file over a stretch of time. */
export interface MixBlock {
  /** Local dates that were read. The rest of the table is empty. */
  readonly dates: ReadonlySet<string>;
  readonly source: SourceRef;
  readonly table: MixTable;
}

/**
 * What a label means, as the time from an interval's start to its label. The yearly files name an
 * interval by its start, and the files that are still written, for the last 365 days and the last two
 * hours, by its end, under the same header. SPP's own hourly averages of load show it: each is the
 * mean of the rows labeled :00 to :55 in the files of 2019 and 2021, in winter and in summer, and of
 * those labeled :05 to :00 in the other two. And all 2,377 rows of December 2025 that are in both
 * kinds of file have labels 5 minutes apart.
 */
const LABEL_MS = { byEnd: FIVE_MIN_MS, byStart: 0 } as const;
type LabelOffset = (typeof LABEL_MS)[keyof typeof LABEL_MS];

/** Adds one row to a table. Rows for time the table doesn't have are left out. */
function addMixLine(
  table: MixTable,
  { area, fuels, label, load }: MixColumns,
  { baa, labelMs, report }: { baa: Area['baa']; labelMs: LabelOffset; report: string },
  cells: readonly string[],
): void {
  if (area !== undefined && cells[area] !== baa) return;
  const slot = table.slotAt(parseIsoTime(cells[label] ?? '', report) - labelMs);
  if (slot === undefined) return;
  const demand = numberAt(cells, load);
  if (demand !== undefined) table.set('load', slot, demand);
  const mw = new Map<Fuel, number>();
  for (const { column, fuel } of fuels) {
    const value = numberAt(cells, column);
    if (value !== undefined) mw.set(fuel, (mw.get(fuel) ?? 0) + value);
  }
  for (const [fuel, value] of mw) table.set(fuel, slot, value);
}

export function generationIn({ table }: MixBlock, span: Span): GenerationRow[] {
  const fuels = [...table.columns.keys()].filter((column) => column !== 'load');
  return Array.from(table.slotsIn(span), ({ slot, startMs }) => {
    const mw: GenerationRow['mw'] = {};
    for (const fuel of fuels) {
      const value = table.at(fuel, slot);
      if (value !== undefined) mw[fuel] = value;
    }
    return { startMs, lengthSec: 300, mw };
  }).filter(({ mw }) => Object.keys(mw).length > 0);
}

export function demandIn({ table }: MixBlock, span: Span): (LoadRow & { demandMw: number })[] {
  return Array.from(table.slotsIn(span)).flatMap(({ slot, startMs }) => {
    const demandMw = table.at('load', slot);
    return demandMw === undefined ? [] : [{ startMs, lengthSec: 300, demandMw }];
  });
}

/** A mix file that is read by byte ranges. Its rows ascend by time. */
interface MixFile {
  /** Where its rows end, or about where, in a file that still grows. */
  readonly endMs: number;
  /** How long its header and size stay true. */
  readonly headTtlMs: number;
  readonly labelMs: LabelOffset;
  readonly path: string;
  readonly report: string;
}

/** What the first bytes of a mix file tell. */
interface MixHead {
  readonly columns: MixColumns;
  /** The label of the first row. */
  readonly firstLabelMs: number;
  /** Where the first row starts. */
  readonly rowsAt: number;
  readonly source: SourceRef;
  readonly totalBytes: number;
}

const HEAD_BYTES = 4_096;
/** Read on both sides of the estimate, about a day and a half of rows. */
const RANGE_MARGIN_BYTES = 64 * 1_024;
/** Estimates before a file counts as out of order. */
const MAX_ESTIMATES = 8;
const LINE_FEED = 0x0a;

/** The whole lines of a range, and the labels of the first and the last. */
function wholeRows(
  bytes: Uint8Array,
  isFileStart: boolean,
  report: string,
): { first: number; last: number; rows: Uint8Array } | undefined {
  const from = isFileStart ? 0 : bytes.indexOf(LINE_FEED) + 1;
  const rows = bytes.subarray(from, bytes.lastIndexOf(LINE_FEED) + 1);
  if (rows.length === 0) return;
  const labelAt = (at: number) =>
    parseIsoTime(new TextDecoder().decode(rows.subarray(at, rows.indexOf(0x2c, at))), report);
  return {
    rows,
    first: labelAt(0),
    last: labelAt(rows.lastIndexOf(LINE_FEED, rows.length - 2) + 1),
  };
}

/** The year of a mix file, and the instant its first interval starts. */
interface MixYear {
  startMs: number;
  year: number;
}

const FIRST_MIX_YEAR = 2011;

/**
 * Where a yearly mix file starts: at 00:00 Central through 2021, and at 00:05 since, the interval
 * before being the last one of the file for the year before. The 2015 file begins at midnight UTC.
 */
function mixYearStartMs(year: number): number {
  if (year === 2015) return Date.UTC(2015, 0, 1);
  const midnightMs = wallToUtc(wallTime(year, 1, 1), ZONE);
  return year <= 2021 ? midnightMs : midnightMs + FIVE_MIN_MS;
}

type MixUnit = Unit<MixBlock | undefined>;

/** The reads that a span of generation or load needs. */
export interface MixPlan {
  /** The last two hours. */
  live?: MixUnit;
  /** Yesterday and today, as far as the 365-day file goes. */
  recent?: MixUnit;
  /** The start of yesterday. */
  recentMs: number;
  /** Everything before `recentMs`, oldest first. */
  units: readonly MixUnit[];
}

export function createMix({ budgets, pacers: { spp } }: SppDeps) {
  const mixes = new UnitCache<MixBlock | undefined>(budgets.loadAndGeneration);
  const heads = new UnitCache<MixHead | undefined>(budgets.loadAndGeneration);

  const mixRequest = ({ path, report }: Pick<MixFile, 'path' | 'report'>): SourceRequest => ({
    report,
    url: fileUrl('generation-mix-historical', path),
    costMs: COST_MS.file,
    expect: [404],
  });

  const readHead = (call: CallScope, file: MixFile): Promise<MixHead | undefined> => {
    const request = mixRequest(file);
    const { report } = file;
    return heads.read(call, {
      key: `SPP:head:${file.path}`,
      costMs: COST_MS.file,
      ttlMs: file.headTtlMs,
      bytes: () => 4_000,
      load: async (scope) => {
        const range = { startByte: 0, lengthBytes: HEAD_BYTES };
        const reply = await fetchRange(spp, scope, { ...request, range });
        if (!reply) return;
        const { bytes, lastModifiedMs: publishedAtMs, totalBytes } = reply;
        const rowsAt = bytes.indexOf(LINE_FEED) + 1;
        const rows = wholeRows(bytes.subarray(rowsAt), true, report);
        if (rowsAt === 0 || !rows) throw unexpectedReply(report, 'the file has no rows');
        const header = new TextDecoder().decode(bytes.subarray(0, rowsAt)).trim();
        return {
          columns: readMixHeader(splitCells(header), report, call),
          firstLabelMs: rows.first,
          rowsAt,
          source: sourceRef('SPP', request, publishedAtMs),
          totalBytes,
        };
      },
    });
  };

  /** The bytes of a file that hold every row of a span: estimated, then widened where short. */
  const readRows = async (
    scope: ReadScope,
    file: MixFile,
    { firstLabelMs, rowsAt, totalBytes }: MixHead,
    span: Span,
  ): Promise<Uint8Array> => {
    const { report } = file;
    const request = { ...mixRequest(file), expect: [], totalBytes };
    const wanted = {
      first: span.startMs + file.labelMs,
      last: span.endMs - FIVE_MIN_MS + file.labelMs,
    };
    /** Places in the file whose label is known, or for the end, about known. */
    const places = [
      { at: rowsAt, ms: firstLabelMs },
      { at: totalBytes, ms: Math.max(file.endMs, firstLabelMs + FIVE_MIN_MS) },
    ];
    const placeOf = (ms: number): number => {
      const next = Math.max(
        1,
        places.findIndex((place) => place.ms > ms),
      );
      const [low, high] = [places[next - 1], places[next]];
      if (!low || !high) return totalBytes;
      return low.at + ((ms - low.ms) / (high.ms - low.ms)) * (high.at - low.at);
    };
    const inFile = (at: number) => Math.min(totalBytes, Math.max(rowsAt, Math.round(at)));
    const read = async (from: number, to: number): Promise<Uint8Array> => {
      const range = { startByte: from, lengthBytes: to - from };
      const reply = await fetchRange(spp, scope, { ...request, range });
      return reply?.bytes ?? new Uint8Array();
    };

    let from = inFile(placeOf(wanted.first) - RANGE_MARGIN_BYTES);
    let to = inFile(placeOf(wanted.last) + RANGE_MARGIN_BYTES);
    let bytes = await read(from, to);
    for (let tries = 1; tries < MAX_ESTIMATES; tries++) {
      const held = wholeRows(bytes, from === rowsAt, report);
      if (!held) break;
      const isLow = held.first <= wanted.first || from === rowsAt;
      const isHigh = held.last >= wanted.last || to === totalBytes;
      if (isLow && isHigh) return held.rows;
      const known = places.filter(({ at }) => at <= from || at >= to);
      places.length = 0;
      places.push(...known, { at: from, ms: held.first }, { at: to, ms: held.last });
      places.sort((a, b) => a.at - b.at || a.ms - b.ms);
      const nextFrom = inFile(placeOf(wanted.first) - RANGE_MARGIN_BYTES);
      const nextTo = inFile(placeOf(wanted.last) + RANGE_MARGIN_BYTES);
      if (held.first > wanted.last || held.last < wanted.first) {
        // The estimate missed the span altogether, so nothing here is worth keeping.
        [from, to] = [nextFrom, nextTo];
        bytes = await read(from, to);
        continue;
      }
      const start = isLow ? from : Math.min(nextFrom, inFile(from - RANGE_MARGIN_BYTES));
      const end = isHigh ? to : Math.max(nextTo, inFile(to + RANGE_MARGIN_BYTES));
      const [before, after] = await Promise.all([
        start < from ? read(start, from) : undefined,
        end > to ? read(to, end) : undefined,
      ]);
      const parts = [before, bytes, after].filter((part) => part !== undefined);
      bytes = new Uint8Array(end - start);
      let at = 0;
      for (const part of parts) {
        bytes.set(part, at);
        at += part.length;
      }
      [from, to] = [start, end];
    }
    throw unexpectedReply(report, 'its rows are not in order of time');
  };

  /** The local dates of `span` from a file, merged into what is held of `stretch`. */
  const readStretch = (
    call: CallScope,
    area: Area,
    file: MixFile,
    stretch: Span,
    span: Span,
    ttlMs: number,
  ): Promise<MixBlock | undefined> => {
    const dates = localDates(cut(span, stretch), ZONE);
    return mixes.read(call, {
      key: `SPP:mix:${file.path}:${stretch.startMs}:${stretch.endMs}`,
      costMs: COST_MS.month,
      ttlMs: (block) => (block ? ttlMs : TTL_MS.missing),
      bytes: (block) => block?.table.bytes ?? 1_000,
      covers: (block) => !block || dates.every((date) => block.dates.has(date)),
      load: async (scope, held) => {
        const kept = held?.isFresh ? held.value : undefined;
        const missing = dates.filter((date) => !kept?.dates.has(date));
        const [first = '', last = first] = [missing[0], missing.at(-1)];
        const head = await readHead({ ...call, ...scope }, file);
        if (!head) return;
        const wanted = cut(
          { startMs: dayBounds(first, ZONE).startMs, endMs: dayBounds(last, ZONE).endMs },
          stretch,
        );
        const rows = await readRows(scope, file, head, wanted);
        const table: MixTable = kept?.table.copy() ?? new TimeTable(stretch, FIVE_MIN_MS, MW_SCALE);
        const { labelMs, report } = file;
        await parseReply(scope, report, () =>
          eachLine(rows, (line) =>
            addMixLine(table, head.columns, { baa: area.baa, labelMs, report }, splitCells(line)),
          ),
        );
        return { dates: new Set([...(kept?.dates ?? []), ...dates]), source: head.source, table };
      },
    });
  };

  /** The last two hours, 5 minutes behind. */
  const readTwoHours = (
    call: CallScope,
    { baa }: Area,
    nowMs: number,
  ): Promise<MixBlock | undefined> => {
    const report = `SPP generation mix, last two hours, ${baa}`;
    const request = mixRequest({ path: `/${baa}/GenMix2Hour_${baa}.csv`, report });
    return mixes.read(call, {
      key: `SPP:mix:two-hours:${baa}`,
      costMs: COST_MS.file,
      ttlMs: TTL_MS.newest,
      bytes: (block) => block?.table.bytes ?? 1_000,
      load: (scope) =>
        fetchFrom(spp, scope, request, async (reply) => {
          if (!reply.ok) return;
          const hourMs = floorTo(nowMs, HOUR_MS);
          const span = { startMs: hourMs - 3 * HOUR_MS, endMs: hourMs + 2 * HOUR_MS };
          const table: MixTable = new TimeTable(span, FIVE_MIN_MS, MW_SCALE);
          let header: string[] | undefined;
          let columns: MixColumns | undefined;
          const text = await reply.text();
          checkLastBreak(text, report);
          eachLine(text, (line) => {
            if (!header || !columns) {
              header = splitCells(line);
              columns = readMixHeader(header, report, call);
              return;
            }
            const cells = splitRow(line, header, report);
            addMixLine(table, columns, { baa, labelMs: LABEL_MS.byEnd, report }, cells);
          });
          const source = sourceRef('SPP', request, lastModifiedMs(reply));
          return { dates: new Set(), source, table };
        }),
    });
  };

  /** The mix files that hold a span. */
  const planMix = (call: CallScope, area: Area, span: Span, nowMs: number): MixPlan => {
    const today = localDate(nowMs, ZONE);
    // The 365-day file is rewritten once a day or so, and can lack most of yesterday.
    const recentMs = dayBounds(addDays(today, -1), ZONE).startMs;
    const trailingMs = dayBounds(addDays(today, -364), ZONE).startMs;
    const { baa } = area;
    const trailing: MixFile = {
      path: `/${baa}/GenMix365_${baa}.csv`,
      report: `SPP generation mix, last 365 days, ${baa}`,
      endMs: nowMs,
      headTtlMs: TTL_MS.newest,
      labelMs: LABEL_MS.byEnd,
    };
    const years: MixYear[] = [];
    if (area.hasYearFiles) {
      const lastYear = Number(localDate(trailingMs, ZONE).slice(0, 4));
      for (let year = FIRST_MIX_YEAR; year <= lastYear; year++) {
        years.push({ year, startMs: mixYearStartMs(year) });
      }
    }
    const readFrom = (file: MixFile | undefined, stretch: Span): MixUnit | undefined => {
      const within = cut(span, stretch);
      if (isEmpty(within)) return;
      const ttlMs = stretch.startMs === recentMs ? TTL_MS.newest : TTL_MS.day;
      return {
        span: within,
        read: async () => file && readStretch(call, area, file, stretch, span, ttlMs),
      };
    };

    /** Months, cut where one file takes over from another. January starts with its year's file. */
    const cuts = new Set([trailingMs, recentMs, ...years.map(({ startMs }) => startMs)]);
    const monthOf = (ms: number): number => {
      const date = new Date(wallAt(ms, ZONE));
      return date.getUTCFullYear() * 12 + date.getUTCMonth();
    };
    const lastMonth = monthOf(Math.min(span.endMs, recentMs));
    for (let month = monthOf(span.startMs); month <= lastMonth + 1; month++) {
      const startMs = wallToUtc(wallTime(Math.floor(month / 12), (month % 12) + 1, 1), ZONE);
      if (month % 12 !== 0 || startMs >= trailingMs || !area.hasYearFiles) cuts.add(startMs);
    }
    const starts = [...cuts].filter((ms) => ms <= recentMs).sort((a, b) => a - b);
    const units = starts.slice(0, -1).flatMap((startMs, index) => {
      const file = startMs >= trailingMs ? trailing : yearFile(years, startMs);
      return readFrom(file, { startMs, endMs: starts[index + 1] ?? recentMs }) ?? [];
    });

    const recent =
      span.startMs <= nowMs
        ? readFrom(trailing, {
            startMs: recentMs,
            endMs: dayBounds(addDays(today, 1), ZONE).endMs,
          })
        : undefined;
    // The file of the last two hours can begin a few minutes before them.
    const liveSpan = cut(span, {
      startMs: nowMs - 2 * HOUR_MS - 15 * MINUTE_MS,
      endMs: span.endMs,
    });
    const live =
      span.startMs <= nowMs && !isEmpty(liveSpan)
        ? { span: liveSpan, read: () => readTwoHours(call, area, nowMs) }
        : undefined;
    return { recentMs, units, ...(recent && { recent }), ...(live && { live }) };
  };

  return { planMix };
}

/** The yearly file that has the interval starting at `ms`. */
function yearFile(years: readonly MixYear[], ms: number): MixFile | undefined {
  const found = years.findLast(({ startMs }) => startMs <= ms);
  return (
    found && {
      path: `/GenMix_${found.year}.csv`,
      report: `SPP generation mix, ${found.year}`,
      endMs: mixYearStartMs(found.year + 1),
      headTtlMs: TTL_MS.day,
      labelMs: LABEL_MS.byStart,
    }
  );
}
