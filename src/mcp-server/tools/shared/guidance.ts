/**
 * @fileoverview The `guidance` texts: what to do next about an item that came back without all of
 * its data. `seriesGuidance()` covers every outcome of a series that was read. The other functions
 * cover items that never reached one.
 * @module mcp-server/tools/shared/guidance
 */

import type { ServerConfig } from '@/config/server-config.js';
import { GENERATION_ONLY_AUTHORITIES } from '@/services/eia/authorities.js';
import { addDays, utcIso } from '@/services/grid/clock.js';
import { missingGaps } from '@/services/grid/series.js';
import type {
  Gap,
  GapReason,
  Interval,
  MarketType,
  OperatorId,
  Series,
  SourceId,
} from '@/services/grid/types.js';
import { FIRST_PRICE_DATE as ERCOT_FIRST_PRICE_DATE } from '@/services/operators/ercot.js';
import type { RegionMatch } from '@/services/places/types.js';
import { isStuck, nextStart, priceOutcome } from './schemas.js';

/** What a series holds. Prices go by their market type, and flows are those between neighbors. */
export type Asked = MarketType | 'demand' | 'flows' | 'generation';

type GapsField = 'forecast_gaps' | 'gaps' | 'neighbor_gaps' | 'none';

export interface SeriesQuestion {
  asked: Asked;
  /** Both price results are already in this response. */
  bothMarkets?: boolean;
  /** The ID matched a bundled point or an operator's list. */
  confirmed?: boolean;
  /** The result field that lists the gaps, for a text to point to. `gaps` unless given. */
  gapsIn?: GapsField;
  /** The location's `id`, or the region's `key`, such as `PJM:CE`. */
  id: string;
  /**
   * Set by a price-spike scan. A scan that ran out of time is sent again unchanged, because events
   * from two part-windows would be measured against two different lines.
   */
  isScan?: boolean;
  series: Series<Interval>;
  /**
   * Who was asked: the market for prices; for demand and generation, the operator where its own
   * feed covers the window, else `EIA`. A gap that names its own source goes by that.
   */
  source: SourceId;
}

/**
 * First day in EIA's half-year files. Demand by authority and flows start three years before the
 * rest. Some areas have their first hour days or weeks later.
 */
export const EIA_HISTORY_START = {
  demand: '2015-07-01',
  flows: '2015-07-01',
  generation: '2018-07-01',
  subRegionDemand: '2018-07-01',
} as const;

/** CAISO keeps this many months of prices. */
export const CAISO_HISTORY_MONTHS = 39;

/** ERCOT's price files for every other point are kept only this many days. */
export const ERCOT_NODE_HISTORY_DAYS = { real_time: 7, day_ahead: 31 } as const satisfies Record<
  MarketType,
  number
>;

const isPriceType = (asked: Asked): asked is MarketType =>
  asked === 'real_time' || asked === 'day_ahead';

const today = (): string => new Date().toISOString().slice(0, 10);

function monthsBefore(date: string, months: number): string {
  const [year = 0, month = 0, day = 0] = date.split('-').map(Number);
  // Date.UTC carries a month below zero into the years before.
  return new Date(Date.UTC(year, month - 1 - months, day)).toISOString().slice(0, 10);
}

/** Where a source's history begins, when that is known. A `before_history` gap ends with the window. */
function historyStart({ asked, id, source }: SeriesQuestion): string | undefined {
  if (source === 'EIA') {
    if (asked === 'flows') return EIA_HISTORY_START.flows;
    if (asked !== 'demand') return EIA_HISTORY_START.generation;
    const subRegion = id.includes(':') && !id.startsWith('EIA:');
    return subRegion ? EIA_HISTORY_START.subRegionDemand : EIA_HISTORY_START.demand;
  }
  if (!isPriceType(asked)) return;
  if (source === 'CAISO') return monthsBefore(today(), CAISO_HISTORY_MONTHS);
  if (source !== 'ERCOT') return;
  return /^(?:HB|LZ)_/.test(id)
    ? ERCOT_FIRST_PRICE_DATE
    : addDays(today(), -ERCOT_NODE_HISTORY_DAYS[asked]);
}

const HISTORY_POINTER =
  'usgrid_list_reference with topic "history" lists how far back each source goes.';

