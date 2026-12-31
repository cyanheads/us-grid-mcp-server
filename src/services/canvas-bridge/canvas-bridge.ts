/**
 * @fileoverview Stores the rows a data tool read as a DuckDB table, and runs the dataframe tools'
 * reads against those tables. Each tenant has one canvas, kept by `acquireShared`. Each table has a
 * record under `df-meta/` in `ctx.state` saying what it holds and when it goes.
 * @module services/canvas-bridge/canvas-bridge
 */

import type { Context } from '@cyanheads/mcp-ts-core';
import type { CanvasInstance, ColumnSchema, DataCanvas } from '@cyanheads/mcp-ts-core/canvas';
import type { AppConfig } from '@cyanheads/mcp-ts-core/config';
import { JsonRpcErrorCode, McpError, notFound } from '@cyanheads/mcp-ts-core/errors';
import { idGenerator } from '@cyanheads/mcp-ts-core/utils';
import { localIso, wallAt } from '@/services/grid/clock.js';
import { emissionValues } from '@/services/grid/emissions.js';
import { FUELS } from '@/services/grid/fuels.js';
import { forecastError, totalMw } from '@/services/grid/intervals.js';
import { missingGaps } from '@/services/grid/series.js';
import type {
  Fuel,
  GenerationRow,
  Interval,
  LoadRow,
  LocationRecord,
  MarketType,
  PriceRow,
  Segment,
  Series,
} from '@/services/grid/types.js';
import { pointText, regionText } from '@/services/places/bundled-places.js';
import type { RegionMatch } from '@/services/places/types.js';
import { CallerSql, type PageRequest, type QueryPage } from './caller-sql.js';
import { reasonOf } from './sql-errors.js';

const HOUR_MS = 3_600_000;
const TABLE_LIFE_MS = 24 * HOUR_MS;

/** What one tenant's tables may be together. A row takes about 300 bytes in memory or on disk. */
const MOST_TABLES = 200;
const MOST_ROWS = 2_000_000;

/* ── Tables ─────────────────────────────────────────────────────────── */

export type TableKind = 'prices' | 'load' | 'generation';

/** `unit` is the clock for a time column. */
export interface TableColumn extends Pick<ColumnSchema, 'name' | 'type'> {
  unit?: string;
}

const text = (name: string): TableColumn => ({ name, type: 'VARCHAR' });
const usd = (name: string): TableColumn => ({ name, type: 'DOUBLE', unit: 'USD/MWh' });
const mw = (name: string): TableColumn => ({ name, type: 'DOUBLE', unit: 'MW' });

const TIME_COLUMNS: readonly TableColumn[] = [
  { name: 'interval_start', type: 'TIMESTAMP', unit: 'UTC' },
  { name: 'interval_start_local', type: 'VARCHAR', unit: 'local time with offset' },
  { name: 'local_date', type: 'DATE', unit: 'local date' },
  { name: 'local_hour', type: 'INTEGER', unit: 'local hour of day, 0-23' },
  { name: 'minutes', type: 'DOUBLE', unit: 'minutes of data in the row' },
];

const SOURCE_COLUMNS = ['source', 'basis', 'revision'].map(text);

const fuelColumn = (fuel: Fuel) => `${fuel}_mw` as const;

/** Declared, not inferred: a column that is empty in the first rows would otherwise become text. */
const TABLE_COLUMNS: Readonly<Record<TableKind, readonly TableColumn[]>> = {
  prices: [
    ...['market', 'location_id', 'location_name', 'market_type'].map(text),
    ...TIME_COLUMNS,
    ...['price', 'energy', 'congestion', 'loss', 'ghg'].map(usd),
    ...SOURCE_COLUMNS,
  ],
  load: [
    ...['region_id', 'region_name'].map(text),
    ...TIME_COLUMNS,
    ...[
      'demand_mw',
      'day_ahead_forecast_mw',
      'latest_forecast_mw',
      'error_mw',
      'net_interchange_mw',
    ].map(mw),
    { name: 'estimated', type: 'BOOLEAN' },
    text('missing_authorities'),
    ...SOURCE_COLUMNS,
  ],
  generation: [
    ...['region_id', 'region_name'].map(text),
    ...TIME_COLUMNS,
    ...FUELS.map((fuel) => mw(fuelColumn(fuel))),
    ...['imports_mw', 'total_mw', 'eia_total_mw'].map(mw),
    { name: 'co2_tonnes', type: 'DOUBLE', unit: 'tonnes CO2' },
    { name: 'co2_lb_per_mwh', type: 'DOUBLE', unit: 'lb CO2/MWh' },
    text('missing_authorities'),
    ...SOURCE_COLUMNS,
  ],
};

