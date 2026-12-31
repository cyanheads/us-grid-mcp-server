/**
 * @fileoverview What `stage: true` stores: the columns and values of each table, how tables stand
 * beside each other, how long they last, and what a caller hears when nothing was stored. The tables
 * are read back with SQL from the real store.
 * @module tests/services/canvas-bridge/staging
 */

import type { DataCanvas } from '@cyanheads/mcp-ts-core/canvas';
import { configurationError } from '@cyanheads/mcp-ts-core/errors';
import { createMockContext, type MockContextLogger } from '@cyanheads/mcp-ts-core/testing';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import {
  CanvasBridge,
  type PriceItem,
  type StageRequest,
} from '@/services/canvas-bridge/canvas-bridge.js';
import type { GenerationRow, LoadRow } from '@/services/grid/types.js';
import { utc } from '../../helpers/clock.js';
import { fixtureRows } from '../../helpers/fixtures.js';
import { gap, load, price, segment, series, sourceRef } from '../../helpers/series.js';
import { openTableStore, setCalendar, type TableStore } from '../../helpers/table-store.js';

const NEW_YORK = 'America/New_York';
const PHOENIX = 'America/Phoenix';

/** NYISO's day-ahead prices for the Capital zone on 2026-11-01, a day of 25 hours. */
const CAPITAL_DAY = fixtureRows('nyiso-dayahead-zone-20261101.csv').map(
  ([, , , usd, loss, congestion], hour) => ({
    startMs: utc('2026-11-01T04:00Z') + hour * 3_600_000,
    lengthSec: 3600,
    price: Number(usd),
    loss: Number(loss),
    // NYISO publishes it with the opposite sign.
    congestion: 0 - Number(congestion),
  }),
);

const capital = (changes: Partial<PriceItem> = {}): PriceItem => ({
  location: { id: 'CAPITL', market: 'NYISO', name: 'Capital (Zone F)' },
  marketType: 'day_ahead',
  series: series(CAPITAL_DAY),
  timeZone: NEW_YORK,
  ...changes,
});

const prices = (...items: PriceItem[]): StageRequest => ({
  kind: 'prices',
  items,
  queryParams: { locations: ['Zone F'], stage: true },
});

const onePrice = (id = 'CAPITL', usd = 34.77): StageRequest =>
  prices(
    capital({
      location: { id, market: 'NYISO', name: id },
      series: series([price('2026-11-01T04:00Z', 60, usd)]),
    }),
  );

const everyRow = { limit: 10_000, offset: 0 };

/** Every row of a SELECT, in a request of its own. */
const read = async (store: TableStore, sql: string): Promise<Record<string, unknown>[]> =>
  (await store.bridge.query(store.start(), sql, everyRow)).rows;

const namesIn = async (store: TableStore): Promise<string[]> =>
  (await store.bridge.describe(store.start())).map(({ name }) => name);

