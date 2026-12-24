/**
 * @fileoverview Splits CSV text into lines and cells, finds columns by their header names, and joins
 * a file that was read in byte ranges. Lines can come from a stream, so a large file is never held.
 * @module services/net/csv
 */

import { type McpError, serializationError } from '@cyanheads/mcp-ts-core/errors';
import { unexpectedReply } from './fetch.js';

const LINE_FEED = 0x0a;
const LESS_THAN = 0x3c;

/** Collects text into lines. Blank lines are left out, and so is a line's carriage return. */
class LineSplitter {
  readonly #onLine: (line: string) => void;
  /** The line in progress, in pieces: joining them only once keeps a file without breaks linear. */
  #pieces: string[] = [];

  constructor(onLine: (line: string) => void) {
    this.#onLine = onLine;
  }

  push(text: string): void {
    let from = 0;
    for (let at = text.indexOf('\n'); at >= 0; at = text.indexOf('\n', from)) {
      this.#pieces.push(text.slice(from, at));
      this.end();
      from = at + 1;
    }
    if (from < text.length) this.#pieces.push(text.slice(from));
  }

  /** Ends the line in progress. */
  end(): void {
    const line = this.#pieces.length === 1 ? (this.#pieces[0] ?? '') : this.#pieces.join('');
    this.#pieces = [];
    const text = line.endsWith('\r') ? line.slice(0, -1) : line;
    if (text !== '') this.#onLine(text);
  }
}

/** Calls `onLine` for every line of a text, or of UTF-8 bytes. */
export function eachLine(source: string | Uint8Array, onLine: (line: string) => void): void {
  const splitter = new LineSplitter(onLine);
  splitter.push(typeof source === 'string' ? source : new TextDecoder().decode(source));
  splitter.end();
}

/**
 * Calls `onLine` for every line of a UTF-8 stream as it arrives. An error from `onLine`, or from the
 * stream, ends the reading and releases the stream. With `report`, a stream that doesn't end with a
 * line break fails as `checkLastBreak()` does, before `onLine` gets its last line.
 */
export async function readLines(
  body: ReadableStream<Uint8Array>,
  onLine: (line: string) => void,
  report?: string,
): Promise<void> {
  const decoder = new TextDecoder();
  const splitter = new LineSplitter(onLine);
  let first: number | undefined;
  let last: number | undefined;
  for await (const chunk of body) {
    splitter.push(decoder.decode(chunk, { stream: true }));
    first ??= chunk[0];
    last = chunk.at(-1) ?? last;
  }
  if (report !== undefined) checkEnds(first, last, report);
  splitter.push(decoder.decode());
  splitter.end();
}

/**
 * Splits a line into cells. A cell may be quoted, with `""` for a quote inside it.
 *
 * @throws {McpError} `SerializationError`, `reason: 'unclosed_quote'`, when a quote doesn't close on
 * the same line. Cells that span lines aren't supported; no source publishes one.
 */
export function splitCells(line: string): string[] {
  if (!line.includes('"')) return line.split(',');
  const cells: string[] = [];
  for (let at = 0; ; at++) {
    let cell = '';
    if (line[at] === '"') {
      for (let isOpen = true; isOpen; ) {
        const close = line.indexOf('"', at + 1);
        if (close < 0) {
          throw serializationError('A quoted CSV cell has no closing quote on its line.', {
            reason: 'unclosed_quote',
          });
        }
        cell += line.slice(at + 1, close);
        isOpen = line[close + 1] === '"';
        if (isOpen) cell += '"';
        at = close + 1;
      }
    }
    const comma = line.indexOf(',', at);
    const end = comma < 0 ? line.length : comma;
    cells.push(cell + line.slice(at, end));
    if (comma < 0) return cells;
    at = comma;
  }
}

/**
 * Splits a row, which has at least as many cells as its header. No source writes a shorter one, so
 * that is where a file breaks off, perhaps inside a number.
 *
 * @throws {McpError} `SerializationError`, `reason: 'cut_short'`, for a shorter row.
 */
export function splitRow(line: string, header: readonly string[], report: string): string[] {
  const cells = splitCells(line);
  if (cells.length < header.length) throw cutShort(report);
  return cells;
}

/**
 * Checks a file from a source that ends every line with a line break. Without the last one, the last
 * number may have lost digits.
 *
 * @throws {McpError} `SerializationError`, when it is missing: `reason: 'cut_short'`, which
 * `fetchFrom` reads again, or `'unexpected_reply'` for an empty reply or a page.
 */
export function checkLastBreak(source: string | Uint8Array, report: string): void {
  const codeAt = (at: number) =>
    typeof source === 'string' ? source.at(at)?.charCodeAt(0) : source.at(at);
  checkEnds(codeAt(0), codeAt(-1), report);
}

/** `checkLastBreak()`, for a file whose first and last bytes are all that is left of it. */
function checkEnds(first: number | undefined, last: number | undefined, report: string): void {
  if (last === LINE_FEED) return;
  if (first === undefined) throw unexpectedReply(report, 'the reply is empty');
  if (first === LESS_THAN) throw unexpectedReply(report, 'a page came in place of data');
  throw cutShort(report);
}

function cutShort(report: string): McpError {
  return serializationError(`${report}: the file breaks off before its end.`, {
    reason: 'cut_short',
    report,
  });
}

