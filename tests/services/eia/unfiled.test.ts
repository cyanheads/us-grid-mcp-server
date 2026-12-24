/**
 * @fileoverview The rules that tell a 0 EIA measured from one that stands where nothing was filed, on
 * both sides of each limit.
 * @module tests/services/eia/unfiled
 */

import { describe, expect, it } from 'vitest';
import { checkFuels, type HourTotals, measuredTotals } from '@/services/eia/unfiled.js';

/** Demand, net generation, and net interchange. */
const hour = (
  demandMw?: number,
  netGenerationMw?: number,
  netInterchangeMw?: number,
): HourTotals => ({
  demandMw,
  netGenerationMw,
  netInterchangeMw,
});

describe('demand and interchange', () => {
  it.each<[string, HourTotals, ReturnType<typeof measuredTotals>]>([
    ['25 MW apart', hour(0, 1_000, 1_025), { demandMw: 0, netInterchangeMw: 1_025 }],
    ['25 MW apart the other way', hour(0, 1_025, 1_000), { demandMw: 0, netInterchangeMw: 1_000 }],
    ['26 MW apart', hour(0, 1_000, 1_026), { netInterchangeMw: 1_026 }],
    ['26 MW apart the other way', hour(0, 1_026, 1_000), { netInterchangeMw: 1_000 }],
    ['one of them 0', hour(0, 0, -20), { demandMw: 0, netInterchangeMw: -20 }],
    ['the other one 0', hour(0, 20, 0), { demandMw: 0, netInterchangeMw: 0 }],
    ['both of them 0', hour(0, 0, 0), {}],
    ['no generation known', hour(0, undefined, 10), { netInterchangeMw: 10 }],
    ['no interchange known', hour(0, 10), {}],
    ['neither known', hour(0), {}],
  ])('of a demand of 0, with %s', (_, totals, measured) => {
    expect(measuredTotals(totals)).toEqual(measured);
  });

  it.each<[string, HourTotals, ReturnType<typeof measuredTotals>]>([
    ['25 MW apart', hour(500, 525, 0), { demandMw: 500, netInterchangeMw: 0 }],
    ['26 MW apart', hour(500, 526, 0), { demandMw: 500 }],
    ['26 MW apart the other way', hour(526, 500, 0), { demandMw: 526 }],
    ['no generation known', hour(38, undefined, 0), { demandMw: 38 }],
    ['no demand known', hour(undefined, 5, 0), {}],
  ])('of an interchange of 0, with %s', (_, totals, measured) => {
    expect(measuredTotals(totals)).toEqual(measured);
  });

  it('are as filed where they aren’t 0, whatever they add up to', () => {
    expect(measuredTotals(hour(1, 9_000, -5))).toEqual({ demandMw: 1, netInterchangeMw: -5 });
    expect(measuredTotals(hour())).toEqual({});
  });
});

describe('fuels', () => {
  const none = { coal: 0, wind: 0 };

  it.each<[string, HourTotals, ReturnType<typeof checkFuels>]>([
    ['a total of 0', hour(53, 0, -53), {}],
    ['a total of 0 and nothing else known', hour(undefined, 0), {}],
    ['a total of 0 and an interchange of 0 alone', hour(undefined, 0, 0), {}],
    ['a total of 0 with demand and interchange 0 too', hour(0, 0, 0), 'unfiled'],
    ['a total of 2', hour(100, 2, -98), 'unfiled'],
    ['a total below 0', hour(100, -2, -102), 'unfiled'],
    ['no total', hour(100, undefined, -100), 'unfiled'],
    ['nothing known', hour(), 'unfiled'],
    // El Paso Electric on 2021-04-04, when its gas plants' output was left out.
    ['no total or demand, and power taken in', hour(undefined, undefined, -503), 'unfiled'],
    ['no demand, and 25 MW sent out', hour(undefined, 0, 25), {}],
    ['no demand, and 26 MW sent out', hour(undefined, 0, 26), 'unfiled'],
  ])('that are all 0, beside %s', (_, totals, checked) => {
    expect(checkFuels('EPE', none, totals)).toEqual(checked);
  });

  it.each<[string, HourTotals, ReturnType<typeof checkFuels>]>([
    ['no total, and 25 MW sent out', hour(undefined, undefined, 25), {}],
    ['no total, and 26 MW sent out', hour(undefined, undefined, 26), 'unfiled'],
    ['no total, and power taken in', hour(undefined, undefined, -196), {}],
    ['a total of 0, and power taken in', hour(undefined, 0, -196), {}],
    ['a total of 0, and 171 MW sent out', hour(undefined, 0, 171), 'unfiled'],
    ['a total of 0 alone', hour(undefined, 0), {}],
    ['a total of 2', hour(undefined, 2, 0), 'unfiled'],
    ['nothing known', hour(), 'unfiled'],
  ])('of an authority that never has demand, all 0, beside %s', (_, totals, checked) => {
    expect(checkFuels('SEPA', none, totals)).toEqual(checked);
  });

  it.each<[string, number, number | undefined, number | undefined]>([
    ['100 MW from a small total', 400, 500, undefined],
    ['101 MW from a small total', 399, 500, 500],
    ['101 MW above it', 601, 500, 500],
    ['a tenth of a large total', 18_000, 20_000, undefined],
    ['more than a tenth of it', 17_999, 20_000, 20_000],
    ['far from a total below 0', -100, -300, -300],
    ['far from a total of 0', 616, 0, undefined],
    ['beside no total', 616, undefined, undefined],
  ])('%s', (_, sum, total, eiaTotalMw) => {
    // Storage below 0 counts.
    const mw = { natural_gas: sum + 50, battery: -50 };
    expect(checkFuels('PJM', mw, hour(1, total, 1))).toEqual(
      eiaTotalMw === undefined ? {} : { eiaTotalMw },
    );
  });

  it('that cancel out are not all 0', () => {
    expect(checkFuels('PJM', { hydro: 217, battery: -217 }, hour(2_972, 0, -2_972))).toEqual({});
  });
});
