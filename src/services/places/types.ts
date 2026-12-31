/**
 * @fileoverview What the place resolver returns, and the rows of the bundled place tables.
 * @module services/places/types
 */

import type {
  CallScope,
  LocationRecord,
  LocationType,
  MarketType,
  OperatorId,
  RegionRef,
} from '@/services/grid/types.js';

export type NotFoundWhy =
  | 'no_match'
  | 'state_mismatch'
  | 'county_needs_name'
  | 'no_bounds'
  | 'not_covered'
  | 'outside_lower_48'
  | 'market_mismatch'
  | 'not_a_name'
  | 'too_short'
  | 'whole_country';

export type MatchedOn = 'id' | 'alias' | 'city' | 'county' | 'utility' | 'node_name';

export interface RegionMatch extends RegionRef {
  market?: OperatorId;
  name: string;
  note?: string;
  /** Set with `subRegion`: `Commonwealth Edison` for `PJM:CE`. `name` stays the authority's. */
  subRegionName?: string;
  timeZone: string;
}

/** `id` is always text the next call accepts and resolves to this one entity. */
export interface Candidate {
  id: string;
  market?: OperatorId;
  name: string;
  type: LocationType | 'region';
  utilities?: readonly string[];
}

/** 'Portland, ME' */
export interface Matched {
  matchedName: string;
  matchedOn: MatchedOn;
}

export type Resolution =
  | (Matched & {
      kind: 'point';
      point: LocationRecord;
      region: RegionMatch;
      alternates: readonly Candidate[];
      note?: string;
    })
  | (Matched & { kind: 'region'; region: RegionMatch; utilities?: readonly string[] })
  | (Matched & { kind: 'no_market'; region: RegionMatch })
  | (Matched & { kind: 'price_not_covered'; market: OperatorId; region: RegionMatch })
  | { kind: 'ambiguous'; candidates: readonly Candidate[]; total: number; guidance: string }
  | { kind: 'not_found'; why: NotFoundWhy; guidance: string };

/** One row of `usgrid_find_locations`. A region has no `type`. */
export interface PlaceMatch extends Matched {
  id: string;
  market?: OperatorId;
  marketTypes: readonly MarketType[];
  name: string;
  region?: RegionMatch;
  type?: LocationType;
  utilities?: readonly string[];
}

export interface PlaceResolver {
  resolve(
    text: string,
    want: 'price' | 'region' | 'conditions',
    call: CallScope,
  ): Promise<Resolution>;
  /** Every match from every step. `notChecked` names markets whose location list couldn't be loaded. */
  search(
    text: string,
    filter: { market?: OperatorId; types?: readonly LocationType[] },
    call: CallScope,
  ): Promise<{ matches: readonly PlaceMatch[]; notChecked: readonly OperatorId[] }>;
}

/** One row of `trading-points.data.ts`: a hub, zone, western load point, or interface. */
export interface TradingPointRow extends LocationRecord {
  aliases: readonly string[];
  /** EIA code of the authority the point is in. */
  authority: string;
  /** Whether a price-spike scan of the market reads this point. */
  scan: boolean;
  subRegion?: string;
}

/** What a city's price and region answers come from. */
export interface CityCandidate {
  authority: string;
  /** A `TradingPointRow` id, returned beside the zone. */
  hubId?: string;
  /** A `TradingPointRow` id: the zone whose price load there pays. Absent when none is vetted. */
  pointId?: string;
  subRegion?: string;
}

/** One row of `cities.data.ts`. More than one candidate makes the city ambiguous. */
export interface CityRow {
  aliases: readonly string[];
  candidates: readonly CityCandidate[];
  /** The day `checkedUrl` was read, `YYYY-MM-DD`. */
  checkedOn: string;
  /** The operator's zone map or list that the candidates were checked against. */
  checkedUrl: string;
  city: string;
  /** Two-letter codes of other states with a city of this name and at least 50,000 people. */
  sameNameIn: readonly string[];
  /** Two-letter code. */
  state: string;
}

/** One row of `regions.data.ts`: a balancing authority, by its EIA code. */
export interface RegionRow {
  /** Other names of the whole authority. */
  aliases: readonly string[];
  id: string;
  market?: OperatorId;
  name: string;
  note?: string;
  /** IANA name, or `EST` for an authority that keeps Eastern Standard Time all year. */
  timeZone: string;
  /** Everyday names of utilities inside it, which have no figures of their own. */
  utilities?: readonly string[];
}

/** One row of `sub-regions.data.ts`. `id` is unique only within its authority. */
export interface SubRegionRow {
  aliases: readonly string[];
  authority: string;
  id: string;
  name: string;
}

/** One parsed line of `counties.data.ts`. */
export interface CountyRow {
  authorities: readonly {
    authority: string;
    /** Empty unless the county has several authorities. */
    utilities: readonly string[];
  }[];
  county: string;
  /** Two-letter code. */
  state: string;
}

/** One utility of `counties.data.ts`, by the name it reports under. */
export interface UtilityRow {
  /** EIA codes of the authorities it is in. */
  authorities: readonly string[];
  name: string;
}

/** A town of `towns.data.ts`, incorporated or not. Several of a state can have one name. */
export interface TownRow {
  counties: readonly CountyRow[];
  name: string;
  /** Two-letter code. */
  state: string;
}

/** One row of `ambiguous-names.data.ts`: text that never resolves by itself. */
export interface AmbiguousNameRow {
  /** Candidate ids when a price is wanted. */
  price: readonly string[];
  /** Candidate ids when a region is wanted. */
  region: readonly string[];
  text: string;
}

/** One row of `named-areas.data.ts`: an area with no figures under the name people give it. */
export interface NamedAreaRow {
  /** What people call it, without `the`. */
  names: readonly string[];
  /** What else the candidates cover, or what they leave out. */
  note?: string;
  /** Candidate ids when a price is wanted. Empty where only an operator's own list has one. */
  price: readonly string[];
  /** Candidate ids when a region is wanted. */
  region: readonly string[];
  /** Two-letter codes of the states a name can be given with: `Cape Cod, MA`. */
  states?: readonly string[];
}
