/**
 * @fileoverview The questions that `docs/design.md` walks through, each from its arguments to the text
 * a caller reads, on what the sources published for the days they are about. Expected figures were
 * read out of the saved files with other tools.
 * @module tests/mcp-server/tools/definitions/questions
 */

import { describe, expect, it } from 'vitest';
import { dataframeQueryTool } from '@/mcp-server/tools/definitions/dataframe-query.tool.js';
import { findPriceSpikesTool } from '@/mcp-server/tools/definitions/find-price-spikes.tool.js';
import { getGenerationTool } from '@/mcp-server/tools/definitions/get-generation.tool.js';
import { getLoadTool } from '@/mcp-server/tools/definitions/get-load.tool.js';
import { getPricesTool } from '@/mcp-server/tools/definitions/get-prices.tool.js';
import { restoreClockAfterEach, utc } from '../../../helpers/clock.js';
import { eiaFixture } from '../../../helpers/eia.js';
import { fixtureBytes } from '../../../helpers/fixtures.js';
import { siteWith as isoneSite, priceAt } from '../../../helpers/isone.js';
import { sentFixture, siteWith } from '../../../helpers/nyiso.js';
import { type Surfaces, shownTables } from '../../../helpers/surfaces.js';
import { openTableStore, setCalendar } from '../../../helpers/table-store.js';
import {
  ERCOT_HOST,
  ercotHost,
  expectSame,
  noOasisData,
  nyisoSite,
  oasisHost,
  priceSheet,
} from '../../../helpers/tool-sites.js';
import { eiaHost, HOSTS, openGrid } from '../../../helpers/whole-grid.js';

restoreClockAfterEach();

/** 17:33 on 2026-12-23 in Texas. */
const NOW = '2026-12-23T23:33:10Z';

const text = (name: string): string => new TextDecoder().decode(fixtureBytes(name));

type Fields = Record<string, unknown>;

/** The results of a call, whose text must hold the same. */
function resultsIn(surfaces: Surfaces): Fields[] {
  expectSame(surfaces);
  return surfaces.structured.results as Fields[];
}

/** A list in a result, which has to be there. */
function listIn<T = Fields>(result: Fields | undefined, name: string): T[] {
  const list = result?.[name];
  if (!Array.isArray(list)) throw new Error(`No ${name}.`);
  return list as T[];
}

/** The rows of the first table that has a column, as a reader of the text sees them. */
function readTable(surfaces: Surfaces, column: string): Record<string, string>[] {
  const table = shownTables(surfaces.text).find(({ columns }) => columns.includes(column));
  if (!table) throw new Error(`No table with ${column}.`);
  return table.rows.map((cells) =>
    Object.fromEntries(table.columns.map((name, at) => [name, cells[at] ?? ''])),
  );
}

