/**
 * @fileoverview The wind and solar forecasts of ERCOT and SPP beside the fuel mix, through the
 * generation tool, from the reports both had on the evening of 2026-12-23: which hours have a
 * forecast, whose it is, what is said when one can't be read, and that a stored table has none of it.
 * @module tests/mcp-server/tools/definitions/get-generation-forecasts
 */

import { describe, expect, it } from 'vitest';
import { dataframeDescribeTool } from '@/mcp-server/tools/definitions/dataframe-describe.tool.js';
import { dataframeQueryTool } from '@/mcp-server/tools/definitions/dataframe-query.tool.js';
import { getGenerationTool } from '@/mcp-server/tools/definitions/get-generation.tool.js';
import { restoreClockAfterEach, utc, withoutZeroSeconds } from '../../../helpers/clock.js';
import { fixtureBytes, fixtureRows, fixtureText } from '../../../helpers/fixtures.js';
import { after as delayed, type Site, steps } from '../../../helpers/market.js';
import { type PortalFile, sppSite } from '../../../helpers/spp-portal.js';
import { only } from '../../../helpers/surfaces.js';
import { openTableStore, setCalendar } from '../../../helpers/table-store.js';
import { checkedData, ERCOT_HOST, ercotHost } from '../../../helpers/tool-sites.js';
import { down } from '../../../helpers/upstream.js';
import { type Grid, HOSTS, openGrid } from '../../../helpers/whole-grid.js';

restoreClockAfterEach();

/** 22:59 on a Wednesday in Texas and Oklahoma, when SPP's files were saved. */
const NOW = '2026-12-24T04:59Z';
/** The hour before midnight's, up to the end of tomorrow, since no end is sent. */
const ASK = { start: '2026-12-23T22:00', include_forecast: true };
const WINDOW = { start: '2026-12-24T04:00:00Z', end: '2026-12-25T06:00:00Z' };
const HOURS = steps('2026-12-24T04:00Z', '2026-12-25T06:00Z', 60);

interface Gap {
  end: string;
  reason: string;
  start: string;
}
interface ForecastRow {
  forecast: string;
  interval_start: string;
  interval_start_local: string;
  minutes: number;
  solar_mw?: number;
  wind_mw?: number;
}
interface Result {
  forecast_gaps?: Gap[];
  forecast_outcome?: string;
  forecast_rows?: ForecastRow[];
  forecast_rows_total?: number;
  forecast_sources?: Record<string, unknown>[];
  gaps?: Gap[];
  guidance?: string;
  next_start?: string;
  outcome: string;
  rows?: { interval_start: string; mw: Record<string, number>; total_mw: number }[];
  rows_total?: number;
  sources?: Record<string, unknown>[];
}
interface Generation {
  dataset?: { name: string; row_count: number };
  next_offset?: number;
  results: Result[];
}

const generationIn = checkedData<Generation>;
async function readOne(grid: Grid, input: Record<string, unknown>): Promise<Result> {
  return only(generationIn(await grid.run(getGenerationTool, { ...ASK, ...input })));
}

/** What a forecast row says, without the times that repeat its start. */
const shown = ({ forecast, interval_start, solar_mw, wind_mw }: ForecastRow) => [
  withoutZeroSeconds(interval_start),
  forecast,
  wind_mw,
  solar_mw,
];

/* ── The reports ────────────────────────────────────────────────────── */

/** ERCOT's dashboard at 21:55 on 2026-12-23, with today and tomorrow. */
const WIND_SOLAR = fixtureText('ercot-wind-solar-20261223.json');
/** Its fuel mix from 22:00 to 22:50, out of the two days it had at 22:51. */
const FUEL_MIX = fixtureText('ercot-fuel-mix-20261223.json');
const ercot = ercotHost({
  dashboards: { 'combine-wind-solar': WIND_SOLAR, 'fuel-mix': FUEL_MIX },
});
/** The same site, but for the forecast. */
const ercotWithout: Site = (url, request) =>
  url.pathname.includes('combine-wind-solar') ? down(url, request) : ercot(url, request);

/** The forecast that SPP made at 22:00 on 2026-12-23, cut to the hours up to 01:00 on the 25th. */
const NEWEST = 'midterm-resource-forecast/2026/12/23/OP-MTRF-202612232200.csv';
/**
 * Where the forecast made at 10:00 is, which is the day-ahead one for the 24th. The one saved nearest
 * to it is that of 22:00 the evening before, so its rows stand here.
 */