/** `<start> to <end>`, and how many more there are. */
function spansOf([first, ...others]: readonly Gap[], gapsIn: GapsField): string {
  if (!first) return 'part of the window';
  const span = `${utcIso(first.startMs)} to ${utcIso(first.endMs)}`;
  if (others.length === 0) return span;
  const more = `${span} and ${others.length} more ${others.length === 1 ? 'span' : 'spans'}`;
  return gapsIn === 'none' ? more : `${more} listed in ${gapsIn}`;
}

/** The earliest time any of the gaps is expected to fill. */
function availableFrom(gaps: readonly Gap[]): string | undefined {
  const times = gaps.flatMap(({ availableFromMs }) => availableFromMs ?? []);
  return times.length > 0 ? utcIso(Math.min(...times)) : undefined;
}

/** How far the data runs, when one of the gaps says. */
const throughOf = (gaps: readonly Gap[]): number | undefined =>
  gaps.find(({ availableThroughMs }) => availableThroughMs !== undefined)?.availableThroughMs;

const keyText = (gaps: readonly Gap[], asked: Asked): string =>
  needsEiaKeyGuidance(asked === 'generation' ? 'generation' : 'demand', throughOf(gaps));

/** What the figures are of. Flows are told apart from the demand of the same region. */
const subjectOf = ({ asked, id }: Pick<SeriesQuestion, 'asked' | 'id'>): string =>
  asked === 'flows' ? `flows between ${id} and its neighbors` : id;

/** What to say when a reason explains the whole window. */
function wholeWindowText(
  reason: GapReason | undefined,
  gaps: readonly Gap[],
  question: SeriesQuestion,
): string {
  const { asked, source } = question;
  const subject = subjectOf(question);
  switch (reason) {
    case 'not_published_yet': {
      const throughMs = throughOf(gaps);
      if (throughMs !== undefined) {
        return `${source}'s ${subject} run through ${utcIso(throughMs)}. Ask for a window that ends by then.`;
      }
      const expected = availableFrom(gaps);
      return expected
        ? `${source} has not published this window yet; it is expected around ${expected}. Call again then, or ask for an earlier window.`
        : `${source} has not published this window yet. Call again later, or ask for an earlier window.`;
    }
    case 'before_history': {
      const start = historyStart(question);
      const [gap] = gaps;
      // A start inside the window asked for would contradict the source, so it isn't quoted.
      const isBeforeStart = start && gap && utcIso(gap.startMs) < start;
      return `${isBeforeStart ? `${source} starts at ${start}` : `${source} has nothing this far back`}. Ask for a later window; ${HISTORY_POINTER}`;
    }
    default:
      if (isPriceType(asked) && question.confirmed) {
        const other = asked === 'day_ahead' ? 'real_time' : 'day_ahead';
        const next = question.bothMarkets
          ? `See its ${other} result or try another window.`
          : `Try another window or market_type "${other}".`;
        return `${source} has no ${asked.replaceAll('_', '-')} prices for ${subject} in this window. ${next}`;
      }
      // EIA's own 0 can stand where nothing was filed, so "nothing" would not be true of it.
      return `${source} has ${source === 'EIA' ? 'no usable figures' : 'nothing'} for ${subject} in this window. Try another window${isPriceType(asked) ? ', or check the id with usgrid_find_locations.' : `; ${HISTORY_POINTER}`}`;
  }
}

