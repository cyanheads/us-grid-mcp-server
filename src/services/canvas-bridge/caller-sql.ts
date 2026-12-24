/**
 * @fileoverview Runs the SQL a caller sends, a page at a time, within what one call may take of a
 * server that others share: the functions it may call, the ways it may group, the size of its page,
 * and its turn.
 * @module services/canvas-bridge/caller-sql
 */

import { type Context, z } from '@cyanheads/mcp-ts-core';
import type { CanvasInstance, QueryResult } from '@cyanheads/mcp-ts-core/canvas';
import {
  internalError,
  serviceUnavailable,
  timeout,
  validationError,
} from '@cyanheads/mcp-ts-core/errors';
import { createPacer } from '@cyanheads/mcp-ts-core/utils';
import { CALL_BUDGET_MS, createCallScope } from '@/services/grid/call-scope.js';
import { reasonOf, toCallerError, withoutQuotedLine } from './sql-errors.js';
import { argumentsOf, functionName, isNode, type Node, writtenText } from './sql-tree.js';
import { longestText } from './text-size.js';

/** Largest page, by the names and values in it as text. The widest table's 10,000 rows are 5 MB. */
const MOST_BYTES = 8_000_000;
const MOST_COLUMNS = 500;
/** Ways to group, over the whole statement. `CUBE` of six columns has 64. */
const MOST_GROUPINGS = 64;
/** Levels in the parse tree. A call, a subquery, or an operator inside another adds three. */
const MOST_LEVELS = 400;
/** Longest text that a padding or formatting function may be told to make. */
const MOST_WIDTH = 1_000;
/** Longest text that a statement may build in one row, by the estimate of `longestText()`. */
const MOST_TEXT = 100_000;

/** Statements that run at once. Each holds one of Node's four worker threads. */
const MOST_RUNNING = 2;
const MOST_WAITING = 8;
/** Longest wait for a turn. It counts against the time of the call. */
const WAIT_MS = 15_000;

export interface PageRequest {
  limit: number;
  offset: number;
}

export interface QueryPage extends Pick<QueryResult, 'columns' | 'rows'> {
  /** Whether rows remain after this page. */
  hasMore: boolean;
}

/* ── What a statement may ask for ───────────────────────────────────── */

const CALL_THE_AGGREGATE = 'Call the aggregate itself, as in list_sum(x) or list_max(x).';
const COUNT_WITH_GROUP_BY =
  'Count with GROUP BY, and take the first ones with ORDER BY and LIMIT. In the SELECT list, histogram(x) counts each value.';

/**
 * Functions no statement may call, by what to do instead where there is something. They make a long
 * value or many rows from a count, wait, or take SQL or the name of a function as text. From what
 * `duckdb_functions()` lists in DuckDB 2.0.1.
 */
const REFUSED: ReadonlyMap<string, string | undefined> = new Map([
  ['approx_top_k', COUNT_WITH_GROUP_BY],
  ['array_resize', undefined],
  ['bitstring', undefined],
  ['bitstring_agg', undefined],
  ['combine_aggr', undefined],
  ['duckdb_format_sql', undefined],
  ['equi_width_bins', COUNT_WITH_GROUP_BY],
  ['histogram_values', COUNT_WITH_GROUP_BY],
  ['json_pretty', undefined],
  ['list_resize', undefined],
  ['repeat', 'To draw a bar, use bar(x, 0, 100, 20).'],
  ['repeat_row', undefined],
  ['variant_bytes_to_variant', undefined],

  ['array_reduce', CALL_THE_AGGREGATE],
  ['list_reduce', CALL_THE_AGGREGATE],
  ['reduce', CALL_THE_AGGREGATE],

  ['pg_sleep', undefined],
  ['sleep_ms', undefined],

  ['aggregate', CALL_THE_AGGREGATE],
  ['array_aggr', CALL_THE_AGGREGATE],
  ['array_aggregate', CALL_THE_AGGREGATE],
  ['json_execute_serialized_sql', undefined],
  ['json_serialize_plan', undefined],
  ['list_aggr', CALL_THE_AGGREGATE],
  ['list_aggregate', CALL_THE_AGGREGATE],
  ['query', 'Write the SELECT itself, as a subquery or a CTE.'],
  ['to_aggregate_state', undefined],
]);

