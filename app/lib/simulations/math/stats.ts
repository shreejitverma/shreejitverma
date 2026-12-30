// Probability distributions, accurate to roughly 1e-12 in the central range.
// Everything reduces to two special functions, the regularized incomplete
// gamma and beta, so the t, chi-square, F, Poisson, and binomial CDFs share one
// tested core. The normal CDF has a faster form for its central range. tests/unit/simulations-accuracy.test.ts checks them
// against SciPy reference values.

const EPS = 1e-15;
const TINY = 1e-300;

const LANCZOS = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
  -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
];

export function logGamma(x: number): number {
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - logGamma(1 - x);
  const z = x - 1;
  let sum = LANCZOS[0];
  for (let i = 1; i < 9; i++) sum += LANCZOS[i] / (z + i);
  const t = z + 7.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(sum);
}

// Regularized incomplete gamma: [P(a, x), Q(a, x)], each computed directly in
// the region where it is small so neither tail loses precision.
export function gammaPQ(a: number, x: number): [number, number] {
  if (x <= 0) return [0, 1];
  if (x === Infinity) return [1, 0];
  const front = Math.exp(-x + a * Math.log(x) - logGamma(a));
  if (x < a + 1) {
    let term = 1 / a;
    let sum = term;
    for (let n = 1; n < 10_000; n++) {
      term *= x / (a + n);
      sum += term;
      if (Math.abs(term) < Math.abs(sum) * EPS) break;
    }
    const p = Math.min(1, sum * front);
    return [p, 1 - p];
  }
  let b = x + 1 - a;
  let c = 1 / TINY;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i < 10_000; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < TINY) d = TINY;
    c = b + an / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < EPS) break;
  }
  const q = Math.min(1, front * h);
  return [1 - q, q];
}

function betaFraction(x: number, a: number, b: number): number {
  let c = 1;
  let d = 1 - ((a + b) * x) / (a + 1);
  if (Math.abs(d) < TINY) d = TINY;
  d = 1 / d;
  let h = d;
  for (let m = 1; m < 10_000; m++) {
    const m2 = 2 * m;
    for (const numerator of [
      (m * (b - m) * x) / ((a + m2 - 1) * (a + m2)),
      (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + m2 + 1)),
    ]) {
      d = 1 + numerator * d;
      if (Math.abs(d) < TINY) d = TINY;
      c = 1 + numerator / c;
      if (Math.abs(c) < TINY) c = TINY;
      d = 1 / d;
      h *= d * c;
    }
    if (Math.abs(d * c - 1) < EPS) break;
  }
  return h;
}

// Regularized incomplete beta I_x(a, b). `y` is 1 - x, passed separately so
// callers that know it exactly keep precision near x = 1.
export function betaI(x: number, a: number, b: number, y = 1 - x): number {
  if (x <= 0) return 0;
  if (y <= 0) return 1;
  const front = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(y));
  return x < (a + 1) / (a + b + 2) ? (front * betaFraction(x, a, b)) / a : 1 - (front * betaFraction(y, b, a)) / b;
}

// Root of an increasing function on [lo, hi] by bisection. Robust, and fast
// enough here: 200 halvings reach double precision on any bracket used below.
function invertIncreasing(f: (x: number) => number, target: number, lo: number, hi: number): number {
  let a = lo;
  let b = hi;
  for (let i = 0; i < 200; i++) {
    const mid = (a + b) / 2;
    if (mid === a || mid === b) break;
    if (f(mid) < target) a = mid;
    else b = mid;
  }
  return (a + b) / 2;
}

function upperBracket(cdf: (x: number) => number, p: number): number {
  let hi = 1;
  while (cdf(hi) < p && hi < 1e12) hi *= 2;
  return hi;
}

// --- Normal ---------------------------------------------------------------

export const normPdf = (x: number) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);

// Hart's rational approximation (as given by West, 2005) in the central
// range: the Monte Carlo models call this millions of times. Beyond it, the
// incomplete gamma keeps full relative precision in the far tail.
export function normCdf(x: number): number {
  const z = Math.abs(x);
  if (z < 7) {
    const top = (((((0.0352624965998911 * z + 0.700383064443688) * z + 6.37396220353165) * z + 33.912866078383) * z + 112.079291497871) * z + 221.213596169931) * z + 220.206867912376;
    const bottom = ((((((0.0883883476483184 * z + 1.75566716318264) * z + 16.064177579207) * z + 86.7807322029461) * z + 296.564248779674) * z + 637.333633378831) * z + 793.826512519948) * z + 440.413735824752;
    const tail = (Math.exp(-0.5 * z * z) * top) / bottom;
    return x > 0 ? 1 - tail : tail;
  }
  const [p, q] = gammaPQ(0.5, 0.5 * x * x);
  return x > 0 ? 0.5 + 0.5 * p : 0.5 * q;
}

export function normInv(p: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  if (p === 0.5) return 0;
  if (p > 0.5) return -normInv(1 - p);
  // Rational start (Abramowitz & Stegun 26.2.23), then Newton steps.
  const t = Math.sqrt(-2 * Math.log(p));
  let x = -(t - (2.515517 + 0.802853 * t + 0.010328 * t * t) / (1 + 1.432788 * t + 0.189269 * t * t + 0.001308 * t ** 3));
  for (let i = 0; i < 6; i++) {
    const step = (normCdf(x) - p) / normPdf(x);
    x -= step;
    if (Math.abs(step) < 1e-14) break;
  }
  return x;
}

