/**
 * @fileoverview What becomes of the answers ISO New England can give: errors, refusals, absent files,
 * and files that aren't what they should be. Whatever is wrong with a file, none of it may come out as
 * rows, or as word that ISO-NE has no data.
 * @module tests/services/operators/isone-answers
 */

import { describe, expect, it } from 'vitest';
import { createIsone } from '@/services/operators/isone.js';
import { restoreClockAfterEach, utc } from '../../helpers/clock.js';
import {
  type Answers,
  dayOf,
  daysOf,
  hoursOf,
  openIsone,
  priceFile,
  pricesIn,
  readPrices,
} from '../../helpers/isone.js';
import { gapsOf, LATEST, openMarket, rowsOf } from '../../helpers/market.js';
import { type Answer, askedFiles, sent } from '../../helpers/nyiso.js';
import { dropped, rejection, silence, status } from '../../helpers/upstream.js';

restoreClockAfterEach();

/** Thursday 2026-12-24, 12:30 in Boston. */
const NOON = '2026-12-24T17:30Z';
const FINAL = 'lmp_rt_final_20261221.csv';
const PRELIMINARY = 'lmp_rt_prelim_20261221.csv';
const MONDAY = dayOf('2026-12-21');
const FAILED = ['upstream_unavailable 2026-12-21T05:00Z..2026-12-22T05:00Z'];

const PAGE = '<!DOCTYPE html><html><body><h1>Down for maintenance</h1></body></html>\n';
const page =
  (type: string): Answer =>
  () =>
    new Response(PAGE, { headers: { 'content-type': type } });

describe('a request that fails', () => {
  it.each<[string, Answer]>([
    ['a server error', status(500)],
    ['a gateway error', status(503)],
    ['a dropped connection', dropped],
  ])('is sent three times, and is no missing day: %s', async (_, answer) => {
    const market = openIsone(NOON, { [FINAL]: answer });
    expect(gapsOf(await readPrices(market, MONDAY))).toEqual(FAILED);
    expect(askedFiles(market)).toEqual([FINAL, FINAL, FINAL]);
  });

  it('is unavailable, and not out of time, when the source never answers', async () => {
    const market = openMarket(createIsone, NOON, (_, request) => silence(request));
    expect(gapsOf(await readPrices(market, MONDAY))).toEqual(FAILED);
  });

  it.each([400, 403, 410])('is sent once when the answer is %i', async (code) => {
    const market = openIsone(NOON, { [FINAL]: status(code) });
    expect(gapsOf(await readPrices(market, MONDAY))).toEqual(FAILED);
    expect(askedFiles(market)).toEqual([FINAL]);
  });

  it.each<[string, Record<string, string>, number]>([
    ['the time it names', { 'retry-after': '120' }, 120],
    ['a minute if it names none', {}, 60],
  ])('is sent once under a rate limit, which lasts %s', async (_, headers, retryAfterSec) => {
    const market = openIsone(NOON, { [FINAL]: status(429, headers) });
    const { gaps } = await readPrices(market, MONDAY);
    expect(gaps).toMatchObject([{ reason: 'upstream_unavailable', retryAfterSec }]);
    expect(askedFiles(market)).toEqual([FINAL]);
  });

  it('leaves only its own hole', async () => {
    const market = openIsone(NOON, { [FINAL]: status(500) });
    const series = await readPrices(market, daysOf('2026-12-20', '2026-12-22'));
    expect(rowsOf(series)).toEqual([
      ...pricesIn('2026-12-20T05:00Z', '2026-12-21T05:00Z'),
      ...pricesIn('2026-12-22T05:00Z', '2026-12-23T05:00Z'),
    ]);
    expect(gapsOf(series)).toEqual(FAILED);
  });
});

describe('a file that ISO-NE answers 404 for', () => {
  it('is missing for a day long gone, once both files are', async () => {
    const market = openIsone(NOON, { [FINAL]: status(404), [PRELIMINARY]: status(404) });
    expect(gapsOf(await readPrices(market, MONDAY))).toEqual([
      'missing_upstream 2026-12-21T05:00Z..2026-12-22T05:00Z',
    ]);
    expect(askedFiles(market)).toEqual([FINAL, PRELIMINARY]);
  });

  it("can still come when it is yesterday's, though today's is there", async () => {
    const market = openIsone(NOON, {
      'lmp_rt_prelim_20261223.csv': status(404),
      'WW_DALMP_ISO_20261223.csv': status(404),
    });
    const both = daysOf('2026-12-23', '2026-12-24');
    expect(gapsOf(await readPrices(market, both))).toEqual([
      'not_published_yet 2026-12-23T05:00Z..2026-12-24T05:00Z',
      'not_published_yet 2026-12-24T17:00Z..2026-12-25T05:00Z',
    ]);
    expect(gapsOf(await readPrices(market, both, { type: 'day_ahead' }))).toEqual([
      'not_published_yet 2026-12-23T05:00Z..2026-12-24T05:00Z',
    ]);
  });

  it('is a hole of the day-ahead market, which has some until 2016', async () => {
    const market = openIsone(NOON, { 'WW_DALMP_ISO_20151205.csv': status(404) });
    const window = daysOf('2015-12-04', '2015-12-06');
    const series = await readPrices(market, window, { type: 'day_ahead' });
    expect(rowsOf(series)).toHaveLength(48);
    expect(gapsOf(series)).toEqual(['missing_upstream 2015-12-05T05:00Z..2015-12-06T05:00Z']);
  });
});

