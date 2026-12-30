import { DATA_INPUTS, TAILS, curve, histogram, near, rejectionChart } from './shared';
import { SAMPLE_NOTE, loadData, requireVariation } from '../data';
import { choice, int, num, pct, rows } from '../fields';
import { metric as m, n, p, range } from '../format';
import { ols } from '../math/linalg';
import {
  binomialCdf, binomialPmf, chi2Cdf, chi2Inv, chi2Pdf, chi2Sf, fInv, fPdf, fSf, normCdf, normInv, normPdf,
  poissonCdf, poissonPmf, sum, tCdf, tInv, tPdf,
} from '../math/stats';
import { InputError, define, type Result } from '../types';

const ALPHA = { help: 'Probability of rejecting a true null hypothesis.', min: 0.01, max: 50, step: 0.5 };

function decision(pValue: number, alpha: number): Result['verdict'] {
  const reject = pValue < alpha;
  // Enough digits that a p-value beside the threshold never prints as the threshold.
  let digits = reject ? 4 : 2;
  while (digits < 12 && p(pValue, digits) === p(alpha, digits)) digits++;
  const share = p(pValue, digits);
  return {
    tone: reject ? 'good' : 'neutral',
    title: reject ? 'Reject the null hypothesis' : 'Do not reject the null hypothesis',
    text: reject
      ? `A result this extreme would occur ${share === '0%' ? 'less than 0.0001%' : share} of the time if the null were true, below the ${p(alpha, 4)} threshold.`
      : `A result this extreme would occur ${share} of the time even if the null were true. That is not evidence the null is correct.`,
  };
}

// A figure for a worked step, never rounded to zero.
const exact = (x: number) => (x === 0 || Math.abs(x) >= 1e-3 ? n(x, 6) : x.toExponential(3));

// Critical region and p-value for a symmetric statistic.
function symmetric(stat: number, tail: keyof typeof TAILS, alpha: number, cdf: (x: number) => number, inv: (q: number) => number) {
  if (tail === 'two') {
    const c = inv(1 - alpha / 2);
    return { pValue: Math.min(1, 2 * cdf(-Math.abs(stat))), critical: { from: -c, to: c }, text: `±${n(c)}` };
  }
  if (tail === 'right') return { pValue: cdf(-stat), critical: { to: inv(1 - alpha) }, text: n(inv(1 - alpha)) };
  return { pValue: cdf(stat), critical: { from: inv(alpha) }, text: n(inv(alpha)) };
}

