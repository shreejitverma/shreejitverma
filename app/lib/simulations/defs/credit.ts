import { choice, int, money, num, pct, bps } from '../fields';
import { linspace, metric as m, n, range } from '../format';
import { findRoots } from '../math/finance';
import { bsm } from '../math/options';
import { normCdf, normInv, normPdf } from '../math/stats';
import { InputError, define } from '../types';

const HAZARDS = [0, ...linspace(1e-5, 0.02, 40), ...linspace(0.03, 1, 60), ...linspace(1.5, 30, 60)];

// Quarterly CDS legs under a flat hazard and a flat continuous rate, per unit
// notional. Default is assumed mid-period, with accrued premium paid.
function cdsLegs(hazard: number, r: number, recovery: number, t: number) {
  const periods = Math.round(t * 4);
  let [annuity, protection] = [0, 0];
  for (let i = 1; i <= periods; i++) {
    const [s0, s1] = [Math.exp(-hazard * (i - 1) * 0.25), Math.exp(-hazard * i * 0.25)];
    const mid = Math.exp(-r * (i - 0.5) * 0.25);
    annuity += 0.25 * s1 * Math.exp(-r * i * 0.25) + 0.125 * (s0 - s1) * mid;
    protection += (1 - recovery) * (s0 - s1) * mid;
  }
  return { annuity, protection };
}

