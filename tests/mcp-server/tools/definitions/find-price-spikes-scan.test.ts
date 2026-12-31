/**
 * @fileoverview The spike tool's scan from arguments to both sides of its result, over NYISO's zone
 * files and OASIS: what is read, which events come out, what stands beside them, and what is said
 * when a scan finds nothing, stops early, or loses a day.
 * @module tests/mcp-server/tools/definitions/find-price-spikes-scan
 */

import { describe, expect, it, vi } from 'vitest';
import { findPriceSpikesTool } from '@/mcp-server/tools/definitions/find-price-spikes.tool.js';
import { getGridService } from '@/services/grid/grid-service.js';
import { restoreClockAfterEach, utc } from '../../../helpers/clock.js';
import { dateAfter, dayStart } from '../../../helpers/local-time.js';
import { after, isoMinute, type Site } from '../../../helpers/market.js';
import {
  type Answer,
  archiveOf,
  datesFrom,
  dayOf,
  endsIn,
  LOAD_ZONES,
  POINTS,
  sent,
  siteWith,
} from '../../../helpers/nyiso.js';
import { nyisoDays, priceFile, type Spikes } from '../../../helpers/nyiso-days.js';
import { series } from '../../../helpers/series.js';
import type { Surfaces } from '../../../helpers/surfaces.js';
import { checkedData, flatOasis, oasisHost } from '../../../helpers/tool-sites.js';
import { status } from '../../../helpers/upstream.js';
import {
  balanceFile,
  eiaHost,
  HOSTS,
  openGrid,
  withFilledDemand,
} from '../../../helpers/whole-grid.js';
import { buildZip } from '../../../helpers/zip.js';

restoreClockAfterEach();

/** 17:15 on a Wednesday in New York. */
const NOW = '2026-12-23T22:15Z';
const FIVE_MIN = 300_000;

const newYork = (spikes: Spikes, others?: Record<string, Answer>): Site =>
  nyisoDays(NOW, spikes, others);

const filesOf = (asked: readonly string[], kind: string): string[] =>
  asked.flatMap((text) => (text.endsWith(`${kind}.csv`) ? (text.split('/').at(-1) ?? []) : []));

/* ── Results ────────────────────────────────────────────────────────── */

interface Peak {
  interval_start: string;
  location_id: string;
  minutes: number;
  price: number;
}
interface Event {
  context?: Record<string, unknown>[];
  context_region?: string;
  end: string;
  minutes: number;
  peak: Peak;
  prices_at_peak: { location_id: string; price: number; requested?: boolean }[];
  start: string;
}
interface Market {
  events?: Event[];
  events_total?: number;
  gaps?: { end: string; reason: string; start: string }[];
  guidance?: string;
  method?: { intervals_kept: number; rule: string; threshold_used?: number };
  most_extreme?: Peak;
  next_start?: string;
  outcome: string;
  requested: { location?: { id: string }; text: string }[];
  scanned?: {
    locations: { id: string; minutes_covered: number }[];
    minutes_covered: number;
    minutes_expected: number;
  };
}

/** The one market of a result, which must also be in its text. */
function marketOf({ structured, text }: Surfaces): Market {
  const { markets } = structured as { markets: Market[] };
  const [market, ...others] = markets;
  if (!market || others.length > 0) throw new Error(`${markets.length} markets.`);
  for (const line of [market.outcome, market.guidance, market.next_start]) {
    if (line) expect(text.replaceAll('\\', '')).toContain(line);
  }
  return market;
}
const shortOf = ({ events = [] }: Market): string[] =>
  events.map(
    ({ end, minutes, peak, start }) =>
      `${start.slice(0, 16)}..${end.slice(0, 16)}, ${minutes} min, ${peak.price} at ${peak.location_id} ${peak.interval_start.slice(11, 16)}`,
  );

/** Three days in December with nothing unusual but these. */
const WINDOW = { start: '2026-12-10', end: '2026-12-12' };
const SPIKES: Spikes = {
  // An event of three intervals in New York City, the last after 50 calmer minutes.
  '2026-12-10T14:00Z': { 'N.Y.C.': 250, LONGIL: 240 },
  '2026-12-10T14:05Z': { 'N.Y.C.': 260, LONGIL: 900, WEST: -40 },
  '2026-12-10T15:00Z': { NORTH: 210 },
  // One an hour later, to the minute, which is an event of its own.
  '2026-12-10T16:05Z': { NORTH: 205 },
  '2026-12-12T03:30Z': { CAPITL: 400 },
  // Short of 200 by a cent.
  '2026-12-11T09:00Z': { WEST: 199.99 },
};

