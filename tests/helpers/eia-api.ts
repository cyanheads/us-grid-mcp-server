/**
 * @fileoverview EIA's API with rows made for a test. It answers as EIA's documentation of API v2.1.10
 * says: facets and hours select rows, a page has at most 5,000 of them, `total` counts them all, and
 * every reply repeats its request, key included.
 * @module tests/helpers/eia-api
 */

import { HOUR_MS, utc } from './clock.js';
import { fixtureBytes } from './fixtures.js';
import type { Site } from './market.js';

/** Rows as the API has them, `period` being the UTC hour that ends, such as `2026-12-22T06`. */
export type ApiRow = Record<string, string | null> & { period: string };

export const periodEnding = (ms: number): string => new Date(ms).toISOString().slice(0, 13);

/** One set of rows for each hour that ends after `start`, up to `end`. */
export function hourly(
  start: string,
  end: string,
  rowsAt: (period: string) => Omit<ApiRow, 'period'>[],
): ApiRow[] {
  const rows: ApiRow[] = [];
  for (let ms = utc(start) + HOUR_MS; ms <= utc(end); ms += HOUR_MS) {
    const period = periodEnding(ms);
    for (const row of rowsAt(period)) rows.push({ period, ...row } as ApiRow);
  }
  return rows;
}

const WARNING = {
  warning: 'parameter out of range',
  description: 'The API can only return 5000 rows in JSON format.',
};

/** The API with these rows, whichever of its tables is asked. */
export const apiWith =
  (rows: readonly ApiRow[]): Site =>
  ({ pathname, searchParams: query }) => {
    const [from = '', to = ''] = [query.get('start'), query.get('end')].map((at) => at ?? '');
    const facets = new Map<string, string[]>();
    for (const [name, value] of query) {
      const facet = /^facets\[(\w+)\]\[\]$/.exec(name)?.[1];
      if (facet) facets.set(facet, [...(facets.get(facet) ?? []), value]);
    }
    const found = rows
      .filter(
        (row) =>
          from <= row.period &&
          row.period <= to &&
          [...facets].every(([facet, values]) => values.includes(String(row[facet]))),
      )
      .sort((a, b) => a.period.localeCompare(b.period));
    const offset = Number(query.get('offset'));
    const data = found.slice(offset, offset + Math.min(5_000, Number(query.get('length'))));
    return Response.json({
      response: {
        ...(data.length < found.length && WARNING),
        total: String(found.length),
        dateFormat: 'YYYY-MM-DD"T"HH24',
        frequency: 'hourly',
        data,
      },
      request: { command: pathname, params: Object.fromEntries(query) },
      apiVersion: '2.1.10',
    });
  };

/** The table an address asks for, such as `region-data`. */
export const tableOf = ({ pathname }: URL): string => pathname.split('/').at(-3) ?? '';

/** The API with an answer of its own for each table. One that isn't here has no rows. */
export const apiTables =
  (tables: Readonly<Record<string, Site>>): Site =>
  (url, request) =>
    (tables[tableOf(url)] ?? apiWith([]))(url, request);

/** The rows of every table in a saved reply, which has them as EIA's API sent them. */
export function savedTables(name: string): Record<string, Site> {
  const saved: Record<string, { response: { data: ApiRow[] } }> = JSON.parse(
    new TextDecoder().decode(fixtureBytes(name)),
  );
  return Object.fromEntries(
    Object.entries(saved).map(([table, { response }]) => [table, apiWith(response.data)]),
  );
}