const MORNING = 'midterm-resource-forecast/2026/12/23/OP-MTRF-202612231000.csv';
/** The day-ahead forecast for the 23rd, which isn't there in these tests unless one says so. */
const MORNING_BEFORE = 'midterm-resource-forecast/2026/12/22/OP-MTRF-202612221000.csv';
const TWO_HOURS = 'generation-mix-historical/SPP/GenMix2Hour_SPP.csv';

const spp = (others: Record<string, PortalFile> = {}): Site =>
  sppSite({
    [TWO_HOURS]: fixtureBytes('spp-mix-20261223-evening.csv'),
    [NEWEST]: fixtureBytes('spp-wind-solar-20261223-2200.csv'),
    [MORNING]: fixtureBytes('spp-wind-solar-20261222-2200.csv'),
    [MORNING_BEFORE]: undefined,
    ...others,
  });

/** Rows of an area in one of SPP's files, by the UTC start of the hour. */
function sppHours(name: string, area: string): Map<string, [wind: number, solar: number]> {
  return new Map(
    fixtureRows(name).flatMap(([, gmtEnd = '', wind, solar, baa]) => {
      if (baa !== area) return [];
      const start = new Date(Date.parse(`${gmtEnd} UTC`) - 3_600_000).toISOString();
      return [[`${start.slice(0, 16)}Z`, [Number(wind), Number(solar)]] as const];
    }),
  );
}

/* ── ERCOT ──────────────────────────────────────────────────────────── */

