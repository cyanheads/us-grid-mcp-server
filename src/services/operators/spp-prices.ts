/**
 * @fileoverview SPP's prices: whole days, the files of single intervals, and the trend of its hubs.
 * @module services/operators/spp-prices
 */

import {
  addDays,
  dayBounds,
  localDate,
  localDates,
  wallAt,
  wallOnDate,
  wallToUtc,
} from '@/services/grid/clock.js';
import { cut, endOf, type Why } from '@/services/grid/series.js';
import type {
  CallScope,
  LocationRecord,
  MarketType,
  PriceRow,
  Series,
  SourceRef,
  Span,
  Window,
} from '@/services/grid/types.js';
import {
  checkLastBreak,
  eachLine,
  findColumns,
  joinRanges,
  numberAt,
  readLines,
  splitCells,
  splitRow,
} from '@/services/net/csv.js';
import {
  fetchFrom,
  fetchRange,
  lastModifiedMs,
  outOfTime,
  type RangeReply,
  type ReadScope,
  type SourceRequest,
  unexpectedReply,
} from '@/services/net/fetch.js';
import { readUnits, UnitCache } from '@/services/net/unit-cache.js';
import { createArchives, PRICES } from './spp-archive.js';
import {
  ceilTo,
  DAY_MS,
  FIVE_MIN_MS,
  fileUrl,
  floorTo,
  forEachOf,
  HOUR_MS,
  PORTAL,
  parseIsoTime,
  parseJoined,
  parseUsTime,
  SECOND_MS,
  type SppDeps,
  sourceOf,
  stampOf,
  TTL_MS,
  ZONE,
} from './spp-portal.js';
import {
  emptyPart,
  endParts,
  isEmpty,
  MISSING,
  NOT_YET,
  type Part,
  readableSpan,
  stoppedAt,
  TimeTable,
  toSeries,
  type Unit,
} from './spp-series.js';

/** How long each read usually takes. */
const COST_MS = {
  dayAheadDay: 8_000,
  file: 1_000,
  intervalHour: 2_000,
  range: 3_000,
  realTimeDay: 15_000,
} as const;

/** The files of the market's first half year, to August 2014, give only the local time. */
const GMT_HEADER = { gmtEnd: ['GMTIntervalEnd', 'GMT Interval'] } as const;
const PRICE_HEADERS = {
  localEnd: 'Interval',
  location: ['Settlement Location', 'Settlement Location Name'],
  price: 'LMP',
  energy: 'MEC',
  congestion: 'MCC',
  loss: 'MLC',
} as const;

type PriceField = 'congestion' | 'energy' | 'loss' | 'price';
type Prices = Readonly<Partial<Record<PriceField, number>>>;

/** SPP publishes prices to four decimals. */
const PRICE_SCALE = 10_000;

/** The trading hubs. Every price file is read with them, so a scan of them finds them cached. */
const isHub = (location: string): boolean => location.endsWith('_HUB');

/** Takes the lines of one price file, its header first, and hands on the rows of some locations. */
function priceLines(
  report: string,
  lengthMs: number,
  isKept: (location: string) => boolean,
  onRow: (location: string, startMs: number, prices: Prices) => void,
): (line: string) => void {
  let header: string[] | undefined;
  let columns: (Record<keyof typeof PRICE_HEADERS, number> & { gmtEnd?: number }) | undefined;
  return (line) => {
    if (!header || !columns) {
      header = splitCells(line);
      columns = findColumns(header, report, PRICE_HEADERS, GMT_HEADER);
      return;
    }
    const cells = splitRow(line, header, report);
    const location = cells[columns.location] ?? '';
    if (!isKept(location)) return;
    const price = numberAt(cells, columns.price);
    const energy = numberAt(cells, columns.energy);
    const congestion = numberAt(cells, columns.congestion);
    const loss = numberAt(cells, columns.loss);
    const end = parseUsTime(cells[columns.gmtEnd ?? columns.localEnd] ?? '', report);
    // Local times are enough where they are used: those months have no hour that comes twice.
    const endMs = columns.gmtEnd === undefined ? wallToUtc(end, ZONE) : end;
    onRow(location, endMs - lengthMs, {
      ...(price !== undefined && { price }),
      ...(energy !== undefined && { energy }),
      ...(congestion !== undefined && { congestion }),
      ...(loss !== undefined && { loss }),
    });
  };
}