describe('a scan with a threshold', () => {
  const ASK = { where: ['NYISO'], ...WINDOW, threshold: 200 };

  it('has each event with its peak, its length, and every zone at that moment', async () => {
    const grid = openGrid(NOW, { [HOSTS.nyiso]: newYork(SPIKES) });
    const market = marketOf(await grid.run(findPriceSpikesTool, ASK));
    expect(market.outcome).toBe('ok');
    expect(shortOf(market)).toEqual([
      '2026-12-10T14:00..2026-12-10T15:05, 15 min, 900 at LONGIL 14:05',
      '2026-12-12T03:30..2026-12-12T03:35, 5 min, 400 at CAPITL 03:30',
      '2026-12-10T16:05..2026-12-10T16:10, 5 min, 205 at NYISO:NORTH 16:05',
    ]);
    expect(market.method).toMatchObject({ intervals_kept: 5, threshold_used: 200 });
    // All eleven zones, the calm ones at their usual price, down to the one below zero.
    const [first] = market.events ?? [];
    expect(first?.prices_at_peak.map(({ location_id, price }) => [location_id, price])).toEqual([
      ['LONGIL', 900],
      ['N.Y.C.', 260],
      ['NYISO:NORTH', 39],
      ['MILLWD', 37],
      ['MHK VL', 36],
      ['HUD VL', 34],
      ['GENESE', 33],
      ['DUNWOD', 32],
      ['CENTRL', 31],
      ['CAPITL', 30],
      ['NYISO:WEST', -40],
    ]);
    expect(market.scanned).toMatchObject({ minutes_covered: 4_320, minutes_expected: 4_320 });
    expect(market.scanned?.locations).toHaveLength(11);
  });

  it("shows demand and fuels in the peak's hour and the one before", async () => {
    const grid = openGrid(NOW, { [HOSTS.nyiso]: newYork(SPIKES) });
    const [first] = marketOf(await grid.run(findPriceSpikesTool, ASK)).events ?? [];
    expect(first?.context_region).toBe('NYIS');
    expect(first?.context).toEqual([
      {
        interval_start: '2026-12-10T13:00:00Z',
        interval_start_local: '2026-12-10T08:00:00-05:00',
        outcome: 'ok',
        demand_mw: 14_300,
        day_ahead_forecast_mw: 13_007,
        latest_forecast_mw: 13_007,
        error_mw: 1_293,
        mw: { nuclear: 650, wind: 130 },
      },
      {
        interval_start: '2026-12-10T14:00:00Z',
        interval_start_local: '2026-12-10T09:00:00-05:00',
        outcome: 'ok',
        demand_mw: 15_400,
        day_ahead_forecast_mw: 14_007,
        latest_forecast_mw: 14_007,
        error_mw: 1_393,
        mw: { nuclear: 700, wind: 140 },
      },
    ]);
  });

  it('shows the total that EIA gives an hour whose fuels add up to something else', async () => {
    const grid = openGrid(NOW, { [HOSTS.nyiso]: newYork(SPIKES) });
    const rows = [
      { startMs: utc('2026-12-10T13:00Z'), lengthSec: 3_600, mw: { nuclear: 500 } },
      {
        startMs: utc('2026-12-10T14:00Z'),
        lengthSec: 3_600,
        mw: { nuclear: 510 },
        eiaTotalMw: 9_000.4,
      },
    ];
    vi.spyOn(getGridService().planner, 'generation').mockResolvedValue(
      new Map([['NYIS', series(rows)]]),
    );
    const result = await grid.run(findPriceSpikesTool, { ...ASK, limit: 1 });
    const { markets } = checkedData<{ markets: Market[] }>(result);
    const [before, during] = markets[0]?.events?.[0]?.context ?? [];
    expect(before).toMatchObject({ mw: { nuclear: 500 } });
    expect(before).not.toHaveProperty('eia_total_mw');
    expect(during).toMatchObject({ mw: { nuclear: 510 }, eia_total_mw: 9_000.4 });
    expect(result.text).toMatch(/^\|.* eia\\?_total\\?_mw \|/m);
  });

  it('reads conditions for the events on the page and no others', async () => {
    const grid = openGrid(NOW, { [HOSTS.nyiso]: newYork(SPIKES) });
    const page = await grid.run(findPriceSpikesTool, { ...ASK, limit: 1 });
    expect(shortOf(marketOf(page)).map((text) => text.slice(0, 10))).toEqual(['2026-12-10']);
    expect(marketOf(page).events_total).toBe(3);
    expect(page.structured).toMatchObject({ next_offset: 1, truncated: true, shown: 1, cap: 1 });
    expect(filesOf(grid.asked(), 'rtfuelmix')).toEqual(['20261210rtfuelmix.csv']);

    const next = await grid.run(findPriceSpikesTool, { ...ASK, limit: 1, offset: 1 });
    const [event] = marketOf(next).events ?? [];
    expect(event?.peak.price).toBe(400);
    expect(event?.context?.map(({ demand_mw }) => demand_mw)).toEqual([2_200, 3_300]);
    // 03:30 UTC on 12-12 is still 12-11 in New York. Prices are held from the page before.
    const asked = grid.asked();
    expect(filesOf(asked, 'rtfuelmix')).toEqual(['20261211rtfuelmix.csv']);
    expect(filesOf(asked, 'realtime_zone')).toEqual([]);

    const last = await grid.run(findPriceSpikesTool, { ...ASK, limit: 1, offset: 2 });
    expect(marketOf(last).events?.[0]?.peak.price).toBe(205);
    expect(last.structured.next_offset).toBeUndefined();
    const past = await grid.run(findPriceSpikesTool, { ...ASK, limit: 1, offset: 3 });
    expect(marketOf(past)).toMatchObject({ outcome: 'ok', events: [], events_total: 3 });
    expect(past.structured.notice).toContain('There are no events at offset 3');
  });

  it('reads prices alone when conditions are turned off', async () => {
    const grid = openGrid(NOW, { [HOSTS.nyiso]: newYork(SPIKES) });
    const market = marketOf(
      await grid.run(findPriceSpikesTool, { ...ASK, include_context: false }),
    );
    expect(market.events).toHaveLength(3);
    expect(market.events?.every((event) => !('context' in event))).toBe(true);
    expect(grid.asked().every((asked) => asked.endsWith('realtime_zone.csv'))).toBe(true);
  });

  it('finds the lowest prices, those below zero included', async () => {
    const grid = openGrid(NOW, {
      [HOSTS.nyiso]: newYork({
        '2026-12-10T08:00Z': { WEST: -0.01 },
        '2026-12-10T12:00Z': { WEST: 0, NORTH: 12 },
        '2026-12-11T08:00Z': { NORTH: -75.5, WEST: -20 },
        '2026-12-11T12:00Z': { WEST: 0.01 },
      }),
    });
    const ask = { ...ASK, direction: 'low', threshold: 0, include_context: false };
    const market = marketOf(await grid.run(findPriceSpikesTool, ask));
    expect(shortOf(market)).toEqual([
      '2026-12-11T08:00..2026-12-11T08:05, 5 min, -75.5 at NYISO:NORTH 08:00',
      '2026-12-10T08:00..2026-12-10T08:05, 5 min, -0.01 at NYISO:WEST 08:00',
      '2026-12-10T12:00..2026-12-10T12:05, 5 min, 0 at NYISO:WEST 12:00',
    ]);
    expect(market.events?.[0]?.prices_at_peak.slice(0, 3).map(({ price }) => price)).toEqual([
      -75.5, -20, 30,
    ]);
  });
});