describe('ERCOT’s forecast', () => {
  const open = () => openGrid(NOW, { [ERCOT_HOST]: ercot });

  it('has the day-ahead one and the latest one for every hour through tomorrow, in MW', async () => {
    const result = await readOne(open(), { regions: ['ERCOT'], limit: 100 });
    expect(result).toMatchObject({
      outcome: 'ok',
      window: WINDOW,
      // 55 minutes of the hour in progress, which stands beside the forecast for it.
      rows: [{ interval_start: '2026-12-24T04:00:00Z', minutes: 55 }],
      rows_total: 1,
      gaps: [{ start: '2026-12-24T04:55:00Z', end: WINDOW.end, reason: 'not_published_yet' }],
      forecast_outcome: 'ok',
      forecast_rows_total: 52,
      forecast_gaps: [],
    });
    expect(result).not.toHaveProperty('guidance');

    // The dashboard's own figures, found by the end of the hour that it stamps them with.
    const { currentDay, nextDay } = JSON.parse(WIND_SOLAR) as Record<
      'currentDay' | 'nextDay',
      { data: Record<string, Record<string, number>> }
    >;
    const byEnd = { ...currentDay.data, ...nextDay.data };
    expect(result.forecast_rows?.map(shown)).toEqual(
      HOURS.flatMap((start) => {
        const hour = byEnd[utc(start) + 3_600_000];
        return [
          [start, 'day_ahead', hour?.stwpfDayAhead, hour?.stppfDayAhead],
          [start, 'latest', hour?.stwpf, hour?.stppf],
        ];
      }),
    );
    // The hour that ends at 15:00 tomorrow, read off the dashboard.
    expect(result.forecast_rows?.slice(32, 34)).toEqual([
      {
        interval_start: '2026-12-24T20:00:00Z',
        interval_start_local: '2026-12-24T14:00:00-06:00',
        minutes: 60,
        forecast: 'day_ahead',
        wind_mw: 11_302,
        solar_mw: 28_270,
      },
      {
        interval_start: '2026-12-24T20:00:00Z',
        interval_start_local: '2026-12-24T14:00:00-06:00',
        minutes: 60,
        forecast: 'latest',
        wind_mw: 11_960,
        solar_mw: 28_109,
      },
    ]);
  });

  it('names its own report, apart from that of the mix', async () => {
    const result = await readOne(open(), { regions: ['Texas'] });
    expect(result.forecast_sources).toEqual([
      {
        source: 'ERCOT',
        report: 'Combined wind and solar',
        url: 'https://www.ercot.com/api/1/services/read/dashboards/combine-wind-solar.json',
        published_at: '2026-12-24T03:55:12Z',
        retrieved_at: '2026-12-24T04:59:00Z',
        basis: 'forecast',
        revision: 'not_stated',
        native_minutes: 60,
        ...WINDOW,
      },
    ]);
    expect(result.sources).toMatchObject([
      {
        report: 'Fuel mix',
        url: 'https://www.ercot.com/api/1/services/read/dashboards/fuel-mix.json',
        basis: 'telemetry',
        native_minutes: 5,
        start: WINDOW.start,
        end: '2026-12-24T04:55:00Z',
      },
    ]);
  });

  it('is paged to its end after the mix has none left, with no row lost or repeated', async () => {
    const grid = open();
    const rows: ForecastRow[] = [];
    const counts: number[] = [];
    let offset: number | undefined = 0;
    while (offset !== undefined) {
      const page: Generation = generationIn(
        await grid.run(getGenerationTool, { ...ASK, regions: ['ERCOT'], limit: 20, offset }),
      );
      rows.push(...(page.results[0]?.forecast_rows ?? []));
      counts.push(page.results[0]?.rows?.length ?? 0);
      offset = page.next_offset;
    }
    expect(counts).toEqual([1, 0, 0]);
    expect(rows.map(({ interval_start }) => withoutZeroSeconds(interval_start))).toEqual(
      HOURS.flatMap((hour) => [hour, hour]),
    );
  });

  it('is of the days it has, and says of the days after them that they are to come', async () => {
    const result = await readOne(open(), { regions: ['ERCOT'], end: '2026-12-26' });
    expect(result).toMatchObject({
      forecast_outcome: 'ok',
      forecast_rows_total: 52,
      forecast_gaps: [
        { start: '2026-12-25T06:00:00Z', end: '2026-12-27T06:00:00Z', reason: 'not_published_yet' },
      ],
    });
    // Nothing in tomorrow has been generated, and its forecast is what there is to read.
    const ahead = await readOne(open(), {
      regions: ['ERCOT'],
      start: '2026-12-24',
      end: '2026-12-24',
    });
    expect(ahead).toMatchObject({ outcome: 'no_data', forecast_outcome: 'ok' });
    expect(ahead.guidance).toMatch(/still to come.*forecast_rows has the wind and solar forecast/);
    expect(ahead.guidance).not.toMatch(/again/i);
    // The hours before today were on a dashboard that has moved on since.
    const past = await readOne(open(), {
      regions: ['ERCOT'],
      start: '2026-12-22T22:00',
      end: '2026-12-23T02:00',
    });
    expect(past).toMatchObject({
      forecast_outcome: 'partial',
      forecast_rows_total: 4,
      forecast_gaps: [
        { start: '2026-12-23T04:00:00Z', end: '2026-12-23T06:00:00Z', reason: 'before_history' },
      ],
    });
    expect(past.guidance).toContain(
      'Wind and solar forecast: ERCOT starts at 2026-12-23T06:00:00Z',
    );
  });

  it('that fails leaves the mix whole, and is what the guidance is about', async () => {
    const grid = openGrid(NOW, { [ERCOT_HOST]: ercotWithout });
    const result = await readOne(grid, { regions: ['ERCOT'] });
    expect(result).toMatchObject({
      outcome: 'ok',
      rows_total: 1,
      forecast_outcome: 'upstream_unavailable',
      forecast_rows: [],
      forecast_rows_total: 0,
      forecast_sources: [],
      forecast_gaps: [{ ...WINDOW, reason: 'upstream_unavailable' }],
      guidance:
        'Wind and solar forecast: ERCOT did not answer. Call again for this item in a few minutes.',
    });
    // The mean of the eleven intervals, as the mix has them.
    const intervals = Object.values(
      (JSON.parse(FUEL_MIX) as { data: Record<string, Record<string, { Wind: { gen: number } }>> })
        .data['2026-12-23'] ?? {},
    );
    expect(intervals).toHaveLength(11);
    const wind = intervals.reduce((sum, { Wind }) => sum + Wind.gen, 0) / 11;
    expect(result.rows?.[0]?.mw.wind).toBeCloseTo(wind, 3);
  });
});

/* ── SPP ────────────────────────────────────────────────────────────── */

