/**
 * @fileoverview Reading stored tables with SQL: pages that line up, statements in every shape a
 * caller writes, the refusals, and the time a query may take. DuckDB runs for real, as on a machine
 * in Seattle, eight hours from the UTC its times are in.
 * @module tests/services/canvas-bridge/queries
 */

import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JsonRpcErrorCode, McpError } from '@cyanheads/mcp-ts-core/errors';
import { afterAll, beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest';
import type { QueryPage } from '@/services/canvas-bridge/caller-sql.js';
import { restoreClockAfterEach, stopClock, utc } from '../../helpers/clock.js';
import { price, series } from '../../helpers/series.js';
import { openTableStore, type TableStore } from '../../helpers/table-store.js';

// DuckDB takes its clock from here once, when its first query runs.
beforeAll(() => vi.stubEnv('TZ', 'America/Los_Angeles'));
afterAll(() => vi.unstubAllEnvs());
restoreClockAfterEach();

/** 25 hours of 2026-11-01 in New York. The price is the number of the hour, so it says its place. */
async function openDay(): Promise<{ store: TableStore; table: string }> {
  const store = openTableStore();
  const { name } = await store.stage({
    kind: 'prices',
    queryParams: {},
    items: [
      {
        location: { id: 'CAPITL', market: 'NYISO', name: 'Capital (Zone F)' },
        marketType: 'day_ahead',
        timeZone: 'America/New_York',
        series: series(
          Array.from({ length: 25 }, (_, hour) => ({
            ...price('2026-11-01T04:00Z', 60, hour),
            startMs: utc('2026-11-01T04:00Z') + hour * 3_600_000,
          })),
        ),
      },
    ],
  });
  return { store, table: name };
}

const ask = (store: TableStore, sql: string, limit = 100, offset = 0): Promise<QueryPage> =>
  store.bridge.query(store.start(), sql, { limit, offset });

/** The error a statement ends in. */
const refusal = (store: TableStore, sql: string): Promise<McpError> =>
  ask(store, sql).then(
    ({ rows }) => {
      throw new Error(`Answered with ${rows.length} rows: ${sql}`);
    },
    (error: unknown) => {
      if (error instanceof McpError) return error;
      throw error;
    },
  );

const hours = ({ rows }: QueryPage): unknown[] => rows.map((row) => row.price);

describe('pages', () => {
  it('line up from first to last, and only the last says so', async () => {
    const { store, table } = await openDay();
    const sql = `SELECT price FROM ${table} ORDER BY price DESC`;
    const pages = [
      await ask(store, sql, 10),
      await ask(store, sql, 10, 10),
      await ask(store, sql, 10, 20),
    ];
    expect(pages.map(({ hasMore, rows }) => [rows.length, hasMore])).toEqual([
      [10, true],
      [10, true],
      [5, false],
    ]);
    expect(pages.flatMap(hours)).toEqual(Array.from({ length: 25 }, (_, index) => 24 - index));
  });

  it('end without an empty page after them when the rows fill the last one', async () => {
    const { store, table } = await openDay();
    const sql = `SELECT price FROM ${table} ORDER BY price`;
    expect((await ask(store, sql, 25)).hasMore).toBe(false);
    expect((await ask(store, sql, 24)).hasMore).toBe(true);
    expect(await ask(store, sql, 5, 20)).toEqual({
      columns: ['price'],
      rows: [20, 21, 22, 23, 24].map((hour) => ({ price: hour })),
      hasMore: false,
    });
    expect(hours(await ask(store, sql, 1, 24))).toEqual([24]);
  });

  it('past the end are empty and still name their columns', async () => {
    const { store, table } = await openDay();
    const past = await ask(store, `SELECT price, local_hour AS "at" FROM ${table}`, 10, 25);
    expect(past).toEqual({ columns: ['price', 'at'], rows: [], hasMore: false });
  });

  it("count inside a statement's own LIMIT and OFFSET", async () => {
    const { store, table } = await openDay();
    const sql = `SELECT price FROM ${table} ORDER BY price LIMIT 5 OFFSET 3`;
    expect(hours(await ask(store, sql, 2))).toEqual([3, 4]);
    expect(await ask(store, sql, 2, 4)).toMatchObject({ rows: [{ price: 7 }], hasMore: false });
  });

  it('reach the largest limit there is', async () => {
    const { store } = await openDay();
    const sql = 'SELECT i::INTEGER AS i FROM range(10001) t(i) ORDER BY i';
    const first = await ask(store, sql, 10_000);
    expect([first.rows.length, first.hasMore]).toEqual([10_000, true]);
    expect(await ask(store, sql, 10_000, 10_000)).toMatchObject({
      rows: [{ i: 10_000 }],
      hasMore: false,
    });
  });
});

describe('a statement', () => {
  it.each([
    ['a final semicolon', 'SELECT price FROM t ORDER BY price;'],
    ['several, on lines of their own', 'SELECT price FROM t ORDER BY price\n;\n;\n'],
    ['a comment at the end', 'SELECT price FROM t ORDER BY price -- first hours first'],
    ['a comment that ends in a semicolon', 'SELECT price FROM t ORDER BY price -- first; last;'],
    ['a comment after the semicolon', 'SELECT price FROM t ORDER BY price; -- first hours first'],
    ['a block comment after the semicolon', 'SELECT price FROM t ORDER BY price; /* done */'],
    ['a comment before it', '-- the day\nSELECT price FROM t ORDER BY price'],
    ['names in another case', 'select PRICE as price from T order by Price'],
    ['a CTE', 'WITH hours AS (SELECT price FROM t) SELECT * FROM hours ORDER BY price'],
    ['no SELECT word', 'FROM t SELECT price ORDER BY price'],
    ['brackets', '(SELECT price FROM t ORDER BY price)'],
    ['a window function', 'SELECT price FROM t QUALIFY row_number() OVER (ORDER BY price) <= 25'],
  ])('works with %s', async (_, sql) => {
    const { store, table } = await openDay();
    const page = await ask(store, sql.replace(/\bt\b/gi, table.toLowerCase()), 3);
    expect(hours(page)).toEqual([0, 1, 2]);
    expect(page.hasMore).toBe(true);
  });

  it('works with a comment after the semicolon that has a semicolon of its own', async () => {
    const { store, table } = await openDay();
    const sql = `SELECT price FROM ${table} ORDER BY price; -- low first; then high`;
    expect(hours(await ask(store, sql, 3))).toEqual([0, 1, 2]);
  });

  it('keeps semicolons and dashes that are text', async () => {
    const { store } = await openDay();
    expect(await ask(store, "SELECT 'x; -- ' AS a, ';' AS b;")).toMatchObject({
      rows: [{ a: 'x; -- ', b: ';' }],
    });
  });

  it('finds an hour by its UTC time, pasted from a result in any of its forms', async () => {
    const { store, table } = await openDay();
    // The second 01:00 of the day in New York.
    for (const condition of [
      "interval_start = '2026-11-01T06:00:00Z'",
      "interval_start = '2026-11-01 06:00:00'",
      "interval_start_local = '2026-11-01T01:00:00-05:00'",
      "interval_start BETWEEN '2026-11-01T05:30:00Z' AND '2026-11-01T06:30:00Z'",
      "local_date = '2026-11-01' AND local_hour = 1 AND interval_start > '2026-11-01T05:00:00Z'",
    ]) {
      const page = await ask(store, `SELECT price FROM ${table} WHERE ${condition}`);
      expect([condition, hours(page)]).toEqual([condition, [2]]);
    }
  });

  it('compares interval_start with a time that has a zone as the tool describes, on any machine', async () => {
    const { store, table } = await openDay();
    // `now()` is such a time. Without the last words, the machine's own zone would count.
    const page = await ask(
      store,
      `SELECT price FROM ${table} WHERE interval_start = TIMESTAMPTZ '2026-11-01 06:00:00+00' AT TIME ZONE 'UTC'`,
    );
    expect(hours(page)).toEqual([2]);
  });

  it('gives two columns of one name a name each, and loses neither value', async () => {
    const { store, table } = await openDay();
    const page = await ask(
      store,
      `SELECT a.price, b.price, 7 AS price_1 FROM ${table} a JOIN ${table} b ON a.price = b.price - 1 ORDER BY a.price`,
      1,
    );
    expect(page.columns).toHaveLength(3);
    expect(new Set(page.columns).size).toBe(3);
    expect(Object.values(page.rows[0] ?? {}).sort()).toEqual([0, 1, 7]);
  });

  it('keeps a column name that has to be quoted', async () => {
    const { store, table } = await openDay();
    const names = ['price ($/MWh)', 'a|b', "O'Hare", 'select', '2026', 'Größe', 'constructor'];
    const page = await ask(
      store,
      `SELECT ${names.map((name) => `price AS "${name}"`).join(', ')} FROM ${table} WHERE price = 9`,
    );
    expect(page.columns).toEqual(names);
    expect(page.rows.map((row) => names.map((name) => row[name]))).toEqual([names.map(() => 9)]);
  });
});

/**
 * By what each tries. `T` stands for a stored table, `DIR` for a directory with `secret.csv` in it.
 */
const REFUSED: Record<string, readonly [reason: string, sql: string][]> = {
  'to change what is stored': [
    ['non_select_statement', 'DELETE FROM T'],
    ['non_select_statement', 'UPDATE T SET price = 0'],
    ['non_select_statement', 'INSERT INTO T SELECT * FROM T'],
    ['non_select_statement', 'DROP TABLE T;'],
    ['non_select_statement', 'ALTER TABLE T DROP COLUMN price'],
    ['non_select_statement', 'TRUNCATE T'],
    ['non_select_statement', 'CREATE TABLE copied AS SELECT * FROM T'],
    ['non_select_statement', 'CREATE OR REPLACE VIEW v AS SELECT 1'],
    ['multi_statement', 'SELECT 1; DROP TABLE T'],
    ['multi_statement', 'SELECT 1; SELECT 2'],
    ['invalid_sql', 'SELECT 1) ; DROP TABLE T; --'],
  ],
  'to write or read a file': [
    ['non_select_statement', "COPY T TO 'DIR/out.csv'"],
    ['non_select_statement', "COPY (SELECT * FROM T) TO 'DIR/out.parquet' (FORMAT parquet)"],
    ['non_select_statement', "EXPORT DATABASE 'DIR/out'"],
    ['non_select_statement', "ATTACH 'DIR/out.duckdb' AS other"],
    ['sql_read_only', "SELECT * FROM 'DIR/secret.csv'"],
    ['sql_read_only', 'SELECT * FROM "DIR/secret.csv"'],
    ['denied_function', "SELECT * FROM read_csv('DIR/secret.csv')"],
    ['denied_function', "SELECT * FROM read_csv_auto('DIR/secret.csv')"],
    ['denied_function', "SELECT content FROM read_text('DIR/secret.csv')"],
    ['denied_function', "SELECT (SELECT content FROM read_text('DIR/secret.csv')) AS a FROM T"],
    ['denied_function', "WITH f AS (SELECT * FROM read_blob('DIR/secret.csv')) SELECT * FROM f"],
    ['denied_function', "SELECT * FROM glob('DIR/*')"],
    ['denied_function', "SELECT * FROM read_parquet('https://example.com/x.parquet')"],
  ],
  'to see what else is there': [
    ['system_catalog_access', 'SELECT table_name FROM information_schema.tables'],
    ['system_catalog_access', 'SELECT table_name FROM "Information_Schema"."tables"'],
    ['system_catalog_access', 'SELECT * FROM duckdb_tables()'],
    ['system_catalog_access', 'SELECT * FROM duckdb_columns'],
    ['system_catalog_access', 'SELECT name FROM sqlite_master'],
    ['system_catalog_access', 'SELECT * FROM pg_catalog.pg_tables'],
    ['system_catalog_access', 'WITH s AS (FROM duckdb_settings()) SELECT * FROM s'],
    ['system_catalog_access', 'CALL duckdb_tables()'],
    ['plan_operator_not_allowed', 'SHOW TABLES'],
    ['plan_operator_not_allowed', 'SHOW ALL TABLES'],
    ['denied_function', "SELECT current_setting('temp_directory')"],
    ['non_select_statement', 'PRAGMA database_list'],
  ],
  'to change the engine': [
    ['non_select_statement', "SET memory_limit = '64GB'"],
    ['non_select_statement', 'INSTALL httpfs'],
    ['non_select_statement', 'LOAD httpfs'],
  ],
  'without being a SELECT that can run': [
    ['sql_parse_error', '   '],
    ['sql_parse_error', '-- nothing here'],
    ['sql_parse_error', 'what was the highest price?'],
    ['sql_parse_error', 'SELEC price FROM T'],
    ['sql_parse_error', '/* prices */ selct price FROM T'],
    ['invalid_sql', 'SELECT price FROM T WHERE price > $1'],
    ['invalid_sql', 'SELECT price FROM T WHERE price > ?'],
    ['invalid_sql', 'SELECT 1) UNION ALL (SELECT 2'],
    ['invalid_sql', 'SELECT price FROM T) LIMIT 1 --'],
    ['invalid_sql', 'SELECT price FROM T WHERE'],
    ['invalid_sql', 'SELECT price FROM T /* no end'],
    ['invalid_sql', 'SELECT prise FROM T'],
    ['invalid_sql', 'SELECT no_such(price) FROM T'],
    ['sql_execution_error', 'SELECT market::INTEGER FROM T'],
    ['missing_table', 'SELECT * FROM df_ZZZZZ_ZZZZZ'],
    ['missing_table', 'SELECT * FROM prices'],
  ],
};

describe('a statement that tries', () => {
  it.each(Object.entries(REFUSED))(
    '%s is refused by name, and nothing is touched',
    async (_, all) => {
      const dir = mkdtempSync(join(tmpdir(), 'us-grid-queries-'));
      onTestFinished(() => rmSync(dir, { recursive: true }));
      writeFileSync(join(dir, 'secret.csv'), 'word\nhunter2\n');
      const { store, table } = await openDay();
      const outcomes: string[] = [];
      for (const [, sql] of all) {
        const error = await refusal(store, sql.replace(/\bT\b/g, table).replaceAll('DIR', dir));
        outcomes.push(`${error.data?.reason} for ${sql}`);
        const said = JSON.stringify([error.message, error.data]);
        expect(said).not.toContain('hunter2');
        // The framework can't know what this server calls the tool.
        expect(said).not.toContain('dataframe-describe tool');
      }
      expect(outcomes).toEqual(all.map(([reason, sql]) => `${reason} for ${sql}`));
      expect(readdirSync(dir)).toEqual(['secret.csv']);
      expect(await ask(store, `SELECT sum(price) AS total FROM ${table}`)).toMatchObject({
        rows: [{ total: 300 }],
      });
    },
  );

  it('is told what is wrong in the words it was sent', async () => {
    const { store, table } = await openDay();
    const misspelled = await refusal(store, `SELECT prise FROM ${table}`);
    expect(misspelled).toMatchObject({
      code: JsonRpcErrorCode.ValidationError,
      message: expect.stringContaining('"prise" not found'),
      data: { recovery: { hint: expect.stringContaining('usgrid_dataframe_describe') } },
    });
    // The columns are asked for with a word before it that the caller never sees.
    for (const sql of [`SELECT prise FROM ${table}`, `SELECT price FROM ${table} WHERE`]) {
      const { message } = await refusal(store, sql);
      expect(message).toContain(`LINE 1: ${sql}`);
      expect(message).not.toContain('DESCRIBE');
      // DuckDB's line of carets lines up with nothing once spaces are written as `&#32;`.
      expect(message).not.toContain('^');
    }
  });

  it('is told of a value that can’t be converted by the value and its column', async () => {
    const { store, table } = await openDay();
    const sql = `SELECT CAST(location_name AS DOUBLE) FROM ${table}`;
    const { message } = await refusal(store, sql);
    expect(message).toMatch(
      /Could not convert string 'Capital \(Zone F\)' to DOUBLE .*location_name$/,
    );
  });

  it('is told that a word is no SQL, that it is empty, or that a value was left out', async () => {
    const { store, table } = await openDay();
    const said = async (sql: string) => (await refusal(store, sql)).message;
    expect(await said(`SELEC price FROM ${table}`)).toBe(
      'The SQL could not be parsed: no statement starts with "SELEC".',
    );
    expect(await said(' -- later\n')).toBe('The SQL has no statement in it.');
    expect(await said(`SELECT price FROM ${table}\0`)).toBe('The SQL has a NUL character in it.');
    expect(await said(`SELECT price FROM ${table} WHERE price > $1`)).toBe(
      'The SELECT has a parameter, such as ? or $1, and this tool takes no values for one.',
    );
  });

  it('keeps a bracket that is in a string, a name, or a comment', async () => {
    const { store } = await openDay();
    const sql = `SELECT ') (' AS "a)" /* ) */ -- )\n`;
    expect(await ask(store, sql)).toMatchObject({ rows: [{ 'a)': ') (' }] });
    expect(await ask(store, 'SELECT $$)$$ AS a')).toMatchObject({ rows: [{ a: ')' }] });
  });

  it('is told which table is missing, and gets no hint that names the framework', async () => {
    const { store, table } = await openDay();
    const error = await refusal(store, `SELECT * FROM ${table} JOIN df_ZZZZZ_ZZZZZ USING (market)`);
    expect(error).toMatchObject({
      code: JsonRpcErrorCode.NotFound,
      message: 'No table named "df_ZZZZZ_ZZZZZ" is stored.',
      literals: ['df_ZZZZZ_ZZZZZ'],
    });
    // The tool's own recovery fills this in.
    expect(error.data).not.toHaveProperty('recovery');
  });

  it('to read before anything is stored hears that no table is', async () => {
    const store = openTableStore();
    expect(await refusal(store, 'SELECT 1')).toMatchObject({
      code: JsonRpcErrorCode.NotFound,
      message: 'No table is stored.',
      data: { reason: 'missing_table' },
    });
  });
});

describe('the time a query may take', () => {
  /** Never done within the time limit. */
  const ENDLESS =
    'SELECT count(*) FROM range(1000000000) a, range(1000000000) b WHERE a.range % 7 = b.range % 5';

  /** Starts it, and lets the store answer others until it must be under way. */
  async function startEndless(store: TableStore, signal?: AbortSignal) {
    let isOver = false;
    const ended = store.bridge
      .query(store.start(signal && { signal }), ENDLESS, { limit: 1, offset: 0 })
      .catch((error: unknown) => error)
      .finally(() => {
        isOver = true;
      });
    for (let turn = 0; turn < 5; turn++) await ask(store, 'SELECT 1');
    return { ended, isOver: () => isOver };
  }

  it('is 45 seconds, after which the store answers others as before', async () => {
    stopClock('2026-12-24T08:00:00Z');
    const { store, table } = await openDay();
    const { ended, isOver } = await startEndless(store);
    await vi.advanceTimersByTimeAsync(44_999);
    await ask(store, 'SELECT 1');
    expect(isOver()).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await ended).toMatchObject({
      code: JsonRpcErrorCode.Timeout,
      message: 'The query was stopped after 45 seconds.',
      data: { reason: 'query_timeout' },
    });
    expect(hours(await ask(store, `SELECT max(price) AS price FROM ${table}`))).toEqual([24]);
  });

  it("ends when the caller leaves, with the caller's own reason", async () => {
    const { store, table } = await openDay();
    const caller = new AbortController();
    const { ended } = await startEndless(store, caller.signal);
    const gone = new DOMException('The caller left.', 'AbortError');
    caller.abort(gone);
    expect(await ended).toBe(gone);
    expect(hours(await ask(store, `SELECT min(price) AS price FROM ${table}`))).toEqual([0]);
  });
});
