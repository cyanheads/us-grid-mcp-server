/**
 * @fileoverview The arguments and outcomes of the spike tool: what `where` can name, pages of events,
 * windows, day-ahead prices, and markets that fail or have nothing. The scan itself is in
 * `find-price-spikes-scan.test.ts`.
 * @module tests/mcp-server/tools/definitions/find-price-spikes.tool
 */

import { describe, expect, it } from 'vitest';
import { findPriceSpikesTool } from '@/mcp-server/tools/definitions/find-price-spikes.tool.js';
import { restoreClockAfterEach, utc } from '../../../helpers/clock.js';
import { isoMinute, type Site } from '../../../helpers/market.js';
import type { Spikes } from '../../../helpers/nyiso-days.js';
import { type Surfaces, toldError } from '../../../helpers/surfaces.js';
import {
  ERCOT_HOST,
  expectSame,
  flatOasis,
  nyisoSite,
  oasisHost,
} from '../../../helpers/tool-sites.js';
import { status } from '../../../helpers/upstream.js';
import { HOSTS, openGrid } from '../../../helpers/whole-grid.js';

restoreClockAfterEach();

/** 17:15 on a Wednesday in New York. */
const NOW = '2026-12-23T22:15Z';
const down: Site = status(503);
const WINDOW = { start: '2026-12-10', end: '2026-12-12' };

interface Market {
  events?: { peak: { interval_start: string; price: number } }[];
  events_total?: number;
  gaps?: { reason: string }[];
  guidance?: string;
  market?: string;
  market_type?: string;
  official_url?: string;
  outcome: string;
  requested: { location?: { id: string }; text: string }[];
  scanned?: { end: string; locations: { id: string }[]; start: string };
}
interface Found {
  markets: Market[];
  next_offset?: number;
  notice?: string;
  shown?: number;
  truncated?: boolean;
}

/** The data of a result, once its text has been checked to hold the same. */
function foundIn(surfaces: Surfaces): Found {
  expectSame(surfaces);
  return surfaces.structured as unknown as Found;
}
const only = ({ markets }: Found): Market => {
  const [market, ...others] = markets;
  if (!market || others.length > 0) throw new Error(`${markets.length} markets.`);
  return market;
};

/** Thirty events of one interval over three days, two hours apart, each a dollar below the last. */
const MANY: Spikes = Object.fromEntries(
  Array.from({ length: 30 }, (_, index) => [
    isoMinute(utc('2026-12-10T06:00Z') + index * 7_200_000),
    { WEST: 900 - index },
  ]),
);
const openNewYork = (spikes: Spikes = MANY) =>
  openGrid(NOW, { [HOSTS.nyiso]: nyisoSite(NOW, { spikes }) });

describe('pages of events', () => {
  const ASK = { where: ['NYISO'], ...WINDOW, threshold: 200, include_context: false };

  it('are five at a time, by price, and join up to all of them', async () => {
    const grid = openNewYork();
    const pages: Found[] = [];
    let offset: number | undefined = 0;
    while (offset !== undefined) {
      const page: Found = foundIn(await grid.run(findPriceSpikesTool, { ...ASK, offset }));
      expect(only(page).events_total).toBe(30);
      pages.push(page);
      offset = page.next_offset;
    }
    expect(pages).toHaveLength(6);
    expect(pages[0]).toMatchObject({ truncated: true, shown: 5, next_offset: 5 });
    expect(pages[5]).not.toHaveProperty('truncated');
    expect(pages.flatMap((page) => only(page).events?.map(({ peak }) => peak.price))).toEqual(
      Array.from({ length: 30 }, (_, index) => 900 - index),
    );
  });

  it('hold fifty at most, and say when that is less than was asked', async () => {
    const grid = openNewYork();
    const over = foundIn(await grid.run(findPriceSpikesTool, { ...ASK, limit: 51 }));
    expect(over.notice).toContain('limit 51 is over the maximum, so 50 was used.');
    expect(only(over).events).toHaveLength(30);
    const at = foundIn(await grid.run(findPriceSpikesTool, { ...ASK, limit: 50 }));
    expect(at.notice).not.toContain('over the maximum');
  });

  it('past the end are empty and say how many events there are', async () => {
    const page = foundIn(await openNewYork().run(findPriceSpikesTool, { ...ASK, offset: 30 }));
    expect(only(page)).toMatchObject({ outcome: 'ok', events: [], events_total: 30 });
    expect(page.notice).toContain('There are no events at offset 30: the longest list has 30.');
  });
});