describe('SPP’s forecast', () => {
  it('is that of the morning before and the newest, for the area asked for', async () => {
    const grid = openGrid(NOW, { [HOSTS.spp]: spp() });
    for (const [region, area] of [
      ['SPP', 'SPP'],
      ['SWPW', 'SWPW'],
    ] as const) {
      const result = await readOne(grid, { regions: [region], limit: 100 });
      const early = sppHours('spp-wind-solar-20261222-2200.csv', area);
      const newest = sppHours('spp-wind-solar-20261223-2200.csv', area);
      const row = (start: string, forecast: string, hours: typeof early) => [
        start,
        forecast,
        ...(hours.get(start) ?? []),
      ];
      // The day-ahead forecast of the 23rd is missing, and the newest one covers its last two hours.
      expect(result.forecast_rows?.map(shown)).toEqual([
        ...HOURS.slice(0, 2).map((start) => row(start, 'latest', newest)),
        ...HOURS.slice(2).flatMap((start) => [
          row(start, 'day_ahead', early),
          row(start, 'latest', newest),
        ]),
      ]);
      expect(result).toMatchObject({
        forecast_outcome: 'ok',
        forecast_rows_total: 50,
        forecast_gaps: [],
      });
    }
  });

  it('is in MW, by the hour that its label ends', async () => {
    const grid = openGrid(NOW, { [HOSTS.spp]: spp() });
    const result = await readOne(grid, { regions: ['Southwest Power Pool'], limit: 100 });
    // The lines of both files for 12/24/2026 19:00:00 GMT.
    expect(
      result.forecast_rows?.filter(({ interval_start }) => interval_start.includes('24T18:00')),
    ).toEqual([
      {
        interval_start: '2026-12-24T18:00:00Z',
        interval_start_local: '2026-12-24T12:00:00-06:00',
        minutes: 60,
        forecast: 'day_ahead',
        wind_mw: 21_062.42,
        solar_mw: 2_365.45,
      },
      {
        interval_start: '2026-12-24T18:00:00Z',
        interval_start_local: '2026-12-24T12:00:00-06:00',
        minutes: 60,
        forecast: 'latest',
        wind_mw: 22_183.38,
        solar_mw: 2_343.33,
      },
    ]);
  });

  it('names a report for each of the two, apart from that of the mix', async () => {
    const grid = openGrid(NOW, { [HOSTS.spp]: spp() });
    const result = await readOne(grid, { regions: ['SPP'] });
    const portal = 'https://portal.spp.org/file-browser-api/download/';
    const source = { source: 'SPP', basis: 'forecast', native_minutes: 60, ...WINDOW };
    expect(result.forecast_sources).toHaveLength(2);
    expect(result.forecast_sources).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          ...source,
          report: 'SPP wind and solar forecast, 2026-12-23 22:00 Central',
          url: `${portal}midterm-resource-forecast?path=%2F2026%2F12%2F23%2FOP-MTRF-202612232200.csv`,
        }),
        expect.objectContaining({
          ...source,
          report: 'SPP wind and solar forecast, 2026-12-23 10:00 Central',
          url: `${portal}midterm-resource-forecast?path=%2F2026%2F12%2F23%2FOP-MTRF-202612231000.csv`,
        }),
      ]),
    );
    expect(result.sources).toMatchObject([
      { source: 'SPP', basis: 'telemetry', native_minutes: 5 },
    ]);
  });

  it('that fails leaves the mix whole, and is what the guidance is about', async () => {
    const files = { [NEWEST]: down, [MORNING]: down, [MORNING_BEFORE]: down };
    const grid = openGrid(NOW, { [HOSTS.spp]: spp(files) });
    const result = await readOne(grid, { regions: ['SPP'], interval: 'native' });
    expect(result).toMatchObject({
      outcome: 'ok',
      rows_total: 11,
      forecast_outcome: 'upstream_unavailable',
      forecast_rows: [],
      forecast_gaps: [{ ...WINDOW, reason: 'upstream_unavailable' }],
      guidance:
        'Wind and solar forecast: SPP did not answer. Call again for this item in a few minutes.',
    });
    // The first row of the hour in the file: `Wind Self` at 04:05, where its interval ends.
    expect(result.rows?.[0]).toMatchObject({
      interval_start: '2026-12-24T04:00:00Z',
      mw: { wind: 21_998.6 },
    });
  });

  it.each([
    // The newest one covers all hours, but none of the 24th has its day-ahead one.
    ['day_ahead', MORNING, 'latest', { ...WINDOW, start: '2026-12-24T06:00:00Z' }],
    // No other is out for the two hours before midnight.
    ['latest', NEWEST, 'day_ahead', WINDOW],
  ] as const)('is not whole when the %s one alone fails', async (_, file, kept, missing) => {
    const grid = openGrid(NOW, { [HOSTS.spp]: spp({ [file]: down }) });
    const result = await readOne(grid, { regions: ['SPP'], limit: 100 });
    const kinds = new Set(
      result.forecast_rows
        ?.filter(({ interval_start }) => interval_start >= '2026-12-24T06')
        .map(({ forecast }) => forecast),
    );
    expect([...kinds]).toEqual([kept]);
    expect(result).toMatchObject({
      outcome: 'ok',
      forecast_outcome: 'partial',
      forecast_gaps: [{ ...missing, reason: 'upstream_unavailable' }],
      guidance: `Wind and solar forecast: SPP did not answer for ${missing.start} to ${missing.end}. Ask for that window again in a few minutes.`,
    });
  });

  it('is still there when the mix fails', async () => {
    const recent = 'generation-mix-historical/SPP/GenMix365_SPP.csv';
    const grid = openGrid(NOW, {
      [HOSTS.spp]: spp({ [TWO_HOURS]: down, [recent]: down }),
      [HOSTS.eiaFiles]: down,
    });
    const result = await readOne(grid, { regions: ['SPP'], limit: 100 });
    expect(result).toMatchObject({
      outcome: 'upstream_unavailable',
      rows: [],
      forecast_outcome: 'ok',
      forecast_rows_total: 50,
      guidance: 'SPP did not answer. Call again for this item in a few minutes.',
    });
  });
});

