/**
 * @fileoverview EIA's half-year files, whatever they hold: which of them a window needs, reading and
 * keeping them, and why hours of a window are in none.
 * @module services/eia/half-years
 */

import { config } from '@cyanheads/mcp-ts-core/config';
import type { CallScope, Gap, RegionSpan, SourceRef, Span } from '@/services/grid/types.js';
import { readLines, splitCells, splitRow } from '@/services/net/csv.js';
import {
  failedRead,
  fetchFrom,
  isHtml,
  lastModifiedMs,
  type ReadScope,
  type SourceRequest,
  unexpectedReply,
  withoutStalls,
} from '@/services/net/fetch.js';
import type { Pacers } from '@/services/net/pacers.js';
import {
  type CacheBudget,
  readUnits,
  UnitCache,
  type UnitResult,
} from '@/services/net/unit-cache.js';

export const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;

const FILES_URL = 'https://www.eia.gov/electricity/gridmonitor/sixMonthFiles/';
const HEAD_COST_MS = 1_000;
/** EIA sends a whole file in a few seconds. One that stops coming would hold up every other reader. */
const STALL_MS = 5_000;
/** EIA rewrites every file once a day. */
const RECENT_TTL_MS = HOUR_MS;
const OLDER_TTL_MS = 24 * HOUR_MS;
/** How far into a half-year its file may still be missing. */
const NEW_FILE_GRACE_MS = 7 * DAY_MS;

/** A file's dates are local, so it begins and ends 4 to 8 hours after midnight in UTC. */
export const EARLIEST_MIDNIGHT_MS = 4 * HOUR_MS;
export const LATEST_MIDNIGHT_MS = 8 * HOUR_MS;

/**
 * How far into a half-year the file before it is read too. Some sub-regions lag by weeks, so their
 * last hour can still be in the older file.
 */
const SETTLING_MS = 30 * DAY_MS;

/**
 * What every request to EIA sends. Its file host refuses Node's default client name with a 403, and
 * serves a client that names itself with an address.
 */
export function eiaHeaders(): Record<string, string> {
  return {
    'User-Agent': `us-grid-mcp-server/${config.mcpServerVersion} (+https://github.com/cyanheads/us-grid-mcp-server)`,
  };
}

/** Half-years counted in a row, so the next one is one more: the halves of 2026 are 4052 and 4053. */
export type HalfYear = number;

/** `wallMs` is a local reading, held as the epoch milliseconds of the same digits in UTC. */
export function halfYearAt(wallMs: number): HalfYear {
  const date = new Date(wallMs);
  return date.getUTCFullYear() * 2 + (date.getUTCMonth() < 6 ? 0 : 1);
}

/** Midnight at the start of its first date, as a wall reading. */
export function halfYearStart(half: HalfYear): number {
  return Date.UTC(half >> 1, (half & 1) * 6, 1);
}

/** Hours from that midnight in UTC to the end of its last local day, wherever that is. */
export const hoursInFile = (half: HalfYear): number =>
  (halfYearStart(half + 1) - halfYearStart(half) + LATEST_MIDNIGHT_MS) / HOUR_MS;

/* ── Rows ───────────────────────────────────────────────────────────── */

const US_TIME = /^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{2}):(\d{2}) ([AP])M$/;

/**
 * `07/01/2026 6:00:00 AM`, as the epoch milliseconds the same digits have in UTC.
 *
 * @throws {McpError} `reason: 'unexpected_reply'` for text of another form.
 */
export function parseUsTime(text: string, report: string): number {
  const [, month, day, year, hour, minute, second, half] = US_TIME.exec(text) ?? [];
  if (half === undefined) throw unexpectedReply(report, `"${text.slice(0, 40)}" is not a time`);
  return Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    (Number(hour) % 12) + (half === 'P' ? 12 : 0),
    Number(minute),
    Number(second),
  );
}

