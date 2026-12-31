/**
 * @fileoverview Lists what the server covers, from bundled tables and this deployment's settings.
 * It reads no upstream.
 * @module mcp-server/tools/definitions/list-reference
 */

import { tool, z } from '@cyanheads/mcp-ts-core';
import { escapeMarkdownInline, markdown } from '@cyanheads/mcp-ts-core/utils';
import { getServerConfig, type ServerConfig } from '@/config/server-config.js';
import {
  CAISO_HISTORY_MONTHS,
  EIA_HISTORY_START,
  ERCOT_NODE_HISTORY_DAYS,
} from '@/mcp-server/tools/shared/guidance.js';
import { MARKET_TYPES } from '@/mcp-server/tools/shared/prices.js';
import { locationType, marketInput, SOURCE_IDS } from '@/mcp-server/tools/shared/schemas.js';
import { AGGREGATES } from '@/services/eia/aggregates.js';
import { GENERATION_ONLY_AUTHORITIES } from '@/services/eia/authorities.js';
import { FUELS, nativeFuelLabels } from '@/services/grid/fuels.js';
import { SPP_LOAD_DAYS } from '@/services/grid/planner.js';
import type { Fuel, OperatorId, SourceId } from '@/services/grid/types.js';
import { FIRST_PRICE_DATE as ERCOT_FIRST_PRICE_DATE } from '@/services/operators/ercot.js';
import { ISO_EXPRESS_HISTORY_DAYS } from '@/services/operators/isone-web.js';
import { OPERATOR_IDS } from '@/services/operators/operator-ids.js';
import { pointText, regionText } from '@/services/places/bundled-places.js';
import { REGIONS } from '@/services/places/data/regions.data.js';
import { SUB_REGIONS } from '@/services/places/data/sub-regions.data.js';
import { TRADING_POINTS } from '@/services/places/data/trading-points.data.js';
import type { RegionRow } from '@/services/places/types.js';

const TOPICS = ['regions', 'trading_points', 'fuels', 'history', 'terms', 'glossary'] as const;
type Topic = (typeof TOPICS)[number];

const HISTORY_DATA = [
  'real_time_price',
  'day_ahead_price',
  'demand',
  'neighbor_flows',
  'generation',
  'wind_solar_forecast',
] as const;

const entryOutput = z
  .object({
    id: z
      .string()
      .describe(
        'Identifier. For regions and trading_points, it works as input to the other tools.',
      ),
    name: z.string().describe('Plain name.'),
    description: z.string().describe('What the entry is, or what to know about it.'),
    source: z.enum(SOURCE_IDS).optional().describe('history and terms: who publishes the data.'),
    market: z
      .enum(OPERATOR_IDS)
      .optional()
      .describe('regions and trading_points: grid operator it belongs to.'),
    type: locationType.optional().describe('trading_points: kind of point.'),
    market_types: z
      .array(z.enum(MARKET_TYPES))
      .optional()
      .describe('trading_points: prices it has.'),
    region: z
      .string()
      .optional()
      .describe('trading_points: id of the grid region the point is in.'),
    scanned: z
      .boolean()
      .optional()
      .describe('trading_points: whether usgrid_find_price_spikes reads it when given the market.'),
    aliases: z
      .array(z.string())
      .optional()
      .describe('regions and trading_points: other names that work as input.'),
    timezone: z
      .string()
      .optional()
      .describe('regions: clock that a bare date uses. EST is Eastern Standard Time all year.'),
    sub_regions: z
      .array(z.string())
      .optional()
      .describe('regions: sub-regions with their own demand, each as its id and then its name.'),
    demand_source: z
      .enum(SOURCE_IDS)
      .optional()
      .describe('regions: who serves recent demand on this server. Absent when nobody does.'),
    generation_source: z
      .enum(SOURCE_IDS)
      .optional()
      .describe('regions: who serves recent generation by fuel on this server.'),
    price_source: z
      .enum(OPERATOR_IDS)
      .optional()
      .describe('regions: who serves prices on this server. Absent when it has none.'),
    native_labels: z
      .array(z.string())
      .optional()
      .describe('fuels: each source, then its own labels for this fuel, added together.'),
    data: z.enum(HISTORY_DATA).optional().describe('history: kind of data.'),
    starts: z
      .string()
      .optional()
      .describe(
        'history: where the data begins, as a date or a time back from today. Absent when not known.',
      ),
    delay: z.string().optional().describe('history: how soon data appears.'),
    native_minutes: z
      .number()
      .optional()
      .describe("history: length of the source's own interval, in minutes."),
    per_call: z.string().optional().describe('history: about how much one call can read.'),
    url: z.string().optional().describe("terms: the source's own terms page."),
    credit: z.string().optional().describe('terms: name to credit.'),
    reuse: z.string().optional().describe('terms: what the source says about reuse.'),
  })
  .describe('One entry. Fields other than id, name, and description depend on the topic.');

