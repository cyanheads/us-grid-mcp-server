/**
 * @fileoverview MISO's prices through the price tool and the spike tool: a hub in both markets over a
 * settled day, today by five minutes, the clock that never changes for daylight saving, and the way
 * from a city's name to the rows of a hub. Made-up reports name their own instants, and MISO's own
 * replies, saved in December 2026, show what the numbers look like.
 * @module tests/mcp-server/tools/definitions/miso
 */

import { describe, expect, it, vi } from 'vitest';
import { findPriceSpikesTool } from '@/mcp-server/tools/definitions/find-price-spikes.tool.js';
import { getPricesTool } from '@/mcp-server/tools/definitions/get-prices.tool.js';
import { getGridService } from '@/services/grid/grid-service.js';
import { restoreClockAfterEach, utc, withoutZeroSeconds } from '../../../helpers/clock.js';
import { fixtureBytes } from '../../../helpers/fixtures.js';
import { steps } from '../../../helpers/market.js';
import {
  type Answers,
  dailyName,
  demandAt,
  FIVE_MIN,
  HOUR,
  instants,
  labelsUntil,
  misoSite,
  POSTED,
  type Posted,
  type PriceOf,
  priceAt,
  reportFile,
  sent,
  sentFixture,
  tuples,
} from '../../../helpers/miso.js';
import { checkedData, flatOasis, nyisoSite, oasisHost } from '../../../helpers/tool-sites.js';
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
    days?: {
      date: string;
      mean_spread?: number;
      minutes_covered: number;
      minutes_in_day: number;
      spread_minutes?: number;
    }[];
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

const openMidwest = (at: string, answers?: Answers, posted?: Posted) => {
  const site = misoSite(answers, posted);
  return openGrid(at, { 'docs.misoenergy.org': site, 'public-api.misoenergy.org': site });
};

const startsOf = (rows: readonly Row[] = []): string[] =>
  rows.map(({ interval_start }) => withoutZeroSeconds(interval_start));

/* ── A settled day ──────────────────────────────────────────────────── */

