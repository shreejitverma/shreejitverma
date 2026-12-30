// The words of the rates models must agree with their numbers.

import { describe, expect, it } from 'vitest';
import { describeSimulation } from '@/app/lib/simulations/api';
import { rates } from '@/app/lib/simulations/defs/rates';
import { defaultsOf, resolveValues } from '@/app/lib/simulations/fields';
import type { LineChart, Result } from '@/app/lib/simulations/types';

function run(slug: string, input: Record<string, unknown> = {}): Result & { of: (id: string) => Result['headline'] } {
  const d = rates.find((x) => x.slug === slug)!;
  const { values, errors } = resolveValues(d.inputs, input);
  expect(errors).toEqual({});
  const result = d.compute({ ...defaultsOf(d.inputs), ...values });
  return Object.assign(result, { of: (id: string) => [result.headline, ...result.metrics].find((x) => x.id === id)! });
}
const words = (r: Result) => `${r.verdict!.title}. ${r.verdict!.text}`;

describe('bond-valuation', () => {
  it('a price exactly half a percent from par is no longer near par', () => {
    for (const [face, clean, title] of [[2, 1.99, 'Trades at a discount'], [6, 5.97, 'Trades at a discount'], [1000, 995, 'Trades at a discount'], [1000, 1005, 'Trades at a premium'], [1000, 1004.9, 'Trades near par']] as const) {
      expect(run('bond-valuation', { mode: 'yield', face, clean, coupon: 4, t: 5 }).verdict!.title, String(clean)).toBe(title);
    }
  });
  it('a bond at par yields its coupon, neither above nor below', () => {
    for (const input of [{ mode: 'yield', clean: 1000 }, { mode: 'price', y: 4.5 }]) {
      expect(words(run('bond-valuation', input))).toBe('Trades near par. The coupon equals the 4.5% yield the market requires.');
    }
    expect(words(run('bond-valuation', { mode: 'yield', clean: 900 }))).toMatch(/at a discount\. The coupon is below/);
    expect(words(run('bond-valuation', { mode: 'yield', clean: 1100 }))).toMatch(/at a premium\. The coupon is above/);
  });
  it('a par bond callable at par gives the issuer no reason to call', () => {
    // Every yield on it is the coupon rate, whenever it is repaid.
    const r = run('bond-valuation', { y: 4.5, callable: true, callPrice: 1000, callT: 5 });
    expect(r.of('ytc').value).toBeCloseTo(0.045, 9);
    expect(words(r)).not.toMatch(/reason to call/);
  });
  it('a yield to call too low to solve is never replaced by the yield to maturity', () => {
    // Paying 1,500 for a bond that may be called at 1,000 within three months loses far more than 20% a year.
    const deep = run('bond-valuation', { mode: 'yield', clean: 1500, callable: true, callPrice: 1000, callT: 0.25 });
    expect(deep.of('ytc').value).toBeNull();
    expect(deep.of('ytw').value).toBeNull();
    expect(words(deep)).toMatch(/reason to call\.$/);
    // Bought at 300 and called at 1,000 in three months, the yield is above 300%, so maturity is the worst case.
    const cheap = run('bond-valuation', { mode: 'yield', clean: 300, callable: true, callPrice: 1000, callT: 0.25 });
    expect(cheap.of('ytc').value).toBeNull();
    expect(cheap.of('ytw').value).toBe(cheap.of('ytm').value);
  });
  it('the chart marks the yield to maturity by its own name', () => {
    const r = run('bond-valuation');
    const mark = (r.charts![0] as LineChart).refs![0];
    expect(mark).toMatchObject({ value: r.of('ytm').value, label: 'Yield to maturity' });
    expect(r.of('current').value).not.toBeCloseTo(mark.value, 4);
  });
});

it('interest-rate-swap: a swap worth zero is neither good nor bad', () => {
  const flat = [{ t: 1, rate: 0 }, { t: 5, rate: 0 }];
  for (const side of ['pay', 'receive']) expect(run('interest-rate-swap', { side, fixed: 0, curve: flat }).headline).toMatchObject({ format: 'money0', tone: 'neutral' });
  // Paying nothing on a positive curve is a gain; receiving nothing is a loss.
  expect(run('interest-rate-swap', { side: 'pay', fixed: 0 }).headline.tone).toBe('good');
  expect(run('interest-rate-swap', { side: 'receive', fixed: 0 }).headline.tone).toBe('bad');
});

it('caps-floors-swaptions: Black-76 has a delta below a forward of one basis point', () => {
  // An option that is certain to be exercised moves one for one, so its DV01 is notional x annuity x 1 bp.
  const r = run('caps-floors-swaptions', { product: 'receiver', model: 'black', forward: 0.005, strike: 4 });
  expect(r.of('delta').value as number).toBeCloseTo(-10_000_000 * (r.of('annuity').value as number) * 1e-4, 3);
});

