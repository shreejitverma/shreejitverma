// Accuracy tests. Expected values come from outside this codebase: SciPy and
// statsmodels, IRS tables, published paper examples, or an identity that must
// hold. Nothing here was copied from the simulations' own output.

import { beforeAll, describe, expect, it } from 'vitest';
import reference from './simulations-reference.json';
import { MODULES } from '@/app/lib/simulations/registry';
import { parseSeries } from '@/app/lib/simulations/data';
import { defaultsOf, resolveValues } from '@/app/lib/simulations/fields';
import * as stats from '@/app/lib/simulations/math/stats';
import { addMonths, amortize, irr, irrAll, payment } from '@/app/lib/simulations/math/finance';
import { formatValue } from '@/app/lib/simulations/format';
import { bsm, deltaOf, greeks, impliedVol } from '@/app/lib/simulations/math/options';
import { ols } from '@/app/lib/simulations/math/linalg';
import { ordinaryTax } from '@/app/lib/simulations/us-tax';
import type { AnyDefinition, BarChart, BridgeChart, LineChart, Result, ScatterChart } from '@/app/lib/simulations/types';

const definitions = new Map<string, AnyDefinition>();
beforeAll(async () => {
  for (const load of Object.values(MODULES)) for (const d of await load()) definitions.set(d.slug, d);
});

function run(slug: string, input: Record<string, unknown> = {}): Result & { get: (id: string) => number } {
  const d = definitions.get(slug)!;
  const { values, errors } = resolveValues(d.inputs, input);
  expect(errors).toEqual({});
  const result = d.compute({ ...defaultsOf(d.inputs), ...values });
  return Object.assign(result, {
    get: (id: string) => {
      const metric = [result.headline, ...result.metrics].find((x) => x.id === id);
      if (typeof metric?.value !== 'number') throw new Error(`${slug}: metric ${id} is ${String(metric?.value)}`);
      return metric.value;
    },
  });
}
const near = (actual: number, expected: number, relative = 1e-6) => expect(Math.abs(actual - expected), `${actual} against ${expected}`).toBeLessThanOrEqual(Math.max(Math.abs(expected) * relative, 1e-12));

describe('maths core against SciPy and statsmodels', () => {
  it.each(reference.distributions as [string, number[], number][])('%s(%j)', (name, args, expected) => {
    near((stats as unknown as Record<string, (...a: number[]) => number>)[name](...args), expected, 1e-8);
  });
  it('the normal CDF keeps its precision where its two methods meet, at 7', () => {
    // 0.5 erfc(-x / sqrt(2)) from the C math library.
    const values: [number, number][] = [[-3, 0.0013498980316300957], [-6.5, 4.016000583859125e-11], [-6.999, 1.2889793090161134e-12], [-7, 1.2798125438858348e-12], [-7.001, 1.27070972204353e-12], [-10, 7.619853024160593e-24], [2.5, 0.9937903346742238]];
    for (const [x, expected] of values) { near(stats.normCdf(x), expected, 1e-15); expect(Math.abs(stats.normCdf(x) / expected - 1), String(x)).toBeLessThan(1e-8); }
    expect(stats.normCdf(0)).toBe(0.5);
    for (const side of [-1, 1]) {
      const around = Array.from({ length: 401 }, (_, i) => stats.normCdf(side * 7 + (i - 200) * 1e-3));
      expect(around.every((y, i) => i === 0 || y > around[i - 1]), `increasing at ${side * 7}`).toBe(true);
    }
    expect(Math.abs(stats.normCdf(-7 + 1e-12) / stats.normCdf(-7) - 1)).toBeLessThan(1e-8);
  });
  it('OLS matches statsmodels on badly scaled predictors', () => {
    const { y, x1, x2 } = reference.ols;
    const fit = ols(y, [x1, x2])!;
    [3.1417863813360727, 2.614957352192585e-7, -4.412440092356809].forEach((b, i) => near(fit.coefficients[i], b, 1e-8));
    [0.556905690578293, 7.392006870839333e-8, 0.4251205771785724].forEach((b, i) => near(fit.standardErrors[i], b, 1e-8));
    near(fit.pValues[1], 0.0011075588979411318, 1e-7);
    near(fit.rSquared, 0.7640853532571795); near(fit.adjustedRSquared, 0.7513332101900001); near(fit.fStat, 59.91819172917887); near(fit.durbinWatson, 1.740694858069977);
  });
  it('OLS refuses collinear predictors', () => {
    const { y, x1 } = reference.ols;
    expect(ols(y, [x1, x1.map((x) => 2 * x + 1)])).toBeNull();
  });
});

