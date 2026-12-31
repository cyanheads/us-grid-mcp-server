/**
 * @fileoverview The planner over the real operators and the real EIA service: which of them serves
 * each hour, what EIA fills, and what is said about the hours that nobody has. Every number in the
 * files names its own time and its source, so a row in the wrong place shows.
 * @module tests/services/grid/planner
 */

import { describe, expect, it } from 'vitest';
import { getGridService } from '@/services/grid/grid-service.js';
import type { CallScope, Interval, LoadRow, Series, Span, Window } from '@/services/grid/types.js';
import { restoreClockAfterEach, startCall, utc } from '../../helpers/clock.js';
import { eiaFile } from '../../helpers/eia.js';
import {
  after,
  gapsOf,
  isoMinute,
  range,
  rowsOf,
  type Site,
  settle,
  startsOf,
  steps,
} from '../../helpers/market.js';
import { misoSite, sentJson, totalLoad } from '../../helpers/miso.js';
import {
  type Answer,
  archiveOf,
  datesFrom,
  dayOf,
  forecastFile,
  loadFile,
  sent,
  siteWith,
  startsIn,
} from '../../helpers/nyiso.js';
import { openSpp } from '../../helpers/spp-portal.js';
import { csv, rejection, silence, status } from '../../helpers/upstream.js';
import {
  balanceFile,
  caisoDemand,
  caisoForecast,
  caisoNuclear,
  type EiaHours,
  eiaDemand,
  eiaForecast,
  eiaGas,
  eiaHost,
  type Grid,
  HOSTS,
  openGrid,
  outlookDemand,
  outlookHost,
  subRegionFile,
} from '../../helpers/whole-grid.js';

restoreClockAfterEach();

/** 14:15 on a Wednesday in California, where the day before yesterday began at 08:00 UTC on 12-21. */
const NOW = '2026-12-23T22:15Z';
const SWITCH = '2026-12-21T08:00Z';

/** EIA's newest file that day: demand to the end of 12-21, the forecast a day further. */
const CISO: EiaHours = {
  key: 'CISO',
  start: '2026-10-31T07:00Z',
  end: '2026-12-22T08:00Z',
  forecastTo: '2026-12-23T08:00Z',
};
const EIA_FILE = 'EIA930_BALANCE_2026_Jul_Dec.csv';
const EIA = eiaHost({ BALANCE_2026_Jul_Dec: balanceFile([CISO]) });

const california = (outlook = outlookHost(NOW), eia = EIA) =>
  openGrid(NOW, { [HOSTS.caisoOutlook]: outlook, [HOSTS.eiaFiles]: eia });

/** Writing and reading megabytes of files takes real time on a busy machine. */
const HEAVY = { timeout: 30_000 };

const OUTLOOK_FAILS = status(500);
const OUTLOOK_LACKS = status(404, { 'content-type': 'text/html' }, '<title>404</title>');

/** Who a series' rows come from, and when: `EIA 2026-11-10T08:00Z..2026-12-21T08:00Z`. */
const partsOf = ({ segments }: Series<Interval>): string[] =>
  segments.map(
    ({ span, sources }) =>
      `${sources[0]?.source} ${isoMinute(span.startMs)}..${isoMinute(span.endMs)}`,
  );

/** Gaps with who was asked and who filled them: `CAISO: missing_upstream 08:00Z..09:00Z`. */
const reasonsOf = (series: Series<Interval>): string[] =>
  gapsOf(series).map((text, index) => {
    const { filledBy, source } = series.gaps[index] ?? {};
    return `${source}: ${text}${filledBy ? `, filled by ${filledBy}` : ''}`;
  });

/** What the test's NYISO files say for an interval that ends then, the same in every zone. */
const nyisoDemand = (endMs: number): number => (endMs - utc('2018-01-01T00:00Z')) / 300_000;

/** A day's file is labeled from 00:00, where the day before ended, to 23:55. */
const demandDay = (date: string) => loadFile(startsIn(...dayOf(date), 5), nyisoDemand);

const eiaRows = (start: string, end: string): LoadRow[] =>
  steps(start, end, 60).map((at) => ({
    startMs: utc(at),
    lengthSec: 3600,
    demandMw: eiaDemand(utc(at)),
    dayAheadForecastMw: eiaForecast(utc(at)),
  }));

const caisoRows = (start: string, end: string): LoadRow[] =>
  steps(start, end, 5).map((at) => ({
    startMs: utc(at),
    lengthSec: 300,
    demandMw: caisoDemand(utc(at)),
    dayAheadForecastMw: caisoForecast(utc(at)),
    latestForecastMw: caisoForecast(utc(at)),
  }));

/**
 * Every moment of the window has one row, or else a gap that says why it has none. A gap that EIA
 * filled is there beside the rows, and so is a forecast for an hour whose demand is missing.
 */
function expectWhole(series: Series<LoadRow>, { startMs, endMs }: Span): void {
  const rows = rowsOf(series);
  for (const [index, row] of rows.entries()) {
    const next = rows[index + 1];
    if (next) expect(row.startMs + row.lengthSec * 1000).toBeLessThanOrEqual(next.startMs);
  }
  const open = series.gaps.filter(({ filledBy }) => filledBy === undefined);
  const spans = [
    ...open,
    ...rows
      .filter(({ demandMw }) => demandMw !== undefined)
      .map((row) => ({ startMs: row.startMs, endMs: row.startMs + row.lengthSec * 1000 })),
  ].sort((a, b) => a.startMs - b.startMs);
  let atMs = startMs;
  for (const span of spans) {
    expect(isoMinute(Math.max(span.startMs, startMs))).toBe(isoMinute(atMs));
    atMs = span.endMs;
  }
  expect(isoMinute(Math.min(atMs, endMs))).toBe(isoMinute(endMs));
}

const spanOf = (window: Window): Span => {
  if (window.kind !== 'range') throw new Error('Not a range.');
  return { startMs: window.startMs, endMs: window.endMs };
};

/** The one series of a list. */
function only<Row extends Interval>([series, ...others]: readonly Series<Row>[]): Series<Row> {
  if (!series || others.length > 0) throw new Error('Not one series.');
  return series;
}