describe('a table of prices', () => {
  it('has the columns of the design, in order, each of its declared type', async () => {
    const store = openTableStore();
    const { name } = await store.stage(prices(capital()));
    const [types] = await read(store, `SELECT typeof(COLUMNS(*)) FROM ${name} LIMIT 1`);
    // `energy` and `ghg` have no value in any row, and are numbers all the same.
    expect(Object.entries(types ?? {})).toEqual([
      ['market', 'VARCHAR'],
      ['location_id', 'VARCHAR'],
      ['location_name', 'VARCHAR'],
      ['market_type', 'VARCHAR'],
      ['interval_start', 'TIMESTAMP'],
      ['interval_start_local', 'VARCHAR'],
      ['local_date', 'DATE'],
      ['local_hour', 'INTEGER'],
      ['minutes', 'DOUBLE'],
      ['price', 'DOUBLE'],
      ['energy', 'DOUBLE'],
      ['congestion', 'DOUBLE'],
      ['loss', 'DOUBLE'],
      ['ghg', 'DOUBLE'],
      ['source', 'VARCHAR'],
      ['basis', 'VARCHAR'],
      ['revision', 'VARCHAR'],
    ]);
  });

  it('holds every row read, with the figures the operator published', async () => {
    const store = openTableStore();
    const { name, row_count } = await store.stage(prices(capital()));
    expect(row_count).toBe(25);
    // Taken from the file with awk.
    expect(
      await read(
        store,
        `SELECT count(*)::INTEGER AS n, round(sum(price), 2) AS total, max(price) AS top, arg_max(interval_start_local, price) AS top_at FROM ${name}`,
      ),
    ).toEqual([{ n: 25, total: 841.63, top: 51.75, top_at: '2026-11-01T17:00:00-05:00' }]);
    expect(await read(store, `SELECT * FROM ${name} WHERE congestion <> 0`)).toEqual([
      {
        market: 'NYISO',
        location_id: 'CAPITL',
        location_name: 'Capital (Zone F)',
        market_type: 'day_ahead',
        interval_start: '2026-11-02 00:00:00',
        interval_start_local: '2026-11-01T19:00:00-05:00',
        local_date: '2026-11-01',
        local_hour: 19,
        minutes: 60,
        price: 51.57,
        energy: null,
        congestion: 6.1,
        loss: 2.74,
        ghg: null,
        source: 'NYISO',
        basis: 'market_result',
        revision: 'not_stated',
      },
    ]);
  });

  it('keeps the two passes of the repeated hour apart, and puts both on one local day', async () => {
    const store = openTableStore();
    const { name } = await store.stage(prices(capital()));
    expect(
      await read(
        store,
        `SELECT interval_start, interval_start_local, price FROM ${name} WHERE local_hour = 1 ORDER BY interval_start`,
      ),
    ).toEqual([
      {
        interval_start: '2026-11-01 05:00:00',
        interval_start_local: '2026-11-01T01:00:00-04:00',
        price: 33.3,
      },
      {
        interval_start: '2026-11-01 06:00:00',
        interval_start_local: '2026-11-01T01:00:00-05:00',
        price: 32.72,
      },
    ]);
    expect(
      await read(
        store,
        `SELECT local_date, count(*)::INTEGER AS rows, count(DISTINCT local_hour)::INTEGER AS hours FROM ${name} GROUP BY local_date`,
      ),
    ).toEqual([{ local_date: '2026-11-01', rows: 25, hours: 24 }]);
  });

  it('puts the hours around a spring change on the clock of the place', async () => {
    const store = openTableStore();
    // 2027-03-14 in New York goes from 01:59 to 03:00, at 07:00Z.
    const { name } = await store.stage(
      prices(
        capital({
          series: series([
            price('2027-03-14T04:00Z', 60, 1),
            price('2027-03-14T06:00Z', 60, 2),
            price('2027-03-14T07:00Z', 60, 3),
          ]),
        }),
      ),
    );
    expect(await read(store, `SELECT local_date, local_hour FROM ${name} ORDER BY price`)).toEqual([
      { local_date: '2027-03-13', local_hour: 23 },
      { local_date: '2027-03-14', local_hour: 1 },
      { local_date: '2027-03-14', local_hour: 3 },
    ]);
  });

  it('keeps rows of every length, down to part of a minute', async () => {
    const store = openTableStore();
    const { name } = await store.stage(
      prices(
        capital({
          marketType: 'real_time',
          series: series([
            price('2000-01-06T05:00Z', 5, 1),
            { ...price('2000-01-06T05:05Z', 1, 2), lengthSec: 90 },
          ]),
        }),
      ),
    );
    expect(await read(store, `SELECT minutes FROM ${name} ORDER BY price`)).toEqual([
      { minutes: 5 },
      { minutes: 1.5 },
    ]);
  });

  it('puts both market types side by side, so that an hourly spread is a self-join', async () => {
    const store = openTableStore();
    const realTime = series([
      price('2026-11-01T05:00Z', 60, 40.3),
      price('2026-11-01T06:00Z', 60, 30.72),
    ]);
    const { name } = await store.stage(
      prices(capital(), capital({ marketType: 'real_time', series: realTime })),
    );
    expect(
      await read(
        store,
        `SELECT rt.interval_start_local AS hour, round(rt.price - da.price, 2) AS spread
         FROM ${name} rt JOIN ${name} da USING (location_id, interval_start)
         WHERE rt.market_type = 'real_time' AND da.market_type = 'day_ahead' ORDER BY interval_start`,
      ),
    ).toEqual([
      { hour: '2026-11-01T01:00:00-04:00', spread: 7 },
      { hour: '2026-11-01T01:00:00-05:00', spread: -2 },
    ]);
  });

  it('stores a place once when two texts name it', async () => {
    const store = openTableStore();
    // "Zone F" and "CAPITL" in one call. Twice in the table, a self-join would give each hour 4 times.
    const { name, row_count } = await store.stage(prices(capital(), capital()));
    expect(row_count).toBe(25);
    expect(
      await read(
        store,
        `SELECT count(*)::INTEGER AS n FROM ${name} a JOIN ${name} b USING (location_id, interval_start)`,
      ),
    ).toEqual([{ n: 25 }]);
  });

  it('tells two places with one ID apart, by the id that the tools take', async () => {
    const store = openTableStore();
    const at = (market: 'NYISO' | 'SPP', usd: number) =>
      capital({
        location: { id: 'WEST', market, name: 'West' },
        series: series([price('2026-11-01T05:00Z', 60, usd)]),
      });
    const { name } = await store.stage(prices(at('NYISO', 20), at('SPP', 30)));
    expect(await read(store, `SELECT location_id, price FROM ${name} ORDER BY price`)).toEqual([
      { location_id: 'NYISO:WEST', price: 20 },
      { location_id: 'SPP:WEST', price: 30 },
    ]);
  });

  it('keeps a name exactly, whatever it would need in SQL or Markdown', async () => {
    const store = openTableStore();
    const NAMES = [
      `Coeur d'Alene "North"; DROP TABLE x; --`,
      'A|B*C_D <b>\\',
      'line one\nline two\ttab',
      'Cañon – “curly” ’ 電力',
      '',
      'NULL',
    ];
    const { name } = await store.stage(
      prices(
        ...NAMES.map((text, index) =>
          capital({
            location: { id: `X${index}`, market: 'NYISO', name: text },
            series: series([price('2026-11-01T05:00Z', 60, index)]),
          }),
        ),
      ),
    );
    expect(await read(store, `SELECT location_name FROM ${name} ORDER BY price`)).toEqual(
      NAMES.map((location_name) => ({ location_name })),
    );
    // A quote inside the text is doubled, as in any SQL.
    expect(
      await read(store, `SELECT price FROM ${name} WHERE location_name LIKE 'Coeur d''Alene%'`),
    ).toEqual([{ price: 0 }]);
  });
});