describe('time value of money', () => {
  it('payment matches numpy-financial', () => near(payment(405_000, 0.064 / 12, 360), 2533.2989325068575, 1e-12));
  it('IRR matches numpy-financial and finds every root', () => {
    near(irr([-500000, 90000, 130000, 160000, 170000, 160000, 120000])!, 0.1571876564650061, 1e-10);
    const roots = irrAll([-1000, 2300, -1320]); // exactly 10% and 20%
    expect(roots).toHaveLength(2);
    near(roots[0], 0.1, 1e-9); near(roots[1], 0.2, 1e-9);
    expect(irr([100, 100])).toBeNull();
  });
  it('XIRR matches an independent root', () => near(run('xirr').get('xirr'), 0.09811531789930196, 1e-9));
  it('refinancing at the same rate saves nothing, with or without extra principal', () => {
    for (const extra of [0, 500]) {
      const r = run('mortgage', { rate: 6.4, refi: 6.4, extra, cost: 7_500 });
      expect(r.get('refi')).toBe(0);
      expect(r.metrics.find((x) => x.id === 'rbe')!.value).toBeNull();
      near(r.get('rnet'), -7_500, 1e-9);
    }
  });
  it('a CD pays the penalty only when it is broken before maturity', () => {
    const cd = (out: number) => run('certificate-of-deposit', { amount: 20_000, rate: 4.2, comp: '365', t: 6, unit: 'months', penalty: 180, out });
    for (const out of [6, 9]) near(cd(out).get('early'), 20_000 * (1 + 0.042 / 365) ** 182.5, 1e-12);
    near(cd(5).get('early'), 20_000 * (1 + 0.042 / 365) ** ((365 * 5) / 12) - (20_000 * 0.042 * 180) / 365, 1e-12);
  });
  it('a deposit in another currency gets no US insurance warning', () => {
    expect(run('certificate-of-deposit', definitions.get('certificate-of-deposit')!.presets![0].values).warnings ?? []).toEqual([]);
  });
  it('retirement advice never suggests saving nothing', () => {
    const plan = run('retirement-income'); // funded at average returns, short in many histories
    expect(plan.get('extra')).toBe(0);
    expect(plan.verdict!.text).not.toMatch(/Saving 0\b/);
    expect(plan.verdict!.text).toContain(`${((1 - plan.get('ok')) * 100).toFixed(1)}%`);
    expect(run('retirement-income', { age: 50, saved: 60_000, add: 30_000 }).verdict!.text).toMatch(/^Saving [1-9]/);
  });
  it('a plan with nothing to pay for cannot run out', () => {
    const plan = run('retirement-income', { saved: 0, add: 0, spend: 28_000, other: 28_000 });
    expect(plan.get('ok')).toBe(1);
    expect(plan.metrics.find((x) => x.id === 'dry')!.value).toBe('Does not run out');
    expect(plan.verdict!.tone).toBe('good');
    expect(run('college-savings-529', { cost: 0, balance: 0, monthly: 0 }).get('cover')).toBe(1);
  });
  it('100,000 pays 10,000 a year for exactly ten years when nothing grows', () => {
    const flat = { age: 64, retire: 65, saved: 100_000, add: 0, spend: 10_000, other: 0, pre: 0, post: 0, vol: 0, inflation: 0, tax: 0 };
    const dry = (r: Result) => r.metrics.find((x) => x.id === 'dry')!.value;
    const enough = run('retirement-income', { ...flat, until: 75 });
    expect([enough.get('ok'), dry(enough)]).toEqual([1, 'Does not run out']);
    const short = run('retirement-income', { ...flat, until: 76 });
    expect([short.get('ok'), dry(short)]).toEqual([0, 'Age 75']);
    expect(short.verdict!.text).toMatch(/^Saving 10,000 more/);
  });
  it('a pause the old payment cannot recover from has no cost bar', () => {
    // At 2% a month over 120 months the payment covers the interest only while
    // 1.02^k is below 1 / (1 - 1.02^-120) = 1.102, which holds up to k = 4.
    const r = run('loan-deferment', { amount: 40_000, rate: 24, n: 120, paid: 0, pause: 3, mode: 'term', interest: 'compound' });
    const chart = r.charts![0] as BarChart;
    expect(chart.categories).toEqual(['1', '2', '3', '4']);
    expect(chart.series[0].values).toHaveLength(4);
    expect(Math.min(...chart.series[0].values)).toBeGreaterThan(0);
    expect(chart.note).toContain('5 months or more');
  });
  it('schedules repay exactly what was lent', () => {
    for (const extra of [0, 317]) {
      const rows = amortize(250_000, 0.055 / 12, 360, () => extra);
      near(rows.reduce((t, r) => t + r.principal + r.extra, 0), 250_000, 1e-10);
      expect(rows.at(-1)!.closing).toBe(0);
    }
  });
  it('clamps month ends', () => { expect(addMonths('2027-01-31', 1)).toBe('2027-02-28'); expect(addMonths('2028-01-31', 1)).toBe('2028-02-29'); expect(addMonths('2026-11-30', 3)).toBe('2027-02-28'); });
});

describe('options', () => {
  it('Black-Scholes and parity', () => {
    const o = bsm({ s: 100, k: 105, t: 0.25, r: 0.042, sigma: 0.25 });
    near(o.call, 3.3653421831306787, 1e-10); near(o.put, 7.268610102760093, 1e-10);
  });
  it('Greeks match finite differences', () => {
    const x = { s: 100, k: 105, t: 0.4, r: 0.03, sigma: 0.3, q: 0.02 };
    for (const type of ['call', 'put'] as const) {
      const g = greeks(x, type);
      const d = (key: 's' | 't' | 'r' | 'sigma', h: number) => (bsm({ ...x, [key]: x[key] + h })[type] - bsm({ ...x, [key]: x[key] - h })[type]) / (2 * h);
      near(g.delta, d('s', 1e-3), 1e-6); near(g.vega, d('sigma', 1e-5), 1e-6); near(g.rho, d('r', 1e-5), 1e-6); near(g.theta, -d('t', 1e-5), 1e-6);
      near(g.gamma, (bsm({ ...x, s: 100.05 })[type] - 2 * bsm(x)[type] + bsm({ ...x, s: 99.95 })[type]) / 0.0025, 1e-4);
    }
  });
  it('delta alone is the slope of the price', () => {
    for (const x of [{ s: 100, k: 105, t: 0.4, r: 0.03, sigma: 0.3, q: 0.02 }, { s: 80, k: 100, t: 0.02, r: 0.05, sigma: 0.25 }]) for (const type of ['call', 'put'] as const) {
      near(deltaOf(x, type), (bsm({ ...x, s: x.s + 1e-3 })[type] - bsm({ ...x, s: x.s - 1e-3 })[type]) / 2e-3, 1e-5);
    }
  });
  it('implied volatility inverts the price and rejects arbitrage', () => {
    const x = { s: 100, k: 90, t: 0.5, r: 0.04, q: 0.01 };
    near(impliedVol(bsm({ ...x, sigma: 0.37 }).put, x, 'put')!, 0.37, 1e-9);
    expect(impliedVol(0.0001, { ...x, k: 80 }, 'call')).toBeNull();
    expect(impliedVol(200, x, 'call')).toBeNull();
  });
  it('American values match an 8,000-step tree', () => {
    near(run('american-options', { type: 'put', s: 100, k: 100, t: 1, sigma: 25, r: 4.2, q: 0 }).get('am'), 8.243710161918544, 1e-4);
    near(run('american-options', { type: 'call', s: 110, k: 100, t: 1, sigma: 25, r: 4, q: 7 }).get('am'), 14.285659542597287, 1e-4);
  });
  it('an American call without dividends has no early-exercise premium', () => near(1 + run('american-options', { type: 'call', q: 0 }).get('prem'), 1, 1e-9));
  it('exotics agree with a 400,000-path NumPy run within sampling error', () => {
    const asian = run('exotic-options', { product: 'asian', type: 'call' });
    expect(Math.abs(asian.get('price') - 6.77386)).toBeLessThan(4 * Math.hypot(asian.get('se'), 0.0086));
    const barrier = run('exotic-options', { product: 'downout', type: 'call', barrier: 85 });
    expect(Math.abs(barrier.get('price') - 11.06303)).toBeLessThan(4 * Math.hypot(barrier.get('se'), 0.0069));
  });
  it('Vogt smile is flagged as arbitrage and the default is not', () => {
    expect(run('volatility-smile', { a: -0.041, b: 0.133, rho: 0.306, mu: 0.3586, eta: 0.4153, t: 1 }).verdict!.tone).toBe('bad');
    expect(run('volatility-smile').verdict!.tone).toBe('good');
  });
  it('strategies report the right extremes', () => {
    const cc = run('covered-call', { s: 100, k: 105, size: 100 });
    near(cc.get('max'), 500 + cc.get('prem')); near(cc.get('loss'), -10_000 + cc.get('prem')); near(cc.get('be0'), 100 - cc.get('prem') / 100);
    const pp = run('protective-put', { s: 100, k: 95, size: 100 });
    near(pp.get('loss'), -500 - pp.get('prem')); expect(pp.get('max')).toBe(Infinity); near(pp.get('be0'), 100 + pp.get('prem') / 100);
    const ss = run('straddle-strangle', { side: 'short', k: 90, k2: 110 });
    expect(ss.get('loss')).toBe(-Infinity); near(ss.get('max'), ss.get('prem')); near(ss.get('be0'), 90 - ss.get('prem') / 100); near(ss.get('be1'), 110 + ss.get('prem') / 100);
  });
  it('hedging at fair volatility earns about nothing', () => {
    const r = run('delta-hedging', { implied: 20, realized: 20, cost: 0, paths: 3000 });
    expect(Math.abs(r.get('mean'))).toBeLessThan((4 * r.get('sd')) / Math.sqrt(3000) + 0.01);
    near(r.get('sd'), r.get('rule'), 0.25);
  });
});

