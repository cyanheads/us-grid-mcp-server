/**
 * @fileoverview MISO's prices through the price tool and the spike tool: a hub in both markets over a
 * settled day, today by five minutes, the clock that never changes for daylight saving, and the way
 * from a city's name to the rows of a hub. Made-up reports name their own instants, and MISO's own
 * replies, saved in December 2026, show what the numbers look like.
 * @module tests/mcp-server/tools/definitions/miso
 */

import { describe, expect, it } from 'vitest';
import { findPriceSpikesTool } from '@/mcp-server/tools/definitions/find-price-spikes.tool.js';
import { getPricesTool } from '@/mcp-server/tools/definitions/get-prices.tool.js';
import { restoreClockAfterEach, utc } from '../../../helpers/clock.js';
import { fixtureBytes } from '../../../helpers/fixtures.js';
import { steps } from '../../../helpers/market.js';
import {
  type Answers,
  FIVE_MIN,
  HOUR,
  misoSite,
  type Posted,
  priceAt,
  sentFixture,
} from '../../../helpers/miso.js';
import type { Surfaces } from '../../../helpers/surfaces.js';
import { expectSame, nyisoSite } from '../../../helpers/tool-sites.js';
import { balanceFile, eiaDemand, eiaHost, HOSTS, openGrid } from '../../../helpers/whole-grid.js';

restoreClockAfterEach();

/** 12:02 on a Thursday on MISO's clock. The newest interval ended at 12:00. */
const NOON = '2026-12-24T17:02Z';

interface Row {
  congestion?: number;
  energy?: number;
  interval_start: string;
  interval_start_local: string;
  loss?: number;
  minutes: number;
  price: number;
}
interface Prices {
  notice?: string;
  results: {
    candidates?: { id: string }[];
    gaps?: { end: string; reason: string; start: string }[];
    guidance?: string;
    location?: { id: string; market: string; timezone: string };
    market_type?: string;
    outcome: string;
    requested: string;
    rows?: Row[];
    rows_total?: number;
    sources?: Record<string, unknown>[];
    summary?: Record<string, unknown>;
    window?: { end: string; start: string };
  }[];
}

/** The data of a result, once its text has been checked to hold the same. */
function dataOf<T>(surfaces: Surfaces): T {
  expectSame(surfaces);
  return surfaces.structured as T;
}

const openMidwest = (at: string, answers?: Answers, posted?: Posted) => {
  const site = misoSite(answers, posted);
  return openGrid(at, { 'docs.misoenergy.org': site, 'public-api.misoenergy.org': site });
};

/** `2026-12-17T05:00Z`, for a time of a result. */
const short = (time: string): string => time.replace(/:00Z$/, 'Z');
const startsOf = (rows: readonly Row[] = []): string[] =>
  rows.map(({ interval_start }) => short(interval_start));

/* ── A settled day ──────────────────────────────────────────────────── */