describe('where to look', () => {
  it.each([
    ['NYISO', ['NYISO', 'New York', '“New York”', 'Con Edison', 'New York State']],
    ['ERCOT', ['Texas', 'ERCOT', 'Peñitas, TX', 'Pen\u0303itas, TX']],
    ['ISO-NE', ['New England', 'ISO–NE', 'ISONE', 'Massachusetts']],
    ['MISO', ['MISO', 'Midcontinent ISO']],
  ])('is all of %s for its name and for places that could be any of it', async (market, where) => {
    // Nothing answers, so the error names what would have been read.
    const grid = openGrid(NOW, {
      [HOSTS.nyiso]: down,
      [HOSTS.caisoOasis]: down,
      [HOSTS.spp]: down,
      [ERCOT_HOST]: down,
      'www.iso-ne.com': down,
      'docs.misoenergy.org': down,
      'public-api.misoenergy.org': down,
    });
    const error = toldError(
      await grid.run(findPriceSpikesTool, { where, ...WINDOW, include_context: false }),
    );
    const { items } = error.data as unknown as { items: { requested: string; source: string }[] };
    expect(items.map(({ requested, source }) => [requested, source])).toEqual(
      where.map((text) => [text, market]),
    );
  });

  it('is one entry for each market, in the order they are first named', async () => {
    const grid = openGrid(NOW, {
      [HOSTS.nyiso]: nyisoSite(NOW),
      [HOSTS.caisoOasis]: oasisHost((ask) => flatOasis(ask, NOW)),
    });
    const { markets, notice } = foundIn(
      await grid.run(findPriceSpikesTool, {
        where: ['SP15', 'Zone J', 'NP15', 'zone  j', 'Atlanta', 'Portland', 'Chicago'],
        start: '2026-12-22',
        end: '2026-12-22',
        include_context: false,
      }),
    );
    expect(
      markets.map(({ market, outcome, requested }) => [
        market,
        outcome,
        requested.map(({ text }) => text),
      ]),
    ).toEqual([
      ['CAISO', 'ok', ['SP15', 'NP15']],
      ['NYISO', 'ok', ['Zone J']],
      [undefined, 'no_market', ['Atlanta']],
      [undefined, 'ambiguous', ['Portland']],
      [undefined, 'price_not_covered', ['Chicago']],
    ]);
    expect(markets[4]?.official_url).toBe('https://dataviewer.pjm.com/');
    // The hubs and utility areas of one, and the zones of the other.
    expect(markets.map(({ scanned }) => scanned?.locations.length)).toEqual([
      7,
      11,
      undefined,
      undefined,
      undefined,
    ]);
    expect(notice).toContain('prices are not ranked across markets');
  });

  it('can be ten places and no more', async () => {
    const { isError, text } = await openGrid(NOW, {}).run(findPriceSpikesTool, {
      where: Array.from({ length: 11 }, (_, index) => `Place ${index}`),
    });
    expect(isError).toBe(true);
    expect(text).toContain('where: Too big');
  });
});

