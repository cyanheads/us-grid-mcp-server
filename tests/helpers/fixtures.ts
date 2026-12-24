/**
 * @fileoverview Reads the trimmed source files under `tests/fixtures`, with a reader of its own so
 * that no expectation goes through the code under test.
 * @module tests/helpers/fixtures
 */

import { readFileSync } from 'node:fs';

export const fixtureBytes = (name: string): Uint8Array =>
  new Uint8Array(readFileSync(new URL(`../fixtures/${name}`, import.meta.url)));

export const fixtureText = (name: string): string => new TextDecoder().decode(fixtureBytes(name));

/** Data rows as cells, quotes removed. No fixture has a comma inside a cell. */
export function fixtureRows(name: string): string[][] {
  const [, ...lines] = new TextDecoder().decode(fixtureBytes(name)).trimEnd().split(/\r?\n/);
  return lines.map((line) => line.replaceAll('"', '').split(','));
}

/** `11/01/2026 1:05:00 PM`, `11/01/2026 13:05:00`, or `11/01/2026 13:05`, as the digits in UTC. */
export function usDateTime(text: string): number {
  const match = /^(\d+)\/(\d+)\/(\d+) (\d+):(\d+)(?::(\d+))?(?: ([AP])M)?$/.exec(text);
  if (!match) throw new Error(`Not a US date and time: ${text}`);
  const [, month, day, year, hour, minute, second = '0', half] = match;
  const hour24 = half ? (Number(hour) % 12) + (half === 'P' ? 12 : 0) : Number(hour);
  return Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    hour24,
    Number(minute),
    Number(second),
  );
}