describe('the switch between an operator and EIA', () => {
  it('is one instant: EIA has every hour before it, and the operator all after', async () => {
    const grid = california();
    const series = only(await grid.load(['CISO'], range('2026-11-10T08:00Z', '2026-12-23T22:00Z')));
    expect(partsOf(series)).toEqual([
      `EIA 2026-11-10T08:00Z..${SWITCH}`,
      `CAISO ${SWITCH}..2026-12-23T22:00Z`,
    ]);
    expect(series.segments.map(({ basis }) => basis)).toEqual(['eia_adjusted', 'telemetry']);
    expect(rowsOf(series)).toEqual([
      ...eiaRows('2026-11-10T08:00Z', SWITCH),
      ...caisoRows(SWITCH, '2026-12-23T22:00Z'),
    ]);
    expect(series.gaps).toEqual([]);
    // One file from EIA, and from CAISO only the three days that are its own.
    expect(grid.asked().toSorted()).toEqual([
      'www.caiso.com 20261221/demand.csv',
      'www.caiso.com 20261222/demand.csv',
      'www.caiso.com current/demand.csv',
      `www.eia.gov sixMonthFiles/${EIA_FILE}`,
    ]);
  });

  it('is at the same instant for generation', async () => {
    const series = only(
      await california().generation(['CISO'], range('2026-11-10T08:00Z', '2026-12-23T22:00Z')),
    );
    expect(partsOf(series)).toEqual([
      `EIA 2026-11-10T08:00Z..${SWITCH}`,
      `CAISO ${SWITCH}..2026-12-23T22:00Z`,
    ]);
    const rows = rowsOf(series);
    expect(startsOf(rows)).toEqual([
      ...steps('2026-11-10T08:00Z', SWITCH, 60),
      ...steps(SWITCH, '2026-12-23T22:00Z', 5),
    ]);
    for (const { mw, startMs } of rows) {
      const isEia = startMs < utc(SWITCH);
      expect(isEia ? mw.natural_gas : mw.nuclear).toBe(
        isEia ? eiaGas(startMs) : caisoNuclear(startMs),
      );
    }
  });

  it.each([
    ['31 days of files are read from the operator', '2026-11-23T08:00Z', ['CAISO']],
    ['a day more is left to EIA', '2026-11-22T08:00Z', ['EIA', 'CAISO']],
  ])('%s', async (_, start, sources) => {
    // To the end of today, whose last hours are ahead and count for nothing.
    const series = only(await california().load(['CISO'], range(start, '2026-12-24T08:00Z')));
    expect(series.segments.map((segment) => segment.sources[0]?.source)).toEqual(sources);
    expect(startsOf(rowsOf(series)).slice(0, 1)).toEqual([start]);
    const switchAt = sources.length > 1 ? SWITCH : start;
    expect(rowsOf(series).find(({ lengthSec }) => lengthSec === 300)?.startMs).toBe(utc(switchAt));
    expect(rowsOf(series).at(-1)?.startMs).toBe(utc('2026-12-24T07:50Z'));
    // Generation has files of its own, and the same limit.
    const mix = only(await california().generation(['CISO'], range(start, '2026-12-23T22:00Z')));
    expect(mix.segments.map((segment) => segment.sources[0]?.source)).toEqual(sources);
  });

  it.each([
    ['100 days of SPP demand are its own', '2026-09-15T05:00Z', '2026-09-15T05:00Z'],
    ['a day more is left to EIA', '2026-09-14T05:00Z', '2026-12-21T06:00Z'],
  ])('%s', HEAVY, async (_, start, switchAt) => {
    const portal = openSpp(NOW).site;
    const eia = balanceFile([
      { key: 'SWPP', start: '2026-09-01T05:00Z', end: '2026-12-22T06:00Z' },
    ]);
    const grid = openGrid(NOW, {
      [HOSTS.spp]: portal,
      [HOSTS.eiaFiles]: eiaHost({ BALANCE_2026_Jul_Dec: eia }),
    });
    // Three days of forecast come after today. They are in one file, so they don't count.
    const end = '2026-12-27T06:00Z';
    const series = only(await grid.load(['SWPP'], range(start, end)));
    const rows = rowsOf(series);
    expect(rows.find(({ lengthSec }) => lengthSec === 300)?.startMs).toBe(utc(switchAt));
    expect(rows.filter(({ startMs }) => startMs < utc(switchAt))).toEqual(eiaRows(start, switchAt));
    const ends = rows.map(({ lengthSec, startMs }) => startMs + lengthSec * 1000);
    expect(rows.map(({ startMs }) => startMs)).toEqual([utc(start), ...ends.slice(0, -1)]);
    expect(ends.at(-1)).toBe(utc(end));
    expect(series.gaps).toEqual([]);
  });

  it('is where the operator begins, for a window that starts before that', async () => {
    // NYISO's zone load begins on 2018-06-01, at 04:00 UTC.
    const grid = openGrid(NOW, {
      [HOSTS.nyiso]: siteWith({
        '20180601pal.csv': sent(
          loadFile(startsIn('2018-06-01T04:00Z', '2018-06-02T04:00Z', 5), nyisoDemand),
        ),
        '20180602pal.csv': sent(loadFile([utc('2018-06-02T04:00Z')], nyisoDemand)),
        '20180601isolf.csv': sent(
          forecastFile(startsIn('2018-06-01T04:00Z', '2018-06-02T04:00Z', 60), eiaForecast),
        ),
      }),
      [HOSTS.eiaFiles]: eiaHost({
        BALANCE_2018_Jan_Jun: balanceFile(
          [{ key: 'NYIS', start: '2018-05-01T04:00Z', end: '2018-07-01T04:00Z' }],
          { isOldLayout: true },
        ),
      }),
    });
    const window = range('2018-05-31T04:00Z', '2018-06-02T04:00Z');
    const series = only(await grid.load(['NYIS'], window));
    expect(partsOf(series)).toEqual([
      'EIA 2018-05-31T04:00Z..2018-06-01T04:00Z',
      'NYISO 2018-06-01T04:00Z..2018-06-02T04:00Z',
    ]);
    expect(startsOf(rowsOf(series))).toEqual([
      ...steps('2018-05-31T04:00Z', '2018-06-01T04:00Z', 60),
      ...steps('2018-06-01T04:00Z', '2018-06-02T04:00Z', 5),
    ]);
    expect(series.gaps).toEqual([]);
  });

  it('leaves a window that ends before it to EIA alone, and one that starts after it to the operator', async () => {
    const grid = california();
    const before = only(await grid.load(['CISO'], range('2026-11-02T08:00Z', SWITCH)));
    expect(partsOf(before)).toEqual([`EIA 2026-11-02T08:00Z..${SWITCH}`]);
    expect(grid.asked()).toEqual([`www.eia.gov sixMonthFiles/${EIA_FILE}`]);
    const after = only(await grid.load(['CISO'], range(SWITCH, '2026-12-22T08:00Z')));
    expect(partsOf(after)).toEqual([`CAISO ${SWITCH}..2026-12-22T08:00Z`]);
    expect(grid.asked().every((asked) => asked.startsWith('www.caiso.com '))).toBe(true);
  });

  describe('when EIA skips a daily rewrite of its file', () => {
    /** Demand ends a day short of the switch, with the forecast a day further, as ever. */
    const LATE = '2026-12-20T08:00Z';
    const late = () =>
      eiaHost({ BALANCE_2026_Jul_Dec: balanceFile([{ ...CISO, end: LATE, forecastTo: SWITCH }]) });

    it('moves back to where EIA has demand, for as long as the operator keeps it', async () => {
      const grid = california(outlookHost(NOW), late());
      const window = range('2026-11-10T08:00Z', '2026-12-23T22:00Z');
      const series = only(await grid.load(['CISO'], window));
      expect(partsOf(series)).toEqual([
        `EIA 2026-11-10T08:00Z..${LATE}`,
        `CAISO ${LATE}..2026-12-23T22:00Z`,
      ]);
      // EIA's forecast for the late day has gone: the operator has the day's demand.
      expect(rowsOf(series)).toEqual([
        ...eiaRows('2026-11-10T08:00Z', LATE),
        ...caisoRows(LATE, '2026-12-23T22:00Z'),
      ]);
      expect(series.gaps).toEqual([]);
      const mix = only(await grid.generation(['CISO'], window));
      expect(partsOf(mix)).toEqual(partsOf(series));
      expect(mix.gaps).toEqual([]);
    });

    it('does so for a window that ends before the switch', async () => {
      const grid = california(outlookHost(NOW), late());
      const window = range('2026-11-02T08:00Z', SWITCH);
      const series = only(await grid.load(['CISO'], window));
      expect(partsOf(series)).toEqual([
        `EIA 2026-11-02T08:00Z..${LATE}`,
        `CAISO ${LATE}..${SWITCH}`,
      ]);
      expectWhole(series, spanOf(window));
      expect(series.gaps).toEqual([]);
    });

    it('leaves a gap when the file is further behind than the operator is read for', async () => {
      const stale = { ...CISO, end: '2026-11-15T08:00Z', forecastTo: '2026-11-16T08:00Z' };
      const eia = eiaHost({ BALANCE_2026_Jul_Dec: balanceFile([stale]) });
      const grid = california(outlookHost(NOW), eia);
      const window = range('2026-11-10T08:00Z', '2026-12-23T22:00Z');
      const series = only(await grid.load(['CISO'], window));
      expect(partsOf(series).at(-1)).toBe(`CAISO ${SWITCH}..2026-12-23T22:00Z`);
      expect(reasonsOf(series)).toEqual([`EIA: needs_eia_key 2026-11-15T08:00Z..${SWITCH}`]);
      // The three days after the switch.
      expect(grid.asked().filter((asked) => asked.startsWith('www.caiso.com '))).toHaveLength(3);
    });

    it('keeps to the share of rows, and says where it stopped', async () => {
      const grid = california(outlookHost(NOW), late());
      const window = range('2026-11-10T08:00Z', '2026-12-23T22:00Z');
      // 960 hours of EIA's come before the late day, and an hour of it is 12 rows.
      const changes = { rowsPerSeries: 1_000 };
      const series = only(await grid.load(['CISO'], window, { changes }));
      expect(rowsOf(series).length).toBeLessThanOrEqual(1_000);
      expect(rowsOf(series).length).toBeGreaterThan(960);
      expect(series.gaps).toMatchObject([
        { reason: 'row_ceiling', source: 'CAISO', endMs: spanOf(window).endMs },
      ]);
      expectWhole(series, spanOf(window));
    });
  });

  it('keeps the hour that a window starts in the middle of, as the operators do', async () => {
    const series = only(
      await california().load(['CISO'], range('2026-11-10T08:30Z', '2026-12-23T22:00Z')),
    );
    expect(rowsOf(series).slice(0, 2)).toEqual(eiaRows('2026-11-10T08:00Z', '2026-11-10T10:00Z'));
    expect(series.gaps).toEqual([]);
  });

  it("says that EIA failed for its part, and still gives the operator's", async () => {
    const grid = california(outlookHost(NOW), status(500));
    const window = range('2026-11-10T08:00Z', '2026-12-23T22:00Z');
    const series = only(await grid.load(['CISO'], window));
    expect(partsOf(series)).toEqual([`CAISO ${SWITCH}..2026-12-23T22:00Z`]);
    expect(reasonsOf(series)).toEqual([`EIA: upstream_unavailable 2026-11-10T08:00Z..${SWITCH}`]);
  });
});

