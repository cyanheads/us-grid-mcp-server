/**
 * @fileoverview Runs one SELECT over the tables that `stage: true` stored, a page at a time. The
 * framework's SQL gate refuses everything that isn't a read of those tables, and the bridge what is
 * past the limits of one call.
 * @module mcp-server/tools/definitions/dataframe-query
 */

import { tool, z } from '@cyanheads/mcp-ts-core';
import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import { markdown } from '@cyanheads/mcp-ts-core/utils';
import { toCell } from '@/mcp-server/tools/shared/render.js';
import { clampLimit, dataEnrichment } from '@/mcp-server/tools/shared/schemas.js';
import { getCanvasBridge } from '@/services/canvas-bridge/canvas-bridge.js';

/** The framework serves no more rows than this from one query. */
const QUERY_LIMIT_CAP = 10_000;
const MOST_SQL_CHARACTERS = 10_000;

/** One line of a Markdown table cell. NULL is written out, so it can't be read as empty text. */
function valueCell(value: unknown): string {
  if (value === null || value === undefined) return 'NULL';
  return toCell(typeof value === 'object' ? JSON.stringify(value) : String(value));
}

export const dataframeQueryTool = tool('usgrid_dataframe_query', {
  description:
    'Run one SELECT in DuckDB SQL over tables stored by usgrid_get_prices, usgrid_get_load, and usgrid_get_generation when called with stage set to true. Joins between tables, aggregates, window functions, and CTEs work. Add ORDER BY when paging, or rows can repeat or go missing between pages. Read the column names with usgrid_dataframe_describe first. Writes, files, and system catalogs are refused.',
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  enrichment: dataEnrichment,

  errors: [
    {
      reason: 'canvas_unavailable',
      code: JsonRpcErrorCode.ServiceUnavailable,
      when: 'Staged tables are turned off on this server.',
      retryable: false,
      recovery:
        'Staged tables are not available on this server. Call usgrid_get_prices, usgrid_get_load, or usgrid_get_generation without stage and page with offset.',
    },
    {
      reason: 'missing_table',
      code: JsonRpcErrorCode.NotFound,
      when: 'The SQL names a table that is not stored.',
      recovery:
        'The table expired, gave way to newer ones, or was never staged. Repeat the usgrid_get_prices, usgrid_get_load, or usgrid_get_generation call with stage set to true.',
      thrownBy: 'service',
    },
    {
      reason: 'invalid_sql',
      code: JsonRpcErrorCode.ValidationError,
      when: 'The SELECT has a syntax error, names a column or function that does not exist, nests more than about 130 calls, or groups in more than 64 ways.',
      recovery:
        'Correct what the message names. usgrid_dataframe_describe lists the columns of a table.',
      thrownBy: 'service',
    },
    {
      reason: 'sql_parse_error',
      code: JsonRpcErrorCode.ValidationError,
      when: 'The SQL cannot be parsed.',
      recovery: 'Fix the syntax the message names and send one SELECT.',
      thrownBy: 'service',
    },
    {
      reason: 'sql_execution_error',
      code: JsonRpcErrorCode.ValidationError,
      when: 'The SELECT failed on a value it read, such as a cast that does not fit.',
      recovery: 'Use TRY_CAST for the failing cast, or filter out the rows the message names.',
      thrownBy: 'service',
    },
    {
      reason: 'non_select_statement',
      code: JsonRpcErrorCode.ValidationError,
      when: 'The SQL is not a SELECT.',
      recovery: 'Rewrite it as one SELECT over the stored tables, which cannot be changed.',
      thrownBy: 'service',
    },
    {
      reason: 'multi_statement',
      code: JsonRpcErrorCode.ValidationError,
      when: 'The SQL holds more than one statement.',
      recovery: 'Send one SELECT in each call, or join them with a CTE.',
      thrownBy: 'service',
    },
    {
      reason: 'denied_function',
      code: JsonRpcErrorCode.ValidationError,
      when: 'The SQL calls a function that reads files, settings, or SQL text, waits, or makes a long value or many rows from a count.',
      recovery:
        'Remove the function the message names. Joins, aggregates, window functions, and date and text functions over the stored tables work.',
      thrownBy: 'service',
    },
    {
      reason: 'denied_function_in_plan',
      code: JsonRpcErrorCode.ValidationError,
      when: 'The query plan reaches a function that reads files or outside data.',
      recovery: 'Remove the function the message names and read only the stored tables.',
      thrownBy: 'service',
    },
    {
      reason: 'sql_read_only',
      code: JsonRpcErrorCode.ValidationError,
      when: 'The SQL names a file as a table, or tries to write.',
      recovery:
        'Read only the stored tables. Pass the name from dataset to usgrid_dataframe_describe to check its columns.',
      thrownBy: 'service',
    },
    {
      reason: 'system_catalog_access',
      code: JsonRpcErrorCode.ValidationError,
      when: 'The SQL names a system catalog, such as information_schema, or uses its name as an alias.',
      recovery:
        'Use usgrid_dataframe_describe for table and column names, and rename such an alias.',
      thrownBy: 'service',
    },
    {
      reason: 'plan_operator_not_allowed',
      code: JsonRpcErrorCode.ValidationError,
      when: 'The query plan uses an operation outside the read-only set.',
      recovery:
        'Write one SELECT over the stored tables. Joins, aggregates, window functions, and CTEs work.',
      thrownBy: 'service',
    },
    {
      reason: 'result_too_large',
      code: JsonRpcErrorCode.ValidationError,
      when: 'The page holds more than 8 MB, the SELECT returns more than 500 columns, or its functions could build a text of more than 100,000 characters in one row.',
      recovery:
        'Send a lower limit and page with offset, select fewer columns, or lengthen texts less.',
      thrownBy: 'service',
    },
    {
      reason: 'sql_busy',
      code: JsonRpcErrorCode.ServiceUnavailable,
      when: 'Two other queries are running, and this one got no turn within 15 seconds or found eight waiting.',
      retryable: true,
      recovery: 'Wait a few seconds, then send the same query again.',
      thrownBy: 'service',
    },
    {
      reason: 'query_out_of_memory',
      code: JsonRpcErrorCode.DatabaseError,
      when: 'The query ran out of memory. Concurrent queries share the same memory.',
      recovery:
        'Wait for other queries to finish and retry, or filter rows before joining or aggregating and select fewer columns.',
      thrownBy: 'service',
    },
    {
      reason: 'query_timeout',
      code: JsonRpcErrorCode.Timeout,
      when: 'The query ran past the time one call has.',
      retryable: false,
      recovery:
        'Filter earlier, or join on interval_start plus location_id or region_id, so fewer rows are combined.',
      thrownBy: 'service',
    },
  ],

  input: z.object({
    sql: z
      .string()
      .min(1)
      .max(MOST_SQL_CHARACTERS)
      .describe(
        "One SELECT. Tables are the df_ names returned in dataset. For the hourly gap between real-time and day-ahead prices, stage them with interval \"hourly\" and join the table to itself on location_id and interval_start, with market_type 'real_time' on one side and 'day_ahead' on the other. The query runs in UTC. For the last six hours use WHERE interval_start > now() - INTERVAL 6 HOUR.",
      ),
    limit: z
      .number()
      .int()
      .min(1)
      .default(100)
      .describe('Rows to return. A value over 10,000 is served as 10,000.'),
    offset: z
      .number()
      .int()
      .min(0)
      .default(0)
      .describe('Rows to skip. Send the next_offset of the page before.'),
  }),

  output: z.object({
    columns: z.array(z.string()).describe('Column names in the order selected.'),
    rows: z
      .array(z.record(z.string(), z.unknown()))
      .describe(
        'Rows, keyed by column. TIMESTAMP columns are in UTC; columns with local in their name are on the local clock. COUNT and sums of whole numbers come as text; wrap them in CAST(... AS DOUBLE) for numbers.',
      ),
    next_offset: z
      .number()
      .int()
      .optional()
      .describe('Offset of the next page. Absent on the last page.'),
  }),

  async handler({ limit: requested, offset, sql }, ctx) {
    const bridge = getCanvasBridge();
    if (!bridge.isAvailable) throw ctx.fail('canvas_unavailable', 'Staged tables are turned off.');
    const { limit, notice: clamped } = clampLimit(requested, QUERY_LIMIT_CAP);
    const { columns, hasMore, rows } = await bridge.query(ctx, sql, { limit, offset });

    if (hasMore) {
      const more = `More rows start at offset ${offset + limit}. Keep the same sql, with an ORDER BY so that pages line up.`;
      ctx.enrich.truncated({
        shown: rows.length,
        cap: limit,
        guidance: clamped ? `${clamped} ${more}` : more,
      });
    } else if (rows.length === 0) {
      ctx.enrich.notice(
        offset > 0
          ? `There are no rows at offset ${offset}. The result ends before it.`
          : 'No rows matched. Check the WHERE values against the table: usgrid_dataframe_describe shows its columns and the request behind it.',
      );
    }
    return { columns, rows, ...(hasMore && { next_offset: offset + limit }) };
  },

  format: ({ columns, next_offset, rows }) => {
    const text = markdown();
    if (rows.length === 0) text.text(`No rows. Columns: ${columns.map(toCell).join(', ')}\n\n`);
    // `columns` gives the order. Any key it lacks still gets a column, so no value goes unshown.
    const names = [...new Set([...columns, ...rows.flatMap(Object.keys)])];
    text.table(
      names.map(toCell),
      rows.map((row) => names.map((name) => valueCell(row[name]))),
    );
    if (next_offset !== undefined) text.text(`**Next offset:** ${next_offset}`);
    return [{ type: 'text', text: text.build() }];
  },
});
