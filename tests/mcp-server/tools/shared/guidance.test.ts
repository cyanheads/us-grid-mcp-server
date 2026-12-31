/**
 * @fileoverview What a caller is told to do next about an item that came back without all of its
 * data: one text for each case, with the times and places of the case in it.
 * @module tests/mcp-server/tools/shared/guidance
 */

import { describe, expect, it } from 'vitest';
import {
  type Asked,
  forecastNotPublishedGuidance,
  needsEiaKeyGuidance,
  noMarketGuidance,
  notAskedGuidance,
  priceNotCoveredGuidance,
  type SeriesQuestion,
  seriesGuidance,
  upstreamUnavailableGuidance,
} from '@/mcp-server/tools/shared/guidance.js';
import { GENERATION_ONLY_AUTHORITIES } from '@/services/eia/authorities.js';
import type { Gap, GapReason, OperatorId, SourceId } from '@/services/grid/types.js';
import { REGIONS } from '@/services/places/data/regions.data.js';
import { restoreClockAfterEach, stopClock, utc } from '../../../helpers/clock.js';
import { gap, price, series } from '../../../helpers/series.js';

restoreClockAfterEach();

/** An hour that was read, before any of the gaps below. */
const READ = price('2010-01-01T06:00Z', 60, 20);

const HISTORY = 'usgrid_list_reference with topic "history" lists how far back each source goes.';

interface Case extends Partial<Omit<SeriesQuestion, 'series'>> {
  gaps?: Gap[];
  hasRows?: boolean;
}

const guide = ({ gaps = [], hasRows = false, ...question }: Case): string | undefined =>
  seriesGuidance({
    asked: 'real_time',
    id: 'TH_SP15_GEN-APND',
    source: 'CAISO',
    ...question,
    series: series(hasRows ? [READ] : [], gaps),
  });

describe('a series that is complete', () => {
  it('needs no guidance', () => {
    expect(guide({ hasRows: true })).toBeUndefined();
  });

  it('is complete with holes that EIA filled and hours that are still to come', () => {
    expect(
      guide({
        asked: 'demand',
        id: 'NYIS',
        source: 'NYISO',
        hasRows: true,
        gaps: [
          gap('2026-12-23T05:00Z', '2026-12-23T07:00Z', 'upstream_unavailable', {
            filledBy: 'EIA',
          }),
          gap('2026-12-24T08:00Z', '2026-12-25T05:00Z', 'not_published_yet'),
        ],
      }),
    ).toBeUndefined();
  });
});

describe('a series cut short', () => {
  it.each([false, true])(
    'gives a waiting caller the retry time before any rows (scan %s)',
    (isScan) => {
      const gaps = [
        gap('2026-07-04T07:00Z', '2026-07-05T07:00Z', 'time_budget', { retryAfterSec: 179 }),
      ];
      expect(guide({ gaps, isScan })).toBe(
        'CAISO could not be asked within this call. Send the same call again in 179 seconds.',
      );
      expect(guide({ gaps, isScan, hasRows: true })).toContain(
        isScan ? 'finish the scan' : 'start set to that time',
      );
    },
  );

  it.each(['time_budget', 'row_ceiling'] as const)(
    'by %s names the start of the rest',
    (reason) => {
      const gaps = [gap('2026-07-04T07:00Z', '2026-12-01T08:00Z', reason)];
      const text =
        'Reading stopped at 2026-07-04T07:00:00Z. For the rest, call again for this item with start set to that time and the same end.';
      expect(guide({ gaps, hasRows: true })).toBe(text);
    },
  );

  it('before its first row is sent again as it was, since a new start would be the same one', () => {
    const stopped = gap('2026-07-04T07:00Z', '2026-12-01T08:00Z', 'time_budget');
    expect(guide({ gaps: [stopped] })).toBe(
      'Time ran out before the first rows were complete. Send the same call again; what was read is kept.',
    );
    // Past hours the source doesn't have, there is a later start to send.
    const old = gap('2026-07-01T07:00Z', '2026-07-04T07:00Z', 'missing_upstream');
    expect(guide({ gaps: [old, stopped] })).toContain('Reading stopped at 2026-07-04T07:00:00Z.');
  });

  it('in a scan is sent again whole, so that events are measured against one line', () => {
    const gaps = [gap('2026-07-04T07:00Z', '2026-12-01T08:00Z', 'time_budget')];
    expect(guide({ gaps, hasRows: true, isScan: true })).toBe(
      'Send the same call again to finish the scan; finished days are kept.',
    );
    // The same call would stop at the same row, so a scan that is out of rows goes on from there.
    expect(
      guide({
        gaps: [gap('2026-07-04T07:00Z', '2026-12-01T08:00Z', 'row_ceiling')],
        hasRows: true,
        isScan: true,
      }),
    ).toContain('Reading stopped at 2026-07-04T07:00:00Z.');
  });
});

