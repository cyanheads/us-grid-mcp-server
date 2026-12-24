/**
 * @fileoverview How long a text one statement may build, as read from the statement itself. DuckDB
 * runs for real.
 * @module tests/services/canvas-bridge/text-size
 */

import { JsonRpcErrorCode, McpError } from '@cyanheads/mcp-ts-core/errors';
import { describe, expect, it } from 'vitest';
import { price, series } from '../../helpers/series.js';
import { openTableStore, type TableStore } from '../../helpers/table-store.js';

/** Three hours of one zone, priced 10, 20, and 30. In the statements below, the table is `T`. */
async function openHours(): Promise<(sql: string) => Promise<unknown[]>> {
  const store: TableStore = openTableStore();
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
  return async (sql) => {
    const page = { limit: 100, offset: 0 };
    return (await store.bridge.query(store.start(), sql.replace(/\bT\b/g, name), page)).rows;
  };
}

/** `make` applied to `seed` so many times, one call inside the other. */
const nested = (seed: string, times: number, make: (inner: string) => string): string =>
  Array.from({ length: times }).reduce<string>((inner) => make(inner), seed);

const times = (count: number, text: string, separator = ''): string =>
  Array<string>(count).fill(text).join(separator);

const REPLACE = `replace(replace(location_name, 'a', '${times(40, 'b')}'), 'b', '${times(40, 'c')}')`;

