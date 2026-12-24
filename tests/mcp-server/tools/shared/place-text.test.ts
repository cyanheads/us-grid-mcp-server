/**
 * @fileoverview The length of a place name, checked in every tool that takes one.
 * @module tests/mcp-server/tools/shared/place-text
 */

import { describe, expect, it } from 'vitest';
import { findLocationsTool } from '@/mcp-server/tools/definitions/find-locations.tool.js';
import { findPriceSpikesTool } from '@/mcp-server/tools/definitions/find-price-spikes.tool.js';
import { getConditionsTool } from '@/mcp-server/tools/definitions/get-conditions.tool.js';
import { getGenerationTool } from '@/mcp-server/tools/definitions/get-generation.tool.js';
import { getLoadTool } from '@/mcp-server/tools/definitions/get-load.tool.js';
import { getPricesTool } from '@/mcp-server/tools/definitions/get-prices.tool.js';

const INPUTS = [
  [findLocationsTool.name, (text: string) => findLocationsTool.input.safeParse({ query: text })],
  [
    findPriceSpikesTool.name,
    (text: string) => findPriceSpikesTool.input.safeParse({ where: ['Houston', text] }),
  ],
  [
    getConditionsTool.name,
    (text: string) => getConditionsTool.input.safeParse({ regions: ['Houston', text] }),
  ],
  [
    getGenerationTool.name,
    (text: string) => getGenerationTool.input.safeParse({ regions: ['Houston', text] }),
  ],
  [getLoadTool.name, (text: string) => getLoadTool.input.safeParse({ regions: ['Houston', text] })],
  [
    getPricesTool.name,
    (text: string) => getPricesTool.input.safeParse({ locations: ['Houston', text] }),
  ],
] as const;

describe('a place name', () => {
  it.each(INPUTS)('has 200 characters at most in %s', (_, read) => {
    expect(read('a'.repeat(200)).success).toBe(true);
    const refused = read('a'.repeat(201));
    expect(refused.success).toBe(false);
    expect(refused.error?.issues).toMatchObject([{ code: 'too_big', maximum: 200 }]);
  });
});
