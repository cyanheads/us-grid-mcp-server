/**
 * @fileoverview SPP's older years, each in one zip that is read by byte ranges: finding a day in it,
 * the forms a day can have, and which of several prices for an interval is the last one.
 * @module tests/services/operators/spp-archive
 */

import { describe, expect, it, vi } from 'vitest';
import type { MarketType } from '@/services/grid/types.js';
import { restoreClockAfterEach, startCall, utc } from '../../helpers/clock.js';
import { fixtureRows } from '../../helpers/fixtures.js';
import {
  gapsOf,
  isoMinute,
  range,
  rowsOf,
  after as sendAfter,
  startsOf,
  steps,
} from '../../helpers/market.js';
import {
  DAY_AHEAD,
  dayAheadFile,
  FIVE_MIN,
  HOUR,
  instants,
  intervalsOf,
  openSpp,
  type Portal,
  type PortalFile,
  priceAt,
  priceFile,
  priceRow,
  REAL_TIME,
  realTimeDay,
  realTimeFile,
  sendFile,
} from '../../helpers/spp-portal.js';
import { buildZip, type NewFile } from '../../helpers/zip.js';

restoreClockAfterEach();
/** Writing and reading files of many megabytes takes real time on a busy machine. */
vi.setConfig({ testTimeout: 30_000 });

const NOW = '2026-12-24T05:02:30Z';
const NORTH = 'SPPNORTH_HUB';

/** The date and time words of a zip entry, for `2021-02-20T18:44:12`. */
function dosWords(text: string): Pick<NewFile, 'date' | 'time'> {
  const [year = 0, month = 0, day = 0, hour = 0, minute = 0, second = 0] = text
    .split(/[-T:]/)
    .map(Number);
  return {
    date: ((year - 1980) << 9) | (month << 5) | day,
    time: (hour << 11) | (minute << 5) | (second >> 1),
  };
}

/** The files of a zip, from a fixture that has the path and the time of each before its rows. */
function savedFiles(fixture: string): (NewFile & { modified: string })[] {
  const files = new Map<string, NewFile & { modified: string }>();
  for (const [name = '', modified = '', ...cells] of fixtureRows(fixture)) {
    const text = 'Interval,GMTIntervalEnd,Settlement Location,Pnode,LMP,MLC,MCC,MEC\n';
    const file = files.get(name) ?? { name, modified, ...dosWords(modified), text };
    files.set(name, { ...file, text: `${file.text}${cells.join(',')}\n` });
  }
  return [...files.values()];
}

const zipKey = (share: string, year: number): string => `${share}/${year}/${year}.zip`;

/**
 * Reads the North hub without moving the clock. Unpacking takes turns of the real event loop, which
 * a clock that runs to the next timer would not wait for.
 */
async function readNorth(portal: Portal, type: MarketType, start: string, end: string) {
  const { call } = startCall();
  const found = await portal.module.prices([NORTH], type, range(start, end), call);
  return found.get(NORTH) ?? { gaps: [], segments: [] };
}

const pricesOf = (series: Awaited<ReturnType<typeof readNorth>>): number[] =>
  rowsOf(series).map(({ price }) => price);

/** Local names of the day's intervals, by the end of each: `0005` to `0000`, `0100d` in autumn. */
const intervalFiles = (date: string, folder: string): (NewFile & { text: string })[] => {
  const seen = new Set<string>();
  return intervalsOf(date, FIVE_MIN).map((startMs) => {
    const text = priceFile([startMs], FIVE_MIN);
    const [, usDate = '', clock = ''] = /\n(\S+) (\S+):00,/.exec(text) ?? [];
    const [month, day, year] = usDate.split('/');
    const label = `${year}${month}${day}${clock.replace(':', '')}`;
    const mark = seen.has(label) ? 'd' : '';
    seen.add(label);
    return { name: `${folder}/RTBM-LMP-SL-${label}${mark}.csv`, text };
  });
};

const oneDay = (date: string, end: string): [string, string] => [
  isoMinute(intervalsOf(date, HOUR)[0] ?? 0),
  end,
];

