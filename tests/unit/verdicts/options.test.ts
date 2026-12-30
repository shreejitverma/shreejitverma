// The words of each options model must agree with its numbers. Expected values are
// definitions, hand arithmetic, or identities.

import { describe, expect, it } from 'vitest';
import { options } from '@/app/lib/simulations/defs/options';
import { defaultsOf, resolveValues } from '@/app/lib/simulations/fields';
import type { LineChart } from '@/app/lib/simulations/types';

function run(slug: string, input: Record<string, unknown> = {}) {
  const d = options.find((x) => x.slug === slug)!;
  const { values, errors } = resolveValues(d.inputs, input);
  expect(errors).toEqual({});
  const result = d.compute({ ...defaultsOf(d.inputs), ...values });
  const metric = (id: string) => [result.headline, ...result.metrics].find((x) => x.id === id)!;
  return { ...result, metric, value: (id: string) => metric(id).value, words: `${result.verdict?.title}. ${result.verdict?.text}`, tone: result.verdict?.tone };
}

describe('options verdicts', () => {
  it('covered call: a best case below zero is not called a profit', () => {
    // Keep 50 a share plus a premium of less than 50 on a stock bought at 100.
    const deep = run('covered-call', { k: 50, q: 20 });
    expect(deep.value('max')).toBeLessThan(0);
    expect(deep.metric('max').label).toBe('Best case, still a loss');
    expect(run('covered-call').metric('max').label).toBe('Maximum profit');
  });

  it('straddle: the move is measured to break-evens that can happen', () => {
    // The put is worth nothing and the call 250 - 100e^(-0.0105), so the only
    // break-even is 100 + 250 - 98.955 = 251.045, a move of 0.418%.
    const far = run('straddle-strangle', { s: 250 });
    expect(far.value('move')).toBeCloseTo((100 - 100 * Math.exp(-0.0105)) / 250, 6);
    expect(far.metric('move').hint).toBe('To the only break-even price');
    const near = run('straddle-strangle');
    expect(near.value('move')).toBeCloseTo((near.value('be1') as number) / 100 - 1, 12);
    expect(near.metric('move').hint).toBe('The larger of the two sides');
  });

  it('implied volatility: a forecast that gives the market price has no edge', () => {
    const fair = run('implied-volatility', { realized: 25 }).value('fair');
    const tie = run('implied-volatility', { realized: 25, price: fair });
    expect(tie.value('iv')).toBeCloseTo(0.25, 9);
    expect(tie.words).toContain('No edge');
    expect(run('implied-volatility', { realized: 60 }).words).toMatch(/less volatility than you do.*Buying/);
    expect(run('implied-volatility', { realized: 5 }).words).toMatch(/more volatility than you do.*Selling/);
  });

  it('implied volatility: any price inside the no-arbitrage limits has an answer', () => {
    // At the money with no rates, call = s(2N(sd/2) - 1), and N(3.2905267) = 0.9995.
    const iv = run('implied-volatility', { price: 99.9, s: 100, k: 100, t: 0.002, r: 0 }).value('iv') as number;
    expect(iv / ((2 * 3.2905267314919255) / Math.sqrt(0.002))).toBeCloseTo(1, 9);
    // With dividends the limit is s e^(-qt) = 97.04, which the message must not call the spot price.
    expect(() => run('implied-volatility', { price: 99, k: 100, t: 1, q: 3 })).toThrow(/spot price discounted at the dividend yield/);
  });

  it('American option: a tie between holding and exercising is neutral', () => {
    const worthless = run('american-options', { s: 200, sigma: 1 });
    expect(worthless.tone).toBe('neutral');
    // Without rates or dividends, a deep call is worth s - k whether held or exercised.
    const deep = run('american-options', { type: 'call', s: 300, k: 100, r: 0 });
    expect(deep.value('am')).toBeCloseTo(200, 3);
    expect(deep.words).toBe('Holding and exercising are even. Both are worth about 200 today.');
    // Waiting costs interest on the strike, so this one is no tie.
    expect(run('american-options', { s: 80, r: 5, sigma: 10 }).words).toContain('Exercise now');
  });

  it('American option: a gain that rounds to zero is not printed as 0', () => {
    for (let s = 116; s <= 150; s += 2) expect(run('american-options', { s, sigma: 6 }).words).not.toMatch(/worth 0 more/);
  });

  it('volatility smile: separate arbitrage regions stay separate', () => {
    // With ρ = m = 0 the slope at the money is zero, so g(0) = 1 + w''/2 is above zero.
    const { words } = run('volatility-smile', { b: 1, rho: 0, mu: 0 });
    const regions = [...words.matchAll(/([\d.,]+) to ([\d.,]+)/g)].map((x) => [Number(x[1]), Number(x[2])]);
    expect(regions).toHaveLength(2);
    expect(regions[0][1]).toBeLessThan(100);
    expect(regions[1][0]).toBeGreaterThan(100);
  });

  it('volatility smile: the verdict covers every density the chart draws', () => {
    for (const a of [0.006, 0.1, 1]) for (const b of [0.045, 0.5, 1.2, 2]) for (const rho of [-0.55, 0, 0.6]) for (const eta of [0.12, 1]) {
      const r = run('volatility-smile', { a, b, rho, eta, mu: 0 });
      const drawn = (r.charts![1] as LineChart).series[0].points.some(([, y]) => y! < 0);
      if (drawn) expect(r.tone, JSON.stringify({ a, b, rho, eta })).toBe('bad');
      expect(r.tone === 'bad').toBe((r.value('ming') as number) < 0);
    }
    expect(run('volatility-smile', { a: 1, b: 2, rho: 0, mu: 0, eta: 1 }).tone).toBe('bad');
  });

  it('delta hedging: the hint names the subtraction for the side held', () => {
    const [short, long] = ['short', 'long'].map((side) => run('delta-hedging', { side, paths: 100 }));
    expect(short.value('theory')).toBeCloseTo(-(long.value('theory') as number), 12);
    expect(short.metric('theory').hint).toContain('implied minus realized');
    expect(long.metric('theory').hint).toContain('realized minus implied');
  });
});
