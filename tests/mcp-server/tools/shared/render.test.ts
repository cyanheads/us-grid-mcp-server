/**
 * @fileoverview The Markdown twin of a tool's output: every value of `structuredContent` is in it,
 * under its own name, and no text from a source can break out of its line or cell.
 * @module tests/mcp-server/tools/shared/render
 */

import { markdown } from '@cyanheads/mcp-ts-core/utils';
import { describe, expect, it } from 'vitest';
import { renderFields } from '@/mcp-server/tools/shared/render.js';
import { toGaps, toRowTimes, toSources } from '@/mcp-server/tools/shared/schemas.js';
import { gap, price, segment, sourceRef } from '../../../helpers/series.js';

function render(fields: Record<string, unknown>): string {
  const text = markdown();
  renderFields(text, fields);
  return text.build();
}

/** Undoes backslash escapes, as a Markdown reader does. */
const read = (text: string): string => text.replace(/\\([!-/:-@[-`{-~])/g, '$1');

/** Every value in an output, with the name of the field it is in. */
function leaves(value: unknown, path: string[] = []): { name: string; text: string }[] {
  if (value === undefined) return [];
  if (Array.isArray(value)) return value.flatMap((item) => leaves(item, path));
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value).flatMap(([key, item]) => leaves(item, [...path, key]));
  }
  return [{ name: path.at(-1) ?? '', text: String(value) }];
}

describe('renderFields', () => {
  it('writes single values as lines and flat lists as tables', () => {
    expect(
      render({
        outcome: 'ok',
        rows_total: 2,
        has_more: false,
        next_offset: undefined,
        summary: { mean: 0, max: { price: 1999.5, interval_start: '2026-12-23T10:00:00Z' } },
        utilities: ['Con Edison', 'PSEG LI'],
        rows: [
          { minutes: 60, price: 20 },
          { minutes: 55, price: -3.5, segment: 1 },
        ],
      }),
    ).toBe(
      [
        '- **outcome:** ok',
        '- **rows_total:** 2',
        '- **has_more:** false',
        '- **summary.mean:** 0',
        '- **summary.max.price:** 1999.5',
        '- **summary.max.interval_start:** 2026-12-23T10:00:00Z',
        '- **utilities:** Con Edison; PSEG LI',
        '',
        '**rows** (2)',
        '',
        '| minutes | price | segment |',
        '| --- | --- | --- |',
        '| 60 | 20 |  |',
        '| 55 | -3.5 | 1 |',
      ].join('\n'),
    );
  });

  it('says when a list is empty, and gives a nested value a column of its own', () => {
    expect(
      render({ gaps: [], events: [{ peak: { price: 9 }, zones: ['A', 'B'] }, { note: null }] }),
    ).toBe(
      [
        '**gaps:** none',
        '',
        '**events** (2)',
        '',
        '| peak.price | zones | note |',
        '| --- | --- | --- |',
        '| 9 | A; B |  |',
        '|  |  | null |',
      ].join('\n'),
    );
  });

  it('writes a list whose entries hold lists as one block for each', () => {
    const text = render({
      results: [
        { requested: 'SP15', rows: [{ price: 1 }], gaps: [] },
        { requested: 'Zone J', rows: [{ price: 2 }] },
      ],
    });
    expect(text).toContain('**results 1 of 2**\n\n- **requested:** SP15\n\n**rows** (1)');
    expect(text).toContain('**gaps:** none\n\n**results 2 of 2**\n\n- **requested:** Zone J');
  });

  it('has nothing for an object without values', () => {
    expect(render({})).toBe('');
    expect(render({ notice: undefined })).toBe('');
  });

  it('carries every value of a whole result, under its name', () => {
    const rows = [price('2026-11-01T05:15Z', 5, 34.79), price('2026-11-01T06:15Z', 5, -0.56)];
    const parts = [
      segment(rows.slice(0, 1), { sources: [sourceRef({ supplies: 'demand' }), sourceRef()] }),
      segment(rows.slice(1), { basis: 'eia_adjusted', sources: [sourceRef({ source: 'EIA' })] }),
    ];
    const output = {
      results: [
        {
          requested: 'N.Y.C. (Zone J)',
          outcome: 'partial',
          guidance: 'Reading stopped at 2026-11-01T07:00:00Z. Call again.',
          location: {
            id: 'N.Y.C.',
            alternates: [{ id: 'HB_HOUSTON', name: 'Houston Hub', type: 'hub' }],
          },
          series: [
            {
              market_type: 'real_time',
              summary: { mean: 17.115, max: { price: 34.79 }, negative_intervals: 1 },
              rows: rows.map((row, index) => ({
                ...toRowTimes(row, 'America/New_York', index),
                price: row.price,
              })),
              sources: toSources(parts),
              gaps: toGaps([
                gap('2026-11-01T07:00Z', '2026-11-01T08:00Z', 'time_budget'),
                gap('2026-11-01T08:00Z', '2026-11-01T09:00Z', 'needs_eia_key', { source: 'EIA' }),
              ]),
            },
            { market_type: 'day_ahead', rows: [], sources: [], gaps: [] },
          ],
        },
        { requested: 'Atlantis', outcome: 'not_found', why: 'no_match' },
      ],
      deferred: ['Houston', 'Chicago'],
    };
    const text = read(render(output));
    const found = leaves(output);
    expect(found.length).toBeGreaterThan(60);
    for (const { name, text: value } of found) {
      expect(text).toContain(value);
      expect(text).toContain(name);
    }
    // As often as it occurs, not just once.
    const count = (part: string) => text.split(part).length - 1;
    expect(count('2026-11-01T12:00:00Z')).toBe(3);
    expect(count('**rows:** none')).toBe(1);
  });

  describe('text from a source', () => {
    const HOSTILE = [
      'NODE_1 | forged | cell',
      '# Heading',
      '| a | b |',
      '<img src=x onerror=alert(1)>',
      '[click](https://evil.test) ![x](https://evil.test/p.png)',
      '**bold** `code` ~~gone~~ \\| &lt;',
    ];

    /** The cells of each line that starts like a table row. A pipe after a backslash is text. */
    const cellsOf = (text: string): string[][] =>
      text
        .split('\n')
        .filter((line) => line.startsWith('|'))
        .map((line) => line.split(/(?<=(?<!\\)(?:\\\\)*)\|/).slice(1, -1))
        .map((cells) => cells.map((cell) => read(cell.trim())));

    it('stays in its own cell', () => {
      const text = render({ rows: HOSTILE.map((name, id) => ({ id, name })) });
      expect(cellsOf(text)).toEqual([
        ['id', 'name'],
        ['---', '---'],
        ...HOSTILE.map((name, id) => [String(id), name]),
      ]);
    });

    it('stays in its own row when it has a line break', () => {
      // A table row ends at a line break, so what follows would read as the next row's id.
      const text = render({ rows: [{ id: 7, name: 'Alert\nissued', price: 5 }] });
      expect(text.split('\n').filter((line) => line !== '')).toHaveLength(4);
      expect(cellsOf(text)[2]).toHaveLength(3);
    });

    it('stays in its own item of the list, line breaks and all', () => {
      const message = 'Thunder Storm Alert\r\n\r\n# issued\n- at 16:05';
      expect(render({ message, outcome: 'ok' })).toBe(
        '- **message:** Thunder Storm Alert&#13;\\\n&#13;\\\n\\# issued\\\n\\- at 16:05\n- **outcome:** ok',
      );
    });

    it('starts no link, image, or tag', () => {
      for (const name of HOSTILE) {
        expect(render({ name })).not.toMatch(/(?<!\\)\[click|(?<!\\)\[x|(?<!\\)<img/);
      }
    });

    it('reads as it was written', () => {
      for (const name of [...HOSTILE, 'HB_WEST*', '.H.INTERNAL_HUB', 'a_b_']) {
        expect(read(render({ name }))).toBe(`- **name:** ${name}`);
      }
    });
  });
});
