// Words against numbers in the banking models. Expected values come from hand
// arithmetic, a definition, or running the model at the answer it gave.

import { describe, expect, it } from 'vitest';
import { banking } from '@/app/lib/simulations/defs/banking';
import { defaultsOf, resolveValues } from '@/app/lib/simulations/fields';
import type { AnyDefinition, BridgeChart, LineChart, RangeChart } from '@/app/lib/simulations/types';

function run(slug: string, input: Record<string, unknown> = {}) {
  const d = (banking as unknown as AnyDefinition[]).find((x) => x.slug === slug)!;
  const { values, errors } = resolveValues(d.inputs, input);
  expect(errors).toEqual({});
  const result = d.compute({ ...defaultsOf(d.inputs), ...values });
  const metric = (id: string) => [result.headline, ...result.metrics].find((x) => x.id === id)!;
  return { ...result, metric, get: (id: string) => metric(id).value as number, words: `${result.verdict?.title}. ${result.verdict?.text}` };
}

describe('exact ties', () => {
  it('a final margin of zero gives no exit multiple', () => {
    const r = run('dcf-valuation', { m1: 0.7, mN: 0, n: 7 });
    expect(r.metric('im').value).toBeNull();
    expect(r.tables!.find((x) => x.title === 'Forecast')!.rows.at(-1)![3]).toBe(0);
  });
  it('synergies worth exactly the premium are not worth less', () => {
    // 10% on 25 x 150 shares is 375; 50 of synergies after 25% tax at 10% is 375.
    const r = run('merger-model', { premium: 10, tPrice: 25, tShares: 150, syn: 50, phase: 100, tax: 25 });
    expect(r.get('syv')).toBeCloseTo(1, 12);
    expect(r.metric('syv').tone).toBeUndefined();
    expect(r.words).not.toContain('the premium is larger');
  });
  it('an EBITDA margin that falls to zero leaves no leverage multiple', () => {
    // 30% less 5 points a year for 6 years, and 33% less 11 points for 3.
    for (const [ebitda, revenue, margin, hold] of [[60, 200, -5, 6], [33, 100, -11, 3], [21, 100, -7, 3]]) {
      expect(run('lbo-model', { ebitda, revenue, margin, hold, g: 0, tl: 1, notes: 0 }).metric('levN').value, `${margin} x ${hold}`).toBeNull();
    }
  });
  it('debt and rollover that pay the whole price leave no sponsor to earn a return', () => {
    for (const [ebitda, loan, rolled] of [[0.1, 0.1, 3], [0.1, 0.5, 1], [1.1, 2.2, 1.1], [3.3, 0.7, 2.2]]) {
      const input = { ebitda, revenue: 5 * ebitda, entry: Number((loan + rolled).toFixed(1)), tl: loan, notes: 0, fees: 0, minCash: 0, roll: Number((rolled * ebitda).toFixed(2)) };
      expect(() => run('lbo-model', input), `${ebitda} x ${input.entry}`).toThrow(/no sponsor equity/);
    }
  });
  it('a raise and a pool that together make 100% leave nothing for the founders', () => {
    for (const [pre, raise, pool] of [[1.3, 8.7, 13], [1.6, 18.4, 8], [2.6, 17.4, 13], [6, 4, 60]]) {
      expect(() => run('cap-table', { rounds: [{ name: 'A', pre, raise, pool, pref: 1 }] }), `${raise} + ${pool}%`).toThrow(/take the whole company/);
    }
  });
});

describe('WACC', () => {
  it('does not call dear debt a benefit', () => {
    // 20% before tax is 15% after, above the cost of equity.
    const c = run('wacc', { kd: 20 });
    expect(c.get('wacc')).toBeGreaterThan(c.get('ke'));
    expect((c.charts![0] as BridgeChart).steps.map((s) => s.label).join()).not.toMatch(/benefit/i);
  });
});

