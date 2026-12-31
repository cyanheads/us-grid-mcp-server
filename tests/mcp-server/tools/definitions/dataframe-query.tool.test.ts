/**
 * @fileoverview SQL over stored tables as a caller sees it: the same cells on both sides of the
 * result, pages to the end and past it, and each refusal with what to do about it.
 * @module tests/mcp-server/tools/definitions/dataframe-query
 */

import { databaseError, JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import { describe, expect, it, vi } from 'vitest';
import { dataframeQueryTool } from '@/mcp-server/tools/definitions/dataframe-query.tool.js';
import { restoreClockAfterEach, stopClock } from '../../../helpers/clock.js';
import { price, series } from '../../../helpers/series.js';
import { type Surfaces, shownTables, surfacesOf, toldError } from '../../../helpers/surfaces.js';
import { openTableStore, type TableStore } from '../../../helpers/table-store.js';

restoreClockAfterEach();

/** Three hours of one place, whose name is whatever the test needs it to be. */
async function openHours(name = 'Capital (Zone F)'): Promise<{ store: TableStore; table: string }> {
  const store = openTableStore();
  const dataset = await store.stage({
    kind: 'prices',
    queryParams: {},
    items: [
      {
        location: { id: 'CAPITL', market: 'NYISO', name },
        marketType: 'day_ahead',
        timeZone: 'America/New_York',
        // NYISO's day-ahead prices for 2026-11-01. The last hour stands for one without a split.
        series: series([
          price('2026-11-01T04:00Z', 60, 34.77, { loss: 1.62, congestion: 0 }),
          price('2026-11-01T05:00Z', 60, 33.3, { loss: 1.56, congestion: 0 }),
          price('2026-11-01T06:00Z', 60, 32.72),
        ]),
      },
    ],
  });
  return { store, table: dataset.name };
}

type Input = { limit?: number; offset?: number; sql: string };

const ask = async (store: TableStore, input: Input): Promise<Surfaces> =>
  surfacesOf(await store.run(dataframeQueryTool, input));

/** The rows of a result as a reader of its text sees them. */
const shownRows = ({ text }: Surfaces): string[][] => shownTables(text)[0]?.rows ?? [];

describe('a result', () => {
  it('has the same cells on both sides, in the order selected', async () => {
    const { store, table } = await openHours();
    const result = await ask(store, {
      sql: `SELECT price, loss, interval_start, interval_start_local, local_hour FROM ${table} ORDER BY interval_start`,
    });
    expect(result.isError).toBe(false);
    expect(result.structured).toEqual({
      columns: ['price', 'loss', 'interval_start', 'interval_start_local', 'local_hour'],
      rows: [
        {
          price: 34.77,
          loss: 1.62,
          interval_start: '2026-11-01 04:00:00',
          interval_start_local: '2026-11-01T00:00:00-04:00',
          local_hour: 0,
        },
        {
          price: 33.3,
          loss: 1.56,
          interval_start: '2026-11-01 05:00:00',
          interval_start_local: '2026-11-01T01:00:00-04:00',
          local_hour: 1,
        },
        {
          price: 32.72,
          loss: null,
          interval_start: '2026-11-01 06:00:00',
          interval_start_local: '2026-11-01T01:00:00-05:00',
          local_hour: 1,
        },
      ],
    });
    expect(shownTables(result.text)).toEqual([
      {
        columns: ['price', 'loss', 'interval_start', 'interval_start_local', 'local_hour'],
        rows: [
          ['34.77', '1.62', '2026-11-01 04:00:00', '2026-11-01T00:00:00-04:00', '0'],
          ['33.3', '1.56', '2026-11-01 05:00:00', '2026-11-01T01:00:00-04:00', '1'],
          ['32.72', 'NULL', '2026-11-01 06:00:00', '2026-11-01T01:00:00-05:00', '1'],
        ],
      },
    ]);
  });

  it.each([
    ['a pipe', 'A | B | C'],
    ['line breaks', 'one\ntwo\n\nthree'],
    ['carriage returns', 'one\r\ntwo\rthree'],
    ['a row of a table', '|\n| --- |\n| forged |'],
    ['emphasis and code', '**bold** _it_ `code` ~~gone~~ \\'],
    ['a link, an image, and a tag', '[a](https://x.test) ![b](https://x.test/p.png) <img src=x>'],
    ['a break of its own', 'a<br>b'],
    ['an entity', 'AT&amp;T &#124;'],
    ['spaces at its ends', '  padded  '],
    ['other scripts', 'Cañon – “curly” ’ 電力 🔌'],
    ['nothing', ''],
  ])('keeps a cell with %s in one cell', async (_, name) => {
    const { store, table } = await openHours(name);
    const result = await ask(store, {
      sql: `SELECT location_name, price FROM ${table} ORDER BY price LIMIT 1`,
    });
    expect(result.structured.rows).toEqual([{ location_name: name, price: 32.72 }]);
    expect(shownRows(result)).toEqual([[name, '32.72']]);
  });

  it('tells NULL from empty text and from 0', async () => {
    const { store } = await openHours();
    const result = await ask(store, {
      sql: "SELECT NULL AS missing, '' AS empty, 0 AS zero, false AS no",
    });
    expect(result.structured.rows).toEqual([{ missing: null, empty: '', zero: 0, no: false }]);
    expect(shownRows(result)).toEqual([['NULL', '', '0', 'false']]);
  });

  it('keeps every digit of a whole number, as text, and gives a number when asked', async () => {
    const { store, table } = await openHours();
    const result = await ask(store, {
      sql: `SELECT count(*) AS n, 9007199254740993 AS big, CAST(count(*) AS DOUBLE) AS as_number FROM ${table}`,
    });
    expect(result.structured.rows).toEqual([{ n: '3', big: '9007199254740993', as_number: 3 }]);
    expect(shownRows(result)).toEqual([['3', '9007199254740993', '3']]);
  });

  it('writes lists and structs out whole', async () => {
    const { store, table } = await openHours();
    const result = await ask(store, {
      sql: `SELECT list(price ORDER BY price) AS prices, {'top': max(price), 'at': NULL} AS peak FROM ${table}`,
    });
    expect(result.structured.rows).toEqual([
      { prices: [32.72, 33.3, 34.77], peak: { top: 34.77, at: null } },
    ]);
    const [cells = []] = shownRows(result);
    expect(cells.map((cell) => JSON.parse(cell))).toEqual([
      [32.72, 33.3, 34.77],
      { top: 34.77, at: null },
    ]);
  });

  it('keeps a column named like a part of every object, and refuses the one name it can’t', async () => {
    const { store } = await openHours();
    const result = await ask(store, { sql: 'SELECT 1 AS "constructor", 2 AS "toString"' });
    expect(result.structured.columns).toEqual(['constructor', 'toString']);
    expect(Object.entries((result.structured.rows as object[])[0] ?? {})).toEqual([
      ['constructor', 1],
      ['toString', 2],
    ]);
    expect(shownRows(result)).toEqual([['1', '2']]);
    const error = toldError(await ask(store, { sql: 'SELECT 1 AS "__proto__", 2 AS b' }));
    expect(error).toMatchObject({
      message: 'A column of the result cannot be named "__proto__".',
      data: { reason: 'invalid_sql', recovery: { hint: 'Give the column another name with AS.' } },
    });
  });

  it('keeps a column name with Markdown in it, and both of two alike', async () => {
    const { store, table } = await openHours();
    const result = await ask(store, {
      sql: `SELECT a.price AS "price | *USD*", a.loss, b.loss FROM ${table} a JOIN ${table} b ON a.loss = 1.62 AND b.loss = 1.56`,
    });
    const { columns, rows } = result.structured as { columns: string[]; rows: object[] };
    expect(columns[0]).toBe('price | *USD*');
    expect(new Set(columns).size).toBe(3);
    expect(Object.values(rows[0] ?? {})).toEqual([34.77, 1.62, 1.56]);
    expect(shownTables(result.text)).toEqual([{ columns, rows: [['34.77', '1.62', '1.56']] }]);
  });
});

describe('pages', () => {
  const NUMBERS = 'SELECT i::INTEGER AS i FROM range(250) t(i) ORDER BY i';

  it('keeps repeated names aligned with the values on every page', async () => {
    const { store, table } = await openHours();
    const sql = `SELECT price, loss AS price FROM ${table} ORDER BY interval_start`;
    const columns = ['price', 'price_1'];
    for (const [offset, price, loss] of [
      [0, 34.77, 1.62],
      [1, 33.3, 1.56],
      [2, 32.72, null],
    ] as const) {
      const page = await ask(store, { sql, limit: 1, offset });
      expect(page.structured).toMatchObject({ columns, rows: [{ price, price_1: loss }] });
      expect(shownTables(page.text)).toEqual([
        { columns, rows: [[String(price), String(loss ?? 'NULL')]] },
      ]);
    }
  });

  it('are of 100 rows, and next_offset walks them to the end', async () => {
    const { store } = await openHours();
    const seen: string[] = [];
    const sizes: number[] = [];
    let offset: number | undefined = 0;
    while (offset !== undefined) {
      const page = await ask(store, { sql: NUMBERS, offset });
      const rows = page.structured.rows as { i: number }[];
      expect(shownRows(page)).toEqual(rows.map(({ i }) => [String(i)]));
      seen.push(...rows.map(({ i }) => String(i)));
      sizes.push(rows.length);
      offset = page.structured.next_offset as number | undefined;
      if (offset === undefined) {
        expect(page.structured).not.toHaveProperty('truncated');
        expect(page.text).not.toContain('Next offset');
      } else {
        expect(page.structured).toMatchObject({ truncated: true, shown: 100, cap: 100 });
        expect(page.text).toContain(`**Next offset:** ${offset}`);
        expect(page.text).toContain(`More rows start at offset ${offset}.`);
      }
    }
    expect(sizes).toEqual([100, 100, 50]);
    expect(seen).toEqual(Array.from({ length: 250 }, (_, index) => String(index)));
  });

  it('past the end are empty, and say that the result ends before them', async () => {
    const { store } = await openHours();
    const page = await ask(store, { sql: NUMBERS, offset: 250 });
    const notice = 'There are no rows at offset 250. The result ends before it.';
    expect(page.structured).toEqual({ columns: ['i'], rows: [], notice });
    expect(page.text).toContain('No rows. Columns: i');
    expect(page.text).toContain(notice);
  });

  it('of a query that matches nothing say where to look', async () => {
    const { store, table } = await openHours();
    const page = await ask(store, {
      sql: `SELECT price, loss FROM ${table} WHERE location_id = 'Zone F'`,
    });
    const notice =
      'No rows matched. Check the WHERE values against the table: usgrid_dataframe_describe shows its columns and the request behind it.';
    expect(page.structured).toEqual({ columns: ['price', 'loss'], rows: [], notice });
    expect(page.text).toContain('No rows. Columns: price, loss');
    expect(page.text).toContain(notice);
  });

  it('hold 10,000 rows at most, and a notice names both numbers', async () => {
    const { store } = await openHours();
    const sql = 'SELECT i::INTEGER AS i FROM range(10002) t(i) ORDER BY i';
    const over = await ask(store, { sql, limit: 10_001 });
    expect(over.structured).toMatchObject({
      next_offset: 10_000,
      truncated: true,
      shown: 10_000,
      cap: 10_000,
      notice:
        'limit 10001 is over the maximum, so 10000 was used. More rows start at offset 10000. Keep the same sql, with an ORDER BY so that pages line up.',
    });
    expect(over.structured.rows).toHaveLength(10_000);
    expect(shownRows(over)).toHaveLength(10_000);
    expect(over.text).toContain('limit 10001 is over the maximum, so 10000 was used.');

    const at = await ask(store, { sql, limit: 10_000 });
    expect(at.structured.rows).toEqual(over.structured.rows);
    expect(at.structured.notice).not.toContain('over the maximum');

    // Any number is accepted, so a caller who asks for everything gets what there is.
    const all = await ask(store, { sql: 'SELECT 1 AS a', limit: 1_000_000 });
    expect(all.structured).toMatchObject({ rows: [{ a: 1 }] });
    expect(all.structured).not.toHaveProperty('next_offset');
  });

  it.each([
    [{ sql: 'SELECT 1', limit: 0 }, 'limit'],
    [{ sql: 'SELECT 1', limit: 2.5 }, 'limit'],
    [{ sql: 'SELECT 1', offset: -1 }, 'offset'],
    [{ sql: '' }, 'sql'],
    [{ sql: `SELECT ${'1'.padEnd(9_994)}` }, 'sql'],
  ])('are refused for %j', async (input, field) => {
    const { store } = await openHours();
    const { isError, structured, text } = await ask(store, input);
    expect(isError).toBe(true);
    expect(structured).toMatchObject({ error: { code: JsonRpcErrorCode.InvalidParams } });
    expect(text).toContain(`${field}:`);
  });
});

describe('a refusal', () => {
  const { NotFound, ServiceUnavailable, Timeout, ValidationError } = JsonRpcErrorCode;

  it('explains how to reduce memory use and leaves the table available', async () => {
    const { store, table } = await openHours();
    vi.spyOn(store.bridge, 'query').mockRejectedValueOnce(
      databaseError('Query ran out of memory.', { reason: 'query_out_of_memory' }),
    );
    const sql = `SELECT price FROM ${table}`;
    const error = toldError(await ask(store, { sql }));
    expect(error).toMatchObject({
      code: JsonRpcErrorCode.DatabaseError,
      data: {
        reason: 'query_out_of_memory',
        recovery: { hint: expect.stringContaining('filter rows') },
      },
    });
    expect(shownRows(await ask(store, { sql }))).toHaveLength(3);
  });

  it.each([
    ['invalid_sql', ValidationError, 'SELECT prise FROM T', 'usgrid_dataframe_describe'],
    ['sql_execution_error', ValidationError, 'SELECT market::INTEGER FROM T', 'TRY_CAST'],
    ['non_select_statement', ValidationError, 'DROP TABLE T', 'SELECT'],
    ['multi_statement', ValidationError, 'SELECT 1; SELECT 2', 'one SELECT'],
    ['denied_function', ValidationError, "SELECT * FROM read_csv('/etc/hosts')", 'Remove'],
    ['denied_function', ValidationError, "SELECT repeat('x', 3) FROM T", 'bar(x, 0, 100, 20)'],
    ['denied_function', ValidationError, 'SELECT list_resize([1], 3)', 'window functions'],
    ['sql_read_only', ValidationError, "SELECT * FROM '/etc/hosts'", 'usgrid_dataframe_describe'],
    [
      'system_catalog_access',
      ValidationError,
      'SELECT * FROM information_schema.tables',
      'usgrid_dataframe_describe',
    ],
    ['plan_operator_not_allowed', ValidationError, 'SHOW TABLES', 'SELECT'],
    ['missing_table', NotFound, 'SELECT * FROM df_ZZZZZ_ZZZZZ', 'stage set to true'],
  ])('for %s says the same on both sides', async (reason, code, sql, advice) => {
    const { store, table } = await openHours();
    const result = await ask(store, { sql: sql.replace(/\bT\b/, table) });
    const error = toldError(result);
    expect(error).toMatchObject({ code, data: { reason } });
    expect(error.data.recovery?.hint).toContain(advice);
    // Each is in the tool's own contract, with the same code.
    expect(dataframeQueryTool.errors).toContainEqual(expect.objectContaining({ code, reason }));
    expect(result.text).not.toContain('Canvas table');
    // A reader of the text alone can still tell what is stored.
    expect(shownTables(result.text)).toEqual([]);
  });

  it('for a page over 8 MB says how many of its rows fit, and those come', async () => {
    const { store, table } = await openHours();
    const sql = `SELECT i::INTEGER AS i, name FROM range(20) t(i), (SELECT string_agg(location_name, '') AS name FROM ${table}, range(20000)) ORDER BY i`;
    const error = toldError(await ask(store, { sql }));
    expect(error).toMatchObject({
      code: ValidationError,
      message: 'These 20 rows hold 19.2 MB, and one call returns at most 8 MB.',
      data: {
        reason: 'result_too_large',
        recovery: { hint: 'Send limit 8 or lower, or select fewer columns.' },
      },
    });
    const page = await ask(store, { sql, limit: 8 });
    expect(page.structured).toMatchObject({ next_offset: 8, truncated: true });
    expect(page.structured.rows).toHaveLength(8);
    // The heading, the rule under it, and a line for each row with its whole name.
    const lines = page.text.split('\n').filter((line) => line.startsWith('|'));
    expect(lines.slice(2).map((line) => line.split('Capital').length - 1)).toEqual(
      Array(8).fill(60_000),
    );
  });

  it('without a turn says to send the same query again', async () => {
    stopClock('2026-12-24T08:00:00Z');
    const { store } = await openHours();
    const endless =
      'SELECT count(*) FROM range(1000000000) a, range(1000000000) b WHERE a.range % 7 = b.range % 5';
    const running = Array.from({ length: 10 }, () => ask(store, { sql: endless }));
    expect(toldError(await ask(store, { sql: 'SELECT 1' }))).toMatchObject({
      code: ServiceUnavailable,
      message: 'This server is running as many queries as it can.',
      data: {
        reason: 'sql_busy',
        retryable: true,
        recovery: { hint: 'Wait a few seconds, then send the same query again.' },
      },
    });
    await vi.advanceTimersByTimeAsync(45_000);
    const reasons = (await Promise.all(running)).map((result) => toldError(result).data.reason);
    expect(reasons).toEqual(['query_timeout', 'query_timeout', ...Array(8).fill('sql_busy')]);
  });

  it('for a table that is gone names it and the way to get it back', async () => {
    const { store } = await openHours();
    const error = toldError(await ask(store, { sql: 'SELECT * FROM df_AB12C_3DE4F' }));
    expect(error.message).toBe('No table named "df_AB12C_3DE4F" is stored.');
    expect(error.data.recovery?.hint).toBe(
      'The table expired, gave way to newer ones, or was never staged. Repeat the usgrid_get_prices, usgrid_get_load, or usgrid_get_generation call with stage set to true.',
    );
  });

  it('before anything is stored is the same one', async () => {
    const error = toldError(await ask(openTableStore(), { sql: 'SELECT 1' }));
    expect(error).toMatchObject({ code: NotFound, data: { reason: 'missing_table' } });
  });

  it('where staging is off names the way to page instead', async () => {
    const store = openTableStore({ provider: 'none' });
    const error = toldError(await ask(store, { sql: 'SELECT 1' }));
    expect(error).toMatchObject({
      code: ServiceUnavailable,
      data: {
        reason: 'canvas_unavailable',
        retryable: false,
        recovery: {
          hint: 'Staged tables are not available on this server. Call usgrid_get_prices, usgrid_get_load, or usgrid_get_generation without stage and page with offset.',
        },
      },
    });
  });

  it('for a query past its 45 seconds says to combine fewer rows, not to send it again', async () => {
    stopClock('2026-12-24T08:00:00Z');
    const { store } = await openHours();
    const running = ask(store, {
      sql: 'SELECT count(*) FROM range(1000000000) a, range(1000000000) b WHERE a.range % 7 = b.range % 5',
    });
    // Others are answered meanwhile, which also gives it the time to get under way.
    for (let turn = 0; turn < 5; turn++) await ask(store, { sql: 'SELECT 1' });
    await vi.advanceTimersByTimeAsync(45_000);
    expect(toldError(await running)).toMatchObject({
      code: Timeout,
      message: 'The query was stopped after 45 seconds.',
      data: {
        reason: 'query_timeout',
        retryable: false,
        recovery: {
          hint: 'Filter earlier, or join on interval_start plus location_id or region_id, so fewer rows are combined.',
        },
      },
    });
  });
});

describe('a caller who leaves', () => {
  it('ends the query with a cancellation, not an error of the SQL', async () => {
    const { store, table } = await openHours();
    const result = surfacesOf(
      await store.run(
        dataframeQueryTool,
        { sql: `SELECT * FROM ${table}` },
        { signal: AbortSignal.abort(new DOMException('The caller left.', 'AbortError')) },
      ),
    );
    expect(result.isError).toBe(true);
    expect(result.structured).toMatchObject({
      error: { code: JsonRpcErrorCode.RequestCancelled, message: 'The caller left.' },
    });
  });
});
