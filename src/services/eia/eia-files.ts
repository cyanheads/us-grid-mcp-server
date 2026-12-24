/**
 * @fileoverview Reads EIA's half-year files of hourly demand and generation, and keeps them: the
 * newest whole, older ones with only the authorities that were asked for.
 * @module services/eia/eia-files
 */

import { config } from '@cyanheads/mcp-ts-core/config';
import { logger, withExtra } from '@cyanheads/mcp-ts-core/utils';
import { FUELS } from '@/services/grid/fuels.js';
import type { CallScope, Fuel, SourceRef } from '@/services/grid/types.js';
import { numberAt, readLines, splitCells, splitRow } from '@/services/net/csv.js';
import {
  fetchFrom,
  isHtml,
  lastModifiedMs,
  type ReadScope,
  type SourceRequest,
  unexpectedReply,
} from '@/services/net/fetch.js';
import type { Pacers } from '@/services/net/pacers.js';
import { type CacheBudget, UnitCache } from '@/services/net/unit-cache.js';
import { type EiaFileKind, type FileColumns, forecastMw, readFileHeader } from './columns.js';

export const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

const FILES_URL = 'https://www.eia.gov/electricity/gridmonitor/sixMonthFiles/';
/** A download and its parse. */
const FILE_COST_MS = 4_000;
const HEAD_COST_MS = 1_000;
/** A file of half a year has up to 46 MB, and is read as it comes. */
const MOST_FILE_BYTES = 128_000_000;
/** EIA rewrites every file once a day. */
const RECENT_TTL_MS = HOUR_MS;
const OLDER_TTL_MS = 24 * HOUR_MS;
/** How far into a half-year its file may still be missing. */
const NEW_FILE_GRACE_MS = 7 * DAY_MS;

/**
 * What every request to EIA sends. Its file host refuses Node's default client name with a 403, and
 * serves a client that names itself with an address.
 */
export function eiaHeaders(): Record<string, string> {
  return {
    'User-Agent': `us-grid-mcp-server/${config.mcpServerVersion} (+https://github.com/cyanheads/us-grid-mcp-server)`,
  };
}

/** Half-years counted in a row, so the next one is one more: the halves of 2026 are 4052 and 4053. */
export type HalfYear = number;

/** `wallMs` is a local reading, held as the epoch milliseconds of the same digits in UTC. */
export function halfYearAt(wallMs: number): HalfYear {
  const date = new Date(wallMs);
  return date.getUTCFullYear() * 2 + (date.getUTCMonth() < 6 ? 0 : 1);
}

/** Midnight at the start of its first date, as a wall reading. */
export function halfYearStart(half: HalfYear): number {
  return Date.UTC(half >> 1, (half & 1) * 6, 1);
}

type HourColumn = Fuel | 'demand' | 'forecast' | 'interchange' | 'reportedDemand';

/** One authority or sub-region in one file. */
export interface RegionHours {
  /** MW by hour of the file, `NaN` where the cell is blank. A column with no values has no entry. */
  readonly columns: ReadonlyMap<HourColumn, Float32Array>;
  /** The end of the last hour with demand. */
  readonly demandEndMs?: number;
  /** The end of the last row, with or without values. */
  readonly endMs: number;
  /** One bit per value that isn't the one filed: demand first, then `FUELS` in order. */
  readonly estimated?: Uint16Array;
  /** The end of the last hour with generation from any fuel. */
  readonly generationEndMs?: number;
  readonly startMs: number;
  /** Local time minus UTC, at the last row. */
  readonly utcOffsetMs: number;
}

export interface EiaFile {
  /** The start of hour 0 of every column. */
  readonly baseMs: number;
  /**
   * Midnight after the last date on which any region here has demand, as a wall reading. It speaks
   * for the whole file only when the file was kept whole.
   */
  readonly demandDaysEndWall?: number;
  /** The authorities that were asked for. Absent when all were kept. */
  readonly kept?: ReadonlySet<string>;
  /** Keyed by `RegionRef.key`. */
  readonly regions: ReadonlyMap<string, RegionHours>;
  readonly source: SourceRef;
}

