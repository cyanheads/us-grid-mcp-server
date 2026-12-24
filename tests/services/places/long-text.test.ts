/**
 * @fileoverview Place names with long runs of spaces, long texts, and broken characters. Each run
 * reads as one space, and each test ends well inside its time limit.
 * @module tests/services/places/long-text
 */

import { describe, expect, it } from 'vitest';
import { openPlaces } from '../../helpers/places.js';

const RUNS = [' ', '\t', '\n', '\u00a0', ' \n\t'];

describe('a run of spaces', () => {
  it.each([
    ['Houston,', 'TX', 'Houston, TX'],
    ['Cook County,', 'IL', 'Cook County, IL'],
    ['City of', 'Seattle, WA', 'City of Seattle, WA'],
    ['Zone', 'J', 'Zone J'],
    ['Chicago, IL', 'USA', 'Chicago, IL USA'],
  ])('reads as one between "%s" and "%s"', async (before, after, plain) => {
    const places = openPlaces();
    const expected = await places.resolve(plain, 'region');
    expect(expected.kind).toBe('region');
    for (const run of RUNS) {
      const typed = `${run.repeat(50)}${before}${run.repeat(600)}${after}${run.repeat(50)}`;
      expect(await places.resolve(typed, 'region')).toEqual(expected);
    }
  });

  it('is one space in a search too', async () => {
    const places = openPlaces();
    const expected = await places.search('Cook County, IL');
    expect(expected.matches.length).toBeGreaterThan(0);
    expect(await places.search(`Cook${' '.repeat(600)}County,\n\n\nIL `)).toEqual(expected);
  });

  it.each([
    ['numbers', `1 1${' '.repeat(600)}x`],
    ['a number', `1${' '.repeat(3_000)}x`],
    ['a name', `qq${' '.repeat(20_000)}x`],
    ['a name and a country', `qq${' '.repeat(20_000)}U.S.A.${' '.repeat(20_000)}x`],
  ])('after %s is read in one pass', async (_, text) => {
    const places = openPlaces();
    expect(await places.resolve(text, 'region')).toMatchObject({ kind: 'not_found' });
    expect((await places.search(text)).matches).toEqual([]);
  });
});

describe('two numbers', () => {
  it.each([
    '47.6, -122.3',
    '47.6,-122.3',
    '47.6 -122.3',
    '47.6;-122.3',
    '(47.6, -122.3)',
    '( 47.6 , −122.3 )',
    '47.6° N, 122.3° W',
    '47.6 °N 122.3 °W',
    '47 122',
    '  47.6   ,   -122.3  ',
  ])('are coordinates: %s', async (text) => {
    expect(await openPlaces().resolve(text, 'region')).toMatchObject({
      kind: 'not_found',
      why: 'not_a_name',
    });
  });
});

describe('200 characters', () => {
  it.each([
    ['commas after numbers', `1 1${','.repeat(196)}x`],
    ['commas and spaces', `1 1${', '.repeat(98)}x`],
    ['commas after a name', `qq${','.repeat(197)}x`],
    ['digits', '1'.repeat(200)],
    ['degree marks', '7°'.repeat(100)],
    ['periods', '1.'.repeat(100)],
    ['one letter', 'a'.repeat(200)],
    ['short words', 'q '.repeat(100)],
    ['a repeated country', 'the united states '.repeat(11)],
    ['a repeated county', 'county of cook, '.repeat(12)],
    ['underscores', 'q_'.repeat(100)],
  ])('of %s name nothing', async (_, text) => {
    const { kind } = await openPlaces().resolve(text, 'region');
    expect(kind).toBe('not_found');
  });
});

describe('half of a surrogate pair', () => {
  it('leaves an ID that can be sent on, and the other places in the call their answers', async () => {
    const places = openPlaces();
    const [odd, houston] = await places.resolveAll(['CAISO:FOO\ud800BAR-APND', 'Houston'], 'price');
    expect(houston).toMatchObject({ kind: 'point', point: { id: 'LZ_HOUSTON' } });
    if (odd?.kind === 'point') expect(() => encodeURIComponent(odd.point.id)).not.toThrow();
    else expect(odd?.kind).toBe('not_found');
  });
});
