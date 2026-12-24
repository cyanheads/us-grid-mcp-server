/**
 * @fileoverview Runs the EIA service the way a tool call does: on a stopped clock, over a network
 * where EIA's file host has the files a test gives it and its API answers from the test.
 * @module tests/helpers/eia
 */

import { onTestFinished, vi } from 'vitest';
import { createEiaBudgets, createEiaService } from '@/services/eia/eia-service.js';
import type { CallScope, EiaService, RegionRef } from '@/services/grid/types.js';
import { createPacers } from '@/services/net/pacers.js';
import { startCall, stopClock } from './clock.js';
import { fixtureBytes } from './fixtures.js';
import { type Site, settle } from './market.js';
import { fakeNetwork } from './upstream.js';

/** The page EIA sends, with status 200, for a file it doesn't have. */
export const noSuchFile = (): Response =>
  new Response('<!DOCTYPE html><html></html>', {
    headers: { 'content-type': 'text/html; charset=UTF-8' },
  });

/** A half-year file as EIA's host sends it, to a `HEAD` without its body. */
export const eiaFile =
  (text: string, modified = 'Wed, 23 Dec 2026 15:43:54 GMT'): Site =>
  (_, { method }) =>
    new Response(method === 'HEAD' ? null : text, {
      headers: { 'content-type': 'application/octet-stream', 'last-modified': modified },
    });

export const eiaFixture = (name: string): string => new TextDecoder().decode(fixtureBytes(name));

/** `PJM` or `PJM:CE`. */
export function regionRef(key: string): RegionRef {
  const [authority = '', subRegion] = key.split(':');
  return { key, authority, ...(subRegion !== undefined && { subRegion }) };
}

export interface EiaSites {
  api?: Site;
  /** Keyed by the end of the file's name, such as `BALANCE_2026_Jul_Dec`. */
  files?: Record<string, Site>;
}

export interface Eia {
  /** What was asked for since the last look: `GET BALANCE_2026_Jul_Dec`, or an API address. */
  asked(): string[];
  /** One tool call from start to finish. `changes` shrinks what it may spend. */
  call<T>(
    ask: (eia: EiaService, call: CallScope) => Promise<T>,
    changes?: Partial<CallScope>,
  ): Promise<T>;
  readonly requests: readonly Request[];
  /** What EIA sends from now on. */
  sites: EiaSites;
}

/** Opens the service at an instant, with empty caches and rested pacers. */
export function openEia(at: string, sites: EiaSites, apiKey?: string): Eia {
  stopClock(at);
  // Takes the give and take out of the waits before a retry.
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  const pacers = createPacers();
  onTestFinished(() => pacers[Symbol.dispose]());
  const requests: Request[] = [];
  const nameOf = ({ pathname }: URL) => /EIA930_(\w+)\.csv$/.exec(pathname)?.[1];
  fakeNetwork((request) => {
    requests.push(request);
    const url = new URL(request.url);
    const site = url.host === 'api.eia.gov' ? eia.sites.api : eia.sites.files?.[nameOf(url) ?? ''];
    if (site) return site(url, request);
    if (url.host === 'www.eia.gov') return noSuchFile();
    throw new Error(`No answer for ${url.host}`);
  });
  const service = createEiaService({ apiKey, budgets: createEiaBudgets(), pacers });
  let looked = 0;
  const eia: Eia = {
    requests,
    sites,
    asked() {
      const fresh = requests.slice(looked).map(({ method, url }) => {
        const address = new URL(url);
        return `${method} ${nameOf(address) ?? address.href}`;
      });
      looked = requests.length;
      return fresh;
    },
    call: (ask, changes) => settle(ask(service, { ...startCall().call, ...changes })),
  };
  return eia;
}
