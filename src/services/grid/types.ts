/**
 * @fileoverview The shared contract: every operator module and the EIA service return these
 * types, and nothing outside those services sees an upstream field name.
 * @module services/grid/types
 */

import type { Context } from '@cyanheads/mcp-ts-core';
import type { Emissions } from './emissions.js';

export type OperatorId = 'CAISO' | 'ERCOT' | 'MISO' | 'NYISO' | 'ISO-NE' | 'SPP' | 'PJM';
export type SourceId = OperatorId | 'EIA';
export type MarketType = 'real_time' | 'day_ahead';
export type LocationType = 'hub' | 'load_zone' | 'western_load_point' | 'interface' | 'node';

/** Half-open UTC range in epoch milliseconds. */
export interface Span {
  endMs: number;
  startMs: number;
}

/** Every row is an interval: its start in UTC, and its length. Never an end label. */
export interface Interval {
  lengthSec: number;
  startMs: number;
}

/** price = energy + congestion + loss + ghg, within 0.02, wherever all are published. */
export interface PriceRow extends Interval {
  congestion?: number;
  energy?: number;
  ghg?: number;
  loss?: number;
  price: number; // USD/MWh
}

export interface LoadRow extends Interval {
  dayAheadForecastMw?: number;
  demandMw?: number;
  /** EIA only: the source replaced or filled the reported value. */
  estimated?: boolean;
  /** An aggregate contains ISNE interchange to which EIA's data note applies. */
  includesIsne?: true;
  latestForecastMw?: number;
  /** Members without demand in a partial EIA aggregate. */
  missingAuthorities?: string[];
  /** Generation minus demand. Positive is a net export. */
  netInterchangeMw?: number;
  /** EIA only, on an estimated row: the value the authority reported, when it reported one. */
  reportedDemandMw?: number;
}

export type Fuel =
  | 'natural_gas'
  | 'coal'
  | 'nuclear'
  | 'wind'
  | 'solar'
  | 'hydro'
  | 'pumped_storage'
  | 'battery'
  | 'other_storage'
  | 'oil'
  | 'dual_fuel'
  | 'geothermal'
  | 'biomass'
  | 'other'
  | 'unknown';

export interface GenerationRow extends Interval {
  /** EIA's own total for a whole hour, set only where it and the sum of `mw` are far apart. */
  eiaTotalMw?: number;
  /** Production estimate for this entire interval, before grouping or filtering fuels. */
  emissions?: Emissions;
  estimatedFuels?: Fuel[];
  /** CAISO and MISO list imports beside generation. Never part of `mw`. */
  importsMw?: number;
  /** An aggregate contains ISNE fuels to which EIA's data note applies. */
  includesIsne?: true;
  /** Members without fuel data in a partial EIA aggregate. */
  missingAuthorities?: string[];
  /** MW by fuel. Storage is negative while charging. A fuel the source doesn't report is absent. */
  mw: Partial<Record<Fuel, number>>;
}

export interface RenewableForecastRow extends Interval {
  forecast: 'day_ahead' | 'latest';
  solarMw?: number;
  windMw?: number;
}

export type Revision = 'preliminary' | 'final' | 'not_stated';
/**
 * What kind of number a segment holds. Two bases are never merged into one segment.
 * On load rows it describes the demand. A segment is `forecast` for wind and solar forecasts, and a
 * report of a load segment is one by its own `SourceRef.basis`.
 */
export type Basis = 'market_result' | 'telemetry' | 'forecast' | 'eia_adjusted' | 'eia_as_reported';

export interface SourceRef {
  /** Set where what this report gave is forecasts alone, and its segment has another basis. */
  basis?: 'forecast';
  publishedAtMs?: number; // stated by the source, else Last-Modified, else absent
  /** A refresh failed. The timestamps still belong to the last successful download. */
  refreshFailed?: true;
  report: string;
  retrievedAtMs: number;
  source: SourceId;
  /** Set when a segment draws on several reports: what this one gave, such as 'demand' or 'forecast'. */
  supplies?: string;
  url: string; // no key or token ever
}

export type GapReason =
  | 'not_published_yet' // the source publishes this later
  | 'before_history' // older than the source keeps
  | 'missing_upstream' // the source's archive lacks it
  | 'needs_eia_key' // past the end of EIA's files, no key set
  | 'upstream_unavailable' // the source failed after retries
  | 'key_rejected' // the operator refused this server's credentials
  | 'time_budget' // the call ran out of time; always the end of the window
  | 'row_ceiling'; // the series reached its share of the row ceiling; always the end

export interface Gap extends Span {
  availableFromMs?: number; // when the source is expected to publish it
  /** `needs_eia_key`: how far the keyless data runs. Beside a flow not published yet, how far flows do. */
  availableThroughMs?: number;
  /** EIA's hourly rows stand in for the failed operator read. */
  filledBy?: 'EIA';
  reason: GapReason;
  /** upstream_unavailable or time_budget: how long the source, or its queue here, needs. */
  retryAfterSec?: number;
  /** Who was asked, where a window is split between an operator and EIA. The planner sets it. */
  source?: SourceId;
}

