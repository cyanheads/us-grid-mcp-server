/**
 * @fileoverview Writes small `.xlsx` workbooks in the layout of ERCOT's yearly ones: a sheet per
 * month, text in the shared list, and numbers in the cells.
 * @module tests/helpers/workbook
 */

import { buildZip } from './zip.js';

export interface NewSheet {
  name: string;
  /** Text and numbers as a CSV file has them. An empty one leaves its cell out. */
  rows: readonly (readonly string[])[];
}

const PROLOG = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const LINKS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

export const escapeXml = (text: string): string =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** `A` for 0, `Z` for 25, `AA` for 26. */
export function columnName(index: number): string {
  const letter = String.fromCharCode(65 + (index % 26));
  return index < 26 ? letter : columnName(Math.floor(index / 26) - 1) + letter;
}

/** A workbook with these files in it. `buildWorkbook` writes them for sheets of rows. */
export function packWorkbook({
  sheets,
  strings,
}: {
  /** The XML of each sheet's rows, by name. */
  sheets: readonly (readonly [name: string, rows: string])[];
  /** The XML of the shared entries. */
  strings: string;
}): Uint8Array {
  const each = (toText: (name: string, id: number) => string) =>
    sheets.map(([name], index) => toText(name, index + 1)).join('');
  return buildZip([
    {
      name: 'xl/workbook.xml',
      text: `${PROLOG}<workbook xmlns="${MAIN}" xmlns:r="${LINKS}"><sheets>${each(
        (name, id) => `<sheet name="${escapeXml(name)}" sheetId="${id}" r:id="rId${id}"/>`,
      )}</sheets></workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      text: `${PROLOG}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${each(
        (_, id) =>
          `<Relationship Id="rId${id}" Type="${LINKS}/worksheet" Target="worksheets/Sheet${id}.xml"/>`,
      )}</Relationships>`,
    },
    { name: 'xl/sharedStrings.xml', text: `${PROLOG}<sst xmlns="${MAIN}">${strings}</sst>` },
    ...sheets.map(([, rows], index) => ({
      name: `xl/worksheets/Sheet${index + 1}.xml`,
      text: `${PROLOG}<worksheet xmlns="${MAIN}"><sheetData>${rows}</sheetData></worksheet>`,
    })),
  ]);
}

export function buildWorkbook(sheets: readonly NewSheet[]): Uint8Array {
  const shared = new Map<string, number>();
  const cell = (text: string, column: number, row: number): string => {
    const place = `r="${columnName(column)}${row}"`;
    if (text === '') return '';
    if (/^-?\d+(?:\.\d+)?$/.test(text)) return `<c ${place} s="9"><v>${text}</v></c>`;
    const index = shared.get(text) ?? shared.size;
    shared.set(text, index);
    return `<c ${place} s="8" t="s"><v>${index}</v></c>`;
  };
  const written = sheets.map(({ name, rows }): [string, string] => [
    name,
    rows
      .map((cells, index) => {
        const row = index + 1;
        const xml = cells.map((text, column) => cell(text, column, row)).join('');
        return `<row r="${row}" spans="1:${cells.length}" >${xml}</row>`;
      })
      .join(''),
  ]);
  const strings = Array.from(shared.keys(), (text) => `<si><t>${escapeXml(text)}</t></si>`);
  return packWorkbook({ sheets: written, strings: strings.join('') });
}
