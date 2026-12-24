/**
 * @fileoverview SPP's prices from earlier years. SPP keeps a file for each day while a year is recent,
 * and later puts the whole year in one zip, of up to 5 GB for real-time prices. This finds out from
 * SPP's folder listing which form a year has, and reads single days out of a zip by byte ranges.
 * @module services/operators/spp-archive
 */

import { z } from '@cyanheads/mcp-ts-core';
import { type WallTime, wallDate, wallOnDate } from '@/services/grid/clock.js';
import type { CallScope, MarketType, SourceRef } from '@/services/grid/types.js';
import { readLines } from '@/services/net/csv.js';
import {
  fetchFrom,
  fetchRange,
  outOfTime,
  parseReply,
  type ReadScope,
  type SourceRequest,
  unexpectedReply,
} from '@/services/net/fetch.js';
import { UnitCache } from '@/services/net/unit-cache.js';
import {
  eachZipFile,
  findDirectory,
  type PackedFile,
  packedSpan,
  unpackFile,
  type ZipFile,
} from '@/services/net/zip.js';
import { sourceRef } from './reply.js';
import {
  FIVE_MIN_MS,
  fileUrl,
  folderUrl,
  forEachOf,
  HOUR_MS,
  MINUTE_MS,
  type SppDeps,
  TTL_MS,
} from './spp-portal.js';

/** How long each read usually takes. */
const COST_MS = {
  /** One day, its place being known. */
  day: 3_000,
  index: 6_000,
  listing: 1_000,
  range: 3_000,
} as const;

/** Where the prices of each market are, and the length of their intervals. */
export const PRICES = {
  day_ahead: { lengthMs: HOUR_MS, name: 'day-ahead', share: 'da-lmp-by-settlement-location' },
  real_time: { lengthMs: FIVE_MIN_MS, name: 'real-time', share: 'rtbm-lmp-by-location' },
} as const;

/** The zip of one year. */
interface Archive {
  /** When SPP last changed it, as the listing writes it. */
  readonly modified: string;
  readonly path: string;
  readonly report: string;
  readonly sizeBytes: number;
}

/** How SPP has a year. While it moves one into its zip, and for parts of 2020, it has both. */
export interface PriceYear {
  readonly archive?: Archive;
  /** Whether there are folders of months, with a file for each day. */
  readonly hasDayFiles: boolean;
}

/** What a listing says of a file or a folder. */
const FolderListing = z.array(
  z.object({
    modified: z.string().nullable(),
    name: z.string(),
    path: z.string(),
    size: z.number().nullable(),
    type: z.string(),
  }),
);

/**
 * `RTBM-LMP-DAILY-SL-20210215.csv` has a day, and so does `DA-LMP-SL-202102150100.csv`, named for the
 * end of its first hour. `RTBM-LMP-SL-201406150005.csv` has one interval, named for its end, with a
 * `d` in the hour repeated in autumn. `…-R2-RC6.csv` has one interval or hour that SPP priced again:
 * the second time, for reason 6. In December 2016 the day-ahead ones begin with `DAMKT`.
 */
const PRICE_FILE =
  /^(?:RTBM|DA|DAMKT)-LMP-(DAILY-)?SL-(\d{8})(?:(\d{4})(d?))?(?:-R(\d+)-RC\d+)?\.csv$/;

/** The price file that an entry of a zip is. */
interface PriceFile {
  /** The local day its prices are for. */
  readonly date: string;
  readonly isWholeDay: boolean;
  /** Names the interval or the hour. The first file of it and those priced again share one. */
  readonly label: string;
  /** 0 for prices as first published. */
  readonly revision: number;
}

function toPriceFile(market: MarketType, path: string): PriceFile | undefined {
  const [, daily, day, time, pass = '', revision] =
    PRICE_FILE.exec(path.slice(path.lastIndexOf('/') + 1)) ?? [];
  if (day === undefined) return;
  const date = `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6)}`;
  if (daily !== undefined) return { date, isWholeDay: true, label: day, revision: 0 };
  if (time === undefined) return;
  const minutes = Number(time.slice(0, 2)) * 60 + Number(time.slice(2));
  const start = wallOnDate(date, minutes - PRICES[market].lengthMs / MINUTE_MS);
  return {
    date: wallDate(start),
    isWholeDay: market === 'day_ahead' && revision === undefined,
    label: `${day}${time}${pass}`,
    revision: Number(revision ?? 0),
  };
}

/** The files to read for each local day, in that order: a later one replaces prices of an earlier. */
type ArchiveIndex = ReadonlyMap<string, readonly PackedFile[]>;

const packed = ({ checksum, headerAt, packedBytes, sizeBytes }: PackedFile): PackedFile => ({
  checksum,
  headerAt,
  packedBytes,
  sizeBytes,
});

