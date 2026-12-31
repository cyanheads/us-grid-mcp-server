/**
 * @fileoverview Lists everything a name could mean: hubs, zones, western load points, interfaces,
 * nodes, and the grid regions that serve a city or county.
 * @module mcp-server/tools/definitions/find-locations
 */

import { tool, z } from '@cyanheads/mcp-ts-core';
import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import { markdown } from '@cyanheads/mcp-ts-core/utils';
import { MARKET_TYPES } from '@/mcp-server/tools/shared/prices.js';
import { renderFields } from '@/mcp-server/tools/shared/render.js';
import {
  clampLimit,
  locationOutput,
  marketInput,
  outcomeFields,
  placeText,
  regionOutput,
  toRegion,
} from '@/mcp-server/tools/shared/schemas.js';
import { enrichPages, wordList } from '@/mcp-server/tools/shared/series-results.js';
import { GENERATION_ONLY_AUTHORITIES } from '@/services/eia/authorities.js';
import { createCallScope } from '@/services/grid/call-scope.js';
import { localIso } from '@/services/grid/clock.js';
import { getGridService } from '@/services/grid/grid-service.js';
import type { CallScope, OperatorId } from '@/services/grid/types.js';
import type { OperatorRegistry } from '@/services/operators/registry.js';
import { placeWithId, pointsIn } from '@/services/places/bundled-places.js';
import { COUNTY_DATA_YEAR } from '@/services/places/data/counties.data.js';
import type { PlaceMatch, PlaceResolver } from '@/services/places/types.js';

const MATCH_LIMIT_CAP = 500;

/** Its zones are the whole list and are bundled, so its list can't fail to load. */
const BUNDLED_LIST: OperatorId = 'NYISO';

const locationType = locationOutput.shape.type;

const DATA_TOOLS = [
  'usgrid_get_prices',
  'usgrid_find_price_spikes',
  'usgrid_get_load',
  'usgrid_get_generation',
  'usgrid_get_conditions',
] as const;

const matchOutput = z
  .object({
    id: z.string().describe('Works as input to the tools in available.'),
    name: z.string().describe('Name of the location or region.'),
    type: locationType
      .optional()
      .describe('Kind of location. Absent for a region, which has demand and no price of its own.'),
    market: locationOutput.shape.market
      .optional()
      .describe('Grid operator it belongs to. Absent for an area outside the organized markets.'),
    market_types: z
      .array(z.enum(MARKET_TYPES))
      .describe(
        'Markets that price it. Empty for a region. For CAISO see notice for the sample dates and any unverified markets. An empty sample does not rule out prices at other times.',
      ),
    matched_on: regionOutput.shape.matched_on,
    matched_name: regionOutput.shape.matched_name,
    region: regionOutput
      .omit({ matched_name: true, matched_on: true, utilities: true })
      .optional()
      .describe(
        'The grid region it is in. Its id works in usgrid_get_load and usgrid_get_generation. Only individual authorities and sub-regions also work in usgrid_get_conditions. Absent for a CAISO or SPP node, since their lists also cover neighboring regions and do not say which.',
      ),
    utilities: regionOutput.shape.utilities,
    data_year: z
      .number()
      .int()
      .optional()
      .describe('Year of the county records behind a match on a county or state.'),
    available: z
      .array(z.enum(DATA_TOOLS))
      .describe('Tools that take this id and have data for it on this server.'),
  })
  .describe('One thing the text could mean.');

/** The tools that have something for a match, given the operators in use. */
function availableFor(
  { id, market, region, type }: PlaceMatch,
  operators: OperatorRegistry,
): (typeof DATA_TOOLS)[number][] {
  const isPriced = type
    ? market !== undefined && operators.has(market)
    : region !== undefined && pointsIn(region).some((point) => operators.has(point.market));
  // The region tools don't know a node's id. Its region has one that they do.
  const isRegionInput = region !== undefined && placeWithId(id) !== undefined;
  if (region && (region.key === 'US48' || region.key.startsWith('EIA:')))
    return ['usgrid_get_load', 'usgrid_get_generation'];
  return [
    ...(isPriced ? (['usgrid_get_prices', 'usgrid_find_price_spikes'] as const) : []),
    ...(isRegionInput && !GENERATION_ONLY_AUTHORITIES.has(region.authority)
      ? (['usgrid_get_load'] as const)
      : []),
    ...(isRegionInput ? (['usgrid_get_generation', 'usgrid_get_conditions'] as const) : []),
  ];
}