describe('a statement that multiplies a text past the limit', () => {
  it.each([
    ['replace() in replace()', `SELECT ${REPLACE} AS a FROM T`],
    ['in a filter', `SELECT price FROM T WHERE length(${REPLACE}) > 5`],
    ['in an order', `SELECT price FROM T ORDER BY ${REPLACE}`],
    ['in an aggregate', `SELECT max(${REPLACE}) AS a FROM T`],
    [
      'in a table function',
      `SELECT * FROM T, unnest([length(${nested('location_name', 11, (s) => `hex(${s})`)})])`,
    ],
    [
      'replace() by a column, in steps',
      `SELECT replace(b, 'a', location_id) AS c FROM (SELECT location_id, replace(location_name, 'a', location_name) AS b FROM T)`,
    ],
    [
      'regexp_replace() of every match',
      `SELECT ${nested('location_name', 2, (s) => `regexp_replace(${s}, 'a', '${times(40, 'a')}', 'g')`)} AS a FROM T`,
    ],
    [
      'regexp_replace() by its own match',
      `SELECT ${nested('location_name', 2, (s) => `regexp_replace(${s}, '.*', '${times(40, '\\0')}')`)} AS a FROM T`,
    ],
    [
      'format() of one value many times',
      `SELECT ${nested('location_name', 2, (s) => `format('${times(40, '{0}')}', ${s})`)} AS a FROM T`,
    ],
    ['hex()', `SELECT ${nested('location_name', 10, (s) => `hex(${s})`)} AS a FROM T`],
    ['bin()', `SELECT ${nested('location_name', 4, (s) => `bin(${s})`)} AS a FROM T`],
    [
      'casts to BIT',
      `SELECT ${nested('location_name', 4, (s) => `${s}::BLOB::BIT::VARCHAR`)} AS a FROM T`,
    ],
    [
      'to_json()',
      `SELECT ${nested('location_name', 10, (s) => `to_json(${s})::VARCHAR`)} AS a FROM T`,
    ],
    [
      'lists in lists',
      `SELECT ${nested('location_name', 10, (s) => `[${s}]::VARCHAR`)} AS a FROM T`,
    ],
    [
      '|| in steps',
      `${nested('SELECT location_name AS s FROM T', 10, (q) => `SELECT s || s AS s FROM (${q})`)}`,
    ],
    [
      '|| from one CTE to the next',
      `WITH c0 AS (SELECT location_name AS s FROM T), ${Array.from({ length: 10 }, (_, i) => `c${i + 1} AS (SELECT s || s AS s FROM c${i})`).join(', ')} SELECT s FROM c10`,
    ],
    [
      '|| from one alias to the next',
      `SELECT location_name AS s0, ${Array.from({ length: 10 }, (_, i) => `s${i} || s${i} AS s${i + 1}`).join(', ')} FROM T`,
    ],
    [
      '|| from one lateral join to the next',
      `SELECT s10 FROM (SELECT location_name AS s0 FROM T), ${Array.from({ length: 10 }, (_, i) => `LATERAL (SELECT s${i} || s${i} AS s${i + 1})`).join(', ')}`,
    ],
    [
      'recursion',
      `WITH RECURSIVE r AS (SELECT location_name AS s, 1 AS i FROM T UNION ALL SELECT s || s, i + 1 FROM r WHERE i < 5) SELECT concat(${times(6, 's', ', ')}) AS a FROM r`,
    ],
    [
      'an aggregated text, many times',
      `SELECT concat(${times(12, 's', ', ')}) AS a FROM (SELECT string_agg(location_name, ', ') AS s FROM T)`,
    ],
    [
      'every column, twice',
      'SELECT concat(*COLUMNS(*)) AS a FROM (SELECT concat(*COLUMNS(*)) AS a FROM T)',
    ],
    ['a sort key', `SELECT ${nested('location_name', 3, (s) => `collate_de(${s})`)} AS a FROM T`],
    [
      'lists added in steps',
      nested('SELECT [location_name] AS s FROM T', 10, (q) => `SELECT s + s AS s FROM (${q})`),
    ],
    [
      'a lambda in a lambda',
      `SELECT ${nested('[location_name]', 10, (s) => `list_transform(${s}, lambda x: x || x)`)} AS a FROM T`,
    ],
    [
      'a lambda that brings in a column',
      `SELECT ${nested('string_split(location_name, NULL)', 3, (s) => `list_transform(${s}, lambda x: x || location_name || location_id)`)} AS a FROM T`,
    ],
    [
      'a separator between characters',
      `SELECT ${nested('location_name', 2, (s) => `array_to_string(string_split(${s}, ''), '${times(100, '-')}')`)} AS a FROM T`,
    ],
  ])('is refused: %s', async (_, sql) => {
    const ask = await openHours();
    const error = await ask(sql).then(
      (rows) => `answered with ${rows.length} rows`,
      (reason: unknown) => reason,
    );
    expect(error).toBeInstanceOf(McpError);
    expect(error).toMatchObject({
      code: JsonRpcErrorCode.ValidationError,
      message: expect.stringContaining('100,000'),
      data: {
        reason: 'result_too_large',
        recovery: { hint: expect.stringContaining('CASE') },
      },
    });
  });

  it('is refused at once, however deep it nests', async () => {
    const ask = await openHours();
    const recursive = nested(
      'SELECT location_name AS s FROM T',
      40,
      (q) =>
        `WITH RECURSIVE r AS (${q} UNION ALL SELECT s || s FROM r WHERE s = '') SELECT s FROM r`,
    );
    const lambdas = nested('x', 60, (s) => `list_transform([x], lambda x: ${s})`);
    for (const sql of [
      `SELECT concat(${times(12, 's', ', ')}) FROM (${recursive})`,
      `SELECT ${lambdas.replace('[x]', '[location_name]')} FROM T`,
    ]) {
      await expect(ask(sql)).rejects.toMatchObject({ data: { reason: 'result_too_large' } });
    }
  });
});

describe('a statement that nests', () => {
  it.each([
    [
      'calls',
      (depth: number) =>
        `SELECT ${nested('location_name', depth, (s) => `trim(${s})`)} AS a FROM T LIMIT 1`,
    ],
    [
      'operators',
      (depth: number) =>
        `SELECT ${times(depth, "''", ' || ')} || location_name AS a FROM T LIMIT 1`,
    ],
    [
      'subqueries',
      (depth: number) =>
        nested('SELECT location_name AS a FROM T LIMIT 1', depth, (q) => `FROM (${q})`),
    ],
  ])('%s is answered 100 deep, and refused 150 deep', async (_, make) => {
    const ask = await openHours();
    expect(await ask(make(100))).toEqual([{ a: 'Capital' }]);
    await expect(ask(make(150))).rejects.toMatchObject({
      code: JsonRpcErrorCode.ValidationError,
      message: 'The statement nests its calls or subqueries too deep.',
      data: { reason: 'invalid_sql', recovery: { hint: expect.stringContaining('CTE') } },
    });
  });
});