describe('DCF', () => {
  // Free cash flow of 1,000 × 20% for ever at 10%: 200 / 0.1 = 2,000, or 20 a share.
  const flat = { revenue: 1000, g1: 0, gN: 0, m1: 20, mN: 20, da: 0, tax: 0, sbc: 0, capex: 0, wacc: 10, g: 0, mid: false, debt: 0, shares: 100 };
  it('has no implied growth without a positive final cash flow', () => {
    for (const input of [{ g1: 0, gN: 0, mN: 20, mid: false, sbc: 0, capex: 40, tax: 0, exit: 1 }, { capex: 50 }]) {
      const c = run('dcf-valuation', { tv: 'multiple', ...input });
      expect(c.get('ig')).toBeNull();
      expect(c.metric('ig').tone).toBeUndefined();
    }
    // A terminal value of 10 × 200 = 2,000 on 200 a year at 10% needs no growth.
    expect(run('dcf-valuation', { ...flat, tv: 'multiple', exit: 10 }).get('ig')).toBeCloseTo(0, 12);
  });
  it('finds the growth the price implies when growth lowers the value', () => {
    const losing = { revenue: 1000, g1: 0, gN: 0, n: 3, m1: -10, mN: -10, nwc: 0, sbc: 0, capex: 0, wacc: 10, g: 0, mid: false, debt: -2300, shares: 100, price: 10 };
    const c = run('dcf-valuation', losing);
    expect(c.get('share')).toBeCloseTo(13, 9); // (2,300 - 100 / 0.1) / 100
    expect(run('dcf-valuation', { ...losing, g1: c.get('rev') * 100, gN: c.get('rev') * 100 }).get('share')).toBeCloseTo(10, 6);
    expect(c.words).toMatch(/expects less.*above your forecast.*growth lowers the value/i);
  });
  it('says nothing of the kind when growth raises the value', () => {
    for (const price of [46, 10]) {
      const c = run('dcf-valuation', { price });
      expect(c.words).toMatch(c.get('share') < price ? /expects more.*above your forecast\.$/ : /expects less.*below your forecast\.$/);
    }
  });
  it('is neutral when the price equals the value', () => {
    const c = run('dcf-valuation', { ...flat, price: 20 });
    expect(c.get('share')).toBeCloseTo(20, 9);
    expect([c.headline.tone, c.get('rev'), c.verdict!.title]).toEqual(['neutral', 0, 'The market price matches this forecast']);
    // A cent away is a tiny difference, never "0 points".
    expect(run('dcf-valuation', { ...flat, price: 20.01 }).words).toContain('less than 0.1 points');
  });
  it('gives no concentration warning on a negative enterprise value', () => expect(run('dcf-valuation', { m1: -100 }).metric('tvs').tone).toBeUndefined());
  it('describes revenue as it moves in perpetuity', () => {
    const capexWarning = (g: number) => run('dcf-valuation', { capex: 2, g, gN: g }).warnings!.filter((w) => w.includes('below D&A')).join();
    expect(capexWarning(2)).toContain('while revenue grows');
    expect(capexWarning(0)).toContain('while revenue holds steady');
    expect(capexWarning(-2)).toBe(''); // a shrinking business needs fewer assets
  });
});