type Entry = z.infer<typeof entryOutput>;

/* ── Regions and trading points ─────────────────────────────────────── */

type PriceConfig = Pick<ServerConfig, 'disabledMarkets' | 'pjmApiKey'>;

/** The authorities whose demand and generation an operator's own feed covers. */
const OWN_FEEDS: ReadonlyMap<string, OperatorId> = new Map([
  ['CISO', 'CAISO'],
  ['ERCO', 'ERCOT'],
  ['MISO', 'MISO'],
  ['NYIS', 'NYISO'],
  ['SWPP', 'SPP'],
  ['SWPW', 'SPP'],
]);

/** Each authority's points are priced by one market. */
const PRICED_BY: ReadonlyMap<string, OperatorId> = new Map(
  TRADING_POINTS.map(({ authority, market }) => [authority, market]),
);

const hasIsoExpress = (config: ServerConfig): boolean =>
  !config.disabledMarkets.has('ISO-NE') && !!config.isoneUsername && !!config.isonePassword;

function priceText(market: OperatorId | undefined, config: PriceConfig): string {
  if (!market) return 'It has no locational price.';
  if (config.disabledMarkets.has(market)) {
    return `${market} prices are switched off on this server.`;
  }
  return hasPrices(market, config)
    ? `Prices come from ${market}.`
    : `${market} prices need a ${market} key on this server.`;
}

const hasPrices = (market: OperatorId, { disabledMarkets, pjmApiKey }: PriceConfig): boolean =>
  !disabledMarkets.has(market) && (market !== 'PJM' || pjmApiKey !== undefined);

function toRegionEntry(region: RegionRow, config: ServerConfig): Entry {
  const { aliases, id, market, name, note, timeZone, utilities = [] } = region;
  const operator = id === 'ISNE' && hasIsoExpress(config) ? 'ISO-NE' : OWN_FEEDS.get(id);
  const feed = operator && !config.disabledMarkets.has(operator) ? operator : 'EIA';
  const hasDemand = !GENERATION_ONLY_AUTHORITIES.has(id);
  const priceMarket = PRICED_BY.get(id) ?? market;
  const subRegions = SUB_REGIONS.filter(({ authority }) => authority === id);
  const data = hasDemand ? 'Demand and generation' : 'Generation';
  const sentences = [
    feed === 'EIA'
      ? `${data} come${hasDemand ? '' : 's'} from EIA by the hour.`
      : `${data} come from ${feed}, and from EIA for older hours.`,
    ...(hasDemand ? [] : ['It reports no demand.']),
    priceText(priceMarket, config),
    ...(note ? [note] : []),
  ];
  return {
    id: regionText({ key: id }),
    name,
    description: sentences.join(' '),
    ...(market && { market }),
    timezone: timeZone,
    aliases: [...aliases, ...utilities],
    ...(subRegions.length > 0 && {
      sub_regions: subRegions.map((row) => `${row.authority}:${row.id} ${row.name}`),
    }),
    ...(hasDemand && { demand_source: feed }),
    generation_source: feed,
    ...(priceMarket && hasPrices(priceMarket, config) && { price_source: priceMarket }),
  };
}

const POINT_TYPES = {
  hub: 'Trading hub',
  load_zone: 'Load zone',
  western_load_point: 'Western load point',
  interface: 'Interface with a neighboring grid',
  node: 'Node',
} as const;

