/**
 * @fileoverview Stores the rows a data tool read as a DuckDB table, and runs the dataframe tools'
 * reads against those tables. Each tenant has one canvas, kept by `acquireShared`. Each table has a
 * record under `df-meta/` in `ctx.state` saying what it holds and when it goes.
 * @module services/canvas-bridge/canvas-bridge
 */

import type { Context } from '@cyanheads/mcp-ts-core';
import type {
  CanvasInstance,
  ColumnSchema,
  DataCanvas,
  QueryResult,
} from '@cyanheads/mcp-ts-core/canvas';
import type { AppConfig } from '@cyanheads/mcp-ts-core/config';
import {
  JsonRpcErrorCode,
  McpError,
  notFound,
  timeout,
  validationError,
} from '@cyanheads/mcp-ts-core/errors';
import { idGenerator } from '@cyanheads/mcp-ts-core/utils';
import { CALL_BUDGET_MS, createCallScope } from '@/services/grid/call-scope.js';
import { localIso, wallAt } from '@/services/grid/clock.js';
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

const HOUR_MS = 3_600_000;
const TABLE_LIFE_MS = 24 * HOUR_MS;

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
    ...SOURCE_COLUMNS,
  ],
  generation: [
    ...['region_id', 'region_name'].map(text),
    ...TIME_COLUMNS,
    ...FUELS.map((fuel) => mw(fuelColumn(fuel))),
    ...['imports_mw', 'total_mw'].map(mw),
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
        })),
      );
    case 'generation':
      return request.items.map(({ region, series }) =>
        toStaged(regionNames(region), series, region.timeZone, (row) => ({
          ...Object.fromEntries(FUELS.map((fuel) => [fuelColumn(fuel), row.mw[fuel]])),
          imports_mw: row.importsMw,
          total_mw: totalMw(row),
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

/* ── Queries ────────────────────────────────────────────────────────── */

export interface PageRequest {
  limit: number;
  offset: number;
}

export interface QueryPage extends Pick<QueryResult, 'columns' | 'rows'> {
  /** Whether rows remain after this page. */
  hasMore: boolean;
}

/** `sql` without the semicolons and spaces it ends with. A `;` that ends a comment goes too. */
function withoutFinalSemicolon(sql: string): string {
  let end = sql.length;
  while (end > 0 && /[;\s]/.test(sql.charAt(end - 1))) end--;
  return sql.slice(0, end);
}

const COMMENT = /--.*|\/\*[\s\S]*?\*\//;
/** A string, a quoted name, or a comment: a mark inside one means nothing to the statement. */
const QUOTED = new RegExp(`'(?:[^']|'')*'|"(?:[^"]|"")*"|${COMMENT.source}`);
/** Every `mark`, and every stretch that could hold one that doesn't count. */
const outsideQuotes = (mark: RegExp): RegExp => new RegExp(`${QUOTED.source}|${mark.source}`, 'g');

const SEMICOLON_OR_TEXT = outsideQuotes(/;/);

/** Where the last semicolon that ends a statement is. */
const finalSemicolon = (sql: string): number | undefined =>
  Array.from(sql.matchAll(SEMICOLON_OR_TEXT)).findLast(([token]) => token === ';')?.index;

/** The refusals that can be about the brackets around a statement and not the statement. */
const SHAPE_REASONS: ReadonlySet<unknown> = new Set([
  'invalid_sql',
  'sql_parse_error',
  'multi_statement',
  'non_select_statement',
]);

const reasonOf = (error: unknown): unknown =>
  error instanceof McpError ? error.data?.reason : undefined;

const BRACKET_OR_TEXT = outsideQuotes(/[()]/);

/**
 * Whether a bracket closes that the statement never opened. It would close the wrapper's, and make
 * one SELECT out of two halves that are none.
 */
function closesWrapper(sql: string): boolean {
  let depth = 0;
  for (const [token] of sql.matchAll(BRACKET_OR_TEXT)) {
    if (token === '(') depth++;
    else if (token === ')' && --depth < 0) return true;
  }
  return false;
}

/** The words that start a statement in DuckDB. */
const STATEMENT_WORDS: ReadonlySet<string> = new Set(
  'ALTER ANALYZE ATTACH BEGIN CALL CHECKPOINT COMMENT COMMIT COPY CREATE DEALLOCATE DELETE DESC DESCRIBE DETACH DROP END EXECUTE EXPLAIN EXPORT FORCE FROM IMPORT INSERT INSTALL LOAD MERGE PIVOT PIVOT_WIDER PRAGMA PREPARE REINDEX RESET ROLLBACK SELECT SET SHOW START SUMMARIZE TABLE TRUNCATE UNPIVOT UPDATE USE VACUUM VALUES WITH'.split(
    ' ',
  ),
);
/** The ones that start a read. */
const READ_WORDS: ReadonlySet<string> = new Set(['FROM', 'SELECT', 'TABLE', 'VALUES', 'WITH']);

const TEXT_OR_PARAMETER = outsideQuotes(/\?|\$\w+/);
const COMMENTS = new RegExp(COMMENT.source, 'g');

/**
 * The gate says "not a SELECT" of all it can't parse. This says what is wrong where that isn't it.
 * `undefined` for a statement of another kind.
 */
function notSelectError(sql: string, options: ErrorOptions): McpError | undefined {
  const tokens = Array.from(sql.matchAll(TEXT_OR_PARAMETER), ([token]) => token);
  const code = sql.replace(COMMENTS, ' ').trim();
  const invalid = (message: string, reason: string, hint: string, literals: string[] = []) =>
    validationError(message, { reason, recovery: { hint } }, { ...options, literals });
  if (/^[;\s]*$/.test(code)) {
    return invalid(
      'The SQL has no statement in it.',
      'sql_parse_error',
      'Send one SELECT over a stored table.',
    );
  }
  const word = /^\(*\s*([^\s(;]+)/.exec(code)?.[1] ?? '';
  if (!STATEMENT_WORDS.has(word.toUpperCase())) {
    return invalid(
      `The SQL could not be parsed: no statement starts with "${word}".`,
      'sql_parse_error',
      'Start with SELECT, WITH, or FROM.',
      [word],
    );
  }
  const hasParameter = tokens.some((token) => token === '?' || token.startsWith('$'));
  return READ_WORDS.has(word.toUpperCase()) && hasParameter
    ? invalid(
        'The SELECT has a parameter, such as ? or $1, and this tool takes no values for one.',
        'invalid_sql',
        'Write the value itself into the SQL.',
      )
    : undefined;
}

/** How the framework's hints name a describe tool, since it can't know what a server calls it. */
const GENERIC_DESCRIBE_TOOL = "this server's dataframe-describe tool";

/** What `query()` puts before a statement, to page it. */
const WRAPPER = 'SELECT * FROM (';
/** DuckDB quotes the line at fault. The wrapper isn't the caller's. */
const QUOTED_WRAPPER = /^(LINE 1: )SELECT \* FROM \(/m;
/** Below that line, DuckDB points at the fault. It lines up only in a fixed-width font. */
const CARETS = /\n *\^+ *(?=\n|$)/g;

/** The gate's error in this server's words. A missing table takes the hint in the tool's contract. */
function toCallerError(error: unknown, sql: string): unknown {
  if (!(error instanceof McpError)) return error;
  // `binderMessage` is the message again, wrapper and all.
  const { binderMessage: _, recovery, ...data } = error.data ?? {};
  const options = { cause: error, ...(error.literals && { literals: error.literals }) };
  if (data.reason === 'non_select_statement') {
    const clearer = notSelectError(sql, options);
    if (clearer) return clearer;
  }
  if (data.reason === 'missing_table') {
    return notFound(`No table named "${data.tableName}" is stored.`, data, options);
  }
  const hint = (recovery as { hint?: unknown } | undefined)?.hint;
  if (typeof hint !== 'string') return error;
  return new McpError(
    error.code,
    error.message.replace(QUOTED_WRAPPER, '$1').replace(CARETS, ''),
    {
      ...data,
      recovery: { hint: hint.replaceAll(GENERIC_DESCRIBE_TOOL, 'usgrid_dataframe_describe') },
    },
    options,
  );
}

/* ── The bridge ─────────────────────────────────────────────────────── */

export class CanvasBridge {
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
    if (!all.some(({ series }) => series.segments.some(({ rows }) => rows.length > 0))) {
      return notStored('no rows were read.');
    }
    try {
      const canvas = await this.#canvas.acquireShared(ctx, this.#onReplace(ctx));
      await this.#dropExpired(ctx, canvas);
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
      // DuckDB is an optional package, and the desktop bundle ships without it.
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
    return (await this.#records(ctx))
      .map(({ record }) => record)
      .filter((record) => wanted === undefined || record.name === wanted)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((record) => ({
        ...record,
        sourceTool: SOURCE_TOOLS[record.kind],
        columns: TABLE_COLUMNS[record.kind],
      }));
  }

  /**
   * One page of a SELECT over the stored tables.
   *
   * @throws {McpError} The SQL gate's own reason; `missing_table` when nothing is stored; a
   * `Timeout` with reason `query_timeout` past the call budget.
   */
  async query(ctx: Context, sql: string, { limit, offset }: PageRequest): Promise<QueryPage> {
    const canvas = await this.#liveCanvas(ctx);
    if (!canvas) throw notFound('No table is stored.', { reason: 'missing_table' });
    const { signal } = createCallScope(ctx);
    const run = (statement: string, rowLimit: number) =>
      canvas.query(statement, { rowLimit, signal, denySystemCatalogs: true });
    // The line break ends a closing `--` comment before the bracket. `LIMIT` asks for one row more
    // than `rowLimit` keeps, and `truncated` says whether that row exists.
    const page = async (statement: string): Promise<QueryPage> => {
      const { columns, rows, truncated } = await run(
        `${WRAPPER}${statement}\n) LIMIT ${limit + 1} OFFSET ${offset}`,
        limit,
      );
      return { columns, rows, hasMore: truncated === true };
    };
    try {
      // The gate then refuses the statement as it was sent, in words about it.
      if (closesWrapper(sql)) await run(sql, 1);
      return await page(withoutFinalSemicolon(sql)).catch(async (error: unknown) => {
        if (!SHAPE_REASONS.has(reasonOf(error))) throw error;
        // Asked about the statement alone, the gate names the real fault, in the caller's words.
        await run(sql, 1);
        // It passed, so the brackets were at fault: a comment follows the final semicolon.
        const end = finalSemicolon(sql);
        if (end === undefined) throw error;
        return page(sql.slice(0, end));
      });
    } catch (error) {
      ctx.signal.throwIfAborted();
      if (!signal.aborted) throw toCallerError(error, sql);
      throw timeout(
        `The query was stopped after ${CALL_BUDGET_MS / 1000} seconds.`,
        { reason: 'query_timeout' },
        { cause: error },
      );
    }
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
    for (const { key, record } of await this.#records(ctx)) {
      if (Date.parse(record.expiresAt) > now) continue;
      await ctx.state.delete(key);
      // A call beside this one can be dropping it too. The canvas's own timer takes what is left.
      await canvas.drop(record.name).catch((error: unknown) => {
        ctx.log.warning('Expired table not dropped', { name: record.name, error: String(error) });
      });
    }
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