const SOURCE_TOOLS = {
  prices: 'usgrid_get_prices',
  load: 'usgrid_get_load',
  generation: 'usgrid_get_generation',
} as const satisfies Record<TableKind, string>;

/* ── Staging ────────────────────────────────────────────────────────── */

/** `timeZone` is the clock of the local columns. */
export interface PriceItem {
  location: Pick<LocationRecord, 'id' | 'market' | 'name'>;
  marketType: MarketType;
  series: Series<PriceRow>;
  timeZone: string;
}

export interface RegionItem<Row extends Interval> {
  region: Pick<RegionMatch, 'key' | 'name' | 'subRegionName' | 'timeZone'>;
  series: Series<Row>;
}

/**
 * Every series a call read, whole and at the interval the caller chose: not the page, and before any
 * `fuels` filter. Items with no rows are welcome, since their gaps make the table partial.
 */
export type StageRequest = {
  /** The tool's input, kept so that `usgrid_dataframe_describe` can show it. */
  queryParams: Readonly<Record<string, unknown>>;
} & (
  | { items: readonly PriceItem[]; kind: 'prices' }
  | { items: readonly RegionItem<LoadRow>[]; kind: 'load' }
  | { items: readonly RegionItem<GenerationRow>[]; kind: 'generation' }
);

/** `dataset` is the tool's output field as it stands. `notice` says why there is no table. */
export type StageResult =
  | { dataset: { expires_at: string; name: string; row_count: number }; stored: true }
  | { notice: string; stored: false };

const notStored = (why: string): StageResult => ({
  stored: false,
  notice: `No table was stored: ${why}`,
});

const STAGING_OFF =
  'staged tables are not available on this server. Page through the rows with limit and offset instead.';

type TableRow = Record<string, unknown>;

/** One series, flattened: the columns that name it, and the columns its own rows fill. */
interface StagedSeries {
  names: TableRow;
  rows: () => Generator<TableRow>;
  series: Series<Interval>;
}

function toStaged<Row extends Interval>(
  names: TableRow,
  series: Series<Row>,
  timeZone: string,
  values: (row: Row) => TableRow,
): StagedSeries {
  return {
    names,
    series,
    *rows() {
      for (const segment of series.segments) {
        const source = sourceColumns(segment);
        for (const row of segment.rows) {
          yield { ...names, ...timeColumns(row, timeZone), ...values(row), ...source };
        }
      }
    },
  };
}

/** The `region.id` a result shows, so that its text finds the region's rows. */
const regionNames = ({ name, subRegionName, ...region }: RegionItem<Interval>['region']) => ({
  region_id: regionText(region),
  region_name: subRegionName ?? name,
});

/** A segment is one operator or EIA, so its reports share one source. */
function sourceColumns({ basis, revision, sources }: Segment<Interval>): TableRow {
  return { source: sources[0]?.source, basis, revision };
}

function timeColumns({ lengthSec, startMs }: Interval, timeZone: string): TableRow {
  const wall = wallAt(startMs, timeZone);
  return {
    interval_start: startMs,
    interval_start_local: localIso(startMs, timeZone),
    // A DATE takes the day a number of milliseconds falls in.
    local_date: wall,
    local_hour: new Date(wall).getUTCHours(),
    minutes: lengthSec / 60,
  };
}

function toSeries(request: StageRequest): StagedSeries[] {
  switch (request.kind) {
    case 'prices':
      return request.items.map(({ location, marketType, series, timeZone }) =>
        toStaged(
          {
            market: location.market,
            location_id: pointText(location),
            location_name: location.name,
            market_type: marketType,
          },
          series,
          timeZone,
          ({ congestion, energy, ghg, loss, price }) => ({ price, energy, congestion, loss, ghg }),
        ),
      );
    case 'load':
      return request.items.map(({ region, series }) =>
        toStaged(regionNames(region), series, region.timeZone, (row) => ({
          demand_mw: row.demandMw,
          day_ahead_forecast_mw: row.dayAheadForecastMw,
          latest_forecast_mw: row.latestForecastMw,
          error_mw: forecastError(row)?.errorMw,
          net_interchange_mw: row.netInterchangeMw,
          // Only EIA replaces values, and it marks each one, so an unmarked row was not replaced.
          estimated: row.estimated ?? false,
          missing_authorities: row.missingAuthorities?.join(','),
        })),
      );
    case 'generation':
      return request.items.map(({ region, series }) =>
        toStaged(regionNames(region), series, region.timeZone, (row) => ({
          ...Object.fromEntries(FUELS.map((fuel) => [fuelColumn(fuel), row.mw[fuel]])),
          imports_mw: row.importsMw,
          total_mw: totalMw(row),
          eia_total_mw: row.eiaTotalMw,
          ...emissionValues(row.emissions),
          missing_authorities: row.missingAuthorities?.join(','),
        })),
      );
  }
}