describe('the prices of a scan', () => {
  it('are day-ahead ones when asked for, to the last hour published', async () => {
    const market = only(
      foundIn(
        // At 08:00, before tomorrow's prices are out.
        await openGrid('2026-12-23T13:00Z', {
          [HOSTS.nyiso]: nyisoSite('2026-12-23T13:00Z'),
        }).run(findPriceSpikesTool, {
          where: ['NYISO'],
          market_type: 'day_ahead',
          start: '2026-12-22',
          include_context: false,
        }),
      ),
    );
    expect(market).toMatchObject({
      market_type: 'day_ahead',
      outcome: 'ok',
      gaps: [],
      scanned: { start: '2026-12-22T05:00:00Z', end: '2026-12-24T05:00:00Z' },
    });
    // A price here says its hour, so the last is the highest.
    expect(market.events?.[0]?.peak.interval_start).toBe('2026-12-24T04:00:00Z');
  });

  it('are real-time ones alone at a western load point, which it says without a request', async () => {
    const grid = openGrid(NOW, {});
    const market = only(
      foundIn(
        await grid.run(findPriceSpikesTool, {
          where: ['Seattle'],
          market_type: 'day_ahead',
          ...WINDOW,
        }),
      ),
    );
    expect(market).toMatchObject({
      market: 'CAISO',
      outcome: 'no_data',
      guidance: 'This point has real-time prices only. Call again with market_type "real_time".',
    });
    expect(grid.asked()).toEqual([]);
  });

  it('are none for days to come, which is no calm window', async () => {
    const market = only(
      foundIn(
        await openNewYork().run(findPriceSpikesTool, {
          where: ['NYISO'],
          start: '2026-12-28',
          end: '2026-12-29',
          threshold: 100,
        }),
      ),
    );
    expect(market).toMatchObject({ outcome: 'no_data', events: [], events_total: 0 });
    expect(market.gaps).toMatchObject([{ reason: 'not_published_yet' }]);
    expect(market).not.toHaveProperty('most_extreme');
  });

  it.each([
    ['reversed', { start: '2026-12-12', end: '2026-12-10' }],
    ['a single instant', { start: '2026-12-12T10:00Z', end: '2026-12-12T10:00Z' }],
    ['an end alone', { start: '', end: '2026-12-12' }],
  ])('are refused for a window that is %s, before anything is read', async (_, window) => {
    const grid = openNewYork();
    const error = toldError(await grid.run(findPriceSpikesTool, { where: ['NYISO'], ...window }));
    expect(error.data.reason).toBe('invalid_window');
    expect(grid.asked()).toEqual([]);
  });
});

describe('a market that fails', () => {
  it('leaves the others their events', async () => {
    const grid = openGrid(NOW, {
      [HOSTS.nyiso]: nyisoSite(NOW, { spikes: MANY }),
      [ERCOT_HOST]: down,
    });
    const { markets } = foundIn(
      await grid.run(findPriceSpikesTool, {
        where: ['ERCOT', 'NYISO'],
        ...WINDOW,
        threshold: 200,
        include_context: false,
      }),
    );
    expect(markets).toMatchObject([
      { market: 'ERCOT', outcome: 'upstream_unavailable', events: [] },
      { market: 'NYISO', outcome: 'ok', events_total: 30 },
    ]);
    expect(markets[0]?.guidance).toBe(
      'ERCOT did not answer. Call again for this item in a few minutes.',
    );
  });

  it('ends the call when it is every one, with the words each was asked for by', async () => {
    const grid = openGrid(NOW, { [HOSTS.nyiso]: down, [ERCOT_HOST]: down });
    const error = toldError(
      await grid.run(findPriceSpikesTool, { where: ['Houston', 'NYISO', 'Zone J'], ...WINDOW }),
    );
    expect(error.data).toMatchObject({
      reason: 'all_sources_unavailable',
      items: [
        { requested: 'Houston', id: 'LZ_HOUSTON', source: 'ERCOT' },
        { requested: 'NYISO', id: 'NYISO', source: 'NYISO' },
        { requested: 'Zone J', id: 'N.Y.C.', source: 'NYISO' },
      ],
    });
  });
});