describe('a day that SPP priced again', () => {
  const files = savedFiles('spp-dayahead-2021-zip.csv');
  const DAY = ['2021-02-13T06:00Z', '2021-02-14T06:00Z'] as const;
  const dayFile = files.find(({ name }) => name.endsWith('202102130100.csv'));
  const openWith = (listed: readonly NewFile[]) =>
    openSpp(NOW, { [zipKey(DAY_AHEAD, 2021)]: buildZip(listed) });

  it('has the last price of each hour', async () => {
    // For 09:00 to 10:00, the day's file has 165.6842, the first repricing 190.0590.
    const series = await readNorth(openWith(files), 'day_ahead', ...DAY);
    expect(gapsOf(series)).toEqual([]);
    expect(startsOf(rowsOf(series))).toEqual(steps(...DAY, 60));
    expect(pricesOf(series)).toEqual([
      170.9349, 156.9016, 156.5169, 140.2496, 150.8502, 158.948, 160.4297, 174.4129, 176.7461,
      581.1196, 667.5724, 315.6313, 320.4762, 284.3954, 255.5131, 233.3638, 263.5278, 368.0906,
      647.9008, 590.3752, 733.222, 642.7965, 342.4355, 157.8611,
    ]);
    expect(rowsOf(series)[9]).toMatchObject({
      energy: 587.2662,
      congestion: -7.0367,
      loss: 0.8901,
    });
  });

  it('does not depend on the order in the zip, or on a file being there twice', async () => {
    const again = files.map((file) => ({
      ...file,
      name: file.name.replace('2021/02/', '2021/RePrice/02/'),
    }));
    const series = await readNorth(
      openWith([...again, ...files.toReversed()]),
      'day_ahead',
      ...DAY,
    );
    expect(pricesOf(series).slice(8, 12)).toEqual([176.7461, 581.1196, 667.5724, 315.6313]);
    expect(rowsOf(series)).toHaveLength(24);
  });

  it('keeps the price of a day file that is newer than the repricing', async () => {
    const rest = files.filter(
      (file) => file !== dayFile && !file.name.endsWith('202102131000-R2-RC6.csv'),
    );
    const written = { ...(dayFile as NewFile), ...dosWords('2021-03-01T09:00:00') };
    const series = await readNorth(openWith([written, ...rest]), 'day_ahead', ...DAY);
    // The hour with only the repricing of February 20, then one with that of April 2 too.
    expect(pricesOf(series).slice(9, 11)).toEqual([165.6842, 667.5724]);
  });

  it('reads the repricings that have a name of their own', async () => {
    // The row of DAMKT-LMP-SL-201612140400-R1-RC4.csv, in the zip for 2016.
    const day = priceFile(intervalsOf('2016-12-14', HOUR), HOUR);
    const files2016 = [
      {
        name: '2016/12/By_Day/DA-LMP-SL-201612140100.csv',
        ...dosWords('2016-12-13T14:00:00'),
        text: day,
      },
      {
        name: '2016/12/RePrice/DAMKT-LMP-SL-201612140400-R1-RC4.csv',
        ...dosWords('2018-03-30T14:17:54'),
        text: 'Interval,GMTIntervalEnd,Settlement Location,Pnode,LMP,MLC,MCC,MEC\n12/14/2016 04:00:00,12/14/2016 10:00:00,SPPNORTH_HUB,SPPNORTH_H,19.9687,-1.1925,-3.8154,24.9766\n',
      },
    ];
    const portal = openSpp(NOW, { [zipKey(DAY_AHEAD, 2016)]: buildZip(files2016) });
    const series = await readNorth(portal, 'day_ahead', '2016-12-14T08:00Z', '2016-12-14T11:00Z');
    expect(pricesOf(series)).toEqual([
      priceAt(utc('2016-12-14T08:00Z')),
      19.9687,
      priceAt(utc('2016-12-14T10:00Z')),
    ]);
  });
});