describe('Power price in Houston now?', () => {
  // ERCOT's price dashboard of 2026-12-23, cut to the hours around 17:30, as it stood at 17:32.
  const dashboards = { 'system-wide-prices': text('ercot-prices-dashboard-20261223.json') };

  it('is the load zone’s newest quarter hour and day-ahead hour, from one request', async () => {
    const grid = openGrid(NOW, { [ERCOT_HOST]: ercotHost({ dashboards }) });
    const surfaces = await grid.run(getPricesTool, { locations: ['Houston'] });
    const [realTime, dayAhead, ...others] = resultsIn(surfaces);
    expect(others).toEqual([]);
    expect(realTime).toEqual({
      requested: 'Houston',
      outcome: 'ok',
      market_type: 'real_time',
      unit: 'USD/MWh',
      location: {
        id: 'LZ_HOUSTON',
        name: 'Houston load zone',
        type: 'load_zone',
        market: 'ERCOT',
        timezone: 'America/Chicago',
        matched_on: 'city',
        matched_name: 'Houston, TX',
        alternates: [{ id: 'HB_HOUSTON', name: 'Houston hub', type: 'hub', market: 'ERCOT' }],
      },
      window: { start: '2026-12-23T23:15:00Z', end: '2026-12-23T23:30:00Z' },
      rows: [
        {
          interval_start: '2026-12-23T23:15:00Z',
          interval_start_local: '2026-12-23T17:15:00-06:00',
          minutes: 15,
          price: 42.04,
        },
      ],
      rows_total: 1,
      sources: [
        {
          source: 'ERCOT',
          report: 'System-wide prices, 2026-12-23',
          url: 'https://www.ercot.com/api/1/services/read/dashboards/system-wide-prices.json',
          published_at: '2026-12-23T23:32:00Z',
          retrieved_at: '2026-12-23T23:33:10Z',
          basis: 'market_result',
          revision: 'not_stated',
          native_minutes: 15,
          start: '2026-12-23T23:15:00Z',
          end: '2026-12-23T23:30:00Z',
        },
      ],
      gaps: [],
    });
    expect(dayAhead).toMatchObject({
      market_type: 'day_ahead',
      rows: [{ interval_start: '2026-12-23T23:00:00Z', minutes: 60, price: 23.52 }],
    });
    expect(grid.asked()).toEqual(['www.ercot.com dashboards/system-wide-prices.json']);
    expect(surfaces.text).toContain('## Houston load zone, real_time');
    expect(surfaces.text).toContain('ERCOT prices include reliability adders');
  });

  it('is another figure at the hub, for one who names it', async () => {
    const grid = openGrid(NOW, { [ERCOT_HOST]: ercotHost({ dashboards }) });
    const surfaces = await grid.run(getPricesTool, {
      locations: ['Houston hub'],
      market_type: 'real_time',
    });
    expect(resultsIn(surfaces)).toMatchObject([
      { location: { id: 'HB_HOUSTON' }, rows: [{ price: 42.17 }] },
    ]);
  });
});

describe('SP15, real-time against day-ahead?', () => {
  // OASIS's replies for SP15 over 2026-12-22, saved on the 24th.
  const archives = {
    day_ahead: fixtureBytes('caiso-sp15-dayahead-20261222.zip'),
    real_time: fixtureBytes('caiso-sp15-realtime-20261222.zip'),
  };

  it('is a day of each, hour by hour, with the parts of the price', async () => {
    const grid = openGrid(NOW, { [HOSTS.caisoOasis]: oasisHost(({ market }) => archives[market]) });
    const surfaces = await grid.run(getPricesTool, {
      locations: ['SP15'],
      start: '2026-12-22',
      end: '2026-12-22',
    });
    const [realTime, dayAhead] = resultsIn(surfaces);
    expect(grid.asked()).toHaveLength(2);
    expect(realTime).toMatchObject({
      outcome: 'ok',
      location: { id: 'TH_SP15_GEN-APND', matched_on: 'alias' },
      window: { start: '2026-12-22T08:00:00Z', end: '2026-12-23T08:00:00Z' },
      rows_total: 24,
      summary: {
        intervals: 288,
        mean: 29.22528,
        mean_energy: 37.85562,
        mean_congestion: -9.83835,
        mean_loss: -2.0258,
        mean_ghg: 3.2338,
        min: { price: -18.63599, interval_start: '2026-12-22T23:00:00Z' },
        max: { price: 62.83158, interval_start: '2026-12-23T06:15:00Z' },
        negative_intervals: 30,
        negative_minutes: 150,
      },
    });
    expect(listIn(realTime, 'rows')[14]).toEqual({
      interval_start: '2026-12-22T22:00:00Z',
      interval_start_local: '2026-12-22T14:00:00-08:00',
      minutes: 60,
      price: -8.80526,
      energy: 23.5234,
      congestion: -31.10875,
      loss: -1.21991,
      ghg: 0,
    });
    expect(dayAhead).toMatchObject({
      outcome: 'ok',
      rows_total: 24,
      summary: {
        intervals: 24,
        mean: 30.68627,
        min: { price: -0.96795, interval_start: '2026-12-22T22:00:00Z' },
        max: { price: 50.23792, interval_start: '2026-12-23T06:00:00Z' },
      },
    });
    const [first] = readTable(surfaces, 'ghg');
    expect(first).toMatchObject({ interval_start: '2026-12-22T08:00:00Z', price: '36.82492' });
  });
});

