/**
 * @fileoverview A window that is none is refused by every tool that takes one, whether or not the
 * places beside it could be read.
 * @module tests/mcp-server/tools/definitions/windows
 */

import { describe, expect, it } from 'vitest';
import { findPriceSpikesTool } from '@/mcp-server/tools/definitions/find-price-spikes.tool.js';
import { getGenerationTool } from '@/mcp-server/tools/definitions/get-generation.tool.js';
import { getLoadTool } from '@/mcp-server/tools/definitions/get-load.tool.js';
import { getPricesTool } from '@/mcp-server/tools/definitions/get-prices.tool.js';
import { restoreClockAfterEach } from '../../../helpers/clock.js';
import { toldError } from '../../../helpers/surfaces.js';
import { openGrid } from '../../../helpers/whole-grid.js';

restoreClockAfterEach();

const NOW = '2026-12-23T22:15Z';

describe.each([
  ['prices', getPricesTool, 'locations'],
  ['price spikes', findPriceSpikesTool, 'where'],
  ['demand', getLoadTool, 'regions'],
  ['generation', getGenerationTool, 'regions'],
] as const)('for %s', (_, tool, places) => {
  it.each([
    ['an end without a start', { end: '2026-12-21' }],
    ['an end before its start', { start: '2026-12-22', end: '2026-12-21' }],
    ['a start that is no time', { start: 'last week', end: '2026-12-21' }],
  ])('%s is refused beside a place that isn’t covered', async (_name, window) => {
    const grid = openGrid(NOW, {});
    const error = toldError(await grid.run(tool, { [places]: ['Alaska'], ...window }));
    expect(error.data.reason).toBe('invalid_window');
  });

  it('a window that one time zone alone makes is left to that zone', async () => {
    // 02:00 in New York is 23:00 the evening before in California.
    const window = { start: '2026-12-21T02:00-05:00', end: '2026-12-21T00:30' };
    const surfaces = await openGrid(NOW, {}).run(tool, { [places]: ['Alaska'], ...window });
    expect(surfaces.isError).toBe(false);
  });
});
