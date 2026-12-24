/**
 * @fileoverview Reads the text side of a tool result the way a Markdown reader shows it, so that it
 * can be held against the structured side value by value.
 * @module tests/helpers/surfaces
 */

import { expect } from 'vitest';

/** What both sides of a tool result hold, with the text blocks joined. */
export interface Surfaces {
  isError: boolean;
  structured: Record<string, unknown>;
  text: string;
}

export function surfacesOf(result: {
  content?: readonly { text?: string; type: string }[] | undefined;
  isError?: boolean | undefined;
  structuredContent?: unknown;
}): Surfaces {
  return {
    isError: result.isError === true,
    structured: result.structuredContent as Record<string, unknown>,
    text: (result.content ?? []).map(({ text }) => text ?? '').join('\n\n'),
  };
}

/** The single entry of `results`, for a call that names one thing. Throws on none or several. */
export function only<T>({ results }: { results: readonly T[] }): T {
  const [result, ...others] = results;
  if (!result || others.length > 0) throw new Error(`${results.length} results.`);
  return result;
}

/**
 * The text of a piece of inline Markdown that is meant to hold only text. It fails on a character
 * that a reader would take as markup: emphasis, code, a link, a tag.
 */
export function shownText(inline: string): string {
  let shown = '';
  for (let at = 0; at < inline.length; ) {
    const rest = inline.slice(at);
    const token = /^\\([!-/:-@[-`{-~])/.exec(rest) ?? /^&#(\d+);/.exec(rest) ?? /^<br>/.exec(rest);
    if (token) {
      const [whole, part] = token;
      shown +=
        whole === '<br>'
          ? '\n'
          : whole.startsWith('&#')
            ? String.fromCodePoint(Number(part))
            : part;
      at += whole.length;
      continue;
    }
    if (/^(?:[`*[\]|~]|<[a-z/!?])/i.test(rest)) {
      throw new Error(`Live markup at ${at} in: ${inline}`);
    }
    shown += rest.charAt(0);
    at++;
  }
  return shown;
}

export interface ShownTable {
  columns: string[];
  rows: string[][];
}

const cellsOf = (line: string): string[] =>
  // A pipe after an odd number of backslashes is text.
  line
    .split(/(?<=(?<!\\)(?:\\\\)*)\|/)
    .slice(1, -1)
    .map((cell) => shownText(cell.trim()));

/** Every table in the text, as a reader shows it. A line break in a cell would end its row early. */
export function shownTables(text: string): ShownTable[] {
  const tables: ShownTable[] = [];
  let lines: string[] = [];
  const close = () => {
    const [header, rule, ...rows] = lines;
    if (header && /^\|(?: ?:?-+:? ?\|)+$/.test(rule ?? '')) {
      const columns = cellsOf(header);
      const cells = rows.map(cellsOf);
      const uneven = cells.find((row) => row.length !== columns.length);
      if (uneven) throw new Error(`${uneven.length} cells under ${columns.length} columns`);
      tables.push({ columns, rows: cells });
    }
    lines = [];
  };
  for (const line of text.split('\n')) {
    if (line.startsWith('|')) lines.push(line);
    else close();
  }
  close();
  return tables;
}

/** What the caller is told, on the side that holds data. */
export interface ToldError {
  code: number;
  data: { reason: string; recovery?: { hint?: string }; retryable?: boolean };
  message: string;
}

/** The error of a result, after a check that its text says the same. */
export function toldError({ isError, structured, text }: Surfaces): ToldError {
  expect(isError).toBe(true);
  const error = structured.error as ToldError;
  const plain = text.replace(/\\([!-/:-@[-`{-~\n])/g, '$1').replaceAll('&#32;', ' ');
  // Values the caller may copy are code in the text.
  const withoutCode = (value: string) => value.replaceAll('`', '');
  expect(withoutCode(plain)).toContain(withoutCode(error.message));
  expect(error.data.recovery?.hint).toBeTruthy();
  expect(withoutCode(plain)).toContain(withoutCode(error.data.recovery?.hint ?? ''));
  expect(plain).toContain(error.data.reason);
  return error;
}