/** Rows of EIA's file for July to December 2026. Hours are named by their end there. */
const ARIZONA_LOAD: LoadRow[] = [
  load('2026-12-03T14:00Z', 60, {
    demandMw: 4963,
    dayAheadForecastMw: 4062,
    netInterchangeMw: -2042,
  }),
  load('2026-12-03T15:00Z', 60, {
    demandMw: 3695,
    dayAheadForecastMw: 3807,
    netInterchangeMw: -1342,
    estimated: true,
    reportedDemandMw: 12_899,
  }),
];
/** PJM's hours of 2026-12-22, with a forecast and nothing else yet. */
const PJM_LOAD: LoadRow[] = [
  load('2026-12-22T05:00Z', 60, { dayAheadForecastMw: 90_766 }),
  load('2026-12-22T06:00Z', 60, { dayAheadForecastMw: 90_119 }),
];

const ARIZONA = { key: 'AZPS', name: 'Arizona Public Service', timeZone: PHOENIX };
const PJM = { key: 'PJM', name: 'PJM Interconnection', timeZone: NEW_YORK };

describe('a table of demand', () => {
  it('leaves a value that a row lacks as NULL, in a number column from the first row on', async () => {
    const store = openTableStore();
    const { name, row_count } = await store.stage({
      kind: 'load',
      queryParams: {},
      // The rows without demand come first. A type taken from them would not be a number.
      items: [
        { region: PJM, series: series(PJM_LOAD) },
        { region: ARIZONA, series: series(ARIZONA_LOAD) },
      ],
    });
    expect(row_count).toBe(4);
    const values =
      'region_id, demand_mw, day_ahead_forecast_mw, latest_forecast_mw, error_mw, net_interchange_mw, estimated';
    expect(await read(store, `SELECT ${values} FROM ${name} ORDER BY interval_start`)).toEqual([
      {
        region_id: 'AZPS',
        demand_mw: 4963,
        day_ahead_forecast_mw: 4062,
        latest_forecast_mw: null,
        error_mw: 901,
        net_interchange_mw: -2042,
        estimated: false,
      },
      {
        region_id: 'AZPS',
        demand_mw: 3695,
        day_ahead_forecast_mw: 3807,
        latest_forecast_mw: null,
        // EIA replaced what was filed, so there is no measured demand to compare.
        error_mw: null,
        net_interchange_mw: -1342,
        estimated: true,
      },
      ...[90_766, 90_119].map((day_ahead_forecast_mw) => ({
        region_id: 'PJM',
        demand_mw: null,
        day_ahead_forecast_mw,
        latest_forecast_mw: null,
        error_mw: null,
        net_interchange_mw: null,
        estimated: false,
      })),
    ]);
    // An average skips what is missing, which it would not if missing were 0.
    expect(await read(store, `SELECT avg(demand_mw) AS mean FROM ${name}`)).toEqual([
      { mean: 4329 },
    ]);
    const [types] = await read(store, `SELECT typeof(COLUMNS(*)) FROM ${name} LIMIT 1`);
    expect(Object.entries(types ?? {})).toEqual([
      ['region_id', 'VARCHAR'],
      ['region_name', 'VARCHAR'],
      ['interval_start', 'TIMESTAMP'],
      ['interval_start_local', 'VARCHAR'],
      ['local_date', 'DATE'],
      ['local_hour', 'INTEGER'],
      ['minutes', 'DOUBLE'],
      ['demand_mw', 'DOUBLE'],
      ['day_ahead_forecast_mw', 'DOUBLE'],
      ['latest_forecast_mw', 'DOUBLE'],
      ['error_mw', 'DOUBLE'],
      ['net_interchange_mw', 'DOUBLE'],
      ['estimated', 'BOOLEAN'],
      ['missing_authorities', 'VARCHAR'],
      ['source', 'VARCHAR'],
      ['basis', 'VARCHAR'],
      ['revision', 'VARCHAR'],
    ]);
  });

  it('names a region by the id its result shows, and a sub-region by its own name', async () => {
    const store = openTableStore();
    const row = [load('2026-12-03T14:00Z', 60, { demandMw: 1 })];
    const { name } = await store.stage({
      kind: 'load',
      queryParams: {},
      items: [
        {
          region: { ...PJM, key: 'PJM:CE', subRegionName: 'Commonwealth Edison' },
          series: series(row),
        },
        // `SC` alone is South Carolina.
        { region: { key: 'SC', name: 'Santee Cooper', timeZone: NEW_YORK }, series: series(row) },
        { region: PJM, series: series(row) },
      ],
    });
    expect(
      await read(store, `SELECT region_id, region_name FROM ${name} ORDER BY region_id`),
    ).toEqual([
      { region_id: 'EIA:SC', region_name: 'Santee Cooper' },
      { region_id: 'PJM', region_name: 'PJM Interconnection' },
      { region_id: 'PJM:CE', region_name: 'Commonwealth Edison' },
    ]);
  });

  it('says on each row who published it, when an operator and EIA share a window', async () => {
    const store = openTableStore();
    const { name } = await store.stage({
      kind: 'load',
      queryParams: {},
      items: [
        {
          region: { key: 'NYIS', name: 'New York ISO', timeZone: NEW_YORK },
          series: {
            gaps: [],
            segments: [
              segment([load('2026-12-22T04:00Z', 60, { demandMw: 1 })], {
                basis: 'eia_adjusted',
                sources: [sourceRef({ source: 'EIA' })],
              }),
              segment([load('2026-12-22T05:00Z', 5, { demandMw: 2, latestForecastMw: 5 })], {
                basis: 'telemetry',
                revision: 'preliminary',
                sources: [sourceRef({ supplies: 'demand' }), sourceRef({ supplies: 'forecast' })],
              }),
            ],
          },
        },
      ],
    });
    expect(
      await read(
        store,
        `SELECT minutes, error_mw, source, basis, revision FROM ${name} ORDER BY interval_start`,
      ),
    ).toEqual([
      {
        minutes: 60,
        error_mw: null,
        source: 'EIA',
        basis: 'eia_adjusted',
        revision: 'not_stated',
      },
      // Without a day-ahead forecast, the error is against the latest one.
      { minutes: 5, error_mw: -3, source: 'NYISO', basis: 'telemetry', revision: 'preliminary' },
    ]);
  });
});