describe('SPP’s forecast for days gone by, a file for each', () => {
  const DAYS = { regions: ['SPP'], start: '2026-12-01', end: '2026-12-14', limit: 1000 };
  const isForecast = (url: URL): boolean => url.pathname.endsWith('/midterm-resource-forecast');

  it('says of several days that failed how many there are, and where they are listed', async () => {
    const madeOn = (day: string): string =>
      `midterm-resource-forecast/2026/12/${day}/OP-MTRF-202612${day}1000.csv`;
    const grid = openGrid(NOW, {
      [HOSTS.spp]: sppSite({ [madeOn('04')]: down, [madeOn('08')]: down }),
    });
    const result = await readOne(grid, DAYS);
    expect(result).toMatchObject({
      outcome: 'ok',
      forecast_outcome: 'partial',
      forecast_rows_total: 12 * 24,
      // The file of the day before is the one that has a day's forecast.
      forecast_gaps: [
        { start: '2026-12-05T06:00:00Z', end: '2026-12-06T06:00:00Z' },
        { start: '2026-12-09T06:00:00Z', end: '2026-12-10T06:00:00Z' },
      ],
      guidance:
        'Wind and solar forecast: SPP did not answer for 2026-12-05T06:00:00Z to 2026-12-06T06:00:00Z and 1 more span listed in forecast_gaps. Ask for those windows again in a few minutes.',
    });
  });

  it('goes on from next_start when its files take longer than a call has', async () => {
    // The mix is read at once. Of 25 forecasts six come at a time, each after 14 of 45 seconds.
    const site = sppSite();
    const grid = openGrid(NOW, {
      [HOSTS.spp]: async (url, request) => {
        const reply = await site(url, request);
        return isForecast(url) ? delayed(14_000, reply, request) : reply;
      },
    });
    const window = { ...DAYS, start: '2026-11-20' };
    const first = await readOne(grid, window);
    const stop = first.next_start ?? '';
    expect(first).toMatchObject({
      outcome: 'ok',
      rows_total: 25 * 24,
      gaps: [],
      forecast_outcome: 'partial',
      forecast_gaps: [{ start: stop, end: '2026-12-15T06:00:00Z', reason: 'time_budget' }],
      guidance: `Wind and solar forecast: Reading stopped at ${stop}. For the rest, call again for this item with start set to that time and the same end.`,
    });
    const rest = await readOne(grid, { ...window, start: stop });
    expect(rest).toMatchObject({ forecast_outcome: 'ok', forecast_gaps: [] });
    expect(rest).not.toHaveProperty('next_start');
    const rows = [first, rest].flatMap(({ forecast_rows = [] }) => forecast_rows);
    expect(rows.map(({ interval_start }) => withoutZeroSeconds(interval_start))).toEqual(
      steps('2026-11-20T06:00Z', '2026-12-15T06:00Z', 60),
    );
  });
});