/** What a parser is told of the file it reads. */
export interface FileToRead {
  half: HalfYear;
  /** The authorities to keep, or all of them when absent. */
  keep?: ReadonlySet<string>;
  report: string;
  scope: ReadScope;
}

/** One row of an authority to keep. `hour` counts from the file's first midnight in UTC. */
export interface FileRow<Columns> {
  authority: string;
  cells: readonly string[];
  columns: Columns;
  hour: number;
}

/**
 * Reads a file's rows as they arrive, and returns its columns. EIA ends every line with a line break,
 * so a file without its last one is cut short, whoever's row it is cut in.
 */
export async function readRows<Columns extends { authority: number; utcEnd: number }>(
  body: ReadableStream<Uint8Array>,
  { half, keep, report }: FileToRead,
  readHeader: (header: readonly string[]) => Columns,
  onRow: (row: FileRow<Columns>) => void,
): Promise<Columns> {
  const baseMs = halfYearStart(half);
  const hours = hoursInFile(half);
  let header: string[] | undefined;
  let columns: Columns | undefined;
  await readLines(
    body,
    (line) => {
      if (!header || !columns) {
        header = splitCells(line);
        columns = readHeader(header);
        return;
      }
      // The authority comes first in every file. Most rows end here when only some are kept.
      if (keep && columns.authority === 0 && !keep.has(line.slice(0, line.indexOf(',')))) return;
      const cells = splitRow(line, header, report);
      const authority = cells[columns.authority] ?? '';
      if (keep && !keep.has(authority)) return;
      const hour = (parseUsTime(cells[columns.utcEnd] ?? '', report) - baseMs) / HOUR_MS - 1;
      if (!Number.isInteger(hour) || hour < 0 || hour >= hours) {
        throw unexpectedReply(report, 'a row lies outside the half-year');
      }
      onRow({ authority, cells, columns, hour });
    },
    report,
  );
  if (!columns) throw unexpectedReply(report, 'the file is empty');
  return columns;
}

/* ── Files ──────────────────────────────────────────────────────────── */

/** `Region` is what is kept of one region: at least the span of its rows, with or without values. */
export interface HalfYearFile<Region extends Span> {
  /** The start of hour 0 of every column. */
  readonly baseMs: number;
  /** The authorities that were asked for. Absent when all were kept. */
  readonly kept?: ReadonlySet<string>;
  /** Keyed by `RegionRef.key`. */
  readonly regions: ReadonlyMap<string, Region>;
  readonly source: SourceRef;
}

/** One kind of file that EIA writes for every half-year. */
export interface FileKind<Region extends Span> {
  /** Memory that a region takes. */
  bytes(region: Region): number;
  /** A download and its parse. */
  costMs: number;
  /** What the file is about, as its report's name has it. */
  holds: string;
  /** Whether every region is kept, asked for or not. */
  isWhole(isRecent: boolean): boolean;
  maxBytes: number;
  /** As in the file's name, such as `BALANCE`. */
  name: string;
  parse(body: ReadableStream<Uint8Array>, file: FileToRead): Promise<ReadonlyMap<string, Region>>;
}

export interface FileRequest<Region extends Span> {
  /** Authority codes. Regions of any others may be missing from the result. */
  authorities: readonly string[];
  half: HalfYear;
  /** Looks for a new version each hour instead of each day. */
  isRecent: boolean;
  kind: FileKind<Region>;
}

export interface HalfYearFiles<Region extends Span> {
  /** Reads worth having under way at once. */
  readonly atOnce: number;
  /**
   * `undefined` for a half-year in its first days that has no file yet.
   *
   * @throws As `UnitCache.read`.
   */
  read(request: FileRequest<Region>, call: CallScope): Promise<HalfYearFile<Region> | undefined>;
}

export interface HalfYearFilesDeps {
  /** Memory for files that still grow, and for the others. */
  readonly budgets: { readonly older: CacheBudget; readonly recent: CacheBudget };
  readonly pacers: Pick<Pacers, 'eiaFiles' | 'heavyParse'>;
}