/** The same two hours of Arizona in EIA's file. Its net generation there is 2,921 and 11,557. */
const ARIZONA_MIX: GenerationRow[] = [
  {
    startMs: utc('2026-12-03T14:00Z'),
    lengthSec: 3600,
    mw: {
      coal: 985,
      natural_gas: 977,
      nuclear: 0,
      oil: 0,
      hydro: 0,
      solar: 54,
      wind: 402,
      battery: 523,
      other_storage: -47,
      other: 27,
    },
  },
  {
    startMs: utc('2026-12-03T15:00Z'),
    lengthSec: 3600,
    eiaTotalMw: 9_000,
    emissions: { pounds: 12_000_000, positiveMwh: 12_000 },
    importsMw: 1342,
    mw: {
      coal: 985,
      natural_gas: 1001,
      nuclear: 0,
      oil: 0,
      hydro: 0,
      solar: 6587,
      wind: 429,
      battery: 2640,
      other_storage: -112,
      other: 27,
    },
  },
];

describe('a table of generation', () => {
  it('has a column for every fuel, where 0 is a report and NULL is none', async () => {
    const store = openTableStore();
    const { name } = await store.stage({
      kind: 'generation',
      queryParams: {},
      items: [{ region: ARIZONA, series: series(ARIZONA_MIX) }],
    });
    const [first, second] = await read(store, `SELECT * FROM ${name} ORDER BY interval_start`);
    expect(first).toEqual({
      region_id: 'AZPS',
      region_name: 'Arizona Public Service',
      interval_start: '2026-12-03 14:00:00',
      interval_start_local: '2026-12-03T07:00:00-07:00',
      local_date: '2026-12-03',
      local_hour: 7,
      minutes: 60,
      natural_gas_mw: 977,
      coal_mw: 985,
      nuclear_mw: 0,
      wind_mw: 402,
      solar_mw: 54,
      hydro_mw: 0,
      pumped_storage_mw: null,
      battery_mw: 523,
      other_storage_mw: -47,
      oil_mw: 0,
      dual_fuel_mw: null,
      geothermal_mw: null,
      biomass_mw: null,
      other_mw: 27,
      unknown_mw: null,
      imports_mw: null,
      total_mw: 2921,
      eia_total_mw: null,
      co2_tonnes: null,
      co2_lb_per_mwh: null,
      missing_authorities: null,
      source: 'NYISO',
      basis: 'market_result',
      revision: 'not_stated',
    });
    // Imports stand beside the total, never in it.
    expect(second).toMatchObject({ imports_mw: 1342, total_mw: 11_557, eia_total_mw: 9_000 });
    expect(second).toMatchObject({
      co2_tonnes: expect.closeTo(5443.10844, 5),
      co2_lb_per_mwh: 1000,
    });
  });
});

