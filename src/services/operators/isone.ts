/**
 * @fileoverview ISO New England's hourly price files and optional ISO Express feeds.
 * @module services/operators/isone
 */

import {
  addDays,
  dayBounds,
  localDate,
  localDates,
  wallOnDate,
  wallToUtc,
} from '@/services/grid/clock.js';
import {
  currentInterval,
  cut,
  newestOnly,
  readable,
  toBlockSeries,
} from '@/services/grid/series.js';
import type {
  CallScope,
  LocationRecord,
  LocationType,
  MarketType,
  OperatorModule,
  PriceRow,
  Revision,
  Series,
  Span,
} from '@/services/grid/types.js';
import { eachLine, findColumns, numberAt, splitCells } from '@/services/net/csv.js';
import { type SourceRequest, unexpectedReply } from '@/services/net/fetch.js';
import type { Pacers } from '@/services/net/pacers.js';
import { readUnits, UnitCache } from '@/services/net/unit-cache.js';
import { createFiveMinutePrices } from './isone-prices.js';
import { createRegionalFeeds } from './isone-regional.js';
import { type Account, createWebService, EASTERN as ZONE } from './isone-web.js';
import type { OperatorBudgets } from './operator-deps.js';
import {
  createPriceDays,
  type ParsedPrices,
  type PriceDay,
  postedBeforeMs,
  priceBlock,
  readDayLocations,
} from './price-days.js';

export interface IsoneDeps {
  readonly account?: Account;
  readonly budgets: OperatorBudgets;
  readonly pacers: Pick<Pacers, 'isone'>;
}

const FILES = 'https://www.iso-ne.com/histRpts/';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const HOUR_SEC = HOUR_MS / 1000;

const FILE_COST_MS = 1_000;
const RECHECK_MS = 5 * MINUTE_MS;
const KEEP_MS = 7 * DAY_MS;

/** The oldest file of each market. The day-ahead ones have holes until the end of 2015. */
const FIRST_DATE = { real_time: '2017-06-30', day_ahead: '2015-11-30' } as const;

/* ── ISO-NE's files ─────────────────────────────────────────────────── */

const FILE_COLUMNS = {
  date: 'Date',
  hour: 'Hour Ending',
  location: ['Location Name', 'Location'],
  price: ['Locational Marginal Price', 'LMP'],
  energy: ['Energy Component', 'Energy'],
  congestion: ['Congestion Component', 'Congestion'],
  loss: ['Marginal Loss Component', 'Loss'],
} as const;

const HOUR_ENDING = /^(\d{2})(X?)$/;

/** The start of an hour. `02X` is the second pass of the hour that `02` names. */
function hourStartMs(date: string, label: string, report: string): number {
  const [, hour, second] = HOUR_ENDING.exec(label) ?? [];
  if (hour === undefined) {
    throw unexpectedReply(report, `"${label.slice(0, 40)}" is not an hour`);
  }
  const wall = wallOnDate(date, (Number(hour) - 1) * 60);
  return wallToUtc(wall, ZONE, second ? 'second' : 'first');
}

const GENERATED = /^Report generated: (\d{2})\/(\d{2})\/(\d{4}) (\d{2}:\d{2}:\d{2}) (E[SD]T)$/;

/** `Report generated: 11/02/2026 14:52:03 EST` */
function generatedAtMs(comment: string): number | undefined {
  const [, month, day, year, time, zone] = GENERATED.exec(comment) ?? [];
  if (zone === undefined) return;
  return Date.parse(`${year}-${month}-${day}T${time}${zone === 'EDT' ? '-04:00' : '-05:00'}`);
}

function parsePrices(
  file: Uint8Array,
  date: string,
  report: string,
  asked: ReadonlySet<string>,
): ParsedPrices {
  let columns: Record<keyof typeof FILE_COLUMNS, number> | undefined;
  let publishedAtMs: number | undefined;
  let isWhole = false;
  const [year, month, day] = date.split('-');
  const usDate = `${month}/${day}/${year}`;
  const rows = new Map<string, PriceRow[]>();
  eachLine(file, (line) => {
    const cells = splitCells(line);
    const [kind, text = ''] = cells;
    if (kind === 'C') publishedAtMs ??= generatedAtMs(text);
    // A second header line gives the columns' types.
    if (kind === 'H') columns ??= findColumns(cells, report, FILE_COLUMNS);
    // The last line of every file counts the ones before it.
    if (kind === 'T') isWhole = true;
    if (kind !== 'D') return;
    if (!columns) throw unexpectedReply(report, 'data comes before the header');
    if (cells[columns.date] !== usDate)
      throw unexpectedReply(report, 'the file is for another day');
    const location = cells[columns.location] ?? '';
    const price = asked.has(location) ? numberAt(cells, columns.price) : undefined;
    if (price === undefined) return;
    const energy = numberAt(cells, columns.energy);
    const congestion = numberAt(cells, columns.congestion);
    const loss = numberAt(cells, columns.loss);
    const list = rows.get(location) ?? [];
    list.push({
      startMs: hourStartMs(date, cells[columns.hour] ?? '', report),
      lengthSec: HOUR_SEC,
      price,
      ...(energy !== undefined && { energy }),
      ...(congestion !== undefined && { congestion }),
      ...(loss !== undefined && { loss }),
    });
    rows.set(location, list);
  });
  if (!columns) throw unexpectedReply(report, 'the file has no header');
  if (!isWhole) throw unexpectedReply(report, 'the file breaks off before its last line');
  return { publishedAtMs, rows };
}

