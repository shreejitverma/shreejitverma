// The words of each portfolio model must agree with its numbers. Expected values
// are definitions, hand arithmetic, or identities.

import { describe, expect, it } from 'vitest';
import { portfolio } from '@/app/lib/simulations/defs/portfolio';
import { defaultsOf, resolveValues } from '@/app/lib/simulations/fields';
import type { BarChart } from '@/app/lib/simulations/types';

function run(slug: string, input: Record<string, unknown> = {}) {
  const d = portfolio.find((x) => x.slug === slug)!;
  const { values, errors } = resolveValues(d.inputs, input);
  expect(errors).toEqual({});
  const result = d.compute({ ...defaultsOf(d.inputs), ...values });
  const metric = (id: string) => [result.headline, ...result.metrics].find((x) => x.id === id)!;
  return { ...result, metric, value: (id: string) => metric(id).value, words: `${result.verdict?.title}. ${result.verdict?.text}`, tone: result.verdict?.tone };
}

const csv = (rows: [number, number][]) => ['M,A', ...rows.map((r) => r.join(','))].join('\n');
const market = [0.01, -0.02, 0.015, 0.003, -0.007, 0.012, -0.011, 0.004, 0.021, -0.016, 0.006, -0.002];
const weights = (...w: number[]) => ({ weights: w.map((x) => ({ w: x })) });

describe('portfolio verdicts', () => {
  it.each([[-2, 'Moves against the market', 'A 1% market rise has gone with a 2% fall'], [0, 'Barely follows', ''], [0.5, 'Dampens', '0.5% move'], [1, 'Moves with the market', '1% move'], [2, 'Amplifies', '2% move']])('beta of %d', (beta, title, text) => {
    // A small wave uncorrelated with the market keeps the zero-beta series from being constant.
    const wave = market.map((_, i) => (i % 2 ? 1e-5 : -1e-5));
    const r = run('beta-capm', { csvKind: 'returns', csv: csv(market.map((x, i) => [x, beta * x + wave[i]])) });
    expect(r.value('beta')).toBeCloseTo(beta, 2);
    expect(r.words).toContain(title);
    expect(r.words).toContain(text);
  });

  it('beta: rounding error in alpha is never called significant', () => {
    // The asset is an exact multiple of the market and cash earns nothing, so alpha is zero.
    for (const k of [0.3, 0.7, 1.1, 1.3, 1.7, -0.9]) {
      const r = run('beta-capm', { csvKind: 'returns', rf: 0, csv: csv(market.map((x) => [x, k * x])) });
      expect(r.words, String(k)).toContain('cannot be told apart from zero');
      expect(r.metric('alpha').tone).toBeUndefined();
    }
  });

  it('risk-adjusted returns: holding the benchmark is a tie', () => {
    const r = run('risk-adjusted-returns', weights(100, 0, 0, 0, 0));
    expect(r.value('alpha')).toBeCloseTo(0, 12);
    expect([r.tone, r.metric('alpha').tone]).toEqual(['neutral', undefined]);
    expect(r.words).toContain('Matched the benchmark');
  });

  it('Treynor is undefined for a negative beta', () => {
    const r = run('risk-adjusted-returns', weights(-200, 30, 20, 30, 220));
    expect(r.value('ret')).toBeLessThan(0);
    expect(r.value('treynor')).toBeNull();
    expect(r.metric('treynor').hint).toContain('negative beta');
    expect(run('risk-adjusted-returns').value('treynor')).toBeGreaterThan(0);
  });

  it('efficient frontier: the warning claims only that no mix beats cash', () => {
    const at = run('efficient-frontier', { rf: 7.8 }); // the best asset is expected to earn exactly 7.8%
    expect(at.value('sharpe')).toBeNull();
    expect(at.warnings!.join()).toContain('no mix has a positive Sharpe ratio');
  });

  it('Monte Carlo: a path that never moves stays at its start and target', () => {
    const r = run('monte-carlo-simulation', { mu: 0, sigma: 0, s: 50, target: 50, paths: 200 });
    expect([r.value('loss'), r.value('end'), r.value('hit')]).toEqual([0, 1, 1]);
    const bars = r.charts![1] as BarChart;
    expect(bars.series[0].values.reduce((a, b) => a + b, 0)).toBe(200);
    expect(bars.note).toBeUndefined();
    expect((run('monte-carlo-simulation').charts![1] as BarChart).note).toContain('0.5%');
  });

  it('Monte Carlo: says how often the target is checked', () => expect(run('monte-carlo-simulation').metric('hit').hint).toContain('52 evenly spaced times'));

  it('RAROC: exactly at the hurdle is neither a pass nor a miss', () => {
    // (6.6 - 5) × (1 - 25%) / 10 = 12%.
    const r = run('raroc', { fund: 5, fees: 0, opex: 0, pd: 0, ec: 0, capital: 10, rate: 6.6 });
    expect(r.value('raroc')).toBeCloseTo(0.12, 12);
    expect([r.tone, r.headline.tone]).toEqual(['neutral', undefined]);
  });

  it('RAROC: the stated change in the rate is enough', () => {
    // Needed: 12 × 9 / 100 / 0.75 - 0.4 + 4.6 + 0.8 + 0.54 - 0.378 = 6.602%.
    expect(run('raroc', { rate: 6.6 }).words).toContain('needs 1 bp more');
    expect(run('raroc', { rate: 6.61 }).words).toContain('less than 1 bp lower');
    expect(run('raroc').words).toContain('59 bp lower');
    expect(run('raroc', { rate: 7.2 - 0.59 }).tone).toBe('good');
    expect(run('raroc', { rate: 7.2 - 0.6 }).tone).toBe('bad');
  });

  it('hedge: the verdict follows the variance actually removed', () => {
    // One contract is 6050 × 50 = 302,500, so 0.828 × 100,000 rounds to none.
    const none = run('minimum-variance-hedge', { exposure: 100_000 });
    expect([none.value('n'), none.value('eff'), none.tone]).toEqual([0, 0, 'warn']);
    expect(none.words).toContain('Nothing to trade');
    // h* = 0.92 × 18 / 20 = 0.828 is the beta the position already has.
    expect(run('minimum-variance-hedge', { target: 0.828 }).words).toContain('already has the target beta');
    // Removed: 1 - (18² + (20x)² - 2x(0.92)(18)(20)) / 18², at x = contracts × 302,500 / 10,000,000.
    const removed = (x: number) => 1 - (18 ** 2 + (20 * x) ** 2 - 2 * x * 0.92 * 18 * 20) / 18 ** 2;
    const added = run('minimum-variance-hedge', { target: 1 });
    expect(added.value('eff')).toBeCloseTo(removed(-6 * 0.03025), 12);
    expect([added.tone, added.words.includes('variance rises by 41.17%')]).toEqual(['bad', true]);
    const half = run('minimum-variance-hedge', { target: 0.5 });
    expect(half.value('eff')).toBeCloseTo(removed(11 * 0.03025), 12);
    expect([half.tone, half.verdict!.title]).toEqual(['warn', 'A partial hedge']);
    expect(run('minimum-variance-hedge', { rho: 0.5 }).words).toContain('Basis risk is large');
    expect(run('minimum-variance-hedge').words).toContain('An effective hedge');
  });
});
