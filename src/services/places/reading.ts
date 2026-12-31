/**
 * @fileoverview Reads a caller's text as a name and the market it is given with. The resolver and the
 * search both read through here, so a text that one of them understands, the other does too.
 * @module services/places/reading
 */

import type { OperatorId } from '@/services/grid/types.js';
import { parseOperatorId } from '@/services/operators/operator-ids.js';
import {
  findRegion,
  idForm,
  looksLikeId,
  placeWithId,
  readPart,
  readState,
  splitPrefix,
  withoutExtras,
  withoutThe,
} from './bundled-places.js';
import { compactName, tidyText } from './normalize.js';
import type { RegionMatch, Resolution } from './types.js';

/** What the bundled tables make of a name, if anything. */
export type Answer = (name: string) => Resolution | undefined;

export interface Reading {
  /** What the name gives by itself. Never set beside `market` or `prefix`. */
  answer?: Resolution;
  /** The market the text names beside the name. */
  market?: OperatorId;
  /** What to look up. */
  name: string;
  /** What the text has before a colon: a market, an authority, or `EIA`. The name has to be in it. */
  prefix?: string;
  /** The whole text, without what people write around a place. */
  text: string;
}

const MIN_LENGTH = 2;

export const isTooShort = (text: string): boolean => compactName(text).length < MIN_LENGTH;

const isPrefix = (prefix: string): boolean =>
  idForm(prefix) === 'EIA' ||
  parseOperatorId(prefix) !== undefined ||
  findRegion(prefix) !== undefined;

/** What people write after a market's name and mean all of it. */
const WHOLE_MARKET = /^(?:(?:electric|electricity|power) )?(?:grid|iso|market|region|rto|system)$/i;

/** What they write after any other name. A `region` or a `system` can be a part of one. */
const WHOLE_GRID = / (?:(?:electric|electricity|power) )?grid$/i;

const MARKS = new Set(' ,;()[]');

/** `Zone J` for `Zone J,` and for `(Zone J)`. `West zone (Zone A)` keeps the bracket that ends it. */
function withoutMarks(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && MARKS.has(text[start] ?? '')) start++;
  while (end > start && MARKS.has(text[end - 1] ?? '')) end--;
  const inside = text.slice(start, end);
  return inside.lastIndexOf('(') > inside.lastIndexOf(')') ? `${inside})` : inside;
}

/** Words in the longest spelling of a market: `ISO - NE`. */
const MAX_MARKET_WORDS = 3;

/**
 * `NYISO Zone J`, `Zone J, NYISO`, and `Zone J (NYISO)`: a market beside a name, without a colon. `PJM RTO`
 * is all of the market. The ID `PJM-RTO`, one word, is a node's.
 */
function readMarket(text: string): Pick<Reading, 'market' | 'name'> | undefined {
  const words = text.split(' ');
  for (let count = Math.min(MAX_MARKET_WORDS, words.length - 1); count > 0; count--) {
    for (const [beside, rest] of [
      [words.slice(0, count), words.slice(count)],
      [words.slice(-count), words.slice(0, -count)],
    ] as const) {
      const market = parseOperatorId(withoutMarks(beside.join(' ')));
      const name = withoutMarks(rest.join(' '));
      if (!market || name === '') continue;
      return WHOLE_MARKET.test(name) ? { name: market } : { market, name };
    }
  }
  return;
}

const regionIn = (answer: Resolution | undefined): RegionMatch | undefined =>
  answer && 'region' in answer ? answer.region : undefined;

/** Whether two answers are one place, or the second is a part of an area that the first names. */
function isWithin(outer: Resolution | undefined, inner: Resolution | undefined): boolean {
  if (outer?.kind === 'point' || inner?.kind === 'point') {
    return (
      outer?.kind === 'point' &&
      inner?.kind === 'point' &&
      outer.point.market === inner.point.market &&
      outer.point.id === inner.point.id
    );
  }
  const [all, part] = [regionIn(outer), regionIn(inner)];
  if (!all || !part) return false;
  if (all.key === part.key) return true;
  // A county gets all of its authority too, and nothing else there is a part of that county.
  const isNamed = outer !== undefined && 'matchedOn' in outer && outer.matchedOn !== 'county';
  return isNamed && all.subRegion === undefined && all.authority === part.authority;
}

/** Two long names. Every place to cut a text is tried, which takes too long for a text of many words. */
const MAX_WORDS_OF_TWO = 12;

/** `New York City Zone J`: two names of one place, with no more than a comma between. */
function readTwoNames(text: string, answer: Answer): Pick<Reading, 'answer' | 'name'> | undefined {
  const words = text.split(' ');
  if (words.length > MAX_WORDS_OF_TWO) return;
  const read = (from: number, to?: number) => {
    const name = withoutMarks(words.slice(from, to).join(' '));
    // A state beside a name says which one it is, and isn't a name of the same place.
    const own = readState(name) === undefined ? answer(name) : undefined;
    return own && { answer: own, name };
  };
  for (let at = 1; at < words.length; at++) {
    const first = read(0, at);
    const second = first && read(at);
    if (isWithin(first?.answer, second?.answer)) return second;
    if (isWithin(second?.answer, first?.answer)) return first;
  }
  return;
}

/**
 * The first way to read a text that means something: as it stands, then without what people write around
 * a place, then as a name beside its market, and then as two names of one place. `text` is tidy.
 */
export function readText(text: string, answer: Answer): Reading {
  const named = (name: string): Reading | undefined => {
    const own = answer(name);
    return own && { answer: own, name, text };
  };
  const bare = withoutThe(text);

  const prefixed = splitPrefix(text);
  if (prefixed && isPrefix(prefixed.prefix)) {
    const { prefix, rest } = prefixed;
    const market = parseOperatorId(prefix);
    const local = answer(rest) ? undefined : withoutExtras(rest);
    const name = local !== undefined && answer(local) ? local : rest;
    return { name, prefix, text, ...(market && { market }) };
  }

  // `The Dalles` is a town, and `Dalles` is none.
  const whole = named(text) ?? (bare === text ? undefined : named(bare));
  if (whole) return whole;
  const inMarket = readMarket(bare);
  // Protect a bracketed zone from being stripped as an aside. A trailing country comes off first.
  if (inMarket?.market && text.endsWith(')') && answer(inMarket.name)) {
    return { ...inMarket, text };
  }
  const local = withoutExtras(text);
  if (local !== undefined && (!looksLikeId(local) || placeWithId(local))) {
    return readText(tidyText(local), answer);
  }
  if (inMarket) return inMarket.market ? { ...inMarket, text } : readText(inMarket.name, answer);
  const area = bare.replace(WHOLE_GRID, '');
  // `the Eastern grid` is no place called Eastern.
  const isPart = area === bare || readPart(area) !== undefined;
  return (isPart ? undefined : named(area)) ?? { name: text, text, ...readTwoNames(bare, answer) };
}