/** A column's header text, or every text it has gone by. The first one present is used. */
export type HeaderText = string | readonly string[];

/** Header text as columns are compared: trimmed, with each run of spaces as one. */
export function normalizeHeader(text: string): string {
  return text.trim().split(/\s+/).join(' ');
}

/**
 * Finds columns by header text and returns their positions under the caller's own names. Spacing
 * doesn't matter; case does. If a header repeats, its first column counts.
 *
 * @throws {McpError} `SerializationError`, `reason: 'missing_columns'`, naming every required column
 * the header lacks.
 */
export function findColumns<Required extends string, Optional extends string = never>(
  header: readonly string[],
  report: string,
  required: Readonly<Record<Required, HeaderText>>,
  optional?: Readonly<Record<Optional, HeaderText>>,
): Record<Required, number> & Partial<Record<Optional, number>> {
  const positions = new Map<string, number>();
  for (const [index, text] of header.entries()) {
    const name = normalizeHeader(text);
    if (!positions.has(name)) positions.set(name, index);
  }
  const missing: string[] = [];
  const found: Record<string, number> = {};
  const locate = (
    columns: Readonly<Record<string, HeaderText>>,
    onMissing: (text: string) => void,
  ) => {
    for (const [name, texts] of Object.entries(columns)) {
      const known = typeof texts === 'string' ? [texts] : texts;
      const text = known.find((candidate) => positions.has(candidate));
      const position = text === undefined ? undefined : positions.get(text);
      if (position === undefined) onMissing(known.join(' or '));
      else found[name] = position;
    }
  };
  locate(required, (text) => missing.push(text));
  if (optional) locate(optional, () => undefined);
  if (missing.length > 0) {
    throw serializationError(`${report}: the header lacks ${missing.join(', ')}.`, {
      reason: 'missing_columns',
      report,
      missing,
    });
  }
  return found as Record<Required, number> & Partial<Record<Optional, number>>;
}

/**
 * The number in a cell. `undefined` for a blank cell, a row that ends early, or a column the file
 * doesn't have: a missing value is never 0.
 *
 * @throws {McpError} `SerializationError`, `reason: 'not_a_number'`, for any other text.
 */
export function numberAt(cells: readonly string[], column: number | undefined): number | undefined {
  const text = column === undefined ? '' : (cells[column] ?? '').trim();
  if (text === '') return;
  const value = Number(text);
  if (Number.isFinite(value)) return value;
  throw serializationError(`"${text.slice(0, 40)}" stands where a number belongs.`, {
    reason: 'not_a_number',
  });
}

/** Whole lines out of a file read in ranges. */
export interface LinePiece {
  /** Whole lines, each with its line break except the last line of a file that ends without one. */
  bytes: Uint8Array;
  /** Where the piece belongs: sorted by `order`, all pieces together are the file. */
  order: number;
}

export interface RangeJoiner {
  /**
   * Takes the range at `index`, in any order, once each. Returns the pieces it completes: its own
   * whole lines, and the line on either side that it shares with a neighbor already here. Read the
   * pieces before the range's buffer is reused.
   */
  add(index: number, bytes: Uint8Array): LinePiece[];
}

/** One range's share of the lines cut at its edges. */
interface Edges {
  /** Up to and including the first line feed, or everything when there is none. */
  head: Uint8Array;
  /** After the last line feed. Absent when the range has none, being the middle of one long line. */
  tail?: Uint8Array;
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const whole = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return whole;
}

/**
 * Joins `count` consecutive byte ranges of a text file whose edges fall anywhere: inside a line, on
 * a line break, or inside a multi-byte character. Pieces are cut only at line feeds, so each decodes
 * on its own. Between calls it holds just the cut lines, never a range.
 */
export function joinRanges(count: number): RangeJoiner {
  const ranges: (Edges | undefined)[] = Array.from({ length: count });

  /**
   * The line cut after range `from`, which starts in that range's tail, or at the start of the file
   * for -1. `undefined` while a range it crosses is missing.
   */
  const lineAfter = (from: number): LinePiece | undefined => {
    const parts = [ranges[from]?.tail ?? new Uint8Array()];
    for (let index = from + 1; index < count; index++) {
      const range = ranges[index];
      if (!range) return;
      parts.push(range.head);
      if (range.tail) break;
    }
    return { order: 2 * from + 2, bytes: concat(parts) };
  };

  return {
    add(index, bytes) {
      const first = bytes.indexOf(LINE_FEED);
      const last = bytes.lastIndexOf(LINE_FEED);
      // Copies, so that the range itself can be released.
      ranges[index] =
        first < 0
          ? { head: bytes.slice() }
          : { head: bytes.slice(0, first + 1), tail: bytes.slice(last + 1) };

      const pieces: LinePiece[] = [];
      const give = (piece: LinePiece | undefined) => {
        if (piece && piece.bytes.length > 0) pieces.push(piece);
      };
      let before = index - 1;
      while (before >= 0 && ranges[before] && !ranges[before]?.tail) before--;
      if (before < 0 || ranges[before]) give(lineAfter(before));
      if (first >= 0) {
        give({ order: 2 * index + 1, bytes: bytes.subarray(first + 1, last + 1) });
        give(lineAfter(index));
      }
      return pieces;
    },
  };
}
