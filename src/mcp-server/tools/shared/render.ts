/**
 * @fileoverview Turns a tool's output into Markdown without leaving anything out: every field is
 * found by walking the output itself, so `content` can't fall behind `structuredContent`.
 * @module mcp-server/tools/shared/render
 */

import {
  escapeMarkdownInline,
  isRecord,
  type MarkdownBuilder,
  markdown,
} from '@cyanheads/mcp-ts-core/utils';

type Fields = Readonly<Record<string, unknown>>;

/** A string, number, boolean, or null, or a list of them. It fits on one line or in one cell. */
function isPlain(value: unknown): boolean {
  return Array.isArray(value) ? value.every((item) => !isRecord(item)) : !isRecord(value);
}

/** A source's text for a table cell, which would end at a line break. */
export function toCell(text: string): string {
  return text
    .split(/\r\n|\r|\n/)
    .map(escapeMarkdownInline)
    .join('<br>');
}

/** `write` escapes one text. A list item, unlike a cell, can hold line breaks as they are. */
function toText(value: unknown, write = escapeMarkdownInline): string {
  if (value === undefined) return '';
  return Array.isArray(value)
    ? value.map((item) => write(String(item))).join('; ')
    : write(String(value));
}

/** One entry per value, with nested objects written as `peak.price`. Lists of objects stay whole. */
function flatten(fields: Fields, prefix = ''): [name: string, value: unknown][] {
  return Object.entries(fields).flatMap(([name, value]): [string, unknown][] => {
    if (value === undefined) return [];
    return isRecord(value) ? flatten(value, `${prefix}${name}.`) : [[`${prefix}${name}`, value]];
  });
}

/** A table with a column for every field any row has, in the order they first appear. */
function renderTable(text: MarkdownBuilder, rows: readonly [string, unknown][][]): void {
  const columns = [...new Set(rows.flatMap((row) => row.map(([name]) => name)))];
  text.table(
    columns,
    rows.map((row) => {
      const cells = new Map(row);
      return columns.map((column) => toText(cells.get(column), toCell));
    }),
  );
}

/**
 * Writes an object's own values one to a line, then each list of objects under its name: as a table
 * where every row is flat, else one block per entry. An empty list is written as `none`.
 */
export function renderFields(text: MarkdownBuilder, fields: Fields): void {
  const entries = flatten(fields);
  const isLine = ([, value]: [string, unknown]) =>
    isPlain(value) && !(Array.isArray(value) && value.length === 0);
  const lines = entries.filter(isLine);
  if (lines.length > 0) {
    text.list(lines.map(([name, value]) => `**${name}:** ${toText(value)}`));
  }
  for (const [name, value] of entries) {
    if (!Array.isArray(value) || isLine([name, value])) continue;
    if (value.length === 0) {
      text.paragraph(`**${name}:** none`);
      continue;
    }
    const records = value.filter(isRecord);
    const rows = records.map((record) => flatten(record));
    if (rows.every((row) => row.every(([, cell]) => isPlain(cell)))) {
      text.paragraph(`**${name}** (${rows.length})`);
      renderTable(text, rows);
      continue;
    }
    for (const [index, record] of records.entries()) {
      text.paragraph(`**${name} ${index + 1} of ${records.length}**`);
      renderFields(text, record);
    }
  }
}

/**
 * The `content` of a result made of items: each under its heading, then the fields beside the items.
 * `headingOf` returns Markdown, so it escapes what it quotes.
 */
export function renderSections<Item extends Fields>(
  items: readonly Item[],
  headingOf: (item: Item) => string,
  rest: Fields,
): { type: 'text'; text: string }[] {
  const text = markdown();
  for (const item of items) {
    text.h2(headingOf(item));
    renderFields(text, item);
  }
  renderFields(text, rest);
  return [{ type: 'text', text: text.build() }];
}

/** `format` of a tool with one result for each region, headed by the region's name. */
export const formatRegionResults = <
  Item extends Fields & { region?: { name: string } | undefined; requested: string },
>({
  results,
  ...rest
}: {
  [field: string]: unknown;
  results: readonly Item[];
}) =>
  renderSections(
    results,
    ({ region, requested }) => escapeMarkdownInline(region?.name ?? requested),
    rest,
  );
