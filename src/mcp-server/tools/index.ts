/**
 * @fileoverview Every tool this server registers, in the order `tools/list` returns them. The three
 * that read staged tables are listed only where tables can be stored.
 * @module mcp-server/tools/index
 */

import { disabledTool } from '@cyanheads/mcp-ts-core';
import { isStagingEnabled } from '@/config/server-config.js';
import { dataframeDescribeTool } from './definitions/dataframe-describe.tool.js';
import { dataframeDropTool } from './definitions/dataframe-drop.tool.js';
import { dataframeQueryTool } from './definitions/dataframe-query.tool.js';
import { findLocationsTool } from './definitions/find-locations.tool.js';
import { findPriceSpikesTool } from './definitions/find-price-spikes.tool.js';
import { getConditionsTool } from './definitions/get-conditions.tool.js';
import { getGenerationTool } from './definitions/get-generation.tool.js';
import { getLoadTool } from './definitions/get-load.tool.js';
import { getPricesTool } from './definitions/get-prices.tool.js';
import { listReferenceTool } from './definitions/list-reference.tool.js';

const NO_STAGING = {
  reason: 'Staged tables are turned off, so there is nothing for it to read.',
  hint: 'CANVAS_PROVIDER_TYPE=duckdb',
};
const hasStaging = isStagingEnabled();

export const allTools = [
  getConditionsTool,
  getPricesTool,
  findPriceSpikesTool,
  getLoadTool,
  getGenerationTool,
  findLocationsTool,
  listReferenceTool,
  hasStaging ? dataframeDescribeTool : disabledTool(dataframeDescribeTool, NO_STAGING),
  hasStaging ? dataframeQueryTool : disabledTool(dataframeQueryTool, NO_STAGING),
  hasStaging ? dataframeDropTool : disabledTool(dataframeDropTool, NO_STAGING),
];
