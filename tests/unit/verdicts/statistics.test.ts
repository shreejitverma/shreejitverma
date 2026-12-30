// The words of the statistics models must agree with their numbers.

import { describe, expect, it } from 'vitest';
import { statistics } from '@/app/lib/simulations/defs/statistics';
import { defaultsOf, resolveValues } from '@/app/lib/simulations/fields';
import type { Result } from '@/app/lib/simulations/types';

function run(slug: string, input: Record<string, unknown> = {}): Result {
  const d = statistics.find((x) => x.slug === slug)!;
  const { values, errors } = resolveValues(d.inputs, input);
  expect(errors).toEqual({});
  return d.compute({ ...defaultsOf(d.inputs), ...values });
}

describe('test decisions', () => {
  // The two-sided 5% point of the normal is 1.959963985.
  const at = (z: number) => run('z-test', { x1: 100 + z, s1: 10, n1: 100, h0: 100 }).verdict!;
  it('a p-value just inside the threshold does not print as the threshold', () => {
    const { title, text } = at(1.9599640);
    expect(title).toMatch(/^Reject/);
    const [shown, limit] = [...text.matchAll(/([\d.]+)%/g)].map((x) => Number(x[1]));
    expect(limit).toBe(5);
    expect(shown).toBeLessThan(limit);
  });
  it('a p-value just outside it does not print as the threshold either', () => {
    const { title, text } = at(1.9599);
    expect(title).toMatch(/^Do not reject/);
    expect(Number(/([\d.]+)%/.exec(text)![1])).toBeGreaterThan(5);
  });
  it('a tiny p-value is not called 0%', () => {
    expect(at(12).text).toContain('would occur less than 0.0001% of the time');
  });
});

describe('labels', () => {
  it.each(['z-test', 't-test'])('%s: names the exact confidence level', (slug) => {
    for (const [alpha, level] of [[0.01, '99.99%'], [0.25, '99.75%'], [2.5, '97.5%'], [5, '95%']] as const) {
      const r = run(slug, { alpha });
      for (const [id, end] of [['lo', 'low'], ['hi', 'high']]) expect(r.metrics.find((x) => x.id === id)!.label).toBe(`${level} interval, ${end}`);
    }
  });
  it('the tail table measures from the center, since a t with 1 df has no mean', () => {
    const { title, rows } = run('normal-and-t-distributions', { family: 't', df: 1 }).tables![0];
    expect(title).toBe('Two-sided tail probability by distance from the center');
    // Cauchy: P(|X| > 1) = 1/2.
    expect(rows[0][2]).toBeCloseTo(0.5, 9);
  });
});

it('chi-square-test: an expected count of exactly 5 is enough', () => {
  // 5 / 77 of 77 observations is 5.
  const fit = (small: number) => run('chi-square-test', { mode: 'fit', counts: [{ label: 'x', a: 5, b: small }, { label: 'y', a: 72, b: 77 - small }] }).warnings;
  expect(fit(5)).toEqual([]);
  expect(fit(4.9)).toHaveLength(1);
});

describe('worked steps', () => {
  it.each([['z-test', {}], ['t-test', {}], ['z-test', { s1: 0.000001 }], ['t-test', { s1: 0.000001 }], ['t-test', { x1: 0.00045, s1: 0.01, n1: 250 }]] as const)('%s %j: the printed figures give the printed statistic', (slug, input) => {
    const r = run(slug, input);
    const [, estimate, h0, se] = /^\((\S+) - (\S+)\) \/ (\S+) = /.exec(r.steps![1].calc)!.map(Number);
    expect(se).toBeGreaterThan(0);
    expect(Math.abs((estimate - h0) / se / (r.headline.value as number) - 1)).toBeLessThan(0.001);
    expect(Number(r.steps![0].calc)).toBe(se);
  });
});