export const credit = [
  define({
    slug: 'credit-default-swap',
    about: 'Turns a CDS spread into default probabilities and prices the standard contract: the upfront payment against a fixed 100 or 500 bp coupon.',
    inputs: { side: choice('Position', 'buy', { buy: 'Buy protection', sell: 'Sell protection' }), notional: money('Notional', 10_000_000, { min: 1 }), spread: bps('Market spread', 180, { min: 0.1, step: 5 }), coupon: choice('Standard coupon', '100', { 100: '100 bp (investment grade)', 500: '500 bp (high yield)' }), recovery: pct('Recovery rate', 40, { max: 99, step: 5 }), t: choice('Maturity', '5', { 1: '1 year', 3: '3 years', 5: '5 years', 7: '7 years', 10: '10 years' }), r: pct('Discount rate (continuous)', 3.8, { min: -5, max: 50, step: 0.1 }) },
    presets: [{ name: 'Investment grade', values: { spread: 65, coupon: '100', recovery: 40 } }, { name: 'High yield', values: { spread: 420, coupon: '500', recovery: 40 } }, { name: 'Distressed', values: { spread: 2200, coupon: '500', recovery: 25 } }],
    compute: (v) => {
      const [T, rec, r, s] = [Number(v.t), v.recovery / 100, v.r / 100, v.spread / 1e4];
      // The intensity that makes a spread fair at a recovery rate, if there is one.
      const solve = (spread: number, q = rec) => findRoots((h) => { const l = cdsLegs(h, r, q, T); return l.protection - spread * l.annuity; }, HAZARDS).at(0);
      const hazard = solve(s);
      if (hazard === undefined) throw new InputError('No default intensity up to 3,000% a year supports this spread. Lower the recovery rate or the spread.', 'spread');
      const { annuity, protection } = cdsLegs(hazard, r, rec, T);
      const sign = v.side === 'buy' ? 1 : -1;
      const upfront = protection - (Number(v.coupon) / 1e4) * annuity;
      const value = (spread: number) => { const h = solve(spread); if (h === undefined) return null; const l = cdsLegs(h, r, rec, T); return l.protection - (Number(v.coupon) / 1e4) * l.annuity; };
      // Centered on the spread, or one-sided when half a basis point below it is negative.
      const from = s >= 5e-5 ? s - 5e-5 : s;
      const [narrow, wide] = [value(from), value(from + 1e-4)];
      const survive = (t: number) => Math.exp(-hazard * t);
      const recoveries = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6];
      return {
        headline: m('up', 'Upfront payment to you', -sign * upfront * v.notional, 'money0', 'Negative means you pay'),
        metrics: [m('points', 'Points upfront', upfront, 'pct'), m('hazard', 'Default intensity', hazard, 'pct', 'Per year, risk-neutral'), m('pd', `${T}-year default probability`, 1 - survive(T), 'pct'), m('pd1', '1-year default probability', 1 - survive(1), 'pct'), m('triangle', 'Credit triangle estimate', s / (1 - rec), 'pct', 'Spread / (1 - recovery)'), m('rpv', 'Risky annuity', annuity, 'num'), m('cs01', 'CS01', narrow !== null && wide !== null ? sign * v.notional * (wide - narrow) : null, 'money0', 'Change in value if the spread widens 1 bp'), m('jtd', 'Jump to default', sign * v.notional * (1 - rec - upfront), 'money0', 'Change in value if the name defaults today')],
        charts: [{ type: 'line', title: 'Survival probability', x: { label: 'Years', format: 'num' }, y: { label: 'Probability', format: 'pct', max: 1 }, series: [{ name: 'Survival', points: linspace(0, 10, 41).map((t) => [t, survive(t)]) }], refs: [{ axis: 'x', value: T, label: 'Maturity' }] }],
        tables: [{ title: 'Default probability implied at other recovery rates', columns: [{ label: 'Recovery', format: 'pct' }, { label: 'Intensity', format: 'pct' }, { label: `${T}-year default probability`, format: 'pct' }], rows: recoveries.map((q) => { const h = solve(s, q); return h === undefined ? [q, null, null] : [q, h, 1 - Math.exp(-h * T)]; }) }],
      };
    },
    formulas: [{ name: 'Par condition', expr: 'spread × risky annuity = (1 - R) × PV(default)' }, { name: 'Credit triangle', expr: 'λ ≈ s / (1 - R)' }],
    insights: ['These are risk-neutral probabilities. They exceed historical default rates because investors are paid to carry default risk.', 'A spread alone cannot separate default probability from recovery: assume a higher recovery and the same spread implies more default.'],
    assumptions: ['A flat hazard and discount rate, with quarterly premiums. The ISDA standard model uses a dated swap curve, so expect small differences from a dealer screen.'],
  }),

  define({
    slug: 'merton-credit-model',
    about: 'Treats a company’s equity as a call option on its assets to back out asset value, distance to default, and the credit spread its share price implies.',
    inputs: { equity: money('Market value of equity', 4_000), sigmaE: pct('Equity volatility', 45, { min: 1, max: 300, step: 1 }), debt: money('Face value of debt', 6_000, { min: 0.01 }), t: num('Debt horizon', 1, { min: 0.1, max: 30, step: 0.5 }), r: pct('Risk-free rate', 4, { min: -5, max: 50, step: 0.1 }), mu: pct('Expected asset return', 7, { min: -50, step: 0.5, help: 'Used only for the real-world default probability.' }) },
    presets: [{ name: 'Healthy industrial', values: { equity: 12000, sigmaE: 26, debt: 5000 } }, { name: 'Leveraged borrower', values: { equity: 4000, sigmaE: 45, debt: 6000 } }, { name: 'Near distress', values: { equity: 600, sigmaE: 110, debt: 6000 } }],
    compute: (v) => {
      if (!(v.equity > 0)) throw new InputError('Equity must be above zero.', 'equity');
      const [E, sE, D, T, r] = [v.equity, v.sigmaE / 100, v.debt, v.t, v.r / 100];
      // For each asset volatility the equity price pins the asset value; the
      // outer search matches the equity volatility.
      const assetValue = (sV: number) => { let [lo, hi] = [E, E + D * Math.max(1, Math.exp(-r * T))]; for (let i = 0; i < 100; i++) { const mid = (lo + hi) / 2; if (bsm({ s: mid, k: D, t: T, r, sigma: sV }).call < E) lo = mid; else hi = mid; } return (lo + hi) / 2; };
      const gap = (sV: number) => { const V = assetValue(sV); return (V / E) * bsm({ s: V, k: D, t: T, r, sigma: sV }).nd1 * sV - sE; };
      const sV = findRoots(gap, linspace(0.0005, sE, 80)).at(0);
      if (sV === undefined) throw new InputError('No asset volatility matches these inputs. Check the equity value and volatility.');
      const V = assetValue(sV);
      const o = bsm({ s: V, k: D, t: T, r, sigma: sV });
      const debtValue = V - E;
      const spread = -Math.log(debtValue / D) / T - r;
      const dd = (Math.log(V / D) + (v.mu / 100 - (sV * sV) / 2) * T) / (sV * Math.sqrt(T));
      const pd = normCdf(-o.d2);
      const spreads = linspace(0.5, 10, 40).map((t): [number, number] => { const x = bsm({ s: V, k: D, t, r, sigma: sV }); return [t, -Math.log((V - x.call) / D) / t - r]; });
      const recovery = pd > 0 ? (V * normCdf(-o.d1)) / (D * Math.exp(-r * T) * pd) : null;
      return {
        headline: m('dd', 'Distance to default', dd, 'num2', 'Standard deviations between expected assets and the debt', dd > 3 ? 'good' : dd > 1.5 ? 'warn' : 'bad'),
        metrics: [m('pdq', 'Risk-neutral default probability', pd, 'pct'), m('pdp', 'Real-world default probability', normCdf(-dd), 'pct', 'Uses your expected asset return'), m('spread', 'Implied credit spread', spread * 1e4, 'bps'), m('V', 'Implied asset value', V, 'money0'), m('sV', 'Implied asset volatility', sV, 'pct'), m('lev', 'Market leverage (debt / assets)', debtValue / V, 'pct'), m('rec', 'Expected recovery', recovery, 'pct')],
        charts: [{ type: 'line', title: 'Asset value distribution at the horizon', x: { label: 'Asset value', format: 'money0' }, y: { label: 'Density', format: 'num' }, series: [{ name: 'Density', points: linspace(Math.max(0.01, V * Math.exp(-3.5 * sV * Math.sqrt(T))), V * Math.exp(3.5 * sV * Math.sqrt(T)), 161).map((x) => { const sd = sV * Math.sqrt(T); return [x, normPdf((Math.log(x / V) - (r - sV * sV / 2) * T) / sd) / (x * sd)]; }) }], shade: [{ from: 0, to: D, label: 'Default region' }], refs: [{ axis: 'x', value: D, label: 'Debt due' }] }, { type: 'line', title: 'Term structure of model spreads', x: { label: 'Horizon in years', format: 'num' }, y: { label: 'Spread', format: 'pct' }, series: [{ name: 'Spread', points: spreads }] }],
        tables: [{ title: 'Implied balance sheet at market value', columns: [{ label: 'Item' }, { label: 'Value', format: 'money0' }, { label: 'Share', format: 'pct' }], rows: [['Assets', V, 1], ['Debt', debtValue, debtValue / V], ['Equity', E, E / V]] }],
      };
    },
    formulas: [{ name: 'Equity as a call', expr: 'E = V N(d₁) - D e^(-rT) N(d₂)' }, { name: 'Volatility link', expr: 'σ_E E = N(d₁) σ_V V' }, { name: 'Default probability', expr: 'PD = N(-d₂)' }],
    insights: ['Shareholders of a distressed company own an out-of-the-money option, so they prefer risk. Lenders write covenants because of this.', 'Model spreads at short horizons are far below market ones: a diffusion cannot default by surprise. Jumps or uncertain barriers fix that.'],
    assumptions: ['One zero-coupon debt issue, default only at the horizon, and constant asset volatility.', 'KMV-style models map distance to default to observed default rates instead of trusting the normal tail.'],
  }),

  define({
    slug: 'credit-valuation-adjustment',
    about: 'Measures the counterparty risk in an interest rate swap: the exposure profile, the CVA charge, and your own-default benefit (DVA).',
    inputs: { side: choice('Swap position', 'pay', { pay: 'Pay fixed', receive: 'Receive fixed' }), notional: money('Notional', 100_000_000, { min: 1 }), t: int('Swap maturity', 10, { min: 1, max: 30 }, 'years'), rate: pct('Current swap rate', 3.9, { min: -5, max: 50, step: 0.1 }), strike: pct('Fixed rate on the swap', 3.9, { min: -5, max: 50, step: 0.1 }), vol: bps('Normal volatility of the swap rate', 95, { min: 0.1, max: 1000 }), cds: bps('Counterparty CDS spread', 150), own: bps('Your CDS spread', 60), recovery: pct('Recovery rate', 40, { max: 99, step: 5 }), pfe: pct('Potential exposure percentile', 97.5, { min: 50, max: 99.9, step: 0.5 }) },
    presets: [{ name: 'BBB corporate, 10-year', values: { t: 10, cds: 150 } }, { name: 'Weak counterparty', values: { t: 10, cds: 600 } }, { name: 'In the money at start', values: { strike: 2.9, side: 'pay', cds: 200 } }],
    compute: (v) => {
      const [y, k, vol, lgd] = [v.rate / 100, v.strike / 100, v.vol / 1e4, 1 - v.recovery / 100];
      const sign = v.side === 'pay' ? 1 : -1;
      const steps = v.t * 4;
      const q = normInv(v.pfe / 100);
      const df = (t: number) => (1 + y) ** -t;
      const [hc, ho] = [v.cds / 1e4 / lgd, v.own / 1e4 / lgd];
      const profile = range(0, steps).map((i) => {
        const t = i / 4;
        const left = v.t - t;
        const annuity = y === 0 ? left : (1 - (1 + y) ** -left) / y;
        const sd = vol * Math.sqrt(t);
        const edge = sign * (y - k);
        const side = (e: number) => (sd > 0 ? e * normCdf(e / sd) + sd * normPdf(e / sd) : Math.max(e, 0));
        return { t, epe: v.notional * annuity * side(edge), ene: v.notional * annuity * side(-edge), pfe: v.notional * annuity * Math.max(edge + q * sd, 0) };
      });
      let [cva, dva] = [0, 0];
      const table = profile.slice(1).map((b, i) => {
        const a = profile[i];
        const survive = (h: number, t: number) => Math.exp(-h * t);
        const pd = survive(hc, a.t) - survive(hc, b.t);
        const pc = (lgd * (a.epe * df(a.t) + b.epe * df(b.t)) / 2) * pd * survive(ho, (a.t + b.t) / 2);
        const pdOwn = survive(ho, a.t) - survive(ho, b.t);
        dva += (lgd * (a.ene * df(a.t) + b.ene * df(b.t)) / 2) * pdOwn * survive(hc, (a.t + b.t) / 2);
        cva += pc;
        return [b.t, b.epe, b.ene, b.pfe, pd, pc];
      });
      const annuity0 = y === 0 ? v.t : (1 - (1 + y) ** -v.t) / y;
      const clean = sign * v.notional * annuity0 * (y - k);
      return {
        headline: m('cva', 'CVA charge', cva, 'money0'),
        metrics: [m('dva', 'DVA benefit', dva, 'money0'), m('net', 'Bilateral adjustment', dva - cva, 'money0'), m('run', 'CVA as a running spread', (cva / (v.notional * annuity0)) * 1e4, 'bps', v.side === 'pay' ? 'What to subtract from the fixed rate you pay' : 'What to add to the fixed rate you receive'), m('clean', 'Swap value before adjustment', clean, 'money0'), m('adj', 'Swap value after CVA and DVA', clean - cva + dva, 'money0'), m('peak', `Peak ${n(v.pfe)}% exposure`, Math.max(...profile.map((x) => x.pfe)), 'money0'), m('epe', 'Average expected exposure', profile.reduce((t, x) => t + x.epe, 0) / profile.length, 'money0')],
        charts: [{ type: 'line', title: 'Exposure profile', x: { label: 'Years', format: 'num' }, y: { label: 'Exposure', format: 'money0' }, series: [{ name: 'Expected exposure', points: profile.map((x) => [x.t, x.epe]) }, { name: `${n(v.pfe)}% potential exposure`, points: profile.map((x) => [x.t, x.pfe]) }, { name: 'Expected negative exposure', points: profile.map((x) => [x.t, -x.ene]) }] }],
        tables: [{ title: 'CVA build-up by quarter', columns: [{ label: 'Year', format: 'num2' }, { label: 'Expected exposure', format: 'money0' }, { label: 'Negative exposure', format: 'money0' }, { label: 'Potential exposure', format: 'money0' }, { label: 'Default probability', format: 'pct4' }, { label: 'CVA', format: 'money0' }], rows: table }],
      };
    },
    formulas: [{ name: 'CVA', expr: 'CVA = (1 - R) Σ EE(tᵢ) d(tᵢ) ΔPD(tᵢ)' }, { name: 'Exposure', expr: 'EE(t) = A(t) [ m Φ(m/σ√t) + σ√t φ(m/σ√t) ]' }],
    insights: ['A swap struck at the market rate has a hump of exposure: uncertainty grows with time while the remaining payments shrink.', 'Daily margining collapses this profile to about ten days of risk, which is why cleared swaps carry almost no CVA.', 'If exposure rises just as the counterparty weakens (wrong-way risk), the true charge is larger than this.'],
    assumptions: ['The swap rate follows a driftless normal process on a flat curve, with no collateral or netting.', 'Exposure and default are independent. Default intensity comes from the credit triangle.'],
  }),
];