describe('a block of conditions with no time left for it', () => {
  it('is asked for again at once, or when its source can be asked', () => {
    expect(notAskedGuidance('SPP', undefined)).toBe(
      'This call ran out of time before reading this. Send the same call again.',
    );
    expect(notAskedGuidance('SPP', 12.4)).toBe(
      'SPP could not be asked within this call. Send the same call again in 13 seconds.',
    );
  });
});

describe('a source that failed', () => {
  it('for the whole window is named', () => {
    const gaps = [gap('2026-12-20T08:00Z', '2026-12-21T08:00Z', 'upstream_unavailable')];
    expect(guide({ gaps })).toBe(
      'CAISO did not answer. Call again for this item in a few minutes.',
    );
    expect(upstreamUnavailableGuidance('ISO-NE')).toBe(
      'ISO-NE did not answer. Call again for this item in a few minutes.',
    );
  });

  it('is the one the gap names, where EIA was asked for part of the window', () => {
    const gaps = [
      gap('2026-12-20T05:00Z', '2026-12-21T05:00Z', 'upstream_unavailable', { source: 'EIA' }),
    ];
    expect(guide({ asked: 'demand', id: 'NYIS', source: 'NYISO', gaps })).toBe(
      'EIA did not answer. Call again for this item in a few minutes.',
    );
  });

  it('for part of the window has its times named, the first of many in full', () => {
    const down = (day: number) =>
      gap(`2026-12-${day}T08:00Z`, `2026-12-${day}T10:00Z`, 'upstream_unavailable');
    expect(guide({ hasRows: true, gaps: [down(10)] })).toBe(
      'CAISO did not answer for 2026-12-10T08:00:00Z to 2026-12-10T10:00:00Z. Ask for that window again in a few minutes.',
    );
    expect(guide({ hasRows: true, gaps: [down(10), down(12)] })).toBe(
      'CAISO did not answer for 2026-12-10T08:00:00Z to 2026-12-10T10:00:00Z and 1 more span listed in gaps. Ask for those windows again in a few minutes.',
    );
    expect(guide({ hasRows: true, gaps: [down(10), down(12), down(14), down(16)] })).toContain(
      'and 3 more spans listed in gaps.',
    );
  });
});

describe('hours the source has not published', () => {
  // NYISO posts the next day's prices at about 09:35 Eastern.
  const tomorrow = { source: 'NYISO', asked: 'day_ahead', id: 'N.Y.C.' } as const;
  const expected = { availableFromMs: utc('2026-12-24T14:35Z') };

  it('are expected at a time, when it is known', () => {
    expect(
      guide({
        ...tomorrow,
        gaps: [gap('2026-12-25T05:00Z', '2026-12-26T05:00Z', 'not_published_yet', expected)],
      }),
    ).toBe(
      'NYISO has not published this window yet; it is expected around 2026-12-24T14:35:00Z. Call again then, or ask for an earlier window.',
    );
    expect(
      guide({
        ...tomorrow,
        gaps: [gap('2026-12-25T05:00Z', '2026-12-26T05:00Z', 'not_published_yet')],
      }),
    ).toBe(
      'NYISO has not published this window yet. Call again later, or ask for an earlier window.',
    );
  });

  it('are named when they are a hole before the last row', () => {
    const hole = (values?: Partial<Gap>) =>
      guide({
        ...tomorrow,
        hasRows: true,
        // Before the hour that was read, so the rows go past it.
        gaps: [gap('2010-01-01T05:00Z', '2010-01-01T06:00Z', 'not_published_yet', values)],
      });
    expect(hole(expected)).toBe(
      'NYISO has not published 2010-01-01T05:00:00Z to 2010-01-01T06:00:00Z yet; it is expected around 2026-12-24T14:35:00Z. Ask for that window again then.',
    );
    expect(hole()).toBe(
      'NYISO has not published 2010-01-01T05:00:00Z to 2010-01-01T06:00:00Z yet. Ask for that window again later.',
    );
  });

  it('are expected at the earliest of several times', () => {
    const day = (date: number) =>
      gap(`2026-12-${date}T05:00Z`, `2026-12-${date + 1}T05:00Z`, 'not_published_yet', {
        availableFromMs: utc(`2026-12-${date - 1}T14:35Z`),
      });
    expect(guide({ ...tomorrow, gaps: [day(26), day(25)] })).toBe(
      'NYISO has not published this window yet; it is expected around 2026-12-24T14:35:00Z. Call again then, or ask for an earlier window.',
    );
  });
});

