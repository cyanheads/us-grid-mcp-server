/**
 * @fileoverview Reads zip archives in the one simple form the sources publish: a single file, no
 * encryption, entries stored or deflated. `openZip` takes an archive held in memory, without zip64.
 * The rest is for one too large to hold: find its directory, list it, and unpack single files from
 * the bytes around them.
 * @module services/net/zip
 */

import { crc32, inflateRawSync } from 'node:zlib';
import { McpError, serializationError } from '@cyanheads/mcp-ts-core/errors';
import { type WallTime, wallTime } from '@/services/grid/clock.js';

export interface ZipEntry {
  /**
   * When the entry was last changed, to 2 seconds, on the clock of whoever wrote the archive: the
   * format names no zone. Absent when the archive gives no date.
   */
  readonly modified?: WallTime;
  /** The path inside the archive. */
  readonly name: string;
  /** Unpacks the entry. Nothing is kept, so a second call does the work again. */
  read(): Uint8Array;
  /** Unpacked. */
  readonly sizeBytes: number;
}

const LOCAL_HEADER = { signature: 0x04034b50, bytes: 30 };
const DIRECTORY_HEADER = { signature: 0x02014b50, bytes: 46 };
const END_RECORD = { signature: 0x06054b50, bytes: 22 };
const MAX_COMMENT_BYTES = 0xffff;
/** Values that send a reader to zip64 records. */
const ZIP64_COUNT = 0xffff;
const ZIP64_BYTES = 0xffffffff;
/** Stands right before the end record, and gives the place of the zip64 one. */
const ZIP64_LOCATOR = { signature: 0x07064b50, bytes: 20 };
const ZIP64_END_RECORD = { signature: 0x06064b50, bytes: 56 };
const ZIP64_EXTRA_ID = 0x0001;

/** The largest real file is a month of ERCOT's prices, 20 MB of XML, in a workbook of 229 MB. */
const MOST_ENTRY_BYTES = 64_000_000;
const MOST_ARCHIVE_BYTES = 512_000_000;
/** For a file that is unpacked as a stream. A day of SPP's real-time prices has 52 MB. */
const MOST_STREAMED_BYTES = 256_000_000;

const FLAG_ENCRYPTED = 1 << 0;
const FLAG_UTF8_NAME = 1 << 11;
const STORED = 0;
const DEFLATED = 8;

function unreadable(detail: string, cause?: unknown): McpError {
  return serializationError(
    `The zip archive can't be read: ${detail}.`,
    { reason: 'unreadable_zip' },
    { cause },
  );
}

/** Sizes are the archive's own word, checked again as a file is unpacked. */
const tooLarge = (what: string, maxBytes: number): McpError =>
  unreadable(`${what} over ${maxBytes / 1_000_000} MB`);

const wrongChecksum = (name: string): McpError =>
  unreadable(`"${name}" is damaged: its checksum doesn't match`);

/** MS-DOS date and time: 7 bits of year since 1980, 4 of month, 5 of day, then 5, 6, and 5. */
function dosTime(date: number, time: number): WallTime | undefined {
  // Months and days count from 1. A writer with no date to give leaves zeros.
  if (date === 0) return;
  return wallTime(
    1980 + (date >> 9),
    (date >> 5) & 0xf,
    date & 0x1f,
    time >> 11,
    (time >> 5) & 0x3f,
    (time & 0x1f) * 2,
  );
}

/** The end record is last, before a comment of up to 64 KB that is nearly always empty. */
function findEndRecord(view: DataView): number {
  const last = view.byteLength - END_RECORD.bytes;
  for (let at = last; at >= 0 && at >= last - MAX_COMMENT_BYTES; at--) {
    if (
      view.getUint32(at, true) === END_RECORD.signature &&
      view.getUint16(at + 20, true) === last - at
    ) {
      return at;
    }
  }
  throw unreadable('it has no end record');
}

/** What the directory says of one file. */
interface DirectoryRecord {
  readonly checksum: number;
  readonly flags: number;
  /** Where the file's own header starts in the archive. */
  readonly headerAt: number;
  readonly method: number;
  readonly modified: WallTime | undefined;
  readonly name: string;
  /** Where the next record starts in the directory. */
  readonly nextAt: number;
  readonly packedBytes: number;
  readonly sizeBytes: number;
}