describe('When did Texas prices spike in November, and what was happening?', () => {
  // The quarter hours of 2026-11-11 and 12 in ERCOT's workbook, and EIA's hours of that evening.
  const [header = '', ...lines] = text('ercot-realtime-20261111-12.csv').trimEnd().split('\n');
  const points = header.split(',').slice(3);
  const quarters = lines.map((line) => {
    const [date = '', hour = '', interval = '', ...prices] = line.split(',');
    return {
      date,
      hour,
      interval,
      prices: Object.fromEntries(points.map((point, at) => [point, prices[at] ?? ''])),
    };
  });
  const sites = () => ({
    [ERCOT_HOST]: ercotHost({ sheets: [priceSheet('Nov', quarters)] }),
    [HOSTS.eiaFiles]: eiaHost({
      BALANCE_2026_Jul_Dec: eiaFixture('eia-balance-20261221-three-regions.csv'),
    }),
  });
  const ASK = { start: '2026-11-11', end: '2026-11-12' };

  it.each(['ERCOT', 'Texas'])(
    'is an event with its peak, every hub and zone, and the hours around it, for %s',
    async (where) => {
      const surfaces = await openGrid(NOW, sites()).run(findPriceSpikesTool, {
        where: [where],
        ...ASK,
      });
      expectSame(surfaces);
      const [market] = listIn(surfaces.structured, 'markets');
      expect(market).toMatchObject({
        market: 'ERCOT',
        outcome: 'ok',
        scanned: { minutes_covered: 2880, minutes_expected: 2880 },
      });
      const [first] = listIn(market, 'events');
      expect(first?.peak).toEqual({
        location_id: 'LZ_RAYBN',
        location_name: 'Rayburn Electric Cooperative load zone',
        interval_start: '2026-11-12T04:00:00Z',
        interval_start_local: '2026-11-11T22:00:00-06:00',
        minutes: 15,
        price: 972.43,
      });
      const prices = listIn(first, 'prices_at_peak');
      // The workbook's quarter hour, highest first, without its two averages.
      expect(prices.map(({ location_id, price }) => [location_id, price])).toEqual([
        ['LZ_RAYBN', 972.43],
        ['HB_PAN', 943.74],
        ['HB_WEST', 926.42],
        ['LZ_NORTH', 916.74],
        ['LZ_WEST', 911.01],
        ['HB_NORTH', 731.14],
        ['LZ_SOUTH', 700.79],
        ['LZ_CPS', 540.99],
        ['LZ_LCRA', 454.27],
        ['HB_SOUTH', 454.17],
        ['LZ_AEN', 385.4],
        ['LZ_HOUSTON', 151.12],
        ['HB_HOUSTON', 149.1],
      ]);
      expect(first).toMatchObject({
        context_region: 'ERCO',
        context: [
          {
            interval_start: '2026-11-12T03:00:00Z',
            outcome: 'ok',
            demand_mw: 49457,
            day_ahead_forecast_mw: 52387,
            error_mw: -2930,
            mw: { natural_gas: 32390, coal: 7654, wind: 2669, solar: 0, battery: 2582 },
          },
          {
            interval_start: '2026-11-12T04:00:00Z',
            demand_mw: 47029,
            day_ahead_forecast_mw: 49986,
            mw: { natural_gas: 32504, coal: 7378, wind: 2478, solar: 0, battery: 499 },
          },
        ],
        context_sources: [{ source: 'EIA' }],
      });
      expect(surfaces.text).toContain('Conditions are shown beside a price and are not its cause.');
    },
  );
});