describe('a window before the source begins', () => {
  const old = (start: string, end: string) => [gap(start, end, 'before_history')];
  const startOf = (question: Case) =>
    /^(.*?)\. Ask for a later window; /.exec(guide(question) ?? '');

  it('names the first day of EIA for what was asked', () => {
    const eia = (asked: Asked, id: string, start: string) =>
      guide({ source: 'EIA', asked, id, gaps: old(start, '2016-02-01T06:00Z') });
    expect(eia('demand', 'PJM', '2014-01-01T05:00Z')).toBe(
      `EIA starts at 2015-07-01. Ask for a later window; ${HISTORY}`,
    );
    expect(eia('demand', 'PJM:CE', '2016-01-01T06:00Z')).toBe(
      `EIA starts at 2018-07-01. Ask for a later window; ${HISTORY}`,
    );
    expect(eia('generation', 'PJM', '2016-01-01T06:00Z')).toBe(
      `EIA starts at 2018-07-01. Ask for a later window; ${HISTORY}`,
    );
  });

  it('counts back from today where a source keeps a moving span', () => {
    stopClock('2026-12-24T08:00:00Z');
    const gaps = old('2020-01-01T08:00Z', '2020-01-02T08:00Z');
    expect(startOf({ gaps })?.[1]).toBe('CAISO starts at 2023-09-24');
    const ercot = (id: string, asked: Asked) => startOf({ source: 'ERCOT', id, asked, gaps })?.[1];
    // Seven days of real-time files and 31 of day-ahead ones, for all but hubs and load zones.
    expect(ercot('7RNCHSLR_ALL', 'real_time')).toBe('ERCOT starts at 2026-12-17');
    expect(ercot('7RNCHSLR_ALL', 'day_ahead')).toBe('ERCOT starts at 2026-11-23');
    const before2010 = old('2009-06-01T05:00Z', '2009-06-02T05:00Z');
    for (const id of ['HB_NORTH', 'LZ_HOUSTON']) {
      expect(startOf({ source: 'ERCOT', id, gaps: before2010 })?.[1]).toBe(
        'ERCOT starts at 2010-12-01',
      );
    }
  });

  it('gives no date it does not know, and none that the window itself disproves', () => {
    expect(
      guide({
        source: 'MISO',
        id: 'INDIANA.HUB',
        gaps: old('2004-01-01T05:00Z', '2004-01-02T05:00Z'),
      }),
    ).toBe(`MISO has nothing this far back. Ask for a later window; ${HISTORY}`);
    // SPP's western area joined EIA's files in 2026, long after their first day.
    expect(
      guide({
        source: 'EIA',
        asked: 'demand',
        id: 'SWPW',
        gaps: old('2020-01-01T07:00Z', '2020-01-02T07:00Z'),
      }),
    ).toBe(`EIA has nothing this far back. Ask for a later window; ${HISTORY}`);
  });

  it('names the first time that was read, when the end of the window has rows', () => {
    expect(
      guide({
        source: 'EIA',
        asked: 'demand',
        id: 'PJM',
        hasRows: true,
        gaps: old('2015-06-01T04:00Z', '2015-07-01T05:00Z'),
      }),
    ).toBe(`EIA starts at 2015-07-01T05:00:00Z, so nothing earlier is here; ${HISTORY}`);
  });
});