describe('hours that the operator fails on or lacks', () => {
  /** Three days in December, the middle one with a file that never comes. */
  const WINDOW = range('2026-12-04T08:00Z', '2026-12-07T08:00Z');
  const without = (answer: () => Response, ...dates: string[]) =>
    outlookHost(NOW, Object.fromEntries(dates.map((date) => [date, answer])));

  it("come from EIA, and what's left of the day stays a gap", async () => {
    const series = only(
      await california(without(OUTLOOK_FAILS, '2026-12-05')).load(['CISO'], WINDOW),
    );
    // The day's first five minutes and its last hour are in the same file but aren't whole hours.
    expect(reasonsOf(series)).toEqual([
      'CAISO: upstream_unavailable 2026-12-05T07:55Z..2026-12-05T08:00Z',
      'CAISO: upstream_unavailable 2026-12-05T08:00Z..2026-12-06T07:00Z, filled by EIA',
      'CAISO: upstream_unavailable 2026-12-06T07:00Z..2026-12-06T07:55Z',
    ]);
    expect(rowsOf(series)).toEqual([
      ...caisoRows('2026-12-04T08:00Z', '2026-12-05T07:55Z'),
      ...eiaRows('2026-12-05T08:00Z', '2026-12-06T07:00Z'),
      ...caisoRows('2026-12-06T07:55Z', '2026-12-07T08:00Z'),
    ]);
    expect(partsOf(series)).toEqual([
      'CAISO 2026-12-04T08:00Z..2026-12-05T07:55Z',
      'EIA 2026-12-05T08:00Z..2026-12-06T07:00Z',
      'CAISO 2026-12-06T07:55Z..2026-12-07T08:00Z',
    ]);
    expectWhole(series, spanOf(WINDOW));
  });

  it('come from EIA once for each hour of a day that has 25', async () => {
    const window = range('2026-10-31T07:00Z', '2026-11-03T08:00Z');
    const series = only(
      await california(without(OUTLOOK_FAILS, '2026-11-01')).load(['CISO'], window),
    );
    expect(rowsOf(series)).toEqual([
      ...caisoRows('2026-10-31T07:00Z', '2026-11-01T06:55Z'),
      ...eiaRows('2026-11-01T07:00Z', '2026-11-02T07:00Z'),
      ...caisoRows('2026-11-02T07:55Z', '2026-11-03T08:00Z'),
    ]);
    expectWhole(series, spanOf(window));
  });

  it('come from EIA beside its own part of a long window, as one stretch where the two meet', async () => {
    const window = range('2026-11-10T08:00Z', '2026-12-23T22:00Z');
    const series = only(
      await california(without(OUTLOOK_FAILS, '2026-12-21')).load(['CISO'], window),
    );
    expect(partsOf(series)).toEqual([
      'EIA 2026-11-10T08:00Z..2026-12-22T07:00Z',
      'CAISO 2026-12-22T07:55Z..2026-12-23T22:00Z',
    ]);
    expect(rowsOf(series).slice(0, 41 * 24 + 23)).toEqual(
      eiaRows('2026-11-10T08:00Z', '2026-12-22T07:00Z'),
    );
    expectWhole(series, spanOf(window));
  });

  it('are no longer missing once filled, when the operator never had them', async () => {
    const series = only(
      await california(without(OUTLOOK_LACKS, '2026-12-05')).load(['CISO'], WINDOW),
    );
    expect(reasonsOf(series)).toEqual([
      'CAISO: missing_upstream 2026-12-05T07:55Z..2026-12-05T08:00Z',
      'CAISO: missing_upstream 2026-12-06T07:00Z..2026-12-06T07:55Z',
    ]);
    expect(rowsOf(series).filter(({ lengthSec }) => lengthSec === 3600)).toEqual(
      eiaRows('2026-12-05T08:00Z', '2026-12-06T07:00Z'),
    );
    expectWhole(series, spanOf(WINDOW));
  });

  it('come from EIA for generation too', async () => {
    const series = only(
      await california(without(OUTLOOK_FAILS, '2026-12-05')).generation(['CISO'], WINDOW),
    );
    const filled = rowsOf(series).filter(({ lengthSec }) => lengthSec === 3600);
    expect(filled.map(({ mw }) => mw.natural_gas)).toEqual(
      steps('2026-12-05T08:00Z', '2026-12-06T07:00Z', 60).map((at) => eiaGas(utc(at))),
    );
    expect(partsOf(series)).toHaveLength(3);
  });

  it('are filled day by day, with one read of the file, when several days fail', async () => {
    const grid = california(without(OUTLOOK_FAILS, '2026-12-02', '2026-12-05', '2026-12-10'));
    const window = range('2026-12-01T08:00Z', '2026-12-12T08:00Z');
    const series = only(await grid.load(['CISO'], window));
    expect(series.gaps.filter(({ filledBy }) => filledBy === 'EIA')).toHaveLength(3);
    expect(partsOf(series)).toHaveLength(7);
    expect(rowsOf(series).filter(({ lengthSec }) => lengthSec === 3600)).toEqual([
      ...eiaRows('2026-12-02T08:00Z', '2026-12-03T07:00Z'),
      ...eiaRows('2026-12-05T08:00Z', '2026-12-06T07:00Z'),
      ...eiaRows('2026-12-10T08:00Z', '2026-12-11T07:00Z'),
    ]);
    expectWhole(series, spanOf(window));
    expect(grid.asked().filter((asked) => asked.startsWith('www.eia.gov '))).toHaveLength(1);
  });

  it("stay the operator's gap, and only that, when EIA fails too", async () => {
    const grid = california(without(OUTLOOK_FAILS, '2026-12-05'), status(500));
    const series = only(await grid.load(['CISO'], WINDOW));
    expect(reasonsOf(series)).toEqual([
      'CAISO: upstream_unavailable 2026-12-05T07:55Z..2026-12-06T07:55Z',
    ]);
    expect(rowsOf(series)).toEqual([
      ...caisoRows('2026-12-04T08:00Z', '2026-12-05T07:55Z'),
      ...caisoRows('2026-12-06T07:55Z', '2026-12-07T08:00Z'),
    ]);
  });

  it('are not filled with a 0 of EIA’s that its other values don’t bear out', async () => {
    const zeroAt = utc('2026-12-05T10:00Z');
    const file = balanceFile([
      { key: 'CISO', start: '2026-12-01T08:00Z', end: '2026-12-22T08:00Z' },
    ]).replaceAll(`,${eiaDemand(zeroAt)}`, ',0');
    const grid = california(
      without(OUTLOOK_FAILS, '2026-12-05'),
      eiaHost({ BALANCE_2026_Jul_Dec: file }),
    );
    const series = only(await grid.load(['CISO'], WINDOW));
    expect(rowsOf(series).filter(({ lengthSec }) => lengthSec === 3600)).toEqual([
      ...eiaRows('2026-12-05T08:00Z', '2026-12-05T10:00Z'),
      ...eiaRows('2026-12-05T11:00Z', '2026-12-06T07:00Z'),
    ]);
    // The operator's failure stays the reason for the hour that nobody has.
    expect(reasonsOf(series)).toContain(
      'CAISO: upstream_unavailable 2026-12-05T10:00Z..2026-12-05T11:00Z',
    );
    expectWhole(series, spanOf(WINDOW));
  });

  it('are filled as far as EIA has demand, and not with a forecast alone', async () => {
    // EIA's demand ends at 08:00 UTC on 12-22, and its forecast a day later.
    const window = range('2026-12-21T08:00Z', '2026-12-23T08:00Z');
    const series = only(
      await california(without(OUTLOOK_FAILS, '2026-12-21', '2026-12-22')).load(['CISO'], window),
    );
    expect(reasonsOf(series)).toEqual([
      'CAISO: upstream_unavailable 2026-12-21T08:00Z..2026-12-22T08:00Z, filled by EIA',
      'CAISO: upstream_unavailable 2026-12-22T08:00Z..2026-12-23T07:55Z',
    ]);
    expect(rowsOf(series)).toEqual([
      ...eiaRows('2026-12-21T08:00Z', '2026-12-22T08:00Z'),
      ...caisoRows('2026-12-23T07:55Z', '2026-12-23T08:00Z'),
    ]);
    expectWhole(series, spanOf(window));
  });

  it('stay a gap when shorter than an hour, without asking EIA', async () => {
    const [head = '', ...lines] = outlookDemand('2026-12-05').split('\r\n');
    // 45 minutes over 03:00 in California: the rows labeled 02:35 to 03:15.
    const cut = lines.filter((line) => {
      const label = line.slice(0, 5);
      return label < '02:35' || label > '03:15';
    });
    const grid = california(without(csv([head, ...cut].join('\r\n')), '2026-12-05'));
    const series = only(await grid.load(['CISO'], WINDOW));
    expect(reasonsOf(series)).toEqual([
      'CAISO: missing_upstream 2026-12-05T10:30Z..2026-12-05T11:15Z',
    ]);
    expect(grid.asked().every((asked) => asked.startsWith('www.caiso.com '))).toBe(true);
    expectWhole(series, spanOf(WINDOW));
  });
});