/* ── Both ───────────────────────────────────────────────────────────── */

describe('both in one call', () => {
  const regions = ['ERCOT', 'SPP'];

  it('keep one’s forecast when the other’s fails', async () => {
    const grid = openGrid(NOW, { [ERCOT_HOST]: ercotWithout, [HOSTS.spp]: spp() });
    const { next_offset, results } = generationIn(
      await grid.run(getGenerationTool, { ...ASK, regions }),
    );
    expect(results.map(({ forecast_outcome, outcome }) => [outcome, forecast_outcome])).toEqual([
      ['ok', 'upstream_unavailable'],
      ['ok', 'ok'],
    ]);
    // ERCOT's hours could still come and shift the pages, so none is offered.
    expect(next_offset).toBeUndefined();
    expect(results[1]?.forecast_rows).toHaveLength(24);
  });

  it('store the mix alone, in a table without a column for a forecast', async () => {
    const grid = openGrid(NOW, { [ERCOT_HOST]: ercot, [HOSTS.spp]: spp() });
    const ask = { ...ASK, regions, interval: 'native' };
    await grid.run(getGenerationTool, ask);
    const store = openTableStore();
    setCalendar(NOW);
    const staged = await store.run(getGenerationTool, { ...ask, stage: true });
    const { dataset, results } = staged.structuredContent as unknown as Generation;
    expect(results.map(({ forecast_rows_total }) => forecast_rows_total)).toEqual([52, 50]);
    // Eleven intervals each, and none of the 102 forecasts.
    expect(dataset).toMatchObject({ row_count: 22 });

    const described = await store.run(dataframeDescribeTool, { name: dataset?.name });
    const { dataframes } = described.structuredContent as {
      dataframes: { columns: { name: string; type: string; unit?: string }[]; partial: boolean }[];
    };
    const columns = dataframes[0]?.columns ?? [];
    const FUEL_COLUMNS = [
      'natural_gas_mw',
      'coal_mw',
      'nuclear_mw',
      'wind_mw',
      'solar_mw',
      'hydro_mw',
      'pumped_storage_mw',
      'battery_mw',
      'other_storage_mw',
      'oil_mw',
      'dual_fuel_mw',
      'geothermal_mw',
      'biomass_mw',
      'other_mw',
      'unknown_mw',
    ];
    expect(columns.map(({ name }) => name).toSorted()).toEqual(
      [
        'region_id',
        'region_name',
        'interval_start',
        'interval_start_local',
        'local_date',
        'local_hour',
        'minutes',
        ...FUEL_COLUMNS,
        'imports_mw',
        'total_mw',
        'eia_total_mw',
        'co2_tonnes',
        'co2_lb_per_mwh',
        'missing_authorities',
        'source',
        'basis',
        'revision',
      ].toSorted(),
    );
    expect(columns.filter(({ name }) => name.endsWith('_mw'))).toEqual(
      expect.arrayContaining(
        FUEL_COLUMNS.map((name) => expect.objectContaining({ name, type: 'DOUBLE', unit: 'MW' })),
      ),
    );
    expect(columns.filter(({ name }) => name.startsWith('co2_'))).toEqual([
      { name: 'co2_tonnes', type: 'DOUBLE', unit: 'tonnes CO2' },
      { name: 'co2_lb_per_mwh', type: 'DOUBLE', unit: 'lb CO2/MWh' },
    ]);

    const answer = await store.run(dataframeQueryTool, {
      sql: `SELECT region_id, count(*) AS intervals, max(interval_start) AS newest, any_value(basis) AS basis FROM ${dataset?.name} GROUP BY region_id ORDER BY region_id`,
    });
    const said = JSON.stringify(answer.structuredContent);
    expect(said).toContain('ERCO');
    expect(said).toContain('SWPP');
    // The newest row is the mix's, not an hour that is only forecast.
    expect(said).toMatch(/2026-12-24[T ]04:50/);
    expect(said).not.toContain('2026-12-25');
    expect(said).not.toContain('forecast');
  });
});