describe('How often was West Texas below zero in October, and at what hours?', () => {
  // HB_WEST in the October sheet of ERCOT's workbook: 31 days of 96 quarter hours.
  const quarters = text('ercot-hb-west-202610.csv')
    .trimEnd()
    .split('\n')
    .slice(1)
    .flatMap((line) => {
      const [date = '', ...prices] = line.split(',');
      return prices.map((price, at) => ({
        date,
        hour: String(Math.floor(at / 4) + 1),
        interval: String((at % 4) + 1),
        prices: { HB_WEST: price },
      }));
    });
  const ASK = {
    locations: ['HB_WEST'],
    market_type: 'real_time',
    start: '2026-10-01',
    end: '2026-10-31',
    interval: 'native',
  };

  it('is in the summary, and by hour in the stored table', async () => {
    const grid = openGrid(NOW, {
      [ERCOT_HOST]: ercotHost({ sheets: [priceSheet('Oct', quarters)] }),
    });
    const [result] = resultsIn(await grid.run(getPricesTool, ASK));
    expect(result).toMatchObject({
      outcome: 'ok',
      rows_total: 2976,
      gaps: [],
      summary: {
        intervals: 2976,
        negative_intervals: 172,
        negative_minutes: 2580,
        mean: 38.04277,
        min: { price: -22.98, interval_start_local: '2026-10-16T14:15:00-05:00' },
        max: { price: 464.88, interval_start_local: '2026-10-05T21:15:00-05:00' },
      },
    });

    // The workbook is cached now. The table store works on real time.
    const store = openTableStore();
    setCalendar(NOW);
    const staged = await store.run(getPricesTool, { ...ASK, stage: true });
    const { dataset } = staged.structuredContent as {
      dataset: { name: string; row_count: number };
    };
    expect(dataset.row_count).toBe(2976);
    const read = await store.run(dataframeQueryTool, {
      sql: `SELECT local_hour, count(*) AS n FROM ${dataset.name} WHERE price < 0 GROUP BY 1 ORDER BY 1`,
    });
    const { rows } = read.structuredContent as { rows: { local_hour: number; n: number }[] };
    const byHour = new Map(rows.map(({ local_hour, n }) => [Number(local_hour), Number(n)]));
    expect([11, 12, 13, 14, 15, 16, 17].map((hour) => byHour.get(hour))).toEqual([
      16, 15, 13, 12, 14, 18, 14,
    ]);
    expect([...byHour.values()].reduce((sum, n) => sum + n, 0)).toBe(172);
  });

  it('is asked of the load zone when only the words are given, with the hub beside it', async () => {
    const dashboards = { 'system-wide-prices': text('ercot-prices-dashboard-20261223.json') };
    const surfaces = await openGrid(NOW, { [ERCOT_HOST]: ercotHost({ dashboards }) }).run(
      getPricesTool,
      { locations: ['West Texas'], market_type: 'real_time' },
    );
    expect(resultsIn(surfaces)).toMatchObject([
      {
        location: { id: 'LZ_WEST', matched_on: 'alias', alternates: [{ id: 'HB_WEST' }] },
        rows: [{ price: 46.84 }],
      },
    ]);
  });
});

