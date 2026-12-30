// Words against numbers for the investing models: every verdict, label, and hint must
// agree with the result beside it. Expected values are worked out by hand.

import { describe, expect, it } from 'vitest';
import { investing } from '@/app/lib/simulations/defs/investing';
import { defaultsOf, resolveValues } from '@/app/lib/simulations/fields';

function run(slug: string, input: Record<string, unknown> = {}) {
  const d = investing.find((x) => x.slug === slug)!;
  const { values, errors } = resolveValues(d.inputs, input);
  expect(errors).toEqual({});
  const result = d.compute({ ...defaultsOf(d.inputs), ...values });
  return Object.assign(result, { at: (id: string) => [result.headline, ...result.metrics].find((x) => x.id === id)! });
}

it('cagr: the simple average overstates, understates, or matches', () => {
  const hint = (input: object) => run('cagr', { start: 100, end: 121, ...input }).at('avg').hint;
  expect(hint({ t: 2 })).toMatch(/^Overstates/); // 10.5% against 10%
  expect(hint({ t: 0.5 })).toMatch(/^Understates/); // 42% against 1.21^2 - 1 = 46.41%
  expect(hint({ t: 1 })).toBe('The same as the compound rate here');
  expect(hint({ t: 5, end: 100 })).toBe('The same as the compound rate here');
});

it('lump-sum-growth: no volatility means one outcome', () => {
  const r = run('lump-sum-growth', { asset: 'custom', sigma: 0 });
  expect(r.at('mean').value as number).toBeCloseTo(r.at('median').value as number, 4);
  expect(r.at('mean').hint).toBe('Equal to the median: with no volatility there is one outcome');
  expect(run('lump-sum-growth').at('mean').hint).toBe('Pulled up by rare large outcomes');
});

it('stock-profit-loss: breaking even is neither good nor bad', () => {
  for (const input of [{ sell: 100 }, { sold: 0 }, { buy: 0.1, qty: 3, sold: 3, sell: 0.1 }]) {
    const r = run('stock-profit-loss', input);
    expect(r.headline.tone).toBe('neutral');
    expect(r.verdict).toBeUndefined();
  }
  expect(run('stock-profit-loss', { sell: 99 }).headline.tone).toBe('bad');
  expect(run('stock-profit-loss').headline.tone).toBe('good');
});

describe('stock-split', () => {
  it('one for one is no split, even with a fraction held', () => {
    const r = run('stock-split', { to: 1, qty: 1.5 });
    expect(r.verdict!.title).toBe('No split');
    expect([r.at('shares').value, r.at('cash').value]).toEqual([1.5, 0]);
  });
  it('cash for a fraction shrinks the stake but not the value', () => {
    const r = run('stock-split', { qty: 1, to: 3, from: 2 }); // owed 1.5 shares at 640
    expect([r.at('shares').value, r.at('cash').value, r.at('value').value]).toEqual([1, 320, 960]);
    expect(r.verdict!.text).toContain('you own a smaller part');
    expect(r.verdict!.text).not.toContain('ownership');
    expect(run('stock-split', { qty: 1_000, to: 1, from: 15 }).verdict!.text).toContain('you own a smaller part');
    expect(run('stock-split', { qty: 30, to: 1, from: 15 }).verdict!.text).not.toContain('smaller part');
    expect(run('stock-split').verdict!.text).toContain('ownership are unchanged');
  });
});

describe('xirr', () => {
  const pair = (first: number, second: number, hurdle: number) => run('xirr', { flows: [{ date: '2025-01-01', amount: first }, { date: '2026-01-01', amount: second }], hurdle }).headline;
  it('judges by present value, so dear borrowing is not good', () => {
    // 1,000 now against 1,200 in a year is 20%: a return or a cost.
    expect(pair(-1_000, 1_200, 8)).toMatchObject({ tone: 'good' });
    expect(pair(-1_000, 1_200, 8).hint).toBeUndefined();
    expect(pair(1_000, -1_200, 8)).toMatchObject({ tone: 'warn', hint: 'You received money first, so this is what it cost you' });
    expect(pair(1_000, -1_200, 25).tone).toBe('good'); // cheaper than 25%
    expect(pair(-1_000, 1_200, 25).tone).toBe('warn');
  });
  it('earning exactly the comparison rate is a tie', () => expect(pair(-1_000, 1_200, 20).tone).toBe('neutral'));
});

