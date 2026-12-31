/**
 * @fileoverview Registered ISO Express JSON resources. Credentials never go to the public file host.
 * @module services/operators/isone-web
 */
import { Buffer } from 'node:buffer';
import { z } from '@cyanheads/mcp-ts-core';
import { serviceUnavailable } from '@cyanheads/mcp-ts-core/errors';
import { logger, withExtra } from '@cyanheads/mcp-ts-core/utils';
import { addDays, dayBounds, localDate } from '@/services/grid/clock.js';
import type { CallScope, SourceRef } from '@/services/grid/types.js';
import { lastModifiedMs, unexpectedReply } from '@/services/net/fetch.js';
import type { Upstream } from '@/services/net/pacers.js';
import { type CacheBudget, readCached, UnitCache } from '@/services/net/unit-cache.js';
import { readJson, sourceRef } from './reply.js';

export const EASTERN = 'America/New_York';
export const FIVE_MIN_MS = 300_000;
const BASE = 'https://webservices.iso-ne.com/api/v1.1';
const COST_MS = 1000;

/** Leave time for the hourly files or EIA after a stalled registered service. */
export function webScope(call: CallScope): CallScope {
  const duration = Math.floor(call.remainingMs() / 2);
  const deadlineMs = Date.now() + duration;
  return {
    ...call,
    deadlineMs,
    remainingMs: () => Math.max(0, deadlineMs - Date.now()),
    signal: AbortSignal.any([call.signal, AbortSignal.timeout(duration)]),
  };
}

/** Rolling window used for registered telemetry and prices. An individual feed can start later. */
export const ISO_EXPRESS_HISTORY_DAYS = 365;
export const historyStart = (nowMs: number) =>
  dayBounds(addDays(localDate(nowMs, EASTERN), -ISO_EXPRESS_HISTORY_DAYS), EASTERN).startMs;
export const dayPath = (date: string) => date.replaceAll('-', '');

export interface Account {
  password: string;
  username: string;
}

interface Report<T> {
  rows: T[];
  source: SourceRef;
}

export type WebService = ReturnType<typeof createWebService>;

/** Each resource has its own typed cache, in the same pools as the public files. */
export function createWebService({ username, password }: Account, upstream: Upstream) {
  const headers = {
    Accept: 'application/json',
    Authorization: `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`,
  };
  let refusedUntilMs = 0;
  const refused = () => Date.now() < refusedUntilMs;
  const denied = () =>
    serviceUnavailable('ISO-NE refused the ISO Express account.', {
      reason: 'key_rejected',
      retryable: false,
    });

  function resource<T>(
    budget: CacheBudget,
    name: string,
    collection: string,
    item: string,
    schema: z.ZodType<T>,
  ) {
    const cache = new UnitCache<Report<T>>(budget);
    // Empty days can be either an empty string or a collection without the list.
    const records = z.union([z.array(schema), schema.transform((value) => [value])]);
    const envelope = z.object({
      [collection]: z.union([z.literal(''), z.object({ [item]: records.optional() })]),
    });
    return async (call: CallScope, path: string) => {
      call.ctx.signal.throwIfAborted();
      if (refused()) throw denied();
      const report = `ISO-NE ${name} (registered service, unverified with an account)`;
      const url = BASE + path;
      return await readCached(
        call,
        cache,
        upstream,
        {
          report,
          url,
          headers,
          redirect: 'error',
          omitErrorBody: true,
          expect: [401, 403, 404],
          key: url,
          costMs: COST_MS,
          ttlMs: 60_000,
          bytes: ({ rows }) => 512 + rows.length * 320,
        },
        async (reply) => {
          if (reply.status === 401 || reply.status === 403) {
            if (refusedUntilMs === 0)
              logger.error(
                'ISO-NE refused the account in ISONE_USERNAME and ISONE_PASSWORD.',
                withExtra(call.ctx, { report }),
              );
            refusedUntilMs = Date.now() + 60_000;
            throw denied();
          }
          const source = sourceRef('ISO-NE', { url, report }, lastModifiedMs(reply));
          if (reply.status === 404) return { rows: [], source };
          const data = (await readJson(reply, envelope, report))[collection];
          const rows = data ? (data[item] ?? []) : [];
          return { rows, source };
        },
      );
    };
  }
  return { refused, resource };
}

/** Retain the offset on the repeated hour and reject observations for the wrong operating date. */
export function begin(date: string, stamp: string, report: string, stepMs: number): number {
  const startMs = Date.parse(stamp);
  if (!Number.isFinite(startMs) || startMs % stepMs !== 0 || localDate(startMs, EASTERN) !== date)
    throw unexpectedReply(report, 'invalid interval or wrong operating date');
  return startMs;
}

export const timestamp = z.iso.datetime({ offset: true });