describe('LBO', () => {
  // All equity, no growth: 100 of EBITDA bought at 10x and sold at 14.4x after
  // two years returns 1.44 times the money, or 20% a year.
  const tie = { g: 0, margin: 0, tl: 0, notes: 0, fees: 0, minCash: 0, roll: 0, pool: 0, capex: 0, tax: 100, da: 0, hold: 2, exit: 14.4 };
  it('a deal at exactly 20% meets the hurdle', () => {
    const c = run('lbo-model', tie);
    expect(c.get('moic')).toBeCloseTo(1.44, 12);
    expect([c.headline.tone, c.verdict!.title]).toEqual(['good', 'Meets the usual 20% hurdle']);
  });
  it('the highest entry multiple earns 20%, however high it is', () => {
    const c = run('lbo-model', { g: 100, entry: 61 });
    expect(c.get('max')).toBeGreaterThan(61);
    expect(run('lbo-model', { g: 100, entry: c.get('max') }).get('irr')).toBeCloseTo(0.2, 6);
    // Debt of 100x EBITDA leaves no sponsor equity until the price is above it.
    const heavy = { tl: 100, tlRate: 0, g: 100, entry: 110 };
    expect(run('lbo-model', { ...heavy, entry: run('lbo-model', heavy).get('max') }).get('irr')).toBeCloseTo(0.2, 6);
  });
  it('has no coverage without interest', () => {
    const c = run('lbo-model', { tl: 0, notes: 0 });
    expect([c.get('cov'), c.metric('cov').tone, c.metric('cov').hint]).toEqual([null, undefined, 'There is no interest to cover']);
  });
  it('blames the cash shortfall, not debt that does not exist', () => {
    const text = run('lbo-model', { tl: 0, notes: 0, capex: 100 }).warnings!.join(' ');
    expect(text).toContain('Net debt, including the cash shortfall, exceeds enterprise value');
    expect(text).not.toMatch(/(^|\. )Debt exceeds/);
  });
  it('does not suggest more leverage where leverage lowers the return', () => {
    // The return is below the cost of the debt, so borrowing less raises it.
    const weak = { g: 0, margin: 0, exit: 9 };
    expect(run('lbo-model', { ...weak, tl: 2 }).get('irr')).toBeGreaterThan(run('lbo-model', weak).get('irr'));
    expect(run('lbo-model', weak).words).not.toContain('more leverage');
  });
});

describe('merger model', () => {
  it('no synergy closes the gap at a 100% tax rate', () => {
    const c = run('merger-model', { tax: 100, stock: 100 });
    expect(c.get('acc')).toBeLessThan(0);
    expect([c.get('be'), c.metric('be').hint]).toEqual([null, 'At a 100% tax rate, synergies add nothing']);
    // A P/E of 3.9 paid with shares on 20 needs no synergies.
    expect(run('merger-model', { tax: 100, stock: 100, tIncome: 2000 }).get('be')).toBe(0);
  });
  it('a target that earns nothing has a yield of zero, not a negative one', () => {
    expect(run('merger-model', { tIncome: 0 }).words).toContain('earnings yield acquired is 0% against');
    // -78 on a price of 40 × 1.3 × 150 = 7,800 is -1%.
    expect(run('merger-model', { tIncome: -78 }).words).toContain('earnings yield acquired is -1% against');
  });
  it('is neutral when EPS does not change', () => {
    // 39 new shares at 4.00 need 156, plus after-tax funding of 199.2 and
    // amortization of 112.5: 467.7.
    const c = run('merger-model', { syn: 0, tIncome: 467.7 });
    expect(c.get('eps')).toBeCloseTo(4, 12);
    expect([c.headline.tone, c.verdict!.tone, c.verdict!.title]).toEqual(['neutral', 'neutral', 'Neutral to earnings per share']);
    expect([c.get('be'), c.metric('be').hint]).toEqual([0, 'None needed']);
  });
  it('says what the yield comparison leaves out', () => {
    // 4.62% earned beats 4.50% paid, yet amortization makes the deal dilutive.
    const c = run('merger-model', { stock: 0, cash: 0, syn: 0, tIncome: 360 });
    expect(c.get('acc')).toBeLessThan(0);
    expect(c.words).toMatch(/^Dilutive\..*Before synergies, fees, and amortization/);
    expect(c.words).not.toContain('Accretion is not value');
  });
});

describe('comparable companies', () => {
  it('keeps every median inside its range when debt exceeds value', () => {
    const c = run('comparable-companies', { debt: 6000 });
    const peers = (c.charts![0] as RangeChart).bars.filter((b) => b.mid !== undefined);
    for (const b of peers) { expect(b.mid).toBeGreaterThanOrEqual(b.low); expect(b.mid).toBeLessThanOrEqual(b.high); }
    // Two methods give zero, so the average is a third of the P/E value.
    expect(peers.map((b) => b.mid! > 0)).toEqual([false, false, true]);
    expect(c.get('mid')).toBeCloseTo((c.get('p') * 190) / 100 / 3, 9);
  });
});