function listTradingPoints(config: ServerConfig): Entry[] {
  return TRADING_POINTS.map((point) => ({
    id: pointText(point),
    name: point.name,
    description: `${POINT_TYPES[point.type]}. ${priceText(point.market, config)}`,
    market: point.market,
    type: point.type,
    market_types: [...point.marketTypes],
    region: regionText({
      key: point.subRegion ? `${point.authority}:${point.subRegion}` : point.authority,
    }),
    scanned: point.scan,
    aliases: [...point.aliases],
  }));
}

/* ── Fuels ──────────────────────────────────────────────────────────── */

const FUEL_NOTES: Record<Fuel, readonly [name: string, description: string]> = {
  natural_gas: ['Natural gas', 'Gas-fired generation.'],
  coal: ['Coal', 'Coal and lignite.'],
  nuclear: ['Nuclear', 'Nuclear generation.'],
  wind: ['Wind', 'Wind, with or without batteries on site.'],
  solar: ['Solar', 'Solar, with or without batteries on site. Slightly negative at night.'],
  hydro: ['Hydropower', 'Hydropower. EIA counted pumped storage here through June 2024.'],
  pumped_storage: ['Pumped storage', 'Water pumped uphill and released. Negative while pumping.'],
  battery: ['Batteries', 'Battery storage. Negative while charging.'],
  other_storage: ['Other storage', 'Other or unspecified storage. Negative while charging.'],
  oil: ['Oil', 'Oil and petroleum products.'],
  dual_fuel: ['Dual fuel', 'Units that burn gas or oil, which the source does not split.'],
  geothermal: ['Geothermal', 'Geothermal. EIA has no separate column before July 2024.'],
  biomass: ['Biomass', 'Biomass and biogas.'],
  other: [
    'Other',
    "Fuels the source groups as other. EIA's figure for California appears to include batteries.",
  ],
  unknown: ['Unknown', 'Generation whose fuel the source does not state.'],
};

function listFuels(market: OperatorId | undefined, config: ServerConfig): Entry[] {
  const sources = (market ? [market] : SOURCE_IDS).filter(
    (source) => source !== 'ISO-NE' || hasIsoExpress(config),
  );
  return FUELS.flatMap((fuel) => {
    const labels = sources.flatMap((source) => {
      const native = nativeFuelLabels(source, fuel);
      return native.length > 0 ? `${source}: ${native.join(', ')}` : [];
    });
    if (labels.length === 0) return [];
    const [name, description] = FUEL_NOTES[fuel];
    return { id: fuel, name, description, native_labels: labels };
  });
}

/* ── History ────────────────────────────────────────────────────────── */

interface HistoryRow {
  data: (typeof HISTORY_DATA)[number];
  delay: string;
  description: string;
  minutes?: number;
  perCall: string;
  /** Set where one source has two rows for one kind of data. */
  scope?: string;
  source: SourceId;
  starts?: string;
}

const NEXT_DAY_AHEAD = 'The next day appears once the operator posts it, on the day before.';