export function createHalfYearFiles<Region extends Span>({
  budgets,
  pacers,
}: HalfYearFilesDeps): HalfYearFiles<Region> {
  type File = HalfYearFile<Region> | undefined;
  const recent = new UnitCache<File>(budgets.recent);
  const older = new UnitCache<File>(budgets.older);
  /** The authorities that each caller waits for, by file. One download then serves them all. */
  const wanted = new Map<string, Set<readonly string[]>>();

  const download = (
    scope: ReadScope,
    request: SourceRequest,
    { half, kind }: Pick<FileRequest<Region>, 'half' | 'kind'>,
    kept: ReadonlySet<string> | undefined,
  ): Promise<File> =>
    fetchFrom(pacers.eiaFiles, scope, request, async (reply) => {
      const { report, url } = request;
      // EIA answers 200 with a page for a file that doesn't exist.
      if (isHtml(reply)) return;
      const { body } = reply;
      if (!body) throw unexpectedReply(report, 'the file is empty');
      const regions = await pacers.heavyParse.run(
        () =>
          kind.parse(withoutStalls(body, { report, stallMs: STALL_MS }), {
            half,
            report,
            scope,
            ...(kept && { keep: kept }),
          }),
        { signal: scope.signal, maxWaitMs: scope.remainingMs() },
      );
      const publishedAtMs = lastModifiedMs(reply);
      return {
        baseMs: halfYearStart(half),
        regions,
        ...(kept && { kept }),
        source: {
          source: 'EIA',
          report,
          url,
          retrievedAtMs: Date.now(),
          ...(publishedAtMs !== undefined && { publishedAtMs }),
        },
      };
    });

  return {
    atOnce: pacers.eiaFiles.atOnce,
    async read({ authorities, half, isRecent, kind }, call) {
      const months = half & 1 ? ['Jul', 'Dec'] : ['Jan', 'Jun'];
      const name = `EIA930_${kind.name}_${half >> 1}_${months.join('_')}.csv`;
      const request: SourceRequest = {
        url: FILES_URL + name,
        report: `Form EIA-930 ${kind.holds}, ${months.join('-')} ${half >> 1}`,
        headers: eiaHeaders(),
        costMs: kind.costMs,
        maxBytes: kind.maxBytes,
        acceptsHtml: isRecent && Date.now() < halfYearStart(half) + NEW_FILE_GRACE_MS,
      };
      const whole = kind.isWhole(isRecent);
      const covers = (file: File) =>
        !file?.kept || (!whole && authorities.every((authority) => file.kept?.has(authority)));
      const waiting = wanted.get(name) ?? new Set();
      wanted.set(name, waiting.add(authorities));
      const cache = isRecent ? recent : older;
      try {
        return await cache.read(call, {
          key: name,
          costMs: kind.costMs,
          ttlMs: isRecent ? RECENT_TTL_MS : OLDER_TTL_MS,
          bytes: (file) =>
            Array.from(file?.regions.values() ?? [], kind.bytes).reduce((a, b) => a + b, 1_000),
          covers,
          load: async (scope, held) => {
            const { isFresh = false, value } = held ?? {};
            if (value && !isFresh && covers(value)) {
              const head = { ...request, method: 'HEAD', costMs: HEAD_COST_MS } as const;
              const changedMs = await fetchFrom(pacers.eiaFiles, scope, head, lastModifiedMs);
              if (changedMs !== undefined && changedMs === value.source.publishedAtMs) return value;
            }
            // What was kept is read again with the rest, since EIA may have written the file anew.
            const kept = whole
              ? undefined
              : new Set([...((isFresh && value?.kept) || []), ...[...waiting].flat()]);
            // An absent file is normal only before the first publication.
            const file = await download(scope, request, { half, kind }, kept);
            if (!file && value)
              throw unexpectedReply(request.report, 'the published file is missing');
            return file;
          },
        });
      } catch (error) {
        // Each waiter needs its own coverage check. Never put the fallback back in the cache.
        const held = cache.held(name);
        if (
          !held ||
          !covers(held) ||
          Date.now() - held.source.retrievedAtMs >= DAY_MS ||
          failedRead(error, call).reason !== 'upstream_unavailable'
        )
          throw error;
        return { ...held, source: { ...held.source, refreshFailed: true } };
      } finally {
        waiting.delete(authorities);
      }
    },
  };
}