describe('who is asked', () => {
  const NYISO_DAY = {
    '20261210pal.csv': sent(demandDay('2026-12-10')),
    '20261211pal.csv': sent(demandDay('2026-12-11')),
    '20261210isolf.csv': sent(
      forecastFile(startsIn(...dayOf('2026-12-10'), 60), (ms) => ms / 3_600_000),
    ),
  };
  const DAY = range(...dayOf('2026-12-10'));
  const EAST = { start: '2026-12-01T05:00Z', end: '2026-12-22T05:00Z' };
  const EIA_EAST = eiaHost({
    BALANCE_2026_Jul_Dec: balanceFile([
      CISO,
      { key: 'NYIS', ...EAST },
      { key: 'ISNE', ...EAST },
      { key: 'PJM', ...EAST },
    ]),
    SUBREGION_2026_Jul_Dec: subRegionFile([
      { key: 'NYIS:ZONJ', ...EAST },
      { key: 'PJM:CE', ...EAST },
    ]),
  });
  const east = (settings = {}, nyiso: Record<string, Answer> = NYISO_DAY) =>
    openGrid(NOW, { [HOSTS.nyiso]: siteWith(nyiso), [HOSTS.eiaFiles]: EIA_EAST }, settings);
  const hostsOf = (asked: readonly string[]) =>
    [...new Set(asked.map((text) => text.split(' ')[0]))].toSorted();

  it('is the operator for a part of its region that it publishes', async () => {
    const grid = east();
    const series = only(await grid.load(['NYIS:ZONJ'], DAY));
    expect(rowsOf(series)).toEqual(
      startsIn(...dayOf('2026-12-10'), 5).map((startMs) => ({
        startMs,
        lengthSec: 300,
        demandMw: nyisoDemand(startMs + 300_000),
        // The forecast is hourly, so every row has that of the hour it is in.
        dayAheadForecastMw: Math.floor(startMs / 3_600_000),
        latestForecastMw: Math.floor(startMs / 3_600_000),
      })),
    );
    expect(series.gaps).toEqual([]);
    expect(hostsOf(grid.asked())).toEqual([HOSTS.nyiso]);
  });

  it("is EIA for a part that no operator publishes, and for a zone's fuel mix", async () => {
    const grid = east();
    const [comEd, isone] = await grid.load(['PJM:CE', 'ISNE'], DAY);
    expect(comEd && rowsOf(comEd).map(({ demandMw }) => demandMw)).toEqual(
      startsIn(...dayOf('2026-12-10'), 60).map(eiaDemand),
    );
    expect(isone && rowsOf(isone)).toEqual(eiaRows(...dayOf('2026-12-10')));
    expect(comEd?.segments[0]?.basis).toBe('eia_as_reported');
    expect(isone?.segments[0]?.basis).toBe('eia_adjusted');
    // EIA has the fuels of whole authorities, so for a zone it says that it has none.
    const zone = only(await grid.generation(['NYIS:ZONJ'], DAY));
    expect(rowsOf(zone)).toEqual([]);
    expect(reasonsOf(zone)).toEqual(['EIA: missing_upstream 2026-12-10T05:00Z..2026-12-11T05:00Z']);
    expect(hostsOf(grid.asked())).toEqual([HOSTS.eiaFiles]);
  });

  it.each([
    ['source is eia', {}, 'eia'],
    ['the operator is switched off', { disabledMarkets: new Set(['NYISO']) }, 'auto'],
  ] as const)('is EIA for the whole window when %s', async (_, settings, source) => {
    const grid = east(settings);
    const [system, zone] = await grid.load(['NYIS', 'NYIS:ZONJ'], DAY, { source });
    expect(system && rowsOf(system)).toEqual(eiaRows(...dayOf('2026-12-10')));
    expect(zone && rowsOf(zone)).toHaveLength(24);
    expect(system && partsOf(system)).toEqual(['EIA 2026-12-10T05:00Z..2026-12-11T05:00Z']);
    const mix = only(await grid.generation(['NYIS'], DAY, { source }));
    expect(rowsOf(mix).map(({ mw }) => mw.natural_gas)).toEqual(
      startsIn(...dayOf('2026-12-10'), 60).map(eiaGas),
    );
    expect(hostsOf(grid.asked())).toEqual([HOSTS.eiaFiles]);
  });

  it('names EIA in the gaps of a window that only EIA was asked for', async () => {
    const window = range('2026-12-21T05:00Z', '2026-12-23T05:00Z');
    const series = only(await east().load(['NYIS'], window, { source: 'eia' }));
    expect(reasonsOf(series)).toEqual(['EIA: needs_eia_key 2026-12-22T05:00Z..2026-12-23T05:00Z']);
    expect(series.gaps[0]?.availableThroughMs).toBe(utc('2026-12-22T05:00Z'));
  });

  it('gives one answer to a region sent twice, and to each its own', async () => {
    const grid = east();
    const [first, second, other] = await grid.load(['NYIS:ZONJ', 'NYIS:ZONJ', 'ISNE'], DAY);
    expect(second).toBe(first);
    expect(other && partsOf(other)).toEqual(['EIA 2026-12-10T05:00Z..2026-12-11T05:00Z']);
    // The day's demand, the next day's for its last interval, and the day's forecast: once each.
    expect(grid.asked().filter((asked) => asked.startsWith(HOSTS.nyiso))).toHaveLength(3);
  });

  it("keeps the operator's lone forecast where EIA has the hour's demand", async () => {
    const { '20261210pal.csv': _missing, ...others } = NYISO_DAY;
    const series = only(await east({}, others).load(['NYIS:ZONJ'], DAY));
    // The next day's file has the last five minutes, so the last hour isn't EIA's to fill.
    expect(reasonsOf(series)).toEqual([
      'NYISO: missing_upstream 2026-12-11T04:00Z..2026-12-11T04:55Z',
    ]);
    const rows = rowsOf(series);
    expect(rows.slice(0, 23).map(({ demandMw, startMs }) => [startMs, demandMw])).toEqual(
      startsIn('2026-12-10T05:00Z', '2026-12-11T04:00Z', 60).map((ms) => [ms, eiaDemand(ms)]),
    );
    expect(rows.slice(23).every(({ startMs }) => startMs >= utc('2026-12-11T04:00Z'))).toBe(true);
    expect(rows[0]).toMatchObject({
      dayAheadForecastMw: utc('2026-12-10T05:00Z') / 3_600_000,
      latestForecastMw: utc('2026-12-10T05:00Z') / 3_600_000,
    });
    expect(series.segments[0]?.sources).toMatchObject([
      { source: 'EIA' },
      { source: 'NYISO', basis: 'forecast', supplies: 'forecast' },
    ]);
    expect(rows.slice(23)).toMatchObject([{ startMs: utc('2026-12-11T04:55Z'), lengthSec: 300 }]);
    expectWhole(series, spanOf(DAY));
  });

  it('prefers each published field through a failed day and keeps EIA alone elsewhere', async () => {
    const grid = east(
      {},
      {
        '20261210pal.csv': status(503),
        '20261210isolf.csv': sent(forecastFile([utc('2026-12-10T05:00Z')], () => 4352)),
      },
    );
    const window = range('2026-12-10T05:00Z', '2026-12-10T07:00Z');
    const series = only(await grid.load(['NYIS'], window));
    expect(rowsOf(series)).toEqual([
      {
        ...eiaRows('2026-12-10T05:00Z', '2026-12-10T06:00Z')[0],
        dayAheadForecastMw: 4352,
        latestForecastMw: 4352,
      },
      ...eiaRows('2026-12-10T06:00Z', '2026-12-10T07:00Z'),
    ]);
    expect(reasonsOf(series)).toEqual([
      'NYISO: upstream_unavailable 2026-12-10T05:00Z..2026-12-10T07:00Z, filled by EIA',
    ]);
    expectWhole(series, spanOf(window));
  });

  it('keeps MISO latest alongside EIA day-ahead for an internal gap', async () => {
    const start = '2026-12-24T06:00Z';
    const end = '2026-12-24T07:00Z';
    const grid = openGrid('2026-12-24T17:02Z', {
      'public-api.misoenergy.org': misoSite({
        RealTimeTotalLoad: sentJson(totalLoad([utc(start), utc('2026-12-24T07:05Z')])),
      }),
      [HOSTS.eiaFiles]: eiaHost({
        BALANCE_2026_Jul_Dec: balanceFile([{ key: 'MISO', start, end }]),
      }),
    });
    const series = only(await grid.load(['MISO'], range(start, end)));
    expect(rowsOf(series)).toEqual([{ ...eiaRows(start, end)[0], latestForecastMw: 60_820 }]);
    expect(series.segments[0]?.sources).toMatchObject([
      { source: 'EIA', supplies: 'demand and day-ahead forecast' },
      { source: 'MISO', basis: 'forecast' },
    ]);
    expect(series.gaps).toEqual([]);
  });
});