describe('rates and credit', () => {
  it('bond price, duration, and convexity', () => {
    const b = run('bond-valuation', { coupon: 4.5, y: 4.25, t: 10 });
    near(b.get('clean'), 1020.194865430149, 1e-10); near(b.get('mod'), 8.013048207918937, 1e-6); near(b.get('conv'), 76.66353769118055, 1e-4);
    near(run('bond-valuation', { mode: 'yield', clean: 1020.194865430149, coupon: 4.5, t: 10 }).get('ytm'), 0.0425, 1e-9);
  });
  it('a par bond between coupons trades close to par, clean', () => near(run('bond-valuation', { coupon: 4, y: 4, t: 9.75 }).get('clean'), 1000, 2e-4));
  it('a flat par curve bootstraps to flat zeros', () => {
    const c = run('yield-curve-bootstrap', { par: [{ t: 0.5, rate: 4 }, { t: 30, rate: 4 }] });
    near(c.get('z'), 0.04, 1e-10); near(c.get('df'), 1.02 ** -60, 1e-10); near(c.get('fwd'), 0.04, 1e-10);
  });
  it('2s10s and 5y5y need a curve that reaches both maturities', () => {
    const value = (r: Result, id: string) => r.metrics.find((x) => x.id === id)!.value;
    const curve = (...points: [number, number][]) => run('yield-curve-bootstrap', { par: points.map(([t, rate]) => ({ t, rate })) });
    near(curve([2, 3.7], [10, 4.2]).get('slope'), 50, 1e-9); // 4.20% less 3.70%
    const short = curve([0.5, 3.95], [2, 3.7], [5, 3.85]);
    expect([value(short, 'slope'), value(short, 'fwd')]).toEqual([null, null]);
    const late = curve([7, 4], [30, 4.8]);
    expect([value(late, 'slope'), value(late, 'fwd')]).toEqual([null, null]);
  });
  it('a swap struck at the par rate is worth zero, and pay mirrors receive', () => {
    const par = run('interest-rate-swap').get('par');
    expect(Math.abs(run('interest-rate-swap', { fixed: par * 100 }).get('npv'))).toBeLessThan(1);
    near(run('interest-rate-swap', { side: 'pay' }).get('npv'), -run('interest-rate-swap', { side: 'receive' }).get('npv'));
  });
  it('swaption matches SciPy, and payer minus receiver is the forward swap', () => {
    near(run('caps-floors-swaptions').get('price'), 143773.7051259358, 1e-9);
    const at = { forward: 3.9, strike: 4.2 };
    const [pay, rec] = ['payer', 'receiver'].map((product) => run('caps-floors-swaptions', { ...at, product }));
    near(pay.get('price') - rec.get('price'), 1e7 * pay.get('annuity') * -0.003, 1e-8);
  });
  it('Vasicek and CIR zero rates match an integral and a Riccati ODE', () => {
    near(run('short-rate-models', { model: 'vasicek', sigma: 0.011, paths: 50 }).get('z10'), 0.036225542837834426, 1e-9);
    near(run('short-rate-models', { model: 'cir', sigma: 0.055, paths: 50 }).get('z10'), 0.03625612247213715, 1e-8);
  });
  it('covered parity leaves no arbitrage at the fair forward', () => {
    const f = run('interest-rate-parity').get('f');
    near(f, (1.085 * 1.043) / 1.024, 1e-12);
    expect(run('interest-rate-parity', { market: f }).get('profit')).toBeLessThan(1e-3);
  });
  it('currency futures show the gap that the verdict is about', () => {
    const euro = run('forward-futures-pricing', definitions.get('forward-futures-pricing')!.presets!.find((x) => x.name === 'Euro FX')!.values);
    // 1.085 e^((4.2% - 2.4%) / 2) = 1.0948091, against a quote of 1.0951.
    expect(formatValue(euro.headline.value, euro.headline.format)).toBe('1.09481');
    const gap = euro.metrics.find((x) => x.id === 'gap')!;
    expect(formatValue(gap.value, gap.format)).toMatch(/^0\.00029/);
    expect(euro.metrics.find((x) => x.id === 'arb')!.format).toBe('money');
    expect(run('forward-futures-pricing').headline.format).toBe('money');
  });
  it('T-bill quote of 95.80 for 91 days', () => {
    const q = run('quoted-price-yields', { quote: 95.8, days: 91, face: 100 });
    near(q.get('price'), 98.93833333333333, 1e-12); near(q.get('bdy'), 0.042, 1e-12); near(q.get('mmy'), 0.042 / 0.9893833333333333, 1e-12);
  });
  it('every yield converter undoes the others', () => {
    const start = run('holding-period-yield', { rate: 1.1, t: 91 });
    for (const [slug, id] of [['effective-annual-yield', 'eay'], ['bank-discount-yield', 'bdy'], ['bond-equivalent-yield', 'bey'], ['money-market-yield', 'mmy']]) near(run(slug, { rate: start.get(id) * 100, t: 91 }).get('hpy'), 0.011, 1e-10);
  });
  it('CDS: spread equals coupon means no upfront; intensity is near the credit triangle', () => {
    const c = run('credit-default-swap', { spread: 100, coupon: '100' });
    expect(Math.abs(c.get('up'))).toBeLessThan(1);
    near(c.get('hazard'), c.get('triangle'), 0.01);
  });
  it('Merton solves the same system as SciPy', () => { const c = run('merton-credit-model'); near(c.get('V'), 9763.86038326873, 1e-8); near(c.get('sV'), 0.18465054037782608, 1e-7); });
  it('100 PSA on a new 30-year pool peaks at 6% CPR, and 0 PSA is a plain mortgage', () => {
    near(run('mortgage-prepayment-psa', { psa: 100 }).get('peak'), 0.06, 1e-12);
    near(1 + run('mortgage-prepayment-psa', { psa: 0 }).get('pre'), 1, 1e-12);
    near(run('mortgage-prepayment-psa', { psa: 200, fee: 0, wac: 6, y: 6 }).get('px'), 100, 1e-10); // par at its own coupon, any speed
  });
  it('a tranche with no size has no return, no loss point, and no line', () => {
    const lines = (r: Result) => (r.charts![0] as LineChart).series.map((s) => s.name);
    const value = (r: Result, id: string) => r.metrics.find((x) => x.id === id)!.value;
    const noMezz = run('securitization-waterfall', { mezz: 0, dr: 0 });
    expect([value(noMezz, 'm'), value(noMezz, 'bm')]).toEqual([null, null]);
    expect(lines(noMezz)).toEqual(['Senior', 'Equity']);
    near(noMezz.get('s'), 0.06, 1e-8);
    const noSenior = run('securitization-waterfall', { senior: 0, dr: 0 });
    expect([value(noSenior, 's'), value(noSenior, 'bs'), value(noSenior, 'sub')]).toEqual([null, null, null]);
    expect(lines(noSenior)).toEqual(['Mezzanine', 'Equity']);
    near(noSenior.get('m'), 0.095, 1e-8);
  });
  it('waterfall pays coupons with no defaults and conserves cash', () => {
    const w = run('securitization-waterfall', { dr: 0 });
    near(w.get('s'), 0.06, 1e-8); near(w.get('m'), 0.095, 1e-8);
    const stressed = run('securitization-waterfall', { dr: 9 }).tables![0].rows as number[][];
    const paid = stressed.reduce((t, r) => t + r[5] + r[6] + r[7], 0);
    const [loans, recoveries, interest] = [stressed.at(-1)![1], ...[4, 3].map((c) => stressed.reduce((t, r) => t + r[c], 0))];
    const reserveInterest = stressed.slice(0, -1).reduce((t, r) => t + r[8] * 0.04, 0);
    near(paid, loans + recoveries + interest + reserveInterest, 1e-9);
  });
});