describe('three-statement model', () => {
  type Run = ReturnType<typeof run>;
  const row = (c: Run, table: number, label: string) => c.tables![table].rows.find((r) => r[0] === label)!.slice(1) as number[];
  // Cash left each year after investment, dividends, and debt repayments.
  const surplus = (c: Run) => ['Operating cash flow', 'Capital expenditure', 'Dividends', 'Debt repaid'].map((x) => row(c, 1, x)).reduce((a, b) => a.map((x, i) => x + b[i]));
  it('is self-funding every year only when it is', () => {
    const strong = run('three-statement-model', { capex: 3 });
    expect(Math.min(...surplus(strong))).toBeGreaterThan(0);
    expect(strong.words).toMatch(/^Self-funding\..*every year/);
    const usual = run('three-statement-model');
    expect(surplus(usual).filter((x) => x < 0)).toHaveLength(1);
    expect(usual.words).toMatch(/^Self-funding over five years\..*In 1 of them/);
  });
  it('credits cash in hand when that is what pays', () => {
    const c = run('three-statement-model', { cash: 5000, g: 35, capex: 12, payout: 0 });
    expect(c.get('peak')).toBe(0);
    expect(surplus(c).reduce((a, b) => a + b)).toBeLessThan(0);
    expect([c.verdict!.tone, c.verdict!.title]).toEqual(['neutral', 'Paid for partly from cash in hand']);
  });
  it('blames what consumes the cash', () => {
    const reason = (input: Record<string, unknown>) => { const c = run('three-statement-model', input); expect(c.get('peak')).toBeGreaterThan(0); return c.words; };
    expect(reason({ g: -8, opex: 60 })).toContain('Operations use cash instead of producing it');
    expect(reason({ g: 35, capex: 12, payout: 0 })).toContain('Capital spending takes more cash than operations produce');
    expect(reason({ repay: 300, cash: 50 })).toContain('dividends and debt repayments');
    // Nothing is spent beyond what operations earn: the target alone is unmet.
    const target = { capex: 0, repay: 0, payout: 0, g: 0, cash: 80, min: 1000 };
    expect(Math.min(...surplus(run('three-statement-model', target)))).toBeGreaterThan(0);
    expect(reason(target)).toContain('only to lift cash to the minimum');
    for (const input of [{ g: -8, opex: 60 }, { g: -8, opex: 45 }, target]) expect(reason(input)).not.toMatch(/growth/i);
  });
});

describe('IPO pricing', () => {
  it('has nothing to exercise or cover without a greenshoe', () => {
    for (const pop of [18, 0, -12]) expect(run('ipo-pricing', { shoe: 0, pop }).metric('shoe').hint).toBe('This deal has no greenshoe');
    const { words } = run('ipo-pricing', { shoe: 0, pop: -12 });
    expect(words).toContain('no greenshoe');
    expect(words).not.toMatch(/0-share|supports the stock/);
  });
  it.each([18, -12, 75, 200])('puts the deal on the curve at a %d%% first-day return', (pop) => {
    const c = run('ipo-pricing', { pop });
    const chart = c.charts![1] as LineChart;
    expect(chart.refs![0].value).toBeCloseTo(pop / 100, 12);
    // The curve, read at the deal's own return, is the metric beside it.
    const points = chart.series[0].points as [number, number][];
    expect(points[0][0]).toBeLessThanOrEqual(pop / 100);
    expect(points.at(-1)![0]).toBeGreaterThanOrEqual(pop / 100);
    const i = Math.min(points.length - 1, Math.max(1, points.findIndex(([x]) => x >= pop / 100)));
    const [[x0, y0], [x1, y1]] = [points[i - 1], points[i]];
    expect(y0 + ((y1 - y0) * (pop / 100 - x0)) / (x1 - x0)).toBeCloseTo(c.get('left'), 6);
  });
});