describe('one table after another', () => {
  it('adds a second table and leaves the first as it was', async () => {
    setCalendar('2026-12-24T08:00:00Z');
    const store = openTableStore();
    const first = await store.stage(prices(capital()));
    vi.setSystemTime(utc('2026-12-24T08:05:00Z'));
    const second = await store.stage({
      kind: 'load',
      queryParams: { regions: ['NYIS'] },
      items: [
        {
          region: { key: 'NYIS', name: 'New York ISO', timeZone: NEW_YORK },
          series: series([load('2026-11-01T06:00Z', 60, { demandMw: 12_000 })]),
        },
      ],
    });
    expect(first.name).toMatch(/^df_[A-Z0-9]{5}_[A-Z0-9]{5}$/);
    expect(second.name).not.toBe(first.name);
    // Newest first, each with what it was asked for.
    expect(await store.bridge.describe(store.start())).toMatchObject([
      {
        name: second.name,
        kind: 'load',
        sourceTool: 'usgrid_get_load',
        queryParams: { regions: ['NYIS'] },
        rowCount: 1,
        createdAt: '2026-12-24T08:05:00.000Z',
      },
      {
        name: first.name,
        kind: 'prices',
        sourceTool: 'usgrid_get_prices',
        queryParams: { locations: ['Zone F'], stage: true },
        rowCount: 25,
        createdAt: '2026-12-24T08:00:00.000Z',
      },
    ]);
    expect(
      await read(
        store,
        `SELECT p.price, l.demand_mw FROM ${first.name} p JOIN ${second.name} l USING (interval_start)`,
      ),
    ).toEqual([{ price: 32.72, demand_mw: 12_000 }]);
  });

  it('stores the same request as a new table each time', async () => {
    const store = openTableStore();
    const { name: one } = await store.stage(onePrice());
    const { name: two } = await store.stage(onePrice());
    expect(two).not.toBe(one);
    expect(
      await read(store, `SELECT price FROM ${one} UNION ALL FROM (SELECT price FROM ${two})`),
    ).toHaveLength(2);
  });

  it('gives calls that arrive together a table each, in one store', async () => {
    const store = openTableStore();
    const stored = await Promise.all([1, 2, 3, 4].map((usd) => store.stage(onePrice('A', usd))));
    const union = stored.map(({ name }) => `SELECT price FROM ${name}`).join(' UNION ALL ');
    expect(await read(store, `${union} ORDER BY price`)).toEqual([
      { price: 1 },
      { price: 2 },
      { price: 3 },
      { price: 4 },
    ]);
    expect((await namesIn(store)).sort()).toEqual(stored.map(({ name }) => name).sort());
  });

  it('lists more tables than one page of the state holds', async () => {
    const store = openTableStore();
    const { name } = await store.stage(onePrice());
    const { state } = store.start();
    const record = await state.get<Record<string, unknown>>(`df-meta/${name}`);
    // The state gives 100 keys at a time. The same record under other names stands for more calls.
    const others = Array.from({ length: 120 }, (_, n) => `df_AAAAA_${String(n).padStart(5, '0')}`);
    for (const other of others) await state.set(`df-meta/${other}`, { ...record, name: other });
    expect((await namesIn(store)).sort()).toEqual([name, ...others].sort());
  });

  it("keeps one tenant's tables out of another's reach, by name too", async () => {
    const store = openTableStore();
    const { name } = await store.stage(onePrice());
    // This context has a state of its own, as another tenant's request does.
    const stranger = createMockContext({ tenantId: 'someone-else' });
    const reason = (sql: string) =>
      store.bridge.query(stranger, sql, everyRow).then(
        () => 'answered',
        (error) => error.data?.reason,
      );
    expect(await store.bridge.describe(stranger)).toEqual([]);
    expect(await reason(`SELECT * FROM ${name}`)).toBe('missing_table');
    expect(await store.bridge.drop(stranger, name)).toBe(false);
    // The same once they have a store of their own.
    await store.bridge.stage(stranger, onePrice('B', 9));
    expect(await reason(`SELECT * FROM ${name}`)).toBe('missing_table');
    expect(await store.bridge.drop(stranger, name)).toBe(false);
    expect(await read(store, `SELECT price FROM ${name}`)).toEqual([{ price: 34.77 }]);
  });
});

describe('whether a table is partial', () => {
  const partial = async (request: StageRequest): Promise<boolean | undefined> => {
    const store = openTableStore();
    await store.stage(request);
    return (await store.bridge.describe(store.start()))[0]?.partial;
  };
  const rows = [price('2026-11-01T05:00Z', 60, 1)];
  const hole = gap('2026-11-01T06:00Z', '2026-11-01T07:00Z', 'upstream_unavailable');

  it('is not when everything published so far was read', async () => {
    const ahead = gap('2026-11-01T06:00Z', '2026-11-02T05:00Z', 'not_published_yet');
    expect(await partial(prices(capital({ series: series(rows) })))).toBe(false);
    expect(await partial(prices(capital({ series: series(rows, [ahead]) })))).toBe(false);
  });

  it('is with a hole, unless EIA filled it', async () => {
    expect(await partial(prices(capital({ series: series(rows, [hole]) })))).toBe(true);
    expect(
      await partial(prices(capital({ series: series(rows, [{ ...hole, filledBy: 'EIA' }]) }))),
    ).toBe(false);
  });

  it('is when one of the places asked for has no rows at all', async () => {
    const empty = capital({
      location: { id: 'LONGIL', market: 'NYISO', name: 'Long Island (Zone K)' },
      series: series([], [hole]),
    });
    expect(await partial(prices(capital({ series: series(rows) }), empty))).toBe(true);
  });
});

