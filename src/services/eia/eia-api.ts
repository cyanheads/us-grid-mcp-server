/**
 * @fileoverview EIA's API, for the hours its files don't have yet. Built from EIA's documentation
 * of API v2 and checked against replies of 2026-12-24.
 * @module services/eia/eia-api
 */

import { z } from '@cyanheads/mcp-ts-core';
import { logger, withExtra } from '@cyanheads/mcp-ts-core/utils';
import { fuelForLabel, isFuel, warnOfFuels } from '@/services/grid/fuels.js';
import type {
  CallScope,
  Fuel,
  GenerationRow,
  Interval,
  LoadRow,
  RegionRef,
  SourceRef,
  Span,
} from '@/services/grid/types.js';
import { type FailedRead, fetchFrom, unexpectedReply } from '@/services/net/fetch.js';
import type { Upstream } from '@/services/net/pacers.js';
import { readUnits } from '@/services/net/unit-cache.js';
import { byRespondent } from './aggregates.js';
import { forecastMw } from './columns.js';
import { eiaHeaders, HOUR_MS } from './half-years.js';
import { checkFuels, type HourTotals, isAllZero, measuredTotals } from './unfiled.js';

const API_URL = 'https://api.eia.gov/v2/electricity/rto/';
/** The first hour the API has. */
export const API_START_MS = Date.UTC(2019, 0, 1);
const PAGE_ROWS = 5_000;
const PAGE_COST_MS = 1_000;
/** How long after its end an hour's demand can still be a stand-in. */
const STAND_IN_REACH_MS = 12 * HOUR_MS;

/**
 * Once the fuels are in, how many times over the totals may take what their pages usually do. A mix
 * that is all 0 is worth more of a wait, since nothing else says whether it is real.
 */
const SPARE_WAIT = 1;
const NEEDED_WAIT = 5;

/** Hours that weren't read, for one region where `key` names it, else for all of them. */
interface FailedHours extends Span {
  failed: FailedRead;
  key?: string;
}

/** What the API gave for some regions over one span. */
export interface ApiRows<Row> {
  /** In time order. Hours that ran out of time are the last. */
  failures: readonly FailedHours[];
  /** EIA refused the key, for the whole span or for some of its pages. */
  isRefused: boolean;
  /** Hourly rows in time order, keyed by `RegionRef.key`. A region without any has no entry. */
  rows: ReadonlyMap<string, readonly Row[]>;
  /** The reports that some of the rows draw on. */
  sourcesOf(rows: readonly Row[]): readonly SourceRef[];
}