describe('a hub over a settled day', () => {
  // Final prices were out up to the 18th.
  const ASK = { locations: ['MINN.HUB'], start: '2026-12-17', end: '2026-12-17' };
  const DAY = ['2026-12-17T05:00Z', '2026-12-18T05:00Z'] as const;

  it('has every hour of both markets, with congestion and loss, from the final reports', async () => {
    const { results } = dataOf<Prices>(await openMidwest(NOON).run(getPricesTool, ASK));
    expect(results.map(({ market_type }) => market_type)).toEqual(['real_time', 'day_ahead']);
    for (const [result, type, file, revision] of [
      [results[0], 'real_time', '20261217_rt_lmp_final.csv', 'final'],
      [results[1], 'day_ahead', '20261217_da_expost_lmp.csv', 'not_stated'],
    ] as const) {
      expect(result).toMatchObject({
        outcome: 'ok',
        location: { id: 'MINN.HUB', market: 'MISO' },
        window: { start: '2026-12-17T05:00:00Z', end: '2026-12-18T05:00:00Z' },
        rows_total: 24,
        gaps: [],
        sources: [
          {
            source: 'MISO',
            basis: 'market_result',
            revision,
            native_minutes: 60,
            url: `https://docs.misoenergy.org/marketreports/${file}`,
          },
        ],
        summary: { intervals: 24, minutes_covered: 1_440, mean_congestion: -2.5, mean_loss: 0.25 },
      });
      expect(startsOf(result?.rows)).toEqual(steps(...DAY, 60));
      expect(result?.rows?.map(({ price }) => price)).toEqual(
        steps(...DAY, 60).map((start) => priceAt(utc(start), 'MINN.HUB', type)),
      );
      for (const row of result?.rows ?? []) {
        expect(row).toMatchObject({ minutes: 60, congestion: -2.5, loss: 0.25 });
      }
    }
  });

  it('says how to get the energy part, which MISO leaves out and every hub shares', async () => {
    // The report MISO posted for 2026-12-22, cut to three of its nodes.
    const grid = openMidwest(NOON, {
      '20261222_rt_lmp_prelim.csv': sentFixture('miso-realtime-20261222.csv'),
    });
    const { notice, results } = dataOf<Prices>(
      await grid.run(getPricesTool, {
        locations: ['Minnesota hub', 'Illinois hub'],
        market_type: 'real_time',
        start: '2026-12-22',
        end: '2026-12-22',
      }),
    );
    expect(notice).toContain(
      'MISO publishes no energy component: it is price minus congestion minus loss.',
    );
    const [minnesota = [], illinois = []] = results.map(({ rows }) => rows);
    // `HE 15`, as the report has it.
    expect(minnesota[14]).toEqual({
      interval_start: '2026-12-22T19:00:00Z',
      interval_start_local: '2026-12-22T14:00:00-05:00',
      minutes: 60,
      price: 5.37,
      congestion: -30.02,
      loss: -1.37,
    });
    expect(illinois[14]).toMatchObject({ price: 38.52, congestion: 3.02, loss: -1.25 });
    expect(results[0]?.sources).toMatchObject([{ revision: 'preliminary' }]);
    // What is left is one number for the whole market, to the cent that each part is rounded to.
    const energyOf = ({ congestion = 0, loss = 0, price }: Row): number =>
      price - congestion - loss;
    expect(minnesota).toHaveLength(24);
    for (const [hour, row] of minnesota.entries()) {
      const other = illinois[hour];
      if (!other) throw new Error(`Illinois has no hour ${hour}.`);
      expect(Math.abs(energyOf(row) - energyOf(other))).toBeLessThan(0.021);
    }
  });
});

/* ── Today ──────────────────────────────────────────────────────────── */

/** Every hub from 00:00 to 01:05 on 2026-12-24, saved a few minutes later. Labels end intervals. */
const ROLLING = JSON.parse(new TextDecoder().decode(fixtureBytes('miso-rolling-20261224.txt'))) as {
  data: [label: string, node: string, price: string, loss: string, congestion: string][];
};
const EARLY = '2026-12-24T06:12Z';
const SAVED: Answers = {
  Rolling: sentFixture('miso-rolling-20261224.txt', 'application/json'),
  GetLmpConsolidatedTable: sentFixture('miso-table-20261224.txt', 'application/json'),
};

