/**
 * @fileoverview What every reader of SPP's portal shares: its addresses, its clock, the forms its files
 * write times in, and running reads side by side.
 * @module services/operators/spp-portal
 */

import { JsonRpcErrorCode, McpError } from '@cyanheads/mcp-ts-core/errors';
import { logger, withExtra } from '@cyanheads/mcp-ts-core/utils';
import { type WallTime, wallAt, wallTime, wallToUtc } from '@/services/grid/clock.js';
import type { SourceRef } from '@/services/grid/types.js';
import { type ReadScope, type SourceRequest, unexpectedReply } from '@/services/net/fetch.js';
import type { Pacers } from '@/services/net/pacers.js';
import type { OperatorBudgets } from './operator-deps.js';

export interface SppDeps {
  readonly budgets: OperatorBudgets;
  readonly pacers: Pick<Pacers, 'spp'>;
}

export const ZONE = 'America/Chicago';
export const PORTAL = 'https://portal.spp.org/';
export const SECOND_MS = 1_000;
export const MINUTE_MS = 60 * SECOND_MS;
export const FIVE_MIN_MS = 5 * MINUTE_MS;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;
/** How long what was read stays current. */
export const TTL_MS = {
  day: DAY_MS,
  missing: 5 * MINUTE_MS,
  newest: MINUTE_MS,
  priceDay: 7 * DAY_MS,
} as const;

/** Folders of the portal's file browser. */
export type Share =
  | 'da-lmp-by-settlement-location'
  | 'generation-mix-historical'
  | 'midterm-resource-forecast'
  | 'mtlf-vs-actual'
  | 'rtbm-lmp-by-location';

export const fileUrl = (share: Share, path: string): string =>
  `${PORTAL}file-browser-api/download/${share}?path=${encodeURIComponent(path)}`;

/** Lists a folder, as JSON. One that doesn't exist is an empty list. */
export const folderUrl = (share: Share, path: string): string =>
  `${PORTAL}file-browser-api/?fsName=${share}&type=folder&path=${encodeURIComponent(path)}`;

export const floorTo = (ms: number, stepMs: number): number => Math.floor(ms / stepMs) * stepMs;
export const ceilTo = (ms: number, stepMs: number): number => Math.ceil(ms / stepMs) * stepMs;

/** The digits of a wall reading, `202612240500`, as file names have them. */
export const stampOf = (wallMs: number): string =>
  new Date(wallMs).toISOString().slice(0, 16).replaceAll(/[-:T]/g, '');

/** SPP keeps daily files for this year and the last. Older years are one archive each. */
export const dailyFilesStartMs = (nowMs: number): number =>
  wallToUtc(wallTime(new Date(wallAt(nowMs, ZONE)).getUTCFullYear() - 1, 1, 1), ZONE);

export function sourceOf({ report, url }: SourceRequest, publishedAtMs?: number): SourceRef {
  return {
    source: 'SPP',
    report,
    url,
    retrievedAtMs: Date.now(),
    ...(publishedAtMs !== undefined && { publishedAtMs }),
  };
}

const US_TIME = /^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{2})(?::(\d{2}))?$/;
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

const notATime = (text: string, report: string) =>
  unexpectedReply(report, `"${text.slice(0, 40)}" is not a time`);

/**
 * `12/24/2026 05:00:00`, as its digits read. In a column of GMT that is the instant itself. A few
 * older files have been through a spreadsheet, and write `11/1/2015 7:30`.
 */
export function parseUsTime(text: string, report: string): WallTime {
  const [, month, day, year, hour, minute, second = '0'] = US_TIME.exec(text) ?? [];
  if (minute === undefined) throw notATime(text, report);
  return wallTime(
    Number(year),
    Number(month),
    Number(day),
    Number(hour),
    Number(minute),
    Number(second),
  );
}

/** `2026-12-24T04:55:00Z` */
export function parseIsoTime(text: string, report: string): number {
  const ms = ISO_TIME.test(text) ? Date.parse(text) : Number.NaN;
  if (Number.isNaN(ms)) throw notATime(text, report);
  return ms;
}

/**
 * Runs a parser on what several replies brought together. `fetchFrom` logs what isn't recognized in
 * one reply, and this does it for the whole.
 */
export async function parseJoined<T>(
  scope: ReadScope,
  report: string,
  parse: () => Promise<T> | T,
): Promise<T> {
  try {
    return await parse();
  } catch (error) {
    if (error instanceof McpError && error.code === JsonRpcErrorCode.SerializationError) {
      logger.error(`Reply not recognized. ${error.message}`, withExtra(scope.ctx, { report }));
    }
    throw error;
  }
}

/** Runs `task` for every item, `atOnce` at a time, and cancels the rest when one fails. */
export async function forEachOf<T>(
  scope: ReadScope,
  items: Iterable<T>,
  atOnce: number,
  task: (item: T, scope: ReadScope) => Promise<void>,
): Promise<void> {
  const stop = new AbortController();
  const inner: ReadScope = { ...scope, signal: AbortSignal.any([scope.signal, stop.signal]) };
  const queue = items[Symbol.iterator]();
  const runInTurn = async (): Promise<void> => {
    for (let next = queue.next(); !next.done; next = queue.next()) await task(next.value, inner);
  };
  try {
    await Promise.all(Array.from({ length: atOnce }, runInTurn));
  } catch (error) {
    stop.abort();
    throw error;
  }
}