/** A 64-bit length or place. Archives stay far below the 8 PB a number holds exactly. */
function wideAt(view: DataView, at: number): number {
  return Number(view.getBigUint64(at, true));
}

// Made once: a directory can have 100,000 names.
const utf8 = new TextDecoder();
const latin1 = new TextDecoder('latin1');

/** Without the flag the encoding is the writer's own, and only ASCII is certain. */
function decodeName(bytes: Uint8Array, flags: number): string {
  return (flags & FLAG_UTF8_NAME ? utf8 : latin1).decode(bytes);
}

function readRecord(view: DataView, at: number): DirectoryRecord {
  if (view.getUint32(at, true) !== DIRECTORY_HEADER.signature) {
    throw unreadable('its directory is damaged');
  }
  const flags = view.getUint16(at + 8, true);
  const nameAt = at + DIRECTORY_HEADER.bytes;
  const extraAt = nameAt + view.getUint16(at + 28, true);
  const extraEnd = extraAt + view.getUint16(at + 30, true);
  let packedBytes = view.getUint32(at + 20, true);
  let sizeBytes = view.getUint32(at + 24, true);
  let headerAt = view.getUint32(at + 42, true);
  for (let field = extraAt; field + 4 <= extraEnd; field += 4 + view.getUint16(field + 2, true)) {
    if (view.getUint16(field, true) !== ZIP64_EXTRA_ID) continue;
    // It holds only the values that didn't fit in the record, in this order.
    let wide = field + 4;
    if (sizeBytes === ZIP64_BYTES) {
      sizeBytes = wideAt(view, wide);
      wide += 8;
    }
    if (packedBytes === ZIP64_BYTES) {
      packedBytes = wideAt(view, wide);
      wide += 8;
    }
    if (headerAt === ZIP64_BYTES) headerAt = wideAt(view, wide);
    break;
  }
  return {
    checksum: view.getUint32(at + 16, true),
    flags,
    headerAt,
    method: view.getUint16(at + 10, true),
    modified: dosTime(view.getUint16(at + 14, true), view.getUint16(at + 12, true)),
    name: decodeName(
      new Uint8Array(view.buffer, view.byteOffset + nameAt, extraAt - nameAt),
      flags,
    ),
    nextAt: extraEnd + view.getUint16(at + 32, true),
    packedBytes,
    sizeBytes,
  };
}

/**
 * The packed bytes of a file, whose own header is at `headerAt`.
 *
 * @throws {McpError} When they are encrypted, compressed another way, or not there.
 */
function packedData(
  bytes: Uint8Array,
  view: DataView,
  {
    flags,
    headerAt,
    method,
    name,
    packedBytes,
  }: Pick<DirectoryRecord, 'flags' | 'headerAt' | 'method' | 'name' | 'packedBytes'>,
): Uint8Array {
  if (flags & FLAG_ENCRYPTED) throw unreadable(`"${name}" is encrypted`);
  if (method !== STORED && method !== DEFLATED) {
    throw unreadable(`"${name}" uses compression method ${method}`);
  }
  if (view.getUint32(headerAt, true) !== LOCAL_HEADER.signature) {
    throw unreadable(`"${name}" isn't where the directory says`);
  }
  const nameLength = view.getUint16(headerAt + 26, true);
  const extraLength = view.getUint16(headerAt + 28, true);
  const dataAt = headerAt + LOCAL_HEADER.bytes + nameLength + extraLength;
  return bytes.subarray(dataAt, dataAt + packedBytes);
}

/**
 * Lists an archive's entries from its central directory, in its order. The entries point into
 * `bytes`, which stay in memory while any entry does.
 *
 * @throws {McpError} `SerializationError`, `reason: 'unreadable_zip'`, for anything that isn't such
 * an archive, or holds too much. `read()` throws the same for an entry that is encrypted, compressed
 * another way, damaged, too large, or not of its stated size.
 */
