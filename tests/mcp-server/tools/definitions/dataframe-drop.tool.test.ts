/**
 * @fileoverview Removing one stored table, as the caller sees it. Whether the tool is offered at all
 * is a setting, read when the server starts.
 * @module tests/mcp-server/tools/definitions/dataframe-drop
 */

import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import { describe, expect, it } from 'vitest';
import { dataframeDropTool } from '@/mcp-server/tools/definitions/dataframe-drop.tool.js';
import { price, series } from '../../../helpers/series.js';
import { surfacesOf, toldError } from '../../../helpers/surfaces.js';
import { openTableStore, type TableStore } from '../../../helpers/table-store.js';

const stageOne = async (store: TableStore): Promise<string> => {
  const { name } = await store.stage({
    kind: 'prices',
    queryParams: {},
    items: [
      {
        location: { id: 'CAPITL', market: 'NYISO', name: 'Capital (Zone F)' },
        marketType: 'day_ahead',
        timeZone: 'America/New_York',
        series: series([price('2026-11-01T04:00Z', 60, 34.77)]),
      },
    ],
  });
  return name;
};

const drop = async (store: TableStore, name: string) =>
  surfacesOf(await store.run(dataframeDropTool, { name }));

const stored = async (store: TableStore): Promise<string[]> =>
  (await store.bridge.describe(store.start())).map(({ name }) => name);

describe('dropping a table', () => {
  it('says that it is gone, and the second time that there is none', async () => {
    const store = openTableStore();
    const [kept, name] = [await stageOne(store), await stageOne(store)];
    expect(await drop(store, name)).toEqual({
      isError: false,
      structured: { name, dropped: true },
      text: `**${name}:** dropped`,
    });
    expect(await stored(store)).toEqual([kept]);
    expect(await drop(store, name)).toEqual({
      isError: false,
      structured: { name, dropped: false },
      text: `**${name}:** not dropped, because no table has this name`,
    });
    expect(await stored(store)).toEqual([kept]);
  });

  it('takes a name in lower case and gives it back as sent', async () => {
    const store = openTableStore();
    const name = (await stageOne(store)).toLowerCase();
    expect((await drop(store, name)).structured).toEqual({ name, dropped: true });
    expect(await stored(store)).toEqual([]);
  });

  it('does nothing with text that is no name, and shows it as text', async () => {
    const store = openTableStore();
    const kept = await stageOne(store);
    const name = `${kept}; DROP TABLE *${kept}* [x](https://x.test)`;
    const { structured, text } = await drop(store, name);
    expect(structured).toEqual({ name, dropped: false });
    expect(text.replace(/\\([!-/:-@[-`{-~])/g, '$1')).toBe(
      `**${name}:** not dropped, because no table has this name`,
    );
    expect(text).not.toMatch(/(?<!\\)\[x/);
    expect(await stored(store)).toEqual([kept]);
  });

  it('refuses an empty name', async () => {
    const { isError, structured } = await drop(openTableStore(), '');
    expect(isError).toBe(true);
    expect(structured).toMatchObject({ error: { code: JsonRpcErrorCode.InvalidParams } });
  });

  it('is not possible where staging is off', async () => {
    const result = await drop(openTableStore({ provider: 'none' }), 'df_AB12C_3DE4F');
    expect(toldError(result)).toMatchObject({
      code: JsonRpcErrorCode.ServiceUnavailable,
      data: { reason: 'canvas_unavailable', retryable: false },
    });
  });
});