describe('portfolio and trading', () => {
  it('efficient frontier matches an SLSQP optimizer', () => {
    const f = run('efficient-frontier');
    near(f.get('sharpe'), 0.22808751349071, 1e-7); near(f.get('mv'), 0.0536508668693788, 1e-7);
    [0.4423410359767539, 0.24839667554401154, 0.3092622884792346, 0].forEach((w, i) => expect(Math.abs((f.tables![0].rows[i][1] as number) - w)).toBeLessThan(1e-4));
  });
  it('equal expected returns leave only risk to minimize, all along the frontier', () => {
    // Uncorrelated minimum-variance weights are proportional to 1 / variance.
    const mix = (vols: number[]) => { const each = vols.map((vol) => 1 / vol ** 2); const total = each.reduce((a, b) => a + b, 0); return each.map((x) => x / total); };
    const frontier = (assets: [number, number][]) => {
      const r = run('efficient-frontier', { assets: assets.map(([mu, vol], i) => ({ name: `A${i + 1}`, mu, vol })), corr: [{ a: 1, b: 2, rho: 0 }] });
      const weights = r.charts![1] as BarChart;
      const [line] = (r.charts![0] as ScatterChart).lines!;
      return { points: line.points as [number, number][], at: (k: number) => weights.series.map((s) => s.values.at(k)!) };
    };
    const same = frontier([[7, 16], [7, 18], [7, 15]]);
    expect(same.points).toHaveLength(1);
    near(same.points[0][0], 1 / Math.sqrt(1 / 0.16 ** 2 + 1 / 0.18 ** 2 + 1 / 0.15 ** 2), 1e-9);
    mix([16, 18, 15]).forEach((w, i) => near(same.at(0)[i], w, 1e-9));
    // Two assets tie for the highest return: the top of the frontier mixes them.
    const tied = frontier([[8, 16], [4, 5], [8, 12]]);
    expect(tied.points).toHaveLength(41);
    const [a, c] = mix([16, 12]);
    [a, 0, c].forEach((w, i) => expect(Math.abs(tied.at(-1)[i] - w)).toBeLessThan(1e-9));
    near(tied.points.at(-1)![0], 1 / Math.sqrt(1 / 0.16 ** 2 + 1 / 0.12 ** 2), 1e-9);
  });
  it('Black-Litterman with no views returns the market portfolio', () => {
    const b = run('black-litterman', { views: [] });
    for (const row of b.tables![0].rows) near(row[4] as number, row[3] as number, 1e-9);
    expect(b.get('te')).toBeLessThan(1e-7);
  });
  it('Almgren-Chriss reproduces the paper’s example (κ about 0.61 a day)', () => {
    const e = run('optimal-execution', { qty: 1e6, price: 50, adv: 5e6, vol: (0.95 / 50) * Math.sqrt(252) * 100, spread: 25, days: 5, n: 5, lambda: 1 });
    near(1 / e.get('half'), 0.6070761632470627, 1e-9);
  });
  it('Avellaneda-Stoikov spread matches the closed form', () => near(run('market-making', { paths: 50 }).get('spread'), 0.1 * 4 + 20 * Math.log(1 + 0.1 / 1.5), 1e-12));
  it('pairs trading re-arms once the spread crosses back after a stop, even with exit at 0', () => {
    // In training the spread cycles +1, +1, -1, -1 around a hedge ratio of
    // exactly 1, so its mean is 0. Then: enter at 3, stop at 5, stay out at 3,
    // cross zero, and enter at 3 again. That is two trades.
    const wave = [1, 1, -1, -1];
    const later = [0, 3, 5, 3, -0.5, 3, -0.5];
    const lines = Array.from({ length: 100 }, (_, i) => {
      const b = 4 + (i % 2 ? -0.01 : 0.01);
      const spread = 0.01 * (i < 40 ? wave[i % 4] : (later[i - 40] ?? 0));
      return `d${i},${Math.exp(b + spread)},${Math.exp(b)}`;
    });
    const r = run('pairs-trading', { csv: ['date,A,B', ...lines].join('\n'), train: 40, entry: 2, exit: 0, stop: 4 });
    near(r.get('beta'), 1, 1e-9);
    expect(r.get('trades')).toBe(2);
  });
  it('Kelly: a 60% even-money coin says 20%; half Kelly keeps about 75% of growth', () => {
    near(run('kelly-criterion', { mode: 'bet', prob: 60, odds: 1 }).get('full'), 0.2, 1e-12);
    near(run('kelly-criterion', { mode: 'invest', mu: 5, sigma: 16, fraction: 50 }).get('share'), 0.75, 1e-12);
  });
  it('GARCH recovers persistence in simulated data', () => { const g = run('garch-volatility', { model: 'gjr' }); expect(g.get('per')).toBeGreaterThan(0.9); expect(g.get('per')).toBeLessThan(1); expect(g.get('lr')).toBeLessThan(0.001); });
  it('sample betas land near the betas that generated the data', () => {
    [[2, 1.55], [3, 1.15], [4, 0.62], [5, 0.38]].forEach(([asset, beta]) => { const b = run('beta-capm', { asset }); expect(b.get('blo') - 0.1).toBeLessThan(beta); expect(b.get('bhi') + 0.1).toBeGreaterThan(beta); });
  });
  it('expected shortfall is at least VaR at the same level', () => { const r = run('var-expected-shortfall', { varLevel: 97.5, esLevel: 97.5 }); expect(r.get('es1')).toBeGreaterThanOrEqual(r.get('var1')); });
  it('Monte Carlo mean matches theory', () => near(run('monte-carlo-simulation', { mu: 8, sigma: 20, t: 1, paths: 20000 }).get('mean'), 108, 0.01));
  it('jumps change the tail, not the mean', () => near(run('monte-carlo-simulation', { mu: 8, t: 1, jumps: 2, size: -10, paths: 20000 }).get('mean'), 108, 0.015));
});