/** Any other type, such as `NETWORK NODE`, is a node. */
const LOCATION_TYPES: ReadonlyMap<string, LocationType> = new Map([
  ['HUB', 'hub'],
  ['LOAD ZONE', 'load_zone'],
  ['EXT. NODE', 'interface'],
]);

function parseLocations(
  file: Uint8Array,
  report: string,
  ids: WeakMap<LocationRecord, string>,
): LocationRecord[] {
  let columns: { name: number; type: number; number: number } | undefined;
  let isWhole = false;
  const records = new Map<string, LocationRecord>();
  eachLine(file, (line) => {
    const cells = splitCells(line);
    if (cells[0] === 'H') {
      columns ??= findColumns(cells, report, {
        name: 'Location Name',
        type: 'Location Type',
        number: 'Location ID',
      });
    }
    if (cells[0] === 'T') isWhole = true;
    if (cells[0] !== 'D' || !columns) return;
    const id = cells[columns.name] ?? '';
    if (id === '' || records.has(id)) return;
    const record: LocationRecord = {
      id,
      name: id,
      type: LOCATION_TYPES.get(cells[columns.type] ?? '') ?? 'node',
      market: 'ISO-NE',
      marketTypes: ['real_time', 'day_ahead'],
    };
    records.set(id, record);
    const number = cells[columns.number];
    if (number && /^\d+$/.test(number)) ids.set(record, number);
  });
  if (records.size === 0) throw unexpectedReply(report, 'the file lists no locations');
  if (!isWhole) throw unexpectedReply(report, 'the file breaks off before its last line');
  return [...records.values()];
}

/* ── The module ─────────────────────────────────────────────────────── */

const EXPECTED_AT = {
  /** The preliminary file gains an hour about 7 minutes after it ends. */
  real_time: (ms: number): number => ms + HOUR_MS + 10 * MINUTE_MS,
  /** Posted about 13:10 Eastern on the day before. */
  day_ahead: (ms: number): number => postedBeforeMs(ms, ZONE, 13 * 60 + 15),
} as const;

const stampOf = (date: string): string => date.replaceAll('-', '');

const dayAheadFile = (date: string): SourceRequest => ({
  report: `ISO-NE day-ahead hourly prices, ${date}`,
  url: `${FILES}da-lmp/WW_DALMP_ISO_${stampOf(date)}.csv`,
  costMs: FILE_COST_MS,
});

