// Tools that work on any simulation because they only call `compute`:
// sensitivity sweeps, input ranking, and goal seek.

import type { NumberField } from './fields';
import { linspace } from './format';
import type { AnyDefinition, Metric, Values } from './types';

// Inputs whose change means something. A random seed does not.
export function sweepable(definition: AnyDefinition, values: Values): { id: string; field: NumberField }[] {
  return Object.entries(definition.inputs).flatMap(([id, field]) =>
    field.kind === 'number' && id !== 'seed' && (!field.when || field.when(values)) ? [{ id, field }] : []);
}

// Monte Carlo runs are cut to this many paths while sweeping: many quick runs
// on common random numbers show a trend better than a few slow ones.
const SWEEP_PATHS = 600;

export function evaluate(definition: AnyDefinition, values: Values, metricId: string): number | null {
  const paths = definition.inputs.paths;
  const input = definition.heavy && paths?.kind === 'number' && typeof values.paths === 'number' ? { ...values, paths: Math.max(paths.min, Math.min(values.paths, SWEEP_PATHS)) } : values;
  try {
    const result = definition.compute(input);
    const metric = [result.headline, ...result.metrics].find((m) => m.id === metricId);
    return typeof metric?.value === 'number' && Number.isFinite(metric.value) ? metric.value : null;
  } catch {
    // An input combination the model rejects is a gap in the curve.
    return null;
  }
}

export const numericMetrics = (metrics: Metric[]) => metrics.filter((m) => typeof m.value === 'number');

const settle = (field: NumberField, x: number) => {
  const inside = Math.min(field.max, Math.max(field.min, x));
  return field.integer ? Math.round(inside) : inside;
};

// A useful range around the current value: 50% to 150%, or a few steps when
// the value is zero.
export function sweepRange(field: NumberField, value: number): [number, number] {
  const reach = value === 0 ? Math.max(field.step * 20, Math.abs(field.default)) : Math.abs(value) * 0.5;
  return [settle(field, value - reach), settle(field, value + reach)];
}

export function sweep(definition: AnyDefinition, values: Values, inputId: string, metricId: string, points = definition.heavy ? 21 : 61): [number, number | null][] {
  const field = definition.inputs[inputId] as NumberField;
  const [lo, hi] = sweepRange(field, values[inputId] as number);
  const xs = [...new Set(linspace(lo, hi, points).map((x) => settle(field, x)))];
  return xs.map((x) => [x, evaluate(definition, { ...values, [inputId]: x }, metricId)]);
}

export interface Swing {
  id: string;
  label: string;
  low: number | null; // result with the input 10% lower
  high: number | null; // result with the input 10% higher
  size: number;
}

export function rankInputs(definition: AnyDefinition, values: Values, metricId: string): Swing[] {
  const base = evaluate(definition, values, metricId);
  if (base === null) return [];
  return sweepable(definition, values).flatMap(({ id, field }) => {
    const value = values[id] as number;
    if (value === 0) return [];
    const step = Math.max(Math.abs(value) * 0.1, field.integer ? 1 : 0);
    const [low, high] = [value - step, value + step].map((x) => (settle(field, x) === value ? null : evaluate(definition, { ...values, [id]: settle(field, x) }, metricId)));
    const size = Math.max(low === null ? 0 : Math.abs(low - base), high === null ? 0 : Math.abs(high - base));
    return size > Math.abs(base) * 1e-9 ? [{ id, label: field.label, low, high, size }] : [];
  }).sort((a, b) => b.size - a.size);
}

export type GoalResult = { found: true; value: number; reached: number } | { found: false; low: number | null; high: number | null };

// Finds the input value nearest the current one that brings the metric to
// `target`: scans outward for a sign change, then bisects.
export function goalSeek(definition: AnyDefinition, values: Values, inputId: string, metricId: string, target: number): GoalResult {
  const field = definition.inputs[inputId] as NumberField;
  const start = values[inputId] as number;
  const f = (x: number) => { const y = evaluate(definition, { ...values, [inputId]: x }, metricId); return y === null ? null : y - target; };
  const scale = Math.max(Math.abs(start), Math.abs(field.default), field.step * 10);
  const far = (sign: 1 | -1) => (sign > 0 ? Math.min(field.max, start + scale * 50) : Math.max(field.min, start - scale * 50));
  const count = definition.heavy ? 24 : 160;
  // Offsets grow quadratically, so the scan is fine near the start.
  const grid = [...new Set([
    ...Array.from({ length: count }, (_, i) => settle(field, start + (far(-1) - start) * ((count - i) / count) ** 2)),
    settle(field, start),
    ...Array.from({ length: count }, (_, i) => settle(field, start + (far(1) - start) * ((i + 1) / count) ** 2)),
  ])];
  const samples = grid.map((x) => ({ x, y: f(x) }));
  let best: { a: number; b: number; ya: number; distance: number } | null = null;
  samples.forEach((s, i) => {
    if (s.y === null) return;
    const next = samples[i + 1];
    const crosses = s.y === 0 || (next?.y != null && s.y * next.y < 0);
    if (!crosses) return;
    const [a, b] = s.y === 0 ? [s.x, s.x] : [s.x, next.x];
    const distance = Math.min(Math.abs(a - start), Math.abs(b - start));
    if (!best || distance < best.distance) best = { a, b, ya: s.y, distance };
  });
  const found = best as { a: number; b: number; ya: number } | null;
  const known = samples.flatMap((s) => (s.y === null ? [] : [s.y + target]));
  const miss: GoalResult = { found: false, low: known.length ? Math.min(...known) : null, high: known.length ? Math.max(...known) : null };
  if (!found) return miss;
  let { a, b } = found;
  for (let i = 0; i < 60 && a !== b; i++) {
    const mid = settle(field, (a + b) / 2);
    if (mid === a || mid === b) break;
    const y = f(mid);
    if (y === null) return miss;
    if (y === 0) { a = b = mid; break; }
    if (y * found.ya > 0) a = mid;
    else b = mid;
  }
  const [ya, yb] = [f(a), f(b)];
  const value = ya !== null && (yb === null || Math.abs(ya) <= Math.abs(yb)) ? a : b;
  const reached = evaluate(definition, { ...values, [inputId]: value }, metricId);
  // A sign change across a jump (a call price, a yes/no test) is not a
  // solution; whole-number inputs may only get close.
  const span = Math.max(...known) - Math.min(...known);
  if (reached === null || Math.abs(reached - target) > (field.integer ? 0.05 : 1e-4) * Math.max(span, Math.abs(target))) return miss;
  return { found: true, value, reached };
}