/** What to say about the holes one reason left in a series that has rows, or that stopped early. */
function partText(
  reason: GapReason,
  gaps: readonly Gap[],
  { asked, gapsIn = 'gaps', isScan, id, series, source }: SeriesQuestion,
): string {
  const spans = spansOf(gaps, gapsIn);
  const those = gaps.length === 1 ? 'that window' : 'those windows';
  switch (reason) {
    case 'time_budget':
    case 'row_ceiling':
      if (isStuck(series) && gaps[0]?.retryAfterSec !== undefined) {
        return notAskedGuidance(source, gaps[0].retryAfterSec);
      }
      if (isScan && reason === 'time_budget') {
        return 'Send the same call again to finish the scan; finished days are kept.';
      }
      return isStuck(series)
        ? 'Time ran out before the first rows were complete. Send the same call again; what was read is kept.'
        : `Reading stopped at ${nextStart(gaps)}. For the rest, call again for this item with start set to that time and the same end.`;
    case 'upstream_unavailable':
      return `${source} did not answer for ${spans}. Ask for ${those} again in a few minutes.`;
    case 'not_published_yet': {
      const expected = availableFrom(gaps);
      return `${source} has not published ${spans} yet${expected ? `; it is expected around ${expected}. Ask for ${those} again then.` : `. Ask for ${those} again later.`}`;
    }
    case 'needs_eia_key':
      return keyText(gaps, asked);
    case 'key_rejected':
      return source === 'ISO-NE' ? ISONE_ACCOUNT_TEXT : PJM_KEY_TEXT;
    case 'before_history':
      return `${source} starts at ${utcIso(Math.max(...gaps.map(({ endMs }) => endMs)))}, so nothing earlier is here; ${HISTORY_POINTER}`;
    case 'missing_upstream':
      if (source === 'EIA') {
        return `EIA has no usable figures for ${subjectOf({ asked, id })} from ${spans}. Asking again will not add them.`;
      }
      return isPriceType(asked)
        ? `${source} has nothing for ${id} from ${spans}. Asking again will not add it.`
        : `${source} has nothing for ${id} from ${spans}. Asking again will not add it, but source "eia" may have the whole hour.`;
  }
}

/** Reasons in the order a caller can act on them. */
const PART_ORDER: readonly GapReason[] = [
  'time_budget',
  'row_ceiling',
  'upstream_unavailable',
  'not_published_yet',
  'needs_eia_key',
  'key_rejected',
  'before_history',
  'missing_upstream',
];

const NO_DATA_ORDER: readonly GapReason[] = [
  'not_published_yet',
  'before_history',
  'missing_upstream',
];

/**
 * What to do next about a series, whatever its outcome: `undefined` when it is complete. A partial
 * series gets one sentence or two for each reason it has holes. Holes that EIA filled are left out.
 */
export function seriesGuidance(question: SeriesQuestion): string | undefined {
  const text = gapGuidance(question);
  const refused = question.series.gaps.some(
    (gap) => gap.source === 'ISO-NE' && gap.reason === 'key_rejected',
  );
  if (!refused || text?.includes(ISONE_ACCOUNT_TEXT)) return text;
  return text ? `${ISONE_ACCOUNT_TEXT} ${text}` : ISONE_ACCOUNT_TEXT;
}

function gapGuidance(question: SeriesQuestion): string | undefined {
  const { asked, id, series, source } = question;
  const gaps = missingGaps(series);
  const byReason = Map.groupBy(gaps, ({ reason }) => reason);
  const outcome = priceOutcome(series);
  switch (outcome) {
    case 'ok':
      return;
    case 'partial':
      return PART_ORDER.flatMap((reason) => {
        const bySource = Map.groupBy(byReason.get(reason) ?? [], (gap) => gap.source ?? source);
        return Array.from(bySource, ([who, found]) =>
          partText(reason, found, { ...question, source: who }),
        );
      }).join(' ');
    case 'upstream_unavailable':
      return upstreamUnavailableGuidance(byReason.get(outcome)?.[0]?.source ?? source);
    case 'needs_eia_key':
      return keyText(byReason.get('needs_eia_key') ?? [], asked);
    case 'price_not_covered':
      return byReason.get('key_rejected')?.[0]?.source === 'ISO-NE'
        ? ISONE_ACCOUNT_TEXT
        : PJM_KEY_TEXT;
    case 'no_data': {
      if (asked === 'demand' && GENERATION_ONLY_AUTHORITIES.has(id)) {
        return `${id} reports generation only. Call usgrid_get_generation with regions ["${id}"].`;
      }
      const reason = NO_DATA_ORDER.find((candidate) => byReason.has(candidate));
      const found = (reason && byReason.get(reason)) ?? [];
      return wholeWindowText(reason, found, { ...question, source: found[0]?.source ?? source });
    }
  }
}

/** `upstream_unavailable`: the source failed and nothing was read. */
export function upstreamUnavailableGuidance(source: SourceId): string {
  return `${source} did not answer. Call again for this item in a few minutes.`;
}

/* ── Conditions, which are read for now and take no window ───────────── */

export const ISONE_ACCOUNT_TEXT =
  'ISO-NE refused the ISO Express account. Ask the server operator to check ISONE_USERNAME and ISONE_PASSWORD.';

