/**
 * @fileoverview The server as a client meets it: started from source over stdio, asked what it is
 * and what it offers, and what its settings change about that. Nothing here needs the network.
 * @module tests/smoke/stdio
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type ServerProcess, startServer, TOOLS } from '../helpers/server-process.js';

/** A cold start on a busy machine. */
const BOOT = { timeout: 90_000 };

const packageJson = JSON.parse(
  readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
) as { version: string };

interface ListedTool {
  description: string;
  inputSchema: { properties?: Record<string, unknown>; type: string };
  name: string;
  outputSchema?: { type: string };
}

async function listTools(server: ServerProcess): Promise<ListedTool[]> {
  return (await server.request('tools/list')).tools as ListedTool[];
}
const namesOf = (tools: readonly ListedTool[]): string[] => tools.map(({ name }) => name);

describe('a server without settings', BOOT, () => {
  it('says who it is, lists its tools, answers a call, and leaves with its client', async () => {
    const server = startServer();
    const { instructions, serverInfo } = await server.initialize();
    expect(serverInfo).toMatchObject({
      name: 'us-grid-mcp-server',
      title: 'us-grid-mcp-server',
      version: packageJson.version,
    });

    const tools = await listTools(server);
    expect(namesOf(tools)).toEqual(TOOLS);
    for (const { description, inputSchema, outputSchema } of tools) {
      expect(description.length).toBeGreaterThan(40);
      expect([inputSchema.type, outputSchema?.type]).toEqual(['object', 'object']);
    }
    // The instructions send a client to tools that are there.
    const named = new Set(String(instructions).match(/usgrid_\w+/g));
    expect(named.size).toBeGreaterThan(5);
    expect(TOOLS).toEqual(expect.arrayContaining([...named]));

    const result = await server.callTool('usgrid_list_reference', { topic: 'regions' });
    expect(result.isError).not.toBe(true);
    expect(JSON.stringify(result.structuredContent)).toContain('NYIS');
    expect((result.content as { text: string }[])[0]?.text).toContain('NYIS');

    expect(await server.close()).toMatchObject({ code: 0, strayLines: [] });
  });

  it('serves its skill whole, from any folder, and the skill names tools that are there', async () => {
    const server = startServer();
    await server.initialize();
    const uri = 'skill://us-grid-guide/SKILL.md';
    const { resources } = await server.request('resources/list');
    expect(resources).toEqual([expect.objectContaining({ uri })]);

    const skill = readFileSync(
      new URL('../../skills/us-grid-guide/SKILL.md', import.meta.url),
      'utf8',
    );
    const { contents } = await server.request('resources/read', { uri });
    expect(contents).toEqual([expect.objectContaining({ text: skill, uri })]);
    // `usgrid_*` in its description stands for all of them.
    const named = new Set(skill.match(/usgrid_\w+/g));
    expect(named.size).toBeGreaterThan(2);
    expect(TOOLS).toEqual(expect.arrayContaining([...named]));
  });
});

describe('USGRID_DATAFRAME_DROP_ENABLED', BOOT, () => {
  it('adds the tool that removes a table', async () => {
    const server = startServer({ USGRID_DATAFRAME_DROP_ENABLED: 'true' });
    await server.initialize();
    expect(namesOf(await listTools(server))).toEqual([...TOOLS, 'usgrid_dataframe_drop']);
    const { structuredContent } = await server.callTool('usgrid_dataframe_drop', {
      name: 'df_AB12C_3DE4F',
    });
    expect(structuredContent).toEqual({ dropped: false, name: 'df_AB12C_3DE4F' });
  });

  it.each(['false', '', ' '])('leaves it out when set to "%s"', async (value) => {
    const server = startServer({ USGRID_DATAFRAME_DROP_ENABLED: value });
    await server.initialize();
    expect(namesOf(await listTools(server))).toEqual(TOOLS);
    // A client that calls it all the same is told that there is no such tool.
    const call = server.callTool('usgrid_dataframe_drop', { name: 'df_AB12C_3DE4F' });
    await expect(call).rejects.toThrow(/usgrid_dataframe_drop/);
  });
});

describe('CANVAS_PROVIDER_TYPE', BOOT, () => {
  // An unfilled placeholder is what some clients pass on for a setting left blank.
  it.each([
    ['unset', undefined],
    ['blank', ''],
    ['an unfilled placeholder', `\${CANVAS_PROVIDER_TYPE}`],
    ['duckdb', 'duckdb'],
  ])('keeps tables when %s', async (_, value) => {
    const server = startServer(value === undefined ? {} : { CANVAS_PROVIDER_TYPE: value });
    await server.initialize();
    const listed = await server.callTool('usgrid_dataframe_describe');
    expect(listed.isError).not.toBe(true);
    expect(listed.structuredContent).toMatchObject({ dataframes: [] });
    // The store is there and empty, which isn't what a server without one says.
    const { structuredContent } = await server.callTool('usgrid_dataframe_query', {
      sql: 'SELECT * FROM df_AB12C_3DE4F',
    });
    expect(structuredContent).toMatchObject({ error: { data: { reason: 'missing_table' } } });
  });

  it('leaves the table tools out when set to none, and nothing sends a client to them', async () => {
    const server = startServer({
      CANVAS_PROVIDER_TYPE: 'none',
      USGRID_DATAFRAME_DROP_ENABLED: 'true',
    });
    const { instructions } = await server.initialize();
    expect(instructions).toContain('usgrid_get_prices');
    expect(instructions).not.toMatch(/dataframe|stage/);
    expect(namesOf(await listTools(server))).toEqual(
      TOOLS.filter((name) => !name.startsWith('usgrid_dataframe_')),
    );
  });
});

describe('a setting that makes no sense', BOOT, () => {
  it.each([
    [
      'an operator that is none',
      { USGRID_DISABLED_MARKETS: 'CAISO, Hawaii' },
      ['USGRID_DISABLED_MARKETS', '"Hawaii" is not an operator', 'ISO-NE'],
    ],
    [
      'a switch that is neither on nor off',
      { USGRID_DATAFRAME_DROP_ENABLED: 'maybe' },
      ['USGRID_DATAFRAME_DROP_ENABLED'],
    ],
    ['a table store that is none', { CANVAS_PROVIDER_TYPE: 'sqlite' }, ['CANVAS_PROVIDER_TYPE']],
    [
      'two at once',
      { USGRID_DATAFRAME_DROP_ENABLED: 'maybe', USGRID_DISABLED_MARKETS: 'TVA' },
      ['USGRID_DATAFRAME_DROP_ENABLED', 'USGRID_DISABLED_MARKETS', '"TVA"'],
    ],
  ])('stops the start and is named: %s', async (_, settings, named) => {
    const server = startServer({
      ...settings,
      EIA_API_KEY: 'MADE-UP-KEY-1',
      PJM_API_KEY: 'MADE-UP-KEY-2',
    });
    const { code, stderr, strayLines } = await server.ended;
    expect(code).toBe(1);
    for (const text of named) expect(stderr).toContain(text);
    expect(stderr).not.toContain('MADE-UP-KEY');
    // Stdout belongs to the protocol, even when it never begins.
    expect(strayLines).toEqual([]);
  });
});