const DEMAND_BIT = 1;
const FUEL_BITS: ReadonlyMap<Fuel, number> = new Map(
  FUELS.map((fuel, index) => [fuel, 2 << index]),
);

export function hourValue(
  region: RegionHours,
  column: HourColumn,
  hour: number,
): number | undefined {
  const value = region.columns.get(column)?.[hour];
  return value === undefined || Number.isNaN(value) ? undefined : value;
}

export function isDemandEstimated(region: RegionHours, hour: number): boolean {
  return ((region.estimated?.[hour] ?? 0) & DEMAND_BIT) !== 0;
}

export function isFuelEstimated(region: RegionHours, fuel: Fuel, hour: number): boolean {
  return ((region.estimated?.[hour] ?? 0) & (FUEL_BITS.get(fuel) ?? 0)) !== 0;
}

const US_TIME = /^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{2}):(\d{2}) ([AP])M$/;

/**
 * `07/01/2026 6:00:00 AM`, as the epoch milliseconds the same digits have in UTC.
 *
 * @throws {McpError} `reason: 'unexpected_reply'` for text of another form.
 */
export function parseUsTime(text: string, report: string): number {
  const [, month, day, year, hour, minute, second, half] = US_TIME.exec(text) ?? [];
  if (half === undefined) throw unexpectedReply(report, `"${text.slice(0, 40)}" is not a time`);
  return Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    (Number(hour) % 12) + (half === 'P' ? 12 : 0),
    Number(minute),
    Number(second),
  );
}

/** One region while its rows are being read. */
class RegionBuilder {
  readonly #baseMs: number;
  readonly #columns = new Map<HourColumn, Float32Array>();
  #demandLocalEnd: string | undefined;
  #endHour = 0;
  #estimated: Uint16Array | undefined;
  #generationHours = 0;
  readonly #hours: number;
  #localEnd = '';
  #startHour = Number.POSITIVE_INFINITY;
  #demandHours = 0;

  constructor(baseMs: number, hours: number) {
    this.#baseMs = baseMs;
    this.#hours = hours;
  }

  addRow(hour: number, cells: readonly string[], columns: FileColumns): void {
    this.#startHour = Math.min(this.#startHour, hour);
    if (hour >= this.#endHour) {
      this.#endHour = hour + 1;
      this.#localEnd = cells[columns.localEnd] ?? '';
    }
    const demand = numberAt(cells, columns.demand);
    if (demand !== undefined) {
      this.#add('demand', hour, demand);
      if (hour >= this.#demandHours) {
        this.#demandHours = hour + 1;
        this.#demandLocalEnd = cells[columns.localEnd];
      }
      if (columns.reportedDemand !== undefined) {
        const reported = numberAt(cells, columns.reportedDemand);
        if (reported !== demand) {
          this.#mark(hour, DEMAND_BIT);
          this.#add('reportedDemand', hour, reported);
        }
      }
    }
    this.#add('forecast', hour, forecastMw(numberAt(cells, columns.forecast)));
    this.#add('interchange', hour, numberAt(cells, columns.interchange));
    for (const { adjusted, fuel, reported } of columns.fuels) {
      const mw = numberAt(cells, adjusted);
      if (mw === undefined) continue;
      this.#add(fuel, hour, mw);
      this.#generationHours = Math.max(this.#generationHours, hour + 1);
      if (reported !== undefined && numberAt(cells, reported) !== mw) {
        this.#mark(hour, FUEL_BITS.get(fuel) ?? 0);
      }
    }
  }

