/**
 * @fileoverview EIA's half-year files of hourly demand and generation, as they are kept: the newest
 * whole, older ones with only the authorities that were asked for.
 * @module services/eia/eia-files
 */

import { FUELS, warnOfFuels } from '@/services/grid/fuels.js';
import type { Fuel, GenerationRow, Span } from '@/services/grid/types.js';
import { numberAt } from '@/services/net/csv.js';
import type { Pacers } from '@/services/net/pacers.js';
import type { CacheBudget } from '@/services/net/unit-cache.js';
import { type EiaFileKind, type FileColumns, forecastMw, readFileHeader } from './columns.js';
import {
  createHalfYearFiles,
  DAY_MS,
  type FileKind,
  type FileToRead,
  type HalfYearFiles,
  HOUR_MS,
  halfYearStart,
  hoursInFile,
  parseUsTime,
  readRows,
} from './half-years.js';
import { checkFuels, type HourTotals, measuredTotals } from './unfiled.js';

/** `eiaTotal` has only the hours whose fuels add up to something else. */
type HourColumn =
  Fuel | 'demand' | 'eiaTotal' | 'forecast' | 'interchange' | 'reportedDemand' | 'netGeneration';

/** One authority or sub-region in one file. It spans its rows, with or without values. */
export interface RegionHours extends Readonly<Span> {
  /** MW by hour of the file, `NaN` where the cell is blank. A column with no values has no entry. */
  readonly columns: ReadonlyMap<HourColumn, Float32Array>;
  /** Midnight after its last date with demand, as a wall reading. */
  readonly demandDaysEndWall?: number;
  /** The end of the last hour with demand. */
  readonly demandEndMs?: number;
  readonly demandStartMs?: number;
  /** One bit per value that isn't the one filed: demand first, then `FUELS` in order. */
  readonly estimated?: Uint16Array;
  /** The end of the last hour with generation from any fuel. */
  readonly generationEndMs?: number;
  readonly generationStartMs?: number;
  /** Membership in this half-year, from BALANCE. */
  readonly region?: string;
  /** Populated only if this authority changed regions within the file. */
  readonly regionChanges?: ReadonlyMap<number, string>;
  /** Local time minus UTC, at the last row. */
  readonly utcOffsetMs: number;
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

/** One region while its rows are being read. A 0 that was never filed leaves no trace in it. */
class RegionBuilder {
  #region: string | undefined;
  #regionChanges: Map<number, string> | undefined;
  #firstDemand = Number.POSITIVE_INFINITY;
  #firstGeneration = Number.POSITIVE_INFINITY;
  readonly #authority: string;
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

  constructor(authority: string, baseMs: number, hours: number) {
    this.#authority = authority;
    this.#baseMs = baseMs;
    this.#hours = hours;
  }

