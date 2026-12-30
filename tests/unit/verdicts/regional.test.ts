// Words against numbers for the regional models: every verdict, label, and hint must
// agree with the result beside it. Expected values are worked out by hand.

import { describe, expect, it } from 'vitest';
import { regional } from '@/app/lib/simulations/defs/regional';
import { defaultsOf, resolveValues } from '@/app/lib/simulations/fields';

function run(slug: string, input: Record<string, unknown> = {}) {
  const d = regional.find((x) => x.slug === slug)!;
  const { values, errors } = resolveValues(d.inputs, input);
  expect(errors).toEqual({});
  const result = d.compute({ ...defaultsOf(d.inputs), ...values });
  return Object.assign(result, { at: (id: string) => [result.headline, ...result.metrics].find((x) => x.id === id)! });
}

describe('us-401k', () => {
  it('with no match on offer there is nothing to miss', () => {
    for (const input of [{ pctOwn: 0, match: 0 }, { pctOwn: 0, upTo: 0 }]) {
      const r = run('us-401k', input);
      expect([r.at('missed').value, r.at('cost').value]).toEqual([0, 0]);
      expect(r.verdict!.title).toBe('There is no match to claim');
    }
  });
  it('the cost is the missed match with its growth, not your own extra money', () => {
    // One year at 0% return: half of the 3% of 120,000 not contributed.
    const year = run('us-401k', { pctOwn: 3, age: 64, ret: 0, fee: 0 });
    expect(year.at('missed').value as number).toBeCloseTo(1_800, 8);
    expect(year.at('cost').value as number).toBeCloseTo(1_800, 8);
    // Two years at 10%: 1,800 x 1.05 x 1.1, then 1,800 x 1.05.
    const two = run('us-401k', { pctOwn: 3, age: 63, ret: 10, fee: 0, raise: 0, index: 0 });
    expect(two.at('cost').value as number).toBeCloseTo(1_800 * 1.05 * 2.1, 8);
  });
  it('finds the largest match that the shared IRS limit allows', () => {
    // 2027 limit 75,000: you put in x and the employer 3x, so x is 18,750, or
    // 15.625% of 120,000, and the match is 56,250.
    const low = run('us-401k', { match: 300, upTo: 20 });
    expect([low.at('match').value, low.at('missed').value]).toEqual([36_000, 20_250]);
    expect(low.verdict!.text).toContain('Raising your contribution to 15.625% earns an instant 300%'); // 20,250 on 6,750
    const high = run('us-401k', { match: 300, upTo: 30, pctOwn: 20 });
    expect([high.at('match').value, high.at('missed').value]).toEqual([51_000, 5_250]);
    expect(high.verdict).toMatchObject({ tone: 'warn', title: 'Your own money is crowding out the match' });
    expect(high.verdict!.text).toContain('Lowering your contribution to 15.625%');
    const best = run('us-401k', { match: 300, upTo: 30, pctOwn: 15.625 });
    expect([best.at('match').value, best.at('missed').value, best.verdict!.title]).toEqual([56_250, 0, 'You get the full match']);
  });
  it('never advises more than the deferral limit', () => {
    // 20% of 200,000 is 40,000, but only 25,500 may go in: 12.75%.
    expect(run('us-401k', { salary: 200_000, upTo: 20, pctOwn: 5 }).verdict!.text).toContain('to 12.75%');
  });
});

it('roth-vs-traditional: equal rates and no drag are a tie', () => {
  const r = run('roth-vs-traditional', { now: 22, later: 22, drag: 0, cg: 0 });
  expect([r.headline.label, r.verdict!.title]).toEqual(['Difference after tax', 'A tie']);
  expect(r.headline.value as number).toBeCloseTo(0, 5);
  expect(run('roth-vs-traditional', { now: 22, later: 23, drag: 0, cg: 0 }).verdict!.title).toBe('Roth looks better');
  expect(run('roth-vs-traditional', { now: 22, later: 21, drag: 0, cg: 0 }).verdict!.title).toBe('Traditional looks better');
});

