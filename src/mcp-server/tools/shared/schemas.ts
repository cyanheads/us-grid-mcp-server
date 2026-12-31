/**
 * @fileoverview What the data tools share: input fields, output pieces with the functions that fill
 * them from the service types, window parsing, and the limits on `limit` and on item lists.
 * @module mcp-server/tools/shared/schemas
 */

import { z } from '@cyanheads/mcp-ts-core';
import { validationError } from '@cyanheads/mcp-ts-core/errors';
import {
  dayBounds,
  localIso,
  utcIso,
  type WallTime,
  wallDate,
  wallTime,
  wallToUtc,
} from '@/services/grid/clock.js';
import { missingGaps } from '@/services/grid/series.js';
import type {
  Fuel,
  Gap,
  Interval,
  LocationRecord,
  Segment,
  Series,
  SourceId,
  SourceRef,
  Span,
  Window,
} from '@/services/grid/types.js';
import { OPERATOR_IDS, parseOperatorId } from '@/services/operators/operator-ids.js';
import { pointText, regionText } from '@/services/places/bundled-places.js';
import type { Candidate, Matched, RegionMatch } from '@/services/places/types.js';

const MINUTE_MS = 60_000;

/* ── Inputs ─────────────────────────────────────────────────────────── */

/** Form clients send an empty string for a field left alone. Wrap every optional text input in it. */
export const blankAsUnset = <T extends z.ZodType>(schema: T) =>
  z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    schema,
  );

/** `defaultWindow` finishes "Omit start and end for …", such as `the latest interval`. */
export const windowInputs = (defaultWindow: string) => ({
  start: blankAsUnset(z.string().optional()).describe(
    `Start of the window, as an ISO 8601 date or time. A bare date is the start of the market's local day; a time without an offset is market-local. Omit start and end for ${defaultWindow}.`,
  ),
  end: blankAsUnset(z.string().optional()).describe(
    'End of the window, as an ISO 8601 date or time; needs start. A bare date includes that whole local day, so one day has the same date in both; a time is exclusive. Omitted with start given, it is now, or the last published hour for day-ahead prices and forecasts, which can be days ahead.',
  ),
});

export const intervalInput = z
  .enum(['hourly', 'native'])
  .default('hourly')
  .describe(
    "Row length. hourly rows are length-weighted means; native rows keep the source's own intervals, as a latest-interval result always does. Summaries always use native intervals.",
  );

export const sourceInput = z
  .enum(['auto', 'eia'])
  .default('auto')
  .describe(
    "auto reads the grid operator's own feed where there is one, else EIA. eia reads every region from EIA, which puts them on one basis.",
  );

/** An output number that is absent where there is none. */
export const optionalNumber = (description: string) => z.number().optional().describe(description);

export const stageInput = z
  .boolean()
  .default(false)
  .describe('Also store every row read, at the chosen interval, as one table for SQL.');

/** Rows per series in the price, load, and generation tools. */
export const ROW_LIMIT_CAP = 1000;

export const rowLimitInput = z
  .number()
  .int()
  .min(1)
  .default(24)
  .describe('Rows to return in each series. A value over 1,000 is served as 1,000.');

export const rowOffsetInput = z
  .number()
  .int()
  .min(0)
  .default(0)
  .describe('Rows to skip in every series. Send the next_offset of the page before.');

/** Accepts `ISO-NE`, `ISONE`, and `ISO NE` in any case. */
export const marketInput = z
  .preprocess((value) => {
    if (typeof value !== 'string') return value;
    return value.trim() === '' ? undefined : (parseOperatorId(value) ?? value);
  }, z.enum(OPERATOR_IDS).optional())
  .describe('Keep only this grid operator.');

const ITEMS_READ = 10;

/** The longest place, `Town, County, State, Country` in full, is well under this. */
const MOST_PLACE_CHARACTERS = 200;

