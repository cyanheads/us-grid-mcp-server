/**
 * @fileoverview EIA's API, for the hours its files don't have yet. Built from EIA's documentation
 * of API v2 and checked against replies of 2026-12-24.
 * @module services/eia/eia-api
 */

import { z } from '@cyanheads/mcp-ts-core';
import { logger, withExtra } from '@cyanheads/mcp-ts-core/utils';
import { fuelForLabel, isFuel } from '@/services/grid/fuels.js';
import type {
  CallScope,
  Fuel,
  GenerationRow,
  LoadRow,
  RegionRef,
  SourceRef,
  Span,
} from '@/services/grid/types.js';
import { type FailedRead, fetchFrom, unexpectedReply } from '@/services/net/fetch.js';
import type { Upstream } from '@/services/net/pacers.js';
import { readUnits } from '@/services/net/unit-cache.js';
import { forecastMw } from './columns.js';
import { eiaHeaders, HOUR_MS } from './eia-files.js';

const API_URL = 'https://api.eia.gov/v2/electricity/rto/';
/** The first hour the API has. */
export const API_START_MS = Date.UTC(2019, 0, 1);
const PAGE_ROWS = 5_000;
const PAGE_COST_MS = 1_000;
/** How long after its end an hour's demand can still be a stand-in. */
const STAND_IN_REACH_MS = 12 * HOUR_MS;

/** What the API gave for some regions over one span. */
export interface ApiRows<Row> {
  /** Parts that weren't read, in time order. One that ran out of time is the last. */
  failures: readonly (Span & { failed: FailedRead })[];
  /** EIA refused the key, for the whole span or for some of its pages. */
  isRefused: boolean;
  /** Hourly rows in time order, keyed by `RegionRef.key`. A region without any has no entry. */
  rows: ReadonlyMap<string, readonly Row[]>;
  source: SourceRef;
}

/** Every region of a call has to be of one kind: whole authorities, or sub-regions. */
export interface EiaApi {
  generation(
    regions: readonly RegionRef[],
    span: Span,
    call: CallScope,
  ): Promise<ApiRows<GenerationRow>>;
  /** `undefined` when EIA refuses the key. */
  load(regions: readonly RegionRef[], span: Span, call: CallScope): Promise<ApiRows<LoadRow>>;
}

const cellSchema = z.object({
  /** The start of the hour, from the label of its end: `2026-12-24T06`. */
  period: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}$/)
    .transform((label) => Date.parse(`${label}:00Z`) - HOUR_MS)
    .pipe(z.number()),
  value: z
    .union([z.string(), z.number()])
    .nullish()
    .transform((value) =>
      value === undefined || value === null || value === '' ? undefined : Number(value),
    )
    .pipe(z.number().optional()),
});
const regionSchema = cellSchema.extend({ respondent: z.string(), type: z.string() });
const subRegionSchema = cellSchema.extend({ parent: z.string(), subba: z.string() });
const fuelSchema = cellSchema.extend({
  fueltype: z.string(),
  respondent: z.string(),
  'type-name': z.string(),
});

const replySchema = <Cell extends z.ZodType>(cell: Cell) =>
  z.object({ response: z.object({ data: z.array(cell), total: z.coerce.number() }) });

/** One of the API's tables, and how its cells become the values of an hour. */
interface Route<Cell extends z.infer<typeof cellSchema>> {
  facets(regions: readonly RegionRef[]): [name: string, value: string][];
  path: string;
  reply: ReturnType<typeof replySchema<z.ZodType<Cell>>>;
  /** At least as many rows as the API can have for one hour of these regions. */
  rowsPerHour(regions: readonly RegionRef[]): number;
}

const respondents = (regions: readonly RegionRef[]): [string, string][] =>
  regions.map(({ authority }) => ['respondent', authority]);

const REGION_ROUTE: Route<z.infer<typeof regionSchema>> = {
  path: 'region-data',
  reply: replySchema(regionSchema),
  facets: (regions) => [...respondents(regions), ['type', 'D'], ['type', 'DF'], ['type', 'TI']],
  rowsPerHour: (regions) => 3 * regions.length,
};

const parentsOf = (regions: readonly RegionRef[]) =>
  new Set(regions.map(({ authority }) => authority));
const partsOf = (regions: readonly RegionRef[]) =>
  new Set(regions.flatMap(({ subRegion }) => subRegion ?? []));

/** The two facets cross, so the reply can hold a part of another parent with the same code. */
const SUB_REGION_ROUTE: Route<z.infer<typeof subRegionSchema>> = {
  path: 'region-sub-ba-data',
  reply: replySchema(subRegionSchema),
  facets: (regions) => [
    ...Array.from(parentsOf(regions), (parent): [string, string] => ['parent', parent]),
    ...Array.from(partsOf(regions), (part): [string, string] => ['subba', part]),
  ],
  rowsPerHour: (regions) => parentsOf(regions).size * partsOf(regions).size,
};

