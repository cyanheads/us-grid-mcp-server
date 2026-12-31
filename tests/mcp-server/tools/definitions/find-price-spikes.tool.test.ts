/**
 * @fileoverview The arguments and outcomes of the spike tool: what `where` can name, pages of events,
 * windows, day-ahead prices, and markets that fail or have nothing. The scan itself is in
 * `find-price-spikes-scan.test.ts`.
 * @module tests/mcp-server/tools/definitions/find-price-spikes.tool
 */

import { z } from '@cyanheads/mcp-ts-core';
import { describe, expect, it } from 'vitest';
import { findPriceSpikesTool } from '@/mcp-server/tools/definitions/find-price-spikes.tool.js';
import { countiesIn, countyLabel } from '@/services/places/bundled-places.js';
import { restoreClockAfterEach, utc } from '../../../helpers/clock.js';
import { siteWith as isoneSite } from '../../../helpers/isone.js';
import { isoMinute, type Site } from '../../../helpers/market.js';
import type { Spikes } from '../../../helpers/nyiso-days.js';
import { answer as answerPjm, KEY as PJM_KEY, POSTED as PJM_POSTED } from '../../../helpers/pjm.js';
import { shownText, toldError } from '../../../helpers/surfaces.js';
import {
  checkedData,
  ERCOT_HOST,
  flatOasis,
  noOasisData,
  nyisoSite,
  oasisHost,
} from '../../../helpers/tool-sites.js';
import { down } from '../../../helpers/upstream.js';
import { HOSTS, openGrid } from '../../../helpers/whole-grid.js';

restoreClockAfterEach();

/** 17:15 on a Wednesday in New York. */
const NOW = '2026-12-23T22:15Z';
const WINDOW = { start: '2026-12-10', end: '2026-12-12' };

interface Market {
  events?: { peak: { interval_start: string; minutes: number; price: number } }[];
  events_total?: number;
  gaps?: { reason: string }[];
  guidance?: string;
  market?: string;
  market_type?: string;
  method?: { rule: string };
  official_url?: string;
  outcome: string;
  requested: { location?: { id: string }; text: string }[];
  scanned?: { end: string; locations: { id: string }[]; start: string };
  sources?: { native_minutes: number; revision: string }[];
}
interface Found {
  deferred?: string[];
  markets: Market[];
  next_offset?: number;
  notice?: string;
  shown?: number;
  truncated?: boolean;
}

const pjmSite: Site = (url, request) => answerPjm(url, request, { posted: PJM_POSTED });

const foundIn = checkedData<Found>;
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

  it('is nowhere for a name whose hubs are all in a market without prices here, and the rest is read', async () => {
    // A sub-region of PJM's, which needs a key. No other market's list of places loads.
    const others = [HOSTS.caisoOasis, HOSTS.spp, ERCOT_HOST, 'www.iso-ne.com'];
    const midwest = ['docs.misoenergy.org', 'public-api.misoenergy.org'];
    const grid = openGrid(NOW, {
      ...Object.fromEntries([...others, ...midwest].map((host) => [host, down])),
      [HOSTS.nyiso]: nyisoSite(NOW),
    });
    const { markets } = foundIn(
      await grid.run(findPriceSpikesTool, {
        where: ['Duke Energy Ohio and Kentucky', 'NYISO'],
        ...WINDOW,
        include_context: false,
      }),
    );
    expect(markets).toMatchObject([
      { requested: [{ text: 'Duke Energy Ohio and Kentucky' }], outcome: 'ambiguous' },
      { market: 'NYISO', outcome: 'ok' },
    ]);
  });

  it('is said to be all of a market when a text names a part of it', async () => {
    const noticeFor = async (...where: string[]) =>
      foundIn(await openNewYork().run(findPriceSpikesTool, { where, ...WINDOW })).notice;
    expect(await noticeFor('Con Edison', 'Zone J')).toContain(
      'where named "Con Edison" and N.Y.C., and a scan covers all of NYISO, so events can be anywhere in it.',
    );
    expect(await noticeFor('NYISO', 'New York', 'New York State')).not.toContain('where named');
  });

  it.each([
    ['SWPP', { [HOSTS.spp]: down }, {}, 'SPP', 3],
    ['Mid-Atlantic', { 'api.pjm.com': down }, { pjmApiKey: 'made-up-key-6f1d2c' }, 'PJM', 33],
    ['ODEC', { 'api.pjm.com': down }, { pjmApiKey: 'made-up-key-6f1d2c' }, 'PJM', 33],
    ['Silicon Valley Power', { [HOSTS.caisoOasis]: down }, {}, 'CAISO', 7],
    ['Bryan Texas Utilities', { 'www.ercot.com': down }, {}, 'ERCOT', 13],
  ])(
    'is said to be all of the market for %s, which is only a part of it',
    async (text, site, settings, market, count) => {
      const grid = openGrid(NOW, { [HOSTS.nyiso]: nyisoSite(NOW), ...site }, settings);
      const { markets, notice } = foundIn(
        await grid.run(findPriceSpikesTool, {
          where: [text, 'NYISO'],
          ...WINDOW,
          include_context: false,
        }),
      );
      expect(markets[0]).toMatchObject({ market, outcome: 'upstream_unavailable' });
      expect(markets[0]?.scanned?.locations).toHaveLength(count);
      expect(notice).toContain(`where named "${text}", and a scan covers all of ${market}`);
    },
  );
});

