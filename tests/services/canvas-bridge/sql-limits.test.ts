/**
 * @fileoverview What one statement may take: the functions it may call, the ways it may group, the
 * size of its page, and its turn beside the statements of others. DuckDB runs for real.
 * @module tests/services/canvas-bridge/sql-limits
 */

import { JsonRpcErrorCode, McpError } from '@cyanheads/mcp-ts-core/errors';
import { describe, expect, it, vi } from 'vitest';
import type { QueryPage } from '@/services/canvas-bridge/caller-sql.js';
import { FUELS } from '@/services/grid/fuels.js';
import type { GenerationRow } from '@/services/grid/types.js';
import { restoreClockAfterEach, stopClock, utc } from '../../helpers/clock.js';
import { price, series } from '../../helpers/series.js';
import { openTableStore, type TableStore } from '../../helpers/table-store.js';

restoreClockAfterEach();

/** Three hours of one zone, priced 10, 20, and 30. */
async function openHours(): Promise<{ store: TableStore; table: string }> {
  const store = openTableStore();
  const { name } = await store.stage({
    kind: 'prices',
    queryParams: {},
    items: [
      {
        location: { id: 'CAPITL', market: 'NYISO', name: 'Capital' },
        marketType: 'day_ahead',
        timeZone: 'America/New_York',
        series: series([
          price('2026-12-01T05:00Z', 60, 10),
          price('2026-12-01T06:00Z', 60, 20),
          price('2026-12-01T07:00Z', 60, 30),
        ]),
      },
    ],
  });
  return { store, table: name };
}

const ask = (store: TableStore, sql: string, limit = 100, offset = 0): Promise<QueryPage> =>
  store.bridge.query(store.start(), sql, { limit, offset });

/** The error a statement ends in. */
const refusal = (store: TableStore, sql: string, limit?: number): Promise<McpError> =>
  ask(store, sql, limit).then(
    ({ rows }) => {
      throw new Error(`Answered with ${rows.length} rows: ${sql}`);
    },
    (error: unknown) => {
      if (error instanceof McpError) return error;
      throw error;
    },
  );

const hintOf = ({ data }: McpError): unknown => (data?.recovery as { hint?: unknown })?.hint;