describe('a window the source has nothing for', () => {
  const nothing = [gap('2026-12-20T08:00Z', '2026-12-21T08:00Z', 'missing_upstream')];

  it('may be a wrong id', () => {
    const text =
      'CAISO has nothing for ELAP_CEN-APND in this window. Try another window, or check the id with usgrid_find_locations.';
    expect(guide({ id: 'ELAP_CEN-APND', gaps: nothing })).toBe(text);
    expect(guide({ id: 'ELAP_CEN-APND' })).toBe(text);
  });

  it('is laid to EIA where EIA was the one asked', () => {
    const gaps = nothing.map((hole) => ({ ...hole, source: 'EIA' as const }));
    // A region has one ID, so there is no other to look for.
    expect(guide({ source: 'NYISO', asked: 'demand', id: 'NYIS', gaps })).toBe(
      `EIA has no usable figures for NYIS in this window. Try another window; ${HISTORY}`,
    );
  });

  it('is a hole that will stay, beside rows', () => {
    expect(guide({ source: 'NYISO', id: 'LONGIL', gaps: nothing, hasRows: true })).toBe(
      'NYISO has nothing for LONGIL from 2026-12-20T08:00:00Z to 2026-12-21T08:00:00Z. Asking again will not add it.',
    );
    // EIA has demand and generation by the hour for the same areas.
    expect(
      guide({
        source: 'NYISO',
        asked: 'demand',
        id: 'NYIS',
        hasRows: true,
        gaps: [gap('2026-11-19T04:00Z', '2026-11-19T04:55Z', 'missing_upstream')],
      }),
    ).toBe(
      'NYISO has nothing for NYIS from 2026-11-19T04:00:00Z to 2026-11-19T04:55:00Z. Asking again will not add it, but source "eia" may have the whole hour.',
    );
  });

  it('is no surprise for the demand of an authority that only generates', () => {
    const real = new Set(REGIONS.map(({ id }) => id));
    // Those without demand in any row of EIA's file for July to December 2026, as of 12-22.
    expect([...GENERATION_ONLY_AUTHORITIES].sort()).toEqual([
      'AVRN',
      'DEAA',
      'GRID',
      'GWA',
      'SEPA',
      'SIKE',
      'YAD',
    ]);
    for (const id of GENERATION_ONLY_AUTHORITIES) {
      expect(real.has(id)).toBe(true);
      expect(guide({ source: 'EIA', asked: 'demand', id, gaps: nothing })).toBe(
        `${id} reports generation only. Call usgrid_get_generation with regions ["${id}"].`,
      );
    }
    // Its generation can be missing like any other's.
    expect(guide({ source: 'EIA', asked: 'generation', id: 'SEPA', gaps: nothing })).toContain(
      'EIA has no usable figures for SEPA in this window.',
    );
  });
});

describe('hours after the end of EIA’s files', () => {
  const past = [
    gap('2026-12-22T05:00Z', '2026-12-24T05:00Z', 'needs_eia_key', {
      availableThroughMs: utc('2026-12-22T05:00Z'),
    }),
  ];
  const DEMAND =
    "EIA's keyless files run through 2026-12-22T05:00:00Z. Ask for a window ending by then, or have the operator of this server set a working EIA_API_KEY to add later hours.";
  const MIX = `${DEMAND} Even with a key, EIA's fuel mix runs only to about the end of yesterday.`;

  it('need a key, which does little for the fuel mix', () => {
    for (const hasRows of [false, true]) {
      expect(guide({ source: 'EIA', asked: 'demand', id: 'DUK', gaps: past, hasRows })).toBe(
        DEMAND,
      );
      expect(guide({ source: 'EIA', asked: 'generation', id: 'DUK', gaps: past, hasRows })).toBe(
        MIX,
      );
    }
    expect(needsEiaKeyGuidance('demand', utc('2026-12-22T05:00Z'))).toBe(DEMAND);
  });

  it('are said to be past the files when the end of the files is not known', () => {
    expect(needsEiaKeyGuidance('demand', undefined)).toBe(
      "EIA's keyless files end before this window. Ask for an earlier one, or have the operator of this server set a working EIA_API_KEY to add later hours.",
    );
  });
});