describe('a real-time day of single intervals', () => {
  it('has both passes of the repeated hour, as SPP wrote them in 2015', async () => {
    // 00:05 to 02:05 on November 1. Twelve files have a d, and one of them has been through a
    // spreadsheet: its times read 11/1/2015 7:30.
    const files = savedFiles('spp-realtime-2015-zip.csv').toReversed();
    expect(files).toHaveLength(37);
    const portal = openSpp(NOW, { [zipKey(REAL_TIME, 2015)]: buildZip(files) });
    const series = await readNorth(portal, 'real_time', '2015-11-01T05:00Z', '2015-11-01T08:05Z');
    expect(gapsOf(series)).toEqual([]);
    expect(startsOf(rowsOf(series))).toEqual(steps('2015-11-01T05:00Z', '2015-11-01T08:05Z', 5));
    const byStart = new Map(rowsOf(series).map((row) => [isoMinute(row.startMs), row.price]));
    expect(byStart.get('2015-11-01T05:55Z')).toBe(16.4803);
    expect(byStart.get('2015-11-01T06:00Z')).toBe(16.4434);
    expect(byStart.get('2015-11-01T06:55Z')).toBe(17.908);
    expect(byStart.get('2015-11-01T07:00Z')).toBe(17.7754);
    expect(byStart.get('2015-11-01T07:25Z')).toBe(17.1893);
    expect(byStart.get('2015-11-01T07:55Z')).toBe(16.4447);
    expect(byStart.get('2015-11-01T08:00Z')).toBe(16.7442);
  });

  it.each([
    ['2015-06-10', '2015-06-11T05:00Z', 288],
    ['2015-03-08', '2015-03-09T05:00Z', 276],
    ['2015-11-01', '2015-11-02T06:00Z', 300],
  ])('is read from all the files of %s together', async (date, end, count) => {
    const files = intervalFiles(date, date.replaceAll('-', '/'));
    expect(files).toHaveLength(count);
    // Other days lie between them, in no order.
    const others = intervalFiles('2015-06-12', '2015/06/12');
    const mixed = files.flatMap((file, index) => [others[index % 288] ?? file, file]).toReversed();
    const portal = openSpp(NOW, { [zipKey(REAL_TIME, 2015)]: buildZip(mixed) });
    const [start] = oneDay(date, end);
    const series = await readNorth(portal, 'real_time', start, end);
    expect(gapsOf(series)).toEqual([]);
    expect(rowsOf(series)).toEqual(
      instants(utc(start), utc(end), FIVE_MIN).map((ms) => priceRow(ms, FIVE_MIN)),
    );
  });

  it('takes the last pricing of an interval, however late in the zip the first one is', async () => {
    const files = intervalFiles('2015-06-10', '2015/06/10');
    const text = (price: string) =>
      `Interval,GMTIntervalEnd,Settlement Location,Pnode,LMP,MLC,MCC,MEC\n06/10/2015 12:00:00,06/10/2015 17:00:00,SPPNORTH_HUB,SPPNORTH_H,${price},0,0,${price}\n`;
    const portal = openSpp(NOW, {
      [zipKey(REAL_TIME, 2015)]: buildZip([
        { name: '2015/06/RePrice/RTBM-LMP-SL-201506101200-R2-RC6.csv', text: text('22') },
        { name: '2015/06/RePrice/RTBM-LMP-SL-201506101200-R1-RC4.csv', text: text('11') },
        ...files,
      ]),
    });
    const series = await readNorth(portal, 'real_time', '2015-06-10T16:50Z', '2015-06-10T17:05Z');
    expect(pricesOf(series)).toEqual([
      priceAt(utc('2015-06-10T16:50Z')),
      22,
      priceAt(utc('2015-06-10T17:00Z')),
    ]);
  });

  it('reads the files of the first months, which have only local times', async () => {
    // The market's first two intervals, from the zip for 2014.
    const header = 'Interval,Settlement Location,Pnode,LMP,MLC,MCC,MEC\n';
    const portal = openSpp(NOW, {
      [zipKey(REAL_TIME, 2014)]: buildZip([
        {
          name: '2014/03/01/RTBM-LMP-SL-201403010010.csv',
          text: `${header}03/01/2014 00:10:00,SPPNORTH_HUB,SPPNORTH_H,16.14,-0.70,-0.32,17.16\n`,
        },
        {
          name: '2014/03/01/RTBM-LMP-SL-201403010005.csv',
          text: `${header}03/01/2014 00:05:00,SPPNORTH_HUB,SPPNORTH_H,-44.73,1.86,0.00,-46.60\n`,
        },
      ]),
    });
    const series = await readNorth(portal, 'real_time', '2014-03-01T05:00Z', '2014-03-01T06:10Z');
    expect(gapsOf(series)).toEqual(['before_history 2014-03-01T05:00Z..2014-03-01T06:00Z']);
    expect(rowsOf(series)).toEqual([
      {
        startMs: utc('2014-03-01T06:00Z'),
        lengthSec: 300,
        price: -44.73,
        energy: -46.6,
        congestion: 0,
        loss: 1.86,
      },
      {
        startMs: utc('2014-03-01T06:05Z'),
        lengthSec: 300,
        price: 16.14,
        energy: 17.16,
        congestion: -0.32,
        loss: -0.7,
      },
    ]);
  });

  it.each([
    ['2014-03-09', '2014-03-10T05:00Z', 276],
    ['2014-08-31', '2014-09-01T05:00Z', 288],
  ])('places local times right on %s', async (date, end, count) => {
    const files = intervalFiles(date, date.replaceAll('-', '/')).map((file) => ({
      ...file,
      // Without the second column, the one in GMT.
      text: file.text.replaceAll(/^([^,]*),[^,]*,/gm, '$1,'),
    }));
    const portal = openSpp(NOW, { [zipKey(REAL_TIME, 2014)]: buildZip(files) });
    const [start] = oneDay(date, end);
    const series = await readNorth(portal, 'real_time', start, end);
    expect(rowsOf(series)).toHaveLength(count);
    expect(rowsOf(series)).toEqual(
      instants(utc(start), utc(end), FIVE_MIN).map((ms) => priceRow(ms, FIVE_MIN)),
    );
  });
});