describe('the latest interval', () => {
  it("is the operator's where it has a feed, and EIA is asked once for the others", async () => {
    const newest = utc('2026-12-23T22:10Z');
    const grid = openGrid(NOW, {
      [HOSTS.nyiso]: siteWith({
        '20261223pal.csv': sent(
          loadFile(startsIn('2026-12-23T05:00Z', '2026-12-23T22:15Z', 5), nyisoDemand),
        ),
        '20261223isolf.csv': sent(forecastFile(startsIn(...dayOf('2026-12-23'), 60), eiaForecast)),
      }),
      [HOSTS.eiaFiles]: eiaHost({
        BALANCE_2026_Jul_Dec: balanceFile([
          { key: 'ISNE', start: '2026-12-01T05:00Z', end: '2026-12-22T05:00Z' },
          { key: 'PJM', start: '2026-12-01T05:00Z', end: '2026-12-22T05:00Z' },
        ]),
      }),
    });
    const [zone, isone, pjm] = await grid.load(['NYIS:ZONJ', 'ISNE', 'PJM'], { kind: 'latest' });
    expect(zone && rowsOf(zone)).toMatchObject([
      { startMs: newest - 300_000, lengthSec: 300, demandMw: nyisoDemand(newest) },
    ]);
    // Without a key EIA has no newest hour, only a last one two days old.
    for (const series of [isone, pjm]) {
      expect(series && rowsOf(series)).toEqual([]);
      expect(series?.gaps).toMatchObject([
        { reason: 'needs_eia_key', source: 'EIA', availableThroughMs: utc('2026-12-22T05:00Z') },
      ]);
    }
    expect(grid.asked().filter((asked) => asked.startsWith(HOSTS.eiaFiles))).toHaveLength(1);
  });

  it('is only what EIA has when source is eia, whatever the operator publishes', async () => {
    const grid = california();
    const series = only(await grid.load(['CISO'], { kind: 'latest' }, { source: 'eia' }));
    expect(series).toMatchObject({
      gaps: [{ reason: 'needs_eia_key', source: 'EIA' }],
      segments: [],
    });
    expect(grid.asked()).toEqual([`www.eia.gov sixMonthFiles/${EIA_FILE}`]);
  });

  it("isn't replaced by an older hour of EIA's when the operator fails", async () => {
    const grid = california(outlookHost(NOW, { '2026-12-23': OUTLOOK_FAILS }));
    const series = only(await grid.load(['CISO'], { kind: 'latest' }));
    expect(rowsOf(series)).toEqual([]);
    expect(series.gaps).toMatchObject([{ reason: 'upstream_unavailable', source: 'CAISO' }]);
    expect(grid.asked().every((asked) => asked.startsWith(HOSTS.caisoOutlook))).toBe(true);
  });
});