describe('several holes', () => {
  it('get a text each, in the order a caller can act on them', () => {
    expect(
      guide({
        source: 'ERCOT',
        asked: 'demand',
        id: 'ERCO',
        hasRows: true,
        gaps: [
          gap('2009-01-01T06:00Z', '2009-01-02T06:00Z', 'missing_upstream', { source: 'EIA' }),
          gap('2026-12-22T06:00Z', '2026-12-23T06:00Z', 'needs_eia_key', {
            source: 'EIA',
            availableThroughMs: utc('2026-12-22T06:00Z'),
          }),
          gap('2026-12-23T06:00Z', '2026-12-23T08:00Z', 'upstream_unavailable'),
          gap('2026-12-23T12:00Z', '2026-12-24T06:00Z', 'time_budget'),
        ],
      }),
    ).toBe(
      [
        'Reading stopped at 2026-12-23T12:00:00Z. For the rest, call again for this item with start set to that time and the same end.',
        'ERCOT did not answer for 2026-12-23T06:00:00Z to 2026-12-23T08:00:00Z. Ask for that window again in a few minutes.',
        "EIA's keyless files run through 2026-12-22T06:00:00Z. Ask for a window ending by then, or have the operator of this server set a working EIA_API_KEY to add later hours.",
        'EIA has no usable figures for ERCO from 2009-01-01T06:00:00Z to 2009-01-02T06:00:00Z. Asking again will not add them.',
      ].join(' '),
    );
  });

  it('leave out one that EIA filled', () => {
    const down = (hour: string, values?: Partial<Gap>) =>
      gap(`2026-12-23T${hour}:00Z`, `2026-12-23T${hour}:30Z`, 'upstream_unavailable', values);
    expect(guide({ hasRows: true, gaps: [down('05', { filledBy: 'EIA' }), down('09')] })).toBe(
      'CAISO did not answer for 2026-12-23T09:00:00Z to 2026-12-23T09:30:00Z. Ask for that window again in a few minutes.',
    );
  });

  it('of one kind are told apart by who left them', () => {
    expect(
      guide({
        source: 'NYISO',
        asked: 'demand',
        id: 'NYIS',
        hasRows: true,
        gaps: [
          gap('2026-12-20T05:00Z', '2026-12-20T06:00Z', 'upstream_unavailable', { source: 'EIA' }),
          gap('2026-12-23T05:00Z', '2026-12-23T06:00Z', 'upstream_unavailable'),
        ],
      }),
    ).toBe(
      'EIA did not answer for 2026-12-20T05:00:00Z to 2026-12-20T06:00:00Z. Ask for that window again in a few minutes. NYISO did not answer for 2026-12-23T05:00:00Z to 2026-12-23T06:00:00Z. Ask for that window again in a few minutes.',
    );
  });

  it('over a window without rows give the one that will change first', () => {
    expect(
      guide({
        source: 'NYISO',
        asked: 'day_ahead',
        id: 'N.Y.C.',
        gaps: [
          gap('2026-12-23T05:00Z', '2026-12-24T05:00Z', 'missing_upstream'),
          gap('2026-12-24T05:00Z', '2026-12-25T05:00Z', 'not_published_yet'),
        ],
      }),
    ).toBe(
      'NYISO has not published this window yet. Call again later, or ask for an earlier window.',
    );
  });
});

describe('prices this server does not have', () => {
  const OTHER =
    'For demand and generation, call usgrid_get_load or usgrid_get_generation with this place in regions.';
  const off = (...markets: OperatorId[]) => ({ disabledMarkets: new Set(markets) });

  it('are PJM’s without a working key', () => {
    const text = `PJM prices need a working PJM key on this server. ${OTHER}`;
    expect(priceNotCoveredGuidance('PJM', off())).toBe(text);
    // The same when PJM refuses the key there is.
    const gaps = [gap('2026-12-20T05:00Z', '2026-12-21T05:00Z', 'key_rejected')];
    expect(guide({ source: 'PJM', id: 'PJM:WESTERN HUB', gaps })).toBe(text);
    expect(guide({ source: 'PJM', id: 'PJM:WESTERN HUB', gaps, hasRows: true })).toBe(text);
  });

  it('are those of a market the operator of the server switched off, PJM included', () => {
    expect(priceNotCoveredGuidance('MISO', off('MISO'))).toBe(
      `MISO prices are switched off on this server. ${OTHER}`,
    );
    expect(priceNotCoveredGuidance('PJM', off('MISO', 'PJM'))).toBe(
      `PJM prices are switched off on this server. ${OTHER}`,
    );
  });

  it('distinguishes no market from a known point without day-ahead prices in a window', () => {
    expect(noMarketGuidance({ key: 'SOCO', name: 'Southern Company' })).toBe(
      'Southern Company (SOCO) has no locational market price. For its demand and fuel mix, call usgrid_get_load or usgrid_get_generation with regions ["SOCO"].',
    );
    expect(guide({ confirmed: true, asked: 'day_ahead' })).toBe(
      'CAISO has no day-ahead prices for TH_SP15_GEN-APND in this window. Try another window or market_type "real_time".',
    );
  });
});