describe('Is New York above forecast today?', () => {
  // NYISO's load of 2026-12-23 from 17:00 to 18:00, and its forecast for that day.
  const files = {
    '20261223pal.csv': sentFixture('nyiso-load-20261223-evening.csv'),
    '20261223isolf.csv': sentFixture('nyiso-forecast-20261223.csv'),
  };

  it('is told by the hour, against the forecast of the day before', async () => {
    const grid = openGrid('2026-12-23T23:01Z', { [HOSTS.nyiso]: siteWith(files) });
    const surfaces = await grid.run(getLoadTool, {
      regions: ['New York'],
      start: '2026-12-23T17:00',
      end: '2026-12-23T18:00',
    });
    const [result] = resultsIn(surfaces);
    expect(result).toMatchObject({
      outcome: 'ok',
      region: { id: 'NYIS', matched_on: 'alias' },
      rows_total: 1,
      rows: [
        {
          interval_start: '2026-12-23T22:00:00Z',
          interval_start_local: '2026-12-23T17:00:00-05:00',
          minutes: 60,
          day_ahead_forecast_mw: 18199,
        },
      ],
    });
    const [row] = readTable(surfaces, 'demand_mw');
    // 18,977.852 on average, 778.852 above the forecast.
    expect(row).toMatchObject({ demand_mw: '18977.852', error_mw: '778.852' });
  });
});

describe('Chicago price?', () => {
  it('is not covered without PJM’s key, and is never a MISO hub', async () => {
    const grid = openGrid(NOW, {});
    const surfaces = await grid.run(getPricesTool, { locations: ['Chicago'] });
    expect(resultsIn(surfaces)).toEqual([
      {
        requested: 'Chicago',
        outcome: 'price_not_covered',
        region: {
          id: 'PJM:CE',
          name: 'PJM Interconnection',
          authority: 'PJM',
          sub_region: 'CE',
          sub_region_name: 'Commonwealth Edison',
          timezone: 'America/New_York',
          matched_on: 'city',
          matched_name: 'Chicago, IL',
        },
        guidance:
          'PJM prices need a working PJM key on this server. For demand and generation, call usgrid_get_load or usgrid_get_generation with this place in regions.',
        official_url: 'https://dataviewer.pjm.com/',
      },
    ]);
    expect(grid.asked()).toEqual([]);
  });
});

describe('Compare the mix in California, Texas, and PJM yesterday.', () => {
  // EIA's half-year file, cut to those three over 2026-12-21, the last day it had.
  const sites = () => ({
    [HOSTS.eiaFiles]: eiaHost({
      BALANCE_2026_Jul_Dec: eiaFixture('eia-balance-20261221-three-regions.csv'),
    }),
  });
  const ASK = { regions: ['California', 'Texas', 'PJM'], source: 'eia' };

  it('has a day of each on one basis, for a day that is in the files', async () => {
    const surfaces = await openGrid(NOW, sites()).run(getGenerationTool, {
      ...ASK,
      start: '2026-12-21',
      end: '2026-12-21',
    });
    const results = resultsIn(surfaces);
    expect(results.map(({ outcome, rows_total }) => [outcome, rows_total])).toEqual([
      ['ok', 24],
      ['ok', 24],
      ['ok', 24],
    ]);
    const gasOf = ({ summary }: Fields) =>
      (summary as { fuels: { average_mw: number; fuel: string }[] }).fuels.find(
        ({ fuel }) => fuel === 'natural_gas',
      )?.average_mw;
    // Means of "Net Generation (MW) from Natural Gas (Adjusted)".
    expect(results.map(gasOf)).toEqual([6625.042, 17097.333, 43153.708]);
    expect(results.map(({ sources }) => (sources as { basis: string }[])[0]?.basis)).toEqual([
      'eia_adjusted',
      'eia_adjusted',
      'eia_adjusted',
    ]);
    // Each region's own day.
    expect(results.map(({ window }) => (window as { start: string }).start)).toEqual([
      '2026-12-21T08:00:00Z',
      '2026-12-21T06:00:00Z',
      '2026-12-21T05:00:00Z',
    ]);
  });

  it('says where the files end and what would add the rest, for the day after', async () => {
    const surfaces = await openGrid(NOW, sites()).run(getGenerationTool, {
      ...ASK,
      start: '2026-12-22',
      end: '2026-12-22',
    });
    const [, , pjm] = resultsIn(surfaces);
    expect(pjm).toMatchObject({
      requested: 'PJM',
      outcome: 'needs_eia_key',
      available_through: '2026-12-22T05:00:00Z',
      guidance:
        "EIA's keyless files run through 2026-12-22T05:00:00Z. Ask for a window ending by then, or have the operator of this server set a working EIA_API_KEY to add later hours. Even with a key, EIA's fuel mix runs only to about the end of yesterday.",
    });
  });
});