/* ── The files of a window ──────────────────────────────────────────── */

export interface FilesRead<Region extends Span> {
  /** The first half-year whose file still grows. Absent when the windows end before it. */
  recentFrom?: HalfYear;
  /** In time order. A half-year without a file yet has no entry. */
  results: ReadonlyMap<HalfYear, UnitResult<HalfYearFile<Region>>>;
}

/** Reads the files that hold the regions' spans, and the newest ones when a span comes near them. */
export async function readHalfYears<Region extends Span>(
  files: HalfYearFiles<Region>,
  kind: FileKind<Region>,
  asked: readonly RegionSpan[],
  { firstHalf, nowMs }: { firstHalf: HalfYear; nowMs: number },
  call: CallScope,
): Promise<FilesRead<Region>> {
  const startMs = Math.min(...asked.map((region) => region.startMs));
  const endMs = Math.max(...asked.map((region) => region.endMs));
  const newest = halfYearAt(nowMs - EARLIEST_MIDNIGHT_MS);
  const recentFrom = nowMs < halfYearStart(newest) + SETTLING_MS ? newest - 1 : newest;
  const isRecent = endMs > halfYearStart(recentFrom) + EARLIEST_MIDNIGHT_MS;

  const halvesFrom = (firstWall: number, lastWall: number): HalfYear[] => {
    const first = Math.max(firstHalf, halfYearAt(firstWall));
    const last = Math.min(newest, halfYearAt(lastWall));
    return Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => first + index);
  };
  const lastMs = endMs - 1;
  /** With an hour of the spans in at least one time zone, and in all of them. */
  const possible = halvesFrom(startMs - LATEST_MIDNIGHT_MS, lastMs - EARLIEST_MIDNIGHT_MS);
  const certain = new Set(halvesFrom(startMs - EARLIEST_MIDNIGHT_MS, lastMs - LATEST_MIDNIGHT_MS));
  if (isRecent) for (let half = recentFrom; half <= newest; half++) certain.add(half);
  const lastPossible = possible.at(-1);
  if (certain.size === 0 && lastPossible !== undefined) certain.add(lastPossible);

  const authorities = [...new Set(asked.map(({ authority }) => authority))];
  const read = new Map<HalfYear, UnitResult<HalfYearFile<Region> | undefined>>();
  const readAll = async (halves: readonly HalfYear[]) => {
    const results = await readUnits(call, halves, files.atOnce, (half) =>
      files.read({ authorities, half, isRecent: half >= recentFrom, kind }, call),
    );
    for (const [index, result] of results.entries()) read.set(halves[index] ?? newest, result);
  };
  await readAll([...certain].sort((a, b) => a - b));

  // A window that begins or ends at a local midnight between two files needs both only in some time
  // zones. Where a region begins and ends in the file already read shows which.
  const reaches = (half: HalfYear, isReached: (region: Region, span: Span) => boolean) => {
    const result = read.get(half);
    return asked.every((own) => {
      const region = result?.ok ? result.value?.regions.get(own.key) : undefined;
      return region !== undefined && isReached(region, own);
    });
  };
  const isNeeded = (half: HalfYear) =>
    certain.has(half + 1)
      ? !reaches(half + 1, (region, own) => region.startMs <= own.startMs)
      : !reaches(half - 1, (region, own) => region.endMs >= own.endMs);
  await readAll(possible.filter((half) => !certain.has(half) && isNeeded(half)));

  const results = new Map<HalfYear, UnitResult<HalfYearFile<Region>>>();
  let stopped: UnitResult<HalfYearFile<Region>> | undefined;
  for (const [half, result] of [...read].sort(([a], [b]) => a - b)) {
    if (!stopped && !result.ok && result.failed.reason === 'time_budget') stopped = result;
    if (stopped) results.set(half, stopped);
    else if (!result.ok) results.set(half, result);
    else if (result.value) results.set(half, { ok: true, value: result.value });
  }
  return { results, ...(isRecent && { recentFrom }) };
}