/** Refused only in place of a table. In the SELECT list it is an aggregate. */
const REFUSED_AS_TABLE = 'histogram';
/** Allowed only in place of a table. */
const SERIES: ReadonlySet<string> = new Set(['generate_series', 'range']);

/** Functions whose second argument is the length of the text they make. */
const PADDING: ReadonlySet<string> = new Set(['lpad', 'rpad']);
/** Functions whose first argument is a pattern, by where that says how wide a value is. */
const WIDTHS: ReadonlyMap<string, RegExp> = new Map([
  ['format', /\{([^}]*)/g],
  ['printf', /%([^a-z%]*)/gi],
]);

function deniedFunction(message: string, hint: string | undefined) {
  return validationError(message, {
    reason: 'denied_function',
    ...(hint !== undefined && { recovery: { hint } }),
  });
}

/** @throws {McpError} `denied_function` for a call no statement may make. */
function checkCall(node: Node, isTable: boolean): void {
  const name = functionName(node);
  if (name === undefined) return;
  if (REFUSED.has(name)) {
    throw deniedFunction(`${name}() is not available here.`, REFUSED.get(name));
  }
  if (isTable && name === REFUSED_AS_TABLE) {
    throw deniedFunction(
      `${name}() is not available here in place of a table.`,
      COUNT_WITH_GROUP_BY,
    );
  }
  if (!isTable && SERIES.has(name)) {
    throw deniedFunction(
      `${name}() works here only in place of a table.`,
      `Move it there, as in SELECT i FROM ${name}(0, 24) AS t(i).`,
    );
  }
  if (PADDING.has(name)) {
    const length = writtenText(argumentsOf(node)[1]);
    if (length === undefined || !(Number(length) <= MOST_WIDTH)) {
      throw deniedFunction(
        `${name}() takes only a length written as a number, up to 1,000.`,
        `Write the length out, as in ${name}(x, 2, '0').`,
      );
    }
  }
  const widths = WIDTHS.get(name);
  if (widths) {
    const pattern = writtenText(argumentsOf(node)[0]);
    const isTooWide = ([, spec = '']: RegExpExecArray): boolean =>
      /[*{]/.test(spec) || Array.from(spec.matchAll(/\d+/g), Number).some((n) => n > MOST_WIDTH);
    if (pattern === undefined || Array.from(pattern.matchAll(widths)).some(isTooWide)) {
      throw deniedFunction(
        `${name}() takes only a pattern written out as one text, with widths up to 1,000.`,
        "Write the pattern out, or use round(x, 2) and concat(x, ' MW').",
      );
    }
  }
}

/** Every object in a parse tree, and whether it is the function that stands in place of a table. */
function* nodesOf(tree: unknown): Generator<{ isTable: boolean; level: number; node: Node }> {
  const waiting = [{ isTable: false, level: 0, value: tree }];
  for (let next = waiting.pop(); next; next = waiting.pop()) {
    const { isTable, level, value } = next;
    if (!isNode(value)) continue;
    yield { isTable, level, node: value };
    for (const [key, child] of Object.entries(value)) {
      waiting.push({
        isTable: value.type === 'TABLE_FUNCTION' && key === 'function',
        level: level + 1,
        value: child,
      });
    }
  }
}

/**
 * @throws {McpError} `denied_function`; `invalid_sql` for more groupings or levels than there may
 * be; `result_too_large` for a longer text.
 */
function checkStatement(statement: unknown): void {
  let groupings = 0;
  for (const { isTable, level, node } of nodesOf(statement)) {
    if (level > MOST_LEVELS) {
      throw validationError('The statement nests its calls or subqueries too deep.', {
        reason: 'invalid_sql',
        recovery: { hint: 'Split it into CTEs, which may read each other in turn.' },
      });
    }
    checkCall(node, isTable);
    if (Array.isArray(node.group_sets)) groupings += node.group_sets.length;
  }
  if (groupings > MOST_GROUPINGS) {
    throw validationError(
      `The statement groups in ${groupings.toLocaleString('en-US')} ways, and ${MOST_GROUPINGS} is the most.`,
      {
        reason: 'invalid_sql',
        recovery: { hint: 'Name the groupings you need with GROUPING SETS in place of CUBE.' },
      },
    );
  }
  const text = longestText(statement);
  if (text > MOST_TEXT) {
    throw tooLarge(
      `The statement could build a text of ${Math.round(text).toLocaleString('en-US')} characters in one row, by an estimate from its functions, and ${MOST_TEXT.toLocaleString('en-US')} is the most.`,
      'Put fewer calls that lengthen a text inside each other, and use CASE in place of a chain of replace().',
    );
  }
}

/* ── Pages ──────────────────────────────────────────────────────────── */

type Run = (statement: string, rowLimit: number) => Promise<QueryResult>;

const quoted = (text: string) => `'${text.replaceAll("'", "''")}'`;

/** What `json_serialize_sql` makes of a text: no statements when it isn't all SELECT. */
const parsedSchema = z.object({ statements: z.array(z.unknown()).default([]) });

/** Names as DuckDB tells two of one name apart: `price` and `price_1`. */
function distinctNames(columns: readonly string[]): string[] {
  const taken = new Set<string>();
  return columns.map((column) => {
    let name = column;
    for (let count = 1; taken.has(name); count++) name = `${column}_${count}`;
    taken.add(name);
    return name;
  });
}

/**
 * A page and, with each row, the bytes up to its end. Past the most a page may hold, every value is
 * NULL. The caller's SQL goes in as a text, whatever it ends with, and its columns are numbered.
 */
function pageSql(sql: string, { limit, offset }: PageRequest, columns: readonly string[]): string {
  const numbered = columns.map((_, index) => `c${index}`);
  const namesBytes = columns.reduce((sum, name) => sum + Buffer.byteLength(name), 0);
  const lengths = numbered.map((name) => `strlen(${name}::VARCHAR)`);
  const values = numbered.map((name) => `CASE WHEN bytes <= ${MOST_BYTES} THEN ${name} END`);
  // One row more than `rowLimit` keeps, so that `truncated` says whether it exists.
  return `SELECT ${values.map((value, index) => `${value} AS c${index}`)}, bytes FROM (
    SELECT *, sum(${namesBytes} + coalesce(list_sum([${lengths}]), 0)) OVER (ROWS UNBOUNDED PRECEDING) AS bytes
    FROM (SELECT * FROM query(${quoted(sql)}) AS q(${numbered}) LIMIT ${limit + 1} OFFSET ${offset})
  )`;
}

const megabytes = (bytes: number) =>
  `${(bytes / 1_000_000).toLocaleString('en-US', { maximumFractionDigits: 1 })} MB`;

const tooLarge = (message: string, hint: string) =>
  validationError(message, { reason: 'result_too_large', recovery: { hint } });

/** @throws {McpError} `result_too_large`, with how many of the rows fit. */
function checkSize(totals: readonly number[]): void {
  const [first = 0] = totals;
  const last = totals.at(-1) ?? 0;
  if (last <= MOST_BYTES) return;
  const fitting = totals.filter((total) => total <= MOST_BYTES).length;
  const most = `and one call returns at most ${megabytes(MOST_BYTES)}.`;
  throw fitting === 0
    ? tooLarge(
        `The first row of this page holds ${megabytes(first)}, ${most}`,
        'Select fewer columns, or shorten long values, as in left(column, 200).',
      )
    : tooLarge(
        `These ${totals.length.toLocaleString('en-US')} rows hold ${megabytes(last)}, ${most}`,
        `Send limit ${fitting} or lower, or select fewer columns.`,
      );
}

async function readPage(run: Run, sql: string, page: PageRequest): Promise<QueryPage> {
  // DuckDB reads a statement up to the first one.
  if (sql.includes('\0')) {
    throw validationError('The SQL has a NUL character in it.', {
      reason: 'sql_parse_error',
      recovery: { hint: 'Remove that character, then send the SELECT again.' },
    });
  }
  // Only parses, so that nothing of the statement runs before its calls are known.
  const parsed = await run(`SELECT json_serialize_sql(${quoted(sql)}) AS tree`, 1);
  const { statements } = parsedSchema.parse(JSON.parse(String(parsed.rows[0]?.tree)));
  if (statements.length !== 1) {
    // The gate refuses it before it runs, and says why.
    await run(sql, 1);
    throw internalError('The SQL gate passed a text that does not parse as one SELECT.');
  }
  checkStatement(statements);

  // The gate reads the caller's own text here, so its errors quote that.
  const described = await run(`DESCRIBE ${sql}`, MOST_COLUMNS);
  if (described.truncated) {
    throw tooLarge(
      `The SELECT returns more than ${MOST_COLUMNS} columns, the most one call returns.`,
      'Name the columns you need in place of *.',
    );
  }
  const columns = distinctNames(described.rows.map(({ column_name }) => String(column_name)));
  // A row is an object, where setting this name sets no field.
  if (columns.includes('__proto__')) {
    throw validationError('A column of the result cannot be named "__proto__".', {
      reason: 'invalid_sql',
      recovery: { hint: 'Give the column another name with AS.' },
    });
  }

  const result = await run(pageSql(sql, page, columns), page.limit).catch((error: unknown) => {
    throw withoutQuotedLine(error);
  });
  checkSize(result.rows.map(({ bytes }) => Number(bytes)));
  return {
    columns,
    rows: result.rows.map((row) =>
      Object.fromEntries(columns.map((name, index) => [name, row[`c${index}`]])),
    ),
    hasMore: result.truncated === true,
  };
}

/* ── Turns ──────────────────────────────────────────────────────────── */

/** Settles as `promise` does, or rejects with the reason of `signal` once that fires. */
async function untilAborted<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  const { promise: aborted, reject } = Promise.withResolvers<never>();
  const stop = () => reject(signal.reason);
  signal.addEventListener('abort', stop, { once: true });
  try {
    return await Promise.race([promise, aborted]);
  } finally {
    signal.removeEventListener('abort', stop);
  }
}