describe('banking and corporate finance', () => {
  const bridgeTies = (result: Result) => {
    for (const chart of (result.charts ?? []).filter((c): c is BridgeChart => c.type === 'bridge')) {
      let total = 0;
      for (const s of chart.steps) { if (s.total) { if (total !== 0) near(total, s.value, 1e-6); total = s.value; } else total += s.value; }
    }
  };
  it.each(['wacc', 'dcf-valuation', 'lbo-model', 'merger-model', 'net-cash-flow', 'economic-value-added', 'raroc', 'altman-z-score', 'dupont-analysis', 'hedge-fund-fees', 'stock-profit-loss'])('%s: bridge steps add up to their totals', (slug) => {
    for (const preset of [{ values: {} }, ...(definitions.get(slug)!.presets ?? [])]) bridgeTies(run(slug, preset.values));
  });
  it('DCF: no growth, no reinvestment is a perpetuity', () => {
    const v = run('dcf-valuation', { revenue: 1000, g1: 0, gN: 0, m1: 20, mN: 20, da: 0, capex: 0, nwc: 0, sbc: 0, tax: 25, wacc: 10, g: 0, mid: false, debt: 0, shares: 100 });
    near(v.get('ev'), 1500, 1e-10); near(v.get('share'), 15, 1e-10);
  });
  it('DCF: the implied exit multiple gives back the same value and growth', () => {
    for (const mid of [true, false]) {
      const growth = run('dcf-valuation', { tv: 'growth', g: 2.5, mid });
      const multiple = run('dcf-valuation', { tv: 'multiple', exit: growth.get('im'), mid });
      near(multiple.get('ev'), growth.get('ev'), 1e-10); near(multiple.get('ig'), 0.025, 1e-9);
    }
  });
  it('IPO: a flat open is neither a pop nor a broken deal', () => {
    expect([12, 0, -12].map((pop) => run('ipo-pricing', { pop }).verdict!.tone)).toEqual(['warn', 'neutral', 'bad']);
    expect(run('ipo-pricing', { pop: 0 }).get('left')).toBe(0);
    expect(run('ipo-pricing', { pop: 12, spread: 0 }).verdict!.text).not.toContain('fees');
    expect(() => run('ipo-pricing', { existing: 4, secondary: 5 })).toThrow(/more shares than exist/);
  });
  it('LBO: with no debt, fees, or growth, IRR is the cash yield plus nothing', () => {
    const v = run('lbo-model', { ebitda: 100, revenue: 500, entry: 10, exit: 10, tl: 0, notes: 0, fees: 0, minCash: 0, roll: 0, g: 0, margin: 0, da: 0, capex: 0, nwc: 0, tax: 0, pool: 0, hold: 5 });
    near(v.get('moic'), 1.5, 1e-10); near(v.get('irr'), 1.5 ** 0.2 - 1, 1e-10);
  });
  it('LBO: the 163(j) cap can only raise cash tax', () => expect(run('lbo-model', { tl: 5, notes: 3, cap: true }).get('irr')).toBeLessThan(run('lbo-model', { tl: 5, notes: 3, cap: false }).get('irr')));
  it('merger: all-stock at equal P/E without a premium is neutral', () => {
    const v = run('merger-model', { aPrice: 80, aShares: 500, aIncome: 2000, tPrice: 40, tShares: 150, tIncome: 300, premium: 0, stock: 100, cash: 0, fees: 0, syn: 0, intang: 0 });
    expect(Math.abs(v.get('acc'))).toBeLessThan(1e-12);
  });
  it('merger: break-even synergies give exactly zero accretion', () => {
    const syn = run('merger-model', { tIncome: 110, premium: 45 }).get('be');
    expect(syn).toBeGreaterThan(0);
    expect(Math.abs(run('merger-model', { tIncome: 110, premium: 45, syn }).get('acc'))).toBeLessThan(1e-10);
  });
  it('three statements balance in every preset', () => {
    for (const preset of [{ values: {} }, ...definitions.get('three-statement-model')!.presets!]) for (const c of (run('three-statement-model', preset.values).tables![2].rows.at(-1) as (string | number)[]).slice(1)) expect(Math.abs(c as number)).toBeLessThan(1e-6);
  });
  it('cap table: ownership and payouts add up at any exit', () => {
    for (const exit of [5e6, 40e6, 90e6, 500e6]) for (const participating of [false, true]) {
      const c = run('cap-table', { exit, participating });
      near((c.tables![1].rows as (number | string)[][]).reduce((t, r) => t + (r[1] as number), 0), exit, 1e-9);
    }
    near(run('cap-table').tables![0].rows[0][5] as number, 2.5 / 11.5, 1e-12);
  });
  it('WACC with no debt is the unlevered cost of equity', () => { const w = run('wacc', { leverage: 0 }); near(w.get('wacc'), w.get('ke'), 1e-12); near(w.get('beta'), w.get('asset'), 1e-12); });
  it('Gordon: 2.00 growing at 4%, required 9%, is 41.60; implied growth inverts it', () => { near(run('gordon-growth-model').get('value'), 41.6, 1e-12); near(run('gordon-growth-model', { price: 41.6 }).get('ig'), 0.04, 1e-12); });
  it('a ratio to a loss is undefined, never better', () => {
    const value = (r: Result, id: string) => r.metrics.find((x) => x.id === id)!.value;
    const income = [['Revenue', 187_543, 207_444], ['Cost of goods sold', 136_000, 190_000], ['Operating expenses', 21_932, 30_000], ['Depreciation', 9_000, 9_800], ['Interest', 3_100, 3_000], ['Tax', 6_600, 0]].map(([label, y2, y3]) => ({ label, y2, y3 }));
    const ratios = run('ratio-analysis', { income }); // EBITDA is 207,444 - 220,000 + 9,800 = -2,756
    const solvency = ratios.tables!.find((t) => t.title === 'Solvency')!.rows;
    for (const label of ['Net debt / EBITDA', 'Debt / EBITDA']) expect(solvency.find((row) => row[0] === label)!.slice(2)).toEqual(['-', '-']);
    // Operating margin fell from 15.8% to -6.1%.
    expect(ratios.tables!.find((t) => t.title === 'Profitability')!.rows.find((row) => row[0] === 'Operating margin')![3]).toBe('Worsened');
    const lbo = run('lbo-model', { margin: -6 }); // the margin falls from 20% to -10%
    expect(value(lbo, 'levN')).toBeNull();
    expect(lbo.tables!.at(-1)!.rows.at(-1)![9]).toBeNull();
    expect(value(run('dcf-valuation', { mN: -5 }), 'im')).toBeNull();
    expect(value(run('dcf-valuation', { m1: -5 }), 'ltm')).toBeNull();
    expect(value(run('three-statement-model', { gross: -50 }), 'roe')).toBeNull();
  });
  it('EVA calls a loss a loss', () => {
    const loss = run('economic-value-added', { ebit: -100, tax: 25, capital: 2_400, wacc: 9 });
    near(loss.get('nopat'), -75, 1e-12); near(loss.get('eva'), -75 - 216, 1e-12);
    expect(loss.verdict!.text).toBe('The business reports a loss of 75 after tax, when it needs a profit of 216 to satisfy its investors.');
    expect(run('economic-value-added', { ebit: 220, capital: 2_400, wacc: 9 }).verdict!.text).toContain('a profit of 165');
  });
  it('growth that reaches the required return has no value, never a huge or negative one', () => {
    const sens = (g: number) => run('gordon-growth-model', { d0: 2, ke: 9, g }).metrics.find((x) => x.id === 'sens')!.value;
    for (const g of [8.75, 8.8, 8.95]) expect(sens(g)).toBeNull();
    near(sens(8.5) as number, (2 * 1.0875 / 0.0025) / (2 * 1.085 / 0.005) - 1, 1e-9);
    // The grid steps both rates by half a point, so some cells land on k = g.
    const cell = (slug: string, input: object, row: number, column: number) => run(slug, { ...input }).tables![0].rows[row][column];
    expect(cell('dividend-discount-model', { ke: 2.5, terminal: 1.5 }, 1, 4)).toBeNull(); // 2% and 2%
    expect(cell('dcf-valuation', { wacc: 5, g: 4.5 }, 2, 4)).toBeNull(); // 5% and 5%
    // 45% retained at 15% is exactly the 6.75% cost of equity.
    expect(run('pvgo', { ke: 6.75, roe: 15, payout: 55 }).metrics.find((x) => x.id === 'model')!.value).toBeNull();
  });
  it('a 100% tax rate is explained, not computed', () => {
    for (const slug of ['modigliani-miller', 'raroc']) expect(() => run(slug, { tax: 100 })).toThrow(/100% tax rate/);
  });
  it('MM with taxes: value rises by T × D', () => { const x = run('modigliani-miller', { theory: 'tax', tax: 21, debt: 300 }); near(x.get('vl') - x.get('vu'), 63, 1e-9); });
  it('EVA discounted equals DCF value over capital', () => near(run('economic-value-added', { years: 1 }).get('mva'), run('economic-value-added').get('eva') / 1.09, 1e-12));
  it('EPS: the split leaves income alone and doubles shares', () => {
    const plain = { prefDiv: 0, options: 0, debt: 0, debtShares: 0, prefShares: 0 };
    near(run('earnings-per-share', { ...plain, events: [{ type: 'split', month: 6, qty: 2 }] }).get('basic'), 150 / 80, 1e-12);
    near(run('earnings-per-share', { ...plain, events: [{ type: 'issue', month: 6, qty: 4_000_000 }] }).get('basic'), 150 / 42, 1e-12);
  });
  it('inventory: every method accounts for the goods available', () => { for (const r of run('inventory-valuation').tables![0].rows as (string | number)[][]) near((r[1] as number) + (r[2] as number), 1500 * 36 + 950 * 37.5 + 1400 * 38 + 1700 * 40.5 + 1150 * 42, 1e-12); });
  it('MACRS tables and every book method recover the cost', () => {
    for (const cls of ['3', '5', '7', '15']) near(run('depreciation', { method: 'macrs', cls }).get('total'), 250_000, 1e-9);
    for (const method of ['sl', 'ddb', 'syd', 'uop']) near(run('depreciation', { method }).get('total'), 225_000, 1e-9);
  });
  it('MACRS ignores salvage, and is compared with book methods only when they are defined', () => {
    for (const salvage of [20_000, 25_000]) {
      const r = run('depreciation', { method: 'macrs', cls: '7', cost: 20_000, salvage });
      near(r.get('first'), 2_858, 1e-12); // 14.29% in IRS Publication 946, table A-1
      near(r.get('total'), 20_000, 1e-9);
      expect(r.metrics.find((x) => x.id === 'vs')!.value).toBeNull();
      expect((r.charts![0] as LineChart).series.map((s) => s.name)).toEqual(['MACRS 7-year']);
    }
    expect((run('depreciation', { method: 'macrs', cls: '7' }).charts![0] as LineChart).series).toHaveLength(4);
  });
  it('HHI uses the 2023 thresholds', () => { const h = run('market-concentration-hhi', { firms: [32, 27, 23, 18].map((share, i) => ({ name: String(i), share })), a: 3, b: 4 }); expect(h.get('pre')).toBe(2606); expect(h.get('delta')).toBe(828); expect(h.verdict!.tone).toBe('bad'); });
});