describe('a region without a wind and solar forecast', () => {
  const on = { disabledMarkets: new Set<OperatorId>() };

  it('is named, and a sub-region by its own name', () => {
    expect(forecastNotPublishedGuidance({ key: 'SCL', name: 'Seattle City Light' }, on)).toBe(
      'No public wind and solar forecast covers Seattle City Light (SCL). CAISO, ERCOT, and SPP publish one.',
    );
    expect(
      forecastNotPublishedGuidance(
        {
          key: 'PJM:CE',
          market: 'PJM',
          name: 'PJM Interconnection',
          subRegionName: 'Commonwealth Edison',
        },
        { disabledMarkets: new Set(['PJM']) },
      ),
    ).toContain('covers Commonwealth Edison (PJM:CE).');
  });

  it('has its holes in a list of their own', () => {
    const down = (day: number) =>
      gap(`2026-12-${day}T08:00Z`, `2026-12-${day}T10:00Z`, 'upstream_unavailable');
    const question = { asked: 'generation', id: 'CISO', hasRows: true } as const;
    expect(guide({ ...question, gaps: [down(10), down(12)], gapsIn: 'forecast_gaps' })).toContain(
      'and 1 more span listed in forecast_gaps.',
    );
    // An event's context has no list at all.
    expect(guide({ ...question, gaps: [down(10), down(12)], gapsIn: 'none' })).toContain(
      'and 1 more span. Ask',
    );
  });
});

describe('every reason, for every kind of series', () => {
  const REASONS: GapReason[] = [
    'not_published_yet',
    'before_history',
    'missing_upstream',
    'needs_eia_key',
    'upstream_unavailable',
    'key_rejected',
    'time_budget',
    'row_ceiling',
  ];
  const ASKED: Asked[] = ['real_time', 'day_ahead', 'demand', 'flows', 'generation'];
  const SOURCES: SourceId[] = ['CAISO', 'ERCOT', 'MISO', 'NYISO', 'ISO-NE', 'SPP', 'PJM', 'EIA'];

  it('has a text of whole sentences with nothing left blank', () => {
    let texts = 0;
    for (const reason of REASONS) {
      for (const asked of ASKED) {
        for (const source of SOURCES) {
          for (const hasRows of [false, true]) {
            for (const known of [{}, { availableFromMs: utc('2026-12-26T06:00Z') }]) {
              // Before the hour that was read, so that no gap is one still to come.
              const gaps = [gap('2009-12-01T06:00Z', '2009-12-02T06:00Z', reason, known)];
              const text = guide({ asked, source, hasRows, gaps, isScan: hasRows });
              const label = `${reason} ${asked} ${source} ${hasRows}`;
              expect(text, label).toMatch(/^(?:[A-Z].*[^ .]\.)$/s);
              expect(text, label).not.toMatch(/undefined|null|NaN|Invalid|\[object| {2}|\.\.| ,/);
              texts++;
            }
          }
        }
      }
    }
    expect(texts).toBe(8 * 5 * 8 * 2 * 2);
  });
});

describe('flows between a region and its neighbors', () => {
  const flows = { source: 'EIA', asked: 'flows', id: 'BPAT', gapsIn: 'neighbor_gaps' } as const;

  it('are named as such, so that nothing said of them is taken for the demand', () => {
    const gaps = [gap('2024-06-30T05:00Z', '2024-06-30T06:00Z', 'missing_upstream')];
    expect(guide({ ...flows, gaps })).toBe(
      `EIA has no usable figures for flows between BPAT and its neighbors in this window. Try another window; ${HISTORY}`,
    );
    expect(guide({ ...flows, gaps, hasRows: true })).toBe(
      'EIA has no usable figures for flows between BPAT and its neighbors from 2024-06-30T05:00:00Z to 2024-06-30T06:00:00Z. Asking again will not add them.',
    );
  });

  it('begin with the demand of authorities, and run to where the gap says', () => {
    const old = [gap('2014-01-01T08:00Z', '2014-01-02T08:00Z', 'before_history')];
    expect(guide({ ...flows, gaps: old })).toBe(
      `EIA starts at 2015-07-01. Ask for a later window; ${HISTORY}`,
    );
    const later = [
      gap('2026-12-24T08:00Z', '2026-12-25T08:00Z', 'not_published_yet', {
        availableThroughMs: utc('2026-12-23T08:00Z'),
      }),
    ];
    expect(guide({ ...flows, gaps: later })).toBe(
      "EIA's flows between BPAT and its neighbors run through 2026-12-23T08:00:00Z. Ask for a window that ends by then.",
    );
  });
});