const HISTORY: readonly HistoryRow[] = [
  {
    source: 'CAISO',
    data: 'real_time_price',
    description: `Kept for ${CAISO_HISTORY_MONTHS} months. Requests are spaced 5 seconds apart for all callers, so put several locations in one call.`,
    starts: `${CAISO_HISTORY_MONTHS} months ago`,
    delay: 'The newest interval is within the last 30 minutes.',
    minutes: 5,
    perCall: '28 days for up to 3 locations, or 7 days for 10',
  },
  {
    source: 'CAISO',
    data: 'day_ahead_price',
    description: `Kept for ${CAISO_HISTORY_MONTHS} months. Coverage changed on May 1, 2026. A western load point or node can have day-ahead prices for earlier dates even when it has none today.`,
    starts: `${CAISO_HISTORY_MONTHS} months ago`,
    delay: NEXT_DAY_AHEAD,
    minutes: 60,
    perCall: '5 months for up to 10 locations',
  },
  {
    source: 'CAISO',
    data: 'demand',
    description: 'With day-ahead and hour-ahead forecasts. EIA serves earlier hours.',
    starts: '2018-06',
    delay: 'Minutes',
    minutes: 5,
    perCall: '31 days at 5 minutes. EIA serves most of a longer window by the hour',
  },
  {
    source: 'CAISO',
    data: 'generation',
    description: 'By fuel, with imports beside it. EIA serves earlier hours.',
    starts: '2018-06',
    delay: 'Minutes',
    minutes: 5,
    perCall: '31 days at 5 minutes. EIA serves most of a longer window by the hour',
  },
  {
    source: 'CAISO',
    data: 'wind_solar_forecast',
    description: 'Day-ahead forecast only.',
    delay: NEXT_DAY_AHEAD,
    minutes: 60,
    perCall: '1 month',
  },
  {
    source: 'ERCOT',
    data: 'real_time_price',
    scope: 'hubs and load zones',
    description: 'Prices include reliability adders and have no component split.',
    starts: ERCOT_FIRST_PRICE_DATE,
    delay: 'Minutes',
    minutes: 15,
    perCall: '3 years for one location',
  },
  {
    source: 'ERCOT',
    data: 'day_ahead_price',
    scope: 'hubs and load zones',
    description: 'Prices have no component split.',
    starts: ERCOT_FIRST_PRICE_DATE,
    delay: NEXT_DAY_AHEAD,
    minutes: 60,
    perCall: '4 years',
  },
  {
    source: 'ERCOT',
    data: 'real_time_price',
    scope: 'all other points',
    description: `ERCOT keeps these files for ${ERCOT_NODE_HISTORY_DAYS.real_time} days.`,
    starts: `${ERCOT_NODE_HISTORY_DAYS.real_time} days ago`,
    delay: 'Minutes',
    minutes: 15,
    perCall: '2 hours',
  },
  {
    source: 'ERCOT',
    data: 'day_ahead_price',
    scope: 'all other points',
    description: `ERCOT keeps these files for ${ERCOT_NODE_HISTORY_DAYS.day_ahead} days.`,
    starts: `${ERCOT_NODE_HISTORY_DAYS.day_ahead} days ago`,
    delay: NEXT_DAY_AHEAD,
    minutes: 60,
    perCall: '1 month',
  },
  {
    source: 'ERCOT',
    data: 'demand',
    description:
      'Every 5 minutes today, by the hour yesterday, and forecasts for the next 6 days. EIA serves earlier hours.',
    starts: 'yesterday',
    delay: 'Minutes',
    minutes: 5,
    perCall: 'All of it',
  },
  {
    source: 'ERCOT',
    data: 'generation',
    description: 'By fuel. EIA serves earlier hours.',
    starts: 'yesterday',
    delay: 'Minutes',
    minutes: 5,
    perCall: 'All of it',
  },
  {
    source: 'ERCOT',
    data: 'wind_solar_forecast',
    description: 'Day-ahead and latest forecasts, for today and tomorrow.',
    starts: 'today',
    delay: 'Updated through the day',
    minutes: 60,
    perCall: 'All of it',
  },
  {
    source: 'MISO',
    data: 'real_time_price',
    description:
      'Every 5 minutes for today only. Earlier days are hourly: preliminary at first, then final. No components through 2005-06-15. The Indiana hub is CINERGY.HUB before 2012.',
    starts: '2005-04-01',
    delay: 'Minutes for today, the next day for the hourly file',
    minutes: 5,
    perCall: '5 months',
  },
  {
    source: 'MISO',
    data: 'day_ahead_price',
    description: 'Ex-post prices since 2015-03. The Indiana hub is CINERGY.HUB before 2012.',
    starts: '2005-04-01',
    delay: NEXT_DAY_AHEAD,
    minutes: 60,
    perCall: '5 months',
  },
  {
    source: 'MISO',
    data: 'demand',
    description: "Today only, with today's forecast. EIA serves earlier hours.",
    starts: 'today',
    delay: 'Minutes',
    minutes: 5,
    perCall: 'All of it',
  },
  {
    source: 'MISO',
    data: 'generation',
    description: 'By fuel, with imports beside it. EIA serves earlier hours.',
    starts: 'yesterday',
    delay: 'Minutes',
    minutes: 5,
    perCall: 'All of it',
  },
  {
    source: 'NYISO',
    data: 'real_time_price',
    description: 'By zone.',
    starts: '1999-11-18',
    delay: 'Minutes',
    minutes: 5,
    perCall: '1 year for one zone',
  },
  {
    source: 'NYISO',
    data: 'day_ahead_price',
    description: 'By zone.',
    starts: '1999-11-18',
    delay: 'The next day appears about 09:35 Eastern on the day before.',
    minutes: 60,
    perCall: '5 years',
  },
  {
    source: 'NYISO',
    data: 'demand',
    description:
      'For the state and each zone, with hourly forecasts for 6 days. EIA serves earlier hours.',
    starts: '2018-06',
    delay: 'Minutes',
    minutes: 5,
    perCall: '1 year for one zone',
  },
  {
    source: 'NYISO',
    data: 'generation',
    description: 'By fuel, for the whole state. EIA serves earlier hours.',
    starts: '2016-01',
    delay: 'Minutes',
    minutes: 5,
    perCall: '1 year',
  },
  {
    source: 'ISO-NE',
    data: 'real_time_price',
    description: 'Preliminary at first, then final.',
    starts: '2017-06-30',
    delay: 'The last completed hour',
    minutes: 60,
    perCall: '4 months',
  },
  {
    source: 'ISO-NE',
    data: 'day_ahead_price',
    description: 'Some days before 2016 are missing.',
    starts: '2015-11-30',
    delay: 'The next day appears about 13:10 Eastern on the day before.',
    minutes: 60,
    perCall: '4 months',
  },
  {
    source: 'SPP',
    data: 'real_time_price',
    description:
      'The North and South hubs have the last 24 hours without components. SPP posts a full day about five days late, so the days before that are read from its files of single intervals, which takes longer.',
    starts: '2014-03-01',
    delay: 'Minutes',
    minutes: 5,
    perCall: '3 days, or 1 of the last 5',
  },
  {
    source: 'SPP',
    data: 'day_ahead_price',
    description: 'Every hub and settlement location.',
    starts: '2014-03-01',
    delay: NEXT_DAY_AHEAD,
    minutes: 60,
    perCall: '1 month',
  },
  {
    source: 'SPP',
    data: 'demand',
    description:
      "With SPP's own forecast for 7 days ahead, which goes back to January 1 of last year. The western area starts on 2026-04-02. EIA serves earlier hours.",
    starts: '2017-01-01',
    delay: 'Minutes',
    minutes: 5,
    perCall: `${SPP_LOAD_DAYS} days at 5 minutes. EIA serves most of a longer window by the hour`,
  },
  {
    source: 'SPP',
    data: 'generation',
    description:
      'By fuel. Some hours before the last two are missing until SPP updates its yearly file. The western area starts on 2026-04-02.',
    starts: '2011-01-01',
    delay: 'Minutes for the last 2 hours, some hours for the rest',
    minutes: 5,
    perCall: '1 year',
  },
  {
    source: 'SPP',
    data: 'wind_solar_forecast',
    description: 'Day-ahead and latest forecasts, 7 days ahead.',
    starts: 'January 1 of last year',
    delay: 'Updated through the day',
    minutes: 60,
    perCall: '1 month',
  },
  {
    source: 'PJM',
    data: 'real_time_price',
    description:
      "Only with a PJM key on this server, back two years. Every 5 minutes for today, hourly before that. Built from PJM's documentation and not checked against the live service.",
    delay: 'Minutes',
    minutes: 5,
    perCall: 'PJM allows 6 requests a minute to non-members',
  },
  {
    source: 'PJM',
    data: 'day_ahead_price',
    description:
      "Only with a PJM key on this server, back two years. Built from PJM's documentation and not checked against the live service.",
    delay: NEXT_DAY_AHEAD,
    minutes: 60,
    perCall: 'PJM allows 6 requests a minute to non-members',
  },
  {
    source: 'EIA',
    data: 'demand',
    scope: 'balancing authorities',
    description:
      'With the day-ahead forecast and net interchange. An EIA key on this server adds the hours after the files end. Some areas start days or weeks after the first day.',
    starts: EIA_HISTORY_START.demand,
    delay: 'About 2 days without a key, about 2 hours with one',
    minutes: 60,
    perCall: 'All of it for one region',
  },
  {
    source: 'EIA',
    data: 'demand',
    scope: 'sub-regions',
    description:
      'Demand only, with no forecast or interchange. SPP starts on 2018-08-31, and ERCOT later still.',
    starts: EIA_HISTORY_START.subRegionDemand,
    delay: '2 to 11 days, by area',
    minutes: 60,
    perCall: 'All of it for one sub-region',
  },
  {
    source: 'EIA',
    data: 'neighbor_flows',
    description:
      'Imports from and exports to each neighbor of a balancing authority, from usgrid_get_load with include_neighbors. The two sides of a border often report different figures.',
    starts: EIA_HISTORY_START.flows,
    delay: '1 to 2 days, with or without a key',
    minutes: 60,
    perCall: 'About 4 years for one region',
  },
  {
    source: 'EIA',
    data: 'generation',
    description:
      'By fuel. Storage and geothermal have columns of their own from July 2024. Even with a key, the fuel mix ends at about the end of yesterday. Some areas start days or weeks after the first day, ERCOT on 2018-07-02.',
    starts: EIA_HISTORY_START.generation,
    delay: 'About 2 days without a key, about 1 day with one',
    minutes: 60,
    perCall: 'All of it for one region',
  },
];