it('us-income-tax: no taxed ordinary income means no bracket', () => {
  const retiree = regional.find((x) => x.slug === 'us-income-tax')!.presets!.find((x) => x.name === 'Retiree living on gains')!;
  const none = run('us-income-tax', retiree.values).at('bracket'); // 12,000 is under the 16,600 deduction
  expect([none.value, none.hint]).toEqual([0, 'No ordinary income is taxed']);
  expect(run('us-income-tax', { ...retiree.values, other: 20_000 }).at('bracket').value).toBe(0.1);
});

it('college-savings-529: no cost gives no verdict', () => {
  expect(run('college-savings-529', { cost: 0 }).headline).toMatchObject({ tone: 'neutral', hint: 'No college cost entered' });
  expect(run('college-savings-529').headline.hint).toBeUndefined();
});

it('sukanya-samriddhi-yojana: a girl of ten is too old', () => {
  const { inputs } = regional.find((x) => x.slug === 'sukanya-samriddhi-yojana')!;
  expect(resolveValues(inputs, { age: 9 }).errors).toEqual({});
  expect(resolveValues(inputs, { age: 10 }).errors).toHaveProperty('age');
});

it('employees-provident-fund: a non-member gets the whole employer share and no pension', () => {
  const r = run('employees-provident-fund', { eps: false });
  expect(r.at('eps')).toMatchObject({ value: 0, hint: 'You are not a member' });
  expect(r.at('month').value as number).toBeCloseTo(60_000 * 0.24, 8);
});

describe('elss-tax-saver', () => {
  it('deposits that exactly fill the limit qualify in full', () => {
    // 12 x 503.70 is 6,044.40, and 150,000 less 143,955.60 leaves the same.
    expect(run('elss-tax-saver', { amount: 503.7, used: 143_955.6 }).warnings).toEqual([]);
    expect(run('elss-tax-saver', { amount: 503.8, used: 143_955.6 }).warnings).toEqual(['Only 6,044.4 a year qualifies for the deduction.']);
  });
  it('adds the 4% cess to the tax on the gain', () => {
    // 10 lakh at 10% for 3 years, with no tax-free amount.
    const r = run('elss-tax-saver', { mode: 'once', amount: 1_000_000, t: 3, ret: 10, free: 0 });
    expect(r.at('tax').value as number).toBeCloseTo((1_000_000 * 1.1 ** 3 - 1_000_000) * 0.125 * 1.04, 4);
  });
  it('a single investment saves tax once, not each year', () => {
    const once = run('elss-tax-saver', { mode: 'once' });
    expect(once.at('saved').label).toBe('Tax saved in the first year');
    expect(once.at('all').value).toBe(once.at('saved').value);
    expect(run('elss-tax-saver').at('saved').label).toBe('Tax saved each year');
  });
});

describe('tds-india', () => {
  it('blames a missing PAN only when it raised the rate', () => {
    const hint = (input: object) => run('tds-india', { pan: false, ...input }).at('rate').hint;
    expect(hint({})).toBe('Higher rate because no PAN was given'); // 20%, not 10%
    expect(hint({ amount: 1_000 })).toBeUndefined(); // nothing is due
    expect(hint({ kind: 'lottery' })).toBeUndefined(); // 30% either way
  });
  it('does not ask for a deduction of zero', () => {
    const r = run('tds-india', { amount: 0, earlier: 60_000 });
    expect([r.headline.value, r.verdict!.title]).toEqual([0, 'Nothing to deduct']);
    expect(r.verdict!.text).toMatch(/^The limit has been passed/);
    expect(run('tds-india', { kind: 'gaming', amount: 1 }).verdict!.text).toMatch(/^There is no limit/); // 0.30
    expect(run('tds-india').verdict!.title).toBe('Deduct tax');
    expect(run('tds-india', { amount: 1_000 }).verdict!.title).toBe('No deduction');
  });
});
