// The words of each quant model must agree with its numbers. Expected values are
// definitions, hand arithmetic, or identities.

import { describe, expect, it } from 'vitest';
import { quant } from '@/app/lib/simulations/defs/quant';
import { defaultsOf, resolveValues } from '@/app/lib/simulations/fields';

function run(slug: string, input: Record<string, unknown> = {}) {
  const d = quant.find((x) => x.slug === slug)!;
  const { values, errors } = resolveValues(d.inputs, input);
  expect(errors).toEqual({});
  const result = d.compute({ ...defaultsOf(d.inputs), ...values });
  const metric = (id: string) => [result.headline, ...result.metrics].find((x) => x.id === id)!;
  return { ...result, metric, value: (id: string) => metric(id).value, words: `${result.verdict?.title}. ${result.verdict?.text}`, tone: result.verdict?.tone };
}

describe('quant verdicts', () => {
  it('Kelly: a stake of the whole bankroll is lost in one go, however it was reached', () => {
    // Full Kelly on an even bet is 2p - 1, so 70% gives 40%, and 250% of that is everything.
    for (const [prob, fraction] of [[70, 250], [75, 200], [90, 125], [70.5, 100 / 0.41]]) {
      expect(run('kelly-criterion', { mode: 'bet', prob, odds: 1, loss: 100, fraction }).verdict!.title, String(prob)).toBe('One loss wipes you out');
    }
  });
  it('VaR: the words follow the Kupiec p-value and its direction', () => {
    const few = run('var-expected-shortfall', { varLevel: 85, window: 50 });
    // 3 exceptions against 7.5: LR = -2 ln[0.15^3 0.85^47 / (0.06^3 0.94^47)] = 3.96, above 3.84.
    expect(few.value('hits')).toBe(3);
    expect(few.value('kupiec')).toBeLessThan(0.05);
    expect(few.tone).toBe('warn');
    expect(few.words).toMatch(/rejects.*too rarely.*overstates risk/);
    for (const column of [1, 2, 3, 4, 5]) for (const side of ['long', 'short']) for (const varLevel of [80, 90, 95, 99]) for (const window of [50, 250]) {
      const r = run('var-expected-shortfall', { column, side, varLevel, window });
      const rejected = (r.value('kupiec') as number) < 0.05;
      expect(r.words.includes('not rejected')).toBe(!rejected);
      const [, hits, expected] = r.words.match(/(\d+) exceptions? in \d+ days against ([\d.]+) expected/)!.map(Number);
      expect(r.words.includes('understates risk')).toBe(rejected && hits > expected);
      expect(r.words.includes('overstates risk')).toBe(rejected && hits < expected);
    }
  });

  it('VaR: a position of zero has no ES / VaR ratio', () => {
    const { rows } = run('var-expected-shortfall', { position: 0 }).tables![0];
    expect(rows.map((row) => row[3])).toEqual([null, null, null]);
  });

  it('Black-Litterman: active share counts the cash position', () => {
    // Half the sum of all absolute differences, with cash at 0% in the market.
    const r = run('black-litterman');
    const changes = r.tables![0].rows.map((row) => row[5] as number);
    const cash = -changes.reduce((a, b) => a + b, 0);
    expect(r.value('cash')).toBeCloseTo(cash, 12);
    expect(r.value('active')).toBeCloseTo([...changes, cash].reduce((a, x) => a + Math.abs(x), 0) / 2, 12);
  });

  it('Kelly: past twice Kelly a bet can still grow', () => {
    // f = 2.1 (0.2 - 0.8 / 9) = 0.2333: 0.2 ln(3.1) + 0.8 ln(0.76667) = 0.01372.
    const r = run('kelly-criterion', { prob: 20, odds: 9, fraction: 210 });
    expect(r.value('g')).toBeCloseTo(Math.exp(0.2 * Math.log(3.1) + 0.8 * Math.log(1 - 0.7 / 3)) - 1, 12);
    expect(r.words).toContain('More risk for less growth');
    expect(r.value('half')).toBeNull();
  });

  it('Kelly: a verdict for negative growth, zero growth, ruin, and no stake', () => {
    // 0.55 ln(1.2) + 0.45 ln(0.8) is below zero, so twice Kelly already shrinks.
    const twice = run('kelly-criterion', { fraction: 200 });
    expect(twice.words).toContain('long-run growth is negative');
    expect(twice.value('half')).toBe(1);
    // A continuous investment at 2μ/σ² has growth fμ - f²σ²/2 = 0.
    const zero = run('kelly-criterion', { mode: 'invest', fraction: 200 });
    expect(zero.words).toContain('long-run growth is zero');
    expect([zero.value('double'), zero.value('half')]).toEqual([null, 1]);
    // Full Kelly is 98% of the bankroll, so 1.5 times that is more than all of it.
    expect(run('kelly-criterion', { prob: 99, fraction: 150 }).words).toContain('One loss wipes you out');
    const none = run('kelly-criterion', { fraction: 0 });
    expect([none.tone, none.value('half')]).toEqual(['neutral', 0]);
  });

  it('Kelly: the share kept by half Kelly is the one for this bet', () => {
    const share = (0.99 * Math.log(1.49) + 0.01 * Math.log(0.51)) / (0.99 * Math.log(1.98) + 0.01 * Math.log(0.02));
    expect(Math.round(share * 100)).toBe(61);
    expect(run('kelly-criterion', { prob: 99 }).words).toContain('Half Kelly keeps 61%');
    expect(run('kelly-criterion', { mode: 'invest' }).words).toContain('Half Kelly keeps 75%');
  });

  it('Kelly: an edge of exactly zero is no edge', () => {
    // 0.8 × 0.25 = 0.2 × 1.
    const r = run('kelly-criterion', { prob: 80, odds: 0.25 });
    expect(r.words).toContain('No edge');
    expect([r.value('full'), r.value('edge'), r.value('share'), r.value('half'), r.value('double')]).toEqual([0, 0, null, null, null]);
  });

  it('market making: no trades is not a bad result', () => {
    const idle = run('market-making', { sigma: 1000, paths: 50 });
    expect([idle.value('fills'), idle.value('sd'), idle.metric('sd').tone]).toEqual([0, null, undefined]);
    expect(run('market-making').metric('sd').tone).toBe('good');
  });
});
