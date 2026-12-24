/**
 * @fileoverview What a price-spike scan reads: the markets and price points that the texts of `where`
 * name, and the whole result of a text that names none.
 * @module mcp-server/tools/shared/scan-targets
 */

import { getGridService } from '@/services/grid/grid-service.js';
import type {
  CallScope,
  LocationRecord,
  OperatorId,
  OperatorModule,
} from '@/services/grid/types.js';
import { bundledPoints, marketRegion, pointText } from '@/services/places/bundled-places.js';
import type { Resolution } from '@/services/places/types.js';
import { operatorOf, type PricedPlace, withoutPrice } from './prices.js';

/** A text of `where`, and the location it named, if it named one. */
export interface Requested {
  /** What the text covers beside the market, or doesn't. */
  note?: string | undefined;
  /** How many hubs and zones the text stands for, where they are several and not the whole market. */
  partOf?: number;
  place?: PricedPlace;
  text: string;
}

/** What `where` names in one market. */
interface Named {
  /** It is one western load point, which is scanned by itself. */
  isAlone: boolean;
  /** Some text is the market's own name. */
  isWhole: boolean;
  market: OperatorId;
  /** The locations that the other texts name or stand for, by ID. */
  points: Map<string, LocationRecord>;
  requested: Requested[];
}

export interface Target {
  /** Locations scanned because `where` named them, beside the leads. */
  extras: readonly LocationRecord[];
  /** `only_named` is off, and would scan less than this. */
  isWider: boolean;
  /** The market's hubs and zones, those of them that `where` names, or a point that is alone. */
  leads: readonly LocationRecord[];
  /** Every scanned location that `where` names other than by the name of its market. */
  named: readonly LocationRecord[];
  operator: OperatorModule;
  requested: readonly Requested[];
  unpriced?: never;
}

/** The result of a text that can't be scanned. */
type Unpriced = ReturnType<typeof withoutPrice> & { requested: { text: string }[] };

/** One entry of the result: a scan, or the whole result of a text that can't be scanned. */
type Entry = Target | { unpriced: Unpriced };

/**
 * The market that every candidate is a hub or zone of. `Texas` and `Massachusetts` are ambiguous for
 * one price, and clear for a scan of the market.
 */
function wholeMarket(found: Resolution): OperatorId | undefined {
  if (found.kind !== 'ambiguous' || found.total > found.candidates.length) return;
  const [market, ...others] = new Set(found.candidates.map((candidate) => candidate.market));
  const isWhole = found.candidates.every(({ type }) => type === 'hub' || type === 'load_zone');
  return isWhole && others.length === 0 ? market : undefined;
}

/** What a scan of a whole market reads. */
const scannedIn = (market: OperatorId): readonly LocationRecord[] =>
  bundledPoints(market).filter(({ scan }) => scan);

/**
 * The locations to scan. Under `only_named` a node beside a named hub is still an extra, so that what
 * the node lacks doesn't end the hub's scan. Without a hub, the nodes lead.
 */
function toTarget(
  { isAlone, isWhole, market, points, requested }: Named,
  onlyNamed: boolean,
): Target {
  const main = scannedIn(market);
  const mainNamed = isWhole ? main : main.filter(({ id }) => points.has(id));
  const isMain = new Set(main.map(({ id }) => id));
  const named = [...points.values()];
  const others = named.filter(({ id }) => !isMain.has(id));
  const leads = onlyNamed ? mainNamed : main;
  const hasLeads = !isAlone && leads.length > 0;
  return {
    extras: hasLeads ? others : [],
    isWider: !isAlone && !onlyNamed && mainNamed.length < main.length,
    leads: hasLeads ? leads : named,
    named,
    operator: operatorOf(getGridService().operators, market),
    requested,
  };
}

/** One entry for each market, in the order `where` first names them. */
export async function findTargets(
  texts: readonly string[],
  onlyNamed: boolean,
  call: CallScope,
): Promise<Entry[]> {
  const { config, operators, places } = getGridService();
  const found = await Promise.all(
    texts.map(async (text) => ({ found: await places.resolve(text, 'price', call), text })),
  );
  const entries = new Map<string, Named | { unpriced: Unpriced }>();
  const namedIn = (market: OperatorId, key: string = market): Named => {
    const known = entries.get(key);
    if (known && !('unpriced' in known)) return known;
    const isAlone = key !== market;
    const named = { isAlone, isWhole: false, market, points: new Map(), requested: [] };
    entries.set(key, named);
    return named;
  };
  for (const { found: place, text } of found) {
    if (place.kind === 'point') {
      const { point } = place;
      const isAlone = point.type === 'western_load_point';
      const named = namedIn(point.market, isAlone ? pointText(point) : point.market);
      named.points.set(point.id, point);
      named.requested.push({ place, text });
      continue;
    }
    const market = wholeMarket(place);
    // A market without a module, such as PJM without a key, can't be scanned.
    if (market && operators.has(market) && place.kind === 'ambiguous') {
      // Texas is more than ERCOT, which the region of the same name says.
      const region = await places.resolve(text, 'region', call);
      const isSame = region.kind === 'region' && region.region.key === marketRegion(market).key;
      const main = scannedIn(market);
      const ids = new Set(place.candidates.map(({ id }) => id));
      const points = main.filter((point) => ids.has(pointText(point)));
      // Anaheim and Massachusetts get all of a market too, and are only in it. SWPP is a name of
      // SPP's, and leaves out the hub of its western area.
      const isWhole =
        isSame && ['alias', 'id'].includes(region.matchedOn) && points.length === main.length;
      const named = namedIn(market);
      if (isWhole) named.isWhole = true;
      else for (const point of points) named.points.set(point.id, point);
      named.requested.push({
        note: isSame ? region.region.note : undefined,
        ...(!isWhole && { partOf: points.length }),
        text,
      });
    } else {
      entries.set(`"${text}"`, {
        unpriced: { requested: [{ text }], ...withoutPrice(place, config) },
      });
    }
  }
  return Array.from(entries.values(), (entry) =>
    'unpriced' in entry ? entry : toTarget(entry, onlyNamed),
  );
}
