/**
 * @fileoverview Where EIA's files stop and its API takes over: no hour twice, no hour lost, and the
 * reason an hour has no row. The files are real rows of December 2026. The API's replies are built in
 * the shape of EIA's documentation, since no key was there to record one.
 * @module tests/services/eia/eia-service
 */

import { describe, expect, it } from 'vitest';
import type { LoadRow, Series } from '@/services/grid/types.js';
import { restoreClockAfterEach, utc } from '../../helpers/clock.js';
import { eiaFile, eiaFixture, openEia, regionRef } from '../../helpers/eia.js';
import { gapsOf, isoMinute, range, rowsOf, type Site } from '../../helpers/market.js';

restoreClockAfterEach();

const NOW = '2026-12-23T18:00:00Z';
const HOUR_MS = 3_600_000;
const files = { BALANCE_2026_Jul_Dec: eiaFile(eiaFixture('eia-balance-2026-jul-dec.csv')) };

/** Demand and forecast for each hour asked for and two before it, with demand up to `lastEnd`. */
const api =
  (lastEnd: string): Site =>
  ({ searchParams: query }) => {
    const [first, last] = ['start', 'end'].map((name) => utc(`${query.get(name)}:00Z`));
    const data: object[] = [];
    for (let ms = (first ?? 0) - 2 * HOUR_MS; ms <= (last ?? 0); ms += HOUR_MS) {
      const period = new Date(ms).toISOString().slice(0, 13);
      for (const respondent of query.getAll('facets[respondent][]')) {
        if (ms <= utc(lastEnd)) data.push({ period, respondent, type: 'D', value: '70000' });
        data.push({ period, respondent, type: 'DF', value: '71000' });
      }
    }
    return Response.json({ response: { total: String(data.length), data } });
  };

async function load(
  key: string,
  start: string,
  end: string,
  site?: Site,
): Promise<Series<LoadRow>> {
  const sites = { files, ...(site && { api: site }) };
  const eia = openEia(NOW, sites, site && 'TEST-KEY');
  const found = await eia.call((service, call) =>
    service.load([regionRef(key)], range(start, end), call),
  );
  return found.get(key) ?? { gaps: [], segments: [] };
}

describe('the switch from files to API', () => {
  it('keeps every hour of the files, adds the later ones, and has none twice', async () => {
    const series = await load(
      'PJM',
      '2026-12-22T02:00Z',
      '2026-12-22T09:00Z',
      api('2026-12-22T07:00Z'),
    );
    expect(rowsOf(series).map(({ demandMw, startMs }) => [isoMinute(startMs), demandMw])).toEqual([
      // Labeled 3, 4, and 5 AM UTC in the file.
      ['2026-12-22T02:00Z', 103_068],
      ['2026-12-22T03:00Z', 99_884],
      ['2026-12-22T04:00Z', 97_757],
      ['2026-12-22T05:00Z', 70_000],
      ['2026-12-22T06:00Z', 70_000],
      // Only a forecast.
      ['2026-12-22T07:00Z', undefined],
      ['2026-12-22T08:00Z', undefined],
    ]);
    expect(series.segments.map(({ basis }) => basis)).toEqual(['eia_adjusted', 'eia_as_reported']);
    expect(gapsOf(series)).toEqual(['not_published_yet 2026-12-22T07:00Z..2026-12-22T09:00Z']);
    expect(JSON.stringify(series)).not.toContain('TEST-KEY');
  });
});

describe('a region that lags behind the files', () => {
  it('is not published yet up to the last day the files have, and needs a key after it', async () => {
    // Here ISNE stops on 11-01, and other authorities have demand through local day 12-21.
    expect(gapsOf(await load('ISNE', '2026-11-02T04:00Z', '2026-12-23T05:00Z'))).toEqual([
      'not_published_yet 2026-11-02T05:00Z..2026-12-22T05:00Z',
      'needs_eia_key 2026-12-22T05:00Z..2026-12-23T05:00Z',
    ]);
  });
});

describe('hours still to come', () => {
  it('need no key, which would not have them either', async () => {
    // Authorities file tomorrow's forecast today, so a key can add hours up to tomorrow's midnight.
    expect(gapsOf(await load('PJM', '2026-12-22T07:00Z', '2026-12-31T05:00Z'))).toEqual([
      'needs_eia_key 2026-12-22T07:00Z..2026-12-25T05:00Z',
      'not_published_yet 2026-12-25T05:00Z..2026-12-31T05:00Z',
    ]);
    expect(gapsOf(await load('PJM', '2027-01-05T05:00Z', '2027-01-06T05:00Z'))).toEqual([
      'not_published_yet 2027-01-05T05:00Z..2027-01-06T05:00Z',
    ]);
  });

  it('of the fuel mix begin with the next hour, since it has no forecast', async () => {
    const eia = openEia(NOW, { files });
    const window = range('2026-12-23T05:00Z', '2026-12-24T05:00Z');
    const found = await eia.call((service, call) =>
      service.generation([regionRef('PJM')], window, call),
    );
    expect(gapsOf(found.get('PJM') ?? { gaps: [], segments: [] })).toEqual([
      'needs_eia_key 2026-12-23T05:00Z..2026-12-23T19:00Z',
      'not_published_yet 2026-12-23T19:00Z..2026-12-24T05:00Z',
    ]);
  });
});
