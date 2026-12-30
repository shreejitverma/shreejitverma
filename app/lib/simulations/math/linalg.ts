// Small dense linear algebra and ordinary least squares.

import { fSf, mean, tCdf } from './stats';

// Inverse by Gauss-Jordan elimination with partial pivoting; null when the
// matrix is singular to working precision relative to its own scale.
export function invert(matrix: readonly (readonly number[])[]): number[][] | null {
  const n = matrix.length;
  const a = matrix.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  const scale = matrix.map((row) => Math.max(...row.map(Math.abs)));
  if (scale.some((s) => s === 0)) return null;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
    if (Math.abs(a[pivot][col]) < 1e-12 * scale[pivot]) return null;
    [a[col], a[pivot]] = [a[pivot], a[col]];
    [scale[col], scale[pivot]] = [scale[pivot], scale[col]];
    const divisor = a[col][col];
    for (let j = 0; j < 2 * n; j++) a[col][j] /= divisor;
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = a[row][col];
      if (factor !== 0) for (let j = 0; j < 2 * n; j++) a[row][j] -= factor * a[col][j];
    }
  }
  return a.map((row) => row.slice(n));
}

export const dot = (a: readonly number[], b: readonly number[]) => a.reduce((total, value, i) => total + value * b[i], 0);
export const matVec = (m: readonly (readonly number[])[], v: readonly number[]) => m.map((row) => dot(row, v));

export interface OlsFit {
  coefficients: number[]; // intercept first
  standardErrors: number[];
  tStats: number[];
  pValues: number[]; // two-sided
  fitted: number[];
  residuals: number[];
  rSquared: number;
  adjustedRSquared: number;
  fStat: number;
  fPValue: number;
  residualStdError: number;
  sst: number;
  ssr: number; // explained
  sse: number; // residual
  dfModel: number;
  dfResidual: number;
  durbinWatson: number;
  vif: number[]; // one per predictor
}

// OLS with an intercept. `xs` holds one array per predictor. Predictors are
// standardized before solving so a volume in the millions beside a ratio near
// one does not ruin the conditioning; coefficients come back in raw units.
export function ols(y: readonly number[], xs: readonly (readonly number[])[]): OlsFit | null {
  const n = y.length;
  const k = xs.length;
  const dfResidual = n - k - 1;
  if (dfResidual < 1) return null;
  const means = xs.map(mean);
  const scales = xs.map((x, j) => Math.sqrt(x.reduce((total, value) => total + (value - means[j]) ** 2, 0)));
  if (scales.some((s) => !(s > 0))) return null;
  const z = xs.map((x, j) => x.map((value) => (value - means[j]) / scales[j]));
  const inverse = invert(z.map((a) => z.map((b) => dot(a, b))));
  if (!inverse) return null;
  const yMean = mean(y);
  const centered = y.map((value) => value - yMean);
  const slopes = matVec(inverse, z.map((column) => dot(column, centered)));
  const beta = slopes.map((b, j) => b / scales[j]);
  const intercept = yMean - dot(beta, means);
  const fitted = y.map((_, i) => intercept + beta.reduce((total, b, j) => total + b * xs[j][i], 0));
  const residuals = y.map((value, i) => value - fitted[i]);
  const sse = dot(residuals, residuals);
  const sst = dot(centered, centered);
  if (!(sst > 0)) return null;
  const ssr = sst - sse;
  const mse = sse / dfResidual;
  const interceptVariance = mse * (1 / n + means.reduce((total, mi, i) => total + means.reduce((t, mj, j) => t + (mi * mj * inverse[i][j]) / (scales[i] * scales[j]), 0), 0));
  const standardErrors = [Math.sqrt(interceptVariance), ...beta.map((_, j) => Math.sqrt(mse * inverse[j][j]) / scales[j])];
  const coefficients = [intercept, ...beta];
  const tStats = coefficients.map((c, i) => (c === 0 ? 0 : c / standardErrors[i]));
  const fStat = ssr / k / mse;
  let successive = 0;
  for (let i = 1; i < n; i++) successive += (residuals[i] - residuals[i - 1]) ** 2;
  return {
    coefficients, standardErrors, tStats,
    pValues: tStats.map((t) => 2 * tCdf(-Math.abs(t), dfResidual)),
    fitted, residuals,
    rSquared: ssr / sst,
    adjustedRSquared: 1 - (sse / dfResidual) / (sst / (n - 1)),
    fStat, fPValue: fSf(fStat, k, dfResidual),
    residualStdError: Math.sqrt(mse), sst, ssr, sse, dfModel: k, dfResidual,
    durbinWatson: successive / sse,
    vif: inverse.map((row, j) => row[j]),
  };
}