function toPriceRow(startMs: number, lengthMs: number, prices: Prices): PriceRow | undefined {
  const { price } = prices;
  return price === undefined
    ? undefined
    : { startMs, lengthSec: lengthMs / SECOND_MS, ...prices, price };
}

type PriceTable = TimeTable<PriceField>;

/** Prices of some locations over a day or an hour. */
interface PriceBlock {
  /** Those asked for, whether or not the files have them. */
  readonly asked: ReadonlySet<string>;
  /** Keyed by the start of the file's time. */
  readonly files: ReadonlyMap<number, SourceRef>;
  readonly locations: ReadonlyMap<string, PriceTable>;
}

const priceBlockBytes = (block: PriceBlock | undefined): number =>
  1_000 + [...(block?.locations.values() ?? [])].reduce((sum, { bytes }) => sum + bytes, 0);

const hasLocations = (block: PriceBlock, points: readonly string[]): boolean =>
  points.every((point) => isHub(point) || block.asked.has(point));

function pricesIn(block: PriceBlock, point: string): PriceRow[] {
  const table = block.locations.get(point);
  if (!table) return [];
  return Array.from(table.slotsIn(table.span), ({ slot, startMs }) => {
    const [energy, congestion, loss] = (['energy', 'congestion', 'loss'] as const).map((field) =>
      table.at(field, slot),
    );
    const price = table.at('price', slot);
    return toPriceRow(startMs, table.lengthMs, {
      ...(price !== undefined && { price }),
      ...(energy !== undefined && { energy }),
      ...(congestion !== undefined && { congestion }),
      ...(loss !== undefined && { loss }),
    });
  }).filter((row) => row !== undefined);
}

/** A full real-time day is about 52 MB of text, read in ranges of this size. */
const RANGE_BYTES = 2_000_000;

/**
 * SPP's day-ahead and real-time markets opened on this day. The portal has files from as early as
 * 2013-05-29, but no market set the prices in those: they are from trials.
 */
const MARKET_START_MS = dayBounds('2014-03-01', ZONE).startMs;

/** The hub trend's columns that are trading hubs. It names no other settlement location. */
const TREND_HUBS: ReadonlyMap<string, string> = new Map([
  ['SPPNORTH_HUB', 'SPP North'],
  ['SPPSOUTH_HUB', 'SPP South'],
]);

/** The longest stretch read from single-interval files while no other file has it. */
const MAX_LAGGED_MS = 2 * HOUR_MS;

/** A full real-time day is posted five days later at 18:00 Central, within a minute. */
const dailyFilePostedMs = (date: string): number =>
  wallToUtc(wallOnDate(addDays(date, 5), 18 * 60 + 1), ZONE);

/** When a caller can count on it. */
const dailyFileDueMs = (date: string): number => dayBounds(addDays(date, 6), ZONE).startMs;

/**
 * The file of one 5-minute interval. Its name has the interval's end in Central time, with a `d` on
 * the second pass of the hour repeated in autumn. Its folder has the date of the interval's start.
 */
function intervalFilePath(startMs: number): string {
  const endMs = startMs + FIVE_MIN_MS;
  const end = wallAt(endMs, ZONE);
  const mark = wallToUtc(end, ZONE) === endMs ? '' : 'd';
  const [year, month, day] = localDate(startMs, ZONE).split('-');
  return `/${year}/${month}/By_Interval/${day}/RTBM-LMP-SL-${stampOf(end)}${mark}.csv`;
}

/** The newest interval, or the hub trend. */
interface PriceList {
  readonly rows: ReadonlyMap<string, readonly PriceRow[]>;
  readonly source: SourceRef;
}