/** Two texts can resolve to one place. Its rows go in once, or a self-join would multiply them. */
function distinctSeries(request: StageRequest): StagedSeries[] {
  const byName = new Map<string, StagedSeries>();
  for (const staged of toSeries(request)) {
    const key = JSON.stringify(staged.names);
    if (!byName.has(key)) byName.set(key, staged);
  }
  return [...byName.values()];
}

function* rowsOf(all: readonly StagedSeries[]): Generator<TableRow> {
  for (const { rows } of all) yield* rows();
}

/* ── Records ────────────────────────────────────────────────────────── */

/** What `df-meta/` holds for a table. Its columns follow from `kind`. */
interface TableRecord {
  createdAt: string;
  expiresAt: string;
  kind: TableKind;
  name: string;
  partial: boolean;
  queryParams: Readonly<Record<string, unknown>>;
  rowCount: number;
}

export interface StagedTable extends TableRecord {
  columns: readonly TableColumn[];
  sourceTool: string;
}

const RECORD_PREFIX = 'df-meta/';
const recordKey = (name: string) => `${RECORD_PREFIX}${name}`;

const NAME_CHARACTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

function newTableName(): string {
  const part = () => idGenerator.generateRandomString(5, NAME_CHARACTERS);
  return `df_${part()}_${part()}`;
}

/** Any letter case, as in SQL. `undefined` for text that can't be a table name. */
function parseTableName(name: string): string | undefined {
  const parts = /^df_([a-z0-9]{5}_[a-z0-9]{5})$/i.exec(name.trim());
  return parts?.[1] && `df_${parts[1].toUpperCase()}`;
}

/* ── The bridge ─────────────────────────────────────────────────────── */

export class CanvasBridge {
  readonly #callerSql = new CallerSql();
  readonly #canvas: DataCanvas | undefined;

  /**
   * Whether every table may be listed. Over HTTP with auth `none`, all callers share one tenant and
   * so one canvas, and a table is then reached only by its name.
   */
  readonly canList: boolean;

  constructor(canvas: DataCanvas | undefined, canList: boolean) {
    this.#canvas = canvas;
    this.canList = canList;
  }

  /** False when `CANVAS_PROVIDER_TYPE` is `none`. The dataframe tools then have nothing to read. */
  get isAvailable(): boolean {
    return this.#canvas !== undefined;
  }

