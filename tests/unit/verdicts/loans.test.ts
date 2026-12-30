// Words against numbers for the loans models: every verdict, label, and hint must
// agree with the result beside it. Expected values are worked out by hand.

import { describe, expect, it } from 'vitest';
import { loans } from '@/app/lib/simulations/defs/loans';
import { defaultsOf, resolveValues } from '@/app/lib/simulations/fields';

function run(slug: string, input: Record<string, unknown> = {}) {
  const d = loans.find((x) => x.slug === slug)!;
  const { values, errors } = resolveValues(d.inputs, input);
  expect(errors).toEqual({});
  const result = d.compute({ ...defaultsOf(d.inputs), ...values });
  return Object.assign(result, { at: (id: string) => [result.headline, ...result.metrics].find((x) => x.id === id)! });
}

describe('mortgage', () => {
  it('has no break-even when a cost is not recovered before the loan ends', () => {
    const refi = run('mortgage', { cost: 100_000 }); // 100,000 / 242 is 413 months, and 324 are left
    expect([refi.at('rbe').value, refi.at('rbe').hint]).toEqual([null, 'Never: the loan ends before the cost is recovered']);
    expect(refi.at('rnet').value).toBeLessThan(0);
    const points = run('mortgage', { t: '10', points: 1, cut: 0.01 });
    expect([points.at('pt').value, points.at('pt').hint]).toEqual([null, 'Never: the loan ends before the points pay off']);
  });
  it('keeps the break-even when the cost is recovered', () => {
    const r = run('mortgage', { points: 2 });
    expect(r.at('pt').value).toBeGreaterThan(0);
    expect(r.at('pt').value).toBeLessThan(360);
    expect(r.at('rbe').value as number).toBeCloseTo(7_500 / (r.at('refi').value as number), 9);
    // With no interest at all, 1% of the loan against a saving of zero never pays.
    expect(run('mortgage', { rate: 0, points: 1 }).at('pt').value).toBeNull();
  });
  it('names a dearer refinance as one', () => {
    const r = run('mortgage', { refi: 8 });
    expect(r.at('refi').value).toBeLessThan(0);
    expect(r.at('refi')).toMatchObject({ label: 'Monthly saving from refinancing', hint: 'Negative: the new payment is higher' });
    expect(r.at('rnet').hint).toBe('Negative: refinancing costs more overall');
  });
});

it('mortgage: refinancing for free at the same rate changes nothing', () => {
  for (const extra of [0, 100, 500]) {
    const r = run('mortgage', { refi: 6.4, cost: 0, extra });
    expect([r.at('rnet').value, r.at('rnet').hint], String(extra)).toEqual([0, 'Same payoff date, after costs']);
  }
});

it('hedge-fund-fees: a return that only reaches a soft hurdle earns no fee', () => {
  for (const [mgmt, hurdle] of [[0, 2.2], [0.5, 3.3], [1, 1.1], [1.5, 2.2], [2, 3.3]]) for (const start of [100, 1000, 500_000_000]) {
    expect(run('hedge-fund-fees', { start, hwm: start, mgmt, hurdle, ret: Number((mgmt + hurdle).toFixed(1)), kind: 'soft' }).at('inc').value, `${mgmt} + ${hurdle}`).toBe(0);
  }
});

describe('loan-deferment', () => {
  it('takes its tone from the sign of the cost', () => {
    expect(run('loan-deferment').headline.tone).toBe('warn');
    const saves = run('loan-deferment', { interest: 'waived', mode: 'pay' }).headline;
    expect(saves.value).toBeLessThan(0);
    expect([saves.tone, saves.hint]).toEqual(['good', 'Negative: the pause saves money']);
    for (const free of [{ interest: 'waived', mode: 'term' }, { rate: 0, mode: 'term' }, { rate: 0, mode: 'pay' }]) {
      const r = run('loan-deferment', free).headline;
      expect(r.value as number).toBeCloseTo(0, 6);
      expect([r.tone, r.hint]).toEqual(['neutral', 'The pause costs nothing']);
    }
  });
});

it('loan-payment: an interest-free loan is principal over payments', () => {
  expect(run('loan-payment', { rate: 0 }).steps![0]).toMatchObject({ formula: 'P / n', calc: '25,000 / 60 = 416.67' });
  expect(run('loan-payment').steps![0].formula).toBe('P r / (1 - (1 + r)^-n)');
});

it('mortgage-prepayment-psa: the peak is the highest rate the pool reaches', () => {
  expect(run('mortgage-prepayment-psa', { term: 12 }).at('peak').value as number).toBeCloseTo(12 * 0.002 * 1.5, 12);
  expect(run('mortgage-prepayment-psa', { age: 60 }).at('peak').value as number).toBeCloseTo(0.06 * 1.5, 12);
});

describe('securitization-waterfall', () => {
  it('separates an impaired senior tranche from one that loses money', () => {
    const impaired = run('securitization-waterfall', { dr: 12 });
    expect(impaired.at('s').value).toBeGreaterThan(0);
    expect(impaired.at('s').value).toBeLessThan(0.06); // below its coupon
    expect(impaired.verdict!.title).toBe('Senior is impaired');
    const loses = run('securitization-waterfall', { dr: 40, rec: 0 });
    expect(loses.at('s').value).toBeLessThan(0);
    expect(loses.verdict!.title).toBe('Senior noteholders lose money');
  });
  it('marks the first shortfall, where mezzanine still earns money', () => {
    const limit = run('securitization-waterfall').at('bm');
    expect(limit.label).toBe('Default rate where mezzanine is first not paid in full');
    const past = run('securitization-waterfall', { dr: (limit.value as number) * 100 + 0.1 });
    expect(past.verdict!.title).toBe('Mezzanine is impaired');
    expect(past.at('m').value).toBeGreaterThan(0);
  });
});