/**
 * One operator or EIA, one basis, one revision. A series is one or more, in time order, never
 * overlapping. NYISO demand and its forecast come from two reports, so `sources` is a list.
 */
export interface Segment<Row extends Interval> {
  basis: Basis;
  nativeLengthSec: number;
  revision: Revision;
  rows: readonly Row[];
  sources: readonly SourceRef[];
  span: Span;
}

export interface Series<Row extends Interval> {
  gaps: readonly Gap[];
  segments: readonly Segment<Row>[];
}

export type Window = { kind: 'latest' } | ({ kind: 'range' } & Span);

export interface LocationRecord {
  id: string;
  market: OperatorId;
  marketTypes: readonly MarketType[];
  name: string;
  type: LocationType;
  /** An ID sent through to the operator without a match in its location list. */
  unconfirmed?: true;
}

/** EIA respondent and optional sub-region. An aggregate has key US48 or EIA:FLA and respondent US48 or FLA. */
export interface RegionRef {
  authority: string;
  key: string;
  subRegion?: string;
}

/** A region, and the time that is asked of it. */
export interface RegionSpan extends RegionRef, Span {}

/** Flows with one neighbor. The span is the hours that EIA lists the two as neighbors for. */
export interface NeighborFlows extends Span {
  /** EIA's code. It can be a neighbor in Canada or Mexico, which is no region here. */
  id: string;
  /**
   * MW by hour of the series, `NaN` where there is no figure. Positive is an export to the neighbor,
   * as in `netInterchangeMw`.
   */
  mw: Float32Array;
}

/** Hourly flows between a region and its neighbors. The rows are the hours with any flow. */
export interface FlowSeries extends Series<Interval> {
  /** The start of hour 0 in every `mw`. */
  baseMs: number;
  /** Every neighbor that EIA lists in the window, with or without a figure. */
  neighbors: readonly NeighborFlows[];
}

/** Per-call budget. Passed explicitly to every service method. */
export interface CallScope {
  readonly ctx: Context;
  readonly deadlineMs: number;
  remainingMs(): number;
  /** Each series' equal share of the row ceiling, fixed before the first read. */
  readonly rowsPerSeries: number;
  readonly signal: AbortSignal; // the caller's signal joined with the deadline
}

/** A missing sample leaves coverage unknown. */
export type PriceCoverage = Partial<
  Record<MarketType, { startMs: number; ids: ReadonlySet<string> }>
>;

export interface OperatorModule {
  /**
   * What this module's own feeds serve for a region, from the first whole local day to the last
   * forecast hour, so the planner can choose without a request. Undefined when no feed covers it:
   * SPP answers for SWPP and SWPW, NYISO for its zones, the rest for one whole authority.
   */
  coverage(kind: 'load' | 'generation', region: RegionRef, nowMs: number): Span | undefined;
  generation?(region: RegionRef, window: Window, call: CallScope): Promise<Series<GenerationRow>>;
  readonly id: OperatorId;
  load?(region: RegionRef, window: Window, call: CallScope): Promise<Series<LoadRow>>;
  locations(call: CallScope): Promise<readonly LocationRecord[]>;
  /** Recent prices for discovery only. */
  priceCoverage?(call: CallScope): Promise<PriceCoverage>;
  prices(
    points: readonly string[],
    type: MarketType,
    window: Window,
    call: CallScope,
  ): Promise<ReadonlyMap<string, Series<PriceRow>>>;
  renewableForecast?(
    region: RegionRef,
    window: Window,
    call: CallScope,
  ): Promise<Series<RenewableForecastRow>>;
  status?(call: CallScope): Promise<OperatorStatus>;
  /** The clock a bare date means in this market. */
  readonly timeZone: string;
}

/** ISO-NE publishes the current condition without a posting time. */
export interface OperatorStatus {
  asOfMs?: number;
  condition: string;
  emergencyLevel?: number;
  source: SourceRef;
}

/** Takes every region the call needs at once, so one pass over a file serves them all. Keyed by `RegionRef.key`. */
export interface EiaService {
  /**
   * Flows to and from neighbors, each region over its own window. For whole authorities: EIA has none
   * for a sub-region.
   */
  flows(regions: readonly RegionSpan[], call: CallScope): Promise<ReadonlyMap<string, FlowSeries>>;
  generation(
    regions: readonly RegionRef[],
    window: Window,
    call: CallScope,
  ): Promise<ReadonlyMap<string, Series<GenerationRow>>>;
  load(
    regions: readonly RegionRef[],
    window: Window,
    call: CallScope,
  ): Promise<ReadonlyMap<string, Series<LoadRow>>>;
}

/** Chooses between operator and EIA. The load, generation, conditions, and spike tools call this, never a module. */
export interface Planner {
  generation(
    regions: readonly RegionRef[],
    window: Window,
    source: 'auto' | 'eia',
    call: CallScope,
  ): Promise<ReadonlyMap<string, Series<GenerationRow>>>;
  load(
    regions: readonly RegionRef[],
    window: Window,
    source: 'auto' | 'eia',
    call: CallScope,
  ): Promise<ReadonlyMap<string, Series<LoadRow>>>;
}