export function openZip(bytes: Uint8Array): ZipEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  try {
    const end = findEndRecord(view);
    const count = view.getUint16(end + 10, true);
    let at = view.getUint32(end + 16, true);
    if (count === ZIP64_COUNT || at === ZIP64_BYTES) throw unreadable('it is a zip64 archive');
    const entries: ZipEntry[] = [];
    let totalBytes = 0;
    for (let index = 0; index < count; index++) {
      const record = readRecord(view, at);
      totalBytes += record.sizeBytes;
      if (totalBytes > MOST_ARCHIVE_BYTES) {
        throw tooLarge('its files are', MOST_ARCHIVE_BYTES);
      }
      entries.push(toEntry(bytes, view, record));
      at = record.nextAt;
    }
    return entries;
  } catch (error) {
    throw error instanceof RangeError ? unreadable('it is cut short', error) : error;
  }
}

function toEntry(bytes: Uint8Array, view: DataView, record: DirectoryRecord): ZipEntry {
  const { checksum, method, modified, name, sizeBytes } = record;
  return {
    name,
    ...(modified !== undefined && { modified }),
    sizeBytes,
    read() {
      if (sizeBytes > MOST_ENTRY_BYTES) throw tooLarge(`"${name}" is`, MOST_ENTRY_BYTES);
      let data: Uint8Array;
      try {
        const packed = packedData(bytes, view, record);
        // `maxOutputLength` has to be at least 1, and an empty entry may be deflated.
        data =
          method === STORED
            ? packed
            : inflateRawSync(packed, { maxOutputLength: Math.max(1, sizeBytes) });
      } catch (error) {
        throw error instanceof McpError ? error : unreadable(`"${name}" is damaged`, error);
      }
      if (data.length !== sizeBytes) {
        throw unreadable(`"${name}" has ${data.length} bytes where ${sizeBytes} were stated`);
      }
      if (crc32(data) !== checksum) throw wrongChecksum(name);
      return data;
    },
  };
}

/** Where an archive keeps the list of its files. */
export interface ZipDirectory {
  /** Folders are counted too. */
  readonly count: number;
  readonly lengthBytes: number;
  readonly startByte: number;
}

/** One file of an archive that is read by byte ranges. */
export interface ZipFile extends PackedFile {
  /** As `ZipEntry.modified`. */
  readonly modified?: WallTime;
  /** The path inside the archive. */
  readonly name: string;
}

/** What it takes to read one file of an archive. */
export interface PackedFile {
  /** CRC-32 of the unpacked file. */
  readonly checksum: number;
  /** Where its own header starts in the archive. Its data follows. */
  readonly headerAt: number;
  readonly packedBytes: number;
  /** Unpacked. */
  readonly sizeBytes: number;
}

/**
 * Finds the directory of an archive, zip64 or not. `end` is the last part of the archive, which
 * starts at `startByte`. 100 KB always holds what this reads, and often the directory too.
 *
 * @throws {McpError} As `openZip`.
 */
export function findDirectory(end: Uint8Array, startByte: number): ZipDirectory {
  const view = new DataView(end.buffer, end.byteOffset, end.byteLength);
  try {
    const at = findEndRecord(view);
    const locatorAt = at - ZIP64_LOCATOR.bytes;
    let directory: ZipDirectory;
    if (locatorAt >= 0 && view.getUint32(locatorAt, true) === ZIP64_LOCATOR.signature) {
      const recordAt = wideAt(view, locatorAt + 8) - startByte;
      if (view.getUint32(recordAt, true) !== ZIP64_END_RECORD.signature) {
        throw unreadable('its zip64 end record is missing');
      }
      directory = {
        count: wideAt(view, recordAt + 32),
        lengthBytes: wideAt(view, recordAt + 40),
        startByte: wideAt(view, recordAt + 48),
      };
    } else {
      directory = {
        count: view.getUint16(at + 10, true),
        lengthBytes: view.getUint32(at + 12, true),
        startByte: view.getUint32(at + 16, true),
      };
    }
    if (directory.startByte + directory.lengthBytes > startByte + at) {
      throw unreadable('its end record is damaged');
    }
    return directory;
  } catch (error) {
    throw error instanceof RangeError ? unreadable('it is cut short', error) : error;
  }
}

/**
 * Calls `onFile` for every file in a directory, in its order. Folders are left out.
 *
 * @throws {McpError} As `openZip`.
 */