/** What can come with status 200 in place of a file. */
const spoiled = (
  file: string,
  { date, price }: { date: [from: string, to: string]; price: [from: string, to: string] },
): [string, Answer][] => {
  const hub = file.indexOf('.H.INTERNAL_HUB');
  return [
    ['a page', page('text/html')],
    ['a page sent as a file', page('text/csv')],
    ['the answer of the other path, for a day it lacks', sent('No data exists for this period.')],
    ['an empty reply', sent('')],
    ['the file of another day', sent(file.replaceAll(...date))],
    ['a renamed price column', sent(file.replace(...price))],
    ['a file without a header', sent(file.replace(/"H",[^\n]*\n"H",[^\n]*\n/, ''))],
    ['an hour in another form', sent(file.replaceAll(/,"?05"?,/g, ',5:00,'))],
    ['a word for a price', sent(file.replace(/(INTERNAL_HUB"(?:,"HUB")?),[^,]*/, '$1,N/A'))],
    ['a file without its last line', sent(file.slice(0, file.lastIndexOf('"T"')))],
    ['a file cut inside a line', sent(file.slice(0, hub + 25))],
    ['a file cut before the place asked for', sent(file.slice(0, hub - 30))],
    [
      'a file cut after the first hour',
      sent(file.slice(0, file.indexOf('.H.INTERNAL_HUB', hub + 1))),
    ],
  ];
};

describe('a file with status 200', () => {
  const other: [string, string] = ['12/21/2026', '12/20/2026'];

  it.each(
    spoiled(priceFile('final', '2026-12-21'), {
      date: other,
      price: ['Locational Marginal Price', 'Price'],
    }),
  )('is unavailable, and left to no other file, when it is %s', async (_, answer) => {
    const market = openIsone(NOON, { [FINAL]: answer });
    const series = await readPrices(market, MONDAY);
    expect(rowsOf(series)).toEqual([]);
    expect(gapsOf(series)).toEqual(FAILED);
    expect(askedFiles(market)).toEqual([FINAL]);
  });

  it.each(
    spoiled(priceFile('dayahead', '2026-12-21'), {
      date: other,
      price: ['Locational Marginal Price', 'Price'],
    }),
  )('is unavailable day-ahead when it is %s', async (_, answer) => {
    const market = openIsone(NOON, { 'WW_DALMP_ISO_20261221.csv': answer });
    const series = await readPrices(market, MONDAY, { type: 'day_ahead' });
    expect(rowsOf(series)).toEqual([]);
    expect(gapsOf(series)).toEqual(FAILED);
  });

  const today = priceFile('prelim', '2026-12-24', { hours: hoursOf('2026-12-24').slice(0, 12) });
  it.each([
    ['a server error', status(500)] as [string, Answer],
    ...spoiled(today, { date: ['12/24/2026', '12/23/2026'], price: [',LMP,', ',Price,'] }),
  ])("gives no latest price, yesterday's least of all, when today's is %s", async (_, answer) => {
    const market = openIsone(NOON, { 'lmp_rt_prelim_20261224.csv': answer });
    const series = await readPrices(market, LATEST);
    expect(series.segments).toEqual([]);
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2026-12-24T17:00Z..2026-12-24T18:00Z']);
  });
});

describe('the list of locations', () => {
  const NAME = 'WW_DALMP_ISO_20261224.csv';
  const file = priceFile('dayahead', '2026-12-24');
  const listFrom = (answers: Answers) =>
    openIsone(NOON, answers).call((module, call) => module.locations(call));

  it.each<[string, Answer]>([
    ['a server error', status(500)],
    ['a page', page('text/html')],
    ['a page sent as a file', page('text/csv')],
    ['an empty reply', sent('')],
    ['a renamed column', sent(file.replace('Location Type', 'Kind'))],
    ['a file cut after three places', sent(file.slice(0, file.indexOf('.I.ROSETON') - 30))],
  ])("fails, and isn't yesterday's or a part of it, for %s", async (_, answer) => {
    const failure = await rejection(listFrom({ [NAME]: answer }));
    expect(failure).toMatchObject({ data: { reason: expect.any(String) } });
  });

  it('fails when two days have no file', async () => {
    const failure = await rejection(
      listFrom({ [NAME]: status(404), 'WW_DALMP_ISO_20261223.csv': status(404) }),
    );
    expect(failure).toMatchObject({ data: { reason: 'unexpected_reply' } });
  });
});

it('takes the time of the reply when a file does not say when it was written', async () => {
  const file = priceFile('final', '2026-12-21');
  const market = openIsone(NOON, { [FINAL]: sent(file, '2026-12-22T19:55Z') });
  const { segments } = await readPrices(market, MONDAY);
  expect(segments[0]?.sources[0]?.publishedAtMs).toBe(utc('2026-12-22T19:55Z'));
  const stated = priceFile('final', '2026-12-21', { writtenAt: '12/22/2026 14:52:03 EST' });
  const other = openIsone(NOON, { [FINAL]: sent(stated, '2026-12-22T19:55Z') });
  const found = await readPrices(other, MONDAY);
  expect(found.segments[0]?.sources[0]?.publishedAtMs).toBe(utc('2026-12-22T19:52:03Z'));
});
