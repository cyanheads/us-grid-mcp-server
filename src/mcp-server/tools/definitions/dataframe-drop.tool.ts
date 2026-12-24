/**
 * @fileoverview Removes a table that `stage: true` stored, before it expires. Registered only when
 * `USGRID_DATAFRAME_DROP_ENABLED` is true.
 * @module mcp-server/tools/definitions/dataframe-drop
 */

import { disabledTool, tool, z } from '@cyanheads/mcp-ts-core';
import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import { escapeMarkdownInline } from '@cyanheads/mcp-ts-core/utils';
import { isDataframeDropEnabled } from '@/config/server-config.js';
import { getCanvasBridge } from '@/services/canvas-bridge/canvas-bridge.js';

const definition = tool('usgrid_dataframe_drop', {
  description:
    'Remove one table that usgrid_get_prices, usgrid_get_load, or usgrid_get_generation stored with stage set to true. Tables also go by themselves when they expire. The source data is not affected, and the same call stores it again.',
  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },

  errors: [
    {
      reason: 'canvas_unavailable',
      code: JsonRpcErrorCode.ServiceUnavailable,
      when: 'Staged tables are turned off on this server.',
      retryable: false,
      recovery:
        'Staged tables are not available on this server. Call usgrid_get_prices, usgrid_get_load, or usgrid_get_generation without stage and page with offset.',
    },
  ],

  input: z.object({
    name: z.string().min(1).describe('Table to remove, such as df_AB12C_3DE4F.'),
  }),

  output: z.object({
    name: z.string().describe('The name as sent.'),
    dropped: z.boolean().describe('True when the table was there and is now gone.'),
  }),

  async handler({ name }, ctx) {
    const bridge = getCanvasBridge();
    if (!bridge.isAvailable) throw ctx.fail('canvas_unavailable', 'Staged tables are turned off.');
    return { name, dropped: await bridge.drop(ctx, name) };
  },

  format: ({ dropped, name }) => [
    {
      type: 'text',
      text: `**${escapeMarkdownInline(name)}:** ${dropped ? 'dropped' : 'not dropped, because no table has this name'}`,
    },
  ],
});

export const dataframeDropTool = isDataframeDropEnabled()
  ? definition
  : disabledTool(definition, {
      reason: 'Removing staged tables is turned off. They expire by themselves.',
      hint: 'USGRID_DATAFRAME_DROP_ENABLED=true',
    });
