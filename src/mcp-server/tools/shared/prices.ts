/**
 * @fileoverview What the price tools share: the fields of a price, the window each market type is read
 * over, what becomes of a place without a price, and what to know about a market's prices.
 * @module mcp-server/tools/shared/prices
 */

import { z } from '@cyanheads/mcp-ts-core';
import type { ServerConfig } from '@/config/server-config.js';
import { addDays, dayBounds, localDate } from '@/services/grid/clock.js';
import type {
  Gap,
  Interval,
  MarketType,
  OperatorId,
  OperatorModule,
  PriceRow,
  Series,
  Span,
  Window,
} from '@/services/grid/types.js';
import type { OperatorRegistry } from '@/services/operators/registry.js';
import type { Resolution } from '@/services/places/types.js';
import { noMarketGuidance, priceNotCoveredGuidance } from './guidance.js';
import {
  type Outcome,
  optionalNumber,
  outcomeFields,
  priceOutcome,
  resolveWindow,
  roundPrice,
  toCandidates,
  toRegion,
} from './schemas.js';
import { wordList } from './series-results.js';

/* ── Prices ─────────────────────────────────────────────────────────── */

export const MARKET_TYPES = ['real_time', 'day_ahead'] as const satisfies readonly MarketType[];

/** Spread it into any object that holds one price. */
export const priceFields = {
  price: z.number().describe('Price, in USD/MWh.'),
  energy: optionalNumber('Part of the price that is the same across the market, in USD/MWh.'),
  congestion: optionalNumber(
    'Part of the price from full transmission lines, in USD/MWh. It adds to the price.',
  ),
  loss: optionalNumber('Part of the price from power lost in the lines, in USD/MWh. It adds too.'),
  ghg: optionalNumber('Part of the price from greenhouse gas costs, in USD/MWh. CAISO only.'),
};

/** `outcomeFields` for a price result, which has no `available_through`. */
const { available_through: _, ...priceOutcomeFields } = outcomeFields;

export { priceOutcomeFields };

export function toPriceFields({
  congestion,
  energy,
  ghg,
  loss,
  price,
}: Omit<PriceRow, 'lengthSec' | 'startMs'>): z.infer<z.ZodObject<typeof priceFields>> {
  return {
    price: roundPrice(price),
    ...(energy !== undefined && { energy: roundPrice(energy) }),
    ...(congestion !== undefined && { congestion: roundPrice(congestion) }),
    ...(loss !== undefined && { loss: roundPrice(loss) }),
    ...(ghg !== undefined && { ghg: roundPrice(ghg) }),
  };
}

/** What to know about the prices of these markets, one sentence each. */
export function marketNotes(markets: ReadonlySet<OperatorId>): string[] {
  const withoutEnergy = (['MISO', 'NYISO'] as const).filter((market) => markets.has(market));
  return [
    ...(markets.has('ERCOT')
      ? ['ERCOT prices include reliability adders and have no component split.']
      : []),
    ...(withoutEnergy.length > 0
      ? [
          `${wordList(withoutEnergy)} ${withoutEnergy.length === 1 ? 'publishes' : 'publish'} no energy component: it is price minus congestion minus loss.`,
        ]
      : []),
    ...(markets.size > 1
      ? ['Market designs differ, so prices are not ranked across markets.']
      : []),
  ];
}

type PriceOutcome = Exclude<ReturnType<typeof priceOutcome>, 'needs_eia_key'>;

/** `priceOutcome()` without the outcome that only demand and generation have. */
export function priceSeriesOutcome(series: Series<Interval>): PriceOutcome {
  const outcome = priceOutcome(series);
  return outcome === 'needs_eia_key' ? 'no_data' : outcome;
}

/**
 * The module of a market that a price point resolved to.
 *
 * @throws {Error} When there is none, for which the resolver answers `price_not_covered` instead.
 */
export function operatorOf(operators: OperatorRegistry, market: OperatorId): OperatorModule {
  const operator = operators.get(market);
  if (!operator) throw new Error(`${market} has no module, and a price point there was resolved.`);
  return operator;
}