describe('how long a table lasts', () => {
  const answers = (store: TableStore, name: string) =>
    store.bridge.query(store.start(), `SELECT price FROM ${name}`, everyRow).then(
      ({ rows }) => rows,
      (error) => error.data?.reason,
    );

  it('is 24 hours, to the millisecond it was told', async () => {
    setCalendar('2026-12-24T08:00:00Z');
    const store = openTableStore();
    const { expires_at, name } = await store.stage(onePrice());
    expect(expires_at).toBe('2026-12-25T08:00:00.000Z');
    // Its use an hour before the end doesn't move the end.
    vi.setSystemTime(utc('2026-12-25T07:00:00Z'));
    expect(await answers(store, name)).toEqual([{ price: 34.77 }]);
    vi.setSystemTime(utc('2026-12-25T07:59:59.999Z'));
    expect(await answers(store, name)).toEqual([{ price: 34.77 }]);
    expect(await store.bridge.describe(store.start())).toMatchObject([
      { name, expiresAt: '2026-12-25T08:00:00.000Z' },
    ]);
    vi.setSystemTime(utc('2026-12-25T08:00:00Z'));
    expect(await answers(store, name)).toBe('missing_table');
    expect(await namesIn(store)).toEqual([]);
    expect(await store.bridge.drop(store.start(), name)).toBe(false);
  });

  it('runs out for each table on its own', async () => {
    setCalendar('2026-12-24T08:00:00Z');
    const store = openTableStore();
    const first = await store.stage(onePrice('A', 1));
    vi.setSystemTime(utc('2026-12-24T20:00:00Z'));
    const second = await store.stage(onePrice('B', 2));
    vi.setSystemTime(utc('2026-12-25T09:00:00Z'));
    expect(await answers(store, first.name)).toBe('missing_table');
    expect(await answers(store, second.name)).toEqual([{ price: 2 }]);
    expect(await namesIn(store)).toEqual([second.name]);
  });

  it('is not cut short by the sweep of the store', async () => {
    vi.useFakeTimers({
      now: utc('2026-12-24T08:00:00Z'),
      toFake: ['Date', 'setInterval', 'clearInterval'],
    });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const store = openTableStore({ env: { CANVAS_SWEEPER_INTERVAL_MS: '3600000' } });
    const { name } = await store.stage(onePrice());
    await vi.advanceTimersByTimeAsync(23.5 * 3_600_000);
    expect(await answers(store, name)).toEqual([{ price: 34.77 }]);
  });

  it('leaves no record behind, even if tables are only ever stored', async () => {
    setCalendar('2026-12-24T08:00:00Z');
    const store = openTableStore();
    await store.stage(onePrice('A', 1));
    vi.setSystemTime(utc('2026-12-25T07:00:00Z'));
    const second = await store.stage(onePrice('B', 2));
    vi.setSystemTime(utc('2026-12-25T09:00:00Z'));
    const third = await store.stage(onePrice('C', 3));
    const { items } = await store.start().state.list('df-meta/');
    expect(items.map(({ key }) => key).sort()).toEqual(
      [second, third].map(({ name }) => `df-meta/${name}`).sort(),
    );
  });

  it('is shorter near the end of the store, which lasts 7 days whatever is in it', async () => {
    setCalendar('2026-12-24T08:00:00Z');
    const store = openTableStore();
    // Used every 20 hours, it is never idle for the 24 that would end it sooner.
    for (let hour = 0; hour < 160; hour += 20) {
      vi.setSystemTime(utc('2026-12-24T08:00:00Z') + hour * 3_600_000);
      await store.stage(onePrice());
    }
    vi.setSystemTime(utc('2026-12-30T20:00:00Z'));
    const last = await store.stage(onePrice('A', 5));
    expect(last.expires_at).toBe('2026-12-31T08:00:00.000Z');
    vi.setSystemTime(utc('2026-12-31T07:59:59Z'));
    expect(await answers(store, last.name)).toEqual([{ price: 5 }]);
    vi.setSystemTime(utc('2026-12-31T08:00:00Z'));
    expect(await answers(store, last.name)).toBe('missing_table');
    // The next one starts a new store with a full life.
    const next = await store.stage(onePrice('B', 6));
    expect(next.expires_at).toBe('2027-01-01T08:00:00.000Z');
    expect(await namesIn(store)).toEqual([next.name]);
  });

  it('ends with the process, though the state can outlive it', async () => {
    const before = openTableStore();
    const { name } = await before.stage(onePrice());
    const after = openTableStore();
    const ctx = before.start();
    // The new process finds the old one's records and none of its tables.
    expect(await after.bridge.describe(ctx)).toEqual([]);
    expect(await after.bridge.describe(ctx, name)).toEqual([]);
    const next = await after.bridge.stage(before.start(), onePrice('B', 2));
    expect(await after.bridge.describe(ctx)).toMatchObject([
      { name: next.stored && next.dataset.name, rowCount: 1 },
    ]);
  });
});