/** A region without how it was found, which its match already says. */
const withoutHow = ({ matched_name: _, matched_on: __, ...region }: z.infer<typeof regionOutput>) =>
  region;

function toMatch(match: PlaceMatch, operators: OperatorRegistry): z.infer<typeof matchOutput> {
  const { id, market, marketTypes, matchedName, matchedOn, name, type, utilities } = match;
  const region = match.region && toRegion({ matchedName, matchedOn, region: match.region });
  return {
    id,
    name,
    ...(type !== undefined && { type }),
    ...(market !== undefined && { market }),
    market_types: [...marketTypes],
    matched_on: matchedOn,
    matched_name: matchedName,
    ...(region && { region: withoutHow(region) }),
    ...(utilities !== undefined && { utilities: [...utilities] }),
    ...(matchedOn === 'county' && { data_year: COUNTY_DATA_YEAR }),
    available: availableFor(match, operators),
  };
}

type Filter = Parameters<PlaceResolver['search']>[1];

/** Why a search found nothing, looking past the filters and then at the text itself. */
async function explainNothing(query: string, filter: Filter, call: CallScope) {
  const { places } = getGridService();
  const { market, types } = filter;
  const { matches } = market || types ? await places.search(query, {}, call) : { matches: [] };
  const here = market ? matches.filter((match) => match.market === market) : matches;
  if (market && matches.length > 0 && here.length === 0) {
    const elsewhere = wordList(
      new Set(matches.map((match) => match.market ?? match.region?.name ?? match.name)),
    );
    return {
      why: 'market_mismatch' as const,
      guidance: `This name exists in ${elsewhere}, not ${market}. Drop the market or change it.`,
    };
  }
  if (types && here.length > 0) {
    const kinds = wordList(new Set(here.map(({ type }) => type ?? 'region')));
    return {
      why: 'no_match' as const,
      guidance: `This name matches only these kinds${market ? ` in ${market}` : ''}: ${kinds}. Drop types to see them.`,
    };
  }
  const found = await places.resolve(query, 'price', call);
  if (found.kind === 'not_found' && found.why !== 'no_match') {
    return { why: found.why, guidance: found.guidance };
  }
  // Only guesses at the spelling get here: the search finds whatever else a name can mean.
  if (found.kind === 'ambiguous') {
    const names = found.candidates.map(({ id }) => id).join('; ');
    return {
      why: 'no_match' as const,
      guidance: `Nothing has this name. Names spelled much like it: ${names}. Search for one of those.`,
    };
  }
  return {
    why: 'no_match' as const,
    guidance:
      'No hub, zone, city, county, or node matches this name. Try a shorter name, or call usgrid_list_reference with topic "trading_points".',
  };
}