/* ── Windows ────────────────────────────────────────────────────────── */

/**
 * The window of each market type in one market. Without `end`, real-time prices run to now, and
 * day-ahead prices to the end of tomorrow, where `closeWindow` then cuts what isn't published. A start
 * after now has day-ahead prices alone, so beside them real time is asked for the same hours.
 *
 * @throws {McpError} `ValidationError` with reason `invalid_window`.
 */
export function priceWindows(
  input: { end?: string | undefined; start?: string | undefined },
  types: readonly MarketType[],
  timeZone: string,
): ReadonlyMap<MarketType, Window> {
  const nowMs = Date.now();
  const tomorrow = dayBounds(addDays(localDate(nowMs, timeZone), 1), timeZone);
  const windows = new Map<MarketType, Window>();
  if (types.includes('day_ahead')) {
    windows.set('day_ahead', resolveWindow(input, timeZone, tomorrow.endMs));
  }
  if (types.includes('real_time')) {
    const dayAhead = windows.get('day_ahead');
    const isAhead = dayAhead?.kind === 'range' && dayAhead.startMs >= nowMs;
    windows.set('real_time', isAhead ? dayAhead : resolveWindow(input, timeZone, nowMs));
  }
  return windows;
}

/**
 * Ends a day-ahead window that was sent without `end` at the last hour published. The hours after it
 * were never asked for, so their gap goes. `lastMs` is the end of the last row.
 */
export function closeWindow(
  window: Span,
  gaps: readonly Gap[],
  lastMs: number | undefined,
): { gaps: readonly Gap[]; window: Span } {
  const last = gaps.at(-1);
  const isOpen =
    last?.reason === 'not_published_yet' && last.endMs === window.endMs && last.startMs === lastMs;
  return isOpen
    ? { gaps: gaps.slice(0, -1), window: { startMs: window.startMs, endMs: last.startMs } }
    : { gaps, window };
}

/* ── Places without a price ─────────────────────────────────────────── */

/** Each operator's own page of current prices. */
const PRICE_PAGES: Readonly<Record<OperatorId, string>> = {
  CAISO: 'https://www.caiso.com/todays-outlook/prices',
  ERCOT: 'https://www.ercot.com/mktinfo/prices',
  MISO: 'https://www.misoenergy.org/markets-and-operations/real-time--market-data/markets-displays/',
  NYISO: 'https://www.nyiso.com/energy-market-operational-data',
  'ISO-NE': 'https://www.iso-ne.com/isoexpress/web/reports/pricing',
  SPP: 'https://pricecontourmap.spp.org/pricecontourmap/',
  PJM: 'https://dataviewer.pjm.com/',
};

export const officialUrl = (market: OperatorId): string => PRICE_PAGES[market];

/** A place that resolved to one price point. */
export type PricedPlace = Extract<Resolution, { kind: 'point' }>;

type ItemFields = Partial<z.infer<z.ZodObject<typeof outcomeFields>>> & {
  outcome: Extract<Outcome, 'ambiguous' | 'no_market' | 'not_found' | 'price_not_covered'>;
  region?: ReturnType<typeof toRegion>;
};

/** The result fields of a place that has no price here. */
export function withoutPrice(
  found: Exclude<Resolution, PricedPlace>,
  config: Pick<ServerConfig, 'disabledMarkets'>,
): ItemFields {
  switch (found.kind) {
    case 'ambiguous':
      return {
        outcome: found.kind,
        guidance: found.guidance,
        candidates: toCandidates(found.candidates),
        candidates_total: found.total,
      };
    case 'not_found':
      return { outcome: found.kind, guidance: found.guidance, why: found.why };
    case 'price_not_covered':
      return {
        outcome: found.kind,
        guidance: priceNotCoveredGuidance(found.market, config),
        official_url: officialUrl(found.market),
        region: toRegion(found),
      };
    case 'no_market':
    case 'region':
      return {
        outcome: 'no_market',
        guidance: noMarketGuidance(found.region),
        region: toRegion(found),
      };
  }
}
