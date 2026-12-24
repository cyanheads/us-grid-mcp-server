/**
 * @fileoverview The description of stored tables: columns that match what SQL finds, the request
 * behind each table readable as it was sent, who may see a list, and what a wrong name leads to.
 * @module tests/mcp-server/tools/definitions/dataframe-describe
 */

import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import { describe, expect, it, vi } from 'vitest';
import { dataframeDescribeTool } from '@/mcp-server/tools/definitions/dataframe-describe.tool.js';
import type { StageRequest } from '@/services/canvas-bridge/canvas-bridge.js';
import { utc } from '../../../helpers/clock.js';
import { gap, load, price, series } from '../../../helpers/series.js';
import {
  type Surfaces,
  shownTables,
  shownText,
  surfacesOf,
  toldError,
} from '../../../helpers/surfaces.js';
import { openTableStore, setCalendar, type TableStore } from '../../../helpers/table-store.js';

const NEW_YORK = 'America/New_York';
const NEW_YORK_ISO = { key: 'NYIS', name: 'New York ISO', timeZone: NEW_YORK };

const prices = (queryParams: Record<string, unknown> = {}): StageRequest => ({
  kind: 'prices',
  queryParams,
  items: [
    {
      location: { id: 'CAPITL', market: 'NYISO', name: 'Capital (Zone F)' },
      marketType: 'day_ahead',
      timeZone: NEW_YORK,
      series: series([price('2026-11-01T04:00Z', 60, 34.77)]),
    },
  ],
});

const demand: StageRequest = {
  kind: 'load',
  queryParams: { regions: ['NYIS'], start: '2026-12-23' },
  items: [
    {
      region: NEW_YORK_ISO,
      series: series(
        [load('2026-12-23T05:00Z', 60, { demandMw: 15_000 })],
        [gap('2026-12-23T06:00Z', '2026-12-23T07:00Z', 'upstream_unavailable')],
      ),
    },
  ],
};

const generation: StageRequest = {
  kind: 'generation',
  queryParams: {},
  items: [
    {
      region: NEW_YORK_ISO,
      series: series([{ startMs: utc('2026-12-23T05:00Z'), lengthSec: 300, mw: { wind: 1816 } }]),
    },
  ],
};

interface Described {
  columns: { name: string; type: string; unit?: string }[];
  name: string;
  query_params: Record<string, unknown>;
  [field: string]: unknown;
}

const ask = async (store: TableStore, input: { name?: string } = {}): Promise<Surfaces> =>
  surfacesOf(await store.run(dataframeDescribeTool, input));

const tablesOf = ({ structured }: Surfaces): Described[] => structured.dataframes as Described[];