describe('a share of rows that the window goes past', () => {
  const WINDOW = range('2026-11-10T08:00Z', '2026-12-23T22:00Z');
  const share = (rowsPerSeries: number) => ({ changes: { rowsPerSeries } });

  /** Sends the same call from where the one before stopped, up to a number of times. */
  async function goOn(share: { changes: { rowsPerSeries: number } }, most: number) {
    const grid = california();
    const parts: Series<LoadRow>[] = [];
    let window = spanOf(WINDOW);
    for (let turn = 0; turn < most; turn++) {
      const series = only(await grid.load(['CISO'], { kind: 'range', ...window }, share));
      parts.push(series);
      const stop = series.gaps.at(-1);
      if (stop?.reason !== 'row_ceiling') break;
      // Reading always stops for the rest of the window, never in the middle of it.
      expect(stop.endMs).toBe(spanOf(WINDOW).endMs);
      expect(rowsOf(series).length).toBeLessThanOrEqual(share.changes.rowsPerSeries);
      window = { startMs: stop.startMs, endMs: spanOf(WINDOW).endMs };
    }
    return parts;
  }

  it.each([
    // 984 hours of EIA's come before the switch.
    ["in EIA's part", 500, 'EIA', '2026-12-01T04:00Z', 500],
    ['at the switch', 984, 'CAISO', SWITCH, 984],
    ["in the operator's part", 1_000, 'CAISO', '2026-12-21T09:20Z', 1_000],
  ])('ends the series %s', async (_, rows, source, stop, count) => {
    const series = only(await california().load(['CISO'], WINDOW, share(rows)));
    expect(rowsOf(series)).toHaveLength(count);
    expect(reasonsOf(series)).toEqual([`${source}: row_ceiling ${stop}..2026-12-23T22:00Z`]);
    expectWhole(series, spanOf(WINDOW));
  });

  it.each([
    // The window that is left after 500 rows is short enough for the operator to have all of it.
    [500, '2026-12-01T04:00Z'],
    [984, SWITCH],
    [1_000, SWITCH],
  ])('has the rest in the calls that follow, with %i rows each', async (rows, eiaTo) => {
    const parts = await goOn(share(rows), 20);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.at(-1)?.gaps).toEqual([]);
    expect(parts.flatMap((part) => rowsOf(part))).toEqual([
      ...eiaRows('2026-11-10T08:00Z', eiaTo),
      ...caisoRows(eiaTo, '2026-12-23T22:00Z'),
    ]);
  });
});