const priceListBytes = ({ rows }: PriceList): number =>
  [...rows.values()].reduce((sum, { length }) => sum + 100 + 150 * length, 1_000);

/** What a price unit gives for each location. */
type PartsOf = (point: string) => Part<PriceRow>[];

export function createPrices(deps: SppDeps) {
  const {
    budgets,
    pacers: { spp },
  } = deps;
  const blocks = new UnitCache<PriceBlock | undefined>(budgets.priceDays);
  const lists = new UnitCache<PriceList>(budgets.latest);
  const locationLists = new UnitCache<readonly LocationRecord[]>(budgets.locations);
  const archives = createArchives(deps);

  /** Reads one file from start to end. `undefined` when the portal doesn't have it. */
  const readWhole = (
    scope: ReadScope,
    request: SourceRequest,
    addLines: () => (line: string) => void,
  ): Promise<SourceRef | undefined> =>
    fetchFrom(spp, scope, { ...request, expect: [404] }, async (reply) => {
      if (!reply.ok) return;
      if (!reply.body) throw unexpectedReply(request.report, 'the file is empty');
      // Each attempt starts with a header of its own, and writes over what the last one left.
      await readLines(reply.body, addLines(), request.report);
      return sourceOf(request, lastModifiedMs(reply));
    });

  /** The same for a file of many megabytes, over several connections. */
  const readInRanges = async (
    scope: ReadScope,
    request: SourceRequest,
    addLines: () => (line: string) => void,
  ): Promise<SourceRef | undefined> => {
    if (scope.remainingMs() < request.costMs) throw outOfTime();
    const addLine = addLines();
    const opened = Promise.withResolvers<void>();
    let file:
      | { count: number; joiner: ReturnType<typeof joinRanges>; reply: RangeReply }
      | undefined;
    const indexes = function* (): Generator<number> {
      // The first range tells the size. The ones sent beside it are far from the end of a day.
      for (let index = 0; index < (file?.count ?? spp.atOnce); index++) yield index;
    };
    const parse = (inner: ReadScope, index: number, bytes: Uint8Array) =>
      parseJoined(inner, request.report, () => {
        for (const piece of file?.joiner.add(index, bytes) ?? []) eachLine(piece.bytes, addLine);
      });
    await forEachOf(scope, indexes(), spp.atOnce, async (index, inner) => {
      const reply = await fetchRange(spp, inner, {
        ...request,
        costMs: COST_MS.range,
        expect: [404],
        range: { startByte: index * RANGE_BYTES, lengthBytes: RANGE_BYTES },
      });
      if (index === 0) {
        if (reply) {
          const count = Math.ceil(reply.totalBytes / RANGE_BYTES);
          file = { count, joiner: joinRanges(count), reply };
          await parse(inner, index, reply.bytes);
        }
        // Only now, with the header read: any range can arrive before this one.
        opened.resolve();
        if (file?.count === 1) checkLastBreak(file.reply.bytes, request.report);
        return;
      }
      await opened.promise;
      if (!file) return;
      if (reply?.totalBytes !== file.reply.totalBytes) {
        throw unexpectedReply(request.report, 'the file changed while it was read');
      }
      if (index === file.count - 1) checkLastBreak(reply.bytes, request.report);
      await parse(inner, index, reply.bytes);
    });
    return file && sourceOf(request, file.reply.lastModifiedMs);
  };

  /** One local day of either market. `undefined` when the portal has no prices for it. */
  const readDay = (
    call: CallScope,
    market: MarketType,
    date: string,
    points: readonly string[],
  ): Promise<PriceBlock | undefined> => {
    const { lengthMs, name, share } = PRICES[market];
    const report = `SPP ${name} prices for ${date}`;
    const span = dayBounds(date, ZONE);
    return blocks.read(call, {
      key: `SPP:${market}:${date}`,
      // Which file it takes is known only after the first request.
      costMs: COST_MS.file,
      ttlMs: (block) => (block ? TTL_MS.priceDay : TTL_MS.missing),
      bytes: priceBlockBytes,
      covers: (block) => !block || hasLocations(block, points),
      load: async (scope, held) => {
        const asked = new Set([...((held?.isFresh && held.value?.asked) || []), ...points]);
        const locations = new Map<string, PriceTable>();
        const addLines = () =>
          priceLines(
            report,
            lengthMs,
            (location) => isHub(location) || asked.has(location),
            (location, startMs, prices) =>
              addPrices(locations, location, { lengthMs, report, span }, startMs, prices),
          );
        const [year = '', month = ''] = date.split('-');
        const inner = { ...call, ...scope };
        const { archive, hasDayFiles } = await archives.readYear(inner, market, year);
        let source = archive && (await archives.readDay(inner, market, archive, date, addLines));
        if (!source && hasDayFiles) {
          const isRealTime = market === 'real_time';
          const stamp = date.replaceAll('-', '');
          const file = isRealTime ? `RTBM-LMP-DAILY-SL-${stamp}` : `DA-LMP-SL-${stamp}0100`;
          const request: SourceRequest = {
            report,
            url: fileUrl(share, `/${year}/${month}/By_Day/${file}.csv`),
            costMs: isRealTime ? COST_MS.realTimeDay : COST_MS.dayAheadDay,
          };
          source = await (isRealTime ? readInRanges : readWhole)(scope, request, addLines);
        }
        return source && { asked, files: new Map([[span.startMs, source]]), locations };
      },
    });
  };

  /** One clock hour from the files of its single intervals, as many as are there. */
  const readHour = (
    call: CallScope,
    hourMs: number,
    points: readonly string[],
    nowMs: number,
  ): Promise<PriceBlock | undefined> => {
    const report = 'SPP real-time prices by interval';
    const span = { startMs: hourMs, endMs: hourMs + HOUR_MS };
    return blocks.read(call, {
      key: `SPP:hour:${hourMs}`,
      costMs: COST_MS.intervalHour,
      ttlMs: (block) => (block?.files.size === HOUR_MS / FIVE_MIN_MS ? TTL_MS.day : TTL_MS.newest),
      bytes: priceBlockBytes,
      covers: (block) => !block || hasLocations(block, points),
      load: async (scope, held) => {
        // A posted interval doesn't change, so only the files not read yet are asked for.
        const kept = held?.value && hasLocations(held.value, points) ? held.value : undefined;
        const asked = new Set([...(held?.value?.asked ?? []), ...points]);
        const files = new Map(kept?.files);
        const locations = new Map(
          Array.from(kept?.locations ?? [], ([location, table]) => [location, table.copy()]),
        );
        const missing: number[] = [];
        for (let startMs = hourMs; startMs < Math.min(span.endMs, nowMs); startMs += FIVE_MIN_MS) {
          if (!files.has(startMs)) missing.push(startMs);
        }
        await forEachOf(scope, missing, spp.atOnce, async (fileMs, inner) => {
          const url = fileUrl('rtbm-lmp-by-location', intervalFilePath(fileMs));
          const source = await readWhole(inner, { costMs: COST_MS.file, report, url }, () =>
            priceLines(
              report,
              FIVE_MIN_MS,
              (location) => isHub(location) || asked.has(location),
              (location, startMs, prices) =>
                addPrices(
                  locations,
                  location,
                  { lengthMs: FIVE_MIN_MS, report, span },
                  startMs,
                  prices,
                ),
            ),
          );
          if (source) files.set(fileMs, source);
        });
        return { asked, files, locations };
      },
    });
  };

  /** The newest interval, every location. */
  const readNewest = (call: CallScope): Promise<PriceList> => {
    const request: SourceRequest = {
      report: 'SPP real-time prices, latest interval',
      url: fileUrl('rtbm-lmp-by-location', '/RTBM-LMP-SL-latestInterval.csv'),
      costMs: COST_MS.file,
    };
    return lists.read(call, {
      key: 'SPP:real_time',
      costMs: COST_MS.file,
      ttlMs: TTL_MS.newest,
      bytes: priceListBytes,
      load: async (scope) => {
        const rows = new Map<string, PriceRow[]>();
        const source = await readWhole(scope, request, () =>
          priceLines(
            request.report,
            FIVE_MIN_MS,
            () => true,
            (location, startMs, prices) => {
              const row = toPriceRow(startMs, FIVE_MIN_MS, prices);
              if (row) rows.set(location, [row]);
            },
          ),
        );
        if (!source || rows.size === 0) throw unexpectedReply(request.report, 'no prices came');
        return { rows, source };
      },
    });
  };

  /** The trailing 24 hours of two hubs, without the parts of the price. */
  const readTrend = (call: CallScope): Promise<PriceList> => {
    const request: SourceRequest = {
      report: 'SPP hub price trend',
      url: `${PORTAL}chart-api/lmp-trend/asFile`,
      costMs: COST_MS.file,
    };
    const { report } = request;
    return lists.read(call, {
      key: 'SPP:trend',
      costMs: COST_MS.file,
      ttlMs: TTL_MS.newest,
      bytes: priceListBytes,
      load: (scope) =>
        fetchFrom(spp, scope, request, async (reply) => {
          const rows = new Map(
            Array.from(TREND_HUBS.keys(), (hub): [string, PriceRow[]] => [hub, []]),
          );
          let columns: { startMs: number } | undefined;
          let header: string[] = [];
          const text = await reply.text();
          checkLastBreak(text, report);
          eachLine(text, (line) => {
            if (!columns) {
              header = splitCells(line);
              columns = findColumns(header, report, { startMs: 'GMTTime' });
              return;
            }
            const cells = splitRow(line, header, report);
            // Unlike the files, the trend labels an interval with its start.
            const startMs = parseIsoTime(cells[columns.startMs] ?? '', report);
            for (const [hub, name] of TREND_HUBS) {
              const price = numberAt(cells, header.indexOf(name));
              if (price !== undefined) rows.get(hub)?.push({ startMs, lengthSec: 300, price });
            }
          });
          // Newest first in the file.
          for (const list of rows.values()) list.sort((a, b) => a.startMs - b.startMs);
          return { rows, source: sourceOf(request, lastModifiedMs(reply)) };
        }),
    });
  };

  const nothing = (span: Span, why: Why): Unit<PartsOf> => ({
    span,
    read: async () => () => [emptyPart(span, why)],
  });

  const dayAheadUnits = (
    call: CallScope,
    points: readonly string[],
    span: Span,
    nowMs: number,
  ): Unit<PartsOf>[] => {
    const today = localDate(nowMs, ZONE);
    return localDates(span, ZONE).map((date) => {
      const day = dayBounds(date, ZONE);
      // The market runs once a day, for the next day.
      if (date > addDays(today, 1)) return nothing(day, NOT_YET);
      return {
        span: day,
        read: async () => {
          const block = await readDay(call, 'day_ahead', date, points);
          const why = !block && date > today ? NOT_YET : MISSING;
          return (point) => [
            {
              rows: block ? pricesIn(block, point) : [],
              sources: [...(block?.files.values() ?? [])],
              span: day,
              why,
            },
          ];
        },
      };
    });
  };

  /**
   * Full days while SPP has them. After that the trailing 24 hours, and between the two only short
   * spans, each from the files of single intervals.
   */
  const realTimeUnits = (
    call: CallScope,
    points: readonly string[],
    isOnTrend: boolean,
    span: Span,
    nowMs: number,
  ): Unit<PartsOf>[] => {
    const liveMs = ceilTo(nowMs - DAY_MS, FIVE_MIN_MS);
    let firstLagged = addDays(localDate(nowMs, ZONE), -7);
    while (dailyFilePostedMs(firstLagged) <= nowMs) firstLagged = addDays(firstLagged, 1);
    const laggedMs = dayBounds(firstLagged, ZONE).startMs;

    const units = localDates(cut(span, { startMs: span.startMs, endMs: laggedMs }), ZONE).map(
      (date): Unit<PartsOf> => {
        const day = dayBounds(date, ZONE);
        const dueMs = dailyFileDueMs(date);
        return {
          span: day,
          read: async () => {
            const block = await readDay(call, 'real_time', date, points);
            const why: Why =
              !block && nowMs < dueMs
                ? { reason: 'publication_lag', availableFromMs: dueMs }
                : MISSING;
            return (point) => [
              {
                rows: block ? pricesIn(block, point) : [],
                sources: [...(block?.files.values() ?? [])],
                span: day,
                why,
              },
            ];
          },
        };
      },
    );

    const addHours = (stretch: Span) => {
      for (
        let hourMs = floorTo(stretch.startMs, HOUR_MS);
        hourMs < stretch.endMs;
        hourMs += HOUR_MS
      ) {
        const within = cut({ startMs: hourMs, endMs: hourMs + HOUR_MS }, stretch);
        units.push({
          span: within,
          read: async () => {
            const block = await readHour(call, hourMs, points, nowMs);
            const files = [...(block?.files ?? [])].filter(
              ([startMs]) => startMs >= within.startMs && startMs < within.endMs,
            );
            // Past the last file there is, an interval is still on its way.
            const lastMs = Math.max(within.startMs, ...files.map(([ms]) => ms + FIVE_MIN_MS));
            const isNewest = within.endMs > nowMs - HOUR_MS;
            const readTo = isNewest ? Math.min(lastMs, within.endMs) : within.endMs;
            return (point) => [
              {
                rows: block ? pricesIn(block, point) : [],
                sources: files.map(([, source]) => source),
                span: { startMs: within.startMs, endMs: readTo },
                why: MISSING,
              },
              emptyPart({ startMs: readTo, endMs: within.endMs }, NOT_YET),
            ];
          },
        });
      }
    };

    const lagged = cut(span, { startMs: laggedMs, endMs: liveMs });
    if (!isEmpty(lagged)) {
      if (lagged.endMs - lagged.startMs <= MAX_LAGGED_MS) addHours(lagged);
      else {
        for (const date of localDates(lagged, ZONE)) {
          units.push(
            nothing(cut(dayBounds(date, ZONE), lagged), {
              reason: 'publication_lag',
              availableFromMs: dailyFileDueMs(date),
            }),
          );
        }
      }
    }

    // SPP posts an interval a few minutes before it ends.
    const futureMs = floorTo(nowMs, FIVE_MIN_MS) + FIVE_MIN_MS;
    const live = cut(span, { startMs: liveMs, endMs: futureMs });
    if (!isEmpty(live)) {
      if (isOnTrend) {
        units.push({
          span: live,
          read: async () => {
            const { rows, source } = await readTrend(call);
            return (point) => {
              const own = rows.get(point) ?? [];
              const last = own.at(-1);
              const readTo = last ? cut(live, { ...live, endMs: endOf(last) }).endMs : live.startMs;
              return [
                {
                  rows: own,
                  sources: [source],
                  span: { startMs: live.startMs, endMs: readTo },
                  why: MISSING,
                },
                emptyPart({ startMs: readTo, endMs: live.endMs }, NOT_YET),
              ];
            };
          },
        });
      } else addHours(live);
    }
    const future = cut(span, { startMs: futureMs, endMs: span.endMs });
    if (!isEmpty(future)) units.push(nothing(future, NOT_YET));
    return units;
  };

  const readRange = async (
    points: readonly string[],
    type: MarketType,
    window: Span,
    call: CallScope,
  ): Promise<ReadonlyMap<string, Series<PriceRow>>> => {
    const nowMs = Date.now();
    const isRealTime = type === 'real_time';
    const { after, before, span } = readableSpan(
      window,
      MARKET_START_MS,
      isRealTime ? FIVE_MIN_MS : HOUR_MS,
      call,
    );
    // Each group reads its units in order. What both need, the cache reads once.
    const groups = isRealTime
      ? [true, false].map((isOnTrend) => ({
          own: points.filter((point) => TREND_HUBS.has(point) === isOnTrend),
          units: () => realTimeUnits(call, points, isOnTrend, span, nowMs),
          // One day or hour already takes every connection.
          atOnce: 1,
        }))
      : [
          {
            own: points,
            units: () => dayAheadUnits(call, points, span, nowMs),
            atOnce: spp.atOnce,
          },
        ];
    const series = await Promise.all(
      groups
        .filter(({ own }) => own.length > 0)
        .map(async ({ atOnce, own, units: plan }) => {
          const units = isEmpty(span) ? [] : plan();
          const results = await readUnits(call, units, atOnce, (unit) => unit.read());
          return own.map((point): [string, Series<PriceRow>] => {
            const read = units.flatMap((unit, index): Part<PriceRow>[] => {
              const result = results[index];
              if (!result) return [];
              return result.ok ? result.value(point) : [emptyPart(unit.span, result.failed)];
            });
            const parts = endParts([before, ...read, after], stoppedAt(units, results));
            return [point, toSeries('market_result', parts, window)];
          });
        }),
    );
    return new Map(series.flat());
  };

  return {
    prices: async (
      points: readonly string[],
      type: MarketType,
      window: Window,
      call: CallScope,
    ): Promise<ReadonlyMap<string, Series<PriceRow>>> => {
      if (window.kind === 'range') return readRange(points, type, window, call);
      const nowMs = Date.now();
      if (type === 'day_ahead') {
        const startMs = floorTo(nowMs, HOUR_MS);
        return readRange(points, type, { startMs, endMs: startMs + HOUR_MS }, call);
      }
      const [result] = await readUnits(call, [readNewest], 1, (read) => read(call));
      const startMs = floorTo(nowMs, FIVE_MIN_MS);
      const current = { startMs, endMs: startMs + FIVE_MIN_MS };
      return new Map(
        points.map((point) => {
          if (!result?.ok) {
            const part = emptyPart(current, result?.failed ?? MISSING);
            return [point, toSeries('market_result', [part], current)];
          }
          const rows = result.value.rows.get(point) ?? [];
          const [row] = rows;
          const span = row ? { startMs: row.startMs, endMs: endOf(row) } : current;
          const part = { rows, sources: [result.value.source], span, why: MISSING };
          return [point, toSeries('market_result', [part], span)];
        }),
      );
    },

    /** @throws As `UnitCache.read`. */
    locations: (call: CallScope): Promise<readonly LocationRecord[]> =>
      locationLists.read(call, {
        key: 'SPP',
        costMs: COST_MS.file,
        ttlMs: TTL_MS.day,
        bytes: (list) => 1_000 + 200 * list.length,
        load: async (scope) => {
          const { rows } = await readNewest({ ...call, ...scope });
          return Array.from(rows.keys(), (id) => ({
            id,
            name: id,
            type: isHub(id) ? 'hub' : 'node',
            market: 'SPP',
            marketTypes: ['real_time', 'day_ahead'],
          }));
        },
      }),
  };
}

/** Adds one row to a location's table. */
function addPrices(
  locations: Map<string, PriceTable>,
  location: string,
  { lengthMs, report, span }: { lengthMs: number; report: string; span: Span },
  startMs: number,
  prices: Prices,
): void {
  let table = locations.get(location);
  if (!table) {
    table = new TimeTable(span, lengthMs, PRICE_SCALE);
    locations.set(location, table);
  }
  const slot = table.slotAt(startMs);
  if (slot === undefined) throw unexpectedReply(report, 'a row lies outside the time of its file');
  for (const field of ['price', 'energy', 'congestion', 'loss'] as const) {
    const value = prices[field];
    if (value !== undefined) table.set(field, slot, value);
  }
}