const ISO_EXPRESS_HISTORY: readonly HistoryRow[] = [
  {
    source: 'ISO-NE',
    data: 'real_time_price',
    scope: 'ISO Express',
    description:
      'Five-minute prices when every requested location and interval is available. Otherwise the hourly files apply.',
    starts: `Up to ${ISO_EXPRESS_HISTORY_DAYS} days ago`,
    delay: 'Minutes',
    minutes: 5,
    perCall: 'Daily reports per location. A long or incomplete request uses hourly files',
  },
  {
    source: 'ISO-NE',
    data: 'demand',
    description:
      'ISO Express system load and tie flows for ISNE, with hourly forecasts. EIA serves sub-regions and older hours.',
    starts: `Up to ${ISO_EXPRESS_HISTORY_DAYS} days ago`,
    delay: 'Minutes',
    minutes: 5,
    perCall: 'Daily reports, subject to the call deadline',
  },
  {
    source: 'ISO-NE',
    data: 'generation',
    description: 'ISO Express fuel mix for ISNE at irregular intervals. EIA serves older hours.',
    starts: `Up to ${ISO_EXPRESS_HISTORY_DAYS} days ago`,
    delay: 'Minutes',
    perCall: 'Daily reports, subject to the call deadline',
  },
];

const HISTORY_NAMES = {
  real_time_price: 'real-time prices',
  day_ahead_price: 'day-ahead prices',
  demand: 'demand',
  neighbor_flows: 'flows between neighbors',
  generation: 'generation by fuel',
  wind_solar_forecast: 'wind and solar forecasts',
} as const satisfies Record<HistoryRow['data'], string>;