describe('a hub over a settled day', () => {
  // Final prices were out up to the 18th.
  const ASK = { locations: ['MINN.HUB'], start: '2026-12-17', end: '2026-12-17' };
  const DAY = ['2026-12-17T05:00Z', '2026-12-18T05:00Z'] as const;

  it('has every hour of both markets, with congestion and loss, from the final reports', async () => {
    const { results } = checkedData<Prices>(await openMidwest(NOON).run(getPricesTool, ASK));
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
    const { notice, results } = checkedData<Prices>(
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
    const { results } = checkedData<Prices>(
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
    const { results } = checkedData<Prices>(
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
    const { results } = checkedData<Prices>(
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
    const { results } = checkedData<Prices>(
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

  it('is compared with day ahead by five minutes, and the days before it by the hour', async () => {
    const { results } = checkedData<Prices>(
      await openMidwest(NOON).run(getPricesTool, {
        locations: ['MINN.HUB'],
        start: '2026-12-22',
        end: '2026-12-24',
        include_days: true,
      }),
    );
    const [realTime, dayAhead] = results.map(({ days }) => days);
    expect(realTime).toMatchObject([
      // Day ahead is 0.07 above what real time has for the start of the hour.
      {
        date: '2026-12-22',
        minutes_covered: 1440,
        minutes_in_day: 1440,
        mean_spread: -0.07,
        spread_minutes: 1440,
      },
      // Yesterday's report isn't out. Today, prices go up by 0.01 each five minutes, so the mean of
      // an hour is 0.055 above its start.
      {
        date: '2026-12-24',
        minutes_covered: 720,
        minutes_in_day: 1440,
        mean_spread: -0.015,
        spread_minutes: 720,
      },
    ]);
    expect(realTime).toHaveLength(2);
    expect(dayAhead?.map(({ date, minutes_covered }) => [date, minutes_covered])).toEqual([
      ['2026-12-22', 1440],
      ['2026-12-23', 1440],
      ['2026-12-24', 1440],
    ]);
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
    const { results } = checkedData<Prices>(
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

  it('has 24 hours on the day that New York’s goes back, which has 25', async () => {
    const site = misoSite();
    const grid = openGrid(NOON, {
      'docs.misoenergy.org': site,
      'public-api.misoenergy.org': site,
      [HOSTS.nyiso]: nyisoSite(NOON),
    });
    const { results } = checkedData<Prices>(
      await grid.run(getPricesTool, {
        locations: ['MINN.HUB', 'Zone J'],
        start: '2026-11-01',
        end: '2026-11-01',
        include_days: true,
      }),
    );
    expect(results.map(({ days }) => days?.length)).toEqual([1, 1, 1, 1]);
    expect(
      results.flatMap(({ days = [] }) =>
        days.map(({ date, minutes_covered, minutes_in_day, spread_minutes }) => [
          date,
          minutes_covered,
          minutes_in_day,
          spread_minutes,
        ]),
      ),
    ).toEqual([
      ['2026-11-01', 1440, 1440, 1440],
      ['2026-11-01', 1440, 1440, undefined],
      ['2026-11-01', 1500, 1500, 1500],
      ['2026-11-01', 1500, 1500, undefined],
    ]);
  });

  it('dates the newest interval of a summer afternoon', async () => {
    const { results } = checkedData<Prices>(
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
    const { results } = checkedData<Prices>(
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
    const { results } = checkedData<Prices>(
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
    const { results } = checkedData<Prices>(await grid.run(getPricesTool, { locations: [place] }));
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
    const { results: read } = checkedData<Prices>(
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
      peak: { interval_start: string; location_id: string; minutes: number; price: number };
      prices_at_peak: { congestion?: number; location_id: string; price: number }[];
      start: string;
    }[];
    events_total?: number;
    gaps?: { end: string; reason: string; start: string }[];
    guidance?: string;
    market?: string;
    method?: { intervals_kept: number; rule: string; threshold_used?: number };
    most_extreme?: { interval_start: string; minutes: number; price: number };
    outcome: string;
    requested: { location?: { id: string }; text: string }[];
    scanned?: {
      end: string;
      locations: { id: string; minutes_covered: number }[];
      minutes_covered: number;
      minutes_expected: number;
      start: string;
    };
    sources?: { native_minutes: number }[];
  }[];
  next_offset?: number;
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
    const { markets, notice } = checkedData<Spikes>(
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
    const high = checkedData<Spikes>(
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

    const low = checkedData<Spikes>(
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

/* ── Spikes over past days and today ────────────────────────────────── */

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

/** By hub, then by hour: a price of the hour, or two that take turns every five minutes. */
type Dips = Readonly<Record<string, Readonly<Record<string, number | readonly [number, number]>>>>;

/** The lowest hours of a week, and calm prices of 40 to 48 beside them. */
const DIPS: Dips = {
  'MINN.HUB': {
    '12-19T10': 5,
    '12-21T19': 6,
    '12-22T08': 3,
    '12-22T09': 7,
    '12-24T05': [2, 14],
    '12-24T06': [1, 3],
    '12-24T07': [2, 16],
    '12-24T08': [5, 15],
    '12-24T09': [1, 21],
    '12-24T10': [0.5, 23.5],
    '12-24T11': [0, 26],
    // Under way at 12:22, and lower than anything before it.
    '12-24T17': [-5, -5],
  },
  'TEXAS.HUB': { '12-19T11': 4.5, '12-24T06': [30, 10] },
};

/** `isHigh` turns every price around 100, so that the lowest hours become the highest. */
const pricesWith =
  (dips: Dips, isHigh = false): PriceOf =>
  (startMs, hub) => {
    const dip = dips[hub]?.[new Date(startMs).toISOString().slice(5, 13)];
    const calm = 40 + HUBS.indexOf(hub) + (Math.floor(startMs / HOUR) % 24) / 100;
    const usd = typeof dip === 'object' ? dip[(startMs / FIVE_MIN) % 2] : (dip ?? calm);
    return isHigh ? 200 - (usd ?? 0) : (usd ?? 0);
  };

/** MISO's hourly report of each day before 2026-12-24, and that day's prices by five minutes. */
function openWeek(
  now: string,
  priceOf: PriceOf,
  { days = 5, edit = (text: string) => text, others = {} as Answers } = {},
) {
  const newestMs = Math.floor(utc(now) / FIVE_MIN) * FIVE_MIN;
  const reports = instants(utc('2026-12-18'), utc('2026-12-18') + (days + 1) * 24 * HOUR, 24 * HOUR)
    .map((ms) => new Date(ms).toISOString().slice(0, 10))
    .map((date) => {
      const kind = date <= POSTED.final ? 'rt_lmp_final' : 'rt_lmp_prelim';
      return [dailyName(kind, date), sent(reportFile(kind, date, HUBS, priceOf))];
    });
  const rolling = edit(tuples(labelsUntil(newestMs), HUBS, priceOf));
  return openMidwest(now, {
    ...Object.fromEntries(reports),
    Rolling: sent(rolling, 'application/json'),
    ...others,
  });
}

const oneMarket = ({ markets }: Spikes): Spikes['markets'][number] => {
  const [market, ...others] = markets;
  if (!market || others.length > 0) throw new Error(`${markets.length} markets.`);
  return market;
};
const shortOf = ({ events = [] }: Spikes['markets'][number]): string[] =>
  events.map(
    ({ end, minutes, peak, start }) =>
      `${start.slice(5, 16)}..${end.slice(5, 16)}, ${minutes} min, ${peak.price} for ${peak.minutes} at ${peak.location_id} ${peak.interval_start.slice(11, 16)}`,
  );

const BY_HOUR_NOTICE =
  'MISO has hourly and 5-minute prices in this window, so they were ranked by clock hour. Only whole hours count, and an hour still running is left out. For current prices, call usgrid_get_prices.';
const BY_LENGTH_NOTICE =
  'MISO has hourly and 5-minute prices in this window, and the threshold was held against each as it is. A price past it for only part of an hour can be missing where prices are hourly.';

describe('MISO’s spikes over past days and today', () => {
  /** 12:22 on MISO's clock. */
  const NOW = '2026-12-24T17:22Z';
  const ASK = { where: ['MISO'], include_context: false, limit: 20 };

  it.each([
    ['low', 13, [2, 3, 4.5, 6]],
    ['high', 187, [198, 197, 195.5, 194]],
  ] as const)(
    'are ranked by clock hour for %s, so that five minutes of today are no match for an hour of last week',
    async (direction, line, peaks) => {
      const grid = openWeek(NOW, pricesWith(DIPS, direction === 'high'));
      const found = checkedData<Spikes>(await grid.run(findPriceSpikesTool, { ...ASK, direction }));
      const market = oneMarket(found);
      const [today, tuesday, saturday, monday] = peaks;
      expect(shortOf(market)).toEqual([
        `12-24T05:00..12-24T12:00, 420 min, ${today} for 60 at MINN.HUB 06:00`,
        `12-22T08:00..12-22T10:00, 120 min, ${tuesday} for 60 at MINN.HUB 08:00`,
        `12-19T10:00..12-19T12:00, 120 min, ${saturday} for 60 at TEXAS.HUB 11:00`,
        `12-21T19:00..12-21T20:00, 60 min, ${monday} for 60 at MINN.HUB 19:00`,
      ]);
      expect(market.method).toEqual({
        rule: `Averaged each location's prices to clock hours, and left out hours without all of their prices. Took the ${direction === 'low' ? 'lowest' : 'highest'} price among the scanned locations in each hour, and kept the 1% of hours where it was most extreme, at least 12, with ties. Intervals less than an hour apart are one event.`,
        threshold_used: line,
        intervals_kept: 12,
      });
      expect(market.most_extreme).toMatchObject({
        price: today,
        minutes: 60,
        interval_start: '2026-12-24T06:00:00Z',
      });
      // Both hubs' own means of that hour, and the calm ones between them.
      const atPeak = market.events?.[0]?.prices_at_peak ?? [];
      expect(atPeak).toHaveLength(8);
      expect(atPeak.slice(0, 2).map(({ location_id, price }) => [location_id, price])).toEqual([
        ['MINN.HUB', direction === 'low' ? 2 : 198],
        ['TEXAS.HUB', direction === 'low' ? 20 : 180],
      ]);
      // Six days, and 12 of today's 12 hours and 22 minutes.
      expect(market).toMatchObject({
        outcome: 'ok',
        gaps: [
          {
            start: '2026-12-24T17:20:00Z',
            end: NOW.replaceAll('Z', ':00Z'),
            reason: 'not_published_yet',
          },
        ],
        scanned: { minutes_covered: 9_360, minutes_expected: 9_382 },
      });
      expect(new Set(market.scanned?.locations.map((one) => one.minutes_covered))).toEqual(
        new Set([9_360]),
      );
      expect(new Set(market.sources?.map(({ native_minutes }) => native_minutes))).toEqual(
        new Set([60, 5]),
      );
      expect(found.notice).toContain(BY_HOUR_NOTICE);
      expect(found.notice).not.toContain('threshold');
    },
  );

  it('are held against a threshold as they are, with the length of each peak', async () => {
    const found = checkedData<Spikes>(
      await openWeek(NOW, pricesWith(DIPS)).run(findPriceSpikesTool, {
        ...ASK,
        direction: 'low',
        threshold: 3,
      }),
    );
    const market = oneMarket(found);
    // Every second price of six hours of today is at most 3, all of those from 06:00 to 07:00, and
    // none from 08:00 to 09:00.
    expect(shortOf(market)).toEqual([
      '12-24T17:00..12-24T17:20, 20 min, -5 for 5 at MINN.HUB 17:00',
      '12-24T09:00..12-24T11:55, 90 min, 0 for 5 at MINN.HUB 11:00',
      '12-24T05:00..12-24T07:55, 120 min, 1 for 5 at MINN.HUB 06:00',
      '12-22T08:00..12-22T09:00, 60 min, 3 for 60 at MINN.HUB 08:00',
    ]);
    expect(market.most_extreme).toMatchObject({ price: -5, minutes: 5 });
    expect(market.method?.rule).toBe(
      'Took the lowest price among the scanned locations in each interval, and kept the intervals where it was at or below the threshold. Intervals less than an hour apart are one event.',
    );
    expect(market.scanned).toMatchObject({ minutes_covered: 9_380 });
    expect(found.notice).toContain(BY_LENGTH_NOTICE);
    expect(found.notice).not.toContain('clock hour');
  });

  it.each([
    ['today alone', { start: '2026-12-24' }],
    ['days gone by', { start: '2026-12-18', end: '2026-12-23' }],
    ['day-ahead prices', { start: '2026-12-22', market_type: 'day_ahead' }],
  ])('are ranked as they are for %s, where every price has one length', async (_, window) => {
    const grid = openWeek(NOW, pricesWith(DIPS));
    for (const threshold of [{}, { threshold: 60, direction: 'low' }]) {
      const found = checkedData<Spikes>(
        await grid.run(findPriceSpikesTool, { ...ASK, ...window, ...threshold }),
      );
      expect(oneMarket(found).method?.rule).toContain(
        'price among the scanned locations in each interval',
      );
      expect(found.notice).not.toContain('prices in this window');
    }
  });

  it('leave a hub out of an hour in which it lacks one price, and no gap for the hour', async () => {
    const grid = openWeek(NOW, pricesWith(DIPS), {
      edit: (text) => text.replace(/\["2026-12-24T01:25:00","MINN\.HUB"[^\]]*\],/, ''),
    });
    const market = oneMarket(
      checkedData<Spikes>(await grid.run(findPriceSpikesTool, { ...ASK, direction: 'low' })),
    );
    const today = market.events?.find(({ start }) => start.startsWith('2026-12-24T05'));
    // Minnesota's 2 for the hour from 06:00 is gone, and its 8 for the hour before leads.
    expect(today?.peak).toMatchObject({ price: 8, interval_start: '2026-12-24T05:00:00Z' });
    expect(market.scanned?.locations.map(({ minutes_covered }) => minutes_covered)).toEqual([
      9_360, 9_360, 9_360, 9_360, 9_360, 9_300, 9_360, 9_360,
    ]);
    expect(market.scanned?.minutes_covered).toBe(9_360);
    expect(market.gaps).toMatchObject([{ reason: 'not_published_yet' }]);
    expect(market.outcome).toBe('ok');
  });

  it('have the gap of a price that every hub lacks, and not its hour', async () => {
    const grid = openWeek(NOW, pricesWith(DIPS), {
      edit: (text) => text.replace(/\["2026-12-24T01:25:00"[^\]]*\],/g, ''),
    });
    const market = oneMarket(
      checkedData<Spikes>(await grid.run(findPriceSpikesTool, { ...ASK, direction: 'low' })),
    );
    expect(market).toMatchObject({
      outcome: 'partial',
      gaps: [
        {
          start: '2026-12-24T06:20:00Z',
          end: '2026-12-24T06:25:00Z',
          reason: 'missing_upstream',
        },
        { reason: 'not_published_yet' },
      ],
      scanned: { minutes_covered: 9_300 },
    });
  });

  it('before the first hour of the day is over still lack a day that isn’t out', async () => {
    // 00:22 on MISO's clock. The report of the 23rd comes in the morning.
    const grid = openWeek('2026-12-24T05:22Z', pricesWith(DIPS), { days: 4 });
    const [byHour, byLength] = [
      checkedData<Spikes>(await grid.run(findPriceSpikesTool, { ...ASK, direction: 'low' })),
      checkedData<Spikes>(
        await grid.run(findPriceSpikesTool, { ...ASK, direction: 'low', threshold: 3 }),
      ),
    ];
    for (const found of [byHour, byLength]) {
      expect(oneMarket(found)).toMatchObject({
        outcome: 'partial',
        guidance: expect.stringContaining('MISO has not published 2026-12-23T05:00:00Z'),
        gaps: [
          { start: '2026-12-23T05:00:00Z', end: '2026-12-24T05:00:00Z' },
          { start: '2026-12-24T05:20:00Z', end: '2026-12-24T05:22:00Z' },
        ],
      });
    }
    expect(oneMarket(byHour).scanned).toMatchObject({ minutes_covered: 7_200 });
    expect(oneMarket(byLength).scanned).toMatchObject({ minutes_covered: 7_220 });
    expect(byHour.notice).toContain(BY_HOUR_NOTICE);
  });

  it('say nothing of two lengths when today’s prices could not be read', async () => {
    const grid = openWeek(NOW, pricesWith(DIPS), {
      others: { Rolling: () => new Response('', { status: 500 }) },
    });
    const found = checkedData<Spikes>(
      await grid.run(findPriceSpikesTool, { ...ASK, direction: 'low' }),
    );
    expect(oneMarket(found)).toMatchObject({
      outcome: 'partial',
      gaps: [{ start: '2026-12-24T05:00:00Z', reason: 'upstream_unavailable' }],
      method: { rule: expect.stringContaining('in each interval') },
    });
    expect(found.notice).not.toContain('5-minute');
  });

  it.each([
    ['low', undefined, 62],
    ['high', undefined, 62],
    ['low', undefined, 144],
    ['high', undefined, 144],
    ['low', 13, 144],
  ] as const)(
    'are the same read in two parts as read whole, for %s, a threshold of %s, and a first part of %i hours',
    async (direction, threshold, firstHours) => {
      const grid = openWeek(NOW, pricesWith(DIPS, direction === 'high'));
      const ask = { ...ASK, direction, ...(threshold !== undefined && { threshold }) };
      const whole = oneMarket(checkedData<Spikes>(await grid.run(findPriceSpikesTool, ask)));

      const miso = getGridService().operators.get('MISO');
      if (!miso) throw new Error('No module for MISO.');
      const read = miso.prices;
      // MISO's module sets a day of five minutes aside. After 144 hours, only today is left.
      const spy = vi
        .spyOn(miso, 'prices')
        .mockImplementationOnce((points, type, window, call) =>
          read(points, type, window, { ...call, rowsPerSeries: firstHours + 288 }),
        );
      const parts = oneMarket(checkedData<Spikes>(await grid.run(findPriceSpikesTool, ask)));
      expect(spy.mock.calls.map(([, , window]) => window)).toEqual([
        { kind: 'range', startMs: utc('2026-12-18T05:00Z'), endMs: utc(NOW) },
        {
          kind: 'range',
          startMs: utc('2026-12-18T05:00Z') + firstHours * HOUR,
          endMs: utc(NOW),
        },
      ]);
      const { sources: _parts, ...fromParts } = parts;
      const { sources: _whole, ...fromWhole } = whole;
      expect(fromParts).toEqual(fromWhole);
      expect(whole.events?.length).toBeGreaterThan(2);
    },
  );

  it('have the conditions of the averaged hour, and of the one before', async () => {
    const market = oneMarket(
      checkedData<Spikes>(
        await openWeek(NOW, pricesWith(DIPS)).run(findPriceSpikesTool, {
          where: ['MISO'],
          direction: 'low',
          limit: 1,
        }),
      ),
    );
    const [event] = market.events ?? [];
    expect(event?.context_region).toBe('MISO');
    // The means of twelve intervals, each one MW above the last.
    const meanFrom = (start: string) => demandAt(utc(start)) + 5.5;
    expect(event?.context).toMatchObject([
      { interval_start: '2026-12-24T05:00:00Z', demand_mw: meanFrom('2026-12-24T05:00Z') },
      { interval_start: '2026-12-24T06:00:00Z', demand_mw: meanFrom('2026-12-24T06:00Z') },
    ]);
  });

  it('keep the events of a page past the first when the dates in scanned are sent', async () => {
    const grid = openWeek(NOW, pricesWith(DIPS));
    const ask = { where: ['MISO'], direction: 'low', include_context: false, limit: 3 };
    const first = checkedData<Spikes>(await grid.run(findPriceSpikesTool, ask));
    const { end, start } = oneMarket(first).scanned ?? {};
    const page = (offset: number) => grid.run(findPriceSpikesTool, { ...ask, start, end, offset });
    expect(first.next_offset).toBe(3);
    const second = checkedData<Spikes>(await page(3));
    expect(shortOf(oneMarket(second))).toEqual([
      '12-21T19:00..12-21T20:00, 60 min, 6 for 60 at MINN.HUB 19:00',
    ]);
    const past = checkedData<Spikes>(await page(4));
    expect(oneMarket(past)).toMatchObject({ outcome: 'ok', events: [], events_total: 4 });
    expect(past.notice).toContain('There are no events at offset 4: the longest list has 4.');
    expect(past.notice).toContain(BY_HOUR_NOTICE);
  });

  it('say of a hub what whole hours it has', async () => {
    const run = async (answers: Parameters<typeof openWeek>[2], ask: object) =>
      checkedData<Spikes>(
        await openWeek(NOW, pricesWith(DIPS), answers).run(findPriceSpikesTool, {
          ...ASK,
          only_named: true,
          where: ['MINN.HUB', 'TEXAS.HUB'],
          ...ask,
        }),
      );
    // Minnesota's prices from 11:00 to 12:20 on MISO's clock are there but for one.
    const holed = await run(
      { edit: (text) => text.replace(/\["2026-12-24T11:25:00","MINN\.HUB"[^\]]*\],/, '') },
      { direction: 'low' },
    );
    expect(holed.notice).toContain(
      'MINN.HUB has whole hours of prices for 9300 of the 9360 minutes scanned, so an event there can be missing.',
    );
    // It isn't in yesterday's report, and has only the first quarter of an hour of today.
    const yesterday = dailyName('rt_lmp_prelim', '2026-12-23');
    const others = HUBS.filter((hub) => hub !== 'MINN.HUB');
    const brief = {
      edit: (text: string) =>
        text.replace(/\["2026-12-24T(?!00:(?:05|10|15))[^"]*","MINN\.HUB"[^\]]*\],/g, ''),
      others: {
        [yesterday]: sent(reportFile('rt_lmp_prelim', '2026-12-23', others, pricesWith(DIPS))),
      },
    };
    const byHour = await run(brief, { start: '2026-12-23' });
    expect(byHour.notice).toContain('MINN.HUB has no whole hour of prices in this window.');
    const byLength = await run(brief, { start: '2026-12-23', threshold: 60 });
    expect(byLength.notice).toContain('MINN.HUB has prices for 15 of the 2180 minutes scanned');
    expect(byLength.notice).not.toContain('no price');
  });

  it('stand beside markets of one length, each with its own rule and with what is true of it', async () => {
    const grid = openWeek(NOW, pricesWith(DIPS));
    grid.sites[HOSTS.nyiso] = nyisoSite(NOW);
    grid.sites[HOSTS.caisoOasis] = oasisHost((ask) => flatOasis(ask, NOW));
    const where = [
      'MINN.HUB',
      'Con Edison',
      'Seattle',
      'Minnesota hub',
      'minn.hub',
      'Zone J',
      'SP15',
      'Atlanta, GA',
      'Zone K',
      'MISO:TEXAS.HUB',
      'NP15',
      'Houston',
    ];
    const ask = { where, direction: 'low', include_context: false, limit: 50 } as const;
    const named = checkedData<Spikes & { deferred?: string[] }>(
      await grid.run(findPriceSpikesTool, {
        ...ASK,
        ...ask,
        start: '2026-12-22',
        only_named: true,
      }),
    );
    const seen = ({ markets }: Spikes) =>
      markets.map(({ market, method, scanned }) => [
        market,
        scanned?.locations.length,
        method?.rule.split(' ')[0],
      ]);
    expect(seen(named)).toEqual([
      ['MISO', 2, 'Averaged'],
      ['NYISO', 4, 'Took'],
      ['CAISO', 1, 'Took'],
      ['CAISO', 2, 'Took'],
      [undefined, undefined, undefined],
    ]);
    // Twelve texts, of which two are one but for their case.
    expect(named.deferred).toEqual(['Houston']);
    expect(named.markets[0]?.requested.map(({ text }) => text)).toEqual([
      'MINN.HUB',
      'Minnesota hub',
      'MISO:TEXAS.HUB',
    ]);
    expect(named.markets[0]?.events?.[0]?.peak).toMatchObject({ price: 2, minutes: 60 });
    expect(named.notice).toContain(`${BY_HOUR_NOTICE} "Con Edison" stands for 3 hubs or zones`);
    expect(named.notice).not.toContain('a scan covers all of');

    const all = checkedData<Spikes>(
      await grid.run(findPriceSpikesTool, { ...ASK, ...ask, start: '2026-12-22', threshold: 3 }),
    );
    expect(seen(all)).toEqual([
      ['MISO', 8, 'Took'],
      ['NYISO', 11, 'Took'],
      ['CAISO', 1, 'Took'],
      ['CAISO', 7, 'Took'],
      [undefined, undefined, undefined],
    ]);
    expect(all.notice).toContain(
      'where named MINN.HUB and TEXAS.HUB, and a scan covers all of MISO',
    );
    expect(all.notice).toContain(BY_LENGTH_NOTICE);
    expect(all.notice).not.toContain('stands for');
  });
});
