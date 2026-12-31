/**
 * @fileoverview Reads yearly `.xlsx` workbooks that hold one sheet per month, one month at a time.
 * A sheet unpacks to about 20 MB of XML, so it is searched for its cells and never parsed into a
 * tree.
 * @module services/net/xlsx-month
 */

import { type McpError, serializationError } from '@cyanheads/mcp-ts-core/errors';
import { openZip, type ZipEntry } from './zip.js';

export interface MonthWorkbook {
  /** The months that have a sheet, 1–12. */
  readonly months: ReadonlySet<number>;
  /**
   * Calls `onRow` for every row of a month, header first. A blank cell is an empty string. The
   * array is reused for the next row. A month without a sheet has no rows.
   */
  readMonth(month: number, onRow: (cells: readonly string[]) => void): void;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const ENTITIES: ReadonlyMap<string, string> = new Map([
  ['&amp;', '&'],
  ['&lt;', '<'],
  ['&gt;', '>'],
  ['&quot;', '"'],
  ['&apos;', "'"],
]);

function unescapeXml(text: string): string {
  if (!text.includes('&')) return text;
  return text.replace(/&(?:amp|lt|gt|quot|apos);/g, (entity) => ENTITIES.get(entity) ?? entity);
}

/** Where `closing` next is. Throws without one, because the text around it was cut. */
function closedAt(xml: string, closing: string, from: number): number {
  const at = xml.indexOf(closing, from);
  if (at < 0) throw unreadable('a part of it is cut short');
  return at;
}

/** The value of an attribute in the text of a tag. */
function attribute(tag: string, name: string): string | undefined {
  const start = tag.indexOf(` ${name}="`);
  if (start < 0) return;
  const from = start + name.length + 3;
  return unescapeXml(tag.slice(from, closedAt(tag, '"', from)));
}

/** The text of every `<name …>` tag, without its brackets. */
function* tags(xml: string, name: string): Generator<string> {
  const open = `<${name} `;
  for (let at = xml.indexOf(open); at >= 0; at = xml.indexOf(open, at + open.length)) {
    const end = xml.indexOf('>', at);
    if (end < 0) return;
    yield xml.slice(at + 1, end);
  }
}

/** Cells hold an index into this list instead of their text. Text in several runs is joined. */
export function readSharedStrings(xml: string): string[] {
  const strings: string[] = [];
  let textAt = xml.indexOf('<t');
  for (let at = xml.indexOf('<si'); at >= 0; at = xml.indexOf('<si', at + 3)) {
    // An empty entry may be a lone `<si/>`, and still takes a number.
    const end = xml[at + 3] === '/' ? at : xml.indexOf('</si>', at);
    if (end < 0) break;
    let value = '';
    while (textAt >= 0 && textAt < end) {
      const open = closedAt(xml, '>', textAt);
      if (xml[open - 1] !== '/') value += xml.slice(open + 1, closedAt(xml, '</t>', open));
      textAt = xml.indexOf('<t', open);
    }
    strings.push(unescapeXml(value));
  }
  return strings;
}

const CODE_A = 65;

/** `XFD`, the last column a workbook can have. */
const LAST_COLUMN = 16_383;

/** The position of the column in a cell reference: 0 for `A7`, 26 for `AA7`. */
export function columnOf(reference: string): number {
  let column = 0;
  for (let at = 0; at < reference.length; at++) {
    const letter = reference.charCodeAt(at) - CODE_A;
    if (letter < 0 || letter > 25) break;
    column = column * 26 + letter + 1;
  }
  return column - 1;
}

/** Each search goes on from the last one, so a sheet is passed over once whatever it lacks. */
export function readSheetRows(
  xml: string,
  strings: readonly string[],
  onRow: (cells: readonly string[]) => void,
): void {
  const cells: string[] = [];
  let valueAt = 0;
  let cellAt = xml.indexOf('<c ');
  for (let rowAt = xml.indexOf('<row '); rowAt >= 0; ) {
    const nextRow = xml.indexOf('<row ', rowAt + 5);
    const rowEnd = nextRow < 0 ? xml.length : nextRow;
    cells.length = 0;
    while (cellAt >= 0 && cellAt < rowEnd) {
      const tagEnd = closedAt(xml, '>', cellAt);
      const nextCell = xml.indexOf('<c ', tagEnd);
      const cellEnd = nextCell < 0 ? xml.length : nextCell;
      const tag = xml.slice(cellAt, tagEnd);
      if (valueAt >= 0 && valueAt < tagEnd) valueAt = xml.indexOf('<v>', tagEnd);
      if (valueAt >= 0 && valueAt < cellEnd) {
        const text = xml.slice(valueAt + 3, closedAt(xml, '</v>', valueAt));
        const column = columnOf(attribute(tag, 'r') ?? '');
        const value = tag.includes(' t="s"') ? strings[Number(text)] : unescapeXml(text);
        if (column < 0 || column > LAST_COLUMN || value === undefined) {
          throw unreadable('a cell has no place or no text');
        }
        while (cells.length < column) cells.push('');
        cells[column] = value;
      }
      cellAt = nextCell;
    }
    if (cells.length > 0) onRow(cells);
    rowAt = nextRow;
  }
}

function unreadable(detail: string): McpError {
  return serializationError(`The workbook can't be read: ${detail}.`, {
    reason: 'unreadable_workbook',
  });
}

/**
 * Opens a workbook held in memory. Months are found by the start of their sheet's name, because the
 * oldest files call December `Dec_1`. Several sheets for one month are read one after the other,
 * each with its header.
 *
 * @throws {McpError} `SerializationError`, `reason: 'unreadable_workbook'` or `'unreadable_zip'`,
 * here or from `readMonth`, for a file of another shape.
 */
export function openMonthWorkbook(bytes: Uint8Array): MonthWorkbook {
  const parts = new Map(openZip(bytes).map((entry) => [entry.name, entry]));
  const decoder = new TextDecoder();
  const read = (name: string): string => {
    const entry = parts.get(name);
    if (!entry) throw unreadable(`it has no ${name}`);
    return decoder.decode(entry.read());
  };

  const targets = new Map<string, string>();
  for (const tag of tags(read('xl/_rels/workbook.xml.rels'), 'Relationship')) {
    const id = attribute(tag, 'Id');
    const target = attribute(tag, 'Target');
    if (id !== undefined && target !== undefined) targets.set(id, target);
  }
  const sheets = new Map<number, ZipEntry[]>();
  for (const tag of tags(read('xl/workbook.xml'), 'sheet')) {
    const month = MONTHS.indexOf((attribute(tag, 'name') ?? '').slice(0, 3).toLowerCase()) + 1;
    const entry = parts.get(`xl/${targets.get(attribute(tag, 'r:id') ?? '')}`);
    if (month > 0 && entry) sheets.set(month, [...(sheets.get(month) ?? []), entry]);
  }
  if (sheets.size === 0) throw unreadable('no sheet is named after a month');
  const strings = readSharedStrings(read('xl/sharedStrings.xml'));

  return {
    months: new Set(sheets.keys()),
    readMonth(month, onRow) {
      for (const sheet of sheets.get(month) ?? []) {
        readSheetRows(decoder.decode(sheet.read()), strings, onRow);
      }
    },
  };
}
