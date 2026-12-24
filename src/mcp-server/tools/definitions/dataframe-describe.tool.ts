/**
 * @fileoverview Describes the tables that `stage: true` stored: what each holds, its columns with
 * their units, and when it goes.
 * @module mcp-server/tools/definitions/dataframe-describe
 */

import { tool, z } from '@cyanheads/mcp-ts-core';
import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import { escapeMarkdownInline, markdown } from '@cyanheads/mcp-ts-core/utils';
import { blankAsUnset } from '@/mcp-server/tools/shared/schemas.js';
import { getCanvasBridge } from '@/services/canvas-bridge/canvas-bridge.js';

export const dataframeDescribeTool = tool('usgrid_dataframe_describe', {
  description:
    'Describe the tables that usgrid_get_prices, usgrid_get_load, and usgrid_get_generation store when called with stage set to true: columns with types and units, row count, the request behind each table, and when it expires. Read the columns here before writing SQL for usgrid_dataframe_query.',
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },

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
      reason: 'listing_unavailable',
      code: JsonRpcErrorCode.Forbidden,
      when: 'No name was given over HTTP without sign-in, where callers share one table store.',
      recovery:
        'Pass the exact df_XXXXX_XXXXX name returned in the dataset field of the tool that staged the table.',
    },
    {
      reason: 'missing_table',
      code: JsonRpcErrorCode.NotFound,
      when: 'No stored table has this name.',
      recovery:
        'The table expired, gave way to newer ones, or was never staged. Repeat the usgrid_get_prices, usgrid_get_load, or usgrid_get_generation call with stage set to true.',
    },
  ],

  input: z.object({
    name: blankAsUnset(z.string().optional()).describe(
      'Table to describe, such as df_AB12C_3DE4F. Omit it to list every table. A server that answers over HTTP without sign-in lists none and needs the name.',
    ),
  }),

  output: z.object({
    dataframes: z
      .array(
        z
          .object({
            name: z.string().describe('Table name to use in SQL.'),
            source_tool: z.string().describe('Tool that read the rows.'),
            query_params: z
              .record(z.string(), z.unknown())
              .describe('Input that tool was called with.'),
            created_at: z.string().describe('When the table was stored, in UTC.'),
            expires_at: z
              .string()
              .describe(
                'When the table is removed, in UTC, or sooner when newer tables fill the store. Using it does not extend this.',
              ),
            row_count: z.number().int().describe('Rows stored.'),
            partial: z
              .boolean()
              .describe(
                'True when some of the time asked for is missing from the table. The gaps in the result that staged it say what and why.',
              ),
            columns: z
              .array(
                z
                  .object({
                    name: z.string().describe('Column name.'),
                    type: z.string().describe('DuckDB type.'),
                    unit: z
                      .string()
                      .optional()
                      .describe('Unit of the values, or the clock of a time column.'),
                  })
                  .describe('One column.'),
              )
              .describe('Columns in order. A value the source did not publish is NULL.'),
          })
          .describe('One stored table.'),
      )
      .describe('Stored tables, newest first. Empty when none are stored.'),
  }),

  async handler({ name }, ctx) {
    const bridge = getCanvasBridge();
    if (!bridge.isAvailable) throw ctx.fail('canvas_unavailable', 'Staged tables are turned off.');
    if (name === undefined && !bridge.canList) {
      throw ctx.fail(
        'listing_unavailable',
        'Tables are not listed here, because every caller shares one table store.',
      );
    }
    const tables = await bridge.describe(ctx, name);
    if (name !== undefined && tables.length === 0) {
      throw ctx.fail('missing_table', `No table named "${name}" is stored.`, undefined, {
        literals: [name],
      });
    }
    return {
      dataframes: tables.map((table) => ({
        name: table.name,
        source_tool: table.sourceTool,
        query_params: table.queryParams,
        created_at: table.createdAt,
        expires_at: table.expiresAt,
        row_count: table.rowCount,
        partial: table.partial,
        columns: table.columns.map((column) => ({ ...column })),
      })),
    };
  },

  format: ({ dataframes }) => {
    const text = markdown();
    if (dataframes.length === 0) text.text('No tables are stored.');
    for (const table of dataframes) {
      text.h2(table.name);
      text.list([
        `**Source tool:** ${table.source_tool}`,
        `**Rows:** ${table.row_count}`,
        `**Partial:** ${table.partial}`,
        `**Created:** ${table.created_at}`,
        `**Expires:** ${table.expires_at}`,
        // Values to copy into another call, so they are code and carry no backslashes.
        ...Object.entries(table.query_params).map(
          ([key, value]) =>
            `**Input ${escapeMarkdownInline(key)}:** ${markdown().inlineCode(JSON.stringify(value)).build()}`,
        ),
      ]);
      text.table(
        ['Column', 'Type', 'Unit'],
        table.columns.map(({ name, type, unit }) => [name, type, unit ?? '']),
      );
    }
    return [{ type: 'text', text: text.build() }];
  },
});