describe('today', () => {
  const ASK = { locations: ['MINN.HUB'], market_type: 'real_time' };

  it('is every five minutes from midnight on, as MISO had them', async () => {
    const { results } = dataOf<Prices>(
      await openMidwest(EARLY, SAVED).run(getPricesTool, {
        ...ASK,
        start: '2026-12-24',
        interval: 'native',
      }),
    );
    // The first label, 00:00, ends the last interval of the day before.
    const lines = ROLLING.data.filter(([, node]) => node === 'MINN.HUB').slice(1);
    expect(lines).toHaveLength(13);
    expect(results[0]?.rows).toEqual(
      lines.map(([label, , price, loss, congestion]) => {
        const startMs = Date.parse(`${label}-05:00`) - FIVE_MIN;
        return {
          interval_start: `${new Date(startMs).toISOString().slice(0, 19)}Z`,
          interval_start_local: `${new Date(startMs - 5 * HOUR).toISOString().slice(0, 19)}-05:00`,
          minutes: 5,
          price: Number(price),
          congestion: Number(congestion),
          loss: Number(loss),
        };
      }),
    );
    expect(results[0]).toMatchObject({
      outcome: 'ok',
      window: { start: '2026-12-24T05:00:00Z', end: '2026-12-24T06:12:00Z' },
      sources: [
        {
          native_minutes: 5,
          url: 'https://public-api.misoenergy.org/api/MarketPricing/GetRealTimeFiveMinExPost/Rolling',
        },
      ],
    });
  });

  it('comes by the hour to the price that MISO gives the hour', async () => {
    const { results } = dataOf<Prices>(
      await openMidwest(EARLY, SAVED).run(getPricesTool, { ...ASK, start: '2026-12-24' }),
    );
    const [first, second] = results[0]?.rows ?? [];
    expect(first).toMatchObject({ interval_start: '2026-12-24T05:00:00Z', minutes: 60 });
    // `HE 1` of `MINN.HUB` in MISO's table is 4.38, and it has two decimals.
    expect(Math.abs((first?.price ?? 0) - 4.38)).toBeLessThan(0.0051);
    // One interval of the next hour was out.
    expect(second).toMatchObject({ interval_start: '2026-12-24T06:00:00Z', minutes: 5 });
  });

  it('is the newest interval and the hour in progress without a window', async () => {
    const { results } = dataOf<Prices>(
      await openMidwest(EARLY, SAVED).run(getPricesTool, { locations: ['MINN.HUB'] }),
    );
    // The table's own boards: 01:10, and `HE 2`.
    expect(results.map(({ rows }) => rows?.[0])).toMatchObject([
      {
        interval_start: '2026-12-24T06:05:00Z',
        interval_start_local: '2026-12-24T01:05:00-05:00',
        minutes: 5,
        price: 2.96,
      },
      { interval_start: '2026-12-24T06:00:00Z', minutes: 60, price: 8.56 },
    ]);
  });

  it('follows hourly days, with a gap for yesterday until its report is out', async () => {
    const { results } = dataOf<Prices>(
      await openMidwest(NOON).run(getPricesTool, {
        ...ASK,
        start: '2026-12-22',
        interval: 'native',
        limit: 1000,
      }),
    );
    const [result] = results;
    expect(result).toMatchObject({
      outcome: 'partial',
      gaps: [
        {
          start: '2026-12-23T05:00:00Z',
          end: '2026-12-24T05:00:00Z',
          reason: 'not_published_yet',
        },
        { start: '2026-12-24T17:00:00Z', end: '2026-12-24T17:02:00Z' },
      ],
      sources: [
        { native_minutes: 60, segment: 0 },
        { native_minutes: 5, segment: 1 },
      ],
    });
    expect(startsOf(result?.rows)).toEqual([
      ...steps('2026-12-22T05:00Z', '2026-12-23T05:00Z', 60),
      ...steps('2026-12-24T05:00Z', '2026-12-24T17:00Z', 5),
    ]);
    // Each price names its instant, whichever reply it came from.
    expect(result?.rows?.map(({ price }) => price)).toEqual(
      startsOf(result?.rows).map((start) => priceAt(utc(start))),
    );
  });
});

/* ── The clock ──────────────────────────────────────────────────────── */

