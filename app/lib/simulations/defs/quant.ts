import { DATA_INPUTS, above, atLeast, histogram, near } from './shared';
import { SAMPLE_NOTE, TRADING_DAYS, loadData, requireVariation, sampleData } from '../data';
import { choice, int, money, num, pct, rows } from '../fields';
import { formatValue, linspace, metric as m, n, p, range } from '../format';
import { invert, matVec, dot, ols } from '../math/linalg';
import { mulberry32, normalSampler } from '../math/random';
import { binomialCdf, chi2Sf, correlation, mean, normCdf, normInv, normPdf, quantileSorted, stdev, tInv, tPdf } from '../math/stats';
import { InputError, define, type Tone } from '../types';

export const quant = [
  define({
    slug: 'var-expected-shortfall',
    about: 'Measures market risk three ways (historical, normal, and Student t), scales it to Basel FRTB liquidity horizons, and backtests the VaR with the Kupiec test and the traffic-light rule.',
    inputs: { ...DATA_INPUTS, column: int('Column', 2, { min: 1, max: 8, group: 'Data' }), position: money('Position value', 25_000_000), side: choice('Position', 'long', { long: 'Long', short: 'Short' }), varLevel: pct('VaR confidence', 99, { min: 80, max: 99.9, step: 0.5 }), esLevel: pct('Expected shortfall confidence', 97.5, { min: 80, max: 99.9, step: 0.5 }), horizon: choice('Liquidity horizon', '10', { 10: '10 days (large-cap equity, major FX)', 20: '20 days (small-cap equity, other FX)', 40: '40 days (investment-grade credit)', 60: '60 days (high-yield credit, small-cap equity vol)', 120: '120 days (credit volatility, other credit)' }), window: int('Backtest window', 250, { min: 50, max: 1000 }) },
    presets: [{ name: 'FRTB: 97.5% ES', values: { varLevel: 99, esLevel: 97.5, horizon: '10' } }, { name: 'Illiquid credit', values: { horizon: '60' } }],
    compute: (v) => {
      const data = loadData(v.csv, v.csvKind, 1);
      if (v.column > data.names.length) throw new InputError(`Choose a column from 1 to ${data.names.length}.`, 'column');
      const sign = v.side === 'long' ? 1 : -1;
      const r = data.returns[v.column - 1].map((x) => sign * x);
      if (r.length < 30) throw new InputError('Risk estimates need at least 30 returns.', 'csv');
      requireVariation(r, data.names[v.column - 1]);
      const [mu, sd] = [mean(r), stdev(r)];
      const ratio = (es: number, limit: number) => (limit * v.position > 0 ? es / limit : null);
      const sorted = [...r].sort((a, b) => a - b);
      const [a, e] = [1 - v.varLevel / 100, 1 - v.esLevel / 100];
      const kurt = mean(r.map((x) => ((x - mu) / sd) ** 4)) - 3;
      // Method of moments: excess kurtosis 6/(ν-4), floored so ν stays finite.
      const df = Math.min(200, Math.max(4.1, 4 + 6 / Math.max(kurt, 0.01)));
      const st = sd * Math.sqrt((df - 2) / df);
      const count = Math.max(1, Math.round(sorted.length * e + 1e-9));
      const hist = { v: -quantileSorted(sorted, a), es: -mean(sorted.slice(0, count)) };
      const norm = { v: -(mu + sd * normInv(a)), es: -mu + (sd * normPdf(normInv(e))) / e };
      const tq = tInv(e, df);
      const stud = { v: -(mu + st * tInv(a, df)), es: -mu + ((st * tPdf(tq, df)) / e) * ((df + tq * tq) / (df - 1)) };
      const H = Math.sqrt(Number(v.horizon));
      const cash = (x: number) => x * v.position;
      // Rolling one-step-ahead backtest: each forecast sees only the past.
      const look = Math.min(250, Math.floor(r.length / 2));
      const start = Math.max(look, r.length - v.window);
      const series = range(start, r.length - 1).map((i) => { const past = r.slice(i - look, i); return { i, loss: -r[i], limit: -(mean(past) + stdev(past) * normInv(a)) }; });
      const hits = series.filter((x) => x.loss > x.limit).length;
      const T = series.length;
      const rate = hits / T;
      const like = (q: number) => (T - hits) * Math.log(1 - q) + (hits ? hits * Math.log(q) : 0);
      const lr = hits === T ? Infinity : -2 * (like(a) - like(hits ? rate : 1e-300));
      const cumulative = binomialCdf(hits, T, a);
      const [tone, light]: [Tone, string] = cumulative < 0.95 ? ['good', 'Green zone'] : cumulative < 0.9999 ? ['warn', 'Amber zone'] : ['bad', 'Red zone'];
      const kupiec = chi2Sf(lr, 1);
      const rejected = kupiec < 0.05;
      const finding = rejected ? `The Kupiec test rejects the normal VaR model: ${rate > a ? 'losses beat the VaR too often, so it understates risk.' : 'losses beat the VaR too rarely, so it overstates risk.'}` : `The normal VaR model is not rejected${tone === 'good' ? '' : ' by the Kupiec test'}.`;
      const bins = histogram(r, 40);
      return {
        headline: m('es', `Expected shortfall, ${n(v.esLevel)}%, ${v.horizon} days`, cash(hist.es) * H, 'money0', 'Historical, scaled by √time'),
        metrics: [m('es1', 'Expected shortfall, 1 day', cash(hist.es), 'money0'), m('var1', `${n(v.varLevel)}% VaR, 1 day`, cash(hist.v), 'money0'), m('varH', `${n(v.varLevel)}% VaR, ${v.horizon} days`, cash(hist.v) * H, 'money0'), m('tail', 'Tail heaviness (excess kurtosis)', kurt, 'num2', 'Zero for a normal distribution'), m('hits', 'Backtest exceptions', hits, 'int', `${n(T * a, 1)} expected in ${T} days`), m('kupiec', 'Kupiec test p-value', kupiec, 'pct', 'Below 5% rejects the model')],
        verdict: { tone: rejected && tone === 'good' ? 'warn' : tone, title: rejected && tone === 'good' ? `${light}, but the model is rejected` : light, text: `${hits} ${hits === 1 ? 'exception' : 'exceptions'} in ${T} days against ${n(T * a, 1)} expected. ${finding}${tone === 'good' ? '' : ' Under the Basel rule, 99% VaR over 250 days, this zone raises the capital multiplier.'}` },
        charts: [{ type: 'bar', title: 'Distribution of daily returns', x: { label: 'Daily return' }, y: { label: 'Days', format: 'int' }, categories: bins.centers.map((c) => p(c, 1)), series: [{ name: 'Days', values: bins.counts }] }, { type: 'line', title: 'Backtest: daily loss against the VaR forecast', x: { label: 'Day', format: 'int' }, y: { label: 'Loss', format: 'pct' }, series: [{ name: 'Daily loss', points: series.map((x) => [x.i, x.loss]) }, { name: 'VaR forecast', points: series.map((x) => [x.i, x.limit]) }] }],
        tables: [{ title: 'Methods compared, one day', columns: [{ label: 'Method' }, { label: `VaR ${n(v.varLevel)}%`, format: 'money0' }, { label: `ES ${n(v.esLevel)}%`, format: 'money0' }, { label: 'ES / VaR', format: 'num2' }], rows: [['Historical simulation', cash(hist.v), cash(hist.es), ratio(hist.es, hist.v)], ['Normal', cash(norm.v), cash(norm.es), ratio(norm.es, norm.v)], [`Student t, ${n(df, 1)} df`, cash(stud.v), cash(stud.es), ratio(stud.es, stud.v)]] }],
        warnings: [...(data.synthetic ? [SAMPLE_NOTE] : []), ...(above(10, sorted.length * e) ? [`Only ${count} observations fall in the ES tail, so the historical estimate is noisy.`] : [])],
      };
    },
    formulas: [{ name: 'VaR', expr: 'VaR_α = -quantile_(1-α)(P&L)' }, { name: 'Expected shortfall', expr: 'ES_α = E[ -P&L | P&L beyond the quantile ]' }, { name: 'Kupiec', expr: 'LR = -2 ln[ p^x(1-p)^(T-x) / (x/T)^x (1-x/T)^(T-x) ]' }],
    insights: ['The Basel market risk rules moved from 99% VaR to 97.5% ES. For a normal distribution the two are almost equal; the difference is entirely in the tail.', 'VaR says how often you will lose more than a number. ES says how much you lose when you do.', 'ES cannot be backtested as directly as VaR, so FRTB still counts VaR exceptions.'],
    assumptions: ['Square-root-of-time scaling assumes independent returns. FRTB applies horizons by risk factor in a nested sum and calibrates to a stress period; this is a single-factor view.', 'The backtest uses a rolling normal VaR so that it tests a model rather than fitting the sample.'],
    sources: [{ label: 'Basel Committee, Minimum capital requirements for market risk', url: 'https://www.bis.org/bcbs/publ/d457.htm' }],
  }),

  define({
    slug: 'garch-volatility',
    about: 'Fits a GARCH(1,1) or GJR model by maximum likelihood, tracks how volatility clusters, and forecasts it forward.',
    inputs: { ...DATA_INPUTS, column: int('Column', 2, { min: 1, max: 8, group: 'Data' }), source: choice('Without your own data, use', 'cluster', { cluster: 'A synthetic series with volatility clusters', factor: 'The factor-model sample' }, { group: 'Data', when: (v) => !v.csv }), model: choice('Model', 'garch', { garch: 'GARCH(1,1)', gjr: 'GJR-GARCH (asymmetric)' }), days: int('Forecast days', 60, { min: 5, max: 500 }) },
    presets: [{ name: 'Asymmetric', values: { model: 'gjr' } }],
    heavy: true,
    compute: (v) => {
      let r: number[];
      const own = v.csv.trim() !== '';
      if (!own && v.source === 'cluster') {
        const draw = normalSampler(99);
        let h = 1e-4;
        r = range(1, 1000).map(() => { const x = Math.sqrt(h) * draw(); h = 2e-6 + 0.05 * x * x + (x < 0 ? 0.08 * x * x : 0) + 0.89 * h; return x; });
      } else { const data = own ? loadData(v.csv, v.csvKind, 1) : sampleData(); if (v.column > data.names.length) throw new InputError(`Choose a column from 1 to ${data.names.length}.`, 'column'); r = data.returns[v.column - 1]; requireVariation(r, data.names[v.column - 1]); }
      if (r.length < 100) throw new InputError('GARCH needs at least 100 returns to fit.', 'csv');
      const mu = mean(r);
      const e = r.map((x) => x - mu);
      const long = mean(e.map((x) => x * x));
      const gjr = v.model === 'gjr';
      // Variance targeting: ω is fixed by the sample variance, which leaves a
      // smooth search over α, γ, and β.
      const path = (a: number, g: number, b: number) => { const w = long * (1 - a - g / 2 - b); let h = long; const out = [h]; for (let i = 1; i <= e.length; i++) { h = w + (a + (e[i - 1] < 0 ? g : 0)) * e[i - 1] ** 2 + b * h; out.push(h); } return out; };
      const ll = (a: number, g: number, b: number) => { if (a < 0 || a + g < 0 || b < 0 || a + g / 2 + b >= 0.9999) return -Infinity; const h = path(a, g, b); let t = 0; for (let i = 0; i < e.length; i++) t -= 0.5 * (Math.log(2 * Math.PI * h[i]) + e[i] ** 2 / h[i]); return t; };
      let best = { a: 0.05, g: gjr ? 0.05 : 0, b: 0.88, l: -Infinity };
      for (const a of [0.01, 0.04, 0.08, 0.14]) for (const g of gjr ? [0, 0.06, 0.12] : [0]) for (const b of [0.6, 0.8, 0.88, 0.93]) { const l = ll(a, g, b); if (l > best.l) best = { a, g, b, l }; }
      for (let step = 0.03; step > 1e-5; ) { let moved = false; for (const [da, dg, db] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [1, 0, -1], [-1, 0, 1], [0, 1, -1], [0, -1, 1]]) { if (dg && !gjr) continue; const [a, g, b] = [best.a + da * step, best.g + dg * step, best.b + db * step]; const l = ll(a, g, b); if (l > best.l + 1e-9) { best = { a, g, b, l }; moved = true; } } if (!moved) step /= 2; }
      const h = path(best.a, best.g, best.b);
      const persist = best.a + best.g / 2 + best.b;
      const now = h.at(-1)!;
      const annual = (x: number) => Math.sqrt(x * TRADING_DAYS);
      const forecast = range(0, v.days).map((k): [number, number] => [k, annual(long + (now - long) * persist ** k)]);
      const average = annual(mean(range(0, v.days - 1).map((k) => long + (now - long) * persist ** k)));
      const flat = -0.5 * e.length * (Math.log(2 * Math.PI * long) + 1);
      const lr = 2 * (best.l - flat);
      const z = e.map((x, i) => x / Math.sqrt(h[i]));
      const acf = (xs: number[]) => { const s = xs.map((x) => x * x); const c = correlation(s.slice(1), s.slice(0, -1)); return Number.isFinite(c) ? c : null; };
      return {
        headline: m('now', 'Volatility forecast for tomorrow', annual(now), 'pct', 'Annualized'),
        metrics: [m('long', 'Long-run volatility', annual(long), 'pct'), m('avg', `Average over ${v.days} days`, average, 'pct', 'The number to compare with implied volatility'), m('per', 'Persistence', persist, 'num', undefined, persist > 0.995 ? 'warn' : undefined), m('half', 'Half-life of a shock (days)', persist > 0 && persist < 1 ? Math.LN2 / -Math.log(persist) : null, 'num2'), m('a', 'α (reaction)', best.a, 'num'), ...(gjr ? [m('g', 'γ (extra reaction to losses)', best.g, 'num')] : []), m('b', 'β (memory)', best.b, 'num'), m('lr', 'Clustering test p-value', chi2Sf(Math.max(0, lr), gjr ? 3 : 2), 'pct4', 'Likelihood ratio against constant volatility'), m('acf', 'Clustering left after the fit', acf(z), 'num', `Was ${formatValue(acf(e), 'num')} in the raw returns`)],
        verdict: now > long * 1.1 ? { tone: 'warn', title: 'Volatility is above normal', text: 'The model expects it to fall back toward the long-run level.' } : now < long * 0.9 ? { tone: 'neutral', title: 'Volatility is below normal', text: 'The model expects it to rise toward the long-run level.' } : { tone: 'neutral', title: 'Volatility is near its long-run level', text: 'Little change is expected.' },
        charts: [{ type: 'line', title: 'Conditional volatility', x: { label: 'Day', format: 'int' }, y: { label: 'Annualized volatility', format: 'pct', zero: true }, series: [{ name: 'GARCH volatility', points: h.map((x, i) => [i, annual(x)]) }], refs: [{ axis: 'y', value: annual(long), label: 'Long run' }] }, { type: 'line', title: 'Forecast term structure', x: { label: 'Days ahead', format: 'int' }, y: { label: 'Annualized volatility', format: 'pct' }, series: [{ name: 'Forecast', points: forecast }], refs: [{ axis: 'y', value: annual(long), label: 'Long run' }] }, { type: 'line', title: 'Returns with a two-sigma band', x: { label: 'Day', format: 'int' }, y: { label: 'Daily return', format: 'pct' }, series: [{ name: 'Return', points: r.map((x, i) => [i, x]) }, { name: '+2σ', points: h.slice(0, -1).map((x, i) => [i, mu + 2 * Math.sqrt(x)]) }, { name: '-2σ', points: h.slice(0, -1).map((x, i) => [i, mu - 2 * Math.sqrt(x)]) }] }],
        warnings: own ? [] : [SAMPLE_NOTE],
      };
    },
    formulas: [{ name: 'GARCH(1,1)', expr: 'h_t = ω + α ε²_(t-1) + β h_(t-1)' }, { name: 'GJR', expr: 'h_t = ω + (α + γ 1[ε<0]) ε² + β h' }, { name: 'Forecast', expr: 'E[h_(t+k)] = h̄ + (h_t - h̄)(α + γ/2 + β)^k' }],
    insights: ['Direction is nearly unpredictable, but size is not: a big move today makes a big move tomorrow more likely.', 'In equities losses raise volatility more than equal gains. The γ term in GJR captures it.', 'Compare the average forecast with implied volatility over the same period to judge whether options look rich.'],
    assumptions: ['Normal innovations with variance targeting. Student t innovations fit the tails better.', 'Parameters are constant. Structural breaks show up as persistence close to 1.'],
  }),

  define({
    slug: 'black-litterman',
    about: 'Starts from the returns the market portfolio implies, blends in your views weighted by confidence, and produces allocations that stay sensible.',
    inputs: {
      assets: rows('Assets', { name: { label: 'Asset', type: 'text' }, w: { label: 'Market weight %', type: 'number', min: 0, max: 100 }, vol: { label: 'Volatility %', type: 'number', min: 0.1, max: 300 } }, [{ name: 'US equity', w: 45, vol: 16 }, { name: 'Developed ex-US', w: 18, vol: 17 }, { name: 'Emerging', w: 7, vol: 21 }, { name: 'Bonds', w: 30, vol: 5.5 }], { minRows: 2, maxRows: 7 }),
      rho: num('Equity-to-equity correlation', 0.75, { min: -0.15, max: 0.99, step: 0.05, help: 'Used between every pair except those with the last asset.' }), rhoLast: num('Correlation with the last asset', 0.15, { min: -0.9, max: 0.99, step: 0.05 }),
      views: rows('Views', { long: { label: 'Asset row', type: 'number', min: 1, max: 7 }, short: { label: 'Beats row (0 = absolute)', type: 'number', min: 0, max: 7 }, q: { label: 'By % a year', type: 'number', min: -100, max: 100 }, c: { label: 'Confidence %', type: 'number', min: 1, max: 99 } }, [{ long: 1, short: 2, q: 2, c: 50 }, { long: 4, short: 0, q: 2.5, c: 40 }], { minRows: 0, maxRows: 6 }),
      delta: num('Risk aversion', 2.8, { min: 0.1, max: 20, step: 0.1 }), tau: num('Uncertainty in the prior (τ)', 0.05, { min: 0.001, max: 1, step: 0.01 }), rf: pct('Risk-free rate', 4, { step: 0.1 }),
    },
    presets: [{ name: 'No views: hold the market', values: { views: [] } }, { name: 'One bold view', values: { views: [{ long: 3, short: 1, q: 4, c: 80 }] } }],
    compute: (v) => {
      const size = v.assets.length;
      const total = v.assets.reduce((t, a) => t + a.w, 0);
      if (!(total > 0)) throw new InputError('Market weights must add up to more than zero.', 'assets');
      const w = v.assets.map((a) => a.w / total);
      const S = v.assets.map((a, i) => v.assets.map((b, j) => ((i === j ? 1 : i === size - 1 || j === size - 1 ? v.rhoLast : v.rho) * a.vol * b.vol) / 1e4));
      const inverse = invert(S);
      const chol = S.map(() => Array<number>(size).fill(0));
      for (let i = 0; i < size; i++) for (let j = 0; j <= i; j++) { const s = S[i][j] - dot(chol[i].slice(0, j), chol[j].slice(0, j)); if (i === j && s <= 1e-14) throw new InputError('These correlations cannot all hold at once. Move them toward zero.', 'rho'); chol[i][j] = i === j ? Math.sqrt(s) : s / chol[j][j]; }
      if (!inverse) throw new InputError('The covariance matrix is singular.', 'rho');
      const prior = matVec(S, w).map((x) => v.delta * x);
      const P = v.views.map((q) => { const row = Array<number>(size).fill(0); if (q.long > size || q.short > size || q.long === q.short || !Number.isInteger(q.long) || !Number.isInteger(q.short)) throw new InputError(`Views must name asset rows from 1 to ${size}.`, 'views'); row[q.long - 1] = 1; if (q.short) row[q.short - 1] = -1; return row; });
      const Q = v.views.map((q) => q.q / 100 - (q.short ? 0 : v.rf / 100));
      let post = prior;
      if (P.length) {
        const tauS = S.map((r) => r.map((x) => x * v.tau));
        const PS = P.map((row) => matVec(tauS, row));
        // Idzorek-style confidence: Ω = (1/c - 1) diag(P τΣ Pᵀ).
        const middle = P.map((_, i) => P.map((q, j) => dot(PS[i], q) + (i === j ? (100 / v.views[i].c - 1) * dot(PS[i], P[i]) : 0)));
        const mi = invert(middle);
        if (!mi) throw new InputError('Two views say the same thing or contradict each other exactly. Remove one.', 'views');
        const gap = matVec(mi, P.map((row, i) => Q[i] - dot(row, prior)));
        post = prior.map((x, j) => x + PS.reduce((t, row, i) => t + row[j] * gap[i], 0));
      }
      const raw = matVec(inverse, post).map((x) => x / v.delta);
      const sumRaw = raw.reduce((a, b) => a + b, 0);
      const risk = (x: number[]) => Math.sqrt(dot(x, matVec(S, x)));
      const shift = (raw.reduce((t, x, i) => t + Math.abs(x - w[i]), 0) + Math.abs(1 - sumRaw)) / 2;
      const names = v.assets.map((a) => a.name);
      return {
        headline: m('sharpe', 'Expected Sharpe ratio after views', dot(raw, post) / risk(raw), 'num2'),
        metrics: [m('s0', 'Market portfolio Sharpe', dot(w, prior) / risk(w), 'num2'), m('ret', 'Expected return', dot(raw, post) + v.rf / 100, 'pct'), m('vol', 'Volatility', risk(raw), 'pct'), m('cash', 'Cash (negative = borrowed)', 1 - sumRaw, 'pct'), m('active', 'Active share against the market', shift, 'pct', 'Counts cash as a position'), m('te', 'Tracking error', risk(raw.map((x, i) => x - w[i])), 'pct')],
        charts: [{ type: 'bar', title: 'Expected excess returns', x: { label: 'Asset' }, y: { label: 'Excess return', format: 'pct' }, categories: names, series: [{ name: 'Implied by the market', values: prior }, { name: 'After your views', values: post }] }, { type: 'bar', title: 'Weights', x: { label: 'Asset' }, y: { label: 'Weight', format: 'pct' }, categories: names, series: [{ name: 'Market', values: w }, { name: 'Black-Litterman', values: raw }] }],
        tables: [{ title: 'Detail', columns: [{ label: 'Asset' }, { label: 'Implied excess return', format: 'pct' }, { label: 'After views', format: 'pct' }, { label: 'Market weight', format: 'pct' }, { label: 'New weight', format: 'pct' }, { label: 'Change', format: 'pct' }], rows: names.map((name, i) => [name, prior[i], post[i], w[i], raw[i], raw[i] - w[i]]) }],
      };
    },
    formulas: [{ name: 'Implied returns', expr: 'π = δ Σ w_mkt' }, { name: 'Posterior', expr: 'μ = π + τΣPᵀ(PτΣPᵀ + Ω)⁻¹(Q - Pπ)' }],
    insights: ['With no views you get the market portfolio back. Every deviation traces to a view you stated.', 'Views spread through correlations: being bullish on one region lifts its close relatives too.'],
    assumptions: ['Weights use the prior covariance, ignoring the small extra uncertainty in the posterior mean. Shorts and leverage are allowed.'],
  }),

  define({
    slug: 'pairs-trading',
    about: 'Backtests a mean-reverting spread between two series: estimates the hedge ratio, tests for reversion, trades entry and exit bands, and charges costs.',
    inputs: { ...DATA_INPUTS, a: int('Series A column', 1, { min: 1, max: 8, group: 'Data', when: (v) => Boolean(v.csv) }), b: int('Series B column', 2, { min: 1, max: 8, group: 'Data', when: (v) => Boolean(v.csv) }), half: num('Synthetic half-life in days', 12, { min: 1, max: 500, step: 1, group: 'Data', when: (v) => !v.csv }), train: pct('Share of data used to fit', 40, { min: 10, max: 80 }), entry: num('Enter at z-score', 2, { min: 0.1, max: 6, step: 0.25 }), exit: num('Exit at z-score', 0.5, { min: 0, max: 5, step: 0.25 }), stop: num('Stop out at z-score', 4, { min: 0.2, max: 20, step: 0.5 }), cost: num('Cost per trade, bp per leg', 3, { min: 0, max: 200, step: 1 }) },
    presets: [{ name: 'Slow reversion', values: { half: 60 } }, { name: 'High costs', values: { cost: 20 } }],
    compute: (v) => {
      if (v.exit >= v.entry || v.stop <= v.entry) throw new InputError('Set exit below entry, and stop above entry.', 'entry');
      let [A, B]: [number[], number[]] = [[], []];
      const own = v.csv.trim() !== '';
      if (own) { const data = loadData(v.csv, v.csvKind, 2); if (v.a === v.b || Math.max(v.a, v.b) > data.names.length) throw new InputError(`Choose two different columns from 1 to ${data.names.length}.`, 'b'); [A, B] = [data.prices[v.a - 1].map(Math.log), data.prices[v.b - 1].map(Math.log)]; }
      else { const draw = normalSampler(2026); let [x, s] = [Math.log(50), 0]; const k = 0.5 ** (1 / v.half); for (let i = 0; i < 1000; i++) { x += 0.0002 + 0.012 * draw(); s = k * s + 0.02 * Math.sqrt(1 - k * k) * draw(); B.push(x); A.push(0.3 + 0.9 * x + s); } }
      const cut = Math.floor((A.length * v.train) / 100);
      if (cut < 30 || A.length - cut < 30) throw new InputError('Needs at least 30 observations on each side of the split.', 'csv');
      requireVariation(A.slice(0, cut), 'Series A');
      requireVariation(B.slice(0, cut), 'Series B');
      const fit = ols(A.slice(0, cut), [B.slice(0, cut)])!;
      const [alpha, beta] = fit.coefficients;
      const spread = A.map((x, i) => x - alpha - beta * B[i]);
      const inside = spread.slice(0, cut);
      requireVariation(inside, 'The spread between the two series');
      const [mu, sd] = [mean(inside), stdev(inside)];
      const z = spread.map((x) => (x - mu) / sd);
      const lag = ols(inside.slice(1).map((x, i) => x - inside[i]), [inside.slice(0, -1)]);
      if (!lag) throw new InputError('The spread changes too little in the training data to measure mean reversion.', 'csv');
      const speed = lag.coefficients[1];
      const halfLife = speed < 0 && speed > -1 ? Math.LN2 / -Math.log1p(speed) : null;
      let [pos, stopped, equity, trades, wins, open] = [0, 0, 0, 0, 0, 0];
      const gross = 1 + Math.abs(beta);
      const daily: number[] = [];
      const line: [number, number][] = [[cut, 0]];
      const fee = (v.cost / 1e4) * gross;
      for (let i = cut + 1; i < z.length; i++) {
        // Position was chosen on yesterday's close, so there is no look-ahead.
        // `stopped` is the side of a stop-out, kept until z is back at the exit band.
        let pnl = pos * (spread[i] - spread[i - 1]);
        const before = pos;
        if (pos !== 0 && (Math.abs(z[i]) >= v.stop || pos * z[i] >= -v.exit)) { stopped = Math.abs(z[i]) >= v.stop ? Math.sign(z[i]) : 0; pos = 0; }
        else if (pos === 0) { if (stopped * z[i] <= v.exit) stopped = 0; if (!stopped && Math.abs(z[i]) >= v.entry && Math.abs(z[i]) < v.stop) pos = -Math.sign(z[i]); }
        if (pos !== before) { pnl -= fee; if (before === 0) { open = equity; trades++; } }
        equity += pnl / gross;
        if (before !== 0 && pos === 0 && equity > open) wins++;
        daily.push(pnl / gross);
        line.push([i, equity]);
      }
      const sdDaily = stdev(daily);
      const sharpe = sdDaily > 0 ? (mean(daily) / sdDaily) * Math.sqrt(TRADING_DAYS) : null;
      const closed = trades - (pos !== 0 ? 1 : 0);
      const stationary = lag.tStats[1] < -3.34;
      return {
        headline: m('sharpe', 'Out-of-sample Sharpe ratio', sharpe, 'num2', 'After costs'),
        metrics: [m('ret', 'Out-of-sample return on gross capital', equity, 'pct'), m('beta', 'Hedge ratio', beta, 'num'), m('half', 'Half-life of the spread (days)', halfLife, 'num2'), m('adf', 'Engle-Granger t-statistic', lag.tStats[1], 'num2', 'Below about -3.34 supports cointegration at 5%', stationary ? 'good' : 'warn'), m('trades', 'Trades opened', trades, 'int'), m('win', 'Closed trades that made money', closed > 0 ? wins / closed : null, 'pct')],
        verdict: stationary ? { tone: 'good', title: 'The fitted spread mean-reverts', text: 'That is evidence about the training window only. The out-of-sample curve is the test.' } : { tone: 'warn', title: 'No solid evidence of mean reversion', text: 'Trading this spread is a bet that two series happen to stay together.' },
        charts: [{ type: 'line', title: 'Spread z-score', x: { label: 'Day', format: 'int' }, y: { label: 'Z-score', format: 'num2' }, series: [{ name: 'Z-score', points: z.map((x, i) => [i, x]) }], refs: [{ axis: 'y', value: v.entry, label: 'Enter short' }, { axis: 'y', value: -v.entry, label: 'Enter long' }, { axis: 'x', value: cut, label: 'Trading starts' }] }, { type: 'line', title: 'Cumulative return, out of sample', x: { label: 'Day', format: 'int' }, y: { label: 'Return', format: 'pct' }, series: [{ name: 'Strategy', points: line }], refs: [{ axis: 'y', value: 0, label: 'Zero' }] }],
        warnings: own ? [] : ['Synthetic prices built to be cointegrated, so results are flattering by construction. Paste your own pair to test a real one.'],
      };
    },
    formulas: [{ name: 'Spread', expr: 's_t = ln A_t - α - β ln B_t' }, { name: 'Half-life', expr: 'ln 2 / -ln(1 + θ), from Δs_t = c + θ s_(t-1)' }],
    insights: ['Correlation is not cointegration. Two stocks can move together daily and still drift apart for good.', 'If you scan 500 pairs, about 25 will look cointegrated at 5% by luck alone.', 'The half-life sets the holding period. If it is longer than you can wait, costs and margin will win.'],
    assumptions: ['Trades at the close that produced the signal’s next-day return, with fixed costs, no borrow fees, and no market impact.', 'The hedge ratio and bands are frozen after the training window.'],
  }),

  define({
    slug: 'kelly-criterion',
    about: 'Finds the bet size that maximizes long-run growth, for a simple wager or an investment, and shows why most professionals bet a fraction of it.',
    inputs: { mode: choice('Type', 'bet', { bet: 'Repeated bet', invest: 'Continuous investment' }), prob: pct('Chance of winning', 55, { min: 0.1, max: 99.9, step: 0.5, when: (v) => v.mode === 'bet' }), odds: num('Win per 1 risked', 1, { min: 0.001, max: 1000, step: 0.1, when: (v) => v.mode === 'bet' }), loss: pct('Share of the stake lost on a loss', 100, { min: 1, when: (v) => v.mode === 'bet' }), mu: pct('Expected excess return', 6, { min: -100, max: 500, when: (v) => v.mode === 'invest' }), sigma: pct('Volatility', 18, { min: 0.1, max: 500, when: (v) => v.mode === 'invest' }), fraction: pct('Fraction of Kelly you use', 50, { max: 300 }), rounds: int('Bets, or years', 200, { min: 5, max: 1000 }), seed: int('Random seed', 8, { max: 1e9 }) },
    presets: [{ name: 'Biased coin, 60%', values: { mode: 'bet', prob: 60, odds: 1, fraction: 100 } }, { name: 'S&P-like investment', values: { mode: 'invest', mu: 5, sigma: 16, rounds: 30 } }, { name: 'Overbetting: 2x Kelly', values: { mode: 'bet', fraction: 200 } }],
    compute: (v) => {
      const bet = v.mode === 'bet';
      const [q, b, l] = [v.prob / 100, v.odds, v.loss / 100];
      const [mu, s] = [v.mu / 100, v.sigma / 100];
      const edge = !bet ? mu : near(q * b, (1 - q) * l) ? 0 : q * b - (1 - q) * l;
      const full = edge <= 0 ? 0 : bet ? q / l - (1 - q) / b : mu / (s * s);
      const growth = (f: number) => (bet ? (atLeast(f * l, 1) ? -Infinity : q * Math.log1p(f * b) + (1 - q) * Math.log1p(-f * l)) : f * mu - (f * f * s * s) / 2);
      const used = (full * v.fraction) / 100;
      const g = growth(used);
      const draw = normalSampler(v.seed);
      const levels = [...new Set([0.5, 1, 2, v.fraction / 100])].slice(0, 4);
      const shocks = range(1, v.rounds).map(() => draw());
      const wealth = (f: number): [number, number][] => { let x = 0; return [[0, 1], ...shocks.map((z, i): [number, number] => { if (bet) { const won = normCdf(z) < q; const change = won ? 1 + f * b : 1 - f * l; x = !won && atLeast(f * l, 1) ? -Infinity : x + Math.log(change); } else x += f * mu - (f * f * s * s) / 2 + f * s * z; return [i + 1, Math.exp(x)]; })]; };
      const share = full > 0 ? g / growth(full) : null; // of the maximum growth; -Infinity when one loss takes everything
      const flat = share !== null && Math.abs(share) < 1e-9;
      const grows = share !== null && share > 0 && !flat;
      // Without growth, wealth halves sooner or later. The formula holds below
      // twice Kelly, where a continuous investment stops growing; a bet may go on.
      const half = share === null ? null : used > 0 && !grows ? 1 : v.fraction < 200 ? 0.5 ** (200 / v.fraction - 1) : null;
      const grid = linspace(0, bet ? Math.min(0.999 / l, Math.max(full * 2.5, 0.1)) : Math.max(full * 2.5, 0.5), 101);
      return {
        headline: m('full', 'Full Kelly size', full, 'pct', bet ? 'Share of bankroll per bet' : 'Share of wealth invested; above 100% means leverage'),
        metrics: [m('used', 'Your size', used, 'pct'), m('g', bet ? 'Growth per bet' : 'Excess growth a year', Number.isFinite(g) ? Math.expm1(g) : -1, 'pct'), m('share', 'Share of maximum growth kept', share !== null && Number.isFinite(share) ? share : null, 'pct'), m('edge', bet ? 'Edge per 1 staked' : 'Sharpe ratio', bet ? edge : mu / s, bet ? 'pct' : 'num2'), m('half', 'Chance of ever losing half', half, 'pct', 'Continuous approximation'), m('double', bet ? 'Bets to double, on average' : 'Years to double', grows ? Math.LN2 / g : null, 'num2')],
        verdict: edge <= 0 ? { tone: 'bad', title: 'No edge, no bet', text: 'The expected value is zero or negative. No sizing rule can fix that.' } : used === 0 ? { tone: 'neutral', title: 'Nothing at stake', text: 'At 0% of Kelly your wealth neither grows nor shrinks.' } : g === -Infinity ? { tone: 'bad', title: 'One loss wipes you out', text: 'At this size a single loss takes everything, however good the odds.' } : flat ? { tone: 'bad', title: 'All risk, no growth', text: 'At this size long-run growth is zero, even though the odds are in your favor.' } : !grows ? { tone: 'bad', title: 'Overbetting to ruin', text: 'At this size long-run growth is negative, even though the odds are in your favor.' } : v.fraction > 100 ? { tone: 'warn', title: 'More risk for less growth', text: 'Past full Kelly you add volatility and lose growth at the same time.' } : { tone: 'good', title: `${n(v.fraction)}% Kelly`, text: `Half Kelly keeps ${p(growth(full / 2) / growth(full), 0)} of the maximum growth with half the money at risk.` },
        charts: [{ type: 'line', title: 'Growth against bet size', x: { label: bet ? 'Share of bankroll' : 'Exposure', format: 'pct' }, y: { label: 'Growth rate', format: 'pct' }, series: [{ name: 'Growth', points: grid.map((f) => { const y = growth(f); return [f, Number.isFinite(y) ? y : null]; }) }], refs: [{ axis: 'x', value: full, label: 'Full Kelly' }, { axis: 'x', value: used, label: 'You' }] }, { type: 'line', title: 'One run of luck, different sizes', x: { label: bet ? 'Bets' : 'Years', format: 'int' }, y: { label: 'Wealth, start = 1', format: 'num2' }, series: levels.map((k) => ({ name: `${n(k * 100)}% Kelly`, points: wealth(full * k) })), note: 'Every line faces the same outcomes. Change the seed for another run.' }],
      };
    },
    formulas: [{ name: 'Bet', expr: 'f* = p/l - (1 - p)/b' }, { name: 'Investment', expr: 'f* = μ / σ²' }],
    insights: ['Your edge is an estimate, and overestimating it makes you overbet. Fractional Kelly is insurance against your own optimism.', 'At full Kelly you have a 50% chance of seeing your wealth cut in half at some point.'],
    assumptions: ['Bets are independent, the edge is known, and stakes are infinitely divisible. Correlated positions need a joint calculation.'],
  }),

  define({
    slug: 'market-making',
    about: 'Simulates an Avellaneda-Stoikov market maker that skews its quotes to manage inventory, against one that quotes symmetrically around the mid.',
    inputs: { s: money('Mid price', 100, { min: 0.01 }), sigma: num('Volatility per √day', 2, { min: 0.01, max: 1000, step: 0.1, help: 'In price units, over one session.' }), gamma: num('Risk aversion (γ)', 0.1, { min: 0.0001, max: 10, step: 0.05 }), k: num('Order flow decay (k)', 1.5, { min: 0.01, max: 100, step: 0.1, help: 'How fast fill rates fall as quotes move away from the mid.' }), a: num('Order arrival rate (A)', 140, { min: 1, max: 5000, step: 10, help: 'Market orders per side per session that would hit a quote at the mid.' }), steps: int('Time steps', 200, { min: 50, max: 500 }), paths: int('Sessions', 500, { min: 50, max: 2000 }), seed: int('Random seed', 4, { max: 1e9 }) },
    presets: [{ name: 'Original paper settings', values: { gamma: 0.1, k: 1.5, a: 140, sigma: 2 } }, { name: 'Nearly risk neutral', values: { gamma: 0.01 } }, { name: 'Very risk averse', values: { gamma: 0.5 } }],
    heavy: true,
    compute: (v) => {
      const dt = 1 / v.steps;
      if (v.a * dt > 1) throw new InputError('More than one order arrives per step. Use more time steps or a lower arrival rate.', 'steps');
      const spreadAt = (left: number) => v.gamma * v.sigma ** 2 * left + (2 / v.gamma) * Math.log(1 + v.gamma / v.k);
      const average = mean(range(0, v.steps - 1).map((i) => spreadAt(1 - i * dt)));
      const run = (skew: boolean, seed: number, record = false) => {
        const draw = normalSampler(seed);
        const uniform = mulberry32(~seed);
        let [s, q, cash, fills] = [v.s, 0, 0, 0];
        const trace: { t: number; s: number; bid: number; ask: number; q: number; pnl: number }[] = [];
        for (let i = 0; i < v.steps; i++) {
          const left = 1 - i * dt;
          const r = skew ? s - q * v.gamma * v.sigma ** 2 * left : s;
          const half = (skew ? spreadAt(left) : average) / 2;
          const [bid, ask] = [r - half, r + half];
          const chance = (d: number) => Math.min(1, v.a * Math.exp(-v.k * Math.max(d, 0)) * dt);
          const [u1, u2] = [uniform(), uniform()];
          if (u1 < chance(ask - s)) { q--; cash += ask; fills++; }
          if (u2 < chance(s - bid)) { q++; cash -= bid; fills++; }
          s += v.sigma * Math.sqrt(dt) * draw();
          if (record) trace.push({ t: i * dt, s, bid, ask, q, pnl: cash + q * s });
        }
        return { pnl: cash + q * s, q, fills, trace };
      };
      const smart = range(1, v.paths).map((i) => run(true, v.seed * 7919 + i, i === 1));
      const plain = range(1, v.paths).map((i) => run(false, v.seed * 7919 + i));
      const show = smart[0].trace;
      const stats = (list: typeof smart) => { const x = list.map((y) => y.pnl); const sorted = [...x].sort((a, b) => a - b); return { mean: mean(x), sd: stdev(x), low: quantileSorted(sorted, 0.05), q: Math.sqrt(mean(list.map((y) => y.q ** 2))), fills: mean(list.map((y) => y.fills)) }; };
      const [S, P] = [stats(smart), stats(plain)];
      const both = histogram([...smart, ...plain].map((x) => x.pnl), 30);
      const lo = both.centers[0] - both.width / 2;
      const count = (list: typeof smart) => { const c = Array<number>(30).fill(0); for (const x of list) c[Math.min(29, Math.max(0, Math.floor((x.pnl - lo) / both.width)))]++; return c; };
      return {
        headline: m('sd', 'Profit risk against symmetric quoting', P.sd > 0 ? S.sd / P.sd - 1 : null, 'pct', 'Change in the standard deviation of session profit', P.sd === 0 || near(S.sd, P.sd) ? undefined : S.sd < P.sd ? 'good' : 'bad'),
        metrics: [m('mean', 'Average session profit', S.mean, 'money'), m('msd', 'Profit standard deviation', S.sd, 'money'), m('ratio', 'Profit per unit of risk', S.sd > 0 ? S.mean / S.sd : null, 'num2', P.sd > 0 ? `Symmetric: ${n(P.mean / P.sd, 2)}` : undefined), m('spread', 'Opening spread', spreadAt(1), 'money'), m('fills', 'Fills per session', S.fills, 'num2'), m('q', 'Typical closing inventory', S.q, 'num2', `Symmetric: ${n(P.q, 2)}`), m('low', '5th percentile profit', S.low, 'money')],
        charts: [{ type: 'line', title: 'Quotes during one session', x: { label: 'Session', format: 'pct' }, y: { label: 'Price', format: 'money' }, series: [{ name: 'Mid', points: show.map((x) => [x.t, x.s]) }, { name: 'Bid', points: show.map((x) => [x.t, x.bid]) }, { name: 'Ask', points: show.map((x) => [x.t, x.ask]) }] }, { type: 'line', title: 'Inventory during the same session', x: { label: 'Session', format: 'pct' }, y: { label: 'Units held', format: 'int' }, series: [{ name: 'Inventory', points: show.map((x) => [x.t, x.q]), step: true }], refs: [{ axis: 'y', value: 0, label: 'Flat' }] }, { type: 'bar', title: 'Session profit: inventory-aware against symmetric', x: { label: 'Profit' }, y: { label: 'Sessions', format: 'int' }, categories: both.centers.map((c) => n(c, 0)), series: [{ name: 'Inventory-aware', values: count(smart) }, { name: 'Symmetric', values: count(plain) }] }],
        tables: [{ title: 'Strategies compared', columns: [{ label: 'Strategy' }, { label: 'Average profit', format: 'money' }, { label: 'Std deviation', format: 'money' }, { label: '5th percentile', format: 'money' }, { label: 'Fills', format: 'num2' }, { label: 'Closing inventory (RMS)', format: 'num2' }], rows: [['Inventory-aware', S.mean, S.sd, S.low, S.fills, S.q], ['Symmetric, same average spread', P.mean, P.sd, P.low, P.fills, P.q]] }],
      };
    },
    formulas: [{ name: 'Reservation price', expr: 'r = s - q γ σ² (T - t)' }, { name: 'Optimal spread', expr: 'δ_a + δ_b = γσ²(T - t) + (2/γ) ln(1 + γ/k)' }, { name: 'Fill rate', expr: 'λ(δ) = A e^(-kδ)' }],
    insights: ['The skew gives up a little spread to shed inventory. Average profit barely changes while the risk drops sharply.', 'The model has no informed traders. In practice adverse selection, not inventory, is what puts market makers out of business.'],
    assumptions: ['Driftless mid price, one unit per quote, no fees, no queue, and no latency.'],
    sources: [{ label: 'Avellaneda and Stoikov (2008), High-frequency trading in a limit order book', url: 'https://doi.org/10.1080/14697680701381228' }],
  }),

  define({
    slug: 'optimal-execution',
    about: 'Schedules a large order with the Almgren-Chriss model, trading market impact against the risk of waiting, and compares it with TWAP and an immediate block.',
    inputs: { side: choice('Order', 'sell', { sell: 'Sell', buy: 'Buy' }), qty: int('Shares', 1_000_000, { min: 1 }), price: money('Price', 50, { min: 0.01 }), adv: int('Average daily volume', 5_000_000, { min: 1 }), vol: pct('Annual volatility', 32, { min: 0.1, max: 500 }), spread: num('Bid-ask spread, bp', 4, { min: 0, max: 1000, step: 1 }), days: num('Time allowed, days', 5, { min: 0.1, max: 60, step: 0.5 }), n: int('Trading slices', 20, { min: 2, max: 200 }), eta: num('Temporary impact coefficient', 1, { min: 0.01, max: 20, step: 0.1, help: '1 means trading 1% of daily volume a day moves the price by one spread.' }), gamma: num('Permanent impact coefficient', 1, { min: 0, max: 20, step: 0.1, help: '1 means trading 10% of daily volume moves the price by one spread for good.' }), lambda: num('Risk aversion (×10⁻⁶)', 1, { min: 0.0001, max: 1000, step: 0.5 }) },
    presets: [{ name: 'Patient', values: { lambda: 0.05 } }, { name: 'Urgent', values: { lambda: 10 } }, { name: 'Illiquid small cap', values: { qty: 300_000, adv: 400_000, price: 12, vol: 55, spread: 40 } }],
    compute: (v) => {
      const tau = v.days / v.n;
      const sigma = (v.vol / 100 / Math.sqrt(TRADING_DAYS)) * v.price;
      const half = (v.spread / 2e4) * v.price;
      const unit = Math.max(v.spread, 0.1) * 1e-4 * v.price;
      const eta = (v.eta * unit) / (0.01 * v.adv);
      const gamma = (v.gamma * unit) / (0.1 * v.adv);
      const tilde = eta - (gamma * tau) / 2;
      if (!(tilde > 1e-9 * eta)) throw new InputError('Permanent impact dominates at this slice length. Use more slices or a larger temporary coefficient.', 'gamma');
      const X = v.qty;
      const holdings = (lambda: number) => { const k2 = (lambda * sigma ** 2) / tilde; const kappa = Math.acosh(1 + (k2 * tau * tau) / 2) / tau; return { kappa, x: range(0, v.n).map((j) => (kappa * v.days < 1e-6 ? X * (1 - j / v.n) : kappa * v.days > 600 ? X * Math.exp(-kappa * j * tau) * (j === v.n ? 0 : 1) : (X * Math.sinh(kappa * (v.days - j * tau))) / Math.sinh(kappa * v.days))) }; };
      const cost = (x: number[], slice = tau) => { let [e, r] = [half * X + (gamma * X * X) / 2, 0]; for (let j = 1; j < x.length; j++) { const trade = x[j - 1] - x[j]; e += ((eta - (gamma * slice) / 2) / slice) * trade ** 2; r += slice * x[j] ** 2; } return { e, sd: sigma * Math.sqrt(r) }; };
      const lambda = v.lambda * 1e-6;
      const plan = holdings(lambda);
      const twap = range(0, v.n).map((j) => X * (1 - j / v.n));
      const [A, T, B] = [cost(plan.x), cost(twap), cost([X, 0])];
      const notional = X * v.price;
      const bp = (y: number) => (y / notional) * 1e4;
      const frontier = linspace(-4, 2, 40).map((d) => cost(holdings(v.lambda * 1e-6 * 10 ** d).x));
      const score = (c: { e: number; sd: number }) => c.e + lambda * c.sd ** 2;
      return {
        headline: m('cost', 'Expected cost', bp(A.e), 'bps', 'Against the arrival price'),
        metrics: [m('cash', 'Expected cost in cash', A.e, 'money0'), m('risk', 'Timing risk, one standard deviation', bp(A.sd), 'bps'), m('var', '95% worst-case cost', bp(A.e + 1.645 * A.sd), 'bps'), m('half', 'Trade half-life', plan.kappa > 1e-9 ? 1 / plan.kappa : null, 'num2', 'Days: the natural speed for this risk aversion'), m('first', 'Traded in the first slice', (plan.x[0] - plan.x[1]) / X, 'pct'), m('part', 'Order as a share of daily volume', X / v.adv, 'pct', undefined, X / v.adv > 0.5 ? 'warn' : undefined), m('gain', 'Risk-adjusted saving over TWAP', bp(score(T) - score(A)), 'bps')],
        charts: [{ type: 'line', title: 'Shares left to trade', x: { label: 'Days', format: 'num2' }, y: { label: 'Shares', format: 'int', zero: true }, series: [{ name: 'Optimal', points: plan.x.map((x, j) => [j * tau, x]) }, { name: 'TWAP', points: twap.map((x, j) => [j * tau, x]) }] }, { type: 'scatter', title: 'Efficient trading frontier', x: { label: 'Timing risk (bp)', format: 'num2' }, y: { label: 'Expected cost (bp)', format: 'num2' }, groups: [{ name: 'Strategies', points: [[bp(A.sd), bp(A.e)], [bp(T.sd), bp(T.e)]], labels: ['Your order', 'TWAP'], emphasis: true }], lines: [{ name: 'Frontier', points: frontier.map((c) => [bp(c.sd), bp(c.e)]) }] }],
        tables: [{ title: 'Strategies compared', columns: [{ label: 'Strategy' }, { label: 'Expected cost', format: 'bps' }, { label: 'Timing risk', format: 'bps' }, { label: '95% cost', format: 'bps' }], rows: ([['Optimal', A], ['TWAP', T], ['Everything in the first slice', B]] as const).map(([label, c]) => [label, bp(c.e), bp(c.sd), bp(c.e + 1.645 * c.sd)]) }, { title: 'Schedule', columns: [{ label: 'Slice', format: 'int' }, { label: 'Day', format: 'num2' }, { label: `Shares to ${v.side}`, format: 'int' }, { label: 'Left', format: 'int' }, { label: 'Share of volume', format: 'pct' }], rows: plan.x.slice(1).map((x, j) => [j + 1, (j + 1) * tau, plan.x[j] - x, x, (plan.x[j] - x) / (v.adv * tau)]) }],
      };
    },
    formulas: [{ name: 'Holdings', expr: 'x(t) = X sinh(κ(T - t)) / sinh(κT)' }, { name: 'Urgency', expr: 'κ ≈ √(λσ²/η)' }, { name: 'Objective', expr: 'min E[cost] + λ Var[cost]' }],
    insights: ['The half-life does not depend on order size: under linear impact, a bigger order trades bigger slices on the same schedule.', 'TWAP is optimal only if you do not care about risk.', 'Real impact grows closer to the square root of size, so this overstates the cost of very large orders and understates small ones.'],
    assumptions: ['Linear impact, constant volatility and volume, no price trend. Coefficients follow the scaling in the original paper; calibrate them to your own fills.'],
    sources: [{ label: 'Almgren and Chriss (2000), Optimal execution of portfolio transactions', url: 'https://doi.org/10.21314/JOR.2001.041' }],
  }),
];