/** A zip of whole days, for either market. */
const wholeDays = (type: MarketType, dates: readonly string[]): NewFile[] =>
  dates.map((date) => {
    const stamp = date.replaceAll('-', '');
    const folder = `${date.slice(0, 4)}/${date.slice(5, 7)}/By_Day`;
    return type === 'day_ahead'
      ? {
          name: `${folder}/DA-LMP-SL-${stamp}0100.csv`,
          text: priceFile(intervalsOf(date, HOUR), HOUR),
        }
      : {
          name: `${folder}/RTBM-LMP-DAILY-SL-${stamp}.csv`,
          text: priceFile(intervalsOf(date, FIVE_MIN), FIVE_MIN),
        };
  });

describe('a year in one zip', () => {
  it.each([
    ['day_ahead', DAY_AHEAD, HOUR],
    ['real_time', REAL_TIME, FIVE_MIN],
  ] as const)('hands over to the day files of the next year, %s', async (type, share, lengthMs) => {
    const portal = openSpp(NOW, {
      [zipKey(share, 2024)]: buildZip(wholeDays(type, ['2024-12-30', '2024-12-31'])),
    });
    const [start, end] = ['2024-12-31T00:00Z', '2025-01-01T12:00Z'];
    const series = await readNorth(portal, type, start, end);
    expect(gapsOf(series)).toEqual([]);
    expect(series.segments).toHaveLength(1);
    expect(rowsOf(series)).toEqual(
      instants(utc(start), utc(end), lengthMs).map((ms) => priceRow(ms, lengthMs)),
    );
    expect(series.segments[0]?.sources.map(({ url }) => decodeURIComponent(url))).toEqual([
      expect.stringContaining('/2024/2024.zip'),
      expect.stringMatching(/20250101(0100)?\.csv$/),
    ]);
  });

  it('is opened once for all its days, and not again for a day already read', async () => {
    const dates = ['2024-05-01', '2024-05-02', '2024-05-03'];
    const zip = buildZip(wholeDays('day_ahead', dates));
    const portal = openSpp(NOW, { [zipKey(DAY_AHEAD, 2024)]: zip });
    const days = ['2024-05-01T05:00Z', '2024-05-04T05:00Z'] as const;
    expect(rowsOf(await readNorth(portal, 'day_ahead', ...days))).toHaveLength(72);
    const reads = portal.reads();
    expect(reads[0]).toBe(`list ${DAY_AHEAD}/2024`);
    // The end of the zip, which here is all of it, then each day.
    expect(reads[1]).toBe(`${zipKey(DAY_AHEAD, 2024)} bytes=0-${zip.length - 1}`);
    expect(reads).toHaveLength(5);
    await readNorth(portal, 'day_ahead', ...days);
    expect(portal.reads()).toEqual([]);
  });

  it('is used where SPP has day files beside it, and they are used for days it lacks', async () => {
    // SPP's folder for 2020 has the zip and two months.
    const dayFile = (date: string, price: string): string =>
      realTimeDay(date, (rows) => rows.replaceAll(/(SPPNORTH_HUB,[^,]*),[^,]*/g, `$1,${price}`));
    const portal = openSpp(NOW, {
      [zipKey(REAL_TIME, 2020)]: buildZip(wholeDays('real_time', ['2020-02-11'])),
      [realTimeFile('2020-02-10')]: dayFile('2020-02-10', '7.5'),
      [realTimeFile('2020-02-11')]: dayFile('2020-02-11', '8.5'),
    });
    const series = await readNorth(portal, 'real_time', '2020-02-11T05:50Z', '2020-02-11T06:10Z');
    expect(gapsOf(series)).toEqual([]);
    expect(pricesOf(series)).toEqual([
      7.5,
      7.5,
      priceAt(utc('2020-02-11T06:00Z')),
      priceAt(utc('2020-02-11T06:05Z')),
    ]);
    expect(portal.reads().some((read) => read.startsWith(realTimeFile('2020-02-11')))).toBe(false);
  });

  it('has nothing for a day that is in neither form', async () => {
    const portal = openSpp(NOW, {
      [zipKey(DAY_AHEAD, 2024)]: buildZip(wholeDays('day_ahead', ['2024-05-01', '2024-05-03'])),
    });
    const series = await readNorth(portal, 'day_ahead', '2024-05-01T05:00Z', '2024-05-04T05:00Z');
    expect(gapsOf(series)).toEqual(['missing_upstream 2024-05-02T05:00Z..2024-05-03T05:00Z']);
    expect(rowsOf(series)).toHaveLength(48);
  });

  it('has nothing for a year that SPP does not list', async () => {
    const portal = openSpp(NOW);
    const series = await readNorth(portal, 'day_ahead', '2019-05-01T05:00Z', '2019-05-02T05:00Z');
    expect(gapsOf(series)).toEqual(['missing_upstream 2019-05-01T05:00Z..2019-05-02T05:00Z']);
    expect(portal.reads()).toEqual([`list ${DAY_AHEAD}/2019`]);
  });
});