describe('a call that runs out of time', HEAVY, () => {
  /** Every reply takes this long to come. */
  const slowly =
    (ms: number, site: Site): Site =>
    async (url, request) =>
      after(ms, await site(url, request), request);

  it("stops in EIA's part, leaves out the operator's rows, and goes on from there", async () => {
    // Seven half-year files at 14 seconds each, two at a time, are more than a call has time for.
    const halves = [2023.5, 2024, 2024.5, 2025, 2025.5, 2026, 2026.5].map((half) => {
      const year = Math.floor(half);
      const isFirst = half === year;
      const start = `${year}-${isFirst ? '01-01T08' : '07-01T07'}:00Z`;
      const end = isFirst ? `${year}-07-01T07:00Z` : `${year + 1}-01-01T08:00Z`;
      const hours = { key: 'CISO', start, end: half === 2026.5 ? '2026-12-22T08:00Z' : end };
      const isOldLayout = half < 2024.5;
      return [
        `BALANCE_${year}_${isFirst ? 'Jan_Jun' : 'Jul_Dec'}`,
        slowly(14_000, eiaFile(balanceFile([hours], { isOldLayout }))),
      ] as const;
    });
    const grid = california(outlookHost(NOW), eiaHost(Object.fromEntries(halves)));
    const window = range('2023-07-01T07:00Z', '2026-12-23T22:00Z');
    const startedMs = Date.now();
    const first = only(await grid.load(['CISO'], window));
    expect(Date.now() - startedMs).toBeLessThanOrEqual(45_000);
    const stop = first.gaps[0];
    if (!stop) throw new Error('It read everything.');
    expect(reasonsOf(first)).toEqual([
      `EIA: time_budget ${isoMinute(stop.startMs)}..2026-12-23T22:00Z`,
    ]);
    expect(rowsOf(first).length).toBeGreaterThan(4_000);
    expect(first.segments.every(({ sources }) => sources[0]?.source === 'EIA')).toBe(true);
    // CAISO's part was read beside it. Its rows wait for the call that has what comes before them.
    expect(grid.asked().filter((asked) => asked.startsWith(HOSTS.caisoOutlook))).toHaveLength(3);

    const rest = only(
      await grid.load(['CISO'], {
        kind: 'range',
        startMs: stop.startMs,
        endMs: spanOf(window).endMs,
      }),
    );
    expect(rest.gaps).toEqual([]);
    expect([...rowsOf(first), ...rowsOf(rest)].map(({ demandMw }) => demandMw)).toEqual([
      ...startsIn('2023-07-01T07:00Z', SWITCH, 60).map(eiaDemand),
      ...startsIn(SWITCH, '2026-12-23T22:00Z', 5).map(caisoDemand),
    ]);
  });

  it('shares the time among regions, so that each has something and none waits for another', async () => {
    const calm = {
      BALANCE_2026_Jul_Dec: balanceFile([
        CISO,
        { key: 'ISNE', start: '2026-11-01T05:00Z', end: '2026-12-22T05:00Z' },
      ]),
    };
    const dates = datesFrom('2026-12-01', 21);
    const nyiso = siteWith({
      '20261201pal_csv.zip': archiveOf(dates, 'pal', demandDay),
      '20261201isolf_csv.zip': archiveOf(dates, 'isolf', (date) =>
        forecastFile(startsIn(...dayOf(date), 60), eiaForecast),
      ),
      '20261221pal.csv': sent(demandDay('2026-12-21')),
    });
    const grid = openGrid(NOW, {
      [HOSTS.caisoOutlook]: slowly(9_000, outlookHost(NOW)),
      [HOSTS.nyiso]: slowly(9_000, nyiso),
      [HOSTS.eiaFiles]: slowly(9_000, eiaHost(calm)),
    });
    const window = range('2026-12-01T05:00Z', '2026-12-21T05:00Z');
    const startedMs = Date.now();
    const found = await grid.load(['CISO', 'NYIS:ZONJ', 'ISNE'], window);
    expect(Date.now() - startedMs).toBeLessThanOrEqual(45_000);
    const [ciso, zone, isone] = found;
    if (!ciso || !zone || !isone) throw new Error('A region is missing.');
    // The one file that New England needs isn't held up by the days of the other two.
    expect(rowsOf(isone)).toEqual(eiaRows('2026-12-01T05:00Z', '2026-12-21T05:00Z'));
    expect(isone.gaps).toEqual([]);
    // Nor is New York, whose month comes in two archives.
    expect(rowsOf(zone)).toHaveLength(20 * 288);
    expect(zone.gaps).toEqual([]);
    expect(rowsOf(ciso).length).toBeGreaterThan(288);
    expect(ciso.gaps.at(-1)).toMatchObject({
      reason: 'time_budget',
      endMs: utc('2026-12-21T05:00Z'),
    });
    expectWhole(ciso, spanOf(window));
  });

  it("isn't mistaken for the caller leaving, which ends the call", async () => {
    const mute: Site = (_, request) => silence(request);
    openGrid(NOW, { [HOSTS.caisoOutlook]: mute, [HOSTS.eiaFiles]: mute });
    const { call, leave } = startCall();
    const left = rejection(
      settle(
        getGridService().planner.load(
          [{ authority: 'CISO', key: 'CISO' }],
          range('2026-11-10T08:00Z', '2026-12-23T22:00Z'),
          'auto',
          call,
        ),
      ),
    );
    setTimeout(() => leave(), 2_000);
    expect(await left).toMatchObject({ name: 'AbortError', message: 'The caller left.' });
  });
});