const toHistoryEntry = (row: HistoryRow): Entry => ({
  id: [row.source, row.data, row.scope]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .replaceAll(' ', '_'),
  name: `${row.source} ${HISTORY_NAMES[row.data]}${row.scope ? `, ${row.scope}` : ''}`,
  description: row.description,
  source: row.source,
  data: row.data,
  ...(row.starts && { starts: row.starts }),
  delay: row.delay,
  ...(row.minutes !== undefined && { native_minutes: row.minutes }),
  per_call: row.perCall,
});

/* ── Terms and glossary ─────────────────────────────────────────────── */

/** Read on each source's own page on 2026-12-23. */
const TERMS: Record<SourceId, { credit: string; reuse: string; url?: string }> = {
  CAISO: {
    credit: 'California ISO',
    reuse: 'Use is permitted with credit to the California ISO.',
    url: 'https://www.caiso.com/privacy-terms-of-use',
  },
  ERCOT: {
    credit: 'ERCOT',
    reuse: 'Raw public data may be used and redistributed.',
    url: 'https://www.ercot.com/help/terms',
  },
  MISO: {
    credit: 'MISO',
    reuse:
      'The website notice restricts redistribution and automated access. MISO also offers these prices through a public data API, and asks for at most one request a minute per link.',
    url: 'https://www.misoenergy.org/meet-miso/legal-and-privacy',
  },
  NYISO: {
    credit: 'NYISO',
    reuse: 'The notice grants no license. What it bars is republishing images and video.',
    url: 'https://www.nyiso.com/legal-notice',
  },
  'ISO-NE': {
    credit: 'ISO New England',
    reuse: 'The notice warns that duplication or non-personal use may violate copyright.',
    url: 'https://www.iso-ne.com/legal-privacy',
  },
  SPP: {
    credit: 'Southwest Power Pool',
    reuse:
      "Copying and distribution are permitted with citation. Commercial use needs SPP's written authorization.",
    url: 'https://portal.spp.org/terms-of-use',
  },
  PJM: {
    credit: 'PJM Interconnection',
    reuse:
      'Non-members may not republish PJM data. PJM prices are off unless the operator of this server sets a key. PJM states these terms in Data Miner 2, where keys are issued.',
  },
  EIA: {
    credit: 'U.S. Energy Information Administration',
    reuse: 'Public domain. EIA asks for acknowledgment.',
    url: 'https://www.eia.gov/about/copyrights_reuse.php',
  },
};