const FUEL_ROUTE: Route<z.infer<typeof fuelSchema>> = {
  path: 'fuel-type-data',
  reply: replySchema(fuelSchema),
  facets: respondents,
  // The files have 16 fuels. The rest is room for new ones.
  rowsPerHour: (regions) => 24 * regions.length,
};

/** Names the API gives fuels where the files use longer ones. In lower case: its casing varies. */
const API_FUEL_NAMES: ReadonlyMap<string, Fuel> = new Map([
  ['battery', 'battery'],
  ['hydro', 'hydro'],
  ['other', 'other'],
  ['petroleum', 'oil'],
  ['solar battery', 'solar'],
  ['unknown', 'unknown'],
  ['unknown energy', 'other_storage'],
  ['wind battery', 'wind'],
]);

function fuelNamed(name: string): Fuel | undefined {
  const known = API_FUEL_NAMES.get(name.trim().toLowerCase());
  if (known) return known;
  const meaning = fuelForLabel('EIA', name);
  return meaning && isFuel(meaning) ? meaning : undefined;
}

/**
 * Takes the demand out of a region's newest hours where it only stands in for a report still to come:
 * 0, the forecast, or the hour before once more. At 12:40 UTC on 2026-12-24 the newest hour was like
 * that for 38 of 67 areas, and one had seven such hours. In hours long past, demand that equals its
 * forecast is nearly always reported, so only what follows the last reported hour is looked at.
 */
function dropStandIns(rows: LoadRow[], nowMs: number): void {
  const oldestMs = nowMs - STAND_IN_REACH_MS;
  for (let at = rows.length - 1; at >= 0; at--) {
    const { dayAheadForecastMw, demandMw, ...rest } = rows[at] as LoadRow;
    if (demandMw === undefined) continue;
    const isStandIn =
      demandMw === 0 || demandMw === dayAheadForecastMw || demandMw === rows[at - 1]?.demandMw;
    if (!isStandIn || rest.startMs + HOUR_MS < oldestMs) return;
    rows[at] = { ...rest, ...(dayAheadForecastMw !== undefined && { dayAheadForecastMw }) };
  }
}

/** The API's hour label for an hour that ends at `ms`. */
const periodEnding = (ms: number): string => new Date(ms).toISOString().slice(0, 13);