describe('finding a day in a large zip', () => {
  it('reads a directory that is longer than the end it looks at first', async () => {
    const names = Array.from({ length: 2_500 }, (_, index) => ({
      name: `2017/01/By_Interval/some_longer_folder_name/other-report-of-that-day-${index}.csv`,
      text: '',
      method: 0,
    }));
    const zip = buildZip([...wholeDays('day_ahead', ['2017-05-01']), ...names]);
    const portal = openSpp(NOW, { [zipKey(DAY_AHEAD, 2017)]: zip });
    const series = await readNorth(portal, 'day_ahead', '2017-05-01T05:00Z', '2017-05-02T05:00Z');
    expect(rowsOf(series)).toEqual(intervalsOf('2017-05-01', HOUR).map((ms) => priceRow(ms, HOUR)));
    const [, end, directory, day] = portal.reads();
    expect(end).toBe(`${zipKey(DAY_AHEAD, 2017)} bytes=${zip.length - 200_000}-${zip.length - 1}`);
    const from = Number(/bytes=(\d+)-/.exec(directory ?? '')?.[1]);
    expect(from).toBeLessThan(zip.length - 200_000);
    expect(day).toContain('bytes=0-');
  });

  it('leaves out the bytes between two files that lie far apart', async () => {
    const [first, ...rest] = intervalFiles('2015-06-10', '2015/06/10');
    const between = { name: 'other.bin', text: 'x'.repeat(600_000), method: 0 };
    const files = [first, between, ...rest].filter((file) => file !== undefined);
    const portal = openSpp(NOW, { [zipKey(REAL_TIME, 2015)]: buildZip(files) });
    const series = await readNorth(portal, 'real_time', '2015-06-10T05:00Z', '2015-06-11T05:00Z');
    expect(rowsOf(series)).toHaveLength(288);
    const [, , ...day] = portal.reads();
    const sizes = day.map((read) => {
      const [, from, to] = /bytes=(\d+)-(\d+)$/.exec(read) ?? [];
      return Number(to) - Number(from) + 1;
    });
    expect(sizes).toHaveLength(2);
    expect((sizes[0] ?? 0) + (sizes[1] ?? 0)).toBeLessThan(300_000);
  });

  it.each([
    ['in order', (index: number) => index + 1],
    ['last first', (index: number) => 20 - index],
  ])('joins a day that comes over several connections, %s', async (_, delayOf) => {
    // Stored without compression, so that a small day is some megabytes long.
    const text = realTimeDay('2018-05-01');
    const name = '2018/05/By_Day/RTBM-LMP-DAILY-SL-20180501.csv';
    const zip = buildZip([{ name, text, method: 0 }]);
    let count = 0;
    const portal = openSpp(NOW, {
      [zipKey(REAL_TIME, 2018)]: (_url, request) =>
        sendAfter(delayOf(count++), sendFile(zip, request), request),
      [`list ${REAL_TIME}/2018`]: () =>
        Response.json([
          {
            modified: null,
            name: '2018.zip',
            path: '/2018/2018.zip',
            size: zip.length,
            type: 'file',
          },
        ]),
    });
    const window = range('2018-05-01T05:00Z', '2018-05-02T05:00Z');
    const found = await portal.call((module, call) =>
      module.prices([NORTH], 'real_time', window, call),
    );
    const series = found.get(NORTH) ?? { gaps: [], segments: [] };
    expect(gapsOf(series)).toEqual([]);
    expect(rowsOf(series)).toEqual(
      intervalsOf('2018-05-01', FIVE_MIN).map((ms) => priceRow(ms, FIVE_MIN)),
    );
    // Its end, then the day in six parts.
    expect(portal.reads()).toHaveLength(8);
  });
});

