/**
 * @fileoverview Yearly workbooks with a sheet per month, written here in the layout of ERCOT's.
 * @module tests/services/net/xlsx-month
 */

import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import { describe, expect, it } from 'vitest';
import { openMonthWorkbook } from '@/services/net/xlsx-month.js';
import { buildWorkbook, columnName, packWorkbook } from '../../helpers/workbook.js';
import { buildZip } from '../../helpers/zip.js';

function rowsIn(workbook: Uint8Array, month: number): string[][] {
  const rows: string[][] = [];
  // The array is the reader's own and changes with the next row.
  openMonthWorkbook(workbook).readMonth(month, (cells) => rows.push([...cells]));
  return rows;
}

/** One sheet, `Jan`, given as XML. */
const january = (rows: string, strings = ''): string[][] =>
  rowsIn(packWorkbook({ sheets: [['Jan', rows]], strings }), 1);

const NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const thrown = (run: () => unknown): unknown => {
  try {
    run();
  } catch (error) {
    return error;
  }
  throw new Error('Nothing was thrown.');
};

const UNREADABLE = {
  code: JsonRpcErrorCode.SerializationError,
  data: { reason: 'unreadable_workbook' },
};

/** A workbook with a sheet for January, and one of its files replaced. */
const packParts = (replaced: { name: string; text: string }): Uint8Array =>
  buildZip(
    [
      {
        name: 'xl/workbook.xml',
        text: '<sheets><sheet name="Jan" sheetId="1" r:id="rId1"/></sheets>',
      },
      {
        name: 'xl/_rels/workbook.xml.rels',
        text: '<Relationship Id="rId1" Target="worksheets/Sheet1.xml"/>',
      },
      { name: 'xl/sharedStrings.xml', text: '<sst></sst>' },
      { name: 'xl/worksheets/Sheet1.xml', text: '<sheetData></sheetData>' },
    ].map((file) => (file.name === replaced.name ? replaced : file)),
  );

describe('months', () => {
  it('are found by the names of the sheets, whatever their order', () => {
    const names = NAMES.toReversed();
    const workbook = buildWorkbook(names.map((name) => ({ name, rows: [[`of ${name}`]] })));
    expect([...openMonthWorkbook(workbook).months].sort((a, b) => a - b)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ]);
    for (const [index, name] of NAMES.entries()) {
      expect(rowsIn(workbook, index + 1)).toEqual([[`of ${name}`]]);
    }
  });

  it('may be spread over several sheets, read one after the other', () => {
    const workbook = buildWorkbook([
      { name: 'Dec_1', rows: [['Date'], ['12/01/2010']] },
      { name: 'NOV', rows: [['Date'], ['11/30/2010']] },
      { name: 'December (2)', rows: [['Date'], ['12/16/2010']] },
      { name: 'Notes', rows: [['Read me']] },
    ]);
    expect(openMonthWorkbook(workbook).months).toEqual(new Set([11, 12]));
    expect(rowsIn(workbook, 12)).toEqual([['Date'], ['12/01/2010'], ['Date'], ['12/16/2010']]);
    expect(rowsIn(workbook, 11)).toEqual([['Date'], ['11/30/2010']]);
  });

  it('without a sheet have no rows', () => {
    const workbook = buildWorkbook([{ name: 'Jan', rows: [['Date']] }]);
    expect(rowsIn(workbook, 2)).toEqual([]);
  });

  it('with an empty sheet have no rows', () => {
    expect(january('')).toEqual([]);
    expect(january('<row r="1" spans="1:1"></row><row r="2" />')).toEqual([]);
  });
});

describe('cells', () => {
  it('hold text from the shared list, and numbers as they are written', () => {
    const rows = [
      ['Delivery Date', 'Delivery Hour', 'Repeated Hour Flag', 'Settlement Point Price'],
      ['11/01/2026', '2', 'N', '-60.62'],
      ['11/01/2026', '2', 'Y', '0'],
    ];
    expect(rowsIn(buildWorkbook([{ name: 'Nov', rows }]), 11)).toEqual(rows);
  });

  it('that are left out, blank, or without a value are empty, and shift nothing', () => {
    expect(
      january(
        '<row r="1"><c r="A1"><v>1</v></c><c r="B1" s="3"/><c r="C1" s="3"></c><c r="F1"><v>6</v></c></row>' +
          '<row r="2"><c r="B2"><v>2</v></c><c r="C2"/></row>' +
          '<row r="3"><c r="A3"><v>3</v></c></row>',
      ),
    ).toEqual([['1', '', '', '', '', '6'], ['', '2'], ['3']]);
  });

  it('go on past column Z', () => {
    const row = Array.from({ length: 60 }, (_, index) => columnName(index));
    expect(row.slice(24, 28)).toEqual(['Y', 'Z', 'AA', 'AB']);
    expect(rowsIn(buildWorkbook([{ name: 'Jan', rows: [row] }]), 1)).toEqual([row]);
  });

  it('may have a formula beside the value', () => {
    expect(january('<row r="1"><c r="A1"><f>1+1</f><v>2</v></c></row>')).toEqual([['2']]);
  });
});

