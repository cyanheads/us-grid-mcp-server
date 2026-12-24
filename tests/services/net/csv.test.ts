/**
 * @fileoverview Lines, cells, columns, numbers, and a file joined back from byte ranges cut anywhere.
 * @module tests/services/net/csv
 */

import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import { describe, expect, it } from 'vitest';
import {
  checkLastBreak,
  eachLine,
  findColumns,
  joinRanges,
  type LinePiece,
  numberAt,
  readLines,
  splitCells,
  splitRow,
} from '@/services/net/csv.js';
import { fixtureBytes } from '../../helpers/fixtures.js';
import { joinBytes } from '../../helpers/zip.js';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const linesOf = (source: string | Uint8Array): string[] => {
  const lines: string[] = [];
  eachLine(source, (line) => lines.push(line));
  return lines;
};

const failure = (reason: string, message: string) =>
  expect.objectContaining({
    code: JsonRpcErrorCode.SerializationError,
    data: expect.objectContaining({ reason }),
    message: expect.stringContaining(message),
  });

/** Every byte string of `size`, the last one shorter. */
const slices = (bytes: Uint8Array, size: number): Uint8Array[] =>
  Array.from({ length: Math.ceil(bytes.length / size) }, (_, index) =>
    bytes.slice(index * size, (index + 1) * size),
  );

describe('eachLine', () => {
  it.each([
    ['line feeds', 'a,1\nb,2\n'],
    ['carriage returns', 'a,1\r\nb,2\r\n'],
    ['no break at the end', 'a,1\nb,2'],
    ['blank lines', '\n\r\na,1\n\n\r\nb,2\n\n'],
  ])('reads a text with %s', (_, text) => {
    expect(linesOf(text)).toEqual(['a,1', 'b,2']);
    expect(linesOf(encoder.encode(text))).toEqual(['a,1', 'b,2']);
  });

  it('keeps spaces and a return inside a line, and gives nothing for an empty text', () => {
    expect(linesOf(' a \rb \n')).toEqual([' a \rb ']);
    expect(linesOf('')).toEqual([]);
  });

  it('drops the byte order mark of UTF-8 bytes', () => {
    expect(
      linesOf(joinBytes([new Uint8Array([0xef, 0xbb, 0xbf]), encoder.encode('a\nb')])),
    ).toEqual(['a', 'b']);
  });
});

describe('readLines', () => {
  const TEXT = '\uFEFFName,Preis\r\nCañon–City,1.5\r\n\r\n東京,-2\r\nend';
  const LINES = ['Name,Preis', 'Cañon–City,1.5', '東京,-2', 'end'];

  it('reads the same lines whatever size the chunks are', async () => {
    const bytes = encoder.encode(TEXT);
    for (let size = 1; size <= bytes.length; size++) {
      const lines: string[] = [];
      const body = ReadableStream.from(slices(bytes, size)) as ReadableStream<Uint8Array>;
      await readLines(body, (line) => lines.push(line));
      expect(lines).toEqual(LINES);
    }
  });

  it('stops at an error from the caller and releases the stream', async () => {
    let isCancelled = false;
    const body = new ReadableStream<Uint8Array>({
      pull: (controller) => controller.enqueue(encoder.encode('a\nb\n')),
      cancel: () => {
        isCancelled = true;
      },
    });
    const seen: string[] = [];
    await expect(
      readLines(body, (line) => {
        seen.push(line);
        if (line === 'b') throw new Error('not recognized');
      }),
    ).rejects.toThrow('not recognized');
    expect(seen).toEqual(['a', 'b']);
    expect(isCancelled).toBe(true);
  });

  it("passes on the stream's own error after the lines before it", async () => {
    const chunks = [encoder.encode('a\nb')];
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        const chunk = chunks.shift();
        if (chunk) controller.enqueue(chunk);
        else controller.error(new Error('connection reset'));
      },
    });
    const seen: string[] = [];
    await expect(readLines(body, (line) => seen.push(line))).rejects.toThrow('connection reset');
    expect(seen).toEqual(['a']);
  });
});

describe('splitCells', () => {
  it.each([
    ['11/01/2026 00:05:00,N.Y.C.,34.79', ['11/01/2026 00:05:00', 'N.Y.C.', '34.79']],
    ['a,,', ['a', '', '']],
    ['', ['']],
    // ISO-NE quotes text and not numbers.
    [
      '"D","11/01/2026",01,"4000",".H.INTERNAL_HUB","HUB",36.73',
      ['D', '11/01/2026', '01', '4000', '.H.INTERNAL_HUB', 'HUB', '36.73'],
    ],
    ['"a,b",c', ['a,b', 'c']],
    ['"say ""hi""",2', ['say "hi"', '2']],
    ['"","",""', ['', '', '']],
    ['"""",x', ['"', 'x']],
    ['a,"b"', ['a', 'b']],
    ['"a",', ['a', '']],
    [',"a"', ['', 'a']],
    // A quote inside an unquoted cell is just a character.
    ['6" pipe,"x"', ['6" pipe', 'x']],
  ])('%s', (line, cells) => {
    expect(splitCells(line)).toEqual(cells);
  });

  it.each(['"a,b', 'x,"a""', '"'])('refuses a quote that never closes: %s', (line) => {
    expect(() => splitCells(line)).toThrow(failure('unclosed_quote', 'no closing quote'));
  });
});