/**
 * Sorts a zip's files by day. A day has one file for all of it, or one for each interval: real-time
 * prices have the first kind since 2016-07-16.
 *
 * SPP sometimes prices an interval again, days or weeks later, and publishes that as a file beside the
 * first. It then writes a real-time day anew, nearly always, but not a day-ahead day: for 09:00 to
 * 10:00 on 2021-02-13, the day's file has North at 166 USD and the second repricing has 581. So the
 * last pricing of an interval replaces the others, unless the day's own file is newer.
 */
function indexArchive(market: MarketType, directory: Uint8Array, count: number): ArchiveIndex {
  const days = new Map<string, ZipFile>();
  eachZipFile(directory, count, (file) => {
    const price = toPriceFile(market, file.name);
    if (price?.isWholeDay) days.set(price.date, file);
  });
  const parts = new Map<string, Map<string, { file: ZipFile; revision: number }>>();
  eachZipFile(directory, count, (file) => {
    const price = toPriceFile(market, file.name);
    if (!price || price.isWholeDay) return;
    const { date, label, revision } = price;
    const day = days.get(date);
    if (day && !(revision > 0 && isNewer(file.modified, day.modified))) return;
    const own = parts.get(date) ?? new Map<string, { file: ZipFile; revision: number }>();
    parts.set(date, own);
    // Many files are in the zip twice, in the folder of their day and in one for repricing.
    if (revision > (own.get(label)?.revision ?? -1)) own.set(label, { file, revision });
  });
  const index = new Map<string, PackedFile[]>();
  for (const date of new Set([...days.keys(), ...parts.keys()])) {
    const day = days.get(date);
    index.set(date, [
      ...(day ? [packed(day)] : []),
      ...Array.from(parts.get(date)?.values() ?? [], ({ file }) => packed(file)),
    ]);
  }
  return index;
}

const isNewer = (a: WallTime | undefined, b: WallTime | undefined): boolean =>
  a !== undefined && b !== undefined && a > b;

/** Enough for the end record, and for the whole directory of a year of day-ahead prices. */
const END_BYTES = 200_000;
/** Files this close together are read as one stretch. */
const MAX_SKIPPED_BYTES = 256 * 1_024;
/** The directory of a year of single intervals and a day packed are each under 20 MB. */
const MOST_READ_BYTES = 64_000_000;
/** A stretch is divided among the connections, but into no smaller ranges than this. */
const MIN_RANGE_BYTES = 1_000_000;

interface ByteSpan {
  readonly endByte: number;
  readonly startByte: number;
}

/** Part of an archive, in memory. */
interface Stretch {
  readonly bytes: Uint8Array;
  readonly startByte: number;
}

/** Joins spans that touch or nearly do. `undefined` for more bytes than are held at a time. */
function toStretches(spans: readonly ByteSpan[], endByte: number): Stretch[] | undefined {
  const joined: { endByte: number; startByte: number }[] = [];
  for (const span of spans.toSorted((a, b) => a.startByte - b.startByte)) {
    const last = joined.at(-1);
    const end = Math.min(span.endByte, endByte);
    if (last && span.startByte - last.endByte <= MAX_SKIPPED_BYTES) {
      last.endByte = Math.max(last.endByte, end);
    } else joined.push({ startByte: span.startByte, endByte: end });
  }
  const totalBytes = joined.reduce((sum, span) => sum + span.endByte - span.startByte, 0);
  if (totalBytes > MOST_READ_BYTES) return;
  return joined.map((span) => ({
    bytes: new Uint8Array(span.endByte - span.startByte),
    startByte: span.startByte,
  }));
}

export interface Archives {
  /**
   * Feeds every file that has prices of a day to a parser of its own, one after the other. Returns
   * where they came from, or `undefined` when the zip has none for the day.
   */
  readDay(
    call: CallScope,
    market: MarketType,
    archive: Archive,
    date: string,
    addLines: () => (line: string) => void,
  ): Promise<SourceRef | undefined>;
  readYear(call: CallScope, market: MarketType, year: string): Promise<PriceYear>;
}

