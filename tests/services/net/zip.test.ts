/**
 * @fileoverview Zip reading: a real CAISO archive, the end of a real 4.6 GB one from SPP, archives
 * built here, and each way one can be bad.
 * @module tests/services/net/zip
 */

import { createHash } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';
import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import { describe, expect, it } from 'vitest';
import {
  eachZipFile,
  findDirectory,
  openZip,
  type PackedFile,
  packedSpan,
  unpackFile,
  type ZipEntry,
  type ZipFile,
} from '@/services/net/zip.js';
import { wall } from '../../helpers/clock.js';
import { fixtureBytes } from '../../helpers/fixtures.js';
import { buildZip, joinBytes, type NewFile } from '../../helpers/zip.js';

const TEXT = 'Time Stamp,Name,LBMP\r\n11/01/2026 00:05:00,N.Y.C.,34.79\r\n';

const text = (entry: ZipEntry | undefined) => new TextDecoder().decode(entry?.read());

const unreadable = (detail: string) =>
  expect.objectContaining({
    code: JsonRpcErrorCode.SerializationError,
    data: expect.objectContaining({ reason: 'unreadable_zip' }),
    message: expect.stringContaining(detail),
  });

/** Opens an archive of one entry and reads it. */
const readOne = (file: Partial<NewFile>) => () =>
  openZip(buildZip([{ name: 'a.csv', text: TEXT, ...file }]))[0]?.read();

describe('openZip', () => {
  it('unpacks a CAISO reply to the bytes other tools unpack it to', () => {
    const [entry, ...more] = openZip(fixtureBytes('caiso-renewable-forecast.zip'));
    expect(more).toEqual([]);
    // Name, time, and size as `unzip -v` lists them; the digest is of `unzip -p`.
    expect(entry).toMatchObject({
      name: '20261224_20261225_SLD_REN_FCST_N_20261223_21_02_26_v1.csv',
      sizeBytes: 23_547,
    });
    expect((entry?.modified ?? 0) - wall('2026-12-23 21:02')).toBeGreaterThanOrEqual(0);
    expect((entry?.modified ?? 0) - wall('2026-12-23 21:02')).toBeLessThan(60_000);
    expect(
      createHash('sha256')
        .update(entry?.read() ?? '')
        .digest('hex'),
    ).toBe('1660ac89a40d78eb12cd1494b59e3f2d7fb360a43acd39c3f2b81ef1d8c7b6d2');
  });

  it('lists entries in directory order and unpacks stored, deflated, and empty ones', () => {
    const entries = openZip(
      buildZip([
        { name: 'b/stored.csv', text: TEXT, method: 0 },
        { name: 'a.csv', text: TEXT.repeat(500) },
        { name: 'empty.csv', text: '' },
      ]),
    );
    expect(entries.map(({ name }) => name)).toEqual(['b/stored.csv', 'a.csv', 'empty.csv']);
    expect(entries.map(text)).toEqual([TEXT, TEXT.repeat(500), '']);
    // Nothing is kept between reads.
    expect(text(entries[1])).toBe(TEXT.repeat(500));
  });

  it('reads an archive that sits inside a larger buffer', () => {
    const zip = buildZip([{ name: 'a.csv', text: TEXT }]);
    const larger = joinBytes([new Uint8Array(7).fill(0xff), zip, new Uint8Array(5).fill(0xff)]);
    expect(text(openZip(larger.subarray(7, 7 + zip.length))[0])).toBe(TEXT);
  });

  it('finds the end record before a comment, even one that holds its signature', () => {
    const files = [{ name: 'a.csv', text: TEXT }];
    expect(text(openZip(buildZip(files, 'posted by the ISO'))[0])).toBe(TEXT);
    expect(text(openZip(buildZip(files, `PK\u0005\u0006${'x'.repeat(40)}`))[0])).toBe(TEXT);
    expect(text(openZip(buildZip(files, 'x'.repeat(65_535)))[0])).toBe(TEXT);
  });

  it('decodes a name as UTF-8 only when the entry says so', () => {
    const [utf8] = openZip(buildZip([{ name: 'año.csv', text: '', flags: 1 << 11 }]));
    const [unmarked] = openZip(buildZip([{ name: 'año.csv', text: '' }]));
    expect(utf8?.name).toBe('año.csv');
    expect(unmarked?.name).toBe('aÃ±o.csv');
  });

  it('reads the MS-DOS date, and leaves it out when it is zero', () => {
    // 2026-11-02 23:57:58: (2026 − 1980) << 9 | 11 << 5 | 2, and 23 << 11 | 57 << 5 | 29.
    const [dated, undated] = openZip(
      buildZip([
        { name: 'a.csv', text: TEXT, date: 0x5d62, time: 0xbf3d },
        { name: 'b.csv', text: TEXT, date: 0, time: 0 },
      ]),
    );
    expect(dated?.modified).toBe(wall('2026-11-02 23:57:58'));
    expect(undated).not.toHaveProperty('modified');
  });

  it('has no entries in an empty archive', () => {
    expect(openZip(buildZip([]))).toEqual([]);
  });
});