describe('MISO’s clock, five hours behind UTC all year', () => {
  /** 12:02 on MISO's clock, when it is 13:02 in New York and Michigan, and 12:02 in Minneapolis. */
  const SUMMER = '2026-07-15T17:02Z';
  const POSTED_THEN: Posted = {
    dayAhead: '2026-07-15',
    final: '2026-07-08',
    preliminary: '2026-07-13',
  };

  it('starts a summer day an hour after New York does', async () => {
    const site = misoSite({}, POSTED_THEN);
    const grid = openGrid(SUMMER, {
      'docs.misoenergy.org': site,
      'public-api.misoenergy.org': site,
      [HOSTS.nyiso]: nyisoSite(SUMMER),
    });
    const { results } = dataOf<Prices>(
      await grid.run(getPricesTool, {
        locations: ['MICHIGAN.HUB', 'MINN.HUB', 'Zone J'],
        market_type: 'day_ahead',
        start: '2026-07-01',
        end: '2026-07-01',
      }),
    );
    const [, minnesota, newYork] = results;
    expect(minnesota?.window).toEqual({
      start: '2026-07-01T05:00:00Z',
      end: '2026-07-02T05:00:00Z',
    });
    expect(newYork?.window).toEqual({ start: '2026-07-01T04:00:00Z', end: '2026-07-02T04:00:00Z' });
    expect(startsOf(minnesota?.rows)).toEqual(steps('2026-07-01T05:00Z', '2026-07-02T05:00Z', 60));
    // UTC and local time tell one instant, and the offset is that of winter.
    expect(minnesota?.rows?.map(({ interval_start_local }) => interval_start_local)).toEqual(
      Array.from(
        { length: 24 },
        (_, hour) => `2026-07-01T${String(hour).padStart(2, '0')}:00:00-05:00`,
      ),
    );
    expect(newYork?.rows?.[0]?.interval_start_local).toBe('2026-07-01T00:00:00-04:00');
    expect(minnesota?.rows?.[13]?.price).toBe(
      priceAt(utc('2026-07-01T18:00Z'), 'MINN.HUB', 'day_ahead'),
    );
  });

  it('dates the newest interval of a summer afternoon', async () => {
    const { results } = dataOf<Prices>(
      await openMidwest(SUMMER, {}, POSTED_THEN).run(getPricesTool, {
        locations: ['MINN.HUB'],
        market_type: 'real_time',
      }),
    );
    expect(results[0]?.rows).toMatchObject([
      {
        interval_start: '2026-07-15T16:55:00Z',
        interval_start_local: '2026-07-15T11:55:00-05:00',
        price: priceAt(utc('2026-07-15T16:55Z')),
      },
    ]);
  });

  it('is what a time without an offset is read on', async () => {
    const { results } = dataOf<Prices>(
      await openMidwest(SUMMER, {}, POSTED_THEN).run(getPricesTool, {
        locations: ['MINN.HUB'],
        market_type: 'real_time',
        start: '2026-07-06T14:00',
        end: '2026-07-06T16:00',
      }),
    );
    expect(startsOf(results[0]?.rows)).toEqual(['2026-07-06T19:00Z', '2026-07-06T20:00Z']);
  });

  it.each([
    ['2026-03-08', 'spring'],
    ['2026-11-01', 'autumn'],
  ])('gives %s, when other clocks change in %s, 24 hours', async (date) => {
    const { results } = dataOf<Prices>(
      await openMidwest(NOON).run(getPricesTool, {
        locations: ['MINN.HUB'],
        start: date,
        end: date,
      }),
    );
    for (const { outcome, rows, rows_total } of results) {
      expect([outcome, rows_total]).toEqual(['ok', 24]);
      expect(startsOf(rows)[0]).toBe(`${date}T05:00Z`);
      expect(new Set(rows?.map((row) => row.interval_start_local.slice(-6)))).toEqual(
        new Set(['-05:00']),
      );
    }
  });
});

/* ── From a place to its rows ───────────────────────────────────────── */

describe('a city in MISO', () => {
  const HUBS = [
    'ARKANSAS.HUB',
    'ILLINOIS.HUB',
    'INDIANA.HUB',
    'LOUISIANA.HUB',
    'MICHIGAN.HUB',
    'MINN.HUB',
    'MS.HUB',
    'TEXAS.HUB',
  ];

  it.each([
    // The state's own hub, chosen from what the first call offers.
    ['Minneapolis', 'MINN.HUB', '2.96'],
    ['Little Rock', 'ARKANSAS.HUB', '17.51'],
    ['Little Rock, AR', 'ARKANSAS.HUB', '17.51'],
    ['New Orleans', 'LOUISIANA.HUB', '15.78'],
  ])('is offered the hubs for %s, and %s has its rows', async (place, hub, price) => {
    const grid = openMidwest(EARLY, SAVED);
    const { results } = dataOf<Prices>(await grid.run(getPricesTool, { locations: [place] }));
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ requested: place, outcome: 'ambiguous' });
    expect(results[0]?.candidates?.map(({ id }) => id)).toEqual([
      hub,
      ...HUBS.filter((id) => id !== hub),
    ]);
    expect(results[0]?.guidance).toContain(
      'Call again with the id of one candidate in place of this text.',
    );
    // Nothing was read for a name that isn't clear.
    expect(grid.asked()).toEqual([]);

    const chosen = results[0]?.candidates?.find(({ id }) => id === hub)?.id;
    const { results: read } = dataOf<Prices>(
      await grid.run(getPricesTool, { locations: [chosen], market_type: 'real_time' }),
    );
    expect(read).toMatchObject([
      {
        outcome: 'ok',
        location: { id: hub, market: 'MISO' },
        rows: [{ interval_start: '2026-12-24T06:05:00Z', price: Number(price) }],
      },
    ]);
  });
});

/* ── Spikes ─────────────────────────────────────────────────────────── */

interface Spikes {
  markets: {
    events?: {
      context?: Record<string, unknown>[];
      context_region?: string;
      end: string;
      minutes: number;
      peak: Record<string, unknown>;
      prices_at_peak: { congestion?: number; location_id: string; price: number }[];
      start: string;
    }[];
    events_total?: number;
    market?: string;
    outcome: string;
    requested: { location?: { id: string }; text: string }[];
    scanned?: { locations: { id: string; minutes_covered: number }[]; minutes_covered: number };
  }[];
  notice?: string;
}