describe('a full store', () => {
  /** Tables of one row, a minute apart, the oldest first. */
  async function storeEach(store: TableStore, count: number): Promise<string[]> {
    const names: string[] = [];
    for (let n = 0; n < count; n++) {
      vi.setSystemTime(utc('2026-12-24T08:00:00Z') + n * 60_000);
      names.push((await store.stage(onePrice(`Z${n}`, n))).name);
    }
    return names;
  }

  /** Has the record of a table say that it holds so many rows. */
  async function recordRows(store: TableStore, name: string, rowCount: number): Promise<void> {
    const { state } = store.start();
    const record = await state.get<Record<string, unknown>>(`df-meta/${name}`);
    await state.set(`df-meta/${name}`, { ...record, rowCount });
  }

  it('keeps the 200 newest tables', async () => {
    setCalendar('2026-12-24T08:00:00Z');
    const store = openTableStore();
    const [first = '', second = ''] = await storeEach(store, 2);
    const { state } = store.start();
    const record = await state.get<Record<string, unknown>>(`df-meta/${second}`);
    // The same record under other names stands for more calls, all after the first one.
    const others = Array.from({ length: 197 }, (_, n) => `df_AAAAA_${String(n).padStart(5, '0')}`);
    for (const other of others) await state.set(`df-meta/${other}`, { ...record, name: other });

    vi.setSystemTime(utc('2026-12-24T12:00:00Z'));
    const { name: last } = await store.stage(onePrice('LAST', 5));
    expect(await namesIn(store)).toHaveLength(200);
    expect(await read(store, `SELECT price FROM ${first}`)).toEqual([{ price: 0 }]);

    vi.setSystemTime(utc('2026-12-24T13:00:00Z'));
    const { name: next } = await store.stage(onePrice('NEXT', 6));
    expect((await namesIn(store)).sort()).toEqual([next, last, second, ...others].sort());
    expect(await read(store, `SELECT price FROM ${second}`)).toEqual([{ price: 1 }]);
    await expect(read(store, `SELECT price FROM ${first}`)).rejects.toMatchObject({
      data: { reason: 'missing_table' },
    });
  });

  it('keeps the newest tables that have 2,000,000 rows together', async () => {
    setCalendar('2026-12-24T08:00:00Z');
    const store = openTableStore();
    const [oldest = '', middle = '', newest = ''] = await storeEach(store, 3);
    await recordRows(store, oldest, 500_000);
    await recordRows(store, middle, 1_000_000);
    await recordRows(store, newest, 499_999);
    vi.setSystemTime(utc('2026-12-24T12:00:00Z'));
    // With this one row, all four have 2,000,000.
    const fourth = await store.stage(onePrice('FOURTH', 5));
    expect(await namesIn(store)).toEqual([fourth.name, newest, middle, oldest]);
    vi.setSystemTime(utc('2026-12-24T13:00:00Z'));
    const fifth = await store.stage(onePrice('FIFTH', 6));
    expect(await namesIn(store)).toEqual([fifth.name, fourth.name, newest, middle]);
  });

  it('leaves room for the new table before it is stored, however many old ones that takes', async () => {
    setCalendar('2026-12-24T08:00:00Z');
    const store = openTableStore();
    const names = await storeEach(store, 4);
    for (const name of names) await recordRows(store, name, 666_666);
    vi.setSystemTime(utc('2026-12-24T12:00:00Z'));
    const hours = Array.from({ length: 3 }, (_, hour) =>
      price(new Date(utc('2026-11-01T04:00Z') + hour * 3_600_000).toISOString(), 60, hour),
    );
    const { name } = await store.stage(prices(capital({ series: series(hours) })));
    expect(await namesIn(store)).toEqual([name, names[3], names[2]]);
  });
});

describe('dropping a table', () => {
  it('removes that one, once, in any letter case', async () => {
    const store = openTableStore();
    const kept = await store.stage(onePrice('A', 1));
    const gone = await store.stage(onePrice('B', 2));
    const drop = (name: string) => store.bridge.drop(store.start(), name);
    expect(await drop(` ${gone.name.toLowerCase()} `)).toBe(true);
    expect(await drop(gone.name)).toBe(false);
    expect(await namesIn(store)).toEqual([kept.name]);
    await expect(read(store, `SELECT * FROM ${gone.name}`)).rejects.toMatchObject({
      data: { reason: 'missing_table' },
    });
    expect(await read(store, `SELECT price FROM ${kept.name}`)).toEqual([{ price: 1 }]);
  });

  it('refuses text that is no table name, such as a piece of SQL', async () => {
    const store = openTableStore();
    const { name } = await store.stage(onePrice());
    for (const text of [`${name}; DROP TABLE ${name}`, `"${name}"`, 'canvas-id', '../x', '']) {
      expect(await store.bridge.drop(store.start(), text)).toBe(false);
    }
    expect(await namesIn(store)).toEqual([name]);
  });
});