describe('a scan that finds no event', () => {
  it('says that nothing reached the threshold, with the closest price, and that it read it all', async () => {
    const grid = openGrid(NOW, { [HOSTS.nyiso]: newYork(SPIKES) });
    const ask = { where: ['NYISO'], ...WINDOW, threshold: 900.01 };
    const market = marketOf(await grid.run(findPriceSpikesTool, ask));
    expect(market).toMatchObject({
      outcome: 'none_found',
      events: [],
      events_total: 0,
      gaps: [],
      method: { intervals_kept: 0, threshold_used: 900.01 },
      most_extreme: {
        location_id: 'LONGIL',
        price: 900,
        interval_start: '2026-12-10T14:05:00Z',
      },
      scanned: { minutes_covered: 4_320, minutes_expected: 4_320 },
    });
    expect(market.guidance).toBe(
      'No interval was at or above 900.01 USD/MWh. most_extreme is the closest. Send a lower threshold, or omit it for the most extreme 1% of intervals, at least 12 when available, plus ties.',
    );
  });

  it('asks for a higher threshold when the lowest prices were wanted', async () => {
    const grid = openGrid(NOW, { [HOSTS.nyiso]: newYork({}) });
    const ask = { where: ['NYISO'], ...WINDOW, direction: 'low', threshold: 0 };
    const market = marketOf(await grid.run(findPriceSpikesTool, ask));
    expect(market.outcome).toBe('none_found');
    expect(market.most_extreme).toMatchObject({ location_id: 'CAPITL', price: 30 });
    expect(market.guidance).toContain('No interval was at or below 0 USD/MWh.');
    expect(market.guidance).toContain('Send a higher threshold');
    expect(market.guidance).toContain('at least 12 when available, plus ties');
  });

  it("isn't what is said of a window without prices, threshold or not", async () => {
    const grid = openGrid(NOW, { [HOSTS.nyiso]: newYork(SPIKES) });
    for (const threshold of [{}, { threshold: 200 }]) {
      const ask = { where: ['NYISO'], start: '1999-06-01', end: '1999-06-03', ...threshold };
      const market = marketOf(await grid.run(findPriceSpikesTool, ask));
      expect(market).toMatchObject({
        outcome: 'no_data',
        events: [],
        gaps: [{ reason: 'before_history' }],
        scanned: { minutes_covered: 0, minutes_expected: 4_320 },
      });
      expect(market.most_extreme).toBeUndefined();
    }
  });

  it("isn't said while a day is missing from the scan", async () => {
    const fails = { '20261211realtime_zone.csv': status(500) };
    const grid = openGrid(NOW, { [HOSTS.nyiso]: newYork({}, fails) });
    const ask = { where: ['NYISO'], ...WINDOW, threshold: 200 };
    const market = marketOf(await grid.run(findPriceSpikesTool, ask));
    expect(market).toMatchObject({
      outcome: 'partial',
      events: [],
      gaps: [
        {
          reason: 'upstream_unavailable',
          start: '2026-12-11T05:00:00Z',
          end: '2026-12-12T05:00:00Z',
        },
      ],
      scanned: { minutes_covered: 2_880, minutes_expected: 4_320 },
    });
    expect(market.guidance).toContain('NYISO did not answer for 2026-12-11T05:00:00Z');
  });
});