/** Every region of a call has to be of one kind: whole authorities, or sub-regions. */
export interface EiaApi {
  generation(
    regions: readonly RegionRef[],
    span: Span,
    call: CallScope,
  ): Promise<ApiRows<GenerationRow>>;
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
  facets: (regions) => [
    ...respondents(regions),
    ...['D', 'DF', 'NG', 'TI'].map((type): [string, string] => ['type', type]),
  ],
  rowsPerHour: (regions) => 4 * regions.length,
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

/** One hour of `region-data`, as it came. */
interface RegionHour extends HourTotals, Interval {
  forecastMw?: number;
}

function toRegionHours(cells: readonly z.infer<typeof regionSchema>[]): Map<string, RegionHour[]> {
  const hours = new HourTable<RegionHour>(() => ({}));
  for (const { period, respondent, type, value } of cells) {
    if (value === undefined) continue;
    const hour = hours.at(byRespondent.get(respondent)?.id ?? respondent, period);
    if (type === 'D') hour.demandMw = value;
    else if (type === 'DF') hour.forecastMw = value;
    else if (type === 'NG') hour.netGenerationMw = value;
    else if (type === 'TI') hour.netInterchangeMw = value;
  }
  return hours.rows();
}

function toLoadRow({ forecastMw: filed, lengthSec, startMs, ...totals }: RegionHour): LoadRow {
  const forecast = forecastMw(filed);
  return {
    startMs,
    lengthSec,
    ...measuredTotals(totals),
    ...(forecast !== undefined && { dayAheadForecastMw: forecast }),
  };
}

/**
 * Takes the demand out of a region's newest hours where it only stands in for a report still to come:
 * the forecast, or the hour before once more. (A 0 can stand in too. One that is still here was borne
 * out by the hour's other values.) That is common in the newest hour, and can go on for several. In
 * hours long past, demand that equals its forecast is nearly always reported, so only what follows the
 * last reported hour is looked at.
 */
function dropStandIns(rows: LoadRow[], nowMs: number): void {
  const oldestMs = nowMs - STAND_IN_REACH_MS;
  for (let at = rows.length - 1; at >= 0; at--) {
    const { dayAheadForecastMw, demandMw, ...rest } = rows[at] as LoadRow;
    if (demandMw === undefined) continue;
    const isStandIn =
      demandMw !== 0 && (demandMw === dayAheadForecastMw || demandMw === rows[at - 1]?.demandMw);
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
    const report = reportOf(path);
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

  /**
   * Reads a span in pieces that each fit one page, oldest first. `onLast` is told when the last of
   * them is asked for.
   */
  const readPages = async <Cell extends z.infer<typeof cellSchema>>(
    route: Route<Cell>,
    regions: readonly RegionRef[],
    span: Span,
    call: CallScope,
    onLast?: () => void,
  ): Promise<{ cells: Cell[]; failures: FailedHours[]; refused: Span[] }> => {
    const pages = pagesOf(route, regions, span);
    const results = await readUnits(call, pages, upstream.atOnce, (page) => {
      if (page === pages.at(-1)) onLast?.();
      return readPage(route, regions, page, call);
    });
    const failures: FailedHours[] = [];
    const refused: Span[] = [];
    const cells: Cell[] = [];
    for (const [index, result] of results.entries()) {
      const page = pages[index] ?? span;
      if (!result.ok) failures.push({ ...page, failed: result.failed });
      else if (result.value) cells.push(...result.value);
      else refused.push(page);
    }
    return { cells, failures, refused };
  };

  const readLoad = async <Cell extends z.infer<typeof cellSchema>>(
    route: Route<Cell>,
    regions: readonly RegionRef[],
    span: Span,
    call: CallScope,
    toRows: (cells: readonly Cell[]) => Map<string, LoadRow[]>,
  ): Promise<ApiRows<LoadRow>> => {
    const { cells, failures, refused } = await readPages(route, regions, span, call);
    const source = sourceOf(route.path);
    return {
      failures,
      isRefused: refused.length > 0,
      rows: toRows(cells),
      sourcesOf: () => [source],
    };
  };

  /**
   * The fuels, and beside them the totals that bear them out. The totals never cost the answer
   * anything: they are asked for once every page of fuels has been, they get only a short wait after
   * the fuels are in, and without them just the hours that are all 0 fail.
   */
  const readFuels = async (regions: readonly RegionRef[], span: Span, call: CallScope) => {
    const wait = new AbortController();
    const totalsCall = { ...call, signal: AbortSignal.any([call.signal, wait.signal]) };
    const usualMs = PAGE_COST_MS * (1 + pagesOf(REGION_ROUTE, regions, span).length);
    const { promise: isLastAsked, resolve: onLast } = Promise.withResolvers<void>();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const readMix = async () => {
      try {
        const { cells, ...read } = await readPages(FUEL_ROUTE, regions, span, call, onLast);
        const rows = toMixes(cells, call);
        const all = [...rows.values()].flat();
        const waits = all.some(({ mw }) => isAllZero(mw)) ? NEEDED_WAIT : SPARE_WAIT;
        timer = setTimeout(
          () => wait.abort(new DOMException('The totals took too long.', 'TimeoutError')),
          all.length > 0 ? waits * usualMs : 0,
        );
        return { ...read, rows };
      } finally {
        onLast();
      }
    };
    const readTotals = async () => {
      await isLastAsked;
      const { cells, failures, refused } = await readPages(REGION_ROUTE, regions, span, totalsCall);
      const missing = [...failures, ...refused.map((page) => ({ ...page, failed: undefined }))];
      return { hours: toRegionHours(cells), missing };
    };
    try {
      const [mix, totals] = await Promise.all([readMix(), readTotals()]);
      return { mix, totals };
    } finally {
      clearTimeout(timer);
    }
  };

  return {
    load: (regions, span, call) => {
      if (regions.some(({ subRegion }) => subRegion !== undefined)) {
        return readLoad(SUB_REGION_ROUTE, regions, span, call, (cells) => {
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
      return readLoad(REGION_ROUTE, regions, span, call, (cells) => {
        const rows = new Map(
          Array.from(toRegionHours(cells), ([key, hours]) => [key, hours.map(toLoadRow)]),
        );
        for (const own of rows.values()) dropStandIns(own, Date.now());
        return rows;
      });
    },
    generation: async (regions, span, call) => {
      const { mix, totals } = await readFuels(regions, span, call);
      const unconfirmed: FailedHours[] = [];
      const checkRow = (key: string, row: GenerationRow, hour: HourTotals): GenerationRow[] => {
        const { startMs } = row;
        const page = totals.missing.find((span) => span.startMs <= startMs && startMs < span.endMs);
        if (page && isAllZero(row.mw)) {
          const { retryAfterSec } = page.failed ?? {};
          const last = unconfirmed.at(-1);
          if (last?.key === key && last.endMs === startMs) last.endMs = startMs + HOUR_MS;
          else {
            unconfirmed.push({
              key,
              startMs,
              endMs: startMs + HOUR_MS,
              // Out of time or not, the hour is missing for want of the totals, and the rest isn't.
              failed: {
                reason: 'upstream_unavailable',
                ...(retryAfterSec !== undefined && { retryAfterSec }),
              },
            });
          }
          return [];
        }
        const checked = checkFuels(key, row.mw, hour);
        return checked === 'unfiled' ? [] : [{ ...row, ...checked }];
      };
      const rows = new Map(
        Array.from(mix.rows, ([key, own]) => {
          const hours = new Map(totals.hours.get(key)?.map((hour) => [hour.startMs, hour]));
          return [key, own.flatMap((row) => checkRow(key, row, hours.get(row.startMs) ?? {}))];
        }),
      );
      const fuels = sourceOf(FUEL_ROUTE.path);
      const both = [
        { ...fuels, supplies: 'fuels' },
        { ...sourceOf(REGION_ROUTE.path), supplies: 'total' },
      ];
      return {
        failures: [...mix.failures, ...unconfirmed].sort((a, b) => a.startMs - b.startMs),
        isRefused: mix.refused.length > 0,
        rows,
        sourcesOf: (some) =>
          some.some(({ eiaTotalMw }) => eiaTotalMw !== undefined) ? both : [fuels],
      };
    },
  };
}

/** The pieces of a span that each fit one page of a table, oldest first. */
function pagesOf<Cell extends z.infer<typeof cellSchema>>(
  { rowsPerHour }: Route<Cell>,
  regions: readonly RegionRef[],
  span: Span,
): Span[] {
  const pageMs = Math.max(1, Math.floor(PAGE_ROWS / rowsPerHour(regions))) * HOUR_MS;
  const pages: Span[] = [];
  for (let startMs = span.startMs; startMs < span.endMs; startMs += pageMs) {
    pages.push({ startMs, endMs: Math.min(span.endMs, startMs + pageMs) });
  }
  return pages;
}

const reportOf = (path: string): string => `EIA API ${path}`;

const sourceOf = (path: string): SourceRef => ({
  source: 'EIA',
  report: reportOf(path),
  url: `${API_URL}${path}/data/`,
  retrievedAtMs: Date.now(),
});

function toMixes(
  cells: readonly z.infer<typeof fuelSchema>[],
  { ctx }: CallScope,
): Map<string, GenerationRow[]> {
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
    const row = hours.at(byRespondent.get(cell.respondent)?.id ?? cell.respondent, cell.period);
    row.mw[fuel] = (row.mw[fuel] ?? 0) + mw;
  }
  warnOfFuels({ ctx }, reportOf(FUEL_ROUTE.path), unrecognized);
  return hours.rows();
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
