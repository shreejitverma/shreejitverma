// The slider under a number box: round stops over a span that suits the value.

import type { NumberField } from './fields';

export const tidy = (x: number) => Number(x.toPrecision(12));

const MIN_STOPS = 200;
const MAX_STOPS = 10_000;

const onGrid = (x: number, step: number) => Math.abs(x / step - Math.round(x / step)) < 1e-6;

// The full range when it is short, else zero to three times the default. The
// step is 1, 2, or 5 times a power of ten: the coarsest that has the default
// among its stops. The ends are multiples of the step, because a range input
// counts its stops from `min`; `sliderValue` brings them inside the limits.
export function sliderSpan(field: NumberField, value: number): { min: number; max: number; step: number } {
  const size = Math.max(Math.abs(field.default), field.step * 10);
  const short = field.max - field.min <= size * 12;
  const lo = short ? field.min : Math.max(field.min, field.default < 0 ? field.default * 3 : 0);
  const hi = short ? field.max : Math.min(field.max, size * 3);
  const coarse = Math.max((hi - lo) / MIN_STOPS, field.integer ? 1 : 0);
  const top = Math.floor(Math.log10(coarse));
  const steps = [0, 1, 2, 3].flatMap((k) => [5, 2, 1].map((digit) => tidy(digit * 10 ** (top - k)))).filter((s) => s <= coarse && (!field.integer || s >= 1));
  const step = steps.find((s) => onGrid(field.default, s) && (hi - lo) / s <= MAX_STOPS) ?? steps[0];
  return { min: tidy(Math.floor(Math.min(lo, value) / step + 1e-9) * step), max: tidy(Math.ceil(Math.max(hi, value) / step - 1e-9) * step), step };
}

export const sliderValue = (field: NumberField, raw: number, step: number) => Math.min(field.max, Math.max(field.min, tidy(Math.round(raw / step) * step)));
