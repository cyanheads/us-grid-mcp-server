/**
 * @fileoverview Runs the place resolver the way a tool call does, over the operator modules a
 * deployment has. The network answers only for the location lists a test gives it, so a name that the
 * bundled tables should have known, and didn't, shows up as a request.
 * @module tests/helpers/places
 */

import { onTestFinished } from 'vitest';
import type { CallScope, LocationType, OperatorId } from '@/services/grid/types.js';
import { createPacers } from '@/services/net/pacers.js';
import { createOperatorBudgets } from '@/services/operators/operator-deps.js';
import { createOperatorRegistry } from '@/services/operators/registry.js';
import { createPlaceResolver } from '@/services/places/resolver.js';
import type { PlaceMatch, Resolution } from '@/services/places/types.js';
import { startCall, stopClock } from './clock.js';
import { type Site, settle } from './market.js';
import { fakeNetwork } from './upstream.js';

export type Want = 'price' | 'region';

export interface PlacesSetup {
  /** Operators that are switched off. */
  disabled?: readonly OperatorId[];
  /** Turns PJM's prices on. */
  pjmApiKey?: string;
  /** Keyed by the end of the host's name, such as `misoenergy.org`. */
  sites?: Record<string, Site>;
}

export interface Places {
  /** The hosts asked since the last look. */
  asked(): string[];
  /** `call` is a new one unless the test needs a hand on it. */
  resolve(text: string, want: Want, call?: CallScope): Promise<Resolution>;
  /** Many texts in one call, answered in their order. */
  resolveAll(texts: readonly string[], want: Want): Promise<Resolution[]>;
  search(
    text: string,
    filter?: { market?: OperatorId; types?: readonly LocationType[] },
  ): Promise<{ matches: readonly PlaceMatch[]; notChecked: readonly OperatorId[] }>;
  /** What the hosts send from now on. */
  sites: Record<string, Site>;
}

/** The hour after the saved location lists were taken. */
export const PLACES_AT = '2026-12-24T07:00:00Z';

export function openPlaces({ disabled = [], pjmApiKey, sites = {} }: PlacesSetup = {}): Places {
  stopClock(PLACES_AT);
  const pacers = createPacers();
  onTestFinished(() => pacers[Symbol.dispose]());
  const hosts: string[] = [];
  fakeNetwork((request) => {
    const url = new URL(request.url);
    hosts.push(url.host);
    const [, site] = Object.entries(places.sites).find(([end]) => url.host.endsWith(end)) ?? [];
    if (!site) throw new TypeError(`fetch failed: nothing answers at ${url.host}`);
    return site(url, request);
  });
  const operators = createOperatorRegistry(
    { disabledMarkets: new Set(disabled), pjmApiKey },
    { budgets: createOperatorBudgets(), pacers },
  );
  const resolver = createPlaceResolver({ operators });
  const places: Places = {
    asked: () => hosts.splice(0),
    resolve: (text, want, call = startCall().call) => settle(resolver.resolve(text, want, call)),
    resolveAll(texts, want) {
      const { call } = startCall();
      return settle(Promise.all(texts.map((text) => resolver.resolve(text, want, call))));
    },
    search: (text, filter = {}) => settle(resolver.search(text, filter, startCall().call)),
    sites,
  };
  return places;
}

/**
 * An answer in a few words, which reads better in a failure than the whole of it:
 * `ERCOT:LZ_HOUSTON`, `region PJM:CE`, `no_market SOCO`, `price_not_covered PJM:CE`,
 * `one of LDWP, CISO:SCE`, or `not_found too_short`.
 */
export function brief(answer: Resolution): string {
  switch (answer.kind) {
    case 'point':
      return `${answer.point.market}:${answer.point.id}`;
    case 'ambiguous':
      return `one of ${answer.candidates.map(({ id }) => id).join(', ')}`;
    case 'not_found':
      return `not_found ${answer.why}`;
    default:
      return `${answer.kind} ${answer.region.key}`;
  }
}
