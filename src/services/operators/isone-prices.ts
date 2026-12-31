/**
 * @fileoverview ISO-NE's registered real-time prices. Keep a request on one resolution across points.
 * @module services/operators/isone-prices
 */
import { z } from '@cyanheads/mcp-ts-core';
import { dayBounds, localDate, localDates } from '@/services/grid/clock.js';
import {
  type Block,
  cut,
  endOf,
  inside,
  newestOnly,
  toBlockSeries,
} from '@/services/grid/series.js';
import type { CallScope, PriceRow, Series, Window } from '@/services/grid/types.js';
import { unexpectedReply } from '@/services/net/fetch.js';
import { type CacheBudget, readUnits } from '@/services/net/unit-cache.js';
import {
  begin,
  dayPath,
  EASTERN,
  FIVE_MIN_MS,
  historyStart,
  timestamp,
  type WebService,
  webScope,
} from './isone-web.js';
import { tryRead } from './reply.js';

const quote = z.object({
  BeginDate: timestamp,
  LmpTotal: z.number(),
  EnergyComponent: z.number(),
  CongestionComponent: z.number(),
  LossComponent: z.number(),
  Location: z.object({ '@LocId': z.coerce.string() }),
});

/** Hub and zone numbers in ISO Express. Other points take their IDs from the location file. */
const TRADING_POINTS = new Map([
  ['.H.INTERNAL_HUB', '4000'],
  ['.Z.MAINE', '4001'],
  ['.Z.NEWHAMPSHIRE', '4002'],
  ['.Z.VERMONT', '4003'],
  ['.Z.CONNECTICUT', '4004'],
  ['.Z.RHODEISLAND', '4005'],
  ['.Z.SEMASS', '4006'],
  ['.Z.WCMASS', '4007'],
  ['.Z.NEMASSBOST', '4008'],
]);

/** A missing interval, unknown location or unaffordable request leaves all points to public files. */
export function createFiveMinutePrices(service: WebService, budget: CacheBudget) {
  const read = service.resource(
    budget,
    'five-minute real-time prices',
    'FiveMinLmps',
    'FiveMinLmp',
    quote,
  );
  return async (
    points: readonly string[],
    window: Window,
    call: CallScope,
    locations: (scope: CallScope) => Promise<ReadonlyMap<string, string>>,
  ) => {
    const now = Date.now();
    const today = localDate(now, EASTERN);
    const latest = window.kind === 'latest';
    const span = latest ? dayBounds(today, EASTERN) : window;
    if (span.startMs < historyStart(now) || span.startMs > now || service.refused()) return;
    const dates = localDates(span, EASTERN);
    const scope = webScope(call);
    // Three concurrent reads, one final per past day with a possible retry for preliminary data.
    if (dates.at(-1) !== today && span.endMs > now) return;
    if (Math.ceil((points.length * dates.length) / 3) * 1000 > scope.remainingMs()) return;
    if (
      !latest &&
      Math.ceil(span.endMs / FIVE_MIN_MS) - Math.floor(span.startMs / FIVE_MIN_MS) >
        call.rowsPerSeries
    )
      return;
    const ids = new Map(TRADING_POINTS);
    if (points.some((p) => !ids.has(p))) {
      const result = await tryRead(scope, locations);
      if (!result.ok) return;
      for (const [p, id] of result.value) ids.set(p, id);
    }
    if (points.some((p) => !ids.has(p))) return;
    const jobs = points.flatMap((point) => dates.map((date) => ({ point, date })));
    const results = await readUnits(scope, jobs, 3, async ({ point, date }) => {
      const id = ids.get(point);
      const part = cut(dayBounds(date, EASTERN), span);
      for (const kind of date === today ? ['prelim'] : ['final', 'prelim']) {
        const { rows: raw, source } = await read(
          scope,
          `/fiveminutelmp/${kind}/day/${dayPath(date)}/location/${id}`,
        );
        const rows = inside(
          raw.map((q) => {
            const startMs = begin(date, q.BeginDate, source.report, FIVE_MIN_MS);
            if (q.Location['@LocId'] !== id)
              throw unexpectedReply(source.report, 'wrong price location');
            return {
              startMs,
              lengthSec: 300,
              price: q.LmpTotal,
              energy: q.EnergyComponent,
              congestion: q.CongestionComponent,
              loss: q.LossComponent,
            };
          }),
          part,
        ).sort((a, b) => a.startMs - b.startMs);
        const last = rows.at(-1);
        if (!last || last.startMs > now) continue;
        if (!latest) {
          const first = Math.floor(part.startMs / FIVE_MIN_MS) * FIVE_MIN_MS;
          if (
            rows.some((r, i) => r.startMs !== first + i * FIVE_MIN_MS) ||
            endOf(last) < part.endMs
          )
            continue;
        }
        const block: Block<PriceRow> = {
          ...part,
          rows,
          sources: [source],
          lengthSec: 300,
          revision: kind === 'final' ? 'final' : 'preliminary',
        };
        return block;
      }
      return;
    });
    const found = new Map<string, Series<PriceRow>>();
    for (const [i, point] of points.entries()) {
      const blocks = results
        .slice(i * dates.length, (i + 1) * dates.length)
        .flatMap((r) => (r.ok && r.value ? [r.value] : []));
      if (blocks.length !== dates.length) return;
      const series = toBlockSeries(
        blocks,
        span,
        { basis: 'market_result' },
        { historyMs: span.startMs, settledMs: now },
      );
      found.set(point, latest ? newestOnly(series, span) : series);
    }
    return found;
  };
}
