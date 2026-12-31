/**
 * @fileoverview Production CO2 and intensity against EIA's ERCO workbook and edge cases.
 * @module tests/services/grid/emissions
 */
import { describe, expect, it } from 'vitest';
import { EMISSION_FACTORS } from '@/services/grid/emission-factors.data.js';
import { emissionValues, estimateEmissions, withEmissions } from '@/services/grid/emissions.js';
import type { GenerationRow } from '@/services/grid/types.js';
import { REGIONS } from '@/services/places/data/regions.data.js';
import { series } from '../../helpers/series.js';

const hour: GenerationRow = {
  startMs: Date.UTC(2026, 11, 20, 18),
  lengthSec: 3600,
  mw: {
    natural_gas: 19446,
    coal: 6798,
    nuclear: 5112,
    solar: 17347,
    wind: 2904,
    other: 1,
    battery: -757,
    hydro: 0,
  },
};

describe('generation at local plants', () => {
  it('uses positive MWh including discharges and excludes charging and imports', () => {
    const estimate = estimateEmissions('ERCO', { ...hour, importsMw: 2500 });
    expect(estimate?.positiveMwh).toBe(51608);
    expect(emissionValues(estimate)).toEqual({
      co2_tonnes: expect.closeTo(15692.928, 3),
      co2_lb_per_mwh: expect.closeTo(670.38, 2),
    });
    expect(
      estimateEmissions('ERCO', { ...hour, mw: { battery: 2, coal: -1, oil: -1, unknown: 0 } }),
    ).toEqual({ pounds: 0, positiveMwh: 2 });
    expect(emissionValues(estimateEmissions('ERCO', { ...hour, mw: { battery: -2 } }))).toEqual({
      co2_tonnes: 0,
    });
    expect(emissionValues(estimateEmissions('ERCO', { ...hour, mw: { wind: 2 } }))).toEqual({
      co2_tonnes: 0,
      co2_lb_per_mwh: 0,
    });
  });
  it('uses the newest year going forward, and never projects one into the past', () => {
    const oil = { ...hour, mw: { oil: 1 } };
    expect(estimateEmissions('ERCO', { ...oil, startMs: Date.UTC(2027, 0) })?.pounds).toBeCloseTo(
      2163.636921,
      6,
    );
    expect(
      estimateEmissions('ERCO', { ...oil, startMs: Date.UTC(2025, 11, 31, 23) })?.pounds,
    ).toBeCloseTo(2028.52677, 6);
    expect(estimateEmissions('ERCO', { ...oil, startMs: Date.UTC(2017, 11) })).toBeUndefined();
  });
  it('omits unknown fuels of either sign and fossil generation without a factor', () => {
    for (const unknown of [-1, 1])
      expect(estimateEmissions('ERCO', { ...hour, mw: { ...hour.mw, unknown } })).toBeUndefined();
    for (const id of ['BHBA', 'SWPW']) {
      expect(estimateEmissions(id, hour)).toBeUndefined();
      expect(estimateEmissions(id, { ...hour, mw: { solar: 10 } })).toEqual({
        pounds: 0,
        positiveMwh: 10,
      });
    }
    expect(emissionValues(undefined)).toEqual({});
  });
  it('preserves member sums and does not estimate from aggregate fuels alone', () => {
    const emissions = { pounds: 100, positiveMwh: 25 };
    const aggregate = series([hour, { ...hour, startMs: hour.startMs + 3600000, emissions }]);
    expect(withEmissions('US48', aggregate)).toEqual(aggregate);
    expect(estimateEmissions('US48', hour)).toBeUndefined();
  });
  it('accounts for every authority that operated during fuel history', () => {
    expect([...EMISSION_FACTORS.keys()].sort()).toEqual(
      REGIONS.map(({ id }) => id)
        .filter((id) => id !== 'GRMA' && id !== 'WAUE')
        .sort(),
    );
    expect([...EMISSION_FACTORS].filter(([, values]) => !values.length).map(([id]) => id)).toEqual([
      'BHBA',
      'SWPW',
    ]);
    for (const values of EMISSION_FACTORS.values()) {
      for (const [index, [year, ...factors]] of values.entries()) {
        if (index) expect(year).toBe((values[index - 1]?.[0] ?? 0) + 1);
        for (const factor of factors) expect(factor).toBeGreaterThan(0);
      }
    }
  });
});