describe('shared text', () => {
  const index = (count: number) =>
    `<row r="1">${Array.from(
      { length: count },
      (_, at) => `<c r="${columnName(at)}1" t="s"><v>${at}</v></c>`,
    ).join('')}</row>`;

  it('joins its runs and keeps the place of an empty entry', () => {
    expect(
      january(
        index(5),
        '<si><t>LZ_WEST</t></si>' +
          '<si/>' +
          '<si><r><rPr><b/></rPr><t>LZ</t></r><r><t xml:space="preserve"> NORTH</t></r></si>' +
          '<si><t/></si>' +
          '<si><t>last</t></si>',
      ),
    ).toEqual([['LZ_WEST', '', 'LZ NORTH', '', 'last']]);
  });

  it('has its characters unescaped once', () => {
    const text = `A & B <"C"> 'D' &lt; &amp;amp;`;
    expect(rowsIn(buildWorkbook([{ name: 'Jan', rows: [[text]] }]), 1)).toEqual([[text]]);
    expect(january(index(1), '<si><t>&quot;x&quot; &apos;y&apos;</t></si>')).toEqual([[`"x" 'y'`]]);
  });
});

describe('a file of another shape', () => {
  it.each([
    ['no list of sheets', ['xl/_rels/workbook.xml.rels', 'xl/sharedStrings.xml']],
    ['no targets for the sheets', ['xl/workbook.xml', 'xl/sharedStrings.xml']],
  ])('has %s', (_, names) => {
    const files = names.map((name) => ({ name, text: '<x/>' }));
    expect(thrown(() => openMonthWorkbook(buildZip(files)))).toMatchObject(UNREADABLE);
  });

  it('has no shared text', () => {
    const files = [
      {
        name: 'xl/workbook.xml',
        text: '<sheets><sheet name="Jan" sheetId="1" r:id="rId1"/></sheets>',
      },
      {
        name: 'xl/_rels/workbook.xml.rels',
        text: '<Relationship Id="rId1" Target="worksheets/Sheet1.xml"/>',
      },
      { name: 'xl/worksheets/Sheet1.xml', text: '<sheetData/>' },
    ];
    expect(thrown(() => openMonthWorkbook(buildZip(files)))).toMatchObject(UNREADABLE);
  });

  it('has no sheet for any month', () => {
    const workbook = buildWorkbook([{ name: 'Sheet1', rows: [['Date']] }]);
    expect(thrown(() => openMonthWorkbook(workbook))).toMatchObject(UNREADABLE);
  });

  it('points at shared text that isn’t there', () => {
    const row = '<row r="1"><c r="A1" t="s"><v>7</v></c></row>';
    expect(thrown(() => january(row, '<si><t>only one</t></si>'))).toMatchObject(UNREADABLE);
  });

  it('has a cell without a place', () => {
    expect(thrown(() => january('<row r="1"><c s="1"><v>7</v></c></row>'))).toMatchObject(
      UNREADABLE,
    );
  });

  it.each([
    ['a cell', '<row r="1"><c r="A1"><v>7</v></c><c r="B1"'],
    ['its first cell', '<row r="1"><c '],
    ['a value', '<row r="1"><c r="A1"><v>7'],
    ['the name of a column', '<row r="1"><c r="A1><v>7</v></c></row>'],
  ])('ends inside %s', (_, rows) => {
    // No other tag follows, so nothing after the cut closes it.
    const sheet = { name: 'xl/worksheets/Sheet1.xml', text: `<sheetData>${rows}` };
    expect(thrown(() => rowsIn(packParts(sheet), 1))).toMatchObject(UNREADABLE);
  });

  it.each([
    ['a tag', '<t<si/'],
    ['the text', '<si><t>half</si>'],
  ])('has shared text that ends inside %s', (_, text) => {
    const strings = { name: 'xl/sharedStrings.xml', text };
    expect(thrown(() => openMonthWorkbook(packParts(strings)))).toMatchObject(UNREADABLE);
  });

  it('has a cell past the last column a workbook can have', () => {
    const row = (column: string) => `<row r="1"><c r="${column}1"><v>7</v></c></row>`;
    expect(january(row('XFD'))[0]).toHaveLength(16_384);
    for (const column of ['XFE', 'ZZZZ', 'ZZZZZZZZZZZZ']) {
      expect(thrown(() => january(row(column)))).toMatchObject(UNREADABLE);
    }
  });

  it.each([
    ['a page', new TextEncoder().encode('<!DOCTYPE html><html></html>')],
    ['nothing', new Uint8Array()],
    ['half a file', buildWorkbook([{ name: 'Jan', rows: [['Date']] }]).slice(0, 400)],
  ])('is %s', (_, bytes) => {
    expect(thrown(() => openMonthWorkbook(bytes))).toMatchObject({
      code: JsonRpcErrorCode.SerializationError,
    });
  });
});