describe('US and Indian rules', () => {
  // Cumulative tax at each threshold as printed in Rev. Proc. 2026-35.
  it.each([
    ['single', [[12_800, 1_280], [52_025, 5_987], [109_125, 18_549], [208_325, 42_357], [264_550, 60_349], [661_375, 199_237.75]]],
    ['joint', [[25_600, 2_560], [104_050, 11_974], [218_250, 37_098], [416_650, 84_714], [529_100, 120_698], [793_650, 213_290.5]]],
    ['head', [[18_250, 1_825], [69_650, 7_993], [109_100, 16_672], [208_300, 40_480], [264_550, 58_480], [661_350, 197_360]]],
  ] as const)('2027 brackets, %s, match the IRS table', (filing, table) => {
    for (const [income, tax] of table) near(ordinaryTax(income, '2027', filing).tax, tax, 1e-10);
  });
  it('Social Security stops at the wage base; Medicare surtax starts at 200,000', () => {
    const t = run('us-income-tax', { year: '2027', wages: 300_000, other: 0, gains: 0, pretax: 0, cafeteria: 0 });
    near(t.get('fica'), 11_922.6 + 4_350 + 900, 1e-10);
  });
  it('gains stacked in the 0% band are untaxed', () => { const t = run('us-income-tax', { year: '2027', wages: 0, other: 0, gains: 60_000, pretax: 0, cafeteria: 0, state: 0 }); expect(t.get('fed')).toBe(0); });
  it('401(k) contributions stop at the IRS limit', () => { near(run('us-401k', { year: '2027', salary: 400_000, pctOwn: 20 }).get('mine'), 25_500, 1e-12); near(run('us-401k', { year: '2027', salary: 400_000, pctOwn: 20, age: 61 }).get('mine'), 37_250, 1e-12); });
  it('401(k) match counts pay only up to the section 401(a)(17) limit', () => {
    const plan = { salary: 400_000, match: 50, upTo: 6 };
    near(run('us-401k', { ...plan, year: '2026' }).get('match'), 10_800, 1e-12); // 50% of 6% of 360,000
    near(run('us-401k', { ...plan, year: '2027' }).get('match'), 11_250, 1e-12); // 50% of 6% of 375,000
    near(run('us-401k', { ...plan, year: '2026', pctOwn: 3 }).get('missed'), 4_800, 1e-12); // 10,800 less 50% of 12,000
    expect(run('us-401k', { ...plan, year: '2026', pctOwn: 5.4 }).get('missed')).toBe(0); // 21,600 is 6% of 360,000
  });
  it('Roth and traditional tie when nothing separates them', () => {
    const r = run('roth-vs-traditional', { now: 22, later: 22, drag: 0, cg: 0 });
    expect(r.get('diff')).toBeLessThan(1e-6 * r.get('roth'));
  });
  it('SSY: ₹50,000 a year from age 0 at 8.2% matures near ₹23.94 lakh', () => near(run('sukanya-samriddhi-yojana', { deposit: 50_000, rate: 8.2 }).get('mat'), 50_000 * ((1.082 ** 15 - 1) / 0.082) * 1.082 * 1.082 ** 6, 1e-10));
  it('EPF: pension contributions stop at 58, and the whole employer share goes to EPF', () => {
    const rows = run('employees-provident-fund', { wage: 60_000, raise: 0, age: 56, retire: 60 }).tables![0].rows as number[][];
    [24_990, 24_990, 0, 0].forEach((pension, i) => { near(rows[i][4] + 1, pension + 1, 1e-12); near(rows[i][3], 60_000 * 0.12 * 12 - pension, 1e-12); });
  });
  it('EPF: the pension takes 8.33% of the capped wage', () => { const rows = run('employees-provident-fund', { wage: 60_000 }).tables![0].rows as number[][]; near(rows[0][4], 25_000 * 0.0833 * 12, 1e-12); near(rows[0][3] + rows[0][4], 60_000 * 0.12 * 12, 1e-12); });
  it('TDS: crossing the yearly limit catches earlier payments; goods tax only the excess', () => {
    expect(run('tds-india', { kind: 'contractor', amount: 28_000, earlier: 60_000 }).get('tds')).toBe(0);
    expect(run('tds-india', { kind: 'contractor', amount: 28_000, earlier: 80_000 }).get('tds')).toBe(1080);
    expect(run('tds-india', { kind: 'goods', amount: 60e5 }).get('tds')).toBe(1000);
    expect(run('tds-india', { kind: 'professional', amount: 80_000, pan: false }).get('rate')).toBe(0.2);
  });
  it('TDS: a contractor bill that may be taxed already is not stated as certain', () => {
    // 60,000 is over the 30,000 single-bill limit, so its 600 was deducted when
    // it was paid. At 1% of 110,000 only 500 of the 1,100 is still due.
    expect(run('tds-india', { kind: 'contractor', amount: 60_000 }).get('tds')).toBe(600);
    const second = run('tds-india', { kind: 'contractor', amount: 50_000, earlier: 60_000 });
    expect(second.warnings!.join(' ')).toMatch(/Subtract any tax you already deducted on an earlier bill above 30,000/);
    expect(second.verdict!.text).toContain('assumes that none of them was');
    // No earlier bill can be over 30,000 when they add up to 25,000, and
    // professional fees have no single-bill limit.
    for (const sure of [{ kind: 'contractor', amount: 90_000, earlier: 25_000 }, { kind: 'professional', amount: 40_000, earlier: 45_000 }]) {
      const r = run('tds-india', sure);
      expect(r.get('base')).toBe(sure.amount + sure.earlier);
      expect(r.warnings).toEqual([]);
      expect(r.verdict!.text).toContain('due now as well');
    }
  });
  it('TDS: a limit reserved for some payees does not cover the rest', () => {
    const tds = (input: Record<string, unknown>) => run('tds-india', input);
    const limit = (input: Record<string, unknown>) => tds(input).metrics.find((x) => x.id === 'limit')!.value;
    // Old section 194-O: 0.1%, or 5% without PAN. The 5 lakh limit is for an
    // individual or HUF who gave a PAN.
    const sale = { kind: 'ecommerce', amount: 400_000 };
    expect(tds(sale).get('tds')).toBe(0);
    expect(tds(sale).get('left')).toBe(100_000);
    expect(limit(sale)).toBe(500_000);
    for (const payee of ['company', 'other']) {
      expect(tds({ ...sale, payee }).get('tds')).toBe(400);
      expect(tds({ ...sale, payee }).get('left')).toBe(0);
      expect(limit({ ...sale, payee })).toBe('None');
    }
    expect(tds({ ...sale, pan: false }).get('tds')).toBe(20_000);
    // Old sections 194 and 193: 10%, with a 10,000 limit for individuals.
    for (const kind of ['dividend', 'securities']) {
      expect(tds({ kind, amount: 8_000 }).get('tds')).toBe(0);
      expect(tds({ kind, amount: 8_000, payee: 'company' }).get('tds')).toBe(800);
      // The earlier payment was taxed when it was made.
      expect(tds({ kind, amount: 8_000, earlier: 5_000, payee: 'company' }).get('tds')).toBe(800);
    }
  });
  it('margin at the closing price is equity over the current position, long or short', () => {
    near(run('margin-trading', { price: 80, initial: 50, qty: 500, close: 100 }).get('now'), 30_000 / 50_000, 1e-12);
    near(run('margin-trading', { side: 'short', price: 80, initial: 50, maint: 30, qty: 500, close: 100 }).get('now'), 10_000 / 50_000, 1e-12);
  });
  it('margin call prices follow the textbook formula', () => { near(run('margin-trading', { price: 80, initial: 50, maint: 25 }).get('call'), 80 * 0.5 / 0.75, 1e-12); near(run('margin-trading', { side: 'short', price: 80, initial: 50, maint: 30 }).get('call'), 120 / 1.3, 1e-12); });
});

