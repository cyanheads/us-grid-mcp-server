/**
 * @fileoverview EIA workbook columns and the UTC year boundary.
 * @module tests/scripts/build-emission-factors
 */
import { describe, expect, it } from 'vitest';
import { annualFactors } from '../../scripts/build-emission-factors.js';
import { buildWorkbook } from '../helpers/workbook.js';

const header = ['UTC time', 'BA', 'CO2 Factor: OIL', 'CO2 Factor: NG', 'CO2 Factor: COL'];
const workbook = (rows: string[][]) =>
  buildWorkbook([{ name: 'Published Hourly Data', rows: [header, ...rows] }]);

describe('annual emissions factors', () => {
  it('reads the factors by header and counts midnight in the year that just ended', async () => {
    const file = workbook([
      ['46022.958333333', 'ERCO', '2', '0.9', '2.2'],
      ['46023', 'ERCO', '2.2', '0.8', '2.4'],
      ['46023.041666667', 'ERCO', '2.3', '0.7', '2.5'],
      ['46023.083333333', 'ERCO', '', '', ''],
    ]);
    expect(await annualFactors('ERCO', file)).toEqual([
      [2025, 2.3, 0.85, 2.1],
      [2026, 2.5, 0.7, 2.3],
    ]);
  });
  it('distinguishes empty factor columns from an incomplete set or a misnamed file', async () => {
    expect(await annualFactors('BHBA', workbook([['46023', 'BHBA']]))).toEqual([]);
    await expect(
      annualFactors('ERCO', workbook([['46023', 'ERCO', '2.3', '', '2.5']])),
    ).rejects.toThrow('Invalid factor row');
    await expect(
      annualFactors('ERCO', workbook([['46023', 'MISO', '2.3', '0.7', '2.5']])),
    ).rejects.toThrow('Expected data for ERCO');
  });
});
