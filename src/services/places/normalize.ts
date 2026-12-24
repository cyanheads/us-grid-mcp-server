/**
 * @fileoverview The one form every place name is compared in, whether a caller typed it or a
 * bundled table holds it.
 * @module services/places/normalize
 */

/**
 * Removed before NFKD, which would turn the acute accent (U+00B4) into a space and a combining
 * mark: apostrophes and the characters typed or pasted in their place, and periods.
 */
const DROPPED = /[\p{Cf}'‘’ʼʻ′´`.]/gu;

const COMBINING_MARKS = /\p{M}/gu;

/** Runs of anything that is neither a letter nor a digit, dashes and no-break spaces included. */
const SEPARATORS = /[^\p{L}\p{N}]+/gu;

const WORD_FORMS = new Map([
  ['saint', 'st'],
  ['sainte', 'ste'],
  ['fort', 'ft'],
  ['mount', 'mt'],
]);

/**
 * What a caller typed, with every run of spaces as one. Half of a surrogate pair becomes U+FFFD, so
 * the text can go into a URL. The patterns that read place names count on both.
 */
export const tidyText = (text: string): string => text.toWellFormed().replace(/\s+/g, ' ').trim();

/** `Saint Louis`, `St. Louis`, and `ST  LOUIS` all give `st louis`. Empty when no letter or digit is left. */
export function normalizeName(text: string): string {
  return text
    .replace(DROPPED, '')
    .normalize('NFKD')
    .replace(COMBINING_MARKS, '')
    .replaceAll('&', ' and ')
    .replace(SEPARATORS, ' ')
    .trim()
    .toLowerCase()
    .split(' ')
    .map((word) => WORD_FORMS.get(word) ?? word)
    .join(' ');
}

/** {@link normalizeName} without its spaces, so `SP15`, `SP-15`, and `sp 15` are one key. */
export function compactName(text: string): string {
  return normalizeName(text).replaceAll(' ', '');
}
