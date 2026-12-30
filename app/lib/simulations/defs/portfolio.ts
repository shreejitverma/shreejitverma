import { DATA_INPUTS, above, atLeast, csvInput, histogram, near } from './shared';
import { SAMPLE_NOTE, TRADING_DAYS, loadData, requireVariation } from '../data';
import { choice, int, money, num, pct, rows } from '../fields';
import { linspace, metric as m, n, p, range } from '../format';
import { dot, invert, matVec, ols } from '../math/linalg';
import { mulberry32, normalSampler } from '../math/random';
import { covariance, mean, normInv, normPdf, quantileSorted, stdev, tInv } from '../math/stats';
import { InputError, define } from '../types';

// The efficient frontier checks every subset of assets, so it takes only a few.
const MAX_ASSETS = 6;
const PERIODS = choice('Data frequency', '252', { 252: 'Daily', 52: 'Weekly', 12: 'Monthly' }, { group: 'Data' });

export const portfolio = [
  define({
    slug: 'beta-capm',
    about: 'Regresses an asset on the market to estimate beta and alpha with confidence intervals, then turns beta into a CAPM required return.',
    inputs: { ...DATA_INPUTS, periods: PERIODS, market: int('Market column', 1, { min: 1, max: 8, group: 'Data' }), asset: int('Asset column', 2, { min: 1, max: 8, group: 'Data' }), rf: pct('Risk-free rate', 4.2, { min: -5, step: 0.1 }), erp: pct('Equity risk premium', 5, { min: -10, step: 0.25 }), conf: pct('Confidence level', 95, { min: 50, max: 99.9, step: 1 }) },
    presets: [{ name: 'High-beta sample stock', values: { asset: 2 } }, { name: 'Defensive sample stock', values: { asset: 5 } }],
    compute: (v) => {
      const data = loadData(v.csv, v.csvKind, 2);
      if (v.market === v.asset || Math.max(v.market, v.asset) > data.names.length) throw new InputError(`Choose two different columns from 1 to ${data.names.length}.`, 'asset');
      const per = Number(v.periods);
      const daily = v.rf / 100 / per;
      const x = data.returns[v.market - 1].map((r) => r - daily);
      const y = data.returns[v.asset - 1].map((r) => r - daily);
      requireVariation(x, data.names[v.market - 1]);
      requireVariation(y, data.names[v.asset - 1]);
      const fit = ols(y, [x])!;
      const [alpha, beta] = fit.coefficients;
      const t = tInv(0.5 + v.conf / 200, fit.dfResidual);
      const adjusted = 0.67 * beta + 0.33;
      const window = Math.min(126, Math.floor(y.length / 3));
      const rolling = window >= 10 ? range(window, y.length).map((i): [number, number | null] => { const [a, b] = [y.slice(i - window, i), x.slice(i - window, i)]; const spread = covariance(b, b); return [i, spread > 1e-24 ? covariance(a, b) / spread : null]; }) : [];
      const [lo, hi] = [Math.min(...x), Math.max(...x)];
      const required = (v.rf + beta * v.erp) / 100;
      const significant = fit.pValues[0] < 0.05 && !near(alpha * per, 0);
      return {
        headline: m('beta', `Beta of ${data.names[v.asset - 1]}`, beta, 'num2'),
        metrics: [m('blo', `${n(v.conf)}% interval, low`, beta - t * fit.standardErrors[1], 'num2'), m('bhi', `${n(v.conf)}% interval, high`, beta + t * fit.standardErrors[1], 'num2'), m('req', 'CAPM required return', required, 'pct'), m('alpha', 'Alpha, annualized', alpha * per, 'pct', `p-value ${p(fit.pValues[0])}`, significant ? (alpha > 0 ? 'good' : 'bad') : undefined), m('adj', 'Blume-adjusted beta', adjusted, 'num2'), m('r2', 'R-squared', fit.rSquared, 'pct', 'Share of variance explained by the market'), m('vol', 'Total volatility', stdev(y) * Math.sqrt(per), 'pct'), m('idio', 'Idiosyncratic volatility', fit.residualStdError * Math.sqrt(per), 'pct')],
        verdict: { tone: 'neutral', title: above(beta, 1.05) ? 'Amplifies the market' : above(-0.05, beta) ? 'Moves against the market' : atLeast(0.05, beta) ? 'Barely follows the market' : above(0.95, beta) ? 'Dampens the market' : 'Moves with the market', text: `${above(-0.05, beta) ? `A 1% market rise has gone with a ${n(-beta, 2)}% fall here.` : `A 1% market move has gone with a ${n(beta, 2)}% move here.`} ${significant ? 'Alpha is statistically different from zero in this sample.' : 'Alpha cannot be told apart from zero.'}` },
        charts: [{ type: 'scatter', title: 'Security characteristic line', x: { label: `${data.names[v.market - 1]} excess return`, format: 'pct' }, y: { label: `${data.names[v.asset - 1]} excess return`, format: 'pct' }, groups: [{ name: 'Returns', points: x.map((q, i) => [q, y[i]]) }], lines: [{ name: 'Fitted line', points: [[lo, alpha + beta * lo], [hi, alpha + beta * hi]] }] }, ...(rolling.length ? [{ type: 'line' as const, title: `Rolling beta, ${window} observations`, x: { label: 'Observation', format: 'int' as const }, y: { label: 'Beta', format: 'num2' as const }, series: [{ name: 'Rolling beta', points: rolling }], refs: [{ axis: 'y' as const, value: beta, label: 'Full sample' }] }] : [])],
        warnings: data.synthetic ? [SAMPLE_NOTE] : [],
      };
    },
    formulas: [{ name: 'Beta', expr: 'β = Cov(r_i, r_m) / Var(r_m)' }, { name: 'CAPM', expr: 'E[r] = r_f + β (E[r_m] - r_f)' }],
    insights: ['Report the interval. A beta of 1.3 give or take 0.4 does not support a cost of equity quoted to two decimals.', 'Betas drift toward 1 over time, which is the case for the Blume adjustment that Bloomberg shows.'],
    assumptions: ['Beta is constant over the sample. The rolling chart shows how true that is.', 'Synchronous prices: comparing markets that close at different times biases beta down.'],
  }),

  define({
    slug: 'risk-adjusted-returns',
    about: 'Scores every asset and a weighted portfolio on Sharpe, Sortino, Treynor, Jensen’s alpha, M², information ratio, and maximum drawdown, side by side.',
    inputs: { ...DATA_INPUTS, periods: PERIODS, bench: int('Benchmark column', 1, { min: 1, max: 8, group: 'Data' }), rf: pct('Risk-free rate', 4.2, { min: -5, step: 0.1 }), weights: rows('Portfolio weights', { w: { label: 'Weight', type: 'number', min: -1000, max: 1000 } }, [{ w: 0 }, { w: 30 }, { w: 20 }, { w: 30 }, { w: 20 }], { minRows: 1, maxRows: 8, help: 'One row per column, in order. Weights are scaled to add up to 100%.' }) },
    presets: [{ name: 'Equal weight', values: { weights: [{ w: 0 }, { w: 1 }, { w: 1 }, { w: 1 }, { w: 1 }] } }],
    compute: (v) => {
      const data = loadData(v.csv, v.csvKind, 2);
      const count = data.names.length;
      if (v.bench > count) throw new InputError(`Choose a benchmark column from 1 to ${count}.`, 'bench');
      const per = Number(v.periods);
      const raw = range(0, count - 1).map((i) => v.weights[i]?.w ?? 0);
      const total = raw.reduce((a, b) => a + b, 0);
      if (Math.abs(total) < 1e-9) throw new InputError('Weights must not add up to zero.', 'weights');
      const w = raw.map((x) => x / total);
      const mix = data.returns[0].map((_, i) => w.reduce((t, x, j) => t + x * data.returns[j][i], 0));
      const bench = data.returns[v.bench - 1];
      data.returns.forEach((r, i) => requireVariation(r, data.names[i]));
      requireVariation(mix, 'The weighted portfolio');
      const rf = v.rf / 100;
      const bExcess = mean(bench) * per - rf;
      const bVol = stdev(bench) * Math.sqrt(per);
      const score = (name: string, r: number[]) => {
        const ann = mean(r) * per;
        const vol = stdev(r) * Math.sqrt(per);
        const downside = Math.sqrt(mean(r.map((x) => Math.min(0, x - rf / per) ** 2)) * per);
        const beta = covariance(r, bench) / covariance(bench, bench);
        const active = r.map((x, i) => x - bench[i]);
        const te = stdev(active) * Math.sqrt(per);
        let [value, peak, dd] = [1, 1, 0];
        for (const x of r) { value *= 1 + x; peak = Math.max(peak, value); dd = Math.min(dd, value / peak - 1); }
        const sharpe = (ann - rf) / vol;
        return { name, ann, vol, sharpe, sortino: downside > 0 ? (ann - rf) / downside : null, beta, treynor: beta > 1e-6 ? (ann - rf) / beta : null, alpha: ann - rf - beta * bExcess, m2: rf + sharpe * bVol, te, ir: te > 1e-9 ? (mean(active) * per) / te : null, dd, growth: value };
      };
      const all = [score('Portfolio', mix), ...data.returns.map((r, i) => score(data.names[i], r))];
      const q = all[0];
      const target = mean(bench) * per;
      const se = Math.sqrt((1 + (q.sharpe * q.sharpe) / (2 * per)) * (per / mix.length));
      const curveOf = (r: number[]): [number, number][] => { let value = 100; return [[0, 100], ...r.map((x, i): [number, number] => [i + 1, (value *= 1 + x)])]; };
      return {
        headline: m('sharpe', 'Portfolio Sharpe ratio', q.sharpe, 'num2', `Standard error ${n(se, 2)}`),
        metrics: [m('ret', 'Annual return', q.ann, 'pct'), m('vol', 'Annual volatility', q.vol, 'pct'), m('sortino', 'Sortino ratio', q.sortino, 'num2'), m('treynor', 'Treynor ratio', q.treynor, 'pct', q.treynor === null ? 'Undefined at a zero or negative beta' : undefined), m('alpha', 'Jensen’s alpha', q.alpha, 'pct', undefined, near(q.alpha, 0) ? undefined : q.alpha > 0 ? 'good' : 'bad'), m('m2', 'M² return', q.m2, 'pct', 'Return if levered to the benchmark’s risk'), m('ir', 'Information ratio', q.ir, 'num2'), m('dd', 'Maximum drawdown', q.dd, 'pct')],
        verdict: { ...(near(q.m2, target) ? { tone: 'neutral', title: 'Matched the benchmark after adjusting for risk' } : q.m2 > target ? { tone: 'good', title: 'Beat the benchmark after adjusting for risk' } : { tone: 'warn', title: 'Did not beat the benchmark after adjusting for risk' }), text: `At the benchmark’s volatility the portfolio would have returned ${p(q.m2)} against ${p(target)}.` },
        charts: [{ type: 'line', title: 'Growth of 100', x: { label: 'Observation', format: 'int' }, y: { label: 'Value', format: 'num2' }, series: [{ name: 'Portfolio', points: curveOf(mix) }, { name: `${data.names[v.bench - 1]} (benchmark)`, points: curveOf(bench) }] }, { type: 'scatter', title: 'Return against risk', x: { label: 'Volatility', format: 'pct' }, y: { label: 'Return', format: 'pct' }, groups: [{ name: 'Assets', points: all.slice(1).map((a) => [a.vol, a.ann]), labels: all.slice(1).map((a) => a.name) }, { name: 'Portfolio', points: [[q.vol, q.ann]], labels: ['Portfolio'], emphasis: true }] }],
        tables: [{ title: 'Scorecard', columns: [{ label: 'Series' }, { label: 'Return', format: 'pct' }, { label: 'Volatility', format: 'pct' }, { label: 'Sharpe', format: 'num2' }, { label: 'Sortino', format: 'num2' }, { label: 'Beta', format: 'num2' }, { label: 'Alpha', format: 'pct' }, { label: 'M²', format: 'pct' }, { label: 'Information ratio', format: 'num2' }, { label: 'Max drawdown', format: 'pct' }], rows: all.map((a) => [a.name, a.ann, a.vol, a.sharpe, a.sortino, a.beta, a.alpha, a.m2, a.ir, a.dd]), highlight: [0] }],
        warnings: [...(data.synthetic ? [SAMPLE_NOTE] : []), ...(v.weights.length !== count ? [`There are ${v.weights.length} weights for ${count} series. Missing weights count as zero, and extra ones are ignored.`] : [])],
      };
    },
    formulas: [{ name: 'Sharpe', expr: '(R - r_f) / σ' }, { name: 'Treynor', expr: '(R - r_f) / β' }, { name: 'Jensen’s alpha', expr: 'R - [r_f + β(R_m - r_f)]' }, { name: 'M²', expr: 'r_f + Sharpe × σ_m' }, { name: 'Information ratio', expr: '(R - R_b) / tracking error' }],
    insights: ['Use Sharpe for a whole portfolio and Treynor for a piece of a larger one: only the first should charge for diversifiable risk.', 'The standard error is the humbling part. Two years of data cannot separate a Sharpe of 0.5 from one of 1.5.'],
    assumptions: ['The portfolio rebalances to its weights every period with no cost. Returns are annualized arithmetically.'],
  }),

  define({
    slug: 'efficient-frontier',
    about: 'Traces the efficient frontier from your own return, risk, and correlation views, finds the minimum-variance and maximum-Sharpe portfolios, and shows how fragile the answer is.',
    inputs: {
      source: choice('Inputs from', 'views', { views: 'My assumptions', data: 'Historical data' }), ...DATA_INPUTS, csv: csvInput(MAX_ASSETS), periods: PERIODS,
      assets: rows('Assets', { name: { label: 'Asset', type: 'text' }, mu: { label: 'Expected return %', type: 'number', min: -100, max: 500 }, vol: { label: 'Volatility %', type: 'number', min: 0.01, max: 500 } }, [{ name: 'US stocks', mu: 7.5, vol: 16 }, { name: 'International stocks', mu: 7.8, vol: 18 }, { name: 'US bonds', mu: 4.4, vol: 5.5 }, { name: 'Gold', mu: 4.5, vol: 15 }], { minRows: 2, maxRows: MAX_ASSETS, when: (v) => v.source === 'views' }),
      corr: rows('Correlations', { a: { label: 'Asset row', type: 'number', min: 1, max: 6 }, b: { label: 'With row', type: 'number', min: 1, max: 6 }, rho: { label: 'Correlation', type: 'number', min: -1, max: 1 } }, [{ a: 1, b: 2, rho: 0.82 }, { a: 1, b: 3, rho: 0.15 }, { a: 1, b: 4, rho: 0.08 }, { a: 2, b: 3, rho: 0.2 }, { a: 2, b: 4, rho: 0.18 }, { a: 3, b: 4, rho: 0.25 }], { minRows: 1, maxRows: 15, help: 'Pairs you leave out are treated as uncorrelated.', when: (v) => v.source === 'views' }),
      rf: pct('Risk-free rate', 4, { min: -5, step: 0.1 }), seed: int('Random seed', 3, { max: 1e9 }),
    },
    presets: [{ name: 'Three uncorrelated assets', values: { source: 'views', assets: [{ name: 'A', mu: 8, vol: 16 }, { name: 'B', mu: 7, vol: 14 }, { name: 'C', mu: 6, vol: 11 }], corr: [{ a: 1, b: 2, rho: 0 }] } }, { name: 'From sample data', values: { source: 'data' } }],
    heavy: true,
    compute: (v) => {
      let [names, mu, cov]: [string[], number[], number[][]] = [[], [], []];
      let synthetic = false;
      if (v.source === 'data') {
        const data = loadData(v.csv, v.csvKind, 2, MAX_ASSETS);
        const per = Number(v.periods);
        ({ names, synthetic } = data);
        const r = data.returns;
        r.forEach((x, i) => requireVariation(x, names[i]));
        mu = r.map((x) => mean(x) * per);
        cov = r.map((x) => r.map((y) => covariance(x, y) * per));
      } else {
        names = v.assets.map((a) => a.name); mu = v.assets.map((a) => a.mu / 100);
        const size = names.length;
        const c = range(1, size).map((i) => range(1, size).map((j): number => (i === j ? 1 : 0)));
        for (const { a, b, rho } of v.corr) { if (a === b || a > size || b > size || !Number.isInteger(a) || !Number.isInteger(b)) throw new InputError(`Correlation rows must name two different assets from 1 to ${size}.`, 'corr'); c[a - 1][b - 1] = c[b - 1][a - 1] = rho; }
        cov = c.map((row, i) => row.map((x, j) => (x * v.assets[i].vol * v.assets[j].vol) / 1e4));
      }
      const size = names.length;
      // Cholesky doubles as the test that the correlations are possible.
      const L = cov.map(() => Array<number>(size).fill(0));
      for (let i = 0; i < size; i++) for (let j = 0; j <= i; j++) { const s = cov[i][j] - dot(L[i].slice(0, j), L[j].slice(0, j)); if (i === j) { if (s <= 1e-14) throw v.source === 'data' ? new InputError(`${names[i]} is an exact combination of the other series. Remove it.`, 'csv') : new InputError('These correlations cannot all hold at once. Move some of them toward zero.', 'corr'); L[i][i] = Math.sqrt(s); } else L[i][j] = s / L[j][j]; }
      const risk = (w: number[]) => Math.sqrt(dot(w, matVec(cov, w)));
      const rf = v.rf / 100;
      // Long-only solution by an active-set search: with at most 6 assets,
      // every subset's closed-form optimum can be checked.
      const subsets = range(1, 2 ** size - 1).map((mask) => range(0, size - 1).filter((i) => mask & (1 << i)));
      const solved = subsets.map((ids) => ({ ids, inverse: invert(ids.map((i) => ids.map((j) => cov[i][j])))! }));
      const spread = (ids: number[], w: number[]) => { const out = Array<number>(size).fill(0); ids.forEach((i, k) => (out[i] = w[k])); return out; };
      const best = (score: (w: number[]) => number, pick: (s: (typeof solved)[number]) => number[] | null) => solved.reduce<number[] | null>((top, s) => { const w = pick(s); if (!w || w.some((x) => x < -1e-9)) return top; const full = spread(s.ids, w); return !top || score(full) > score(top) + 1e-13 ? full : top; }, null);
      const normalize = (w: number[]) => { const t = w.reduce((a, b) => a + b, 0); return Math.abs(t) < 1e-12 ? null : w.map((x) => x / t); };
      const minVar = best((w) => -risk(w), (s) => normalize(matVec(s.inverse, s.ids.map(() => 1))))!;
      const tangency = above(Math.max(...mu), rf) ? best((w) => (dot(w, mu) - rf) / risk(w), (s) => { const raw = matVec(s.inverse, s.ids.map((i) => mu[i] - rf)); return raw.reduce((a, b) => a + b, 0) > 0 ? normalize(raw) : null; }) : null;
      const target = (goal: number) => best((w) => -risk(w), (s) => {
        const gap = s.ids.map((i) => mu[i] - goal);
        const [low, high] = [Math.min(...gap), Math.max(...gap)];
        if (low > 1e-10 || high < -1e-10) return null;
        const one = s.ids.map(() => 1);
        const i1 = matVec(s.inverse, one);
        // With one return among them, the goal leaves only risk to minimize.
        if (high - low < 1e-9) return normalize(i1);
        const im = matVec(s.inverse, gap);
        const [A, B, C] = [dot(one, i1), dot(one, im), dot(gap, im)];
        return s.ids.map((_, k) => (C * i1[k] - B * im[k]) / (A * C - B * B));
      });
      const from = dot(minVar, mu);
      const top = Math.max(...mu);
      const frontier = (top - from > 1e-9 ? linspace(from, top, 41) : [from]).flatMap((g) => { const w = target(g); return w ? [{ g, w, s: risk(w) }] : []; });
      const uniform = normalSampler(v.seed);
      const cloud = range(1, 1500).map((): [number, number] => { const e = range(1, size).map(() => uniform() ** 2 + uniform() ** 2); const t = e.reduce((a, b) => a + b, 0); const w = e.map((x) => x / t); return [risk(w), dot(w, mu)]; });
      const equal = Array<number>(size).fill(1 / size);
      const sharpe = (w: number[]) => (dot(w, mu) - rf) / risk(w);
      const lead = tangency ?? minVar;
      const contribution = lead.map((w, i) => (w * matVec(cov, lead)[i]) / risk(lead) ** 2);
      const nudged = mu.map((_, k) => { const bumped = mu.map((x, i) => x + (i === k ? 0.01 : 0)); const w = above(Math.max(...bumped), rf) ? best((x) => (dot(x, bumped) - rf) / risk(x), (s) => { const raw = matVec(s.inverse, s.ids.map((i) => bumped[i] - rf)); return raw.reduce((a, b) => a + b, 0) > 0 ? normalize(raw) : null; }) : null; return w?.[k] ?? null; });
      return {
        headline: m('sharpe', 'Best Sharpe ratio', tangency ? sharpe(tangency) : null, 'num2', 'Long-only, before costs'),
        metrics: [...(tangency ? [m('tr', 'Its expected return', dot(tangency, mu), 'pct'), m('tv', 'Its volatility', risk(tangency), 'pct')] : []), m('mr', 'Minimum-variance return', from, 'pct'), m('mv', 'Minimum-variance volatility', risk(minVar), 'pct'), m('es', 'Equal-weight Sharpe', sharpe(equal), 'num2', 'The benchmark optimizers often fail to beat'), m('div', 'Diversification ratio', dot(lead, cov.map((r, i) => Math.sqrt(r[i]))) / risk(lead), 'num2', 'Average volatility over portfolio volatility')],
        charts: [{ type: 'scatter', title: 'Efficient frontier', x: { label: 'Volatility', format: 'pct' }, y: { label: 'Expected return', format: 'pct' }, groups: [{ name: 'Random portfolios', points: cloud }, { name: 'Assets', points: mu.map((x, i) => [Math.sqrt(cov[i][i]), x]), labels: names, emphasis: true }, { name: 'Optimal', points: [...(tangency ? [[risk(tangency), dot(tangency, mu)] as [number, number]] : []), [risk(minVar), from]], labels: [...(tangency ? ['Max Sharpe'] : []), 'Min variance'], emphasis: true }], lines: [{ name: 'Efficient frontier', points: frontier.map((f) => [f.s, f.g]) }, ...(tangency ? [{ name: 'Capital market line', points: [[0, rf], [risk(tangency) * 1.4, rf + sharpe(tangency) * risk(tangency) * 1.4]] as [number, number][] }] : [])] }, { type: 'bar', title: 'Weights along the frontier', x: { label: 'Expected return' }, y: { label: 'Weight', format: 'pct' }, categories: frontier.map((f) => p(f.g, 1)), series: names.map((name, i) => ({ name, values: frontier.map((f) => Math.max(0, f.w[i])) })), stacked: true }],
        tables: [{ title: 'Portfolios', columns: [{ label: 'Asset' }, { label: 'Max Sharpe', format: 'pct' }, { label: 'Min variance', format: 'pct' }, { label: 'Risk contribution', format: 'pct' }, { label: 'Max-Sharpe weight if its return is 1 point higher', format: 'pct' }], rows: names.map((name, i) => [name, tangency?.[i] ?? null, minVar[i], contribution[i], nudged[i]]), note: 'The last column shows how far one small change in a forecast moves the answer.' }],
        warnings: [...(synthetic ? [SAMPLE_NOTE] : []), ...(tangency ? [] : ['No asset is expected to beat the risk-free rate, so no mix has a positive Sharpe ratio. Cash does at least as well with no risk, so no best mix is shown.'])],
      };
    },
    formulas: [{ name: 'Portfolio variance', expr: 'σ² = wᵀ Σ w' }, { name: 'Tangency', expr: 'w ∝ Σ⁻¹ (μ - r_f 1), then long-only' }],
    insights: ['Optimizers are error maximizers: they load up on whatever return you overestimated. The last table column makes that visible.', 'Risk estimates are far more reliable than return estimates, so the minimum-variance portfolio usually holds up better out of sample.'],
    assumptions: ['One period, no costs or taxes, and only means and covariances matter.', 'Long-only and fully invested. The solution is exact, not a grid search.'],
  }),

  define({
    slug: 'monte-carlo-simulation',
    about: 'Simulates price paths under geometric Brownian motion, optionally with jumps, and reads risk and return off the distribution of outcomes.',
    inputs: { s: money('Starting value', 100, { min: 0.0001 }), mu: pct('Expected annual return', 8, { min: -100, max: 500, help: 'The growth rate of the mean, not the median.' }), sigma: pct('Annual volatility', 20, { min: 0, max: 500 }), t: num('Years', 1, { min: 0.02, max: 50, step: 0.5 }), target: money('Target value', 120, { min: 0 }), jumps: num('Jumps a year', 0, { min: 0, max: 50, step: 0.5, group: 'Jumps' }), size: pct('Average jump', -8, { min: -99, max: 200, group: 'Jumps', when: (v) => Number(v.jumps) > 0 }), jvol: pct('Jump volatility', 6, { min: 0, max: 200, group: 'Jumps', when: (v) => Number(v.jumps) > 0 }), paths: int('Paths', 5000, { min: 200, max: 20000 }), seed: int('Random seed', 1, { max: 1e9 }) },
    presets: [{ name: 'Index fund, 10 years', values: { mu: 7.5, sigma: 16, t: 10, target: 200 } }, { name: 'Volatile stock', values: { mu: 12, sigma: 60, t: 1, target: 150 } }, { name: 'With crash risk', values: { jumps: 1.5, size: -10, jvol: 8 } }],
    heavy: true,
    compute: (v) => {
      const [mu, sigma] = [v.mu / 100, v.sigma / 100];
      if (v.mu <= -100) throw new InputError('Expected return must be above -100%.', 'mu');
      const steps = Math.min(100, Math.max(12, Math.round(v.t * 52)));
      const dt = v.t / steps;
      const draw = normalSampler(v.seed);
      const uniform = mulberry32(~v.seed);
      const jm = Math.log(1 + v.size / 100) - (v.jvol / 100) ** 2 / 2;
      // Compensated, so jumps change the shape and not the mean.
      const drift = (Math.log1p(mu) - (sigma * sigma) / 2 - v.jumps * (v.size / 100)) * dt;
      const vol = sigma * Math.sqrt(dt);
      const keep = 40;
      const shown: [number, number][][] = [];
      const columns = Array.from({ length: steps + 1 }, () => new Float64Array(v.paths));
      // A path that ends exactly on a level can round to just below it.
      const [start, goal] = [v.s * (1 - 1e-9), v.target * (1 - 1e-9)];
      let [touched, drawdown] = [0, 0];
      for (let i = 0; i < v.paths; i++) {
        let [x, peak, dd, hit] = [Math.log(v.s), v.s, 0, v.s >= goal];
        columns[0][i] = v.s;
        const path: [number, number][] = [[0, v.s]];
        for (let k = 1; k <= steps; k++) {
          x += drift + vol * draw();
          if (v.jumps > 0) { const lambda = v.jumps * dt; let u = uniform(); let count = 0; let prob = Math.exp(-lambda); while (u > prob && count < 50) { u -= prob; count++; prob *= lambda / count; } if (count) x += count * jm + Math.sqrt(count) * (v.jvol / 100) * draw(); }
          const s = Math.exp(x);
          columns[k][i] = s;
          peak = Math.max(peak, s); dd = Math.min(dd, s / peak - 1);
          if (s >= goal) hit = true;
          if (i < keep) path.push([k * dt, s]);
        }
        if (i < keep) shown.push(path);
        if (hit) touched++;
        drawdown += dd;
      }
      const bands = columns.map((c) => { const sorted = Float64Array.from(c).sort() as unknown as number[]; return [0.05, 0.25, 0.5, 0.75, 0.95].map((q) => quantileSorted(sorted, q)); });
      const final = Array.from(columns[steps]);
      const sorted = [...final].sort((a, b) => a - b);
      const tail = sorted.slice(0, Math.max(1, Math.floor(v.paths * 0.05)));
      const average = mean(final);
      const cutoff = quantileSorted(sorted, 0.995);
      const kept = final.filter((x) => x <= cutoff);
      const hist = histogram(kept, 40);
      const [median, low] = [quantileSorted(sorted, 0.5), quantileSorted(sorted, 0.05)];
      return {
        headline: m('median', 'Median outcome', median, 'money'),
        metrics: [m('mean', 'Average outcome', average, 'money', `Theory: ${n(v.s * (1 + mu) ** v.t, 2)}`), m('p5', '5th percentile', low, 'money'), m('p95', '95th percentile', quantileSorted(sorted, 0.95), 'money'), m('loss', 'Chance of ending below the start', final.filter((x) => x < start).length / v.paths, 'pct'), m('end', 'Chance of ending at or above target', final.filter((x) => x >= goal).length / v.paths, 'pct'), m('hit', 'Chance of touching the target on the way', touched / v.paths, 'pct', `Checked at ${steps} evenly spaced times, so a brief touch in between is missed`), m('var', '95% value at risk', v.s - low, 'money'), m('es', '95% expected shortfall', v.s - mean(tail), 'money'), m('dd', 'Average maximum drawdown', drawdown / v.paths, 'pct')],
        charts: [{ type: 'line', title: 'Range of outcomes over time', band: ['5th percentile', '95th percentile'], x: { label: 'Years', format: 'num2' }, y: { label: 'Value', format: 'money0' }, series: [{ name: 'Median', points: bands.map((b, k) => [k * dt, b[2]]) }, { name: '5th percentile', points: bands.map((b, k) => [k * dt, b[0]]) }, { name: '95th percentile', points: bands.map((b, k) => [k * dt, b[4]]) }, ...shown.map((points, i) => ({ name: `Path ${i + 1}`, points, muted: true }))], refs: [{ axis: 'y', value: v.target, label: 'Target' }] }, { type: 'bar', title: 'Distribution of final values', x: { label: 'Final value' }, y: { label: 'Paths', format: 'int' }, categories: hist.centers.map((c) => n(c, c < 10 ? 2 : 0)), series: [{ name: 'Paths', values: hist.counts }], ...(kept.length < final.length ? { note: 'The top 0.5% of outcomes is left off so the shape stays readable.' } : {}) }],
      };
    },
    formulas: [{ name: 'Step', expr: 'S(t+Δt) = S(t) exp[(m - σ²/2)Δt + σ√Δt Z],  m = ln(1 + μ)' }],
    insights: ['The average outcome beats the median, and the gap grows with volatility: a few big winners pull up the mean. Plan on the median.', 'The chance of touching a target along the way is far higher than of ending above it.'],
    assumptions: ['Constant drift and volatility and independent increments. Real returns have volatility clusters and fatter tails, so treat tail numbers as a floor.'],
  }),

  define({
    slug: 'two-asset-portfolio',
    about: 'Combines two assets to show exactly what correlation does to risk, where the minimum-variance mix is, and the value at risk of your holding.',
    inputs: { a: money('Amount in asset A', 600_000), b: money('Amount in asset B', 400_000), ma: pct('A: expected return', 9, { min: -100, max: 500 }), mb: pct('B: expected return', 5, { min: -100, max: 500 }), sa: pct('A: volatility', 20, { max: 500 }), sb: pct('B: volatility', 8, { max: 500 }), rho: num('Correlation', 0.2, { min: -1, max: 1, step: 0.05 }), conf: pct('VaR confidence', 95, { min: 50, max: 99.99, step: 0.5 }), days: int('VaR horizon in trading days', 10, { min: 1, max: 252 }) },
    presets: [{ name: 'Perfect hedge', values: { rho: -1, sa: 20, sb: 20 } }, { name: 'No diversification', values: { rho: 1 } }],
    compute: (v) => {
      const total = v.a + v.b;
      if (!(total > 0)) throw new InputError('Invest something in at least one asset.', 'a');
      const [sa, sb, ma, mb] = [v.sa / 100, v.sb / 100, v.ma / 100, v.mb / 100];
      const vol = (w: number, rho = v.rho) => Math.sqrt(Math.max(0, (w * sa) ** 2 + ((1 - w) * sb) ** 2 + 2 * w * (1 - w) * rho * sa * sb));
      const w = v.a / total;
      const denominator = sa ** 2 + sb ** 2 - 2 * v.rho * sa * sb;
      const best = denominator < 1e-12 ? w : Math.min(1, Math.max(0, (sb ** 2 - v.rho * sa * sb) / denominator));
      const z = normInv(v.conf / 100);
      const scale = Math.sqrt(v.days / TRADING_DAYS);
      const [va, vb, vp] = [v.a * sa * z * scale, v.b * sb * z * scale, total * vol(w) * z * scale];
      const grid = linspace(0, 1, 51);
      const line = (rho: number): [number, number][] => grid.map((x) => [vol(x, rho), x * ma + (1 - x) * mb]);
      return {
        headline: m('vol', 'Portfolio volatility', vol(w), 'pct'),
        metrics: [m('ret', 'Expected return', w * ma + (1 - w) * mb, 'pct'), m('avg', 'Weighted average volatility', w * sa + (1 - w) * sb, 'pct'), m('gain', 'Risk removed by diversification', w * sa + (1 - w) * sb - vol(w), 'pct'), m('best', 'Minimum-variance share in A', best, 'pct'), m('minvol', 'Minimum volatility', vol(best), 'pct'), m('var', `${n(v.conf)}% VaR, ${v.days} days`, vp, 'money0'), m('es', `${n(v.conf)}% expected shortfall`, (total * vol(w) * scale * normPdf(z)) / (1 - v.conf / 100), 'money0'), m('sumvar', 'Sum of stand-alone VaRs', va + vb, 'money0'), m('benefit', 'Diversification benefit', va + vb - vp, 'money0')],
        charts: [{ type: 'scatter', title: 'Risk and return for every mix', x: { label: 'Volatility', format: 'pct' }, y: { label: 'Expected return', format: 'pct' }, groups: [{ name: 'Your mix', points: [[vol(w), w * ma + (1 - w) * mb]], labels: ['Your mix'], emphasis: true }, { name: 'Minimum variance', points: [[vol(best), best * ma + (1 - best) * mb]], labels: ['Minimum variance'], emphasis: true }], lines: [{ name: 'Your correlation', points: line(v.rho) }, { name: 'Correlation 1', points: line(1), muted: true }, { name: 'Correlation -1', points: line(-1), muted: true }] }, { type: 'line', title: 'Portfolio volatility against correlation', x: { label: 'Correlation', format: 'num2' }, y: { label: 'Volatility', format: 'pct', zero: true }, series: [{ name: 'Your weights', points: linspace(-1, 1, 41).map((r) => [r, vol(w, r)]) }], refs: [{ axis: 'x', value: v.rho, label: 'Now' }] }],
      };
    },
    formulas: [{ name: 'Variance', expr: 'σ² = w²σ_A² + (1-w)²σ_B² + 2w(1-w)ρσ_Aσ_B' }, { name: 'Minimum-variance weight', expr: 'w* = (σ_B² - ρσ_Aσ_B) / (σ_A² + σ_B² - 2ρσ_Aσ_B)' }],
    insights: ['Any correlation below 1 removes risk without lowering expected return. That is the whole argument for diversification.', 'Adding a riskier asset can lower total risk when its correlation is low enough.'],
    assumptions: ['VaR assumes normal returns with zero mean over the horizon and scales by the square root of time.'],
  }),

  define({
    slug: 'raroc',
    about: 'Measures whether a loan earns enough for the capital it ties up, and solves for the rate that would clear the bank’s hurdle.',
    inputs: { loan: money('Loan amount', 10_000_000, { min: 1 }), rate: pct('Loan rate', 7.2, { step: 0.1 }), fees: pct('Fees', 0.4, { step: 0.05, help: 'Annualized, as a share of the loan.' }), fund: pct('Cost of funds', 4.6, { step: 0.1 }), opex: pct('Operating cost', 0.8, { step: 0.05 }), pd: pct('Probability of default', 1.2, { step: 0.1 }), lgd: pct('Loss given default', 45), capital: pct('Economic capital', 9, { min: 0.01, step: 0.5, help: 'As a share of the loan, for unexpected loss.' }), ec: pct('Return earned on that capital', 4.2, { step: 0.1 }), tax: pct('Tax rate', 25), hurdle: pct('Hurdle rate', 12, { step: 0.5 }) },
    presets: [{ name: 'Thin-spread large corporate', values: { rate: 5.4, pd: 0.15, capital: 4 } }, { name: 'Leveraged loan', values: { rate: 9.8, pd: 4, lgd: 40, capital: 16 } }],
    compute: (v) => {
      if (v.tax >= 100) throw new InputError('At a 100% tax rate no loan rate earns a return. Lower the tax rate.', 'tax');
      const L = v.loan / 100;
      const run = (rate: number) => { const el = (v.pd * v.lgd) / 100; const pre = L * (rate + v.fees - v.fund - v.opex - el + (v.capital * v.ec) / 100); const after = pre * (1 - (pre > 0 ? v.tax / 100 : 0)); return { el: L * el, pre, after, raroc: after / (L * v.capital) }; };
      const x = run(v.rate);
      const need = (v.hurdle * v.capital) / 100 / (1 - v.tax / 100) - v.fees + v.fund + v.opex + (v.pd * v.lgd) / 100 - (v.capital * v.ec) / 100;
      const even = near(x.raroc, v.hurdle / 100);
      // Whole basis points, rounded so that the stated change is enough.
      const [room, short] = [Math.floor((v.rate - need) * 100 + 1e-6), Math.ceil((need - v.rate) * 100 - 1e-6)];
      return {
        headline: m('raroc', 'RAROC', x.raroc, 'pct', undefined, even ? undefined : x.raroc > v.hurdle / 100 ? 'good' : 'bad'),
        metrics: [m('min', 'Loan rate that meets the hurdle', need / 100, 'pct'), m('el', 'Expected loss a year', x.el, 'money0'), m('cap', 'Economic capital', L * v.capital, 'money0'), m('net', 'Risk-adjusted income after tax', x.after, 'money0'), m('eva', 'Economic profit', x.after - (L * v.capital * v.hurdle) / 100, 'money0'), m('roa', 'Return on assets', x.after / v.loan, 'pct')],
        verdict: even ? { tone: 'neutral', title: 'Meets the hurdle exactly', text: 'The loan earns the hurdle rate and nothing more.' } : x.raroc > v.hurdle / 100 ? { tone: 'good', title: 'Clears the hurdle', text: `The loan could be priced ${room < 1 ? 'less than 1' : n(room, 0)} bp lower and still qualify.` } : { tone: 'bad', title: 'Misses the hurdle', text: `It needs ${n(short, 0)} bp more yield, or fee business that makes up the difference.` },
        charts: [{ type: 'bridge', title: 'From revenue to risk-adjusted income', format: 'money0', steps: [{ label: 'Interest and fees', value: L * (v.rate + v.fees) }, { label: 'Funding', value: -L * v.fund }, { label: 'Operating cost', value: -L * v.opex }, { label: 'Expected loss', value: -x.el }, { label: 'Income on capital', value: (L * v.capital * v.ec) / 100 }, { label: 'Tax', value: x.after - x.pre }, { label: 'Net', value: x.after, total: true }] }, { type: 'line', title: 'RAROC against the loan rate', x: { label: 'Loan rate', format: 'pct' }, y: { label: 'RAROC', format: 'pct' }, series: [{ name: 'RAROC', points: linspace(Math.max(0, v.rate - 3), v.rate + 3, 41).map((r) => [r / 100, run(r).raroc]) }], refs: [{ axis: 'y', value: v.hurdle / 100, label: 'Hurdle' }] }],
      };
    },
    formulas: [{ name: 'RAROC', expr: '(Revenue - Costs - Expected loss + Income on capital)(1 - t) / Economic capital' }, { name: 'Expected loss', expr: 'PD × LGD × Exposure' }],
    insights: ['Expected loss is a cost and belongs in the price. Capital is for the unexpected part.', 'Relationship lending often shows up as loans below the hurdle, justified by fee business. This makes the subsidy explicit.'],
    assumptions: ['One year, loan fully funded by debt, with capital invested separately at the rate you enter.'],
  }),

  define({
    slug: 'minimum-variance-hedge',
    about: 'Finds how many futures contracts minimize the risk of a position, from volatilities and correlation or from data, and how much risk is left.',
    inputs: { exposure: money('Value of the position', 10_000_000, { min: 1 }), side: choice('Position', 'long', { long: 'Long (hedge by selling futures)', short: 'Short (hedge by buying futures)' }), sS: pct('Volatility of the position', 18, { min: 0.01, max: 500 }), sF: pct('Volatility of the futures', 20, { min: 0.01, max: 500 }), rho: num('Correlation', 0.92, { min: -1, max: 1, step: 0.01 }), price: money('Futures price', 6050, { min: 0.0001 }), mult: num('Contract multiplier', 50, { min: 0.0001, step: 1 }), target: num('Target beta to the futures', 0, { min: -5, max: 5, step: 0.1, help: '0 removes as much risk as possible.' }) },
    presets: [{ name: 'Airline hedging jet fuel with heating oil', values: { exposure: 8_000_000, side: 'short', sS: 34, sF: 32, rho: 0.87, price: 2.35, mult: 42_000 } }, { name: 'Stock portfolio with E-minis', values: { exposure: 25_000_000, sS: 19, sF: 16, rho: 0.95, price: 6050, mult: 50 } }],
    compute: (v) => {
      const h = (v.rho * v.sS) / v.sF;
      const size = v.price * v.mult;
      const raw = ((h - v.target) * v.exposure) / size;
      const contracts = Math.round(raw);
      const variance = (x: number) => (v.sS / 100) ** 2 + (x * v.sF) ** 2 / 1e4 - (2 * x * v.rho * v.sS * v.sF) / 1e4;
      const done = (contracts * size) / v.exposure;
      const left = Math.sqrt(Math.max(0, variance(done)));
      const sell = (contracts > 0) === (v.side === 'long');
      const removed = 1 - variance(done) / variance(0);
      return {
        headline: m('n', `Contracts to ${contracts === 0 ? 'trade' : sell ? 'sell' : 'buy'}`, Math.abs(contracts), 'int'),
        metrics: [m('h', 'Minimum-variance hedge ratio', h, 'num'), m('exact', 'Before rounding', Math.abs(raw), 'num2'), m('eff', 'Variance removed', removed, 'pct'), m('best', 'Best possible (ρ²)', v.rho ** 2, 'pct'), m('vol', 'Volatility left', left, 'pct'), m('before', 'Volatility before', v.sS / 100, 'pct'), m('one', '95% one-day loss after hedging', (v.exposure * left * 1.645) / Math.sqrt(TRADING_DAYS), 'money0'), m('notional', 'Futures notional', Math.abs(contracts) * size, 'money0')],
        verdict: contracts === 0 ? { tone: near(raw, 0) ? 'neutral' : 'warn', title: 'Nothing to trade', text: near(raw, 0) ? 'The position already has the target beta.' : 'The hedge needs less than half a contract, so rounding leaves the risk as it was.' }
          : removed < -1e-9 ? { tone: 'bad', title: 'These futures add risk', text: `The variance rises by ${p(-removed)} instead of falling.` }
          : atLeast(removed, 0.8) ? { tone: 'good', title: 'An effective hedge', text: 'It clears the 80% guide often used for hedge accounting.' }
          : above(0.8, v.rho ** 2) ? { tone: 'warn', title: 'Basis risk is large', text: `Even a perfect hedge ratio leaves ${p(1 - v.rho ** 2)} of the variance.` }
          : { tone: 'warn', title: 'A partial hedge', text: `It removes ${p(removed)} of the variance, and ${p(v.rho ** 2)} is possible. The target beta or rounding to whole contracts makes the difference.` },
        charts: [{ type: 'line', title: 'Risk against the hedge ratio', x: { label: 'Hedge ratio', format: 'num2' }, y: { label: 'Volatility left', format: 'pct', zero: true }, series: [{ name: 'Hedged volatility', points: linspace(Math.min(0, 2 * h), Math.max(0, 2 * h, 1), 61).map((x) => [x, Math.sqrt(Math.max(0, variance(x)))]) }], refs: [{ axis: 'x', value: done, label: 'Your hedge' }, { axis: 'x', value: 1, label: 'One for one' }] }],
      };
    },
    formulas: [{ name: 'Hedge ratio', expr: 'h* = ρ σ_S / σ_F' }, { name: 'Contracts', expr: 'N = h* × Position value / Contract value' }],
    insights: ['Hedging one for one is rarely optimal. If the futures move more than your exposure, that over-hedges.', 'Effectiveness is ρ², so a 0.9 correlation still leaves 19% of the variance.'],
    assumptions: ['Volatility and correlation are measured over the hedging horizon and stay stable. They often break exactly when the hedge is needed.'],
  }),
];