describe('what is scanned', () => {
  it('is the whole market once, for several places in it, with the ones asked for marked', async () => {
    const grid = openGrid(NOW, { [HOSTS.nyiso]: newYork(SPIKES) });
    const ask = {
      where: ['Long Island', 'NYISO', 'Zone J'],
      ...WINDOW,
      threshold: 200,
      include_context: false,
    };
    const result = await grid.run(findPriceSpikesTool, ask);
    const market = marketOf(result);
    expect(result.structured.notice).toContain(
      'where named LONGIL and N.Y.C., and a scan covers all of NYISO, so events can be anywhere in it. For one location alone, call usgrid_get_prices.',
    );
    expect(market.requested.map(({ location, text }) => [text, location?.id])).toEqual([
      ['Long Island', 'LONGIL'],
      ['NYISO', undefined],
      ['Zone J', 'N.Y.C.'],
    ]);
    expect(market.scanned?.locations).toHaveLength(11);
    const marked = market.events?.[0]?.prices_at_peak.filter(({ requested }) => requested);
    expect(marked?.map(({ location_id }) => location_id)).toEqual(['LONGIL', 'N.Y.C.']);
  });

  it('says what the market leaves out of the place it was named by', async () => {
    const grid = openGrid(NOW, { [HOSTS.nyiso]: newYork(SPIKES), [HOSTS.caisoOasis]: status(503) });
    const ask = { where: ['California', 'NYISO'], ...WINDOW, include_context: false };
    const { markets } = (await grid.run(findPriceSpikesTool, ask)).structured as {
      markets: Market[];
    };
    expect(markets.map(({ requested }) => requested)).toEqual([
      [{ text: 'California', note: expect.stringMatching(/^Covers most of California .*LDWP/) }],
      [{ text: 'NYISO' }],
    ]);
  });

  it('has the length of each peak, where NYISO breaks an interval early, and is no mix of lengths', async () => {
    // The day of 25 hours has a label at 09:08:45, between 09:05 and 09:10.
    const early = utc('2026-11-01T14:08:45Z');
    const ends = [...endsIn(...dayOf('2026-11-01'), 5), early].toSorted((a, b) => a - b);
    const spikes: Spikes = {
      '2026-11-01T14:05Z': { WEST: 700 },
      '2026-10-31T14:05Z': { WEST: 600 },
    };
    const file = priceFile(ends, spikes).replace(
      /("11\/01\/2026 09:08:45","WEST",\d+),[\d.]+/,
      '$1,900.00',
    );
    const grid = openGrid(NOW, {
      [HOSTS.nyiso]: newYork(spikes, { '20261101realtime_zone.csv': sent(file) }),
    });
    const ask = {
      where: ['NYISO'],
      start: '2026-10-31',
      end: '2026-11-02',
      include_context: false,
    };
    for (const threshold of [undefined, 500]) {
      const result = await grid.run(findPriceSpikesTool, {
        ...ask,
        ...(threshold !== undefined && { threshold }),
      });
      const market = marketOf(result);
      // Without a threshold, the calm price that ties at the line makes one event of the three days.
      expect(market.events?.map(({ peak }) => [peak.price, peak.minutes])).toEqual(
        threshold === undefined
          ? [[900, 3.75]]
          : [
              [900, 3.75],
              [600, 5],
            ],
      );
      expect(market.most_extreme).toMatchObject({ price: 900, minutes: 3.75 });
      // Three days, the second of 25 hours.
      expect(market.scanned?.minutes_covered).toBe(4_380);
      expect(market.method?.rule).toContain('in each interval');
      expect(result.structured.notice).not.toContain('prices in this window');
    }
  });

  it('names a zone of the market that has no price at all', async () => {
    const zones = LOAD_ZONES.filter((zone) => zone !== 'WEST');
    const days = ['20261210', '20261211', '20261212'].map((date) => {
      const day = date.replace(/(....)(..)(..)/, '$1-$2-$3');
      return [`${date}realtime_zone.csv`, sent(priceFile(endsIn(...dayOf(day), 5), {}, zones))];
    });
    const grid = openGrid(NOW, { [HOSTS.nyiso]: newYork({}, Object.fromEntries(days)) });
    const ask = { where: ['NYISO'], ...WINDOW, include_context: false };
    const result = await grid.run(findPriceSpikesTool, ask);
    expect(marketOf(result).outcome).toBe('ok');
    expect(result.structured.notice).toContain('NYISO:WEST has no price in this window.');
  });

  it('is the market with a point added that is not one of its zones, and says where that lacks prices', async () => {
    const ends = endsIn(...dayOf('2026-12-10'), 5);
    const spikes: Spikes = { ...SPIKES, '2026-12-10T20:00Z': { NPX: 950 } };
    const file = sent(priceFile(ends, spikes, POINTS));
    const grid = openGrid(NOW, {
      [HOSTS.nyiso]: newYork(spikes, { '20261210realtime_zone.csv': file }),
    });
    const ask = { where: ['NYISO:NPX'], ...WINDOW, threshold: 200, include_context: false };
    const result = await grid.run(findPriceSpikesTool, ask);
    const market = marketOf(result);
    expect(market.outcome).toBe('ok');
    expect(market.scanned?.locations).toHaveLength(12);
    expect(market.scanned?.locations.at(-1)).toEqual({ id: 'NYISO:NPX', minutes_covered: 1_440 });
    expect(market.events?.[0]?.peak).toMatchObject({ location_id: 'NYISO:NPX', price: 950 });
    expect(market.events?.[0]?.prices_at_peak[0]).toMatchObject({ requested: true });
    expect(result.structured.notice).toContain(
      'NYISO:NPX has prices for 1440 of the 4320 minutes scanned, so an event there can be missing.',
    );
  });

  it('is one western load point alone, over the days it was asked for', async () => {
    const seattle: Site = ({ searchParams }) => {
      const instant = (name: string) =>
        utc(
          (searchParams.get(name) ?? '').replace(/^(\d{4})(\d\d)(\d\d)T(.{5}).*$/, '$1-$2-$3T$4Z'),
        );
      const node = searchParams.get('node') ?? '';
      const lines: string[] = [];
      for (let ms = instant('startdatetime'); ms < instant('enddatetime'); ms += FIVE_MIN) {
        const [start, end] = [ms, ms + FIVE_MIN].map((at) =>
          new Date(at).toISOString().replace('.000Z', '-00:00'),
        );
        const usd = isoMinute(ms) === '2026-12-11T18:20Z' ? 321.5 : 40;
        lines.push(
          `${start},${end},,,${node},${node},${node},RTM,LMP,,${node},ALL_APNODES,0,${usd},1,1`,
        );
      }
      const header =
        'INTERVALSTARTTIME_GMT,INTERVALENDTIME_GMT,OPR_DT,OPR_HR,NODE_ID_XML,NODE_ID,NODE,MARKET_RUN_ID,LMP_TYPE,XML_DATA_ITEM,PNODE_RESMRID,GRP_TYPE,POS,VALUE,OPR_INTERVAL,GROUP';
      const text = `${[header, ...lines].join('\n')}\n`;
      return new Response(new Uint8Array(buildZip([{ name: 'prices_v3.csv', text }])), {
        headers: { 'content-type': 'application/x-zip-compressed' },
      });
    };
    const grid = openGrid(NOW, {
      [HOSTS.caisoOasis]: seattle,
      [HOSTS.eiaFiles]: eiaHost({
        BALANCE_2026_Jul_Dec: withFilledDemand(
          balanceFile([{ key: 'SCL', start: '2026-12-01T08:00Z', end: '2026-12-22T08:00Z' }]),
          'SCL',
          ['2026-12-11T18:00Z'],
        ),
      }),
    });
    const ask = { where: ['Seattle'], ...WINDOW, threshold: 300 };
    const result = await grid.run(findPriceSpikesTool, ask);
    const market = marketOf(result);
    expect(result.structured.notice).not.toContain('usgrid_get_prices');
    expect(market.scanned?.locations).toEqual([{ id: 'ELAP_SCL-APND', minutes_covered: 4_320 }]);
    expect(shortOf(market)).toEqual([
      '2026-12-11T18:20..2026-12-11T18:25, 5 min, 321.5 at ELAP_SCL-APND 18:20',
    ]);
    expect(market.events?.[0]?.prices_at_peak).toEqual([
      { location_id: 'ELAP_SCL-APND', price: 321.5, requested: true },
    ]);
    // Conditions are the city utility's own, which only EIA has.
    expect(market.events?.[0]?.context_region).toBe('SCL');
    const [before, during] = market.events?.[0]?.context ?? [];
    expect(before).toMatchObject({ demand_mw: expect.any(Number), error_mw: expect.any(Number) });
    expect(before).not.toHaveProperty('estimated');
    // EIA filled this one in.
    expect(during).toMatchObject({ demand_mw: expect.any(Number), estimated: true });
    expect(during).not.toHaveProperty('error_mw');
  });

  it('is today and the six days before it when no window is sent', async () => {
    const files = {
      '20261201realtime_zone_csv.zip': archiveOf(
        datesFrom('2026-12-17', 6),
        'realtime_zone',
        (date) => priceFile(endsIn(...dayOf(date), 5), SPIKES),
      ),
    };
    const grid = openGrid(NOW, { [HOSTS.nyiso]: newYork(SPIKES, files) });
    const result = await grid.run(findPriceSpikesTool, {
      where: ['NYISO'],
      include_context: false,
    });
    const { scanned } = marketOf(result);
    expect(scanned).toMatchObject({ start: '2026-12-17T05:00:00Z', end: '2026-12-23T22:15:00Z' });
  });
});

