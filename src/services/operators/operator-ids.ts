/**
 * @fileoverview The seven grid operators, and how a caller or a setting may spell them.
 * @module services/operators/operator-ids
 */

import type { OperatorId } from '@/services/grid/types.js';

export const OPERATOR_IDS = [
  'CAISO',
  'ERCOT',
  'MISO',
  'NYISO',
  'ISO-NE',
  'SPP',
  'PJM',
] as const satisfies readonly OperatorId[];

/** Drops spaces, every kind of dash, the minus sign, and invisible marks. */
const spellingKey = (text: string): string => text.toUpperCase().replace(/[\s\p{Pd}\p{Cf}−]/gu, '');

const BY_SPELLING: ReadonlyMap<string, OperatorId> = new Map(
  OPERATOR_IDS.map((id) => [spellingKey(id), id]),
);

/** Ignores case, spaces, and hyphens: `ISO-NE`, `isone`, and `ISO NE` are one operator. */
export function parseOperatorId(text: string): OperatorId | undefined {
  return BY_SPELLING.get(spellingKey(text));
}