  /** The end of the last date with demand, as a wall reading. */
  demandDaysEndWall(report: string): number | undefined {
    if (this.#demandLocalEnd === undefined) return;
    // The label ends its hour, so midnight belongs to the date before it.
    return Math.ceil(parseUsTime(this.#demandLocalEnd, report) / DAY_MS) * DAY_MS;
  }

  build(report: string): RegionHours {
    const at = (hour: number) => this.#baseMs + hour * HOUR_MS;
    const endMs = at(this.#endHour);
    return {
      columns: this.#columns,
      startMs: at(this.#startHour),
      endMs,
      utcOffsetMs: parseUsTime(this.#localEnd, report) - endMs,
      ...(this.#demandHours > 0 && { demandEndMs: at(this.#demandHours) }),
      ...(this.#generationHours > 0 && { generationEndMs: at(this.#generationHours) }),
      ...(this.#estimated && { estimated: this.#estimated }),
    };
  }

  /** Two native columns of one fuel add up. */
  #add(column: HourColumn, hour: number, value: number | undefined): void {
    if (value === undefined) return;
    let values = this.#columns.get(column);
    if (!values) {
      values = new Float32Array(this.#hours).fill(Number.NaN);
      this.#columns.set(column, values);
    }
    const held = values[hour];
    values[hour] = held === undefined || Number.isNaN(held) ? value : held + value;
  }

  #mark(hour: number, bit: number): void {
    this.#estimated ??= new Uint16Array(this.#hours);
    this.#estimated[hour] = (this.#estimated[hour] ?? 0) | bit;
  }
}

/** Reads a file's rows as they arrive. Whole MW fit a `Float32Array` exactly up to 16.7 million. */
async function parseFile(
  body: ReadableStream<Uint8Array>,
  {
    half,
    keep,
    kind,
    report,
  }: { half: HalfYear; keep?: ReadonlySet<string>; kind: EiaFileKind } & {
    report: string;
  },
): Promise<
  Pick<EiaFile, 'baseMs' | 'demandDaysEndWall' | 'regions'> & { unknown: readonly string[] }
> {
  const baseMs = halfYearStart(half);
  // The last local day ends up to 8 hours later in UTC.
  const hours = (halfYearStart(half + 1) - baseMs) / HOUR_MS + 8;
  const builders = new Map<string, RegionBuilder>();
  let header: string[] | undefined;
  let columns: FileColumns | undefined;
  await readLines(body, (line) => {
    if (!header || !columns) {
      header = splitCells(line);
      columns = readFileHeader(header, kind, report);
      return;
    }
    // The authority comes first in both files. Most rows of an older file end here.
    if (keep && columns.authority === 0 && !keep.has(line.slice(0, line.indexOf(',')))) return;
    const cells = splitRow(line, header, report);
    const authority = cells[columns.authority] ?? '';
    if (keep && !keep.has(authority)) return;
    const hour = (parseUsTime(cells[columns.utcEnd] ?? '', report) - baseMs) / HOUR_MS - 1;
    if (!Number.isInteger(hour) || hour < 0 || hour >= hours) {
      throw unexpectedReply(report, 'a row lies outside the half-year');
    }
    const key =
      columns.subRegion === undefined ? authority : `${authority}:${cells[columns.subRegion]}`;
    let builder = builders.get(key);
    if (!builder) {
      builder = new RegionBuilder(baseMs, hours);
      builders.set(key, builder);
    }
    builder.addRow(hour, cells, columns);
  });
  if (!columns) throw unexpectedReply(report, 'the file is empty');
  const lastDays = Array.from(builders.values(), (builder) => builder.demandDaysEndWall(report));
  const demandDaysEndWall = Math.max(...lastDays.filter((wall) => wall !== undefined));
  return {
    baseMs,
    regions: new Map(Array.from(builders, ([key, builder]) => [key, builder.build(report)])),
    unknown: columns.unrecognizedFuels,
    ...(Number.isFinite(demandDaysEndWall) && { demandDaysEndWall }),
  };
}

function fileBytes(file: EiaFile | undefined): number {
  let bytes = 1_000;
  for (const { columns, estimated } of file?.regions.values() ?? []) {
    bytes += 500 + (estimated?.byteLength ?? 0);
    for (const values of columns.values()) bytes += values.byteLength;
  }
  return bytes;
}

export interface EiaFilesDeps {
  readonly budgets: { readonly currentFile: CacheBudget; readonly olderFiles: CacheBudget };
  readonly pacers: Pick<Pacers, 'eiaFiles' | 'heavyParse'>;
}

export interface FileRequest {
  /** Authority codes. Regions of any others may be missing from the result. */
  authorities: readonly string[];
  half: HalfYear;
  /** Keeps every region, and looks for a new version each hour instead of each day. */
  isRecent: boolean;
  kind: EiaFileKind;
}

export interface EiaFiles {
  /** Reads worth having under way at once. */
  readonly atOnce: number;
  /**
   * `undefined` for a half-year in its first days that has no file yet.
   *
   * @throws As `UnitCache.read`.
   */
  read(request: FileRequest, call: CallScope): Promise<EiaFile | undefined>;
}

export function createEiaFiles({ budgets, pacers }: EiaFilesDeps): EiaFiles {
  const recent = new UnitCache<EiaFile | undefined>(budgets.currentFile);
  const older = new UnitCache<EiaFile | undefined>(budgets.olderFiles);

  const download = (
    scope: ReadScope,
    request: SourceRequest,
    { half, kind }: Pick<FileRequest, 'half' | 'kind'>,
    keep: ReadonlySet<string> | undefined,
  ): Promise<EiaFile | undefined> =>
    fetchFrom(pacers.eiaFiles, scope, request, async (reply) => {
      const { report, url } = request;
      // EIA answers 200 with a page for a file that doesn't exist.
      if (isHtml(reply)) return;
      const { body } = reply;
      if (!body) throw unexpectedReply(report, 'the file is empty');
      const { unknown, ...parsed } = await pacers.heavyParse.run(
        () => parseFile(body, { half, kind, report, ...(keep && { keep }) }),
        { signal: scope.signal, maxWaitMs: scope.remainingMs() },
      );
      if (unknown.length > 0) {
        logger.warning(
          `${report}: fuels not recognized, counted as unknown: ${unknown.join(', ')}.`,
          withExtra(scope.ctx, { report }),
        );
      }
      const publishedAtMs = lastModifiedMs(reply);
      return {
        ...parsed,
        ...(keep && { kept: keep }),
        source: {
          source: 'EIA',
          report,
          url,
          retrievedAtMs: Date.now(),
          ...(publishedAtMs !== undefined && { publishedAtMs }),
        },
      };
    });

  return {
    atOnce: pacers.eiaFiles.atOnce,
    read({ authorities, half, isRecent, kind }, call) {
      const months = half & 1 ? ['Jul', 'Dec'] : ['Jan', 'Jun'];
      const name = `EIA930_${kind}_${half >> 1}_${months.join('_')}.csv`;
      const part = kind === 'BALANCE' ? 'balancing authorities' : 'sub-regions';
      const request: SourceRequest = {
        url: FILES_URL + name,
        report: `Form EIA-930 ${part}, ${months.join('-')} ${half >> 1}`,
        headers: eiaHeaders(),
        costMs: FILE_COST_MS,
        maxBytes: MOST_FILE_BYTES,
        acceptsHtml: isRecent && Date.now() < halfYearStart(half) + NEW_FILE_GRACE_MS,
      };
      // A whole sub-region file is small.
      const isWhole = isRecent || kind === 'SUBREGION';
      const covers = (file: EiaFile | undefined) =>
        !file?.kept || authorities.every((authority) => file.kept?.has(authority));
      return (isRecent ? recent : older).read(call, {
        key: name,
        costMs: FILE_COST_MS,
        ttlMs: isRecent ? RECENT_TTL_MS : OLDER_TTL_MS,
        bytes: fileBytes,
        covers,
        load: async (scope, held) => {
          const { isFresh = false, value } = held ?? {};
          if (value && !isFresh && covers(value)) {
            const head = { ...request, method: 'HEAD', costMs: HEAD_COST_MS } as const;
            const changedMs = await fetchFrom(pacers.eiaFiles, scope, head, lastModifiedMs);
            if (changedMs !== undefined && changedMs === value.source.publishedAtMs) return value;
          }
          if (isWhole) return download(scope, request, { half, kind }, undefined);
          const file = await download(scope, request, { half, kind }, new Set(authorities));
          if (!file || !value?.kept || !isFresh) return file;
          return {
            ...file,
            kept: new Set([...value.kept, ...authorities]),
            regions: new Map([...value.regions, ...file.regions]),
          };
        },
      });
    },
  };
}
