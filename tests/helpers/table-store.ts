/**
 * @fileoverview The real DuckDB table store behind `stage: true`, and tool calls that share it the way
 * requests to one server do: a context each, over one tenant's state.
 * @module tests/helpers/table-store
 */

import type { AnyToolDefinition, Context } from '@cyanheads/mcp-ts-core';
import { createCanvasService, type DataCanvas } from '@cyanheads/mcp-ts-core/canvas';
import { parseConfig } from '@cyanheads/mcp-ts-core/config';
import {
  createMockContext,
  type MockContextOptions,
  runToolContract,
} from '@cyanheads/mcp-ts-core/testing';
import { onTestFinished, vi } from 'vitest';
import { inputHandling } from '@/config/server-config.js';
import {
  type CanvasBridge,
  getCanvasBridge,
  initCanvasBridge,
  type StageRequest,
} from '@/services/canvas-bridge/canvas-bridge.js';

type ToolResult = Awaited<ReturnType<typeof runToolContract>>;

export interface TableStoreSetup {
  auth?: 'jwt' | 'none';
  /** Environment variables beside `CANVAS_PROVIDER_TYPE`. */
  env?: Record<string, string>;
  provider?: 'duckdb' | 'none';
  transport?: 'http' | 'stdio';
}

export interface TableStore {
  readonly bridge: CanvasBridge;
  /** Undefined when staging is off. */
  readonly canvas: DataCanvas | undefined;
  /** Runs a tool through its schemas, its handler, and both surfaces of its result. */
  run(
    tool: AnyToolDefinition,
    input: Record<string, unknown>,
    options?: MockContextOptions,
  ): Promise<ToolResult>;
  /** Stores a table and gives its `dataset`. Fails the test when none was stored. */
  stage(request: StageRequest): Promise<{ expires_at: string; name: string; row_count: number }>;
  /** The context of one more request. */
  start(options?: MockContextOptions): Context;
}

/** Opens a store of its own for the test, and closes it when the test ends. */
export function openTableStore({
  auth = 'none',
  env = {},
  provider = 'duckdb',
  transport = 'stdio',
}: TableStoreSetup = {}): TableStore {
  const canvas = createCanvasService(parseConfig({ ...env, CANVAS_PROVIDER_TYPE: provider }));
  initCanvasBridge(canvas, { mcpAuthMode: auth, mcpTransportType: transport });
  const first = createMockContext();
  const { state } = first;
  onTestFinished(() => canvas?.shutdown(first));
  const shareState = <T extends Context>(ctx: T): T =>
    Object.defineProperty(ctx, 'state', { value: state });
  const start = (options?: MockContextOptions): Context => shareState(createMockContext(options));
  const bridge = getCanvasBridge();
  return {
    bridge,
    canvas,
    start,
    run: (tool, input, context = {}) =>
      runToolContract(
        { ...tool, handler: (parsed, ctx) => tool.handler(parsed, shareState(ctx)) },
        input,
        { context, input: inputHandling },
      ),
    async stage(request) {
      const result = await bridge.stage(start(), request);
      if (!result.stored) throw new Error(`Nothing was stored: ${result.notice}`);
      return result.dataset;
    },
  };
}

/**
 * Sets the calendar until the test ends. Only `Date` stands still: DuckDB answers on real timers, so
 * a wait for it would never end on fake ones. `vi.setSystemTime` moves it on.
 */
export function setCalendar(at: string): void {
  vi.useFakeTimers({ now: Date.parse(at), toFake: ['Date'] });
  onTestFinished(() => {
    vi.useRealTimers();
  });
}