  addRow(hour: number, cells: readonly string[], columns: FileColumns): void {
    if (columns.region !== undefined) {
      const code = cells[columns.region];
      this.#region ??= code;
      if (code !== undefined && code !== this.#region) {
        this.#regionChanges ??= new Map();
        this.#regionChanges.set(hour, code);
      }
    }
    this.#startHour = Math.min(this.#startHour, hour);
    if (hour >= this.#endHour) {
      this.#endHour = hour + 1;
      this.#localEnd = cells[columns.localEnd] ?? '';
    }
    const totals = {
      demandMw: numberAt(cells, columns.demand),
      netGenerationMw: numberAt(cells, columns.netGeneration),
      netInterchangeMw: numberAt(cells, columns.interchange),
    };
    const { demandMw: demand, netInterchangeMw } =
      columns.subRegion === undefined ? measuredTotals(totals) : totals;
    if (demand !== undefined) {
      this.#firstDemand = Math.min(this.#firstDemand, hour);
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
    this.#add('interchange', hour, netInterchangeMw);
    this.#addFuels(hour, cells, columns.fuels, totals);
  }

  #addFuels(
    hour: number,
    cells: readonly string[],
    fuels: FileColumns['fuels'],
    totals: HourTotals,
  ): void {
    const mix: GenerationRow['mw'] = {};
    const replaced: Fuel[] = [];
    for (const { adjusted, fuel, reported } of fuels) {
      const mw = numberAt(cells, adjusted);
      if (mw === undefined) continue;
      // Two native columns of one fuel add up.
      mix[fuel] = (mix[fuel] ?? 0) + mw;
      if (reported !== undefined && numberAt(cells, reported) !== mw) replaced.push(fuel);
    }
    const found = Object.entries(mix) as [Fuel, number][];
    if (found.length === 0) return;
    const checked = checkFuels(this.#authority, mix, totals);
    if (checked === 'unfiled') return;
    for (const [fuel, mw] of found) this.#add(fuel, hour, mw);
    for (const fuel of replaced) this.#mark(hour, FUEL_BITS.get(fuel) ?? 0);
    this.#add('eiaTotal', hour, checked.eiaTotalMw);
    this.#add('netGeneration', hour, totals.netGenerationMw);
    this.#firstGeneration = Math.min(this.#firstGeneration, hour);
    this.#generationHours = Math.max(this.#generationHours, hour + 1);
  }

  build(report: string): RegionHours {
    const at = (hour: number) => this.#baseMs + hour * HOUR_MS;
    const endMs = at(this.#endHour);
    return {
      columns: this.#columns,
      ...(this.#region && { region: this.#region }),
      ...(this.#regionChanges && { regionChanges: this.#regionChanges }),
      startMs: at(this.#startHour),
      endMs,
      utcOffsetMs: parseUsTime(this.#localEnd, report) - endMs,
      ...(this.#demandLocalEnd !== undefined && {
        // The label ends its hour, so midnight belongs to the date before it.
        demandDaysEndWall: Math.ceil(parseUsTime(this.#demandLocalEnd, report) / DAY_MS) * DAY_MS,
      }),
      ...(this.#demandHours > 0 && {
        demandStartMs: at(this.#firstDemand),
        demandEndMs: at(this.#demandHours),
      }),
      ...(this.#generationHours > 0 && {
        generationStartMs: at(this.#firstGeneration),
        generationEndMs: at(this.#generationHours),
      }),
      ...(this.#estimated && { estimated: this.#estimated }),
    };
  }

  /** Whole MW fit a `Float32Array` exactly up to 16.7 million. */
  #add(column: HourColumn, hour: number, value: number | undefined): void {
    if (value === undefined) return;
    let values = this.#columns.get(column);
    if (!values) {
      values = new Float32Array(this.#hours).fill(Number.NaN);
      this.#columns.set(column, values);
    }
    values[hour] = value;
  }

  #mark(hour: number, bit: number): void {
    this.#estimated ??= new Uint16Array(this.#hours);
    this.#estimated[hour] = (this.#estimated[hour] ?? 0) | bit;
  }
}

async function parseFile(
  body: ReadableStream<Uint8Array>,
  file: FileToRead,
  kind: EiaFileKind,
): Promise<ReadonlyMap<string, RegionHours>> {
  const { half, report, scope } = file;
  const builders = new Map<string, RegionBuilder>();
  const { unrecognizedFuels: unknown } = await readRows(
    body,
    file,
    (header) => readFileHeader(header, kind, report),
    ({ authority, cells, columns, hour }) => {
      const key =
        columns.subRegion === undefined ? authority : `${authority}:${cells[columns.subRegion]}`;
      let builder = builders.get(key);
      if (!builder) {
        builder = new RegionBuilder(authority, halfYearStart(half), hoursInFile(half));
        builders.set(key, builder);
      }
      builder.addRow(hour, cells, columns);
    },
  );
  warnOfFuels(scope, report, unknown);
  return new Map(Array.from(builders, ([key, builder]) => [key, builder.build(report)]));
}

function regionBytes({ columns, estimated, regionChanges }: RegionHours): number {
  let bytes = 500 + (estimated?.byteLength ?? 0) + (regionChanges?.size ?? 0) * 64;
  for (const values of columns.values()) bytes += values.byteLength;
  return bytes;
}

const fileKind = (
  name: EiaFileKind,
  { holds, isWhole }: Pick<FileKind<RegionHours>, 'holds' | 'isWhole'>,
): FileKind<RegionHours> => ({
  name,
  holds,
  isWhole,
  costMs: 4_000,
  // The largest has 48 MB, and is read as it comes.
  maxBytes: 128_000_000,
  bytes: regionBytes,
  parse: (body, file) => parseFile(body, file, name),
});

export const EIA_FILES: Readonly<Record<EiaFileKind, FileKind<RegionHours>>> = {
  // Most calls want the current file.
  BALANCE: fileKind('BALANCE', {
    holds: 'balancing authorities',
    isWhole: (isRecent) => isRecent,
  }),
  // These are small.
  SUBREGION: fileKind('SUBREGION', { holds: 'sub-regions', isWhole: () => true }),
};

export interface EiaFilesDeps {
  readonly budgets: { readonly currentFile: CacheBudget; readonly olderFiles: CacheBudget };
  readonly pacers: Pick<Pacers, 'eiaFiles' | 'heavyParse'>;
}

export const createEiaFiles = ({ budgets, pacers }: EiaFilesDeps): HalfYearFiles<RegionHours> =>
  createHalfYearFiles({
    budgets: { recent: budgets.currentFile, older: budgets.olderFiles },
    pacers,
  });