describe('a scan of the named places alone', () => {
  const ASK = { ...WINDOW, only_named: true, include_context: false };
  const idsOf = ({ scanned }: Market): string[] | undefined =>
    scanned?.locations.map(({ id }) => id);
  const run = async (ask: Record<string, unknown>, others?: Record<string, Answer>) => {
    const grid = openGrid(NOW, { [HOSTS.nyiso]: newYork(SPIKES, others) });
    const result = await grid.run(findPriceSpikesTool, { ...ASK, ...ask });
    return { market: marketOf(result), notice: String(result.structured.notice) };
  };
  /** 2026-12-10 with the external point NPX beside the zones, where no other day has it. */
  const withNpx = {
    '20261210realtime_zone.csv': sent(
      priceFile(
        endsIn(...dayOf('2026-12-10'), 5),
        {
          ...SPIKES,
          '2026-12-10T20:00Z': { NPX: 950 },
        },
        POINTS,
      ),
    ),
  };

  it('ranks the prices of that place, and not those of its market', async () => {
    const { market, notice } = await run({ where: ['Zone J'], threshold: 200 });
    expect(shortOf(market)).toEqual([
      '2026-12-10T14:00..2026-12-10T14:10, 10 min, 260 at N.Y.C. 14:05',
    ]);
    expect(market.events?.[0]?.prices_at_peak).toEqual([
      expect.objectContaining({ location_id: 'N.Y.C.', price: 260, requested: true }),
    ]);
    expect(market.scanned).toMatchObject({
      locations: [{ id: 'N.Y.C.', minutes_covered: 4_320 }],
      minutes_covered: 4_320,
    });
    expect(notice).not.toContain('a scan covers all of');
    expect(notice).not.toContain('only_named');
    expect(notice).not.toContain('stands for');
  });

  it('sets the line by that place when no threshold is sent', async () => {
    const [alone, whole] = [
      await run({ where: ['Zone J'], direction: 'low' }),
      await run({ where: ['Zone J'], direction: 'low', only_named: false }),
    ];
    // Its usual price, where the market's lowest is WEST's -40.
    expect(alone.market.method).toMatchObject({ threshold_used: 38 });
    expect(alone.market.most_extreme).toMatchObject({ location_id: 'N.Y.C.', price: 38 });
    expect(whole.market.most_extreme).toMatchObject({ location_id: 'NYISO:WEST', price: -40 });
  });

  it.each([
    ['one zone under two names', ['Zone J', 'New York City'], ['N.Y.C.']],
    ['the published name of Zone F', ['Capital (Zone F)'], ['CAPITL']],
    ['two zones, in the market’s order', ['Long Island', 'Zone J'], ['N.Y.C.', 'LONGIL']],
    ['the zones of a utility', ['Con Edison'], ['MILLWD', 'DUNWOD', 'N.Y.C.']],
    [
      'those and one more, each once',
      ['Con Edison', 'Zone J', 'Zone K'],
      ['MILLWD', 'DUNWOD', 'N.Y.C.', 'LONGIL'],
    ],
    ['the market by its name, whatever is beside it', ['Zone J', 'NYISO'], undefined],
    ['the market by its state', ['New York'], undefined],
  ])('covers %s', async (_, where, ids) => {
    const { market } = await run({ where, threshold: 200 });
    expect(market.outcome).toBe('ok');
    expect(market.requested.map(({ text }) => text)).toEqual(where);
    if (ids) expect(idsOf(market)).toEqual(ids);
    else expect(idsOf(market)).toHaveLength(11);
  });

  it('says how many hubs and zones a name stands for, and nothing of the market’s own name', async () => {
    const several = await run({ where: ['Con Edison', 'Zone K'] });
    expect(several.notice).toContain(
      '"Con Edison" stands for 3 hubs or zones, and all of them were scanned. To scan one alone, send its id.',
    );
    for (const where of [['NYISO', 'Zone J'], ['New York']]) {
      const { notice } = await run({ where });
      expect(notice).not.toContain('stands for');
      expect(notice).not.toContain('a scan covers all of');
    }
  });

  it('is offered where it would scan less, and only there', async () => {
    const offered = 'To scan only what where names, set only_named to true.';
    const noticeFor = async (...where: string[]) =>
      (await run({ where, only_named: false }, withNpx)).notice;
    expect(await noticeFor('Con Edison')).toContain(
      `where named "Con Edison", and a scan covers all of NYISO, so events can be anywhere in it. ${offered} For every price at one location, call usgrid_get_prices.`,
    );
    expect(await noticeFor('NYISO:NPX')).toContain(offered);
    for (const where of [
      ['NYISO', 'Zone J'],
      ['NYISO:NPX', 'New York'],
    ]) {
      const notice = await noticeFor(...where);
      expect(notice).toContain('For one location alone, call usgrid_get_prices.');
      expect(notice).not.toContain('only_named');
    }
    expect(await noticeFor('NYISO')).not.toContain('only_named');
  });

  it('is not cut short by a point beside a zone, and says how much that point has', async () => {
    const { market, notice } = await run(
      { where: ['NYISO:NPX', 'Zone J'], threshold: 200 },
      withNpx,
    );
    expect(market).toMatchObject({
      outcome: 'ok',
      gaps: [],
      scanned: {
        locations: [
          { id: 'N.Y.C.', minutes_covered: 4_320 },
          { id: 'NYISO:NPX', minutes_covered: 1_440 },
        ],
      },
    });
    expect(market.events?.map(({ peak }) => peak.location_id)).toEqual(['NYISO:NPX', 'N.Y.C.']);
    expect(notice).toContain(
      'NYISO:NPX has prices for 1440 of the 4320 minutes scanned, so an event there can be missing.',
    );
  });

  it('has the gaps of a point that is alone', async () => {
    const { market, notice } = await run({ where: ['NYISO:NPX'], threshold: 200 }, withNpx);
    expect(market).toMatchObject({
      outcome: 'partial',
      gaps: [
        {
          start: '2026-12-11T05:00:00Z',
          end: '2026-12-13T05:00:00Z',
          reason: 'missing_upstream',
        },
      ],
      scanned: { minutes_covered: 1_440, minutes_expected: 4_320 },
    });
    expect(market.events?.map(({ peak }) => peak.price)).toEqual([950]);
    // Its gaps say it, and no other place has more.
    expect(notice).not.toContain('minutes scanned');
  });

  it('names each place that lacks a part, also where the places make up for each other', async () => {
    const without = (zone: string) => LOAD_ZONES.filter((one) => one !== zone);
    const day = (date: string, zones: typeof LOAD_ZONES) =>
      sent(priceFile(endsIn(...dayOf(date), 5), {}, zones));
    const { market, notice } = await run(
      { where: ['Zone J', 'Zone K', 'Zone A'] },
      {
        '20261210realtime_zone.csv': day('2026-12-10', without('N.Y.C.')),
        '20261211realtime_zone.csv': day('2026-12-11', without('LONGIL')),
      },
    );
    expect(market).toMatchObject({ outcome: 'ok', gaps: [] });
    for (const id of ['N.Y.C.', 'LONGIL']) {
      expect(notice).toContain(`${id} has prices for 2880 of the 4320 minutes scanned`);
    }
    expect(notice).not.toContain('WEST has');
  });

  it('names a place that has no price at all, once', async () => {
    const days = ['20261210', '20261211', '20261212'].map((date) => {
      const day = date.replace(/(....)(..)(..)/, '$1-$2-$3');
      const zones = LOAD_ZONES.filter((zone) => zone !== 'LONGIL');
      return [`${date}realtime_zone.csv`, sent(priceFile(endsIn(...dayOf(day), 5), {}, zones))];
    });
    const { market, notice } = await run({ where: ['Zone J', 'Zone K'] }, Object.fromEntries(days));
    expect(market.outcome).toBe('ok');
    expect(notice).toContain('LONGIL has no price in this window.');
    expect(notice).not.toContain('LONGIL has prices for');
  });

  it('is the same scan as without it for a western point, which has no market around it', async () => {
    const grid = openGrid(NOW, {
      [HOSTS.caisoOasis]: oasisHost((ask) => flatOasis(ask, NOW)),
    });
    const ask = { where: ['Seattle', 'SP15'], start: '2026-12-22', end: '2026-12-22' };
    for (const [only_named, count] of [
      [true, 1],
      [false, 7],
    ] as const) {
      const { structured } = await grid.run(findPriceSpikesTool, {
        ...ask,
        only_named,
        include_context: false,
      });
      const { markets } = structured as unknown as { markets: Market[] };
      expect(markets.map((market) => idsOf(market)?.length)).toEqual([1, count]);
      expect(markets[0]?.scanned?.locations).toEqual([
        { id: 'ELAP_SCL-APND', minutes_covered: 1_440 },
      ]);
    }
  });
});