describe('MISO’s spikes', () => {
  const hours = [{ key: 'MISO', start: '2026-12-22T05:00Z', end: '2026-12-23T05:00Z' }];
  const site = misoSite({
    ...SAVED,
    '20261222_rt_lmp_prelim.csv': sentFixture('miso-realtime-20261222.csv'),
  });

  it('on a day gone by are found by the hour, for a city’s name as for the market’s', async () => {
    const grid = openGrid(NOON, {
      'docs.misoenergy.org': site,
      'public-api.misoenergy.org': site,
      [HOSTS.eiaFiles]: eiaHost({ BALANCE_2026_Jul_Dec: balanceFile(hours) }),
    });
    const { markets, notice } = dataOf<Spikes>(
      await grid.run(findPriceSpikesTool, {
        where: ['Minneapolis', 'MISO', 'Little Rock'],
        start: '2026-12-22',
        end: '2026-12-22',
        threshold: 30,
      }),
    );
    // One market, scanned once.
    expect(markets).toHaveLength(1);
    const [market] = markets;
    expect(market).toMatchObject({ market: 'MISO', outcome: 'ok', events_total: 1 });
    expect(market?.requested.map(({ text }) => text)).toEqual([
      'Minneapolis',
      'MISO',
      'Little Rock',
    ]);
    // `HE 15` is the one hour of the report with a hub over 30, while Minnesota's was held down.
    expect(market?.events).toMatchObject([
      {
        start: '2026-12-22T19:00:00Z',
        end: '2026-12-22T20:00:00Z',
        minutes: 60,
        peak: {
          location_id: 'ILLINOIS.HUB',
          interval_start: '2026-12-22T19:00:00Z',
          interval_start_local: '2026-12-22T14:00:00-05:00',
          price: 38.52,
          congestion: 3.02,
          loss: -1.25,
        },
        prices_at_peak: [
          { location_id: 'ILLINOIS.HUB', price: 38.52 },
          { location_id: 'MINN.HUB', price: 5.37, congestion: -30.02 },
        ],
        context_region: 'MISO',
        context: [
          {
            interval_start: '2026-12-22T18:00:00Z',
            demand_mw: eiaDemand(utc('2026-12-22T18:00Z')),
          },
          {
            interval_start: '2026-12-22T19:00:00Z',
            demand_mw: eiaDemand(utc('2026-12-22T19:00Z')),
          },
        ],
      },
    ]);
    expect(notice).toContain('MISO publishes no energy component');
  });

  it('today are found by five minutes, at every hub', async () => {
    const ask = { where: ['MISO'], start: '2026-12-24', include_context: false };
    const high = dataOf<Spikes>(
      await openMidwest(EARLY, SAVED).run(findPriceSpikesTool, { ...ask, threshold: 19.5 }),
    ).markets[0];
    // Arkansas's labels 00:05, 00:10, and 00:15 have 19.82, 20.71, and 19.54. No other hub reaches it.
    expect(high).toMatchObject({
      events_total: 1,
      events: [
        {
          start: '2026-12-24T05:00:00Z',
          end: '2026-12-24T05:15:00Z',
          minutes: 15,
          peak: {
            location_id: 'ARKANSAS.HUB',
            interval_start: '2026-12-24T05:05:00Z',
            interval_start_local: '2026-12-24T00:05:00-05:00',
            price: 20.71,
          },
        },
      ],
    });
    expect(
      high?.events?.[0]?.prices_at_peak.map(({ location_id }) => location_id).toSorted(),
    ).toEqual([...new Set(ROLLING.data.map(([, node]) => node))].toSorted());
    expect(high?.scanned).toMatchObject({ minutes_covered: 65 });

    const low = dataOf<Spikes>(
      await openMidwest(EARLY, SAVED).run(findPriceSpikesTool, {
        ...ask,
        direction: 'low',
        threshold: 2.48,
      }),
    ).markets[0];
    // The label is 01:00.
    expect(low?.events).toMatchObject([
      {
        minutes: 5,
        peak: { location_id: 'MINN.HUB', interval_start: '2026-12-24T05:55:00Z', price: 2.47 },
      },
    ]);
  });
});