const toTermsEntry = (source: SourceId): Entry => ({
  id: source,
  name: TERMS[source].credit,
  description: `Terms for data whose source is ${source}.`,
  source,
  ...TERMS[source],
});

const GLOSSARY: readonly Pick<Entry, 'description' | 'id' | 'name'>[] = [
  {
    id: 'lmp',
    name: 'Locational marginal price (LMP)',
    description:
      'The cost of serving one more megawatt at a place and time, in USD/MWh. It is the sum of energy, congestion, and loss, and in CAISO a greenhouse gas part.',
  },
  {
    id: 'hub',
    name: 'Hub',
    description:
      'A group of nodes whose average price is used for trading. The usual reference price for an area.',
  },
  {
    id: 'load_zone',
    name: 'Load zone',
    description: 'An area whose demand pays one price, averaged over the nodes in it.',
  },
  {
    id: 'node',
    name: 'Node',
    description:
      'One point on the grid with its own price, such as a power plant or a substation. Send its exact ID.',
  },
  {
    id: 'western_load_point',
    name: 'Western load point',
    description:
      "The price CAISO's western real-time market sets for the area of a utility outside CAISO, such as Seattle City Light.",
  },
  {
    id: 'interface',
    name: 'Interface',
    description: 'The price of power crossing the border between a market and a neighboring grid.',
  },
  {
    id: 'energy',
    name: 'Energy component',
    description:
      'The part of a price that is the same across the whole market. MISO and NYISO do not publish it, so here it is price minus congestion minus loss.',
  },
  {
    id: 'congestion',
    name: 'Congestion component',
    description:
      'The part of a price caused by full transmission lines. Positive where power is hard to bring in, negative where it is stuck. Its sign here always adds to the price.',
  },
  {
    id: 'loss',
    name: 'Loss component',
    description: 'The part of a price for power lost as heat in the lines on the way to a place.',
  },
  {
    id: 'day_ahead',
    name: 'Day-ahead',
    description:
      'The market that sets hourly prices the day before. The price expected for the hour, and the one most power is bought at.',
  },
  {
    id: 'real_time',
    name: 'Real-time',
    description:
      'The market that settles differences from the day-ahead plan as they happen, every 5 to 60 minutes. Its prices move more than day-ahead ones.',
  },
  {
    id: 'preliminary',
    name: 'Preliminary',
    description:
      'Published, but the source can still correct it. The same request can return another number later.',
  },
  {
    id: 'adjusted',
    name: 'Adjusted',
    description:
      'An EIA value after EIA filled what was missing or replaced what was implausible. Such rows are marked estimated.',
  },
  {
    id: 'balancing_authority',
    name: 'Balancing authority',
    description:
      'The organization that keeps supply and demand equal in one area of the grid. EIA publishes demand and generation for each, and regions here are named by them.',
  },
  {
    id: 'emergency_levels',
    name: 'Emergency levels',
    description:
      'Energy emergency alerts, as ERCOT reports them. 0 is none. At 1, all available generation is in use. At 2, the operator is cutting demand by agreement. At 3, controlled outages are about to start or under way.',
  },
];

