/**
 * @fileoverview The server over HTTP, started from source on a free loopback port: without sessions,
 * as the container runs it, and with them. Nothing here needs the network.
 * @module tests/smoke/http
 */

import { describe, expect, it } from 'vitest';
import { type HttpReply, startHttpServer, TOOLS } from '../helpers/server-process.js';

/** A cold start on a busy machine. */
const BOOT = { timeout: 90_000 };

interface ToolResult {
  content: { text: string }[];
  isError?: boolean;
  structuredContent: Record<string, unknown>;
}

const resultOf = ({ body }: HttpReply): ToolResult => body.result as unknown as ToolResult;
const reference = (topic: string) => ({ arguments: { topic }, name: 'usgrid_list_reference' });

describe('without sessions', BOOT, () => {
  it('answers each request by itself, on both surfaces', async () => {
    const server = await startHttpServer({ MCP_SESSION_MODE: 'stateless' });
    const hello = await server.sendHello();
    expect([hello.status, hello.sessionId]).toEqual([200, null]);
    expect(hello.body.result?.serverInfo).toMatchObject({ name: 'us-grid-mcp-server' });

    const listed = await server.send('tools/list');
    const tools = listed.body.result?.tools as { name: string }[];
    expect(tools.map(({ name }) => name)).toEqual(TOOLS);

    // Two calls at once each get their own answer.
    const [regions, fuels] = (
      await Promise.all([
        server.send('tools/call', reference('regions')),
        server.send('tools/call', reference('fuels')),
      ])
    ).map(resultOf);
    expect(regions?.structuredContent).toMatchObject({ topic: 'regions' });
    expect(regions?.content[0]?.text).toContain('NYIS');
    expect(JSON.stringify(regions?.structuredContent)).toContain('NYIS');
    expect(fuels?.structuredContent).toMatchObject({ topic: 'fuels' });
    expect(fuels?.content[0]?.text).toContain('dual_fuel');
    expect(JSON.stringify(fuels?.structuredContent)).toContain('dual_fuel');

    expect(await server.stop()).toBe(0);
  });

  it('says what is wrong with a call, and goes on serving', async () => {
    const server = await startHttpServer({ MCP_SESSION_MODE: 'stateless' });
    const wrongType = await server.send('tools/call', {
      arguments: { locations: 5 },
      name: 'usgrid_get_prices',
    });
    expect(wrongType.status).toBe(200);
    expect(resultOf(wrongType)).toMatchObject({
      content: [{ text: expect.stringContaining('Send locations as an array, not a number.') }],
      isError: true,
      structuredContent: {
        error: {
          code: -32602,
          data: {
            reason: 'invalid_arguments',
            recovery: { hint: 'Send locations as an array, not a number.' },
          },
        },
      },
    });
    const noSuchTool = await server.send('tools/call', { arguments: {}, name: 'usgrid_get_wind' });
    expect(noSuchTool.body.error?.message).toContain('usgrid_get_wind');
    const next = await server.send('tools/call', reference('terms'));
    expect(resultOf(next).isError).not.toBe(true);
  });

  // Callers without an account share one store, so a table is found by its name alone.
  it('looks up a table by name, and lists none', async () => {
    const server = await startHttpServer({ MCP_SESSION_MODE: 'stateless' });
    const listed = resultOf(
      await server.send('tools/call', { arguments: {}, name: 'usgrid_dataframe_describe' }),
    );
    expect(listed.isError).toBe(true);
    expect(listed.structuredContent).toMatchObject({
      error: { data: { reason: 'listing_unavailable' } },
    });
    const missing = resultOf(
      await server.send('tools/call', {
        arguments: { sql: 'SELECT * FROM df_AB12C_3DE4F' },
        name: 'usgrid_dataframe_query',
      }),
    );
    expect(missing.isError).toBe(true);
    expect(missing.structuredContent).toMatchObject({
      error: { data: { reason: 'missing_table' } },
    });
  });
});

describe('with sessions', BOOT, () => {
  it('opens one, serves in it, and refuses one it does not know or that has ended', async () => {
    const server = await startHttpServer({ MCP_SESSION_MODE: 'stateful' });
    const { sessionId, status } = await server.sendHello();
    expect(status).toBe(200);
    if (!sessionId) throw new Error('The server opened no session.');

    const inSession = await server.send('tools/call', reference('regions'), sessionId);
    expect(inSession.status).toBe(200);
    expect(resultOf(inSession).content[0]?.text).toContain('NYIS');

    const unknown = await server.send('tools/list', {}, 'f'.repeat(sessionId.length));
    expect(unknown.status).toBe(404);

    expect(await server.endSession(sessionId)).toBe(200);
    expect((await server.send('tools/list', {}, sessionId)).status).toBe(404);
  });
});
