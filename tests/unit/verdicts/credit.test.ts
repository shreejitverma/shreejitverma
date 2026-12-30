// Words against numbers in the credit models. Expected values come from a
// definition or from repricing the same contract.

import { describe, expect, it } from 'vitest';
import { credit } from '@/app/lib/simulations/defs/credit';
import { defaultsOf, resolveValues } from '@/app/lib/simulations/fields';
import type { AnyDefinition } from '@/app/lib/simulations/types';

function run(slug: string, input: Record<string, unknown> = {}) {
  const d = (credit as unknown as AnyDefinition[]).find((x) => x.slug === slug)!;
  const { values, errors } = resolveValues(d.inputs, input);
  expect(errors).toEqual({});
  const result = d.compute({ ...defaultsOf(d.inputs), ...values });
  const metric = (id: string) => [result.headline, ...result.metrics].find((x) => x.id === id)!;
  return { ...result, metric, get: (id: string) => metric(id).value as number };
}

describe('credit default swap', () => {
  it('CS01 is a full 1 bp move, even below half a basis point', () => {
    // Repricing the contract 1 bp wider is the definition.
    for (const spread of [0.1, 0.4]) {
      const move = run('credit-default-swap', { spread }).get('up') - run('credit-default-swap', { spread: spread + 1 }).get('up');
      expect(run('credit-default-swap', { spread }).get('cs01') / move).toBeCloseTo(1, 6);
    }
    const around = run('credit-default-swap', { spread: 179.5 }).get('up') - run('credit-default-swap', { spread: 180.5 }).get('up');
    expect(run('credit-default-swap').get('cs01') / around).toBeCloseTo(1, 6);
  });
  it('prices the smallest spread at any recovery', () => {
    // Credit triangle: 0.1 bp with no recovery is an intensity of about 0.001%.
    expect(run('credit-default-swap', { spread: 0.1, recovery: 0 }).get('hazard') / 1e-5).toBeCloseTo(1, 1);
  });
  it('CS01 is undefined, not misstated, at the largest spread that can be priced', () => {
    // At 99% recovery the par spread tends to 0.01 / 0.125, or 800 bp, so the
    // last priceable spread has no intensity 0.5 bp above it.
    const priced = Array.from({ length: 400 }, (_, i) => 800 - i * 0.25).find((spread) => { try { run('credit-default-swap', { spread, recovery: 99 }); return true; } catch { return false; } })!;
    expect(run('credit-default-swap', { spread: priced, recovery: 99 }).get('cs01')).toBeNull();
  });
  it('does not call a loss a gain for the seller', () => {
    const [buy, sell] = [run('credit-default-swap'), run('credit-default-swap', { side: 'sell' })];
    for (const id of ['cs01', 'jtd']) {
      expect(sell.get(id)).toBe(-buy.get(id));
      expect(sell.get(id)).toBeLessThan(0);
      expect(sell.metric(id).hint).not.toMatch(/gain/i);
    }
  });
});

describe('credit valuation adjustment', () => {
  it.each([['pay', -1, 'subtract'], ['receive', 1, 'add']] as const)('says how a %s-fixed swap recovers the charge', (side, direction, word) => {
    const base = run('credit-valuation-adjustment', { side });
    expect(base.metric('run').hint).toMatch(new RegExp(word, 'i'));
    // Moving the strike that way must raise the clean value by the CVA.
    const moved = run('credit-valuation-adjustment', { side, strike: 3.9 + (direction * base.get('run')) / 100 });
    expect(moved.get('clean') / base.get('cva')).toBeCloseTo(1, 6);
  });
});