describe('an archive that cannot be opened', () => {
  const zip = buildZip([
    { name: 'a.csv', text: TEXT },
    { name: 'b.csv', text: TEXT },
  ]);

  it('is anything without an end record', () => {
    const page = new TextEncoder().encode('<!doctype html><title>Not found</title>');
    for (const bytes of [new Uint8Array(), new Uint8Array(21), page]) {
      expect(() => openZip(bytes)).toThrow(unreadable('it has no end record'));
    }
  });

  it('is one cut short at any byte', () => {
    for (let length = 0; length < zip.length; length++) {
      expect(() => openZip(zip.subarray(0, length))).toThrow(unreadable('no end record'));
    }
  });

  it('is one whose directory is not where the end record says, or runs past the end', () => {
    const moved = zip.slice();
    new DataView(moved.buffer).setUint32(zip.length - 6, 1, true);
    expect(() => openZip(moved)).toThrow(unreadable('its directory is damaged'));

    const beyond = zip.slice();
    new DataView(beyond.buffer).setUint32(zip.length - 6, zip.length + 100, true);
    expect(() => openZip(beyond)).toThrow(unreadable('it is cut short'));
  });

  it('is a zip64 archive', () => {
    const counted = zip.slice();
    new DataView(counted.buffer).setUint16(zip.length - 12, 0xffff, true);
    expect(() => openZip(counted)).toThrow(unreadable('zip64'));
    const placed = zip.slice();
    new DataView(placed.buffer).setUint32(zip.length - 6, 0xffffffff, true);
    expect(() => openZip(placed)).toThrow(unreadable('zip64'));
  });
});

describe('an archive of many large entries', () => {
  const entries = (count: number) =>
    buildZip(
      Array.from({ length: count }, (_, index) => ({
        name: `${index}.csv`,
        text: TEXT,
        sizeBytes: 64_000_000,
      })),
    );

  it('holds 512 MB at most, by the sizes it states', () => {
    expect(openZip(entries(8))).toHaveLength(8);
    expect(() => openZip(entries(9))).toThrow(unreadable('its files are over 512 MB'));
  });
});

describe('an entry that cannot be read', () => {
  const packed = new Uint8Array(deflateRawSync(TEXT.repeat(50)));

  it('is encrypted, or compressed another way, and still listed', () => {
    const [entry] = openZip(buildZip([{ name: 'secret.csv', text: TEXT, flags: 1 }]));
    expect(entry?.name).toBe('secret.csv');
    expect(() => entry?.read()).toThrow(unreadable('"secret.csv" is encrypted'));
    expect(readOne({ method: 12 })).toThrow(unreadable('"a.csv" uses compression method 12'));
  });

  it('is cut short', () => {
    expect(readOne({ data: packed.subarray(0, packed.length - 6) })).toThrow(
      unreadable('"a.csv" is damaged'),
    );
    expect(readOne({ method: 0, data: new TextEncoder().encode(TEXT).subarray(0, 20) })).toThrow(
      unreadable('"a.csv" has 20 bytes where'),
    );
  });

  it('is not a deflated stream', () => {
    expect(readOne({ data: new Uint8Array(64).fill(0xff) })).toThrow(
      unreadable('"a.csv" is damaged'),
    );
  });

  it('unpacks to more than its stated size, without unpacking the rest', () => {
    const bomb = new Uint8Array(deflateRawSync(new Uint8Array(50_000_000)));
    expect(bomb.length).toBeLessThan(60_000);
    expect(readOne({ data: bomb, sizeBytes: 1_000 })).toThrow(unreadable('"a.csv" is damaged'));
  });

  it('is stated to be over 64 MB', () => {
    expect(readOne({ sizeBytes: 64_000_000 })).toThrow(unreadable('where 64000000 were stated'));
    expect(readOne({ sizeBytes: 64_000_001 })).toThrow(unreadable('"a.csv" is over 64 MB'));
  });

  it('unpacks to less than its stated size', () => {
    expect(readOne({ sizeBytes: 1_000 })).toThrow(unreadable('where 1000 were stated'));
  });

  it('is not where the directory says', () => {
    const zip = buildZip([{ name: 'a.csv', text: TEXT }]);
    zip[0] = 0;
    expect(() => openZip(zip)[0]?.read()).toThrow(unreadable(`"a.csv" isn't where`));
  });

  it('leaves the other entries readable', () => {
    const [bad, good] = openZip(
      buildZip([
        { name: 'bad.csv', text: TEXT, flags: 1 },
        { name: 'good.csv', text: TEXT },
      ]),
    );
    expect(() => bad?.read()).toThrow(unreadable('encrypted'));
    expect(text(good)).toBe(TEXT);
  });

  it('has one wrong byte, which its size does not show', () => {
    // The directory's CRC-32 is of the true content. 34.79 reads as 94.79 without that check.
    const spoiled = new TextEncoder().encode(TEXT.replace('34.79', '94.79'));
    expect(readOne({ method: 0, data: spoiled })).toThrow(unreadable('"a.csv"'));
  });
});

