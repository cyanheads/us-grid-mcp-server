/**
 * @fileoverview Writes small zip archives, and lets a test spoil one field at a time.
 * @module tests/helpers/zip
 */

import { crc32, deflateRawSync } from 'node:zlib';

export interface NewFile {
  /** Defaults to the deflated content, or the content itself when `method` is 0. */
  data?: Uint8Array;
  /** MS-DOS date and time words. */
  date?: number;
  /** Bit 0 marks an encrypted entry, bit 11 a UTF-8 name. */
  flags?: number;
  /** 8 is deflated, 0 is stored. */
  method?: number;
  name: string;
  /** The unpacked size the directory states. Defaults to the real one. */
  sizeBytes?: number;
  /** The content. An archive inside an archive is given as bytes. */
  text: string | Uint8Array;
  time?: number;
}

const encoder = new TextEncoder();

function record(length: number, fill: (view: DataView) => void): Uint8Array {
  const bytes = new Uint8Array(length);
  fill(new DataView(bytes.buffer));
  return bytes;
}

export function joinBytes(parts: readonly Uint8Array[]): Uint8Array {
  return new Uint8Array(Buffer.concat(parts));
}

/** An archive in the layout of APPNOTE.TXT: local entries, their directory, and the end record. */
export function buildZip(files: readonly NewFile[], comment = ''): Uint8Array {
  const entries: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  let offset = 0;
  for (const { date = 0x5b97, flags = 0, method = 8, text, time = 0, ...file } of files) {
    const content = typeof text === 'string' ? encoder.encode(text) : text;
    const name = encoder.encode(file.name);
    const packed = file.data ?? (method === 0 ? content : new Uint8Array(deflateRawSync(content)));
    const sizeBytes = file.sizeBytes ?? content.length;
    const checksum = crc32(content);
    const extra = new Uint8Array(4);
    const local = record(30, (view) => {
      view.setUint32(0, 0x04034b50, true);
      view.setUint16(6, flags, true);
      view.setUint16(8, method, true);
      view.setUint32(14, checksum, true);
      view.setUint32(18, packed.length, true);
      view.setUint32(22, sizeBytes, true);
      view.setUint16(26, name.length, true);
      view.setUint16(28, extra.length, true);
    });
    const listed = record(46, (view) => {
      view.setUint32(0, 0x02014b50, true);
      view.setUint16(8, flags, true);
      view.setUint16(10, method, true);
      view.setUint16(12, time, true);
      view.setUint16(14, date, true);
      view.setUint32(16, checksum, true);
      view.setUint32(20, packed.length, true);
      view.setUint32(24, sizeBytes, true);
      view.setUint16(28, name.length, true);
      view.setUint32(42, offset, true);
    });
    entries.push(local, name, extra, packed);
    directory.push(listed, name);
    offset += local.length + name.length + extra.length + packed.length;
  }
  const commentBytes = encoder.encode(comment);
  const directoryBytes = joinBytes(directory);
  const end = record(22, (view) => {
    view.setUint32(0, 0x06054b50, true);
    view.setUint16(8, files.length, true);
    view.setUint16(10, files.length, true);
    view.setUint32(12, directoryBytes.length, true);
    view.setUint32(16, offset, true);
    view.setUint16(20, commentBytes.length, true);
  });
  return joinBytes([...entries, directoryBytes, end, commentBytes]);
}