describe('the list of tables', () => {
  it('has each table, newest first, the same on both sides', async () => {
    setCalendar('2026-12-24T08:00:00Z');
    const store = openTableStore();
    const first = await store.stage(prices({ locations: ['Zone F'], limit: 24, stage: true }));
    vi.setSystemTime(utc('2026-12-24T09:30:00Z'));
    const second = await store.stage(demand);
    const result = await ask(store);
    expect(tablesOf(result)).toMatchObject([
      {
        name: second.name,
        source_tool: 'usgrid_get_load',
        query_params: { regions: ['NYIS'], start: '2026-12-23' },
        created_at: '2026-12-24T09:30:00.000Z',
        expires_at: '2026-12-25T09:30:00.000Z',
        row_count: 1,
        partial: true,
      },
      {
        name: first.name,
        source_tool: 'usgrid_get_prices',
        query_params: { locations: ['Zone F'], limit: 24, stage: true },
        created_at: '2026-12-24T08:00:00.000Z',
        expires_at: '2026-12-25T08:00:00.000Z',
        row_count: 1,
        partial: false,
      },
    ]);
    const sections = result.text.split(/^## /m).slice(1);
    expect(sections).toHaveLength(2);
    expect(sections[0]?.split('\n\n')[1]?.split('\n')).toEqual([
      '- **Source tool:** usgrid_get_load',
      '- **Rows:** 1',
      '- **Partial:** true',
      '- **Created:** 2026-12-24T09:30:00.000Z',
      '- **Expires:** 2026-12-25T09:30:00.000Z',
      '- **Input regions:** `["NYIS"]`',
      '- **Input start:** `"2026-12-23"`',
    ]);
    // Every column of every table, with its type and unit.
    expect(shownTables(result.text)).toEqual(
      tablesOf(result).map(({ columns }) => ({
        columns: ['Column', 'Type', 'Unit'],
        rows: columns.map(({ name, type, unit = '' }) => [name, type, unit]),
      })),
    );
    expect(sections.map((section) => section.split('\n')[0]?.replaceAll('\\', ''))).toEqual([
      second.name,
      first.name,
    ]);
  });

  it('is empty before anything is stored, and says so', async () => {
    const result = await ask(openTableStore());
    expect(result).toEqual({
      isError: false,
      structured: { dataframes: [] },
      text: 'No tables are stored.',
    });
  });

  it.each(['', '   '])('is what a blank name "%s" asks for', async (name) => {
    const store = openTableStore();
    await store.stage(prices());
    await store.stage(demand);
    expect(tablesOf(await ask(store, { name }))).toHaveLength(2);
  });
});

describe('the columns', () => {
  it.each([
    ['prices', prices()],
    ['load', demand],
    ['generation', generation],
  ] as const)('of a table of %s are those that SQL finds, in order', async (_, request) => {
    const store = openTableStore();
    const { name } = await store.stage(request);
    const [table] = tablesOf(await ask(store, { name }));
    const { rows } = await store.bridge.query(
      store.start(),
      `SELECT typeof(COLUMNS(*)) FROM ${name}`,
      { limit: 1, offset: 0 },
    );
    expect(table?.columns.map((column) => [column.name, column.type])).toEqual(
      Object.entries(rows[0] ?? {}),
    );
  });

  it('come with their units, and the clock of each time', async () => {
    const store = openTableStore();
    await store.stage(prices());
    await store.stage(demand);
    const units = Object.fromEntries(
      tablesOf(await ask(store)).flatMap(({ columns }) =>
        columns.map(({ name, unit }) => [name, unit]),
      ),
    );
    expect(units).toMatchObject({
      interval_start: 'UTC',
      interval_start_local: 'local time with offset',
      minutes: 'minutes of data in the row',
      price: 'USD/MWh',
      congestion: 'USD/MWh',
      demand_mw: 'MW',
      error_mw: 'MW',
      region_id: undefined,
      estimated: undefined,
    });
  });
});

describe('the request behind a table', () => {
  it('reads back from the text exactly as it was sent', async () => {
    const store = openTableStore();
    const queryParams = {
      locations: [
        "Coeur d'Alene | *North*",
        'a `tick` and ``two``',
        'two\nlines',
        '“Zürich” \\ <b>',
      ],
      market_type: 'both',
      limit: 24,
      stage: true,
      'odd *key*': null,
    };
    await store.stage(prices(queryParams));
    const result = await ask(store);
    expect(tablesOf(result)[0]?.query_params).toEqual(queryParams);
    const shown = result.text.split('\n').flatMap((line) => {
      // A code span opens and closes with the same run of backticks, longer than any inside it.
      const [, key = '', , code = ''] = /^- \*\*Input (.+?):\*\* (`+)(.*)\2$/.exec(line) ?? [];
      return code === '' ? [] : [[shownText(key), JSON.parse(code.trim())]];
    });
    expect(Object.fromEntries(shown)).toEqual(queryParams);
  });
});

describe('one table by name', () => {
  it('is found in any letter case', async () => {
    const store = openTableStore();
    const { name } = await store.stage(prices());
    await store.stage(demand);
    for (const typed of [name, ` ${name.toLowerCase()} `]) {
      expect(tablesOf(await ask(store, { name: typed })).map((table) => table.name)).toEqual([
        name,
      ]);
    }
  });

  it.each(['df_ZZZZZ_ZZZZZ', 'prices', "x'; DROP *TABLE*"])(
    'that is not there is an error, and "%s" is quoted back',
    async (name) => {
      const store = openTableStore();
      await store.stage(prices());
      const result = await ask(store, { name });
      // As code, so that it can be copied without the backslashes of the text around it.
      expect(result.text).toContain(`\`${name}\``);
      expect(toldError(result)).toMatchObject({
        code: JsonRpcErrorCode.NotFound,
        message: `No table named "${name}" is stored.`,
        data: {
          reason: 'missing_table',
          recovery: {
            hint: 'The table expired, gave way to newer ones, or was never staged. Repeat the usgrid_get_prices, usgrid_get_load, or usgrid_get_generation call with stage set to true.',
          },
        },
      });
    },
  );
});

describe('over HTTP without sign-in, where callers share one store', () => {
  it('no list is given, and a table is shown to who knows its name', async () => {
    const store = openTableStore({ transport: 'http', auth: 'none' });
    const { name } = await store.stage(prices());
    for (const input of [{}, { name: '' }]) {
      const result = await ask(store, input);
      expect(toldError(result)).toMatchObject({
        code: JsonRpcErrorCode.Forbidden,
        data: {
          reason: 'listing_unavailable',
          recovery: {
            hint: 'Pass the exact df_XXXXX_XXXXX name returned in the dataset field of the tool that staged the table.',
          },
        },
      });
      expect(result.text).not.toContain(name);
    }
    expect(tablesOf(await ask(store, { name }))).toHaveLength(1);
    // A near miss gives nothing away either.
    expect((await ask(store, { name: 'df_ZZZZZ_ZZZZZ' })).text).not.toContain(name);
  });

  it('is not so with sign-in, where each caller has their own', async () => {
    const store = openTableStore({ transport: 'http', auth: 'jwt' });
    await store.stage(prices());
    expect(tablesOf(await ask(store))).toHaveLength(1);
  });
});

describe('where staging is off', () => {
  it('names the way to page instead, whether or not a name was given', async () => {
    const store = openTableStore({ provider: 'none', transport: 'http' });
    for (const input of [{}, { name: 'df_AB12C_3DE4F' }]) {
      expect(toldError(await ask(store, input))).toMatchObject({
        code: JsonRpcErrorCode.ServiceUnavailable,
        data: {
          reason: 'canvas_unavailable',
          retryable: false,
          recovery: { hint: expect.stringContaining('without stage and page with offset') },
        },
      });
    }
  });
});