describe('margin-trading', () => {
  it('a fully paid position has no margin call', () => {
    for (const close of [0, 92]) {
      const r = run('margin-trading', { initial: 100, close });
      expect(r.at('call').value).toBeNull();
      expect(r.verdict!.title).toBe('No loan, so no margin call');
      expect(JSON.stringify(r.charts)).not.toContain('Margin call');
    }
    expect(run('margin-trading', { close: 0 }).verdict!.title).toBe('Margin call');
  });
  it('a short on worthless shares can still lose to dividends', () => {
    const r = run('margin-trading', { side: 'short', close: 0, div: 100 });
    expect(r.at('profit').value).toBe(-10_005); // (80 - 100) x 500 less 5 in commissions
    expect(r.verdict!.text).toContain('still leave a loss');
    expect([r.at('be').value, r.at('be').hint]).toEqual([null, 'None: it loses at any price']);
    expect(run('margin-trading', { side: 'short', close: 0 }).verdict!.text).toBe('The shares are worthless, so the price can fall no further.');
  });
  it('a call asks for what restores the maintenance margin, and no more', () => {
    // 500 shares bought at 80 with 20,000 borrowed. At 53 they are worth 26,500:
    // the equity is 6,500, and 25% of 26,500 is 6,625.
    expect(run('margin-trading', { close: 53 }).verdict!.text).toMatch(/^You must add 125 to get back to the maintenance margin,/);
    expect(run('margin-trading', { close: 50 }).verdict!.text).toMatch(/^You must add 1,250 /);
    // Sold short at 80 with 20,000 down. At 100 the equity is 60,000 - 50,000,
    // and 30% of 50,000 is 15,000.
    expect(run('margin-trading', { side: 'short', maint: 30, close: 100 }).verdict!.text).toMatch(/^You must add 5,000 /);
    // Five cents short is still a call: 10 shares at 53.32 need 133.30 and hold 133.20.
    expect(run('margin-trading', { qty: 10, close: 53.32 }).verdict!.text).toMatch(/^You must add 0\.1 /);
  });
  it('a position exactly at the maintenance margin is not called', () => {
    // 75 bought with 37.50 borrowed: at 50 the equity is 12.50, which is 25%.
    expect(run('margin-trading', { price: 75, close: 50 }).verdict!.title).toBe('No margin call at this price');
    // Sold at 1.3 with 65 cents down: at 1.5 the equity is 0.45, which is 30%.
    expect(run('margin-trading', { side: 'short', price: 1.3, close: 1.5, maint: 30 }).verdict!.title).toBe('No margin call at this price');
  });
  it('a zero profit is neutral', () => expect(run('margin-trading', { close: 80, div: 0, rate: 0, comm: 0 }).headline.tone).toBe('neutral'));
});

describe('certificate-of-deposit', () => {
  it('has a label that fits a negative difference', () => {
    const extra = run('certificate-of-deposit', { comp: '1', t: 6 }).at('extra');
    expect(extra.value as number).toBeCloseTo(20_000 * (Math.sqrt(1.042) - 1.021), 6);
    expect(extra.value).toBeLessThan(0);
    expect(extra.label).toBe('Difference from simple interest');
  });
  it('an equal value against savings is neutral', () => {
    expect(run('certificate-of-deposit', { out: 0, penalty: 0 }).at('vs').tone).toBe('neutral');
    expect(run('certificate-of-deposit', { rate: 3.6, comp: '1', penalty: 0 }).at('vs').tone).toBe('neutral');
    expect(run('certificate-of-deposit').at('vs').tone).toBe('warn');
  });
});

it('deposit-schedule-and-ladder: claims a yearly maturity only when there is one', () => {
  const due = (r: ReturnType<typeof run>) => (r.tables![0].rows as number[][]).map((row) => row[6] > 0);
  const gaps = run('deposit-schedule-and-ladder', { rungs: [{ years: 2, rate: 4 }, { years: 5, rate: 4 }] });
  expect(due(gaps)).toEqual([false, true, false, false, true]);
  expect(gaps.at('avail')).toMatchObject({ label: 'Starting share of each rung', value: 'About 50%' });
  const full = run('deposit-schedule-and-ladder');
  expect(due(full)).toEqual([true, true, true, true, true]);
  expect(full.at('avail').label).toBe('Comes due every year');
});

describe('net-worth', () => {
  it('exactly three months of cash is healthy', () => {
    for (const spend of [1.1, 2.2, 4.4]) {
      const r = run('net-worth', { cash: Number((3 * spend).toFixed(1)), spend });
      expect(r.tables![0].rows[0].slice(1), String(spend)).toEqual(['3', 'At least 3', 'Healthy']);
      expect(r.metrics.find((x) => x.format === 'months')!.tone).toBe('good');
    }
  });
  it('assets equal to debts are neutral', () => {
    const r = run('net-worth', { mortgage: 719_000 });
    expect([r.headline.value, r.headline.tone]).toEqual([0, 'neutral']);
  });
  it('never rounds a ratio onto the limit that it passes or fails', () => {
    const row = (input: Record<string, unknown>, label: string) => run('net-worth', input).tables![0].rows.find((x) => x[0] === label)!.slice(1);
    expect(row({ cards: 34_000 }, 'Cash / short-term debt')).toEqual(['1.03', 'Above 1', 'Healthy']); // 1.0294
    expect(row({ cards: 35_000 }, 'Cash / short-term debt')).toEqual(['1', 'Above 1', 'Needs attention']);
    expect(row({ spend: 11_700 }, 'Months of spending in cash')).toEqual(['2.99', 'At least 3', 'Needs attention']); // 2.9915
    expect(row({ mortgage: 341_000 }, 'Debt / assets')).toEqual(['49.6%', 'Below 50%', 'Healthy']); // 372 / 750
  });
});