/** Runs the statements of every caller, on any canvas. */
export class CallerSql {
  readonly #turns = createPacer({
    name: 'caller-sql',
    maxConcurrent: MOST_RUNNING,
    maxQueueDepth: MOST_WAITING,
  });

  /**
   * One page of a SELECT. The caller has an answer when the call's time is up, and the statement
   * keeps its turn until the engine is done with it.
   *
   * @throws {McpError} The SQL gate's own reason; `denied_function`; `result_too_large`; `sql_busy`
   * without a turn; a `Timeout` with reason `query_timeout` past the call budget.
   */
  async read(
    ctx: Context,
    canvas: CanvasInstance,
    sql: string,
    page: PageRequest,
  ): Promise<QueryPage> {
    const { signal } = createCallScope(ctx);
    const run: Run = (statement, rowLimit) =>
      canvas.query(statement, { rowLimit, signal, denySystemCatalogs: true });
    const reading = this.#turns.run(() => readPage(run, sql, page), {
      maxWaitMs: WAIT_MS,
      signal,
    });
    try {
      return await untilAborted(reading, signal);
    } catch (error) {
      ctx.signal.throwIfAborted();
      if (signal.aborted) {
        throw timeout(
          `The query was stopped after ${CALL_BUDGET_MS / 1000} seconds.`,
          { reason: 'query_timeout' },
          { cause: error },
        );
      }
      if (reasonOf(error) === 'pacer_shed') {
        throw serviceUnavailable(
          'This server is running as many queries as it can.',
          { reason: 'sql_busy' },
          { cause: error },
        );
      }
      throw toCallerError(error, sql);
    }
  }
}