export function createIsone({ budgets, pacers: { isone }, account }: IsoneDeps): OperatorModule {
  const service = account && createWebService(account, isone);
  const fiveMinute = service && createFiveMinutePrices(service, budgets.priceDays);
  const locationLists = new UnitCache<readonly LocationRecord[] | undefined>(budgets.locations);
  const ids = new WeakMap<LocationRecord, string>();
  const readFile = createPriceDays(new UnitCache(budgets.priceDays), 'ISO-NE');

  /** One day from its best file: final, else preliminary. Today has only a preliminary one. */
  const readDay = async (
    call: CallScope,
    date: string,
    type: MarketType,
    points: readonly string[],
  ): Promise<PriceDay | undefined> => {
    const read = (request: SourceRequest, revision: Revision, keepMs: number) =>
      readFile(
        call,
        isone,
        {
          ...request,
          key: `ISO-NE:${type}:${revision}:${date}`,
          revision,
          ttlMs: (day) => (day ? keepMs : RECHECK_MS),
        },
        points,
        (file, asked) => parsePrices(file, date, request.report, asked),
      );
    if (type === 'day_ahead') return read(dayAheadFile(date), 'not_stated', KEEP_MS);
    const realTimeFile = (kind: 'final' | 'prelim'): SourceRequest => ({
      report: `ISO-NE real-time hourly prices, ${kind === 'final' ? kind : 'preliminary'}, ${date}`,
      url: `${FILES}rt-lmp/lmp_rt_${kind}_${stampOf(date)}.csv`,
      costMs: FILE_COST_MS,
    });
    const isPast = date < localDate(Date.now(), ZONE);
    const final = isPast ? await read(realTimeFile('final'), 'final', KEEP_MS) : undefined;
    return final ?? read(realTimeFile('prelim'), 'preliminary', RECHECK_MS);
  };

  const readRange = async (
    points: readonly string[],
    type: MarketType,
    window: Span,
    call: CallScope,
  ): Promise<Map<string, Series<PriceRow>>> => {
    const today = localDate(Date.now(), ZONE);
    const lastDate = type === 'real_time' ? today : addDays(today, 1);
    const historyMs = dayBounds(FIRST_DATE[type], ZONE).startMs;
    const published = { startMs: historyMs, endMs: dayBounds(lastDate, ZONE).endMs };
    const { read, rest } = readable(window, published, HOUR_MS, call);
    const dates = localDates(read, ZONE);
    const results = await readUnits(call, dates, isone.atOnce, (date) =>
      readDay(call, date, type, points),
    );
    const yesterday = addDays(today, -1);
    const settledMs = Math.max(
      dayBounds(yesterday, ZONE).startMs,
      ...results.map((result) => (result.ok && result.value ? result.value.endMs : 0)),
    );
    const horizon = { historyMs, settledMs, expectedAtMs: EXPECTED_AT[type] };
    return new Map(
      points.map((point) => {
        const blocks = [
          { startMs: window.startMs, endMs: read.startMs, lengthSec: HOUR_SEC },
          ...dates.map((date, index) =>
            priceBlock(
              results[index],
              point,
              cut(dayBounds(date, ZONE), read),
              // Yesterday's file can still come, though today's is there.
              date === yesterday ? { reason: 'not_published_yet' } : undefined,
            ),
          ),
          { ...rest, lengthSec: HOUR_SEC },
        ];
        return [point, toBlockSeries(blocks, window, { basis: 'market_result' }, horizon)];
      }),
    );
  };

  const files: OperatorModule = {
    id: 'ISO-NE',
    timeZone: ZONE,

    /** ISO-NE's keyless files hold prices only. */
    coverage: () => undefined,

    async locations(call) {
      const found = await readDayLocations(call, locationLists, isone, {
        market: 'ISO-NE',
        zone: ZONE,
        fileFor: dayAheadFile,
        parse: (file, report) => parseLocations(file, report, ids),
      });
      if (!found) throw unexpectedReply('ISO-NE locations', 'two days have no day-ahead file');
      return found;
    },

    async prices(points, type, window, call) {
      if (window.kind === 'range') return readRange(points, type, cut(window, window), call);
      const hour = currentInterval(HOUR_MS);
      const newest = (found: ReadonlyMap<string, Series<PriceRow>>) =>
        new Map(Array.from(found, ([point, series]) => [point, newestOnly(series, hour)]));
      if (type === 'day_ahead') return newest(await readRange(points, type, hour, call));
      const today = localDate(Date.now(), ZONE);
      const found = await readRange(points, type, dayBounds(today, ZONE), call);
      const isAnswer = Array.from(found.values()).some(
        ({ gaps, segments }) =>
          segments.length > 0 || gaps.some(({ reason }) => reason !== 'not_published_yet'),
      );
      if (isAnswer) return newest(found);
      // Until about 01:07 today has no file, and the newest hour is yesterday's last.
      const yesterday = dayBounds(addDays(today, -1), ZONE);
      return newest(await readRange(points, type, yesterday, call));
    },
  };
  if (!service || !fiveMinute) return files;
  return {
    ...files,
    ...createRegionalFeeds(service, budgets),
    async prices(points, type, window, call) {
      if (type === 'day_ahead') return files.prices(points, type, window, call);
      const finer = await fiveMinute(points, window, call, async (scope) => {
        const locations = await files.locations(scope);
        return new Map(
          locations.flatMap((point) => {
            const number = ids.get(point);
            return number ? [[point.id, number] as const] : [];
          }),
        );
      });
      if (finer) return finer;
      const hourly = await files.prices(points, type, window, call);
      if (!service.refused()) return hourly;
      return new Map(
        Array.from(hourly, ([point, series]) => [
          point,
          {
            ...series,
            segments: series.segments.map((segment) => ({
              ...segment,
              sources: segment.sources.map((source) => ({
                ...source,
                report: `${source.report} (ISO-NE refused the ISO Express account)`,
              })),
            })),
          },
        ]),
      );
    },
  };
}