// --- Student's t ----------------------------------------------------------

export const tPdf = (x: number, df: number) =>
  Math.exp(logGamma((df + 1) / 2) - logGamma(df / 2) - ((df + 1) / 2) * Math.log1p((x * x) / df)) / Math.sqrt(df * Math.PI);

export function tCdf(x: number, df: number): number {
  if (Math.abs(x) === Infinity) return x > 0 ? 1 : 0;
  const denominator = df + x * x;
  const tail = 0.5 * betaI(df / denominator, df / 2, 0.5, (x * x) / denominator);
  return x > 0 ? 1 - tail : tail;
}

export function tInv(p: number, df: number): number {
  if (p === 0.5) return 0;
  if (p < 0.5) return -tInv(1 - p, df);
  const cdf = (x: number) => tCdf(x, df);
  return invertIncreasing(cdf, p, 0, upperBracket(cdf, p));
}

// --- Chi-square -----------------------------------------------------------

export function chi2Pdf(x: number, df: number): number {
  if (x < 0) return 0;
  if (x === 0) return df < 2 ? Infinity : df === 2 ? 0.5 : 0;
  return Math.exp((df / 2 - 1) * Math.log(x) - x / 2 - (df / 2) * Math.LN2 - logGamma(df / 2));
}
export const chi2Cdf = (x: number, df: number) => gammaPQ(df / 2, x / 2)[0];
export const chi2Sf = (x: number, df: number) => gammaPQ(df / 2, x / 2)[1];
export function chi2Inv(p: number, df: number): number {
  const cdf = (x: number) => chi2Cdf(x, df);
  return invertIncreasing(cdf, p, 0, upperBracket(cdf, p));
}

// --- F --------------------------------------------------------------------

export function fPdf(x: number, d1: number, d2: number): number {
  if (x < 0) return 0;
  if (x === 0) return d1 < 2 ? Infinity : d1 === 2 ? 1 : 0;
  const logBeta = logGamma(d1 / 2) + logGamma(d2 / 2) - logGamma((d1 + d2) / 2);
  return Math.exp((d1 / 2) * Math.log(d1 / d2) + (d1 / 2 - 1) * Math.log(x) - ((d1 + d2) / 2) * Math.log1p((d1 * x) / d2) - logBeta);
}
export const fCdf = (x: number, d1: number, d2: number) => (x <= 0 ? 0 : betaI((d1 * x) / (d1 * x + d2), d1 / 2, d2 / 2, d2 / (d1 * x + d2)));
export const fSf = (x: number, d1: number, d2: number) => (x <= 0 ? 1 : x === Infinity ? 0 : betaI(d2 / (d1 * x + d2), d2 / 2, d1 / 2, (d1 * x) / (d1 * x + d2)));
export function fInv(p: number, d1: number, d2: number): number {
  const cdf = (x: number) => fCdf(x, d1, d2);
  return invertIncreasing(cdf, p, 0, upperBracket(cdf, p));
}

// --- Discrete -------------------------------------------------------------

export function binomialPmf(k: number, n: number, p: number): number {
  if (k < 0 || k > n) return 0;
  if (p === 0) return k === 0 ? 1 : 0;
  if (p === 1) return k === n ? 1 : 0;
  return Math.exp(logGamma(n + 1) - logGamma(k + 1) - logGamma(n - k + 1) + k * Math.log(p) + (n - k) * Math.log1p(-p));
}
export function binomialCdf(k: number, n: number, p: number): number {
  if (k < 0) return 0;
  if (k >= n) return 1;
  return betaI(1 - p, n - k, k + 1, p);
}
export const poissonPmf = (k: number, lambda: number) => (k < 0 ? 0 : Math.exp(k * Math.log(lambda) - lambda - logGamma(k + 1)));
export const poissonCdf = (k: number, lambda: number) => (k < 0 ? 0 : gammaPQ(k + 1, lambda)[1]);

// --- Descriptive ----------------------------------------------------------

export const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
export const mean = (xs: readonly number[]) => sum(xs) / xs.length;

// Sample covariance (n - 1 denominator).
export function covariance(xs: readonly number[], ys: readonly number[]): number {
  const mx = mean(xs);
  const my = mean(ys);
  let total = 0;
  for (let i = 0; i < xs.length; i++) total += (xs[i] - mx) * (ys[i] - my);
  return total / (xs.length - 1);
}
export const variance = (xs: readonly number[]) => covariance(xs, xs);
export const stdev = (xs: readonly number[]) => Math.sqrt(variance(xs));
export const correlation = (xs: readonly number[], ys: readonly number[]) => covariance(xs, ys) / (stdev(xs) * stdev(ys));

// Linear-interpolated quantile of an ascending array (the NumPy default).
export function quantileSorted(sorted: readonly number[], q: number): number {
  const position = (sorted.length - 1) * q;
  const low = Math.floor(position);
  const high = Math.ceil(position);
  return sorted[low] + (sorted[high] - sorted[low]) * (position - low);
}