export function createArchives({ budgets, pacers: { spp } }: SppDeps): Archives {
  const years = new UnitCache<PriceYear>(budgets.priceDays);
  const indexes = new UnitCache<ArchiveIndex>(budgets.priceDays);

  const requestOf = (market: MarketType, { path, report }: Archive): SourceRequest => ({
    report,
    url: fileUrl(PRICES[market].share, path),
    costMs: COST_MS.range,
  });

  const readSpans = async (
    scope: ReadScope,
    request: SourceRequest,
    totalBytes: number,
    spans: readonly ByteSpan[],
  ): Promise<Stretch[]> => {
    const stretches = toStretches(spans, totalBytes);
    if (!stretches) throw unexpectedReply(request.report, 'the part to read is over 64 MB');
    const ranges = stretches.flatMap(({ bytes, startByte }) => {
      const count = Math.min(spp.atOnce, Math.ceil(bytes.length / MIN_RANGE_BYTES));
      const lengthBytes = Math.ceil(bytes.length / count);
      return Array.from({ length: count }, (_, index) => {
        const into = bytes.subarray(index * lengthBytes, (index + 1) * lengthBytes);
        return { into, startByte: startByte + index * lengthBytes };
      });
    });
    await forEachOf(scope, ranges, spp.atOnce, async ({ into, startByte }, inner) => {
      const range = { startByte, lengthBytes: into.length };
      const reply = await fetchRange(spp, inner, { ...request, range, totalBytes });
      if (reply?.bytes.length !== into.length) {
        throw unexpectedReply(request.report, 'the file ends early');
      }
      into.set(reply.bytes);
    });
    return stretches;
  };

  const readIndex = (
    call: CallScope,
    market: MarketType,
    archive: Archive,
  ): Promise<ArchiveIndex> => {
    const { modified, path, report, sizeBytes } = archive;
    const request = requestOf(market, archive);
    return indexes.read(call, {
      key: `SPP:archive:${market}:${path}:${sizeBytes}:${modified}`,
      costMs: COST_MS.index,
      ttlMs: TTL_MS.day,
      bytes: (index) => [...index.values()].reduce((sum, { length }) => sum + 100 + 80 * length, 0),
      load: async (scope) => {
        const read = (span: ByteSpan) => readSpans(scope, request, sizeBytes, [span]);
        const startByte = Math.max(0, sizeBytes - END_BYTES);
        const [end] = await read({ startByte, endByte: sizeBytes });
        const directory = await parseReply(scope, report, () =>
          findDirectory(end?.bytes ?? new Uint8Array(), startByte),
        );
        const span = {
          startByte: directory.startByte,
          endByte: directory.startByte + directory.lengthBytes,
        };
        const [list] = span.startByte >= startByte ? [end] : await read(span);
        return parseReply(scope, report, () => {
          const bytes = list?.bytes.subarray(span.startByte - list.startByte) ?? new Uint8Array();
          const index = indexArchive(market, bytes, directory.count);
          if (index.size === 0) throw unexpectedReply(report, 'no file in the zip has prices');
          return index;
        });
      },
    });
  };

  return {
    readYear(call, market, year) {
      const { name, share } = PRICES[market];
      const request: SourceRequest = {
        report: `SPP list of ${name} price files for ${year}`,
        url: folderUrl(share, `/${year}`),
        costMs: COST_MS.listing,
      };
      return years.read(call, {
        key: `SPP:year:${market}:${year}`,
        costMs: COST_MS.listing,
        // SPP zips a year on February 15 of the second year after it.
        ttlMs: ({ archive, hasDayFiles }) => {
          if (archive) return TTL_MS.day;
          return hasDayFiles ? HOUR_MS : TTL_MS.missing;
        },
        bytes: () => 500,
        load: (scope) =>
          fetchFrom(spp, scope, request, async (reply) => {
            const body: unknown = await reply.json().catch((error: unknown) => {
              if (!(error instanceof SyntaxError)) throw error;
              throw unexpectedReply(request.report, 'the reply is not JSON');
            });
            const listing = FolderListing.safeParse(body);
            if (!listing.success) {
              throw unexpectedReply(request.report, 'the reply is not a list of files');
            }
            const zip = listing.data.find((item) => item.name === `${year}.zip`);
            return {
              ...(zip?.size && {
                archive: {
                  modified: zip.modified ?? '',
                  path: zip.path,
                  report: `SPP ${name} prices, ${year}`,
                  sizeBytes: zip.size,
                },
              }),
              hasDayFiles: listing.data.some((item) => /^\d{2}$/.test(item.name)),
            };
          }),
      });
    },

    async readDay(call, market, archive, date, addLines) {
      const files = (await readIndex(call, market, archive)).get(date);
      if (!files) return;
      if (call.remainingMs() < COST_MS.day) throw outOfTime();
      const request = requestOf(market, archive);
      const stretches = await readSpans(call, request, archive.sizeBytes, files.map(packedSpan));
      await parseReply(call, archive.report, async () => {
        for (const file of files) {
          const { headerAt } = file;
          const stretch = stretches.findLast(({ startByte }) => startByte <= headerAt);
          const bytes = stretch?.bytes.subarray(headerAt - stretch.startByte) ?? new Uint8Array();
          await readLines(unpackFile(bytes, file, call.signal), addLines());
        }
      });
      return sourceRef('SPP', request);
    },
  };
}