describe('statistics', () => {
  it('two proportions warn when a group expects fewer than 10 events', () => {
    const warned = (p1: number, p2: number, size: number) => (run('z-test', { mode: 'prop2', p1, n1: size, p2, n2: size }).warnings ?? []).length > 0;
    expect(warned(2, 10, 50)).toBe(true); // 6% pooled of 50 is 3
    expect(warned(98, 90, 50)).toBe(true); // 3 expected failures
    expect(warned(8, 12, 100)).toBe(false); // 10% pooled of 100 is exactly 10
    expect(warned(11.8, 10.9, 12_000)).toBe(false);
  });
  it('Welch and Student agree when groups match', () => { const base = { x1: 5, s1: 2, n1: 20, x2: 4, s2: 2, n2: 20 }; near(run('t-test', { mode: 'welch', ...base }).get('t'), run('t-test', { mode: 'pooled', ...base }).get('t'), 1e-12); near(run('t-test', { mode: 'welch', ...base }).get('df'), 38, 1e-12); });
  it('squared t equals the two-group ANOVA F', () => { const t = run('t-test', { mode: 'pooled', x1: 5, s1: 2, n1: 20, x2: 4, s2: 3, n2: 25 }).get('t'); near(run('f-test', { mode: 'anova', groups: [{ label: 'a', mean: 5, sd: 2, size: 20 }, { label: 'b', mean: 4, sd: 3, size: 25 }] }).get('f'), t * t, 1e-10); });
  it('squared two-proportion z equals the 2×2 chi-square', () => { const z = run('z-test', { mode: 'prop2', p1: 30, n1: 200, p2: 20, n2: 200 }).get('z'); near(run('chi-square-test', { mode: 'independence', counts: [{ label: 'y', a: 60, b: 40 }, { label: 'n', a: 140, b: 160 }] }).get('chi2'), z * z, 1e-10); });
});