describe('more places than one call reads', () => {
  /** Counties without a market, so that nothing is read for them. */
  const georgia = (count: number): string[] => countiesIn('GA').slice(0, count).map(countyLabel);

  it('are read up to the tenth, and the rest come back as they were typed', async () => {
    const grid = openGrid(NOW, { [HOSTS.nyiso]: nyisoSite(NOW) });
    const surfaces = await grid.run(findPriceSpikesTool, {
      where: [...georgia(9), 'NYISO', '  Zone  J ', 'houston'],
      ...WINDOW,
      include_context: false,
    });
    const { deferred, markets } = foundIn(surfaces);
    expect(markets.map(({ market, requested }) => market ?? requested[0]?.text)).toEqual([
      ...georgia(9),
      'NYISO',
    ]);
    expect(deferred).toEqual(['  Zone  J ', 'houston']);
    const [, shown = ''] = /\*\*deferred:\*\* (.*)/.exec(surfaces.text) ?? [];
    expect(shownText(shown)).toBe('  Zone  J ; houston');
  });

  it('are one when they differ in case and spacing alone', async () => {
    const texts = [
      'Atlanta, GA',
      ' atlanta,  ga',
      ...Array.from({ length: 9 }, () => 'ATLANTA, GA '),
    ];
    const { markets, ...rest } = foundIn(
      await openGrid(NOW, {}).run(findPriceSpikesTool, { where: texts }),
    );
    expect(markets.map(({ requested }) => requested)).toEqual([[{ text: 'Atlanta, GA' }]]);
    expect(rest).not.toHaveProperty('deferred');
  });

  it('can be fifty, and not one more', async () => {
    const grid = openGrid(NOW, {});
    const { deferred, markets } = foundIn(
      await grid.run(findPriceSpikesTool, { where: georgia(50) }),
    );
    expect(markets).toHaveLength(10);
    expect(deferred).toEqual(georgia(50).slice(10));
    const { isError, text } = await grid.run(findPriceSpikesTool, { where: georgia(51) });
    expect(isError).toBe(true);
    expect(text).toContain('where: Too big: expected array to have <=50 items');
    expect(grid.asked()).toEqual([]);
  });

  it('are told of in the schemas as usgrid_get_prices tells of them', () => {
    const { where } = findPriceSpikesTool.input.shape;
    expect(z.toJSONSchema(where, { io: 'input' })).toMatchObject({
      minItems: 1,
      maxItems: 50,
      items: { type: 'string', maxLength: 200 },
    });
    expect(where.description).toMatch(
      /One call reads the first 10 and returns the rest in deferred\.$/,
    );
    expect(findPriceSpikesTool.output.shape.deferred.description).toBe(
      'Entries past the first 10, not read. Send them in another call.',
    );
  });
});