/** `partial` in conditions: nothing failed. `retryAfterSec` is set when a queue or a pause was in the way. */
export const notAskedGuidance = (source: SourceId, retryAfterSec: number | undefined): string =>
  retryAfterSec === undefined
    ? 'This call ran out of time before reading this. Send the same call again.'
    : `${source} could not be asked within this call. Send the same call again in ${Math.ceil(retryAfterSec)} seconds.`;

/** `no_data` in conditions: the source has this as a rule. */
export function nothingNowGuidance({ asked, id }: SeriesQuestion, source: SourceId): string {
  const [tool, input] = isPriceType(asked)
    ? ['usgrid_get_prices', 'locations']
    : [asked === 'demand' ? 'usgrid_get_load' : 'usgrid_get_generation', 'regions'];
  return `${source} has nothing for this now, and may be late. Call again in a few minutes. For earlier hours, call ${tool} with ${input} ["${id}"], start, and end.`;
}

/** `partial` for today's peak, when part of the day so far is missing. */
export const hiddenPeakGuidance = (gaps: readonly Gap[], source: SourceId): string =>
  `${source} has no usable demand from ${spansOf(gaps, 'none')}, so today's peak so far may have been higher.`;

/** `needs_eia_key`: the window is past the end of EIA's files. A key adds little to the fuel mix. */
export function needsEiaKeyGuidance(
  asked: 'demand' | 'generation',
  availableThroughMs: number | undefined,
): string {
  const files =
    availableThroughMs === undefined
      ? "EIA's keyless files end before this window. Ask for an earlier one"
      : `EIA's keyless files run through ${utcIso(availableThroughMs)}. Ask for a window ending by then`;
  const text = `${files}, or have the operator of this server set a working EIA_API_KEY to add later hours.`;
  return asked === 'generation'
    ? `${text} Even with a key, EIA's fuel mix runs only to about the end of yesterday.`
    : text;
}

const OTHER_DATA =
  'For demand and generation, call usgrid_get_load or usgrid_get_generation with this place in regions.';

const PJM_KEY_TEXT = `PJM prices need a working PJM key on this server. ${OTHER_DATA}`;

/** `price_not_covered`: a market this server gives no prices for, switched off or, for PJM, without a key. */
export function priceNotCoveredGuidance(
  market: OperatorId,
  { disabledMarkets }: Pick<ServerConfig, 'disabledMarkets'>,
): string {
  return market === 'PJM' && !disabledMarkets.has(market)
    ? PJM_KEY_TEXT
    : `${market} prices are switched off on this server. ${OTHER_DATA}`;
}

type NamedRegion = Pick<RegionMatch, 'key' | 'name' | 'subRegionName'>;

/** `Commonwealth Edison (PJM:CE)`. */
const regionLabel = ({ key, name, subRegionName }: NamedRegion): string =>
  `${subRegionName ?? name} (${key})`;

/** `no_market`: the area has no locational price. */
export function noMarketGuidance(region: NamedRegion): string {
  return `${regionLabel(region)} has no locational market price. For its demand and fuel mix, call usgrid_get_load or usgrid_get_generation with regions ["${region.key}"].`;
}

/** `no_data` for the flows of a sub-region. `whole` is its authority's id. */
export const wholeAuthorityFlowsGuidance = (whole: string): string =>
  `EIA publishes flows for whole balancing authorities only. Ask for ${whole}.`;

/** The operators that publish a wind and solar forecast without a key. */
const FORECAST_MARKETS: ReadonlySet<OperatorId> = new Set(['CAISO', 'ERCOT', 'SPP']);

/** `forecast_not_published`: no keyless wind and solar forecast for the region, or none in use. */
export function forecastNotPublishedGuidance(
  region: NamedRegion & Pick<RegionMatch, 'market'>,
  { disabledMarkets }: Pick<ServerConfig, 'disabledMarkets'>,
): string {
  const { market } = region;
  if (market && FORECAST_MARKETS.has(market) && disabledMarkets.has(market)) {
    return `The wind and solar forecast for ${regionLabel(region)} is ${market}'s, and ${market} is switched off on this server.`;
  }
  return `No public wind and solar forecast covers ${regionLabel(region)}. CAISO, ERCOT, and SPP publish one.`;
}