/** What a half-year's file has of a region, when it was read. */
export function regionIn<Region extends Span>(
  { results }: FilesRead<Region>,
  half: HalfYear,
  key: string,
): Region | undefined {
  const result = results.get(half);
  return result?.ok ? result.value.regions.get(key) : undefined;
}

/* ── Hours without a row ────────────────────────────────────────────── */

/** The hours of a region in files that couldn't be read. Those of a file that grows have no end. */
export function failedHours(read: FilesRead<Span>, key: string): Gap[] {
  const { recentFrom, results } = read;
  return Array.from(results).flatMap(([half, result]) => {
    if (result.ok) return [];
    const isGrowing = recentFrom !== undefined && half >= recentFrom;
    const lastMidnightMs = halfYearStart(half + 1) + LATEST_MIDNIGHT_MS;
    return {
      ...result.failed,
      startMs: regionIn(read, half - 1, key)?.endMs ?? halfYearStart(half) + EARLIEST_MIDNIGHT_MS,
      endMs:
        isGrowing && !results.has(half + 1)
          ? Number.POSITIVE_INFINITY
          : Math.min(regionIn(read, half + 1, key)?.startMs ?? lastMidnightMs, lastMidnightMs),
    };
  });
}

/**
 * The hours before EIA's first file. A region that begins later than the file's first day is missing
 * until then, not older than the source.
 */
export function beforeHistory(
  { results }: FilesRead<Span>,
  key: string,
  firstHalf: HalfYear,
  startMs: number,
): Gap {
  const first = results.get(firstHalf);
  const region = first?.ok ? first.value.regions.get(key) : undefined;
  const baseMs = halfYearStart(firstHalf);
  return {
    startMs,
    endMs: region
      ? Math.min(region.startMs, baseMs + LATEST_MIDNIGHT_MS)
      : baseMs + EARLIEST_MIDNIGHT_MS,
    reason: 'before_history',
  };
}

/** Where reading stopped for good, whatever is known of the hours after it. */
export function whereTimeRanOut(reasons: readonly Gap[]): Gap | undefined {
  return reasons
    .filter(({ reason }) => reason === 'time_budget')
    .toSorted((a, b) => a.startMs - b.startMs)[0];
}

/**
 * Gives each hole the reason that applies to it, or several where it crosses from one to another.
 * `reasons` may overlap: the last one that covers an hour wins.
 */
export function explainHoles(holes: readonly Span[], reasons: readonly Gap[]): Gap[] {
  return holes.flatMap((hole) => {
    const edges = reasons
      .flatMap(({ startMs, endMs }) => [startMs, endMs])
      .filter((ms) => ms > hole.startMs && ms < hole.endMs)
      .sort((a, b) => a - b);
    const gaps: Gap[] = [];
    let startMs = hole.startMs;
    let previous: Gap | undefined;
    for (const endMs of [...edges, hole.endMs]) {
      const reason = reasons.findLast((span) => span.startMs <= startMs && endMs <= span.endMs);
      const last = gaps.at(-1);
      if (last && reason === previous) last.endMs = endMs;
      else if (reason && startMs < endMs) gaps.push({ ...reason, startMs, endMs });
      previous = reason;
      startMs = endMs;
    }
    return gaps;
  });
}