describe('Seattle’s wholesale price?', () => {
  it('is the western load point’s, in real time only', async () => {
    // OASIS's reply for eight western points at 12:00 on 2026-12-22.
    const grid = openGrid('2026-12-22T20:02:00Z', {
      [HOSTS.caisoOasis]: oasisHost(({ market }) =>
        market === 'real_time' ? fixtureBytes('caiso-realtime-20261222.zip') : noOasisData(),
      ),
    });
    const [realTime, dayAhead] = resultsIn(
      await grid.run(getPricesTool, { locations: ['Seattle'] }),
    );
    expect(realTime).toMatchObject({
      outcome: 'ok',
      location: { id: 'ELAP_SCL-APND', type: 'western_load_point', matched_on: 'city' },
      rows: [{ price: 37.26975, energy: 32.68934, congestion: 4.56734, loss: 0.01308, ghg: 0 }],
    });
    // Both were asked for, so there is nothing to call again for.
    expect(dayAhead).toMatchObject({
      outcome: 'no_data',
      market_type: 'day_ahead',
      guidance:
        'CAISO has no day-ahead prices for ELAP_SCL-APND in this window. See its real_time result or try another window.',
    });
  });
});

describe('The places also covered', () => {
  it('have Portland, Maine, on Maine’s zone, and Zone A by its id', async () => {
    const at = '2026-12-24T15:30Z';
    const grid = openGrid(at, {
      'www.iso-ne.com': isoneSite(),
      [HOSTS.nyiso]: nyisoSite(at),
    });
    const results = resultsIn(
      await grid.run(getPricesTool, {
        locations: ['Portland, Maine', 'NYISO:WEST'],
        market_type: 'day_ahead',
      }),
    );
    expect(results).toMatchObject([
      {
        outcome: 'ok',
        location: { id: '.Z.MAINE', matched_on: 'city' },
        rows: [
          {
            interval_start: '2026-12-24T15:00:00Z',
            price: priceAt(utc('2026-12-24T15:00Z'), '.Z.MAINE', 'day_ahead'),
          },
        ],
      },
      { outcome: 'ok', location: { id: 'NYISO:WEST', name: 'West zone (Zone A)' } },
    ]);
  });

  it('are each told apart, with no request', async () => {
    const grid = openGrid(NOW, {});
    const surfaces = await grid.run(getPricesTool, {
      locations: ['Los Angeles', 'Atlanta', 'Harris County, TX', 'West', 'Portland'],
    });
    const results = resultsIn(surfaces);
    expect(results.map(({ outcome }) => outcome)).toEqual([
      'ambiguous',
      'no_market',
      'ambiguous',
      'ambiguous',
      'ambiguous',
    ]);
    const candidates = results.map((result) => result.candidates as { id: string }[] | undefined);
    expect(candidates[0]?.map(({ id }) => id).toSorted()).toEqual([
      'DLAP_SCE-APND',
      'ELAP_LADWP-APND',
    ]);
    expect(results[1]).toMatchObject({ region: { id: 'SOCO' } });
    expect(candidates[2]?.map(({ id }) => id)).toEqual(['ERCO', 'MISO']);
    for (const candidate of candidates[2] ?? []) {
      expect((candidate as { utilities?: string[] }).utilities?.length).toBeGreaterThan(0);
    }
    expect(candidates[3]?.map(({ id }) => id)).toContain('NYISO:WEST');
    expect(candidates[4]?.map(({ id }) => id)).toContain('.Z.MAINE');
    expect(grid.asked()).toEqual([]);
  });
});