export const statistics = [
  define({
    slug: 'z-test',
    about: 'Tests a mean or a proportion when the population variance is known or the sample is large. Covers one-sample and two-sample means, a single proportion, and an A/B comparison of two proportions.',
    inputs: {
      mode: choice('Test', 'mean1', { mean1: 'One mean', mean2: 'Two means', prop1: 'One proportion', prop2: 'Two proportions (A/B)' }),
      x1: num('Sample mean', 103.2, { when: (v) => String(v.mode).startsWith('mean') }),
      s1: num('Population standard deviation', 15, { min: 1e-9, when: (v) => String(v.mode).startsWith('mean') }),
      p1: pct('Sample proportion', 11.8, { when: (v) => String(v.mode).startsWith('prop') }),
      n1: int('Sample size', 200, { min: 2 }),
      x2: num('Second sample mean', 100, { when: (v) => v.mode === 'mean2' }),
      s2: num('Second standard deviation', 14, { min: 1e-9, when: (v) => v.mode === 'mean2' }),
      p2: pct('Second sample proportion', 10, { when: (v) => v.mode === 'prop2' }),
      n2: int('Second sample size', 200, { min: 2, when: (v) => String(v.mode).endsWith('2') }),
      h0: num('Null value or difference', 100, { help: 'The mean under the null. For two means, the hypothesized difference (usually 0).', when: (v) => String(v.mode).startsWith('mean') }),
      p0: pct('Null proportion', 10, { when: (v) => v.mode === 'prop1' }),
      tail: choice('Alternative', 'two', TAILS),
      alpha: pct('Significance level', 5, ALPHA),
    },
    presets: [
      { name: 'Conversion A/B test', values: { mode: 'prop2', p1: 11.8, n1: 12000, p2: 10.9, n2: 12000 } },
      { name: 'Process mean shift', values: { mode: 'mean1', x1: 103.2, s1: 15, n1: 200, h0: 100 } },
      { name: 'Two desks, same mean?', values: { mode: 'mean2', x1: 12.4, s1: 6, n1: 250, x2: 11.1, s2: 7.5, n2: 260, h0: 0 } },
    ],
    compute: (v) => {
      const alpha = v.alpha / 100;
      let estimate: number, se: number, h0: number, seInterval: number;
      const nullRate = v.mode === 'prop1' ? v.p0 / 100 : (v.p1 * v.n1 + v.p2 * v.n2) / (100 * (v.n1 + v.n2));
      if (v.mode === 'mean1') [estimate, se, h0] = [v.x1, v.s1 / Math.sqrt(v.n1), v.h0];
      else if (v.mode === 'mean2') [estimate, se, h0] = [v.x1 - v.x2, Math.sqrt(v.s1 ** 2 / v.n1 + v.s2 ** 2 / v.n2), v.h0];
      else if (v.mode === 'prop1') [estimate, se, h0] = [v.p1 / 100, Math.sqrt((nullRate * (1 - nullRate)) / v.n1), nullRate];
      else [estimate, se, h0] = [(v.p1 - v.p2) / 100, Math.sqrt(nullRate * (1 - nullRate) * (1 / v.n1 + 1 / v.n2)), 0];
      if (!(se > 0)) throw new InputError('The standard error is zero, so the test is undefined. Use proportions strictly between 0% and 100%.');
      const proportion = v.mode.startsWith('prop');
      // Intervals use the sample's own variance, not the null's.
      if (v.mode === 'prop1') seInterval = Math.sqrt((estimate * (1 - estimate)) / v.n1);
      else if (v.mode === 'prop2') seInterval = Math.sqrt(((v.p1 / 100) * (1 - v.p1 / 100)) / v.n1 + ((v.p2 / 100) * (1 - v.p2 / 100)) / v.n2);
      else seInterval = se;
      const z = (estimate - h0) / se;
      const test = symmetric(z, v.tail, alpha, normCdf, normInv);
      const half = normInv(1 - alpha / 2) * seInterval;
      const format = proportion ? 'pct' : 'num';
      const small = proportion && (v.mode === 'prop1' ? v.n1 : Math.min(v.n1, v.n2)) * Math.min(nullRate, 1 - nullRate) < 10 - 1e-9;
      return {
        headline: m('z', 'Z statistic', z, 'num'),
        metrics: [
          m('p', 'P-value', test.pValue, 'pct4', 'Chance of a statistic at least this extreme under the null'),
          m('crit', 'Critical value', test.text, 'num'),
          m('est', v.mode.endsWith('2') ? 'Estimated difference' : 'Estimate', estimate, format),
          m('se', 'Standard error', se, format),
          m('lo', `${p(1 - alpha, 4)} interval, low`, estimate - half, format),
          m('hi', `${p(1 - alpha, 4)} interval, high`, estimate + half, format),
        ],
        verdict: decision(test.pValue, alpha),
        charts: [rejectionChart('Standard normal under the null', normPdf, -4, 4, z, test.critical)],
        steps: [
          { label: 'Standard error', formula: v.mode === 'mean1' ? 'sigma / sqrt(n)' : v.mode === 'mean2' ? 'sqrt(s1^2/n1 + s2^2/n2)' : v.mode === 'prop1' ? 'sqrt(p0(1 - p0)/n)' : 'sqrt(p(1 - p)(1/n1 + 1/n2)), pooled p', calc: exact(se) },
          { label: 'Statistic', formula: 'z = (estimate - null) / SE', calc: `(${exact(estimate)} - ${exact(h0)}) / ${exact(se)} = ${n(z)}` },
        ],
        warnings: small ? [`Fewer than 10 expected successes or failures${v.mode === 'prop2' ? ' in a group' : ''}: the normal approximation is unreliable. Use ${v.mode === 'prop2' ? 'Fisher’s exact test' : 'an exact binomial test'}.`] : [],
      };
    },
    formulas: [
      { name: 'One mean', expr: 'z = (x̄ - μ₀) / (σ / √n)' },
      { name: 'Two proportions', expr: 'z = (p̂₁ - p̂₂) / √( p̂(1 - p̂)(1/n₁ + 1/n₂) )' },
    ],
    insights: ['A p-value is not the probability that the null is true. It measures how surprising the data is if it were.', 'With large samples tiny effects become significant. Read the confidence interval for size, not just the verdict.', 'If you peek at an A/B test repeatedly and stop when it looks good, the real false-positive rate is far above the stated level.'],
    assumptions: ['Independent observations.', 'Known variance, or samples large enough (30 or more) that the estimate stands in for it.', 'For proportions, at least 10 expected successes and failures per group.'],
  }),

  define({
    slug: 't-test',
    about: 'Tests means when the variance is estimated from the sample. Includes the one-sample, paired, and Welch two-sample versions; Welch does not assume equal variances, so it is the safe default.',
    inputs: {
      mode: choice('Test', 'one', { one: 'One sample', paired: 'Paired differences', welch: 'Two samples (Welch)', pooled: 'Two samples (equal variance)' }),
      x1: num('Sample mean', 0.8, { help: 'For a paired test, the mean of the differences.' }),
      s1: num('Sample standard deviation', 2.4, { min: 1e-9 }),
      n1: int('Sample size', 24, { min: 2 }),
      x2: num('Second sample mean', 0.1, { when: (v) => v.mode === 'welch' || v.mode === 'pooled' }),
      s2: num('Second standard deviation', 2.1, { min: 1e-9, when: (v) => v.mode === 'welch' || v.mode === 'pooled' }),
      n2: int('Second sample size', 30, { min: 2, when: (v) => v.mode === 'welch' || v.mode === 'pooled' }),
      h0: num('Null value or difference', 0),
      tail: choice('Alternative', 'two', TAILS),
      alpha: pct('Significance level', 5, ALPHA),
    },
    presets: [
      { name: 'Is this strategy’s mean return real?', values: { mode: 'one', x1: 0.8, s1: 2.4, n1: 36, h0: 0, tail: 'right' } },
      { name: 'Before vs after', values: { mode: 'paired', x1: -1.9, s1: 3.1, n1: 18 } },
      { name: 'Unequal variances', values: { mode: 'welch', x1: 5.2, s1: 1.1, n1: 15, x2: 4.1, s2: 3.4, n2: 40 } },
    ],
    compute: (v) => {
      const alpha = v.alpha / 100;
      const two = v.mode === 'welch' || v.mode === 'pooled';
      const a = v.s1 ** 2 / v.n1;
      const b = v.s2 ** 2 / v.n2;
      const pooledVariance = ((v.n1 - 1) * v.s1 ** 2 + (v.n2 - 1) * v.s2 ** 2) / (v.n1 + v.n2 - 2);
      const se = !two ? Math.sqrt(a) : v.mode === 'welch' ? Math.sqrt(a + b) : Math.sqrt(pooledVariance * (1 / v.n1 + 1 / v.n2));
      const df = !two ? v.n1 - 1 : v.mode === 'welch' ? (a + b) ** 2 / (a ** 2 / (v.n1 - 1) + b ** 2 / (v.n2 - 1)) : v.n1 + v.n2 - 2;
      const estimate = two ? v.x1 - v.x2 : v.x1;
      const t = (estimate - v.h0) / se;
      const test = symmetric(t, v.tail, alpha, (x) => tCdf(x, df), (q) => tInv(q, df));
      const half = tInv(1 - alpha / 2, df) * se;
      const spread = two ? Math.sqrt(pooledVariance) : v.s1;
      const alphas = [0.1, 0.05, 0.025, 0.01, 0.005, 0.0005];
      const dfs = [...new Set([1, 2, 5, 10, 20, 30, 60, 120, Math.max(1, Math.round(df))])].sort((x, y) => x - y);
      return {
        headline: m('t', 'T statistic', t, 'num'),
        metrics: [
          m('p', 'P-value', test.pValue, 'pct4'),
          m('df', 'Degrees of freedom', df, 'num2', v.mode === 'welch' ? 'Welch-Satterthwaite approximation' : undefined),
          m('crit', 'Critical value', test.text, 'num'),
          m('d', 'Effect size (Cohen’s d)', (estimate - v.h0) / spread, 'num2', 'Rough guide: 0.2 small, 0.5 medium, 0.8 large'),
          m('lo', `${p(1 - alpha, 4)} interval, low`, estimate - half, 'num'),
          m('hi', `${p(1 - alpha, 4)} interval, high`, estimate + half, 'num'),
        ],
        verdict: decision(test.pValue, alpha),
        charts: [rejectionChart(`Student t with ${n(df, 1)} degrees of freedom`, (x) => tPdf(x, df), -5, 5, t, test.critical)],
        tables: [{
          title: 'Upper-tail critical values', columns: [{ label: 'df', format: 'int' }, ...alphas.map((q) => ({ label: String(q), format: 'num' as const }))],
          rows: dfs.map((d) => [d, ...alphas.map((q) => tInv(1 - q, d))]), highlight: [dfs.indexOf(Math.max(1, Math.round(df)))],
        }],
        steps: [
          { label: 'Standard error', formula: two ? (v.mode === 'welch' ? '√(s₁²/n₁ + s₂²/n₂)' : '√(sₚ²(1/n₁ + 1/n₂))') : 's / √n', calc: exact(se) },
          { label: 'Statistic', formula: 't = (estimate - null) / SE', calc: `(${exact(estimate)} - ${exact(v.h0)}) / ${exact(se)} = ${n(t)}` },
        ],
      };
    },
    formulas: [{ name: 'One sample', expr: 't = (x̄ - μ₀) / (s / √n),  df = n - 1' }, { name: 'Welch', expr: 't = (x̄₁ - x̄₂) / √(s₁²/n₁ + s₂²/n₂)' }],
    insights: ['An annualized Sharpe ratio times √years is approximately this t-statistic, so a Sharpe of 1 needs about four years of data to clear t = 2.', 'If you tried many strategies, a t of 2 means little. Harvey, Liu and Zhu argue for a hurdle above 3 in factor research.', 'The t converges to the normal as degrees of freedom grow; past 60 the critical values barely differ.'],
    assumptions: ['Independent observations. Autocorrelated returns overstate significance; use Newey-West errors there.', 'Roughly normal data, or a sample large enough for the central limit theorem.'],
  }),

  define({
    slug: 'chi-square-test',
    about: 'Tests whether two categorical variables are independent, whether counts match an expected mix, or whether a variance equals a claimed value.',
    inputs: {
      mode: choice('Test', 'independence', { independence: 'Independence (two groups)', fit: 'Goodness of fit', variance: 'Single variance' }),
      counts: rows('Observed counts', { label: { label: 'Category', type: 'text' }, a: { label: 'Group A', type: 'number', min: 0 }, b: { label: 'Group B', type: 'number', min: 0 } },
        [{ label: 'Downgraded', a: 18, b: 34 }, { label: 'Unchanged', a: 142, b: 131 }, { label: 'Upgraded', a: 40, b: 35 }],
        { minRows: 2, maxRows: 10, help: 'For goodness of fit, Group A is observed and Group B is the expected mix in any units.', when: (v) => v.mode !== 'variance' }),
      s: num('Sample standard deviation', 1.8, { min: 0, when: (v) => v.mode === 'variance' }),
      sigma0: num('Claimed standard deviation', 1.5, { min: 1e-9, when: (v) => v.mode === 'variance' }),
      size: int('Sample size', 40, { min: 2, when: (v) => v.mode === 'variance' }),
      alpha: pct('Significance level', 5, ALPHA),
    },
    presets: [
      { name: 'Rating migration by sector', values: { mode: 'independence' } },
      { name: 'Is volatility above target?', values: { mode: 'variance', s: 1.8, sigma0: 1.5, size: 60 } },
      { name: 'Benford first digits', values: { mode: 'fit', counts: [[1, 290, 30.1], [2, 181, 17.6], [3, 118, 12.5], [4, 99, 9.7], [5, 74, 7.9], [6, 71, 6.7], [7, 61, 5.8], [8, 48, 5.1], [9, 58, 4.6]].map(([d, a, b]) => ({ label: String(d), a, b })) } },
    ],
    compute: (v) => {
      const alpha = v.alpha / 100;
      let stat = 0;
      let df: number;
      let table: NonNullable<Result['tables']> = [];
      const warnings: string[] = [];
      let cramer: number | null = null;
      if (v.mode === 'variance') {
        df = v.size - 1;
        stat = (df * v.s ** 2) / v.sigma0 ** 2;
      } else {
        const totalA = sum(v.counts.map((r) => r.a));
        const totalB = sum(v.counts.map((r) => r.b));
        if (!(totalA > 0 && totalB > 0)) throw new InputError('Each group needs at least one observation.', 'counts');
        df = v.counts.length - 1;
        const cells = v.counts.map((r) => {
          if (v.mode === 'fit') {
            const expected = (r.b / totalB) * totalA;
            if (expected === 0) throw new InputError('Every category needs an expected share above zero.', 'counts');
            return { label: r.label, parts: [[r.a, expected]] };
          }
          const rowTotal = r.a + r.b;
          if (rowTotal === 0) throw new InputError('Remove categories with no observations.', 'counts');
          return { label: r.label, parts: [[r.a, (rowTotal * totalA) / (totalA + totalB)], [r.b, (rowTotal * totalB) / (totalA + totalB)]] };
        });
        const contributions = cells.map((c) => c.parts.reduce((t, [o, e]) => t + (o - e) ** 2 / e, 0));
        stat = sum(contributions);
        if (cells.some((c) => c.parts.some(([, e]) => e < 5 && !near(e, 5)))) warnings.push('An expected count is below 5, so the chi-square approximation is weak. Merge sparse categories or use Fisher’s exact test.');
        if (v.mode === 'independence') cramer = Math.sqrt(stat / (totalA + totalB));
        table = [{
          title: 'Observed against expected',
          columns: [{ label: 'Category' }, { label: 'Observed A', format: 'num2' }, { label: 'Expected A', format: 'num2' }, ...(v.mode === 'independence' ? [{ label: 'Observed B', format: 'num2' as const }, { label: 'Expected B', format: 'num2' as const }] : []), { label: 'Contribution', format: 'num' }],
          rows: cells.map((c, i) => [c.label, ...c.parts.flat(), contributions[i]]),
        }];
      }
      const pValue = chi2Sf(stat, df);
      const critical = chi2Inv(1 - alpha, df);
      return {
        headline: m('chi2', 'Chi-square statistic', stat, 'num'),
        metrics: [m('p', 'P-value (right tail)', pValue, 'pct4'), m('df', 'Degrees of freedom', df, 'int'), m('crit', 'Critical value', critical, 'num'),
          ...(cramer !== null ? [m('v', 'Cramér’s V', cramer, 'num2', 'Strength of association from 0 to 1')] : []),
          ...(v.mode === 'variance' ? [m('left', 'P-value (left tail)', chi2Cdf(stat, df), 'pct4', 'For testing whether variance is below the claim')] : [])],
        verdict: decision(pValue, alpha),
        charts: [rejectionChart(`Chi-square with ${df} degrees of freedom`, (x) => chi2Pdf(x, df), df <= 2 ? 0.05 : 0, chi2Inv(0.999, df), stat, { to: critical })],
        tables: table, warnings,
      };
    },
    formulas: [{ name: 'Counts', expr: 'χ² = Σ (O - E)² / E' }, { name: 'Variance', expr: 'χ² = (n - 1)s² / σ₀²' }],
    insights: ['The statistic says whether an association exists, not how strong it is. Cramér’s V answers that.', 'The contribution column shows which category drives the result.', 'VaR backtesting uses the same distribution: the Kupiec test compares its likelihood ratio with a chi-square with one degree of freedom.'],
    assumptions: ['Independent observations, each counted once.', 'Expected counts of at least 5 in most cells.', 'The variance test needs normal data and is sensitive to fat tails.'],
  }),

  define({
    slug: 'f-test',
    about: 'Compares two variances, or runs a one-way ANOVA from group summaries to test whether several means are equal.',
    inputs: {
      mode: choice('Test', 'variance', { variance: 'Two variances', anova: 'One-way ANOVA' }),
      s1: num('First standard deviation', 2.8, { min: 1e-9, when: (v) => v.mode === 'variance' }),
      n1: int('First sample size', 25, { min: 2, when: (v) => v.mode === 'variance' }),
      s2: num('Second standard deviation', 1.9, { min: 1e-9, when: (v) => v.mode === 'variance' }),
      n2: int('Second sample size', 31, { min: 2, when: (v) => v.mode === 'variance' }),
      tail: choice('Alternative', 'right', { right: 'First variance is larger', two: 'Variances differ' }, { when: (v) => v.mode === 'variance' }),
      groups: rows('Groups', { label: { label: 'Group', type: 'text' }, mean: { label: 'Mean', type: 'number' }, sd: { label: 'Std dev', type: 'number', min: 0 }, size: { label: 'Size', type: 'number', min: 2 } },
        [{ label: 'Value', mean: 0.9, sd: 2.1, size: 60 }, { label: 'Momentum', mean: 1.6, sd: 2.6, size: 60 }, { label: 'Quality', mean: 0.7, sd: 1.8, size: 60 }],
        { minRows: 2, maxRows: 8, when: (v) => v.mode === 'anova' }),
      alpha: pct('Significance level', 5, ALPHA),
    },
    presets: [{ name: 'Did volatility change regime?', values: { mode: 'variance', s1: 1.42, n1: 63, s2: 0.95, n2: 63, tail: 'two' } }, { name: 'Do factor means differ?', values: { mode: 'anova' } }],
    compute: (v) => {
      const alpha = v.alpha / 100;
      let f: number, d1: number, d2: number;
      let tables: Result['tables'] = [];
      if (v.mode === 'variance') [f, d1, d2] = [v.s1 ** 2 / v.s2 ** 2, v.n1 - 1, v.n2 - 1];
      else {
        const total = sum(v.groups.map((g) => g.size));
        const grand = sum(v.groups.map((g) => g.mean * g.size)) / total;
        const between = sum(v.groups.map((g) => g.size * (g.mean - grand) ** 2));
        const within = sum(v.groups.map((g) => (g.size - 1) * g.sd ** 2));
        if (!(within > 0)) throw new InputError('At least one group needs a standard deviation above zero.', 'groups');
        [d1, d2] = [v.groups.length - 1, total - v.groups.length];
        f = between / d1 / (within / d2);
        tables = [{ title: 'ANOVA table', columns: [{ label: 'Source' }, { label: 'Sum of squares', format: 'num' }, { label: 'df', format: 'int' }, { label: 'Mean square', format: 'num' }], rows: [['Between groups', between, d1, between / d1], ['Within groups', within, d2, within / d2], ['Total', between + within, total - 1, null]] }];
      }
      const two = v.mode === 'variance' && v.tail === 'two';
      const right = fSf(f, d1, d2);
      const pValue = two ? Math.min(1, 2 * Math.min(right, 1 - right)) : right;
      const upper = fInv(1 - alpha / (two ? 2 : 1), d1, d2);
      const lower = two ? fInv(alpha / 2, d1, d2) : undefined;
      return {
        headline: m('f', 'F statistic', f, 'num'),
        metrics: [m('p', 'P-value', pValue, 'pct4'), m('crit', 'Upper critical value', upper, 'num'), ...(lower !== undefined ? [m('low', 'Lower critical value', lower, 'num')] : []), m('d1', 'Numerator df', d1, 'int'), m('d2', 'Denominator df', d2, 'int')],
        verdict: decision(pValue, alpha),
        charts: [rejectionChart(`F distribution (${d1}, ${d2})`, (x) => fPdf(x, d1, d2), d1 <= 2 ? 0.02 : 0, Math.max(4, fInv(0.995, d1, d2)), f, { from: lower, to: upper })],
        tables,
        steps: [{ label: 'Statistic', formula: v.mode === 'variance' ? 'F = s₁² / s₂²' : 'F = MS between / MS within', calc: n(f) }],
      };
    },
    formulas: [{ name: 'Two variances', expr: 'F = s₁² / s₂²,  df = (n₁ - 1, n₂ - 1)' }, { name: 'ANOVA', expr: 'F = [SSB / (k - 1)] / [SSW / (N - k)]' }],
    insights: ['ANOVA says at least one mean differs. It does not say which; follow up with corrected pairwise tests.', 'The overall F-test in a regression is this same test: explained against unexplained variance.'],
    assumptions: ['Normal data. The variance ratio is very sensitive to fat tails, which returns have; Levene’s test is more robust.', 'ANOVA assumes similar variances across groups.'],
  }),

  define({
    slug: 'normal-and-t-distributions',
    about: 'Finds the probability between two values, or the value at a given percentile, for a normal or Student t distribution, and shows how much fatter the t tails are.',
    inputs: {
      family: choice('Distribution', 'normal', { normal: 'Normal', t: 'Student t (location-scale)' }),
      mu: num('Mean', 0),
      sigma: num('Scale', 1, { min: 1e-9, help: 'The standard deviation for the normal. For the t it is the scale; the standard deviation is larger.' }),
      df: num('Degrees of freedom', 4, { min: 0.5, max: 1000, step: 1, when: (v) => v.family === 't' }),
      a: num('Lower value', -1.96),
      b: num('Upper value', 1.96),
      q: pct('Percentile to look up', 99, { min: 0.0001, max: 99.9999, step: 0.5 }),
    },
    presets: [{ name: '95% central region', values: { family: 'normal', a: -1.96, b: 1.96 } }, { name: 'Fat-tailed daily returns (%)', values: { family: 't', mu: 0.04, sigma: 0.85, df: 4, a: -3, b: 3, q: 1 } }, { name: 'IQ above 130', values: { family: 'normal', mu: 100, sigma: 15, a: 130, b: 200 } }],
    compute: (v) => {
      if (v.a >= v.b) throw new InputError('The upper value must be above the lower value.', 'b');
      const t = v.family === 't';
      const z = (x: number) => (x - v.mu) / v.sigma;
      const cdf = (x: number) => (t ? tCdf(z(x), v.df) : normCdf(z(x)));
      const pdf = (x: number) => (t ? tPdf(z(x), v.df) : normPdf(z(x))) / v.sigma;
      const quantile = v.mu + v.sigma * (t ? tInv(v.q / 100, v.df) : normInv(v.q / 100));
      const inside = cdf(v.b) - cdf(v.a);
      const lo = Math.min(v.mu - 4.5 * v.sigma, v.a);
      const hi = Math.max(v.mu + 4.5 * v.sigma, v.b);
      const multiples = [1, 2, 3, 4, 5, 6];
      return {
        headline: m('inside', 'Probability between the two values', inside, 'pct4'),
        metrics: [m('below', 'Probability below', cdf(v.a), 'pct4'), m('above', 'Probability above', t ? tCdf(-z(v.b), v.df) : normCdf(-z(v.b)), 'pct4'), m('q', `Value at percentile ${n(v.q)}`, quantile, 'num'),
          m('sd', 'Standard deviation', t ? (v.df > 2 ? v.sigma * Math.sqrt(v.df / (v.df - 2)) : null) : v.sigma, 'num', t && v.df <= 2 ? 'Infinite or undefined at 2 or fewer degrees of freedom' : undefined),
          m('pa', 'Density at the lower value', pdf(v.a), 'num'), m('kurt', 'Excess kurtosis', t ? (v.df > 4 ? 6 / (v.df - 4) : null) : 0, 'num2', t && v.df <= 4 ? 'Infinite or undefined at 4 or fewer degrees of freedom' : undefined)],
        charts: [
          { type: 'line', title: 'Density', x: { label: 'Value', format: 'num2' }, y: { label: 'Density', format: 'num', zero: true }, series: [{ name: t ? `Student t, ${n(v.df)} df` : 'Normal', points: curve(pdf, lo, hi, 301) }, ...(t ? [{ name: 'Normal, same scale', points: curve((x) => normPdf(z(x)) / v.sigma, lo, hi, 301), muted: true }] : [])], shade: [{ from: v.a, to: v.b, label: 'Inside' }] },
          { type: 'line', title: 'Cumulative probability', x: { label: 'Value', format: 'num2' }, y: { label: 'P(X ≤ x)', format: 'pct', min: 0, max: 1 }, series: [{ name: 'CDF', points: curve(cdf, lo, hi) }], refs: [{ axis: 'x', value: quantile, label: `Percentile ${n(v.q)}` }] },
        ],
        tables: [{ title: 'Two-sided tail probability by distance from the center', columns: [{ label: 'Scale units', format: 'int' }, { label: 'Normal', format: 'pct4' }, { label: t ? `t, ${n(v.df)} df` : 't, 4 df', format: 'pct4' }], rows: multiples.map((k) => [k, 2 * normCdf(-k), 2 * tCdf(-k, t ? v.df : 4)]) }],
      };
    },
    formulas: [{ name: 'Standardize', expr: 'z = (x - μ) / σ' }, { name: 'Interval', expr: 'P(a < X < b) = F(b) - F(a)' }],
    insights: ['A 5-sigma day is a once-in-several-thousand-years event under the normal. Under a t with 4 degrees of freedom it happens every couple of years, which matches markets far better.', 'With 1 degree of freedom the t is the Cauchy distribution: it has no mean and averaging does not help.'],
    assumptions: ['Observations are independent draws from one distribution. Volatility clustering in returns breaks this.'],
  }),

  define({
    slug: 'probability-distributions',
    about: 'Explore the Bernoulli, binomial, Poisson, and exponential distributions: point and cumulative probabilities, mean, variance, and shape.',
    inputs: {
      dist: choice('Distribution', 'binomial', { bernoulli: 'Bernoulli', binomial: 'Binomial', poisson: 'Poisson', exponential: 'Exponential' }),
      n: int('Number of trials', 40, { min: 1, max: 1000, when: (v) => v.dist === 'binomial' }),
      p: pct('Success probability', 40, { when: (v) => v.dist === 'bernoulli' || v.dist === 'binomial' }),
      lambda: num('Rate (λ)', 4, { min: 0.001, max: 500, when: (v) => v.dist === 'poisson' || v.dist === 'exponential' }),
      k: int('Number of successes or events', 15, { max: 2000, when: (v) => v.dist !== 'exponential' }),
      x: num('Waiting time', 0.25, { min: 0, max: 1e6, when: (v) => v.dist === 'exponential' }),
    },
    presets: [
      { name: '100-loan pool, 2% default', values: { dist: 'binomial', n: 100, p: 2, k: 4 } },
      { name: 'Order arrivals, 12 per second', values: { dist: 'poisson', lambda: 12, k: 18 } },
      { name: 'Time to next trade', values: { dist: 'exponential', lambda: 3, x: 0.5 } },
      { name: 'VaR exceptions in 250 days', values: { dist: 'binomial', n: 250, p: 1, k: 4 } },
    ],
    compute: (v) => {
      const chance = v.p / 100;
      if (v.dist === 'exponential') {
        const cdf = -Math.expm1(-v.lambda * v.x);
        return {
          headline: m('cdf', `P(wait ≤ ${n(v.x)})`, cdf, 'pct4'),
          metrics: [m('sf', `P(wait > ${n(v.x)})`, 1 - cdf, 'pct4'), m('pdf', 'Density', v.lambda * Math.exp(-v.lambda * v.x), 'num'), m('mean', 'Mean wait', 1 / v.lambda, 'num'), m('sd', 'Standard deviation', 1 / v.lambda, 'num'), m('median', 'Median wait', Math.LN2 / v.lambda, 'num')],
          charts: [{ type: 'line', title: 'Exponential density', x: { label: 'Waiting time', format: 'num' }, y: { label: 'Density', format: 'num', zero: true }, series: [{ name: 'Density', points: curve((x) => v.lambda * Math.exp(-v.lambda * x), 0, Math.max(6 / v.lambda, v.x * 1.1)) }], shade: [{ from: 0, to: v.x, label: 'P(wait ≤ x)' }] }],
        };
      }
      const trials = v.dist === 'bernoulli' ? 1 : v.n;
      const poisson = v.dist === 'poisson';
      if (!poisson && v.k > trials) throw new InputError(`Successes cannot exceed the ${trials} trial${trials === 1 ? '' : 's'}.`, 'k');
      const pmf = (k: number) => (poisson ? poissonPmf(k, v.lambda) : binomialPmf(k, trials, chance));
      const cdf = (k: number) => (poisson ? poissonCdf(k, v.lambda) : binomialCdf(k, trials, chance));
      const mean = poisson ? v.lambda : trials * chance;
      const variance = poisson ? v.lambda : trials * chance * (1 - chance);
      const sd = Math.sqrt(variance);
      const from = Math.max(0, Math.floor(Math.min(mean - 4 * sd, v.k)));
      const to = Math.min(poisson ? Infinity : trials, Math.ceil(Math.max(mean + 4 * sd, v.k, 1)));
      const ks = range(from, to);
      return {
        headline: m('pmf', `P(X = ${v.k})`, pmf(v.k), 'pct4'),
        metrics: [m('cdf', `P(X ≤ ${v.k})`, cdf(v.k), 'pct4'), m('sf', `P(X ≥ ${v.k})`, v.k === 0 ? 1 : 1 - cdf(v.k - 1), 'pct4'), m('mean', 'Mean', mean, 'num'), m('var', 'Variance', variance, 'num'), m('sd', 'Standard deviation', sd, 'num'), m('skew', 'Skewness', sd === 0 ? null : poisson ? 1 / sd : (1 - 2 * chance) / sd, 'num2')],
        charts: [
          { type: 'bar', title: 'Probability of each outcome', x: { label: 'Outcome' }, y: { label: 'Probability', format: 'pct' }, categories: ks.map(String), series: [{ name: 'P(X = k)', values: ks.map(pmf) }] },
          { type: 'line', title: 'Cumulative probability', x: { label: 'Outcome', format: 'int' }, y: { label: 'P(X ≤ k)', format: 'pct', min: 0, max: 1 }, series: [{ name: 'CDF', points: ks.map((k) => [k, cdf(k)]), step: true }], refs: [{ axis: 'x', value: v.k, label: `k = ${v.k}` }] },
        ],
      };
    },
    formulas: [{ name: 'Binomial', expr: 'P(X = k) = C(n, k) pᵏ (1 - p)ⁿ⁻ᵏ' }, { name: 'Poisson', expr: 'P(X = k) = λᵏ e^(-λ) / k!' }, { name: 'Exponential', expr: 'F(x) = 1 - e^(-λx)' }],
    insights: ['A Poisson process has exponential waiting times: count the events or time the gaps, it is the same model.', 'The exponential is memoryless. Having waited an hour tells you nothing about the next arrival.', 'The binomial assumes independence. Real defaults cluster, which is why the tail of a loan pool is much fatter than this chart.'],
    assumptions: ['Trials are independent with a constant probability or rate.'],
  }),

  define({
    slug: 'multiple-regression',
    about: 'Ordinary least squares with an intercept: the first column is regressed on the others. Gives coefficients, standard errors, fit statistics, and the residual checks that tell you whether to trust them.',
    inputs: {
      ...DATA_INPUTS,
      y: int('Dependent column', 2, { min: 1, max: 8, group: 'Model', help: 'Column number, not counting a date column. The rest become predictors.' }),
      observations: int('Most recent observations', 250, { min: 10, max: 5000, group: 'Model' }),
      transform: choice('Model on', 'returns', { returns: 'Period returns', levels: 'Price levels' }, { group: 'Model' }),
      alpha: pct('Significance level', 5, { ...ALPHA, group: 'Model' }),
    },
    presets: [{ name: 'Factor exposure', values: { y: 2, transform: 'returns', observations: 250 } }, { name: 'Spurious levels regression', values: { y: 3, transform: 'levels', observations: 250 } }],
    compute: (v) => {
      const data = loadData(v.csv, v.csvKind, 2);
      if (v.y > data.names.length) throw new InputError(`The data has ${data.names.length} columns.`, 'y');
      const source = (v.transform === 'levels' ? data.prices : data.returns).map((s) => s.slice(-v.observations));
      const target = v.y - 1;
      const names = data.names.filter((_, i) => i !== target);
      source.forEach((s, i) => requireVariation(s, data.names[i]));
      const fit = ols(source[target], source.filter((_, i) => i !== target));
      if (!fit) throw new InputError('The regression cannot be solved: a predictor is an exact combination of the others, or there are too few rows.');
      if (fit.sse <= 1e-20 * fit.sst) throw new InputError(`${data.names[target]} is an exact combination of the other columns, so there is no error to measure. Remove the duplicate column.`, 'csv');
      const alpha = v.alpha / 100;
      const labels = ['Intercept', ...names];
      const residuals = histogram(fit.residuals, 24);
      const warnings: string[] = [];
      if (v.transform === 'levels') warnings.push('Prices trend, so a levels regression can show a high R² between unrelated series. Check the Durbin-Watson statistic, or model returns.');
      if (fit.vif.some((x) => x > 10)) warnings.push('A variance inflation factor is above 10: predictors overlap, so individual coefficients are unstable.');
      const critical = tInv(1 - alpha / 2, fit.dfResidual);
      return {
        headline: m('r2', 'R-squared', fit.rSquared, 'pct'),
        metrics: [m('adj', 'Adjusted R-squared', fit.adjustedRSquared, 'pct'), m('f', 'F statistic', fit.fStat, 'num2', `df ${fit.dfModel}, ${fit.dfResidual}`), m('fp', 'F-test p-value', fit.fPValue, 'pct4'), m('se', 'Residual standard error', fit.residualStdError, 'num'), m('dw', 'Durbin-Watson', fit.durbinWatson, 'num2', 'Near 2 means little autocorrelation', fit.durbinWatson < 1 || fit.durbinWatson > 3 ? 'warn' : undefined), m('obs', 'Observations', source[target].length, 'int')],
        charts: [
          { type: 'scatter', title: `Actual against fitted: ${data.names[target]}`, x: { label: 'Fitted', format: 'num' }, y: { label: 'Actual', format: 'num' }, groups: [{ name: 'Observations', points: fit.fitted.map((f, i) => [f, source[target][i]]) }], lines: [{ name: 'Perfect fit', points: [[Math.min(...fit.fitted), Math.min(...fit.fitted)], [Math.max(...fit.fitted), Math.max(...fit.fitted)]], muted: true }] },
          { type: 'bar', title: 'Residuals', x: { label: 'Residual' }, y: { label: 'Count', format: 'int' }, categories: residuals.centers.map((c) => n(c, 4)), series: [{ name: 'Count', values: residuals.counts }] },
        ],
        tables: [
          { title: 'Coefficients', columns: [{ label: 'Variable' }, { label: 'Coefficient', format: 'num' }, { label: 'Std error', format: 'num' }, { label: 't', format: 'num2' }, { label: 'P-value', format: 'pct4' }, { label: 'Low', format: 'num' }, { label: 'High', format: 'num' }, { label: 'VIF', format: 'num2' }, { label: 'Verdict' }], rows: labels.map((label, i) => [label, fit.coefficients[i], fit.standardErrors[i], fit.tStats[i], fit.pValues[i], fit.coefficients[i] - critical * fit.standardErrors[i], fit.coefficients[i] + critical * fit.standardErrors[i], i ? fit.vif[i - 1] : null, fit.pValues[i] < alpha ? 'Significant' : 'Not significant']) },
          { title: 'Analysis of variance', columns: [{ label: 'Source' }, { label: 'Sum of squares', format: 'num' }, { label: 'df', format: 'int' }], rows: [['Explained', fit.ssr, fit.dfModel], ['Residual', fit.sse, fit.dfResidual], ['Total', fit.sst, fit.dfModel + fit.dfResidual]] },
        ],
        warnings: [...(data.synthetic ? [SAMPLE_NOTE] : []), ...warnings],
      };
    },
    formulas: [{ name: 'Estimator', expr: 'β̂ = (XᵀX)⁻¹Xᵀy' }, { name: 'Fit', expr: 'R² = 1 - SSE / SST' }],
    insights: ['Read the coefficients’ intervals before their signs. An interval that spans zero says the data cannot tell.', 'On returns, the coefficients are factor exposures: the hedge ratio for each predictor.', 'R² always rises when you add a variable. Adjusted R² can fall, which is the point of it.'],
    assumptions: ['Linear relationship with constant-variance, uncorrelated errors. Standard errors here are the classical ones, not robust or Newey-West.', 'Predictors are not exact combinations of each other.'],
  }),
];
