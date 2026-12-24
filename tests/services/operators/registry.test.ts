/**
 * @fileoverview Which operators a deployment uses, and the clock each one's days are on.
 * @module tests/services/operators/registry
 */

import { describe, expect, it, onTestFinished } from 'vitest';
import type { OperatorId } from '@/services/grid/types.js';
import { createPacers } from '@/services/net/pacers.js';
import { createOperatorBudgets } from '@/services/operators/operator-deps.js';
import { OPERATOR_IDS, parseOperatorId } from '@/services/operators/operator-ids.js';
import { createOperatorRegistry } from '@/services/operators/registry.js';

function build(disabled: readonly OperatorId[] = [], pjmApiKey?: string) {
  const pacers = createPacers();
  onTestFinished(() => pacers[Symbol.dispose]());
  return createOperatorRegistry(
    { disabledMarkets: new Set(disabled), pjmApiKey },
    { budgets: createOperatorBudgets(), pacers },
  );
}

const KEYLESS = ['CAISO', 'ERCOT', 'MISO', 'NYISO', 'ISO-NE', 'SPP'];

describe('createOperatorRegistry', () => {
  it('has every operator that needs no key', () => {
    expect([...build().keys()]).toEqual(KEYLESS);
  });

  it('adds PJM with a key', () => {
    expect([...build([], 'a-key').keys()]).toEqual([...KEYLESS, 'PJM']);
  });

  it('leaves out those switched off, PJM with a key included', () => {
    expect([...build(['CAISO', 'PJM'], 'a-key').keys()]).toEqual(KEYLESS.slice(1));
    expect(build([...OPERATOR_IDS], 'a-key').size).toBe(0);
  });

  it('files each module under its own id, on the clock of its market', () => {
    const operators = build([], 'a-key');
    for (const [id, operator] of operators) expect(operator.id).toBe(id);
    expect(Object.fromEntries([...operators].map(([id, { timeZone }]) => [id, timeZone]))).toEqual({
      CAISO: 'America/Los_Angeles',
      ERCOT: 'America/Chicago',
      // MISO keeps Eastern Standard Time all year.
      MISO: 'EST',
      NYISO: 'America/New_York',
      'ISO-NE': 'America/New_York',
      SPP: 'America/Chicago',
      PJM: 'America/New_York',
    });
  });
});

describe('parseOperatorId', () => {
  it.each([
    ['ISO-NE', 'ISO-NE'],
    ['isone', 'ISO-NE'],
    [' Iso Ne ', 'ISO-NE'],
    ['iso—ne', 'ISO-NE'],
    ['ISO−NE', 'ISO-NE'],
    ['ERCOT\u200b', 'ERCOT'],
    ['m i s o', 'MISO'],
  ])('reads %j', (text, id) => {
    expect(parseOperatorId(text)).toBe(id);
  });

  it.each(['', ' ', 'ISO', 'NE', 'EIA', 'ISO_NE', 'toString', '__proto__'])(
    'does not know %j',
    (text) => {
      expect(parseOperatorId(text)).toBeUndefined();
    },
  );
});