describe('finding a table by name', () => {
  it('takes any letter case and stray spaces, and nothing else', async () => {
    const store = openTableStore();
    const { name } = await store.stage(onePrice());
    await store.stage(onePrice('B', 2));
    const found = async (text: string) =>
      (await store.bridge.describe(store.start(), text)).map((table) => table.name);
    expect(await found(name)).toEqual([name]);
    expect(await found(` ${name.toLowerCase()}\n`)).toEqual([name]);
    for (const text of ['df_ZZZZZ_ZZZZZ', name.slice(0, -1), `${name}A`, 'prices', '%', '']) {
      expect(await found(text)).toEqual([]);
    }
  });
});

describe('when nothing is stored', () => {
  it('says that no rows were read, and opens no store for it', async () => {
    const store = openTableStore();
    const empty = capital({
      series: series([], [gap('2026-11-01T04:00Z', '2026-11-02T05:00Z', 'missing_upstream')]),
    });
    for (const request of [prices(), prices(empty)]) {
      expect(await store.bridge.stage(store.start(), request)).toEqual({
        stored: false,
        notice: 'No table was stored: no rows were read.',
      });
    }
    expect(store.canvas?.countForTenant(store.start())).toBe(0);
  });

  it('says that staging is off, where it is', async () => {
    const store = openTableStore({ provider: 'none' });
    expect(store.bridge.isAvailable).toBe(false);
    expect(await store.bridge.stage(store.start(), prices(capital()))).toEqual({
      stored: false,
      notice:
        'No table was stored: staged tables are not available on this server. Page through the rows with limit and offset instead.',
    });
    expect(await store.bridge.describe(store.start())).toEqual([]);
    expect(await store.bridge.drop(store.start(), 'df_AB12C_3DE4F')).toBe(false);
  });

  it('says the same where DuckDB is not installed', async () => {
    const without = {
      acquireShared: async () => {
        throw configurationError('DuckDB canvas requires @duckdb/node-api.');
      },
    } as unknown as DataCanvas;
    const store = openTableStore();
    const result = await new CanvasBridge(without, true).stage(store.start(), prices(capital()));
    expect(result).toEqual({
      stored: false,
      notice:
        'No table was stored: staged tables are not available on this server. Page through the rows with limit and offset instead.',
    });
  });

  it('answers when the store fails, logs why, and leaves no table behind', async () => {
    const store = openTableStore();
    const { name } = await store.stage(onePrice());
    const ctx = store.start();
    const { state } = ctx;
    const full = {
      ...state,
      set: async () => {
        throw new Error('No space left on device');
      },
    };
    Object.defineProperty(ctx, 'state', { value: Object.setPrototypeOf(full, state) });
    expect(await store.bridge.stage(ctx, prices(capital()))).toEqual({
      stored: false,
      notice:
        'No table was stored: the table store failed. The rows in this result are not affected. Send the call again to retry, or page with limit and offset.',
    });
    expect((ctx.log as unknown as MockContextLogger).calls).toMatchObject([
      { level: 'warning', msg: 'Staging failed' },
    ]);
    expect(await namesIn(store)).toEqual([name]);
  });
});

describe('a caller who leaves', () => {
  it('gets their own cancellation back, not a notice, before and during the storing', async () => {
    const store = openTableStore();
    await store.stage(onePrice());
    const gone = new DOMException('The caller left.', 'AbortError');
    await expect(
      store.bridge.stage(store.start({ signal: AbortSignal.abort(gone) }), prices(capital())),
    ).rejects.toBe(gone);

    const caller = new AbortController();
    const leaving = capital();
    // They leave while the rows are being taken.
    const rows = [...CAPITAL_DAY];
    Object.defineProperty(rows, 3, {
      get() {
        caller.abort(gone);
        return CAPITAL_DAY[3];
      },
    });
    await expect(
      store.bridge.stage(
        store.start({ signal: caller.signal }),
        prices({ ...leaving, series: { gaps: [], segments: [segment(rows)] } }),
      ),
    ).rejects.toBe(gone);
    expect(await namesIn(store)).toHaveLength(1);
  });
});

describe('who may list tables', () => {
  it('is everyone but callers over open HTTP, who all share one store', () => {
    expect(openTableStore({ transport: 'stdio', auth: 'none' }).bridge.canList).toBe(true);
    expect(openTableStore({ transport: 'http', auth: 'jwt' }).bridge.canList).toBe(true);
    expect(openTableStore({ transport: 'http', auth: 'none' }).bridge.canList).toBe(false);
  });
});