describe('the prices of a scan', () => {
  it('batches ten western points in one day-ahead read while ranking each separately', async () => {
    const where = [
      'SCL',
      'AVA',
      'AVRN',
      'BANC',
      'AZPS',
      'LADWP',
      'NEVP',
      'NWMT',
      'TEPC',
      'TIDC',
    ].map((code) => `ELAP_${code}-APND`);
    const grid = openGrid(NOW, {
      [HOSTS.caisoOasis]: oasisHost((ask) =>
        flatOasis({ ...ask, nodes: ask.nodes.filter((id) => id !== 'ELAP_AVA-APND') }, NOW),
      ),
    });
    const { markets } = foundIn(
      await grid.run(findPriceSpikesTool, {
        where,
        market_type: 'day_ahead',
        start: '2026-04-15',
        end: '2026-04-15',
        include_context: false,
      }),
    );
    expect(markets.map((m) => m.scanned?.locations.map((p) => p.id))).toEqual(
      where.map((id) => [id]),
    );
    expect(markets.map((m) => m.outcome)).toEqual([
      'ok',
      'no_data',
      'ok',
      'ok',
      'ok',
      'ok',
      'ok',
      'ok',
      'ok',
      'ok',
    ]);
    expect(grid.asked()).toHaveLength(1);
  });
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

  it.each([true, false])(
    'scans published Seattle hours next to the California hub (only_named %s)',
    async (only_named) => {
      const grid = openGrid(NOW, {
        [HOSTS.caisoOasis]: oasisHost((ask) =>
          flatOasis(ask, ask.nodes.includes('ELAP_SCL-APND') ? '2026-05-01T07:00Z' : NOW),
        ),
      });
      const { markets } = foundIn(
        await grid.run(findPriceSpikesTool, {
          where: ['Seattle', 'SP15'],
          market_type: 'day_ahead',
          only_named,
          start: '2026-04-30',
          end: '2026-05-01',
          include_context: false,
        }),
      );
      expect(markets[0]).toMatchObject({
        outcome: 'partial',
        scanned: { locations: [{ id: 'ELAP_SCL-APND', minutes_covered: 1440 }] },
        gaps: [{ reason: 'missing_upstream' }],
      });
      expect(markets[1]?.scanned?.locations).toHaveLength(only_named ? 1 : 7);
    },
  );

  it('reports a western load point with no day-ahead data in the window', async () => {
    const grid = openGrid(NOW, { [HOSTS.caisoOasis]: oasisHost(noOasisData) });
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
      guidance:
        'CAISO has no day-ahead prices for ELAP_SCL-APND in this window. Try another window or market_type "real_time".',
    });
    expect(grid.asked()).toHaveLength(1);
  });

  it.each([
    ['PJM', 'hourly and 5-minute prices', { 'api.pjm.com': pjmSite }, ['WESTERN HUB', 'COMED'], 60],
    ['ISO-NE', undefined, { 'www.iso-ne.com': isoneSite() }, ['.H.INTERNAL_HUB', '.Z.MAINE'], 60],
  ])(
    'are ranked by clock hour for %s only where they have two lengths',
    async (market, mix, site, where, minutes) => {
      const grid = openGrid('2026-12-24T17:02Z', site, { pjmApiKey: PJM_KEY });
      const found = foundIn(
        await grid.run(findPriceSpikesTool, { where, only_named: true, include_context: false }),
      );
      const { events, method, sources } = only(found);
      expect(only(found)).toMatchObject({ market, outcome: 'ok' });
      expect(events?.[0]?.peak.minutes).toBe(minutes);
      if (mix) {
        expect(method?.rule).toMatch(/^Averaged each location's prices to clock hours/);
        expect(found.notice).toContain(`${market} has ${mix} in this window, so they were ranked`);
        expect(new Set(sources?.map((one) => one.native_minutes))).toEqual(new Set([60, 5]));
        // The last whole hour of the day so far, by the mean of its twelve prices.
        expect(events?.[0]?.peak.interval_start).toBe('2026-12-24T16:00:00Z');
        return;
      }
      // Final prices to the 21st, and preliminary ones after them.
      expect(sources?.map((one) => one.revision)).toEqual(['final', 'preliminary']);
      expect(method?.rule).toMatch(/^Took the highest price .* in each interval/);
      expect(found.notice ?? '').not.toContain('prices in this window');
    },
  );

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