describe('splitRow', () => {
  const header = ['Time', 'Forecast', 'Demand', 'Response'];

  it('takes a row as long as its header, with blank cells, or longer', () => {
    expect(splitRow('00:05,22872,23328,', header, 'Demand')).toEqual([
      '00:05',
      '22872',
      '23328',
      '',
    ]);
    expect(splitRow('00:05,1,2,3,', header, 'Demand')).toEqual(['00:05', '1', '2', '3', '']);
  });

  it('refuses a shorter one, which may end inside a number', () => {
    expect(() => splitRow('00:05,22872,233', header, 'Demand')).toThrow(
      failure('cut_short', 'Demand: the file breaks off before its end.'),
    );
  });
});

describe('checkLastBreak', () => {
  it('takes text and bytes that end with a line break', () => {
    expect(() => checkLastBreak('a,b\r\n1,2\r\n', 'Load')).not.toThrow();
    expect(() => checkLastBreak(encoder.encode('a,b\n1,2\n'), 'Load')).not.toThrow();
  });

  it.each([
    ['a,b\n1,2', 'cut_short', 'the file breaks off before its end'],
    ['a,b\r\n1,2\r', 'cut_short', 'the file breaks off before its end'],
    ['', 'unexpected_reply', 'the reply is empty'],
    ['<!DOCTYPE html><html></html>', 'unexpected_reply', 'a page came in place of data'],
  ])('refuses %j as %s', (text, reason, detail) => {
    const error = failure(reason, `Load: ${detail}.`);
    expect(() => checkLastBreak(text, 'Load')).toThrow(error);
    expect(() => checkLastBreak(encoder.encode(text), 'Load')).toThrow(error);
  });
});

describe('findColumns', () => {
  // The header of EIA's file spells one name with two spaces, and SPP's yearly files pad each one.
  const header = [
    'UTC Time at End of Hour',
    ' Coal Market',
    'Net Generation (MW) from Pumped Storage  (Adjusted)',
    'Demand (MW)',
    'Demand (MW)',
  ];

  it('gives positions under the names of the caller, whatever the spacing', () => {
    expect(
      findColumns(
        header,
        'EIA930',
        {
          end: 'UTC Time at End of Hour',
          pumped: 'Net Generation (MW) from Pumped Storage (Adjusted)',
        },
        { coal: 'Coal Market', forecast: 'Demand Forecast (MW)' },
      ),
    ).toEqual({ end: 0, pumped: 2, coal: 1 });
  });

  it('takes the first of two equal headers, and the first known name that is there', () => {
    expect(findColumns(header, 'EIA930', { demand: 'Demand (MW)' })).toEqual({ demand: 3 });
    expect(
      findColumns(['Load', 'Average Actual Load'], 'GenMix', {
        demand: ['Average Actual Load', 'Load'],
      }),
    ).toEqual({ demand: 1 });
    expect(findColumns(['Load'], 'GenMix', { demand: ['Average Actual Load', 'Load'] })).toEqual({
      demand: 0,
    });
  });

  it('names every required column that is missing, and no optional one', () => {
    expect(() =>
      findColumns(
        ['demand (mw)', 'Hour'],
        'EIA930_BALANCE_2026_Jul_Dec',
        { hour: 'Hour', demand: 'Demand (MW)', load: ['Average Actual Load', 'Load'] },
        { forecast: 'Demand Forecast (MW)' },
      ),
    ).toThrow(
      expect.objectContaining({
        code: JsonRpcErrorCode.SerializationError,
        message:
          'EIA930_BALANCE_2026_Jul_Dec: the header lacks Demand (MW), Average Actual Load or Load.',
        data: {
          reason: 'missing_columns',
          report: 'EIA930_BALANCE_2026_Jul_Dec',
          missing: ['Demand (MW)', 'Average Actual Load or Load'],
        },
      }),
    );
  });
});