describe('an archive too large to hold', () => {
  /** The last 599 bytes of SPP's real-time prices for 2021, whose size was 4,616,074,817 bytes. */
  const END = fixtureBytes('spp-realtime-2021-zip-end.bin');
  const END_AT = 4_616_074_218;

  const listed = (directory: Uint8Array, count: number): ZipFile[] => {
    const files: ZipFile[] = [];
    eachZipFile(directory, count, (file) => files.push(file));
    return files;
  };

  it("finds the directory from the last bytes of SPP's zip64 archive", () => {
    // Read from the same bytes with Python's `struct`.
    expect(findDirectory(END, END_AT)).toEqual({
      count: 107_726,
      lengthBytes: 13_099_851,
      startByte: 4_602_974_868,
    });
  });

  it('places its files past the 4 GB that 32 bits can count', () => {
    // The end holds the last four records of the directory.
    expect(listed(END, 4).map(({ modified: _, ...file }) => file)).toEqual([
      {
        checksum: 0x44a5775b,
        name: '2021/07/By_Day/RTBM-LMP-DAILY-SL-20210707.csv',
        packedBytes: 5_556_584,
        sizeBytes: 30_953_887,
        headerAt: 4_579_697_029,
      },
      {
        checksum: 0x1dc470a9,
        name: '2021/07/By_Day/RTBM-LMP-DAILY-SL-20210730.csv',
        packedBytes: 5_767_224,
        sizeBytes: 31_119_006,
        headerAt: 4_585_253_716,
      },
      {
        checksum: 0x7878afa8,
        name: '2021/07/By_Day/RTBM-LMP-DAILY-SL-20210724.csv',
        packedBytes: 5_770_263,
        sizeBytes: 31_060_529,
        headerAt: 4_591_021_043,
      },
      {
        checksum: 0xe1f3904a,
        name: '2021/07/RTBM-LMP-MONTHLY-SL-202107.csv',
        packedBytes: 6_183_363,
        sizeBytes: 22_663_326,
        headerAt: 4_596_791_409,
      },
    ]);
  });

  it('refuses a zip64 end that is cut off, or whose record is gone', () => {
    // The end record and its locator are the last 42 bytes, and the zip64 record the 56 before.
    expect(() => findDirectory(END.slice(-60), END_AT + END.length - 60)).toThrow(
      unreadable('it is cut short'),
    );
    const gone = END.slice();
    gone.fill(0, END.length - 98, END.length - 94);
    expect(() => findDirectory(gone, END_AT)).toThrow(unreadable('zip64 end record is missing'));
  });

  describe('without zip64', () => {
    const files = [
      { name: 'day/', text: '', method: 0 },
      { name: 'day/a.csv', text: TEXT.repeat(400) },
      { name: 'day/b.csv', text: TEXT, method: 0 },
    ];
    const zip = buildZip(files, 'comment');

    const unpacked = async (stream: ReadableStream<Uint8Array>) => new Response(stream).text();

    it('leads from the end to the directory, to each file, to its content', async () => {
      const from = zip.length - 60;
      const { count, lengthBytes, startByte } = findDirectory(zip.subarray(from), from);
      expect(count).toBe(3);
      const found = listed(zip.subarray(startByte, startByte + lengthBytes), count);
      // The folder is counted and not listed.
      expect(found.map(({ name }) => name)).toEqual(['day/a.csv', 'day/b.csv']);
      const texts = found.map((file) => {
        const { startByte: fileAt, endByte } = packedSpan(file);
        // A span near the archive's end reaches past it, and gets what is there.
        return unpacked(unpackFile(zip.slice(fileAt, endByte), file));
      });
      expect(await Promise.all(texts)).toEqual([TEXT.repeat(400), TEXT]);
    });

    it('refuses an end record that puts the directory after itself, and a cut directory', () => {
      const wrong = zip.slice();
      new DataView(wrong.buffer).setUint32(zip.length - 'comment'.length - 6, zip.length, true);
      expect(() => findDirectory(wrong, 0)).toThrow(unreadable('its end record is damaged'));
      expect(() => findDirectory(new Uint8Array(30), 0)).toThrow(unreadable('no end record'));

      const { lengthBytes, startByte } = findDirectory(zip, 0);
      const directory = zip.subarray(startByte, startByte + lengthBytes);
      expect(() => listed(directory.subarray(0, lengthBytes - 40), 3)).toThrow(
        unreadable('its directory is cut short'),
      );
      expect(() => listed(directory.subarray(1), 3)).toThrow(unreadable('directory is damaged'));
    });
  });

  describe('unpackFile', () => {
    /** One file at the start of an archive, with what the directory would say of it. */
    function packedFile(file: Partial<NewFile>): { bytes: Uint8Array; place: PackedFile } {
      const bytes = buildZip([{ name: 'a.csv', text: TEXT, ...file }]);
      const { lengthBytes, startByte } = findDirectory(bytes, 0);
      const [place] = listed(bytes.subarray(startByte, startByte + lengthBytes), 1);
      if (!place) throw new Error('The archive has no file.');
      return { bytes, place };
    }

    const readAll = async ({ bytes, place }: ReturnType<typeof packedFile>) =>
      new Response(unpackFile(bytes, place)).text();

    it.each([0, 8])('streams a file of many pieces, packed with method %i', async (method) => {
      // Digits that don't repeat stay large when they are deflated.
      let seed = 1;
      const digits = Array.from({ length: 160_000 }, () => {
        seed = (seed * 48_271) % 2_147_483_647;
        return seed;
      });
      const text = digits.join(',');
      const file = packedFile({ method, text });
      expect(file.place.packedBytes).toBeGreaterThan(512 * 1_024);
      expect(await readAll(file)).toBe(text);
    });

    it('refuses at once what the header shows', () => {
      const refused = (file: Partial<NewFile>) => () => {
        const { bytes, place } = packedFile(file);
        return unpackFile(bytes, place);
      };
      expect(refused({ flags: 1 })).toThrow(unreadable('"a.csv" is encrypted'));
      expect(refused({ method: 12 })).toThrow(unreadable('uses compression method 12'));

      const { bytes, place } = packedFile({});
      expect(() => unpackFile(bytes.subarray(1), place)).toThrow(unreadable("isn't where"));
      expect(() => unpackFile(bytes.subarray(0, 20), place)).toThrow(unreadable('cut short'));
      expect(() => unpackFile(bytes.subarray(0, 45), place)).toThrow(
        unreadable('"a.csv" is cut short'),
      );
    });

    it('refuses a file that is stated to be over 256 MB', () => {
      const { bytes, place } = packedFile({});
      expect(() => unpackFile(bytes, { ...place, sizeBytes: 256_000_001 })).toThrow(
        unreadable('"a.csv" is over 256 MB'),
      );
    });

    it('stops between two pieces when the signal does', async () => {
      const text = 'price,34.79\n'.repeat(400_000);
      const { bytes, place } = packedFile({ method: 0, text });
      const stop = new AbortController();
      const reader = unpackFile(bytes, place, stop.signal).getReader();
      expect((await reader.read()).done).toBe(false);
      const reason = new DOMException('The call is over.', 'TimeoutError');
      stop.abort(reason);
      const left = (async () => {
        for (let pieces = 0; pieces < 20; pieces++) if ((await reader.read()).done) return pieces;
        return;
      })();
      await expect(left).rejects.toBe(reason);
    });

    it.each([
      ['damaged', { data: new Uint8Array(64).fill(0xff) }, '"a.csv" is damaged'],
      ['longer than stated', { sizeBytes: 10 }, `isn't the 10 bytes that were stated`],
      ['shorter than stated', { sizeBytes: 1_000 }, `isn't the 1000 bytes that were stated`],
      [
        'longer than stated and stored',
        { method: 0, sizeBytes: 10 },
        `isn't the 10 bytes that were stated`,
      ],
    ])('fails while it streams data that is %s', async (_, file, detail) => {
      const failure = await readAll(packedFile(file)).catch((error: unknown) => error);
      expect(failure).toEqual(unreadable(detail));
    });

    it('stops unpacking when its reader does', async () => {
      const { bytes, place } = packedFile({ text: TEXT.repeat(100_000) });
      const reader = unpackFile(bytes, place).getReader();
      expect((await reader.read()).done).toBe(false);
      await reader.cancel();
      expect((await reader.read()).done).toBe(true);
    });

    it('fails on one wrong byte, which its size does not show', async () => {
      const data = new TextEncoder().encode(TEXT.replace('34.79', '94.79'));
      const failure = await readAll(packedFile({ method: 0, data })).catch(
        (error: unknown) => error,
      );
      expect(failure).toEqual(unreadable('"a.csv"'));
    });
  });
});