describe('a statement that builds an ordinary text', () => {
  it.each([
    [
      "replace(location_name, 'Capital', 'Capital District, New York')",
      'Capital District, New York',
    ],
    ["replace(replace(replace(location_name, '&', '&amp;'), '<', '&lt;'), '>', '&gt;')", 'Capital'],
    ["regexp_replace(location_name, 'ital$', '', 'g')", 'Cap'],
    ["string_split(location_name, 'p')[1]", 'Ca'],
    [
      "concat_ws(' | ', market, location_id, location_name, market_type)",
      'NYISO | CAPITL | Capital | day_ahead',
    ],
    [
      "market || ' ' || location_id || ': ' || format('{:.2f}', price) || ' USD/MWh'",
      'NYISO CAPITL: 10.00 USD/MWh',
    ],
    ["printf('%s at %02d:00, %.1f', location_name, local_hour, price)", 'Capital at 00:00, 10.0'],
    ["to_json({'id': location_id, 'usd': price})::VARCHAR", '{"id":"CAPITL","usd":10.0}'],
    ["coalesce(*COLUMNS('location_.*'))", 'CAPITL'],
    ["CASE WHEN market = 'NYISO' THEN 'New York' ELSE market END", 'New York'],
  ])('has its answer: %s', async (expression, value) => {
    const ask = await openHours();
    expect(await ask(`SELECT ${expression} AS a FROM T WHERE price = 10`)).toEqual([{ a: value }]);
  });

  it.each([
    [
      'several aggregated texts in one',
      "SELECT concat('Hours: ', string_agg(local_hour, ', ' ORDER BY price), '. Prices: ', string_agg(price::INTEGER, ', ' ORDER BY price), '.') AS a FROM T",
      'Hours: 0, 1, 2. Prices: 10, 20, 30.',
    ],
    [
      'four lists in one record',
      "SELECT {'a': list(price), 'b': list(local_hour), 'c': list(minutes), 'd': list(market)}['c'] AS a FROM T",
      [60, 60, 60],
    ],
    [
      'another separator in an aggregated text',
      "SELECT replace(string_agg(local_hour, ', ' ORDER BY price), ', ', '; ') AS a FROM T",
      '0; 1; 2',
    ],
    [
      'a list of records as JSON',
      "SELECT to_json(list({'hour': local_hour, 'usd': price} ORDER BY price))::VARCHAR AS a FROM T",
      '[{"hour":0,"usd":10.0},{"hour":1,"usd":20.0},{"hour":2,"usd":30.0}]',
    ],
    [
      'a comprehension over a list',
      "SELECT array_to_string([round(x * 1.05, 2)::VARCHAR || ' USD' for x in list(price ORDER BY price) if x > 10], ', ') AS a FROM T",
      '21.0 USD, 31.5 USD',
    ],
    [
      'five steps that each join a few columns',
      `WITH a AS (SELECT market || ' ' || location_id AS label, local_hour, price FROM T),
        b AS (SELECT label, local_hour, avg(price) AS usd FROM a GROUP BY ALL),
        c AS (SELECT label || ' ' || lpad(local_hour::VARCHAR, 2, '0') AS label, usd FROM b),
        d AS (SELECT concat(label, ': ', usd::INTEGER) AS line, usd FROM c)
       SELECT string_agg(line, '; ' ORDER BY usd) AS a FROM d`,
      'NYISO CAPITL 00: 10; NYISO CAPITL 01: 20; NYISO CAPITL 02: 30',
    ],
    [
      'a recursion over hours, joined to the table',
      `WITH RECURSIVE h AS (SELECT 0 AS i UNION ALL SELECT i + 1 FROM h WHERE i < 23)
       SELECT string_agg(lpad(i::VARCHAR, 2, '0') || ':00 ' || price::INTEGER::VARCHAR, ', ' ORDER BY i) AS a FROM h JOIN T ON local_hour = i`,
      '00:00 10, 01:00 20, 02:00 30',
    ],
  ])('has its answer: %s', async (_, sql, value) => {
    const ask = await openHours();
    expect(await ask(sql)).toEqual([{ a: value }]);
  });

  it('may be long in itself: the page has its own limit', async () => {
    const ask = await openHours();
    const sql =
      "SELECT length(string_agg(location_name, ', '))::INTEGER AS a FROM T, range(100000)";
    expect(await ask(sql)).toEqual([{ a: 2_699_998 }]);
  });
});