describe('a zip that is not what it should be', () => {
  const dates = ['2024-05-01', '2024-05-02'];
  const zip = buildZip(wholeDays('day_ahead', dates));
  const key = zipKey(DAY_AHEAD, 2024);
  const list = `list ${DAY_AHEAD}/2024`;
  const BOTH = ['2024-05-01T05:00Z', '2024-05-03T05:00Z'] as const;
  const FAILED = `upstream_unavailable ${BOTH.join('..')}`;

  const listed = (size: number, modified = '02/15/2026 12:15:27 AM'): PortalFile => {
    const entry = { modified, name: '2024.zip', path: '/2024/2024.zip', size, type: 'file' };
    return () => Response.json([entry]);
  };

  it('loses one day to damage in that day alone', async () => {
    const damaged = zip.slice();
    // Some bytes into the first file, past its header and its name.
    for (let at = 200; at < 240; at++) damaged[at] = (damaged[at] ?? 0) ^ 0xff;
    const portal = openSpp(NOW, { [key]: damaged });
    const series = await readNorth(portal, 'day_ahead', ...BOTH);
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2024-05-01T05:00Z..2024-05-02T05:00Z']);
    expect(startsOf(rowsOf(series))).toEqual(steps('2024-05-02T05:00Z', '2024-05-03T05:00Z', 60));
  });

  it.each<[string, Record<string, PortalFile>]>([
    ['is shorter than SPP lists it', { [key]: zip.slice(0, -500), [list]: listed(zip.length) }],
    ['is longer than SPP lists it', { [key]: zip, [list]: listed(zip.length - 500) }],
    ['ends before its directory does', { [key]: zip.slice(0, -100) }],
    ['is a page', { [key]: new TextEncoder().encode('<html>Down for maintenance</html>') }],
    ['has no price file', { [key]: buildZip([{ name: 'prices/2024.parquet', text: 'PAR1' }]) }],
    ['is listed but not there', { [key]: undefined, [list]: listed(zip.length) }],
    [
      'comes whole for every range',
      { [key]: () => new Response(zip.slice()), [list]: listed(zip.length) },
    ],
  ])('gives no rows when it %s', async (_, files) => {
    const series = await readNorth(openSpp(NOW, files), 'day_ahead', ...BOTH);
    expect(gapsOf(series)).toEqual([FAILED]);
    expect(rowsOf(series)).toEqual([]);
  });

  /** Answers any range of a file said to be so large, and tells how much was asked for. */
  function huge(sizeBytes: number, end: Uint8Array) {
    const asked: number[] = [];
    const answer: PortalFile = (_url, request) => {
      const [, from = '', to = ''] =
        /^bytes=(\d+)-(\d+)$/.exec(request.headers.get('range') ?? '') ?? [];
      const lengthBytes = Number(to) - Number(from) + 1;
      asked.push(lengthBytes);
      const part = new Uint8Array(Math.min(lengthBytes, 1_000_000));
      const endsAt = Number(to) === sizeBytes - 1;
      if (endsAt) part.set(end, part.length - end.length);
      return new Response(part, {
        status: 206,
        headers: { 'content-range': `bytes ${from}-${to}/${sizeBytes}` },
      });
    };
    return { answer, asked };
  }

  it('gives no rows when its directory is said to be over 64 MB, and none of it is read', async () => {
    const sizeBytes = 3_000_000_000;
    const end = zip.slice(-22);
    const view = new DataView(end.buffer);
    view.setUint32(12, 2_000_000_000, true);
    view.setUint32(16, 900_000_000, true);
    const { answer, asked } = huge(sizeBytes, end);
    const portal = openSpp(NOW, { [key]: answer, [list]: listed(sizeBytes) });
    const series = await readNorth(portal, 'day_ahead', ...BOTH);
    expect(gapsOf(series)).toEqual([FAILED]);
    expect(asked).toEqual([200_000]);
  });

  it('gives no rows from a file of another day', async () => {
    const [first, second] = wholeDays('day_ahead', dates);
    const swapped = buildZip([
      { name: first?.name ?? '', text: second?.text ?? '' },
      { name: second?.name ?? '', text: second?.text ?? '' },
    ]);
    const series = await readNorth(openSpp(NOW, { [key]: swapped }), 'day_ahead', ...BOTH);
    expect(gapsOf(series)).toEqual(['upstream_unavailable 2024-05-01T05:00Z..2024-05-02T05:00Z']);
    expect(rowsOf(series)).toHaveLength(24);
  });

  it.each<[string, PortalFile]>([
    [
      'is a page',
      () => new Response('<html></html>', { headers: { 'content-type': 'text/html' } }),
    ],
    ['is not JSON', () => new Response('Service busy')],
    ['has another shape', () => Response.json({ files: ['2024.zip'] })],
    ['is refused', () => new Response(null, { status: 403 })],
  ])('gives no rows when the list of the year %s', async (_, reply) => {
    const portal = openSpp(NOW, { [key]: zip, [list]: reply });
    const series = await readNorth(portal, 'day_ahead', ...BOTH);
    expect(gapsOf(series)).toEqual([FAILED]);
    expect(rowsOf(series)).toEqual([]);
  });

  it('is found again after SPP wrote a new one', async () => {
    const portal = openSpp(NOW, { [key]: zip });
    expect(rowsOf(await readNorth(portal, 'day_ahead', ...BOTH))).toHaveLength(48);
    portal.files.set(key, buildZip(wholeDays('day_ahead', ['2024-04-30', ...dates, '2024-05-03'])));
    vi.setSystemTime(utc('2026-12-25T05:03:00Z'));
    const later = ['2024-05-03T05:00Z', '2024-05-04T05:00Z'] as const;
    const series = await readNorth(portal, 'day_ahead', ...later);
    expect(gapsOf(series)).toEqual([]);
    expect(startsOf(rowsOf(series))).toEqual(steps(...later, 60));
  });
});