describe('a function', () => {
  it.each([
    ['repeat', "SELECT repeat('x', 3)"],
    ['repeat', `SELECT "REPEAT"('x', 3)`],
    ['repeat', "SELECT main.repeat('x', 3)"],
    ['repeat', "SELECT 'x'.repeat(3)"],
    ['repeat', "SELECT upper(concat('a', repeat('x', 3)))"],
    ['repeat', 'WITH a AS (SELECT repeat(location_name, 3) AS b FROM T) SELECT * FROM a'],
    ['repeat', "SELECT price FROM T WHERE location_name = repeat('x', 3)"],
    ['repeat', "SELECT price FROM T ORDER BY repeat('x', price::INTEGER)"],
    ['repeat', "SELECT * FROM range(strlen(repeat('x', 3)))"],
    ['repeat', "SELECT list_transform([1, 2], lambda x: repeat('x', x))"],
    ['repeat_row', 'SELECT * FROM repeat_row(1, num_rows = 3)'],
    ['list_resize', 'SELECT list_resize([1], 3)'],
    ['array_resize', 'SELECT array_resize([1], 3)'],
    ['list_reduce', "SELECT list_reduce(['a', 'b'], lambda x, y: x || y)"],
    ['reduce', "SELECT reduce(['a', 'b'], lambda x, y: x || y)"],
    ['bitstring', "SELECT bitstring('01', 8)"],
    ['bitstring_agg', 'SELECT bitstring_agg(local_hour, 0, 23) FROM T'],
    ['json_pretty', `SELECT json_pretty('{"a": 1}')`],
    ['duckdb_format_sql', "SELECT duckdb_format_sql('SELECT 1')"],
    ['equi_width_bins', 'SELECT equi_width_bins(0, 10, 2, true)'],
    ['histogram_values', 'SELECT * FROM histogram_values(T, price)'],
    ['histogram', 'SELECT * FROM histogram(T, price)'],
    ['approx_top_k', 'SELECT approx_top_k(price, 3) FROM T'],
    ['list_aggregate', "SELECT list_aggregate([1, 2], 'sum')"],
    ['sleep_ms', 'SELECT sleep_ms(1)'],
    ['query', "SELECT * FROM query('SELECT 1')"],
    ['json_serialize_plan', "SELECT json_serialize_plan('SELECT 1')"],
  ])('%s is refused in: %s', async (name, sql) => {
    const { store, table } = await openHours();
    const error = await refusal(store, sql.replace(/\bT\b/g, table));
    expect(error).toMatchObject({
      code: JsonRpcErrorCode.ValidationError,
      message: expect.stringContaining(`${name}()`),
      data: { reason: 'denied_function' },
    });
  });

  it('that counts in place of a table is refused elsewhere, with the way to write it', async () => {
    const { store } = await openHours();
    for (const sql of [
      'SELECT unnest(range(3)) AS i',
      'SELECT len(range(3)) AS n',
      "SELECT unnest(generate_series(TIMESTAMP '2026-12-01', TIMESTAMP '2026-12-02', INTERVAL 1 HOUR))",
    ]) {
      const error = await refusal(store, sql);
      expect(error.data?.reason).toBe('denied_function');
      expect(hintOf(error)).toMatch(/FROM (range|generate_series)\(/);
    }
    expect((await ask(store, 'SELECT i::INTEGER AS i FROM range(3) t(i)')).rows).toEqual([
      { i: 0 },
      { i: 1 },
      { i: 2 },
    ]);
    const hours = await ask(
      store,
      "SELECT h FROM generate_series(TIMESTAMP '2026-12-01', TIMESTAMP '2026-12-02', INTERVAL 1 HOUR) AS t(h)",
    );
    expect(hours.rows).toHaveLength(25);
    expect(hours.rows[1]).toEqual({ h: '2026-12-01 01:00:00' });
  });

  it('that pads or formats takes a size written out, up to 1,000', async () => {
    const { store, table } = await openHours();
    const from = `FROM ${table} WHERE price = 10`;
    const works: [string, unknown][] = [
      ["lpad(local_hour::VARCHAR, 2, '0')", '00'],
      ["rpad('ab', 4, '.')", 'ab..'],
      ["strlen(lpad('x', 1000, '-'))::INTEGER", 1000],
      ["printf('%.2f USD', price)", '10.00 USD'],
      ["printf('%05d', 42)", '00042'],
      ["format('{:.1f}', price)", '10.0'],
      ["format('{:>1000}', 'x').strlen()::INTEGER", 1000],
    ];
    for (const [expression, value] of works) {
      expect([expression, (await ask(store, `SELECT ${expression} AS a ${from}`)).rows]).toEqual([
        expression,
        [{ a: value }],
      ]);
    }
    for (const expression of [
      "lpad('x', 1001, '-')",
      "rpad('x', price::INTEGER, '-')",
      "lpad('x', 10 * 10, '-')",
      "printf('%1001d', 1)",
      "printf('%*d', 9, 1)",
      'printf(location_name, 1)',
      "format('{:>1001}', 'x')",
      "format('{:{}}', 'x', 9)",
      "format(concat('{:', '9}'), 'x')",
    ]) {
      const error = await refusal(store, `SELECT ${expression} AS a ${from}`);
      expect([expression, error.data?.reason]).toEqual([expression, 'denied_function']);
      expect(error.message).toContain('1,000');
    }
  });

  it('for analysis works as in DuckDB', async () => {
    const { store, table } = await openHours();
    const works: [string, unknown][] = [
      ['median(price)', 20],
      ['quantile_cont(price, 0.9)', 28],
      ['round(stddev_samp(price), 2)', 10],
      ['arg_max(local_hour, price)', 2],
      ["string_agg(price::INTEGER::VARCHAR, ', ' ORDER BY price)", '10, 20, 30'],
      ['list(price ORDER BY price)', [10, 20, 30]],
      ['list_sum(list(price))', 60],
      ['list_filter(list(price ORDER BY price), lambda x: x > 15)', [20, 30]],
      ['histogram(local_hour)', [0, 1, 2].map((key) => ({ key, value: '1' }))],
      ['count(*) FILTER (WHERE price > 15)', '2'],
      ['bar(max(price), 0, 60, 4)', '██  '],
      ["strftime(max(interval_start), '%b %-d, %H:%M')", 'Dec 1, 07:00'],
      ["date_trunc('day', max(interval_start))::VARCHAR", '2026-12-01 00:00:00'],
      ["concat(round(max(price) / sum(price) * 100, 0)::INTEGER, '%')", '50%'],
    ];
    for (const [expression, value] of works) {
      expect([
        expression,
        (await ask(store, `SELECT ${expression} AS a FROM ${table}`)).rows,
      ]).toEqual([expression, [{ a: value }]]);
    }
  });

  it('named only in a string, a comment, or a column is not a call', async () => {
    const { store } = await openHours();
    const sql = `SELECT 'repeat(1)' AS a, 2 AS repeat /* repeat('x', 3) */ -- sleep_ms(1)`;
    expect((await ask(store, sql)).rows).toEqual([{ a: 'repeat(1)', repeat: 2 }]);
  });
});

describe('grouping', () => {
  const HOURS = Array.from({ length: 7 }, (_, index) => `local_hour + ${index}`);
  const cube = (table: string, count: number) =>
    `SELECT count(*) AS n FROM ${table} GROUP BY CUBE (${HOURS.slice(0, count).join(', ')})`;

  it('works in up to 64 ways at once', async () => {
    const { store, table } = await openHours();
    // The empty set is one group, and each of the 63 others has the three hours.
    expect((await ask(store, cube(table, 6), 1000)).rows).toHaveLength(1 + 63 * 3);
    const totals = await ask(
      store,
      `SELECT local_hour, sum(price) AS usd FROM ${table} GROUP BY ROLLUP (local_hour) ORDER BY local_hour NULLS LAST`,
    );
    expect(totals.rows.map(({ usd }) => usd)).toEqual([10, 20, 30, 60]);
  });

  it('is refused in more ways, whether one GROUP BY or several ask for them', async () => {
    const { store, table } = await openHours();
    for (const sql of [
      cube(table, 7),
      `${cube(table, 6)} UNION ALL ${cube(table, 1)}`,
      `SELECT count(*) FROM ${table} GROUP BY CUBE (${HOURS.slice(0, 4)}), CUBE (${HOURS.slice(4)})`,
    ]) {
      const error = await refusal(store, sql);
      expect(error).toMatchObject({
        code: JsonRpcErrorCode.ValidationError,
        message: expect.stringContaining('64'),
        data: { reason: 'invalid_sql' },
      });
      expect(hintOf(error)).toContain('GROUPING SETS');
    }
  });
});

describe('a page', () => {
  it('has up to 500 columns', async () => {
    const { store } = await openHours();
    const columns = (count: number) =>
      `SELECT ${Array.from({ length: count }, (_, index) => `${index} AS c${index}`).join(', ')}`;
    const page = await ask(store, columns(500));
    expect(page.columns).toHaveLength(500);
    expect(page.rows[0]).toMatchObject({ c0: 0, c499: 499 });
    expect(await refusal(store, columns(501))).toMatchObject({
      code: JsonRpcErrorCode.ValidationError,
      message: 'The SELECT returns more than 500 columns, the most one call returns.',
      data: { reason: 'result_too_large' },
    });
  });

  it('holds 10,000 rows of the widest table there is, every column filled', async () => {
    const store = openTableStore();
    const start = utc('2025-01-01T05:00Z');
    const mw = Object.fromEntries(FUELS.map((fuel, index) => [fuel, 10_000.25 + index]));
    const { name } = await store.stage({
      kind: 'generation',
      queryParams: {},
      items: [
        {
          region: { key: 'MISO', name: 'MISO', timeZone: 'Etc/GMT+5' },
          series: series<GenerationRow>(
            Array.from({ length: 10_000 }, (_, index) => ({
              startMs: start + index * 300_000,
              lengthSec: 300,
              mw,
              importsMw: -1234.5,
            })),
          ),
        },
      ],
    });
    const page = await ask(store, `SELECT * FROM ${name} ORDER BY interval_start`, 10_000);
    expect(page.rows).toHaveLength(10_000);
    expect(page.hasMore).toBe(false);
    expect(page.rows.at(-1)).toMatchObject({
      interval_start: '2025-02-04 22:15:00',
      imports_mw: -1234.5,
    });
  });

  it('over 8 MB is refused, with the limit that fits', async () => {
    const { store, table } = await openHours();
    const long = `(SELECT string_agg(location_name, '') AS name FROM ${table}, range(5000))`;
    const sql = `SELECT i::INTEGER AS i, name FROM range(200) t(i), ${long} ORDER BY i`;
    const error = await refusal(store, sql, 200);
    expect(error).toMatchObject({
      code: JsonRpcErrorCode.ValidationError,
      data: { reason: 'result_too_large' },
    });
    expect(error.message).toMatch(
      /^These 200 rows hold 21 MB, and one call returns at most 8 MB\.$/,
    );
    const fits = Number(/limit (\d+)/.exec(String(hintOf(error)))?.[1]);
    const page = await ask(store, sql, fits);
    expect(page).toMatchObject({ hasMore: true });
    expect(page.rows).toHaveLength(fits);
    expect(page.rows[0]?.name).toHaveLength(105_000);
    expect((await refusal(store, sql, fits + 1)).data?.reason).toBe('result_too_large');
  });

  it('of one row over 8 MB is refused, with the way to shorten it', async () => {
    const { store, table } = await openHours();
    const sql = `SELECT string_agg(location_name, '') AS name FROM ${table}, range(400000)`;
    const error = await refusal(store, sql);
    expect(error.message).toBe(
      'The first row of this page holds 8.4 MB, and one call returns at most 8 MB.',
    );
    expect(hintOf(error)).toContain('left(');
  });
});

describe('statements at the same time', () => {
  /** Never done within the time limit. */
  const ENDLESS =
    'SELECT count(*) FROM range(1000000000) a, range(1000000000) b WHERE a.range % 7 = b.range % 5';

  /** Long enough for a statement that has its turn to be answered: another store answers several. */
  async function letOthersRun(): Promise<void> {
    const { store } = await openHours();
    for (let turn = 0; turn < 10; turn++) await ask(store, 'SELECT 1');
  }

  /** What became of a statement, in a word, once it is over. */
  const follow = (store: TableStore, sql: string, signal?: AbortSignal) => {
    const outcome = { now: 'open' };
    const over = store.bridge
      .query(store.start(signal && { signal }), sql, { limit: 1, offset: 0 })
      .then(
        () => 'answered',
        (error: McpError) => String(error.data?.reason ?? error.name),
      )
      .then((word) => {
        outcome.now = word;
        return word;
      });
    return { outcome, over };
  };

  it('are two, and the next is answered once one of them ends', async () => {
    stopClock('2026-12-24T08:00:00Z');
    const { store } = await openHours();
    const caller = new AbortController();
    const running = [follow(store, ENDLESS, caller.signal), follow(store, ENDLESS)];
    const next = follow(store, 'SELECT 1');
    await vi.advanceTimersByTimeAsync(5_000);
    await letOthersRun();
    expect(next.outcome.now).toBe('open');
    caller.abort(new DOMException('The caller left.', 'AbortError'));
    expect(await running[0]?.over).toBe('AbortError');
    expect(await next.over).toBe('answered');
    await vi.advanceTimersByTimeAsync(40_000);
    expect(await running[1]?.over).toBe('query_timeout');
  });

  it('leave eight more to wait, 15 seconds at most, and turn the others away', async () => {
    stopClock('2026-12-24T08:00:00Z');
    const { store } = await openHours();
    const running = [follow(store, ENDLESS), follow(store, ENDLESS)];
    const waiting = Array.from({ length: 8 }, () => follow(store, 'SELECT 1'));
    const error = await refusal(store, 'SELECT 1');
    expect(error).toMatchObject({
      code: JsonRpcErrorCode.ServiceUnavailable,
      message: 'This server is running as many queries as it can.',
      data: { reason: 'sql_busy' },
    });
    await vi.advanceTimersByTimeAsync(14_999);
    await letOthersRun();
    expect(waiting.map(({ outcome }) => outcome.now)).toEqual(Array(8).fill('open'));
    await vi.advanceTimersByTimeAsync(1);
    expect(await Promise.all(waiting.map(({ over }) => over))).toEqual(Array(8).fill('sql_busy'));
    await vi.advanceTimersByTimeAsync(30_000);
    expect(await Promise.all(running.map(({ over }) => over))).toEqual([
      'query_timeout',
      'query_timeout',
    ]);
    // Their turns are free again.
    expect((await ask(store, 'SELECT 1 AS a')).rows).toEqual([{ a: 1 }]);
  });

  it('let a caller who waits leave, and keep its place for no one', async () => {
    stopClock('2026-12-24T08:00:00Z');
    const { store } = await openHours();
    const running = [follow(store, ENDLESS), follow(store, ENDLESS)];
    const caller = new AbortController();
    const gone = new DOMException('The caller left.', 'AbortError');
    const waiting = store.bridge.query(store.start({ signal: caller.signal }), 'SELECT 1', {
      limit: 1,
      offset: 0,
    });
    caller.abort(gone);
    await expect(waiting).rejects.toBe(gone);
    await vi.advanceTimersByTimeAsync(45_000);
    await Promise.all(running.map(({ over }) => over));
    expect((await ask(store, 'SELECT 1 AS a')).rows).toEqual([{ a: 1 }]);
  });

  it('that failed give their turns back', async () => {
    const { store } = await openHours();
    for (let turn = 0; turn < 12; turn++) {
      expect((await refusal(store, 'SELECT nothing')).data?.reason).toBe('invalid_sql');
    }
    expect((await ask(store, 'SELECT 1 AS a')).rows).toEqual([{ a: 1 }]);
  });
});
