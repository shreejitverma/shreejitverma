// The worked steps and words of the yield models must agree with their numbers.

import { describe, expect, it } from 'vitest';
import { yields } from '@/app/lib/simulations/defs/yields';
import { defaultsOf, resolveValues } from '@/app/lib/simulations/fields';
import type { Result } from '@/app/lib/simulations/types';

const definition = (slug: string) => yields.find((x) => x.slug === slug)!;
function run(slug: string, input: Record<string, unknown> = {}): Result {
  const d = definition(slug);
  const { values, errors } = resolveValues(d.inputs, input);
  expect(errors).toEqual({});
  return d.compute({ ...defaultsOf(d.inputs), ...values });
}
const calc = (r: Result, label: string) => r.steps!.find((s) => s.label === label)!.calc;
const value = (r: Result, id: string) => [r.headline, ...r.metrics].find((x) => x.id === id)?.value as number | undefined;
// Works out a printed calculation from its printed figures.
const evaluate = (text: string) => Number(new Function(`return ${text.split(' = ')[0].replaceAll(',', '').replace(/(-?[\d.]+)%/g, '($1/100)').replaceAll('×', '*').replaceAll('^', '**').replaceAll('[', '(').replaceAll(']', ')').replaceAll('½', '(1/2)')}`)());

describe('worked steps', () => {
  it.each([
    ['holding-period-yield', {}],
    ['holding-period-yield', { rate: 0.001, t: 0.01 }],
    ['money-market-yield', { t: 0.01 }],
    ['bank-discount-yield', { t: 1, unit: 'months' }],
    ['purchase-price-yields', {}],
    ['purchase-price-yields', { buy: 10_000_000, sell: 1, t: 365, t2: 90 }],
    ['quoted-price-yields', { quote: 95.805 }],
  ] as const)('%s %j: the printed figures give the printed answer', (slug, input) => {
    const r = run(slug, input);
    for (const [label, id] of [['EAY', 'eay'], ['BEY', 'bey'], ['MMY', 'mmy'], ['BDY', 'bdy']] as const) {
      const [got, want] = [evaluate(calc(r, label)), value(r, id)];
      if (want === undefined) continue; // the yield entered is not repeated as a result
      expect(Math.abs(got / want - 1), `${label}: ${calc(r, label)}`).toBeLessThan(0.005);
    }
  });
  it('the purchase price step shows the rate it uses', () => {
    // 100 - 95.805 = 4.195
    expect(calc(run('quoted-price-yields', { quote: 95.805 }), 'Purchase price')).toContain('4.195%');
  });
  it('a period under one day is not headed 0 days', () => {
    const labels = run('holding-period-yield', { t: 0.01, rate: 0.001, t2: 0.25 }).tables![0].columns.map((c) => c.label);
    expect(labels).toEqual(['Convention', '0.01 days', '0.25 days']);
  });
});

describe('limits', () => {
  it('losing everything, and a gain too large to annualize, get their own messages', () => {
    expect(() => run('purchase-price-yields', { sell: 0 })).toThrow(/whole investment or more/);
    // Doubling in 0.01 days compounds to 2^36500.
    expect(() => run('holding-period-yield', { rate: 100, t: 0.01 })).toThrow(/too extreme to annualize/);
  });
});

describe('quoting conventions', () => {
  it('bills and commercial paper are quoted on a discount basis', () => {
    // Federal Reserve commercial paper rates and Treasury bill rates are both discount rates.
    expect(definition('yield-converter').presets!.find((x) => x.name === 'Commercial paper')!.values.kind).toBe('bdy');
    expect(definition('money-market-yield').about).not.toMatch(/commercial paper/);
    expect(JSON.stringify([definition('quoted-price-yields').about, definition('quoted-price-yields').inputs.quote.help])).toMatch(/futures.*Dealers quote the discount rate/);
  });
});