/** Writing and reading megabytes of files takes real time on a busy machine. */
const HEAVY = { timeout: 60_000 };

describe('a scan that stops early', HEAVY, () => {
  it('for want of time is finished by the same call, with conditions beside what it has', async () => {
    // Three days, a month, and three days more are seven files, read three at a time. At 19.5 seconds
    // each, two rounds use up the 39 that a scan has, and leave 6 for conditions.
    const spikes: Spikes = {
      '2026-10-30T12:00Z': { WEST: 300 },
      '2026-11-29T12:00Z': { WEST: 250 },
      '2026-12-03T12:00Z': { WEST: 700 },
    };
    const november = archiveOf(datesFrom('2026-11-01', 30), 'realtime_zone', (date) =>
      priceFile(endsIn(...dayOf(date), 5), spikes),
    );
    const site = newYork(spikes, { '20261101realtime_zone_csv.zip': november });
    const grid = openGrid(NOW, {
      [HOSTS.nyiso]: async (url, request) => {
        const reply = await site(url, request);
        return url.pathname.includes('realtime_zone') ? after(19_500, reply, request) : reply;
      },
    });
    const ask = { where: ['NYISO'], start: '2026-10-29', end: '2026-12-03', threshold: 200 };
    const startedMs = Date.now();
    const first = await grid.run(findPriceSpikesTool, { ...ask, limit: 1 });
    expect(Date.now() - startedMs).toBeLessThanOrEqual(45_000);
    const market = marketOf(first);
    expect(market).toMatchObject({
      outcome: 'partial',
      events_total: 2,
      gaps: [{ reason: 'time_budget', start: '2026-12-03T05:00:00Z', end: '2026-12-04T05:00:00Z' }],
      guidance: 'Send the same call again to finish the scan; finished days are kept.',
      // 35 days, one of them of 25 hours, and the one that is missing.
      scanned: { minutes_covered: 50_460, minutes_expected: 51_900 },
    });
    // A start would begin a second scan, with a line and an order of its own.
    expect(market.next_start).toBeUndefined();
    expect(market.events?.[0]?.context?.map(({ outcome }) => outcome)).toEqual(['ok', 'ok']);
    // The order can still change, as it does here: the highest price is on the day to come.
    expect(first.structured.next_offset).toBeUndefined();
    expect(first.structured.notice).toContain('Pages are off until the scan of NYISO is complete');

    grid.asked();
    const whole = marketOf(await grid.run(findPriceSpikesTool, ask));
    expect(whole).toMatchObject({ outcome: 'ok', events_total: 3, gaps: [] });
    expect(whole.events?.map(({ peak }) => peak.price)).toEqual([700, 300, 250]);
    expect(filesOf(grid.asked(), 'realtime_zone')).toEqual(['20261203realtime_zone.csv']);
  });

  it('at the row ceiling goes on from next_start, and misses nothing on the way', async () => {
    /** 120,000 intervals from the start of 2025-10-01 in New York end here. */
    const ceiling = '2026-11-21T20:00:00Z';
    // Half a million rows are held at once, so eleven zones are read 45,454 intervals at a time.
    const spikes: Spikes = {
      '2025-10-01T04:00Z': { WEST: 210 },
      // Three across the end of the first part, and two across the end of the second.
      '2026-03-07T23:45Z': { WEST: 220 },
      '2026-03-07T23:50Z': { WEST: 500 },
      '2026-03-07T23:55Z': { WEST: 230 },
      '2026-08-12T19:35Z': { WEST: 600 },
      '2026-08-12T19:40Z': { WEST: 240 },
      // The last interval before the ceiling, and the first after it.
      '2026-11-21T19:55Z': { WEST: 700 },
      '2026-11-21T20:00Z': { WEST: 800 },
      '2026-12-05T10:00Z': { WEST: 250 },
    };
    const dayText = (date: string) => {
      const [startMs, endMs] = [date, dateAfter(date, 1)].map((day) =>
        dayStart(day, 'America/New_York'),
      ) as [number, number];
      const ends = Array.from(
        { length: (endMs - startMs) / FIVE_MIN },
        (_, index) => startMs + (index + 1) * FIVE_MIN,
      );
      return priceFile(ends, spikes, ['WEST']);
    };
    const archives = Object.fromEntries(
      Object.entries(Object.groupBy(datesFrom('2025-10-01', 431), (date) => date.slice(0, 7))).map(
        ([month, dates = []]) => [
          `${month.replace('-', '')}01realtime_zone_csv.zip`,
          archiveOf(dates, 'realtime_zone', dayText),
        ],
      ),
    );
    const grid = openGrid(NOW, { [HOSTS.nyiso]: siteWith(archives) });
    const ask = { where: ['NYISO'], threshold: 200, include_context: false, limit: 50 };
    const window = { start: '2025-10-01', end: '2026-12-05' };
    const first = marketOf(await grid.run(findPriceSpikesTool, { ...ask, ...window }));
    expect(first).toMatchObject({
      outcome: 'partial',
      next_start: ceiling,
      gaps: [{ reason: 'row_ceiling', start: ceiling, end: '2026-12-06T05:00:00Z' }],
      scanned: { minutes_covered: 600_000 },
    });
    expect(shortOf(first)).toEqual([
      '2026-11-21T19:55..2026-11-21T20:00, 5 min, 700 at NYISO:WEST 19:55',
      '2026-08-12T19:35..2026-08-12T19:45, 10 min, 600 at NYISO:WEST 19:35',
      '2026-03-07T23:45..2026-03-08T00:00, 15 min, 500 at NYISO:WEST 23:50',
      '2025-10-01T04:00..2025-10-01T04:05, 5 min, 210 at NYISO:WEST 04:00',
    ]);
    const rest = { start: first.next_start, end: window.end };
    const second = marketOf(await grid.run(findPriceSpikesTool, { ...ask, ...rest }));
    expect(second).toMatchObject({ outcome: 'ok', gaps: [] });
    expect(shortOf(second)).toEqual([
      '2026-11-21T20:00..2026-11-21T20:05, 5 min, 800 at NYISO:WEST 20:00',
      '2026-12-05T10:00..2026-12-05T10:05, 5 min, 250 at NYISO:WEST 10:00',
    ]);
  });
});