export const findLocationsTool = tool('usgrid_find_locations', {
  description:
    'Find trading hubs, load zones, western load points, interfaces, and nodes by name, ID, city, or county, and see which market and utility area a place belongs to. Use it when a name returned several candidates or no match.',
  annotations: { readOnlyHint: true, openWorldHint: true },
  enrichment: {
    notice: z.string().optional().describe('What to know about these matches.'),
    truncated: z.boolean().optional().describe('True when there are more matches than shown.'),
    shown: z.number().optional().describe('Matches on this page.'),
    cap: z.number().optional().describe('The limit applied.'),
  },
  errors: [
    {
      reason: 'location_list_unavailable',
      code: JsonRpcErrorCode.ServiceUnavailable,
      when: 'No bundled name matched, and no operator location list could be loaded.',
      retryable: true,
      recovery:
        'Operator location lists could not be loaded. Try again in a few minutes, or call usgrid_list_reference with topic "trading_points" for bundled hubs and zones.',
    },
  ],

  input: z.object({
    query: placeText.describe(
      'Name, part of a name, or ID, such as "Portland", "Cook County, IL", or "SP15".',
    ),
    market: marketInput,
    types: z.array(locationType).optional().describe('Keep only these kinds of location.'),
    limit: z
      .number()
      .int()
      .min(1)
      .default(25)
      .describe('Matches to return. A value over 500 is served as 500.'),
    offset: z
      .number()
      .int()
      .min(0)
      .default(0)
      .describe('Matches to skip. Send the next_offset of the page before.'),
  }),

  output: z.object({
    outcome: z
      .enum(['ok', 'not_found'])
      .describe('Whether anything matched. On not_found, why and guidance say what to do next.'),
    matches: z
      .array(matchOutput)
      .describe('Matches on IDs, then names, cities, counties, and node names.'),
    total: z.number().int().describe('Matches in all, on this page or not.'),
    next_offset: z
      .number()
      .int()
      .optional()
      .describe('Send as offset for the next page. Absent on the last page.'),
    why: outcomeFields.why,
    guidance: outcomeFields.guidance,
  }),

  async handler(input, ctx) {
    const call = createCallScope(ctx);
    const { operators, places } = getGridService();
    const { limit, notice: clamped } = clampLimit(input.limit, MATCH_LIMIT_CAP);
    const { market, offset, query } = input;
    const types = input.types?.length ? input.types : undefined;
    const filter: Filter = { ...(market && { market }), ...(types && { types }) };

    const { matches, notChecked } = await places.search(query, filter, call);
    const searched = [...operators.keys()].filter((id) => !market || id === market);
    const isUnchecked = searched.every((id) => id === BUNDLED_LIST || notChecked.includes(id));
    if (matches.length === 0 && notChecked.length > 0 && isUnchecked) {
      throw ctx.fail(
        'location_list_unavailable',
        `No bundled name matches, and the location list of ${wordList(notChecked)} did not load.`,
      );
    }

    const total = matches.length;
    const hasMore = total > offset + limit;
    const page = matches.slice(offset, offset + limit);
    const caiso = operators.get('CAISO');
    const coverage =
      page.some((match) => match.market === 'CAISO' && match.type) && caiso?.priceCoverage
        ? await caiso.priceCoverage(call)
        : undefined;
    const coverageNotes =
      coverage && caiso
        ? MARKET_TYPES.map((type) => {
            const sample = coverage[type];
            if (!sample) {
              return `CAISO ${type} coverage is unknown. For this market, market_types shows the usual listing without confirming prices.`;
            }
            const start = localIso(sample.startMs, caiso.timeZone);
            return type === 'day_ahead'
              ? `CAISO day_ahead reflects prices on ${start.slice(0, 10)}.`
              : `CAISO real_time reflects only the hour starting ${start}.`;
          })
        : [];
    const isPast = total > 0 && offset >= total;
    enrichPages(ctx, {
      cap: limit,
      pages: {
        hasMore,
        ...(isPast && {
          notice: `There are no matches at offset ${offset}: there are ${total} in all. Send a lower offset.`,
        }),
      },
      shown: page.length,
      notices: [
        clamped,
        ...coverageNotes,
        notChecked.length > 0
          ? `The location list of ${wordList(notChecked)} did not load, so nodes there were not searched.`
          : undefined,
      ],
    });
    return {
      outcome: total > 0 ? ('ok' as const) : ('not_found' as const),
      matches: page.map((match) => {
        if (!coverage || match.market !== 'CAISO' || !match.type) return toMatch(match, operators);
        const id = match.id.startsWith('CAISO:') ? match.id.slice(6) : match.id;
        const marketTypes = MARKET_TYPES.filter(
          (type) => coverage[type]?.ids.has(id) ?? match.marketTypes.includes(type),
        );
        return toMatch({ ...match, marketTypes }, operators);
      }),
      total,
      ...(hasMore && { next_offset: offset + limit }),
      ...(total === 0 && (await explainNothing(query, filter, call))),
    };
  },

  format: (result) => {
    const text = markdown().h2('Matching locations');
    renderFields(text, result);
    return [{ type: 'text', text: text.build() }];
  },
});
