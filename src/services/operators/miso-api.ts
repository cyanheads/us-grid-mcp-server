/**
 * @fileoverview What every reader of MISO shares: its clock, its public data API, and the forms that
 * the API writes numbers and times in.
 * @module services/operators/miso-api
 */

import type { z } from '@cyanheads/mcp-ts-core';
import { wallTime, wallToUtc } from '@/services/grid/clock.js';
import type { SourceRef } from '@/services/grid/types.js';
import { numberAt } from '@/services/net/csv.js';
import { lastModifiedMs, type SourceRequest, unexpectedReply } from '@/services/net/fetch.js';
import type { Pacers } from '@/services/net/pacers.js';
import type { OperatorBudgets } from './operator-deps.js';

export interface MisoDeps {
  readonly budgets: OperatorBudgets;
  readonly pacers: Pick<Pacers, 'heavyParse' | 'misoApi' | 'misoFiles'>;
}

/** Eastern Standard Time all year. */
export const ZONE = 'EST';
export const API = 'https://public-api.misoenergy.org/api/';

export const MINUTE_MS = 60_000;
export const FIVE_MIN_MS = 5 * MINUTE_MS;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;
export const FIVE_MIN_SEC = FIVE_MIN_MS / 1000;
export const HOUR_SEC = HOUR_MS / 1000;

/** How long a daily file or a short reply of the API usually takes. */
export const FILE_COST_MS = 1_000;

export function sourceOf({ report, url }: SourceRequest, reply: Response): SourceRef {
  const publishedAtMs = lastModifiedMs(reply);
  return {
    source: 'MISO',
    report,
    url,
    retrievedAtMs: Date.now(),
    ...(publishedAtMs !== undefined && { publishedAtMs }),
  };
}

export async function parseJson<T>(
  reply: Response,
  schema: z.ZodType<T>,
  report: string,
): Promise<T> {
  let value: unknown;
  try {
    value = JSON.parse(await reply.text());
  } catch (error) {
    if (error instanceof SyntaxError) throw unexpectedReply(report, 'the reply is not JSON');
    throw error;
  }
  const { data, success } = schema.safeParse(value);
  if (!success) throw unexpectedReply(report, 'the reply has another shape');
  return data;
}

/** The number in a string. `undefined` when it is blank. */
export const numberIn = (text: string): number | undefined => numberAt([text], 0);

export const notATime = (text: string, report: string) =>
  unexpectedReply(report, `"${text.slice(0, 40)}" is not a time`);

const MONTHS: ReadonlyMap<string, number> = new Map(
  ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map(
    (name, index) => [name, index + 1],
  ),
);
const REFERENCE = /^(\d{2})-([A-Za-z]{3})-(\d{4}) - Interval (\d{2}):(\d{2}) EST$/;

/** The label of a reply's newest interval, `23-Dec-2026 - Interval 23:55 EST`. */
export function referenceMs(text: string, report: string): number {
  const [, day, monthName = '', year, hour, minute] = REFERENCE.exec(text) ?? [];
  const month = MONTHS.get(monthName);
  if (minute === undefined || month === undefined) throw notATime(text, report);
  return wallToUtc(wallTime(Number(year), month, Number(day), Number(hour), Number(minute)), ZONE);
}