export function eachZipFile(
  directory: Uint8Array,
  count: number,
  onFile: (file: ZipFile) => void,
): void {
  const view = new DataView(directory.buffer, directory.byteOffset, directory.byteLength);
  try {
    for (let index = 0, at = 0; index < count; index++) {
      const record = readRecord(view, at);
      const { checksum, headerAt, modified, name, packedBytes, sizeBytes } = record;
      at = record.nextAt;
      if (name.endsWith('/')) continue;
      onFile({
        checksum,
        headerAt,
        name,
        packedBytes,
        sizeBytes,
        ...(modified !== undefined && { modified }),
      });
    }
  } catch (error) {
    throw error instanceof RangeError ? unreadable('its directory is cut short', error) : error;
  }
}

/**
 * Room for a file's own header, whose length only the header itself gives: 30 bytes, the path, and
 * a few dozen bytes of times and owners.
 */
const HEADER_ROOM_BYTES = 1_024;

/** The bytes of an archive to read for one file. Near the archive's end they can reach past it. */
export function packedSpan({ headerAt, packedBytes }: PackedFile): {
  endByte: number;
  startByte: number;
} {
  return { startByte: headerAt, endByte: headerAt + HEADER_ROOM_BYTES + packedBytes };
}

/** Packed bytes handed to the decompressor at a time. Smaller pieces take Node several times as long. */
const PIECE_BYTES = 512 * 1_024;

/**
 * Unpacks one file as a stream, so that a large one is never held whole. `bytes` start at the file's
 * own header, as `packedSpan` gives them. The stream fails with the reason of `signal` once that is
 * aborted.
 *
 * @throws {McpError} As `openZip`, for what the header shows. The stream fails with the same error
 * for data that is damaged or not of its stated size.
 */
export function unpackFile(
  bytes: Uint8Array,
  { checksum, packedBytes, sizeBytes }: PackedFile,
  signal?: AbortSignal,
): ReadableStream<Uint8Array> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let method: number;
  let name: string;
  let packed: Uint8Array;
  try {
    const flags = view.getUint16(6, true);
    method = view.getUint16(8, true);
    const nameEnd = LOCAL_HEADER.bytes + view.getUint16(26, true);
    name = decodeName(bytes.subarray(LOCAL_HEADER.bytes, nameEnd), flags);
    packed = packedData(bytes, view, { flags, headerAt: 0, method, name, packedBytes });
  } catch (error) {
    throw error instanceof RangeError ? unreadable('a file in it is cut short', error) : error;
  }
  if (packed.length !== packedBytes) throw unreadable(`"${name}" is cut short`);
  if (sizeBytes > MOST_STREAMED_BYTES) throw tooLarge(`"${name}" is`, MOST_STREAMED_BYTES);
  let sent = 0;
  const pieces = new ReadableStream<Uint8Array<ArrayBuffer>>({
    pull(controller) {
      if (sent >= packed.length) return controller.close();
      controller.enqueue(new Uint8Array(packed.subarray(sent, sent + PIECE_BYTES)));
      sent += PIECE_BYTES;
    },
  });
  const unpacked: ReadableStream<Uint8Array> =
    method === STORED ? pieces : pieces.pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = unpacked.getReader();
  let receivedBytes = 0;
  let receivedChecksum = 0;
  return new ReadableStream({
    async pull(controller) {
      if (signal?.aborted) {
        await reader.cancel();
        throw signal.reason;
      }
      const { done, value } = await reader.read().catch((error: unknown) => {
        throw unreadable(`"${name}" is damaged`, error);
      });
      if (value) {
        receivedBytes += value.length;
        receivedChecksum = crc32(value, receivedChecksum);
        controller.enqueue(value);
      }
      if (done ? receivedBytes !== sizeBytes : receivedBytes > sizeBytes) {
        await reader.cancel();
        throw unreadable(`"${name}" isn't the ${sizeBytes} bytes that were stated`);
      }
      if (!done) return;
      if (receivedChecksum !== checksum) throw wrongChecksum(name);
      controller.close();
    },
    cancel: (reason) => reader.cancel(reason),
  });
}