export function createEiaApi(apiKey: string, upstream: Upstream): EiaApi {
  let isRefusalLogged = false;

  /** `undefined` when EIA refuses the key. */
  const readPage = async <Cell extends z.infer<typeof cellSchema>>(
    { facets, path, reply: schema }: Route<Cell>,
    regions: readonly RegionRef[],
    span: Span,
    call: CallScope,
  ): Promise<Cell[] | undefined> => {
    const report = `EIA API ${path}`;
    const query = new URLSearchParams([
      ['api_key', apiKey],
      ['frequency', 'hourly'],
      ['data[0]', 'value'],
      ...facets(regions).map(([name, value]) => [`facets[${name}][]`, value]),
      ['start', periodEnding(span.startMs + HOUR_MS)],
      ['end', periodEnding(span.endMs)],
      ['sort[0][column]', 'period'],
      ['sort[0][direction]', 'asc'],
      ['offset', '0'],
      ['length', String(PAGE_ROWS)],
    ]);
    const request = {
      report,
      url: `${API_URL}${path}/data/?${query}`,
      headers: eiaHeaders(),
      costMs: PAGE_COST_MS,
      expect: [400, 401, 403, 404],
      // EIA's error replies repeat the request, key included.
      omitErrorBody: true,
    };
    return await fetchFrom(upstream, call, request, async (reply) => {
      if (reply.status === 401 || reply.status === 403) {
        if (!isRefusalLogged) {
          isRefusalLogged = true;
          logger.error('EIA refused the key in EIA_API_KEY.', withExtra(call.ctx, { report }));
        }
        return;
      }
      if (!reply.ok) throw unexpectedReply(report, `status ${reply.status}`);
      const body: unknown = await reply.json().catch((error: unknown) => {
        // A parser's message quotes the text it failed on.
        if (error instanceof SyntaxError) throw unexpectedReply(report, 'the reply is not JSON');
        throw error;
      });
      const parsed = schema.safeParse(body);
      if (!parsed.success) throw unexpectedReply(report, 'the reply has another shape');
      const { data, total } = parsed.data.response;
      if (total > data.length) {
        throw unexpectedReply(report, `${data.length} of ${total} rows came`);
      }
      return data;
    });
  };

  /** Reads a span in pieces that each fit one page, oldest first. */
  const readSpan = async <Cell extends z.infer<typeof cellSchema>, Row>(
    route: Route<Cell>,
    regions: readonly RegionRef[],
    span: Span,
    call: CallScope,
    toRows: (cells: readonly Cell[], report: string) => Map<string, Row[]>,
  ): Promise<ApiRows<Row>> => {
    const pageMs = Math.max(1, Math.floor(PAGE_ROWS / route.rowsPerHour(regions))) * HOUR_MS;
    const pages: Span[] = [];
    for (let startMs = span.startMs; startMs < span.endMs; startMs += pageMs) {
      pages.push({ startMs, endMs: Math.min(span.endMs, startMs + pageMs) });
    }
    const results = await readUnits(call, pages, upstream.atOnce, (page) =>
      readPage(route, regions, page, call),
    );
    const failures: (Span & { failed: FailedRead })[] = [];
    const cells: Cell[] = [];
    let isRefused = false;
    for (const [index, result] of results.entries()) {
      if (!result.ok) failures.push({ ...(pages[index] ?? span), failed: result.failed });
      else if (result.value) cells.push(...result.value);
      else isRefused = true;
    }
    const report = `EIA API ${route.path}`;
    return {
      failures,
      isRefused,
      rows: toRows(cells, report),
      source: {
        source: 'EIA',
        report,
        url: `${API_URL}${route.path}/data/`,
        retrievedAtMs: Date.now(),
      },
    };
  };

  return {
    load: (regions, span, call) => {
      if (regions.some(({ subRegion }) => subRegion !== undefined)) {
        return readSpan(SUB_REGION_ROUTE, regions, span, call, (cells) => {
          const hours = new HourTable<LoadRow>(() => ({}));
          const wanted = new Set(regions.map(({ key }) => key));
          for (const cell of cells) {
            const key = `${cell.parent}:${cell.subba}`;
            const mw = cell.value;
            if (mw === undefined || !wanted.has(key)) continue;
            hours.at(key, cell.period).demandMw = mw;
          }
          return hours.rows();
        });
      }
      return readSpan(REGION_ROUTE, regions, span, call, (cells) => {
        const hours = new HourTable<LoadRow>(() => ({}));
        for (const cell of cells) {
          const mw = cell.value;
          if (mw === undefined) continue;
          const row = hours.at(cell.respondent, cell.period);
          if (cell.type === 'D') row.demandMw = mw;
          else if (cell.type === 'DF') {
            const forecast = forecastMw(mw);
            if (forecast !== undefined) row.dayAheadForecastMw = forecast;
          } else if (cell.type === 'TI') row.netInterchangeMw = mw;
        }
        const rows = hours.rows();
        for (const own of rows.values()) dropStandIns(own, Date.now());
        return rows;
      });
    },
    generation: (regions, span, call) =>
      readSpan(FUEL_ROUTE, regions, span, call, (cells, report) => {
        const hours = new HourTable<GenerationRow>(() => ({ mw: {} }));
        const unrecognized = new Set<string>();
        const counted = new Set<string>();
        for (const cell of cells) {
          const mw = cell.value;
          // One code can come twice for an hour, under two spellings of its name.
          const id = `${cell.respondent} ${cell.fueltype} ${cell.period}`;
          if (mw === undefined || counted.has(id)) continue;
          counted.add(id);
          const known = fuelNamed(cell['type-name']);
          if (!known) unrecognized.add(cell['type-name']);
          const fuel = known ?? 'unknown';
          const row = hours.at(cell.respondent, cell.period);
          row.mw[fuel] = (row.mw[fuel] ?? 0) + mw;
        }
        if (unrecognized.size > 0) {
          logger.warning(
            `${report}: fuels not recognized, counted as unknown: ${[...unrecognized].join(', ')}.`,
            withExtra(call.ctx, { report }),
          );
        }
        return hours.rows();
      }),
  };
}

/** Collects cells into one row per region and hour. */
class HourTable<Row extends { lengthSec: number; startMs: number }> {
  readonly #empty: () => Omit<Row, 'lengthSec' | 'startMs'>;
  readonly #regions = new Map<string, Map<number, Row>>();

  constructor(empty: () => Omit<Row, 'lengthSec' | 'startMs'>) {
    this.#empty = empty;
  }

  at(key: string, startMs: number): Row {
    let hours = this.#regions.get(key);
    if (!hours) {
      hours = new Map();
      this.#regions.set(key, hours);
    }
    let row = hours.get(startMs);
    if (!row) {
      row = { startMs, lengthSec: 3600, ...this.#empty() } as Row;
      hours.set(startMs, row);
    }
    return row;
  }

  rows(): Map<string, Row[]> {
    const sorted = (hours: Map<number, Row>) =>
      [...hours.values()].sort((a, b) => a.startMs - b.startMs);
    return new Map(Array.from(this.#regions, ([key, hours]) => [key, sorted(hours)]));
  }
}