describe('what several regions ask of EIA', () => {
  /** The first half of 2026, of which only the authorities asked for are kept. */
  const JAN_JUN = eiaHost({
    BALANCE_2026_Jan_Jun: balanceFile(
      ['CISO', 'ERCO', 'ISNE'].map((key) => ({
        key,
        start: '2026-01-01T08:00Z',
        end: '2026-07-01T04:00Z',
      })),
    ),
  });
  const asEach = (grid: Grid, windows: Record<string, Window>, changes?: Partial<CallScope>) =>
    grid.call(
      ({ planner }, call) =>
        Promise.all(
          Object.entries(windows).map(async ([key, window]) => {
            const found = await planner.load([{ authority: key, key }], window, 'eia', call);
            return found.get(key);
          }),
        ),
      changes,
    );

  // The first hours of 2026-03-02 in California, Texas, and New England, or all of that day.
  it.each([1, 24])('is one download, for the same %i hours in three time zones', async (hours) => {
    const grid = openGrid(NOW, { [HOSTS.eiaFiles]: JAN_JUN });
    const starts = {
      CISO: '2026-03-02T08:00Z',
      ERCO: '2026-03-02T06:00Z',
      ISNE: '2026-03-02T05:00Z',
    };
    const endOf = (start: string) => isoMinute(utc(start) + hours * 3_600_000);
    const windows = Object.entries(starts).map(
      ([key, start]) => [key, range(start, endOf(start))] as const,
    );
    const found = await asEach(grid, Object.fromEntries(windows));
    expect(grid.asked()).toHaveLength(1);
    // Each has its own hours, not the span that was read for all three.
    expect(found.map((series) => series && rowsOf(series))).toEqual(
      Object.values(starts).map((start) => eiaRows(start, endOf(start))),
    );
  });

  it("leaves each region its whole share of rows, though the others' days start hours apart", async () => {
    const grid = openGrid(NOW, { [HOSTS.eiaFiles]: JAN_JUN });
    // Ten days each, which is just what a series may hold.
    const starts = {
      CISO: '2026-03-10T07:00Z',
      ERCO: '2026-03-10T05:00Z',
      ISNE: '2026-03-10T04:00Z',
    };
    const windows = Object.entries(starts).map(
      ([key, start]) => [key, range(start, start.replace('10T', '20T'))] as const,
    );
    const found = await asEach(grid, Object.fromEntries(windows), { rowsPerSeries: 240 });
    expect(found.map((series) => series && rowsOf(series).length)).toEqual([240, 240, 240]);
    expect(found.flatMap((series) => (series ? reasonsOf(series) : []))).toEqual([]);
  });

  it('is asked for in parts that lie apart, and each region gets its own', async () => {
    const grid = openGrid(NOW, { [HOSTS.eiaFiles]: JAN_JUN });
    const [ciso, isone] = await asEach(grid, {
      CISO: range('2026-02-01T08:00Z', '2026-02-02T08:00Z'),
      ISNE: range('2026-05-01T04:00Z', '2026-05-02T04:00Z'),
    });
    expect(ciso && rowsOf(ciso)).toEqual(eiaRows('2026-02-01T08:00Z', '2026-02-02T08:00Z'));
    expect(isone && rowsOf(isone)).toEqual(eiaRows('2026-05-01T04:00Z', '2026-05-02T04:00Z'));
  });
});
