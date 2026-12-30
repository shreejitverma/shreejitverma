import { describe, expect, it } from 'vitest';
import { evaluate, goalSeek, rankInputs, sweep, sweepable } from '@/app/lib/simulations/analysis';
import { formatTick, formatValue } from '@/app/lib/simulations/format';
import { defaultsOf } from '@/app/lib/simulations/fields';
import { loadDefinition } from '@/app/lib/simulations/registry';
import { niceTicks } from '@/app/lib/simulations/ticks';

const load = async (slug: string) => { const d = (await loadDefinition(slug))!; return { d, v: defaultsOf(d.inputs) }; };

describe('goal seek', () => {
  it('finds the volatility that gives a call price', async () => {
    const { d, v } = await load('black-scholes');
    const answer = goalSeek(d, v, 'sigma', 'call', 5);
    expect(answer.found).toBe(true);
    if (answer.found) { expect(answer.value).toBeCloseTo(33.3, 0); expect(evaluate(d, { ...v, sigma: answer.value }, 'call')).toBeCloseTo(5, 6); }
  });
  it('finds the entry multiple for a 25% IRR', async () => {
    const { d, v } = await load('lbo-model');
    const answer = goalSeek(d, v, 'entry', 'irr', 0.25);
    expect(answer.found && Math.abs(answer.reached - 0.25) < 1e-6).toBe(true);
  });
  it('says what is reachable when the target is not', async () => {
    const { d, v } = await load('black-scholes');
    const answer = goalSeek(d, v, 'sigma', 'call', 500);
    expect(answer.found).toBe(false);
    if (!answer.found) expect(answer.high).toBeLessThanOrEqual(100);
  });
  it('does not mistake a jump for a solution', async () => {
    const { d, v } = await load('tds-india');
    // Tax jumps from 0 to 5,000 when the payment passes the limit.
    expect(goalSeek(d, v, 'amount', 'tds', 2_500).found).toBe(false);
  });
});

describe('sensitivity', () => {
  it('sweeps around the current value and ranks drivers', async () => {
    const { d, v } = await load('gordon-growth-model');
    const line = sweep(d, v, 'g', 'value');
    expect(line[0][0]).toBe(2); expect(line.at(-1)![0]).toBe(6);
    const ranked = rankInputs(d, v, 'value');
    expect(ranked[0].id).toBe('ke');
    expect(ranked.every((r, i) => i === 0 || r.size <= ranked[i - 1].size)).toBe(true);
    expect(ranked.map((r) => r.id)).not.toContain('price');
  });
  it('leaves out seeds and hidden inputs', async () => {
    const { d, v } = await load('exotic-options');
    const ids = sweepable(d, v).map((x) => x.id);
    expect(ids).not.toContain('seed'); expect(ids).not.toContain('barrier');
  });
});

describe('formatting', () => {
  it('formats money, rates, and special values', () => {
    expect(formatValue(1234567.891, 'money', 'USD')).toBe('$1,234,567.89');
    expect(formatValue(1234567, 'money0', 'INR')).toBe('₹12,34,567');
    expect(formatValue(-0.001, 'money', 'USD')).toBe('$0.00');
    expect(formatValue(0.12345, 'pct')).toBe('12.35%');
    expect(formatValue(null, 'pct')).toBe('-'); expect(formatValue(Number.NaN, 'num')).toBe('-');
    expect(formatValue(Infinity, 'money')).toBe('Unlimited'); expect(formatValue(-Infinity, 'money')).toBe('-Unlimited');
  });
  it('prints ticks at their true value', () => {
    expect([0.025, 0.05, 0.075].map((t) => formatTick(t, 'pct', 'USD', 0.025))).toEqual(['2.5%', '5%', '7.5%']);
    expect([12_500, 15_000].map((t) => formatTick(t, 'money0', 'USD', 2_500))).toEqual(['$12.5K', '$15K']);
    expect(formatTick(0.00005, 'num', 'USD', 0.00001)).toBe('0.00005');
  });
  it('keeps neighboring ticks distinct', () => {
    for (const [lo, hi] of [[0, 1], [0.0412, 0.0431], [-3, 7], [98.2, 101.9], [0, 2.4e6], [1e-5, 9e-5]]) {
      const { ticks, step } = niceTicks(lo, hi, 5);
      const labels = ticks.map((t) => formatTick(t, 'pct', 'USD', step));
      expect(new Set(labels).size, labels.join(' ')).toBe(ticks.length);
      expect(ticks.length).toBeGreaterThan(2);
    }
  });
});