/* ── The tool ───────────────────────────────────────────────────────── */

function listEntries(topic: Topic, market: OperatorId | undefined, config: ServerConfig): Entry[] {
  switch (topic) {
    case 'regions':
      return [...REGIONS, ...AGGREGATES]
        .filter(({ id, market: own }) => !market || own === market || PRICED_BY.get(id) === market)
        .map((region) => toRegionEntry(region, config));
    case 'trading_points':
      return listTradingPoints(config).filter((entry) => !market || entry.market === market);
    case 'fuels':
      return listFuels(market, config);
    case 'history':
      return (hasIsoExpress(config) ? [...HISTORY, ...ISO_EXPRESS_HISTORY] : HISTORY)
        .filter(({ source }) => !market || source === market)
        .map(toHistoryEntry);
    case 'terms':
      return (market ? [market] : SOURCE_IDS).map(toTermsEntry);
    case 'glossary':
      return [...GLOSSARY];
  }
}

function noticeFor(
  topic: Topic,
  market: OperatorId | undefined,
  { eiaApiKey }: ServerConfig,
  isEmpty: boolean,
): string | undefined {
  if (topic === 'glossary' && market) return 'The glossary is the same for every market.';
  if (topic === 'fuels' && market) {
    return isEmpty
      ? `${market} has no feed by fuel here. Its generation comes from EIA, whose labels are listed without market.`
      : `These are ${market}'s own labels. Older hours come from EIA, whose labels are listed without market.`;
  }
  if (topic !== 'regions' && topic !== 'history') return;
  const key =
    eiaApiKey === undefined
      ? "This server has no EIA key, so EIA's data ends about two days ago."
      : "This server has an EIA key, which adds the hours after EIA's files end.";
  return topic === 'history' && market
    ? `EIA also serves demand and generation for this market, and is listed without market. ${key}`
    : key;
}

export const listReferenceTool = tool('usgrid_list_reference', {
  description:
    'List what this server covers: regions and their sources, trading points, fuel names, how far back and how fresh each source is, source terms and credits, and a glossary.',
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  enrichment: {
    notice: z.string().optional().describe('What to know about these entries.'),
  },

  input: z.object({
    topic: z
      .enum(TOPICS)
      .describe(
        'regions: balancing authorities, sub-regions, EIA regions, US48 and their data sources. trading_points: hubs, zones, and western load points with their ids. fuels: the fuel names used here and what each source calls them. history: how far back, how fresh, and how much one call reads. terms: credit and reuse. glossary: price and grid terms.',
      ),
    market: marketInput,
  }),

  output: z.object({
    topic: z.enum(TOPICS).describe('The topic listed.'),
    entries: z.array(entryOutput).describe('Every entry for the topic, after the market filter.'),
    total: z.number().int().describe('How many entries there are.'),
  }),

  handler({ market, topic }, ctx) {
    const config = getServerConfig();
    const entries = listEntries(topic, market, config);
    const notice = noticeFor(topic, market, config, entries.length === 0);
    if (notice) ctx.enrich.notice(notice);
    return { topic, entries, total: entries.length };
  },

  format: ({ entries, topic, total }) => {
    // Fields in the order the schema declares them, leaving out those no entry has.
    const fields = Object.keys(entryOutput.shape).filter((field) =>
      entries.some((entry) => field in entry),
    );
    const text = markdown().h2(`${topic}: ${total} ${total === 1 ? 'entry' : 'entries'}`);
    text.table(
      fields,
      entries.map((entry) => {
        const values = new Map<string, unknown>(Object.entries(entry));
        return fields.map((field) => toCell(values.get(field)));
      }),
    );
    return [{ type: 'text', text: text.build() }];
  },
});

function toCell(value: unknown): string {
  if (value === undefined) return '';
  return escapeMarkdownInline(Array.isArray(value) ? value.join('; ') : String(value));
}
