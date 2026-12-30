// European options (Black-Scholes-Merton with a continuous dividend yield),
// implied volatility, and a Cox-Ross-Rubinstein tree for American exercise.

import { normCdf, normPdf } from './stats';

export type OptionType = 'call' | 'put';

export interface BsmInput {
  s: number;
  k: number;
  t: number; // years
  r: number; // continuous
  sigma: number;
  q?: number; // continuous dividend yield
}

export function bsm({ s, k, t, r, sigma, q = 0 }: BsmInput) {
  const discount = Math.exp(-r * t);
  const carry = Math.exp(-q * t);
  if (t <= 0 || sigma <= 0) {
    // The deterministic limit: the forward is the only outcome.
    const forward = s * carry - k * discount;
    const d = forward > 0 ? Infinity : forward < 0 ? -Infinity : 0;
    return { d1: d, d2: d, nd1: normCdf(d), nd2: normCdf(d), call: Math.max(forward, 0), put: Math.max(-forward, 0) };
  }
  const sd = sigma * Math.sqrt(t);
  const d1 = (Math.log(s / k) + (r - q + 0.5 * sigma * sigma) * t) / sd;
  const d2 = d1 - sd;
  return {
    d1, d2, nd1: normCdf(d1), nd2: normCdf(d2),
    call: s * carry * normCdf(d1) - k * discount * normCdf(d2),
    put: k * discount * normCdf(-d2) - s * carry * normCdf(-d1),
  };
}

// Delta alone, for hedging loops that need nothing else.
export function deltaOf({ s, k, t, r, sigma, q = 0 }: BsmInput, type: OptionType): number {
  const d1 = (Math.log(s / k) + (r - q + 0.5 * sigma * sigma) * t) / (sigma * Math.sqrt(t));
  return Math.exp(-q * t) * (type === 'call' ? normCdf(d1) : -normCdf(-d1));
}

export interface Greeks {
  delta: number;
  gamma: number;
  vega: number; // per 1.00 change in volatility
  theta: number; // per year
  rho: number; // per 1.00 change in the rate
}

export function greeks(input: BsmInput, type: OptionType): Greeks {
  const { s, k, t, r, sigma, q = 0 } = input;
  const { d1, d2 } = bsm(input);
  const discount = Math.exp(-r * t);
  const carry = Math.exp(-q * t);
  const sign = type === 'call' ? 1 : -1;
  const rootT = Math.sqrt(t);
  return {
    delta: sign * carry * normCdf(sign * d1),
    gamma: (carry * normPdf(d1)) / (s * sigma * rootT),
    vega: s * carry * normPdf(d1) * rootT,
    theta: (-s * carry * normPdf(d1) * sigma) / (2 * rootT) - sign * r * k * discount * normCdf(sign * d2) + sign * q * s * carry * normCdf(sign * d1),
    rho: sign * k * t * discount * normCdf(sign * d2),
  };
}

// Volatility that reproduces `price`, or null when the price is outside the
// no-arbitrage bounds. Bisection: the price is strictly increasing in sigma.
export function impliedVol(price: number, input: Omit<BsmInput, 'sigma'>, type: OptionType): number | null {
  const value = (sigma: number) => bsm({ ...input, sigma })[type];
  const upper = type === 'call' ? input.s * Math.exp(-(input.q ?? 0) * input.t) : input.k * Math.exp(-input.r * input.t);
  if (!(price > value(0)) || !(price < upper)) return null;
  let lo = 0;
  let hi = 1;
  // Ends because the price tends to `upper` as sigma grows.
  while (value(hi) < price) hi *= 2;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (value(mid) < price) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export interface TreeResult {
  price: number;
  up: number;
  down: number;
  p: number;
  // Highest (put) or lowest (call) spot at each step where early exercise is
  // optimal; null where holding is always better.
  boundary: (number | null)[];
}

// `smooth` starts from Black-Scholes values one step before expiry, which
// removes the odd-even oscillation caused by the kink in the payoff.
export function crr(input: BsmInput, type: OptionType, steps: number, american: boolean, smooth = false): TreeResult | null {
  const { s, k, t, r, sigma, q = 0 } = input;
  const dt = t / steps;
  const up = Math.exp(sigma * Math.sqrt(dt));
  const down = 1 / up;
  const p = (Math.exp((r - q) * dt) - down) / (up - down);
  if (!(p > 0 && p < 1)) return null; // step too coarse for this drift
  const discount = Math.exp(-r * dt);
  const sign = type === 'call' ? 1 : -1;
  const spot = (step: number, ups: number) => s * up ** (2 * ups - step);
  const values = Array.from({ length: steps + 1 }, (_, j) => Math.max(sign * (spot(steps, j) - k), 0));
  const boundary: (number | null)[] = Array(steps + 1).fill(null);
  boundary[steps] = k;
  for (let step = steps - 1; step >= 0; step--) {
    for (let j = 0; j <= step; j++) {
      const hold = smooth && step === steps - 1 ? bsm({ ...input, s: spot(step, j), t: dt })[type] : discount * (p * values[j + 1] + (1 - p) * values[j]);
      const exercise = sign * (spot(step, j) - k);
      values[j] = american ? Math.max(hold, exercise) : hold;
      if (american && exercise > 0 && exercise > hold) {
        const x = spot(step, j);
        const current = boundary[step];
        boundary[step] = current === null ? x : type === 'put' ? Math.max(current, x) : Math.min(current, x);
      }
    }
  }
  return { price: values[0], up, down, p, boundary };
}

// American price: smoothed trees at N/2 and N steps with Richardson
// extrapolation (Broadie and Detemple's BBSR), never below the European or
// the exercise value.
export function americanPrice(input: BsmInput, type: OptionType, steps: number): number | null {
  // Early exercise is never optimal in these cases, so the European price is exact.
  if (type === 'call' ? (input.q ?? 0) <= 0 && input.r >= 0 : input.r <= 0 && (input.q ?? 0) >= 0) return bsm(input)[type];
  const [half, full] = [crr(input, type, Math.max(1, Math.floor(steps / 2)), true, true), crr(input, type, 2 * Math.max(1, Math.floor(steps / 2)), true, true)];
  if (!full) return null;
  const extrapolated = half ? 2 * full.price - half.price : full.price;
  return Math.max(extrapolated, bsm(input)[type], (type === 'call' ? 1 : -1) * (input.s - input.k));
}