  /**
   * Stores one table and says so, or says why not. A failure is logged and never thrown, so the
   * tool's own answer stands. Only the caller's cancellation is rethrown.
   */
  async stage(ctx: Context, request: StageRequest): Promise<StageResult> {
    if (!this.#canvas) return notStored(STAGING_OFF);
    const all = distinctSeries(request);
    const newRows = all
      .flatMap(({ series }) => series.segments)
      .reduce((count, { rows }) => count + rows.length, 0);
    if (newRows === 0) return notStored('no rows were read.');
    try {
      const canvas = await this.#canvas.acquireShared(ctx, this.#onReplace(ctx));
      await this.#dropExpired(ctx, canvas);
      await this.#makeRoom(ctx, canvas, newRows);
      const name = newTableName();
      const now = Date.now();
      const { rowCount } = await canvas.registerTable(name, rowsOf(all), {
        schema: TABLE_COLUMNS[request.kind].map((column) => ({
          name: column.name,
          type: column.type,
        })),
        signal: ctx.signal,
        ttlMs: TABLE_LIFE_MS,
      });
      // The canvas ends a fixed time after it was made, and takes its tables along.
      const expiresAtMs = Math.min(now + TABLE_LIFE_MS, Date.parse(canvas.expiresAt));
      const record: TableRecord = {
        name,
        kind: request.kind,
        queryParams: request.queryParams,
        createdAt: new Date(now).toISOString(),
        expiresAt: new Date(expiresAtMs).toISOString(),
        rowCount,
        partial: all.some(({ series }) => missingGaps(series).length > 0),
      };
      await ctx.state.set(recordKey(name), record);
      return {
        stored: true,
        dataset: { name, row_count: rowCount, expires_at: record.expiresAt },
      };
    } catch (error) {
      ctx.signal.throwIfAborted();
      ctx.log.warning('Staging failed', {
        kind: request.kind,
        reason: reasonOf(error),
        error: error instanceof Error ? error.message : String(error),
      });
      // The desktop bundle ships without DuckDB's native library.
      const isMissing =
        error instanceof McpError && error.code === JsonRpcErrorCode.ConfigurationError;
      return notStored(
        isMissing
          ? STAGING_OFF
          : 'the table store failed. The rows in this result are not affected. Send the call again to retry, or page with limit and offset.',
      );
    }
  }

  /** The named table, or all of them, newest first. Empty when there is no such table. */
  async describe(ctx: Context, name?: string): Promise<StagedTable[]> {
    const canvas = await this.#liveCanvas(ctx);
    if (!canvas) return [];
    const wanted = name === undefined ? undefined : parseTableName(name);
    if (name !== undefined && wanted === undefined) return [];
    return (await this.#newestFirst(ctx))
      .filter((record) => wanted === undefined || record.name === wanted)
      .map((record) => ({
        ...record,
        sourceTool: SOURCE_TOOLS[record.kind],
        columns: TABLE_COLUMNS[record.kind],
      }));
  }

  /**
   * One page of a SELECT over the stored tables.
   *
   * @throws {McpError} `missing_table` when nothing is stored, and as `CallerSql.read()` does.
   */
  async query(ctx: Context, sql: string, page: PageRequest): Promise<QueryPage> {
    const canvas = await this.#liveCanvas(ctx);
    if (!canvas) throw notFound('No table is stored.', { reason: 'missing_table' });
    return await this.#callerSql.read(ctx, canvas, sql, page);
  }

  /** Whether the table was there to remove. */
  async drop(ctx: Context, name: string): Promise<boolean> {
    const canvas = await this.#liveCanvas(ctx);
    const table = parseTableName(name);
    if (!canvas || !table) return false;
    await ctx.state.delete(recordKey(table));
    return await canvas.drop(table);
  }

  /** The tenant's canvas without its expired tables. Never makes one. */
  async #liveCanvas(ctx: Context): Promise<CanvasInstance | undefined> {
    const canvas = await this.#canvas?.acquireShared(ctx, {
      ...this.#onReplace(ctx),
      create: false,
    });
    if (canvas) await this.#dropExpired(ctx, canvas);
    return canvas;
  }

  /** Records outlive their canvas after a restart on lasting storage. They go before the next one. */
  #onReplace(ctx: Context) {
    return {
      onReplace: async () => {
        const keys = (await this.#records(ctx)).map(({ key }) => key);
        if (keys.length > 0) await ctx.state.deleteMany(keys);
      },
    };
  }

  /** Use extends a table's life inside the canvas, so the time given to the caller is kept here. */
  async #dropExpired(ctx: Context, canvas: CanvasInstance): Promise<void> {
    const now = Date.now();
    for (const { record } of await this.#records(ctx)) {
      if (Date.parse(record.expiresAt) <= now) await this.#discard(ctx, canvas, record);
    }
  }

  /**
   * Drops the oldest tables until one more of `newRows` fits. Callers can share a store, where a
   * full one that turned tables away would do so for everyone until the oldest expired.
   */
  async #makeRoom(ctx: Context, canvas: CanvasInstance, newRows: number): Promise<void> {
    let tables = 1;
    let rows = newRows;
    for (const record of await this.#newestFirst(ctx)) {
      tables += 1;
      rows += record.rowCount;
      if (tables > MOST_TABLES || rows > MOST_ROWS) await this.#discard(ctx, canvas, record);
    }
  }

  async #discard(ctx: Context, canvas: CanvasInstance, { name }: TableRecord): Promise<void> {
    await ctx.state.delete(recordKey(name));
    // A call beside this one can be dropping it too. The canvas's own timer takes what is left.
    await canvas.drop(name).catch((error: unknown) => {
      ctx.log.warning('Table not dropped', { name, error: String(error) });
    });
  }

  async #newestFirst(ctx: Context): Promise<TableRecord[]> {
    return (await this.#records(ctx))
      .map(({ record }) => record)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async #records(ctx: Context): Promise<{ key: string; record: TableRecord }[]> {
    const records: { key: string; record: TableRecord }[] = [];
    let cursor: string | undefined;
    do {
      const page = await ctx.state.list(RECORD_PREFIX, {
        limit: 100,
        ...(cursor !== undefined && { cursor }),
      });
      // Only `stage()` writes under this prefix.
      records.push(...page.items.map(({ key, value }) => ({ key, record: value as TableRecord })));
      cursor = page.cursor;
    } while (cursor !== undefined);
    return records;
  }
}

let bridge: CanvasBridge | undefined;

/** Call it in `setup()` with `core.canvas` and `core.config`. Without a canvas, staging is off. */
export function initCanvasBridge(
  canvas: DataCanvas | undefined,
  { mcpAuthMode, mcpTransportType }: Pick<AppConfig, 'mcpAuthMode' | 'mcpTransportType'>,
): void {
  bridge = new CanvasBridge(canvas, !(mcpTransportType === 'http' && mcpAuthMode === 'none'));
}

/** @throws When `initCanvasBridge()` hasn't run. */
export function getCanvasBridge(): CanvasBridge {
  if (!bridge) throw new Error('initCanvasBridge() has not run.');
  return bridge;
}