describe('a year that SPP is moving into its zip', () => {
  it('is read from the day files until the zip is listed', async () => {
    const portal = openSpp('2027-02-14T12:00:00Z', {});
    const days = ['2025-05-01T05:00Z', '2025-05-02T05:00Z'] as const;
    // On February 14, 2025 is not yet in a zip, though it is the year before last.
    portal.files.set(dayAheadFile('2025-05-01'), priceFile(intervalsOf('2025-05-01', HOUR), HOUR));
    const before = await readNorth(portal, 'day_ahead', ...days);
    expect(gapsOf(before)).toEqual([]);
    expect(portal.reads()).toEqual([`list ${DAY_AHEAD}/2025`, dayAheadFile('2025-05-01')]);

    portal.files.set(dayAheadFile('2025-05-01'), undefined);
    portal.files.set(
      zipKey(DAY_AHEAD, 2025),
      buildZip(wholeDays('day_ahead', ['2025-05-01', '2025-05-02'])),
    );
    vi.setSystemTime(utc('2027-02-15T12:00:00Z'));
    const next = ['2025-05-02T05:00Z', '2025-05-03T05:00Z'] as const;
    const after = await readNorth(portal, 'day_ahead', ...next);
    expect(gapsOf(after)).toEqual([]);
    expect(startsOf(rowsOf(after))).toEqual(steps(...next, 60));
  });
});