it('interest-rate-tree: a lowest node of exactly zero is not negative', () => {
  // Quarterly steps of half the annual volatility: 3.3% less three of 1.1%.
  for (const [r0, sigma, periods] of [[3.3, 220, 3], [0.7, 20, 7], [2.2, 110, 4], [0.6, 40, 3]]) {
    const r = run('interest-rate-tree', { r0, sigma, periods, alpha: 0, drift: 0, dt: '0.25' });
    expect(r.of('low').value).toBeCloseTo(0, 12);
    expect([r.of('low').tone, r.warnings], String(r0)).toEqual([undefined, []]);
  }
});

it('short-rate-models: the Feller condition holds at equality', () => {
  // 2 x 0.5 x 4% = 0.2 squared.
  expect(run('short-rate-models', { model: 'cir', kappa: 0.5, theta: 4, sigma: 0.2, paths: 50 }).of('feller').value).toBe('Holds');
  expect(run('short-rate-models', { model: 'cir', kappa: 0.5, theta: 4, sigma: 0.201, paths: 50 }).of('feller').value).toBe('Fails');
});

describe('interest-rate-parity', () => {
  it('judges the quote, not the amount traded', () => {
    // 1.085 x 1.043 / 1.024 = 1.10513, so 1.112 is rich and 1.09 is cheap for any amount.
    for (const notional of [0, 1, 1_000_000]) {
      expect(words(run('interest-rate-parity', { notional }))).toMatch(/breaks parity\. Borrow domestic/);
      expect(words(run('interest-rate-parity', { notional, market: 1.09 }))).toMatch(/breaks parity\. Borrow foreign/);
    }
  });
  it('separates an exact match from a small gap', () => {
    // Equal rates make the fair forward the spot rate.
    const equal = { rd: 3, rf: 3, spot: 1.085 };
    expect(words(run('interest-rate-parity', { ...equal, market: 1.085 }))).toMatch(/is fair\. No covered arbitrage/);
    const close = run('interest-rate-parity', { ...equal, market: 1.08501 });
    expect(close.of('profit').value as number).toBeGreaterThan(1);
    expect(words(close)).toMatch(/close to fair/);
    expect(words(close)).not.toMatch(/No covered arbitrage/);
  });
});

describe('currency-forward', () => {
  it('equal interest gives no premium and no discount', () => {
    for (const dir of ['forward', 'spot']) for (const rate of [1.085, 152]) {
      const r = run('currency-forward', { rp: 3.3, rb: 3.3, dir, rate });
      expect(r.of('points').value as number).toBeCloseTo(0, 9);
      expect(words(r)).toMatch(/^The forward equals the spot rate\. .*same interest/);
    }
  });
  it('explains the direction by interest earned, not by the quoted rate', () => {
    // Over any d days 2.4% on a 360-day year earns more than 2.42% on a 365-day year: 2.4/360 > 2.42/365.
    const r = run('currency-forward', { basis: '365', rp: 2.42 });
    expect(words(r)).toMatch(/discount\. The currency that earns less interest over the period, after its day count/);
    expect(words(run('currency-forward'))).toMatch(/premium/);
  });
  it('refuses a rate that wipes out the balance', () => {
    // -5% simple interest for 7,200 days over 360 is -100%.
    expect(() => run('currency-forward', { rb: -5, end: '2046-09-21' })).toThrow(/negative rate/);
    expect(() => run('currency-forward', { rb: -5, end: '2047-01-04' })).toThrow(/negative rate/);
    expect(() => run('currency-forward', { rp: -5, end: '2047-01-04' })).toThrow(/negative rate/);
  });
  it('the base currency amount is not in the page currency', async () => {
    // What the API tells a caller about the input.
    const described = await describeSimulation('currency-forward');
    const { inputs } = described.body as { inputs: { id: string }[] };
    expect(inputs.find((x) => x.id === 'notional')).toMatchObject({ unit: 'none', min: 0, default: 1_000_000 });
  });
});

describe('forward-futures-pricing', () => {
  const note = (r: Result) => (r.charts![0] as LineChart).note;
  it('separates an exact match from a small gap', () => {
    // Financing equal to the dividend yield makes the fair price the spot price.
    expect(words(run('forward-futures-pricing', { q: 4.2, market: 6000 }))).toMatch(/^Priced at fair value\. No carry arbitrage/);
    const close = run('forward-futures-pricing', { q: 4.2, market: 6000.5 });
    expect(close.of('arb').value).toBeCloseTo(25, 9); // 0.50 x 50
    expect(words(close)).toMatch(/^Close to fair value/);
    expect(words(close)).not.toMatch(/No carry arbitrage/);
    expect(words(run('forward-futures-pricing', { q: 4.2, market: 6010 }))).toMatch(/rich/);
    expect(words(run('forward-futures-pricing', { q: 4.2, market: 5990 }))).toMatch(/cheap/);
  });
  it('names the shape of the curve', () => {
    expect(note(run('forward-futures-pricing', { q: 4.2 }))).toMatch(/^Flat/);
    expect(note(run('forward-futures-pricing', { asset: 'commodity', convenience: 5.1, storage: 0.9 }))).toMatch(/^Flat/);
    expect(note(run('forward-futures-pricing', { q: 4.1 }))).toMatch(/contango/);
    expect(note(run('forward-futures-pricing', { q: 4.3 }))).toMatch(/backwardation/);
  });
});
