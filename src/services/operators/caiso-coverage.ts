/**
 * @fileoverview Reads the priced IDs from one CAISO all-node price report, without holding the
 * uncompressed file or opening the separate component files.
 * @module services/operators/caiso-coverage
 */

import type { MarketType, Span } from '@/services/grid/types.js';
import { findColumns, numberAt, readLines, splitCells, splitRow } from '@/services/net/csv.js';
import { unexpectedReply } from '@/services/net/fetch.js';
import { eachZipFile, findDirectory, unpackFile, type ZipFile } from '@/services/net/zip.js';
import { TRADING_POINTS } from '@/services/places/data/trading-points.data.js';

const CORE = TRADING_POINTS.filter((point) => point.market === 'CAISO' && point.scan);
const COLUMNS = {
  start: 'INTERVALSTARTTIME_GMT',
  end: 'INTERVALENDTIME_GMT',
  node: 'NODE',
  run: 'MARKET_RUN_ID',
  component: 'LMP_TYPE',
  scope: 'GRP_TYPE',
  group: 'GROUP',
};

/** A missing interval or skipped group invalidates the sample, including all its negative evidence. */
export async function pricedIds(
  bytes: Uint8Array,
  {
    type,
    lengthMs,
    report,
    startMs,
    endMs,
    valueColumn,
  }: Span & { type: MarketType; lengthMs: number; report: string; valueColumn: string },
  signal: AbortSignal,
): Promise<ReadonlySet<string>> {
  const run = type === 'day_ahead' ? 'DAM' : 'RTM';
  const directory = findDirectory(bytes, 0);
  const files: ZipFile[] = [];
  eachZipFile(bytes.subarray(directory.startByte), directory.count, (file) => {
    if (file.name.includes(`_${run}_LMP_`) && file.name.endsWith('.csv')) files.push(file);
  });
  const [file] = files;
  if (!file || files.length !== 1) throw unexpectedReply(report, 'expected one price file');
  const stream = unpackFile(bytes.subarray(file.headerAt), file, signal);
  let header: string[] = [];
  let columns: Record<keyof typeof COLUMNS | 'value', number> | undefined;
  const ids = new Set<string>();
  const intervals = new Map<string, number>();
  const full = (1 << ((endMs - startMs) / lengthMs)) - 1;
  const scopes = new Set<string>();
  let groupId = '';
  let key = '';
  await readLines(
    stream,
    (line) => {
      if (!columns) {
        header = splitCells(line);
        columns = findColumns(header, report, { ...COLUMNS, value: valueColumn });
        return;
      }
      const cells = splitRow(line, header, report);
      const node = cells[columns.node]?.trim();
      const scope = cells[columns.scope];
      if (
        !node ||
        cells[columns.run] !== run ||
        cells[columns.component] !== 'LMP' ||
        (scope !== 'ALL' && scope !== 'ALL_APNODES') ||
        numberAt(cells, columns.value) === undefined
      ) {
        throw unexpectedReply(report, 'expected an all-node price');
      }
      scopes.add(scope);
      if (node !== groupId) {
        // A sliced string in the cache can keep an entire decoded chunk alive.
        groupId = Buffer.from(node).toString();
        ids.add(groupId);
        // On- and off-peak versions of a hub divide up one day, including clock changes.
        key = groupId.replace('_OFFPEAK-APND', '_ONPEAK-APND');
      }
      if (numberAt(cells, columns.group) !== ids.size) {
        throw unexpectedReply(report, 'the node groups are incomplete');
      }
      const start = Date.parse(cells[columns.start] ?? '');
      const slot = (start - startMs) / lengthMs;
      if (
        !Number.isInteger(slot) ||
        start < startMs ||
        start >= endMs ||
        Date.parse(cells[columns.end] ?? '') !== start + lengthMs
      ) {
        throw unexpectedReply(report, 'a price is outside the requested intervals');
      }
      const seen = intervals.get(key) ?? 0;
      const bit = 1 << slot;
      if (seen & bit) throw unexpectedReply(report, 'a price interval repeats');
      intervals.set(key, seen | bit);
    },
    report,
  );
  if (
    scopes.size !== 2 ||
    CORE.some(({ id }) => !ids.has(id)) ||
    intervals.values().some((bits) => bits !== full)
  ) {
    throw unexpectedReply(report, 'the report lacks points or intervals');
  }
  return ids;
}
