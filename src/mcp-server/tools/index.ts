/**
 * @fileoverview Every tool this server registers, in the order `tools/list` returns them.
 * @module mcp-server/tools/index
 */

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

export const allTools = [
  getConditionsTool,
  getPricesTool,
  findPriceSpikesTool,
  getLoadTool,
  getGenerationTool,
  findLocationsTool,
  listReferenceTool,
  dataframeDescribeTool,
  dataframeQueryTool,
  dataframeDropTool,
];
