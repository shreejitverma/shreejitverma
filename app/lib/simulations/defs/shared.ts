// Building blocks shared by several definitions.

import { MAX_SERIES } from '../data';
import { choice, csv } from '../fields';
import { linspace } from '../format';
import type { LineChart, LineSeries } from '../types';

export const csvInput = (maxSeries: number) => csv('Your data (optional)', { group: 'Data', help: `CSV with a header row, an optional date column, then one column per series (at most ${maxSeries}), oldest first. Parsed in your browser and never uploaded. Leave empty to use the synthetic sample.` });

export const DATA_INPUTS = {
  csv: csvInput(MAX_SERIES),
  csvKind: choice('Data contains', 'prices', { prices: 'Prices', returns: 'Period returns' }, { group: 'Data', when: (v) => Boolean(v.csv) }),
};

// True when two amounts are the same apart from rounding error. A verdict that
// compares two results checks this first, so an exact tie, often the textbook
// case, never reads as a win or a loss.
export const near = (a: number, b: number, tolerance = 1e-9) => Math.abs(a - b) <= tolerance * Math.max(1, Math.abs(a), Math.abs(b));
// The same rule for an order and a difference: 1.1 + 2.2 is not above 3.3, and
// leaves nothing when taken from it. Compare the two amounts themselves, not
// their difference with zero, so the tolerance follows their size.
export const above = (a: number, b: number) => a > b && !near(a, b);
export const atLeast = (a: number, b: number) => a > b || near(a, b);
export const minus = (a: number, b: number) => (near(a, b) ? 0 : a - b);

export const TAILS = { two: 'Two-sided', right: 'Right tail', left: 'Left tail' } as const;
export type Tail = keyof typeof TAILS;

// Density curve with the rejection regions shaded and the statistic marked.
export function rejectionChart(title: string, pdf: (x: number) => number, lo: number, hi: number, stat: number, critical: { from?: number; to?: number }): LineChart {
  const from = Math.min(lo, stat - 0.5);
  const to = Math.max(hi, stat + 0.5);
  return {
    type: 'line', title,
    x: { label: 'Test statistic', format: 'num2' }, y: { label: 'Density', format: 'num', zero: true },
    series: [{ name: 'Density under the null', points: curve(pdf, from, to) }],
    shade: [
      ...(critical.from !== undefined ? [{ from, to: critical.from, label: 'Reject' }] : []),
      ...(critical.to !== undefined ? [{ from: critical.to, to, label: 'Reject' }] : []),
    ],
    refs: [{ axis: 'x', value: stat, label: 'Statistic' }],
  };
}

export const curve = (f: (x: number) => number, from: number, to: number, count = 201): LineSeries['points'] =>
  linspace(from, to, count).map((x) => {
    const y = f(x);
    return [x, Number.isFinite(y) ? y : null];
  });

export function histogram(values: readonly number[], bins: number): { centers: number[]; counts: number[]; width: number } {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const width = (hi - lo) / bins || 1;
  const counts = Array<number>(bins).fill(0);
  for (const value of values) counts[Math.min(bins - 1, Math.floor((value - lo) / width))]++;
  return { centers: counts.map((_, i) => lo + (i + 0.5) * width), counts, width };
}