/** One place, as a caller writes it. */
export const placeText = z.string().max(MOST_PLACE_CHARACTERS);

/** `description` says what an item is. The tool reads the first 10 distinct ones. */
export const itemsInput = (description: string) =>
  z.array(placeText).min(1).max(50).describe(description);

/** Entries that differ only in case or spacing are one. Order is kept, and text stays as typed. */
export function splitItems(items: readonly string[]): { deferred: string[]; processed: string[] } {
  const distinct = new Map<string, string>();
  for (const item of items) {
    const key = item.trim().replace(/\s+/g, ' ').toLowerCase();
    if (!distinct.has(key)) distinct.set(key, item);
  }
  const all = [...distinct.values()];
  return { processed: all.slice(0, ITEMS_READ), deferred: all.slice(ITEMS_READ) };
}

/** The limit to use, with the notice to pass on when it is lower than the one asked for. */
export function clampLimit(requested: number, cap: number): { limit: number; notice?: string } {
  if (requested <= cap) return { limit: requested };
  return {
    limit: cap,
    notice: `limit ${requested} is over the maximum, so ${cap} was used.`,
  };
}

/* ── Windows ────────────────────────────────────────────────────────── */

/** A fraction of a second is accepted and dropped. */
const ISO_TIME =
  /^((?:19|20)\d{2})-(\d{2})-(\d{2})(?:[T ](\d{2})(?::(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?)? ?(Z|[+-]\d{2}(?::?\d{2})?)?)?$/i;

interface ParsedTime {
  isDate: boolean;
  /** Set when the text gives one. */
  offsetMs?: number;
  wall: WallTime;
}

const invalidWindow = (message: string) => validationError(message, { reason: 'invalid_window' });

function parseOffset(text: string): number | undefined {
  if (/^z$/i.test(text)) return 0;
  const hours = Number(text.slice(1, 3));
  const minutes = Number(text.slice(3).replace(':', '') || 0);
  if (hours > 14 || minutes > 59) return;
  return (text.startsWith('-') ? -1 : 1) * (hours * 60 + minutes) * MINUTE_MS;
}

function parseTime(name: 'start' | 'end', text: string): ParsedTime {
  const unreadable = () =>
    invalidWindow(
      `${name} is not an ISO 8601 date or time between 1900 and 2099, such as 2026-11-01 or 2026-11-01T14:00-05:00.`,
    );
  // Text pasted from a page can carry invisible marks, spaces that don't break a line, and en
  // dashes or minus signs for hyphens.
  const plain = text
    .replace(/\p{Cf}/gu, '')
    .replace(/\p{Zs}/gu, ' ')
    .replace(/[\p{Pd}−]/gu, '-');
  const match = ISO_TIME.exec(plain.trim());
  if (!match) throw unreadable();
  const [, year, month, day, hour, minute = '0', second = '0', offset] = match;
  const [h, m, s] = [Number(hour ?? 0), Number(minute), Number(second)];
  const isMidnight24 = h === 24 && m === 0 && s === 0;
  if ((h > 23 && !isMidnight24) || m > 59 || s > 59) throw unreadable();
  const midnight = wallTime(Number(year), Number(month), Number(day));
  // Date.UTC rolls February 30 over into March.
  if (wallDate(midnight) !== `${year}-${month}-${day}`) throw unreadable();
  const wall = wallTime(Number(year), Number(month), Number(day), h, m, s);
  const parsed = { wall, isDate: hour === undefined };
  if (offset === undefined) return parsed;
  const offsetMs = parseOffset(offset);
  if (offsetMs === undefined) throw unreadable();
  return { ...parsed, offsetMs };
}

function toInstant({ isDate, offsetMs, wall }: ParsedTime, edge: keyof Span, zone: string): number {
  if (offsetMs !== undefined) return wall - offsetMs;
  return isDate ? dayBounds(wallDate(wall), zone)[edge] : wallToUtc(wall, zone);
}

/**
 * The window a call asks for in one market: `latest` when it gives neither edge. With several
 * markets in a call, resolve it for each, because a bare date is each market's own day.
 *
 * `openEndMs` is where a window without `end` stops: now, or the last hour a day-ahead price or a
 * forecast could cover.
 *
 * @throws {McpError} `ValidationError` with reason `invalid_window`.
 */
export function resolveWindow(
  input: { end?: string | undefined; start?: string | undefined },
  zone: string,
  openEndMs: number,
): Window {
  if (input.start === undefined) {
    if (input.end === undefined) return { kind: 'latest' };
    throw invalidWindow('end was given without start.');
  }
  const startMs = toInstant(parseTime('start', input.start), 'startMs', zone);
  if (input.end === undefined) {
    if (startMs < openEndMs) return { kind: 'range', startMs, endMs: openEndMs };
    throw invalidWindow(
      `start (${utcIso(startMs)}) is not before ${utcIso(openEndMs)}, where a window without end stops. Send an earlier start, or an end as well.`,
    );
  }
  const endMs = toInstant(parseTime('end', input.end), 'endMs', zone);
  if (startMs < endMs) return { kind: 'range', startMs, endMs };
  throw invalidWindow(`end (${utcIso(endMs)}) is not after start (${utcIso(startMs)}).`);
}

/**
 * Refuses a window that is none in any time zone. `resolveWindow` runs once a place has a market, so
 * a call whose places all have none would otherwise not hear of it.
 *
 * @throws {McpError} `ValidationError` with reason `invalid_window`.
 */
export function checkWindow({ end, start }: Parameters<typeof resolveWindow>[0]): void {
  if (start === undefined) {
    if (end !== undefined) throw invalidWindow('end was given without start.');
    return;
  }
  const from = parseTime('start', start);
  if (end === undefined) return;
  const to = parseTime('end', end);
  // Two local times are on one clock. Beside a time with an offset, a local one can be on the first
  // clock of the Lower 48 or on the last.
  const isOneClock = from.offsetMs === undefined && to.offsetMs === undefined;
  const startMs = toInstant(from, 'startMs', 'America/New_York');
  const endMs = toInstant(to, 'endMs', isOneClock ? 'America/New_York' : 'America/Los_Angeles');
  if (endMs <= startMs) {
    throw invalidWindow(`end (${utcIso(endMs)}) is not after start (${utcIso(startMs)}).`);
  }
}

/* ── Outcomes ───────────────────────────────────────────────────────── */

export type Outcome =
  | 'ok'
  | 'partial'
  | 'no_data'
  | 'ambiguous'
  | 'not_found'
  | 'price_not_covered'
  | 'no_market'
  | 'needs_eia_key'
  | 'forecast_not_published'
  | 'upstream_unavailable'
  /** Price spikes: nothing passed the threshold. */
  | 'none_found'
  /** Conditions: the operator publishes no such block. */
  | 'not_published';

/** Takes the outcomes this tool can return, so that its schema lists no others. */
export const outcomeOutput = <const T extends readonly Outcome[]>(outcomes: T) =>
  z
    .enum(outcomes)
    .describe(
      'What happened to this item. ok: everything published so far was read, with hours still to come in gaps. partial: a part is missing. Any other value names why there is no data, and guidance says what to do next.',
    );

type SeriesOutcome = Extract<
  Outcome,
  'ok' | 'partial' | 'no_data' | 'needs_eia_key' | 'upstream_unavailable'
>;

export function seriesOutcome(series: Series<Interval>): SeriesOutcome {
  const { gaps, segments } = series;
  if (segments.some((segment) => segment.rows.length > 0)) {
    return missingGaps(series).length > 0 ? 'partial' : 'ok';
  }
  const reasons = new Set(gaps.map((gap) => gap.reason));
  if (reasons.has('time_budget')) return 'partial';
  if (reasons.has('upstream_unavailable')) return 'upstream_unavailable';
  return reasons.has('needs_eia_key') ? 'needs_eia_key' : 'no_data';
}

/** The same for prices, where an operator can also refuse this server's key. */
export function priceOutcome(series: Series<Interval>): SeriesOutcome | 'price_not_covered' {
  const outcome = seriesOutcome(series);
  const refused = series.gaps.some((gap) => gap.reason === 'key_rejected');
  return refused && outcome === 'no_data' ? 'price_not_covered' : outcome;
}

/** Out of time with nothing to show, where a call that goes on would be the same call. */
export const isStuck = ({ gaps, segments }: Series<Interval>): boolean =>
  segments.length === 0 && gaps[0]?.reason === 'time_budget';

/** Where reading stopped, as a `start` for the next call. Undefined when the window was finished. */
export function nextStart(gaps: readonly Gap[]): string | undefined {
  const stop = gaps.find(({ reason }) => reason === 'time_budget' || reason === 'row_ceiling');
  return stop && utcIso(stop.startMs);
}

export const locationType = z.enum(['hub', 'load_zone', 'western_load_point', 'interface', 'node']);

export const candidateOutput = z
  .object({
    id: z.string().describe('Send this id in the next call to choose this candidate.'),
    name: z.string().describe('Name of the location or region.'),
    type: z
      .enum([...locationType.options, 'region'])
      .describe('Kind of location, or region for a utility area.'),
    market: z.enum(OPERATOR_IDS).optional().describe('Grid operator it belongs to.'),
    utilities: z
      .array(z.string())
      .optional()
      .describe('Utilities that serve the place from this region.'),
  })
  .describe('One place the text could mean.');

/** The fields an outcome other than `ok` can add to an item. Spread it into the item's object. */
export const outcomeFields = {
  guidance: z.string().optional().describe('What to do next for this item.'),
  candidates: z.array(candidateOutput).optional().describe('What the text could mean, up to 50.'),
  candidates_total: z
    .number()
    .int()
    .optional()
    .describe('How many candidates there are, listed or not.'),
  why: z
    .enum([
      'no_match',
      'state_mismatch',
      'county_needs_name',
      'no_bounds',
      'not_covered',
      'outside_lower_48',
      'market_mismatch',
      'not_a_name',
      'too_short',
      'whole_country',
    ])
    .optional()
    .describe('Why nothing matched.'),
  official_url: z.string().optional().describe("The operator's own page for these prices."),
  available_through: z
    .string()
    .optional()
    .describe('End of the data that is available without an EIA key, in UTC.'),
  retry_after_seconds: z
    .number()
    .optional()
    .describe('How long to wait before asking for this item again.'),
  next_start: z
    .string()
    .optional()
    .describe(
      'Where reading stopped. For the rest, send this item again with start set to it and the same end.',
    ),
};

/** Success-path context of every data tool. */
export const dataEnrichment = {
  notice: z.string().optional().describe('What to know before using these numbers.'),
  truncated: z.boolean().optional().describe('True when more rows were read than this page holds.'),
  shown: z.number().optional().describe('Rows on this page, in all series together.'),
  cap: z.number().optional().describe('The row limit applied to each series.'),
};

/* ── Numbers ────────────────────────────────────────────────────────── */

const rounded = (digits: number) => {
  const scale = 10 ** digits;
  // `+ 0` turns a negative zero into zero.
  return (value: number): number => Math.round(value * scale) / scale + 0;
};

/**
 * Every number goes through one of these on its way out. They keep each digit a source publishes and
 * drop the noise of adding and averaging in binary, such as 12.340000000000002.
 */
export const roundPrice = rounded(5);
export const roundMw = rounded(3);
export const roundMinutes = rounded(2);
export const roundShare = rounded(4);

/* ── Rows, sources, and gaps ────────────────────────────────────────── */

export const windowOutput = z
  .object({
    start: z.string().describe('Start of the window, in UTC.'),
    end: z.string().describe('End of the window, in UTC, exclusive.'),
  })
  .describe('The window as applied.');

export const toWindow = ({ endMs, startMs }: Span): z.infer<typeof windowOutput> => ({
  start: utcIso(startMs),
  end: utcIso(endMs),
});

/** The fields every row starts with. Spread it into the row's object. */
export const rowFields = {
  interval_start: z.string().describe('Start of the interval, in UTC.'),
  interval_start_local: z
    .string()
    .describe('Start of the interval on the local clock, with its offset.'),
  minutes: z
    .number()
    .describe('Minutes of data in the row. An hourly row with a hole has less than 60.'),
  segment: z
    .number()
    .int()
    .optional()
    .describe('Which entries in sources the row comes from, when there is more than one segment.'),
};

type RowTimes = z.infer<z.ZodObject<typeof rowFields>>;

/** When an interval starts, in UTC and on the local clock. */
export const toStartTimes = (startMs: number, zone: string) => ({
  interval_start: utcIso(startMs),
  interval_start_local: localIso(startMs, zone),
});

/** `segment` is the row's index in `series.segments`; leave it out when the series has only one. */
export function toRowTimes(
  { lengthSec, startMs }: Interval,
  zone: string,
  segment?: number,
): RowTimes {
  return {
    ...toStartTimes(startMs, zone),
    minutes: roundMinutes(lengthSec / 60),
    ...(segment !== undefined && { segment }),
  };
}

/** Everyone who publishes data this server reads. */
export const SOURCE_IDS = [...OPERATOR_IDS, 'EIA'] as const satisfies readonly SourceId[];

export const sourceOutput = z
  .object({
    source: z.enum(SOURCE_IDS).describe('Who published the data. Credit it.'),
    report: z.string().describe("The publisher's name for the report or file."),
    url: z.string().describe('Where the report was read, or its public page.'),
    supplies: z
      .string()
      .optional()
      .describe('What this report gave, when a segment draws on several.'),
    files: z
      .number()
      .int()
      .optional()
      .describe(
        'How many files or requests this entry stands for, when more than one. report and url are those of the newest.',
      ),
    oldest_url: z
      .string()
      .optional()
      .describe('The oldest of those files. The ones between are named the same way.'),
    published_at: z.string().optional().describe('When the source published it, in UTC.'),
    retrieved_at: z.string().describe('When this server read it, in UTC.'),
    basis: z
      .enum(['market_result', 'telemetry', 'forecast', 'eia_adjusted', 'eia_as_reported'])
      .describe(
        "Kind of number. market_result is the market's own price; telemetry is the operator's measurement; forecast is a prediction; eia_adjusted has EIA's corrections and eia_as_reported does not. Numbers on different bases don't match exactly.",
      ),
    revision: z
      .enum(['preliminary', 'final', 'not_stated'])
      .describe('Whether the source calls these numbers final. Preliminary ones can change.'),
    native_minutes: z
      .number()
      .describe(
        "Length of the source's own interval, in minutes. For a forecast listed beside measured demand, it is the demand's, and the forecast itself can be hourly.",
      ),
    start: z.string().describe('Start of the time it covers here, in UTC.'),
    end: z.string().describe('End of the time it covers here, in UTC, exclusive.'),
    segment: z
      .number()
      .int()
      .optional()
      .describe('Matches segment on the rows, when there is more than one.'),
  })
  .describe('One report behind the rows.');

const DAY_MS = 86_400_000;

/** What tells one file of a report from the next: a day, a month, a year, `Jul-Dec 2026`, or two days. */
const REPORT_DATE =
  /\b(?:(?:Jan-Jun|Jul-Dec) )?(?:19|20)\d{2}(?:-\d{2}){0,2}\b(?: to 20\d{2}-\d{2}-\d{2}\b)?/g;

/** The time a report's name gives it, in UTC and so a few hours off. `undefined` without a date. */
function namedSpan(report: string): Span | undefined {
  const [name] = report.match(REPORT_DATE) ?? [];
  if (name === undefined) return;
  const [first = '', last = first] = name.split(' to ');
  const half = /^(Jan|Jul)-\w+ (\d{4})$/.exec(first);
  if (half) {
    const year = Number(half[2]);
    const month = half[1] === 'Jan' ? 0 : 6;
    return { startMs: Date.UTC(year, month), endMs: Date.UTC(year, month + 6) };
  }
  const [year = 0, month, day] = last.split('-').map(Number);
  const endMs =
    month === undefined
      ? Date.UTC(year + 1, 0)
      : day === undefined
        ? Date.UTC(year, month)
        : Date.UTC(year, month - 1, day + 1);
  return { startMs: Date.parse(first), endMs };
}

/** A forecast can be this much older than the hours it is for. */
const FORECAST_REACH_MS = 8 * DAY_MS;

/** One read can fill several segments, and gives each the files of all of them. */
function reportsFor(refs: readonly SourceRef[], span: Span): readonly SourceRef[] {
  const near = refs.filter(({ report }) => {
    const named = namedSpan(report);
    return (
      !named ||
      (named.startMs < span.endMs + DAY_MS && named.endMs > span.startMs - FORECAST_REACH_MS)
    );
  });
  return near.length > 0 ? near : refs;
}

type ReportGroup = SourceRef & { files: number; oldestUrl: string };

/** A source with a file for each day would otherwise fill a result with a hundred names. */
function groupReports(refs: readonly SourceRef[]): ReportGroup[] {
  const groups = new Map<string, ReportGroup>();
  for (const ref of refs) {
    const key = [ref.source, ref.supplies, ref.report.replace(REPORT_DATE, '')].join('|');
    const {
      files = 0,
      oldestUrl = ref.url,
      retrievedAtMs = ref.retrievedAtMs,
    } = groups.get(key) ?? {};
    // Sources come oldest first, so the last of a group is its newest.
    groups.set(key, {
      ...ref,
      files: files + 1,
      oldestUrl,
      retrievedAtMs: Math.min(retrievedAtMs, ref.retrievedAtMs),
    });
  }
  return [...groups.values()];
}

/** One entry per kind of report, so a segment built from two has two. */
export function toSources(segments: readonly Segment<Interval>[]): z.infer<typeof sourceOutput>[] {
  return segments.flatMap((segment, index) =>
    groupReports(reportsFor(segment.sources, segment.span)).map((ref) => ({
      source: ref.source,
      report: ref.report,
      url: ref.url,
      ...(ref.supplies !== undefined && { supplies: ref.supplies }),
      ...(ref.files > 1 && { files: ref.files }),
      // The same address for all where a source answers requests.
      ...(ref.oldestUrl !== ref.url && { oldest_url: ref.oldestUrl }),
      ...(ref.publishedAtMs !== undefined && { published_at: utcIso(ref.publishedAtMs) }),
      retrieved_at: utcIso(ref.retrievedAtMs),
      basis: ref.basis ?? segment.basis,
      revision: segment.revision,
      native_minutes: segment.nativeLengthSec / 60,
      ...toWindow(segment.span),
      ...(segments.length > 1 && { segment: index }),
    })),
  );
}

/**
 * The reports behind the segments of many locations. Segments with the same kind of number are listed
 * as one, over the whole time that any location had it.
 */
export function reportsOf(segments: readonly Segment<Interval>[]): z.infer<typeof sourceOutput>[] {
  const kinds = Map.groupBy(
    segments.toSorted((a, b) => a.span.startMs - b.span.startMs),
    ({ basis, nativeLengthSec, revision }) => `${basis} ${revision} ${nativeLengthSec}`,
  );
  return [...kinds.values()].flatMap((alike) => {
    const [first] = alike;
    if (!first) return [];
    const reports = new Map<string, SourceRef>();
    for (const ref of alike.flatMap(({ sources }) => sources)) {
      const key = `${ref.url} ${ref.supplies ?? ''}`;
      const { retrievedAtMs } = reports.get(key) ?? ref;
      const readAtMs = Math.min(retrievedAtMs, ref.retrievedAtMs);
      reports.set(key, { ...ref, retrievedAtMs: readAtMs });
    }
    const endMs = Math.max(...alike.map(({ span }) => span.endMs));
    const span = { startMs: first.span.startMs, endMs };
    return toSources([{ ...first, sources: [...reports.values()], span }]);
  });
}

export const gapOutput = z
  .object({
    start: z.string().describe('Start of the missing time, in UTC.'),
    end: z.string().describe('End of the missing time, in UTC, exclusive.'),
    reason: z
      .enum([
        'not_published_yet',
        'before_history',
        'missing_upstream',
        'needs_eia_key',
        'upstream_unavailable',
        'key_rejected',
        'time_budget',
        'row_ceiling',
      ])
      .describe(
        "Why it is missing. missing_upstream: the source's archive lacks it, or has only a 0 there that its other numbers don't bear out. upstream_unavailable: the source did not answer. key_rejected: the source refused this server's key. time_budget and row_ceiling: this call stopped here; guidance says how to go on.",
      ),
    available_from: z
      .string()
      .optional()
      .describe('When the source is expected to publish it, in UTC.'),
    available_through: z
      .string()
      .optional()
      .describe(
        'End of the data there is so far, in UTC. For demand and generation, that is without an EIA key.',
      ),
    filled_by: z
      .literal('EIA')
      .optional()
      .describe("Present when EIA's hourly rows stand in for the operator's."),
  })
  .describe('One stretch without data.');

export function toGaps(gaps: readonly Gap[]): z.infer<typeof gapOutput>[] {
  return gaps.map((gap) => ({
    ...toWindow(gap),
    reason: gap.reason,
    ...(gap.availableFromMs !== undefined && { available_from: utcIso(gap.availableFromMs) }),
    ...(gap.availableThroughMs !== undefined && {
      available_through: utcIso(gap.availableThroughMs),
    }),
    ...(gap.filledBy !== undefined && { filled_by: gap.filledBy }),
  }));
}

export const datasetOutput = z
  .object({
    name: z.string().describe('Table name to use in SQL.'),
    row_count: z.number().int().describe('Rows stored.'),
    expires_at: z
      .string()
      .describe('When the table is removed, in UTC, or sooner when newer tables fill the store.'),
  })
  .describe('The table that stage stored.');

export const fuelMwOutput = z
  .object({
    natural_gas: optionalNumber('Natural gas, in MW.'),
    coal: optionalNumber('Coal, in MW.'),
    nuclear: optionalNumber('Nuclear, in MW.'),
    wind: optionalNumber('Wind, in MW.'),
    solar: optionalNumber('Solar, in MW.'),
    hydro: optionalNumber('Hydropower, in MW.'),
    pumped_storage: optionalNumber('Pumped storage, in MW. Negative while pumping.'),
    battery: optionalNumber('Batteries, in MW. Negative while charging.'),
    other_storage: optionalNumber('Other or unspecified storage, in MW. Negative while charging.'),
    oil: optionalNumber('Oil and petroleum products, in MW.'),
    dual_fuel: optionalNumber('Units that burn gas or oil, in MW.'),
    geothermal: optionalNumber('Geothermal, in MW.'),
    biomass: optionalNumber('Biomass and biogas, in MW.'),
    other: optionalNumber('Fuels the source groups as other, in MW.'),
    unknown: optionalNumber('Generation whose fuel the source does not state, in MW.'),
  } satisfies Record<Fuel, z.ZodType>)
  .describe('Generation by fuel, in MW. A fuel the source does not report is absent.');

/** Beside the fuels of any row or hour that `GenerationRow.eiaTotalMw` can be on. */
export const eiaTotalOutput = optionalNumber(
  "EIA's own total generation for the hour, in MW. Present only where the fuels add up to something else, by more than 100 MW and 10% of it. Absent where they agree, and where EIA's total wasn't there to compare.",
);

/* ── Places ─────────────────────────────────────────────────────────── */

const matchFields = {
  matched_on: z
    .enum(['id', 'alias', 'city', 'county', 'utility', 'node_name'])
    .describe('How the requested text was matched.'),
  matched_name: z.string().describe('The entry it matched, with its state for a city or county.'),
};

const toMatch = ({ matchedName, matchedOn }: Matched) => ({
  matched_on: matchedOn,
  matched_name: matchedName,
});

export const locationOutput = z
  .object({
    id: z
      .string()
      .describe(
        "The operator's ID, with its market in front where the ID alone means something else too. Works as input.",
      ),
    name: z.string().describe('Name of the location.'),
    type: locationType.describe('Kind of location.'),
    market: z.enum(OPERATOR_IDS).describe('Grid operator that prices it.'),
    timezone: z.string().describe('Clock that a bare date and local times use.'),
    ...matchFields,
    note: z.string().optional().describe('What to know about this match.'),
    alternates: z
      .array(candidateOutput)
      .describe('Other price points for the same place, such as its hub.'),
  })
  .describe('The price point the text resolved to.');

export function toLocation(
  match: Matched & { alternates: readonly Candidate[]; note?: string; point: LocationRecord },
  timeZone: string,
): z.infer<typeof locationOutput> {
  const { market, name, type } = match.point;
  return {
    id: pointText(match.point),
    name,
    type,
    market,
    timezone: timeZone,
    ...toMatch(match),
    ...(match.note !== undefined && { note: match.note }),
    alternates: toCandidates(match.alternates),
  };
}

/** Aggregate file hours can be missing a member whose other hours are present. */
export const missingAuthoritiesOutput = z
  .array(z.string())
  .optional()
  .describe(
    'Balancing authorities missing from this sum within their reporting spans. EIA aggregate API rows do not identify missing members.',
  );

export const regionOutput = z
  .object({
    id: z
      .string()
      .describe(
        'A balancing authority, sub-region or aggregate ID, such as PJM, PJM:CE, EIA:FLA or US48. Works as input.',
      ),
    name: z.string().describe('Name of the region.'),
    authority: z.string().describe('EIA respondent code of the balancing authority or aggregate.'),
    sub_region: z.string().optional().describe('EIA code of the sub-region within the authority.'),
    sub_region_name: z.string().optional().describe('Name of the sub-region.'),
    timezone: z.string().describe('Clock that a bare date and local times use.'),
    ...matchFields,
    utilities: z.array(z.string()).optional().describe('Utilities that serve the place.'),
    note: z.string().optional().describe('What to know about this match.'),
  })
  .describe('The grid region the text resolved to.');

export function toRegion(
  match: Matched & { region: RegionMatch; utilities?: readonly string[] },
): z.infer<typeof regionOutput> {
  const { authority, name, note, subRegion, subRegionName, timeZone } = match.region;
  return {
    id: regionText(match.region),
    name,
    authority,
    ...(subRegion !== undefined && { sub_region: subRegion }),
    ...(subRegionName !== undefined && { sub_region_name: subRegionName }),
    timezone: timeZone,
    ...toMatch(match),
    ...(match.utilities !== undefined && { utilities: [...match.utilities] }),
    ...(note !== undefined && { note }),
  };
}

export function toCandidates(candidates: readonly Candidate[]): z.infer<typeof candidateOutput>[] {
  return candidates.map(({ id, market, name, type, utilities }) => ({
    id,
    name,
    type,
    ...(market !== undefined && { market }),
    ...(utilities !== undefined && { utilities: [...utilities] }),
  }));
}
