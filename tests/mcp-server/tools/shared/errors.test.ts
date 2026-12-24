/**
 * @fileoverview The message and data of a call in which every source failed.
 * @module tests/mcp-server/tools/shared/errors
 */

import { describe, expect, it } from 'vitest';
import { describeFailures } from '@/mcp-server/tools/shared/errors.js';

describe('describeFailures', () => {
  it('names every item in the message, by source, and the shortest wait', () => {
    expect(
      describeFailures([
        { id: 'TH_SP15_GEN-APND', requested: 'SP15', source: 'CAISO', retryAfterSec: 180 },
        { id: 'LZ_HOUSTON', requested: 'Houston', source: 'ERCOT', retryAfterSec: 60 },
        { id: 'ELAP_SCL-APND', requested: 'Seattle', source: 'CAISO' },
      ]),
    ).toEqual({
      message:
        'CAISO did not answer for "SP15" (TH_SP15_GEN-APND) or "Seattle" (ELAP_SCL-APND); ERCOT did not answer for "Houston" (LZ_HOUSTON).',
      literals: ['SP15', 'TH_SP15_GEN-APND', 'Houston', 'LZ_HOUSTON', 'Seattle', 'ELAP_SCL-APND'],
      data: {
        items: [
          {
            requested: 'SP15',
            id: 'TH_SP15_GEN-APND',
            source: 'CAISO',
            retry_after_seconds: 180,
          },
          { requested: 'Houston', id: 'LZ_HOUSTON', source: 'ERCOT', retry_after_seconds: 60 },
          { requested: 'Seattle', id: 'ELAP_SCL-APND', source: 'CAISO' },
        ],
        retryAfter: 60,
      },
    });
  });

  it('names no wait when no source gave one, and quotes a text once', () => {
    const { data, literals } = describeFailures([
      { id: 'PJM', requested: 'PJM', source: 'EIA' },
      { id: 'PJM', requested: 'pjm', source: 'EIA' },
    ]);
    expect(data).not.toHaveProperty('retryAfter');
    expect(literals).toEqual(['PJM', 'pjm']);
  });
});