describe('numberAt', () => {
  it.each([
    ['34.79', 34.79],
    [' -0.56 ', -0.56],
    ['0', 0],
    ['1e3', 1000],
    ['.5', 0.5],
  ])('reads %j', (cell, value) => {
    expect(numberAt(['x', cell], 1)).toBe(value);
  });

  it('never makes a missing value zero', () => {
    expect(numberAt([''], 0)).toBeUndefined();
    expect(numberAt(['  \t'], 0)).toBeUndefined();
    expect(numberAt(['1'], 3)).toBeUndefined();
    expect(numberAt(['1'], undefined)).toBeUndefined();
  });

  it.each(['N/A', '-', '1,234', 'NaN', 'Infinity', '34.79*'])('refuses %j', (cell) => {
    expect(() => numberAt([cell], 0)).toThrow(failure('not_a_number', cell));
  });

  it('quotes no more than the start of a long cell', () => {
    expect(() => numberAt(['<'.repeat(5_000)], 0)).toThrow(
      failure('not_a_number', `"${'<'.repeat(40)}" stands`),
    );
  });
});

describe('joinRanges', () => {
  /** Feeds the ranges in the order given and puts the pieces back in file order. */
  function join(ranges: readonly Uint8Array[], arrival: readonly number[]): LinePiece[] {
    const joiner = joinRanges(ranges.length);
    const pieces = arrival.flatMap((index) => {
      const range = (ranges[index] ?? new Uint8Array()).slice();
      const given = joiner.add(index, range).map((piece) => ({
        order: piece.order,
        bytes: piece.bytes.slice(),
      }));
      // The buffer is the caller's again once the pieces are read.
      range.fill(0x21);
      return given;
    });
    return pieces.sort((a, b) => a.order - b.order);
  }

  function permutations(count: number): number[][] {
    if (count === 0) return [[]];
    return permutations(count - 1).flatMap((rest) =>
      Array.from({ length: count }, (_, at) => rest.toSpliced(at, 0, count - 1)),
    );
  }

  /** Every piece is whole lines, and together they are the file. */
  function expectWhole(pieces: readonly LinePiece[], file: Uint8Array): void {
    expect(joinBytes(pieces.map(({ bytes }) => bytes))).toEqual(file);
    expect(new Set(pieces.map(({ order }) => order)).size).toBe(pieces.length);
    for (const { bytes } of pieces.slice(0, -1)) expect(bytes.at(-1)).toBe(0x0a);
    expect(pieces.map(({ bytes }) => decoder.decode(bytes)).join('')).toBe(decoder.decode(file));
  }

  // `é`, `–`, and `東` take two, three, and three bytes.
  const FILE = 'a,1\nCafé–東,22\n\nlong line without a break,3\r\nz,4\n';

  it.each([
    ['ends with a line break', FILE],
    ['ends without one', FILE.slice(0, -1)],
    ['has no line break at all', 'Café–東,22'],
    ['starts with a line break', `\n${FILE}`],
    ['is only line breaks', '\n\n\n\n'],
  ])('gives back a file that %s, cut at any size', (_, text) => {
    const file = encoder.encode(text);
    for (let size = 1; size <= file.length + 1; size++) {
      const ranges = slices(file, size);
      const forward = ranges.map((_range, index) => index);
      const evens = forward.filter((index) => index % 2 === 0);
      const odds = forward.filter((index) => index % 2 === 1);
      for (const arrival of [forward, forward.toReversed(), [...odds, ...evens]]) {
        expectWhole(join(ranges, arrival), file);
      }
    }
  });

  it('gives back the file in every order five ranges can arrive', () => {
    const file = encoder.encode(FILE);
    // 13 bytes puts one edge inside `東`, and leaves a middle range with no line break.
    const ranges = slices(file, 13);
    expect(ranges).toHaveLength(5);
    expect(ranges[0]?.at(-1)).toBe(encoder.encode('東')[0]);
    expect(ranges[2]).not.toContain(0x0a);
    for (const arrival of permutations(5)) expectWhole(join(ranges, arrival), file);
  });

  it('gives a line as soon as its last part arrives, and never twice', () => {
    const joiner = joinRanges(3);
    const add = (index: number, text: string) =>
      joiner.add(index, encoder.encode(text)).map(({ bytes }) => decoder.decode(bytes));
    expect(add(2, 'c\nd\n')).toEqual(['d\n']);
    expect(add(1, 'b')).toEqual([]);
    expect(add(0, 'x\ny\na')).toEqual(['x\n', 'y\n', 'abc\n']);
  });

  it('cuts exactly on a line break without an empty piece', () => {
    const joiner = joinRanges(2);
    expect(joiner.add(0, encoder.encode('a\n')).map(({ bytes }) => decoder.decode(bytes))).toEqual([
      'a\n',
    ]);
    expect(joiner.add(1, encoder.encode('b\n')).map(({ bytes }) => decoder.decode(bytes))).toEqual([
      'b\n',
    ]);
  });

  it("gives back a NYISO file's lines", () => {
    const file = fixtureBytes('nyiso-realtime-zone-20261101.csv');
    const pieces = join(slices(file, 100), [...slices(file, 100).keys()].toReversed());
    const lines: string[] = [];
    for (const { bytes } of pieces) eachLine(bytes, (line) => lines.push(line));
    expect(lines).toEqual(decoder.decode(file).trimEnd().split('\r\n'));
  });
});