describe('pasted data', () => {
  const rows = Array.from({ length: 12 }, (_, i) => `2026-01-${String(i + 1).padStart(2, '0')},${100 + i},"${50 - i}"`).join('\n');
  it('reads dates, quotes, and prices', () => { const d = parseSeries(`date,A,B\n${rows}`, 'prices', 2); expect(d.names).toEqual(['A', 'B']); expect(d.returns[0]).toHaveLength(11); near(d.returns[0][0], 0.01, 1e-12); });
  it('reads quoted thousands as the number shown, in any column', () => {
    const quoted = Array.from({ length: 12 }, (_, i) => `"4,${742 + i}.83","1,00,${100 + i}"`);
    const dated = parseSeries(['Date,A,B', ...quoted.map((row, i) => `d${i},${row}`)].join('\n'), 'prices', 2);
    expect(dated.names).toEqual(['A', 'B']);
    expect(dated.prices.map((p) => p.slice(0, 2))).toEqual([[4742.83, 4743.83], [100_100, 100_101]]);
    expect(parseSeries(['A,B', ...quoted].join('\n'), 'prices', 2).prices).toEqual(dated.prices);
  });
  it('refuses more series than a model takes, and says how many that is', () => {
    const table = (count: number) => [Array.from({ length: count }, (_, k) => `S${k + 1}`), ...Array.from({ length: 40 }, (_, i) => Array.from({ length: count }, (_, k) => 100 + ((i * (k + 3)) % 17)))].map((row) => row.join(',')).join('\n');
    expect(parseSeries(table(8), 'prices', 2).names).toHaveLength(8);
    expect(() => parseSeries(table(9), 'prices', 2)).toThrow(/at most 8 series; found 9/);
    expect(run('efficient-frontier', { source: 'data', csv: table(6) }).tables![0].rows).toHaveLength(6);
    expect(() => run('efficient-frontier', { source: 'data', csv: table(7) })).toThrow(/at most 6 series; found 7/);
    expect(run('risk-adjusted-returns', { csv: table(7) }).warnings!.join(' ')).toContain('5 weights for 7 series');
  });
  it('keeps an empty corner cell in tab-separated data', () => {
    const d = parseSeries(['\tA\tB', ...Array.from({ length: 12 }, (_, i) => `d${i}\t${100 + i}\t${50 + i}`)].join('\n'), 'prices', 2);
    expect(d.names).toEqual(['A', 'B']); expect(d.prices[0][0]).toBe(100);
  });
  it('refuses rows that do not line up with the header, and decimal commas', () => {
    expect(() => parseSeries(`date,A,B\n${rows.replace(',105,', ',4,742.83,')}`, 'prices', 2)).toThrow(/Row 7 has 4 cells, but the header has 3/);
    expect(() => parseSeries(`date,A,B\n${rows.replace(',105,"45"', ',105')}`, 'prices', 2)).toThrow(/Row 7 has 2 cells/);
    expect(() => parseSeries(`date,A,B\n${rows.replace(',105,', ',"4.742,83",')}`, 'prices', 2)).toThrow(/Row 7, column "A" is not a number/);
  });
  it('explains bad cells, short data, and mislabeled returns', () => {
    expect(() => parseSeries(`date,A,B\n${rows.replace('105', 'n/a')}`, 'prices', 2)).toThrow(/Row 7, column "A" is not a number/);
    expect(() => parseSeries('A,B\n1,2', 'prices', 2)).toThrow(/at least 11 rows/);
    expect(() => parseSeries(`date,A,B\n${rows}`, 'returns', 2)).toThrow(/above 100%/);
  });
});
