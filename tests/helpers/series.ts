/**
 * @fileoverview Short ways to write rows, segments, and series.
 * @module tests/helpers/series
 */

import type {
  Gap,
  Interval,
  LoadRow,
  PriceRow,
  Segment,
  Series,
  SourceRef,
  Span,
} from '@/services/grid/types.js';
import { utc } from './clock.js';

export const span = (start: string, end: string): Span => ({
  startMs: utc(start),
  endMs: utc(end),
});

export const price = (
  start: string,
  minutes: number,
  usd: number,
  parts: Partial<PriceRow> = {},
): PriceRow => ({ startMs: utc(start), lengthSec: minutes * 60, price: usd, ...parts });

export const load = (start: string, minutes: number, values: Partial<LoadRow>): LoadRow => ({
  startMs: utc(start),
  lengthSec: minutes * 60,
  ...values,
});

export const sourceRef = (values: Partial<SourceRef> = {}): SourceRef => ({
  source: 'NYISO',
  report: 'Real-Time Market LBMP - Zonal',
  url: 'https://mis.nyiso.com/public/csv/realtime/20261101realtime_zone.csv',
  retrievedAtMs: utc('2026-11-01T12:00Z'),
  ...values,
});

export function segment<Row extends Interval>(
  rows: readonly Row[],
  values: Partial<Segment<Row>> = {},
): Segment<Row> {
  const first = rows[0]?.startMs ?? 0;
  const last = rows.at(-1);
  return {
    basis: 'market_result',
    nativeLengthSec: 300,
    revision: 'not_stated',
    rows,
    sources: [sourceRef()],
    span: { startMs: first, endMs: last ? last.startMs + last.lengthSec * 1000 : first },
    ...values,
  };
}

export const series = <Row extends Interval>(
  rows: readonly Row[],
  gaps: readonly Gap[] = [],
): Series<Row> => ({ gaps, segments: rows.length > 0 ? [segment(rows)] : [] });

export const gap = (
  start: string,
  end: string,
  reason: Gap['reason'],
  values: Partial<Gap> = {},
): Gap => ({ ...span(start, end), reason, ...values });
