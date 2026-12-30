import { curve, histogram, near } from './shared';
import { choice, int, money, num, pct } from '../fields';
import { linspace, metric as m, n, p, range } from '../format';
import { americanPrice, bsm, crr, deltaOf, greeks, impliedVol, type BsmInput, type OptionType } from '../math/options';
import { normalSampler } from '../math/random';
import { mean, normCdf, quantileSorted, stdev } from '../math/stats';
import { InputError, define, type Metric, type Result } from '../types';

const contract = {
  s: money('Spot price', 100, { min: 0.01 }), k: money('Strike price', 105, { min: 0.01 }),
  t: num('Years to expiry', 0.25, { min: 0.002, max: 30, step: 0.05, help: '30 days is about 0.082.' }),
  sigma: pct('Volatility', 25, { min: 0.1, max: 500, step: 1 }), r: pct('Risk-free rate', 4.2, { min: -5, step: 0.1, help: 'Continuously compounded.' }), q: pct('Dividend yield', 0, { step: 0.1 }),
};
type Contract = { s: number; k: number; t: number; sigma: number; r: number; q: number };
const market = (v: Contract): BsmInput => ({ s: v.s, k: v.k, t: v.t, r: v.r / 100, sigma: v.sigma / 100, q: v.q / 100 });
const spots = (s: number, k = s) => linspace(Math.max(0.01, Math.min(s, k) * 0.5), Math.max(s, k) * 1.5, 121);
const BSM_ASSUMPTIONS = ['Lognormal prices with constant volatility and rates, continuous trading, and no transaction costs.', 'European exercise. Use the American option tree for early exercise.'];

// Profit at expiry for a set of legs, with its summary numbers read off the
// payoff itself. The payoff is piecewise linear, so the extremes sit at zero,
// at a strike, or at infinity.
interface Leg { type: OptionType | 'stock'; qty: number; strike?: number; cost: number }
function strategy(legs: Leg[], size: number, s0: number, title: string, compareStock: boolean): { result: Pick<Result, 'charts' | 'tables'>; maxProfit: number; maxLoss: number; breakevens: number[] } {
  const pnl = (x: number) => size * legs.reduce((total, leg) => total + leg.qty * ((leg.type === 'stock' ? x : leg.type === 'call' ? Math.max(x - leg.strike!, 0) : Math.max(leg.strike! - x, 0)) - leg.cost), 0);
  const knots = [0, ...new Set(legs.flatMap((l) => (l.strike ? [l.strike] : [])))].sort((a, b) => a - b);
  const slope = legs.reduce((total, leg) => total + (leg.type === 'put' ? 0 : leg.qty), 0);
  const values = knots.map(pnl);
  const far = knots.at(-1)! + 1;
  const breakevens = [...knots.slice(1).flatMap((b, i) => {
    const a = knots[i];
    return pnl(a) * pnl(b) < 0 ? [a + ((b - a) * -pnl(a)) / (pnl(b) - pnl(a))] : pnl(b) === 0 ? [b] : [];
  }), ...(slope !== 0 && Math.sign(pnl(knots.at(-1)!)) === -Math.sign(slope) ? [knots.at(-1)! - pnl(knots.at(-1)!) / (pnl(far) - pnl(knots.at(-1)!))] : [])];
  const xs = spots(s0, knots.at(-1));
  const table = linspace(s0 * 0.7, s0 * 1.3, 13);
  return {
    maxProfit: slope > 0 ? Infinity : Math.max(...values), maxLoss: slope < 0 ? -Infinity : Math.min(...values), breakevens,
    result: {
      charts: [{ type: 'line', title, zones: true, x: { label: 'Price at expiry', format: 'money' }, y: { label: 'Profit or loss', format: 'money0' }, series: [{ name: 'Strategy', points: curve(pnl, xs[0], xs.at(-1)!, 241) }, ...(compareStock ? [{ name: 'Stock only', points: xs.map((x): [number, number] => [x, size * (x - s0)]) }] : [])], refs: [{ axis: 'y', value: 0, label: 'Break even' }, { axis: 'x', value: s0, label: 'Spot' }] }],
      tables: [{ title: 'Profit at expiry', columns: [{ label: 'Price', format: 'money' }, { label: 'Move', format: 'pct' }, { label: 'Strategy', format: 'money' }, ...(compareStock ? [{ label: 'Stock only', format: 'money' as const }] : [])], rows: table.map((x) => [x, x / s0 - 1, pnl(x), ...(compareStock ? [size * (x - s0)] : [])]) }],
    },
  };
}
const breakevenMetrics = (values: number[]): Metric[] => (values.length ? values.map((b, i) => m(`be${i}`, values.length > 1 ? (i ? 'Upper break-even' : 'Lower break-even') : 'Break-even', b, 'money')) : [m('be0', 'Break-even', null, 'money')]);

export const options = [
  define({
    slug: 'black-scholes',
    about: 'Prices European calls and puts with a dividend yield and shows every Greek, so you can see what the option is worth and what risk it carries.',
    inputs: contract,
    presets: [{ name: 'At the money, 30 days', values: { s: 100, k: 100, t: 0.082, sigma: 22 } }, { name: 'One-year LEAPS', values: { s: 100, k: 110, t: 1, sigma: 28 } }, { name: 'Earnings week', values: { s: 100, k: 105, t: 0.02, sigma: 85 } }],
    compute: (v) => {
      const input = market(v);
      const o = bsm(input);
      const [c, u] = [greeks(input, 'call'), greeks(input, 'put')];
      const xs = spots(v.s, v.k);
      const strikes = linspace(v.k * 0.8, v.k * 1.2, 9);
      const parity = o.call - o.put - (v.s * Math.exp(-input.q! * v.t) - v.k * Math.exp(-input.r * v.t));
      return {
        headline: m('call', 'Call value', o.call, 'money'),
        metrics: [m('put', 'Put value', o.put, 'money'), m('d1', 'd₁', o.d1, 'num'), m('d2', 'd₂', o.d2, 'num'), m('itm', 'Risk-neutral chance the call finishes in the money', o.nd2, 'pct', 'N(d₂)'), m('move', 'One-standard-deviation move', v.s * input.sigma * Math.sqrt(v.t), 'money'), m('parity', 'Put-call parity check', parity, 'num', 'Should be zero')],
        charts: [
          { type: 'line', title: 'Option value against spot', x: { label: 'Spot price', format: 'money' }, y: { label: 'Value', format: 'money', zero: true }, series: [{ name: 'Call', points: xs.map((s) => [s, bsm({ ...input, s }).call]) }, { name: 'Put', points: xs.map((s) => [s, bsm({ ...input, s }).put]) }, { name: 'Call at expiry', muted: true, points: xs.map((s) => [s, Math.max(s - v.k, 0)]) }, { name: 'Put at expiry', muted: true, points: xs.map((s) => [s, Math.max(v.k - s, 0)]) }], refs: [{ axis: 'x', value: v.k, label: 'Strike' }] },
          { type: 'line', title: 'Delta against spot', x: { label: 'Spot price', format: 'money' }, y: { label: 'Delta', format: 'num2' }, series: [{ name: 'Call delta', points: xs.map((s) => [s, greeks({ ...input, s }, 'call').delta]) }, { name: 'Put delta', points: xs.map((s) => [s, greeks({ ...input, s }, 'put').delta]) }] },
          { type: 'line', title: 'Gamma against spot', x: { label: 'Spot price', format: 'money' }, y: { label: 'Gamma', format: 'num', zero: true }, series: [{ name: 'Gamma', points: xs.map((s) => [s, greeks({ ...input, s }, 'call').gamma]) }] },
        ],
        tables: [
          { title: 'Greeks', columns: [{ label: 'Greek' }, { label: 'Call', format: 'num' }, { label: 'Put', format: 'num' }, { label: 'Meaning' }], rows: [['Delta', c.delta, u.delta, 'Per 1.00 move in spot'], ['Gamma', c.gamma, u.gamma, 'Change in delta per 1.00 move'], ['Vega', c.vega / 100, u.vega / 100, 'Per volatility point'], ['Theta', c.theta / 365, u.theta / 365, 'Per calendar day'], ['Rho', c.rho / 100, u.rho / 100, 'Per 1-point rate rise']] },
          { title: 'Values by strike', columns: [{ label: 'Strike', format: 'money' }, { label: 'Call', format: 'money' }, { label: 'Put', format: 'money' }, { label: 'Call delta', format: 'num2' }], rows: strikes.map((k) => { const x = { ...input, k }; return [k, bsm(x).call, bsm(x).put, greeks(x, 'call').delta]; }), highlight: [4] },
        ],
        steps: [{ label: 'd₁', formula: '[ln(S/K) + (r - q + σ²/2)T] / σ√T', calc: n(o.d1) }, { label: 'd₂', formula: 'd₁ - σ√T', calc: `${n(o.d1)} - ${n(input.sigma * Math.sqrt(v.t))} = ${n(o.d2)}` }, { label: 'Call', formula: 'S e^(-qT) N(d₁) - K e^(-rT) N(d₂)', calc: n(o.call) }],
      };
    },
    formulas: [{ name: 'Call', expr: 'C = S e^(-qT) N(d₁) - K e^(-rT) N(d₂)' }, { name: 'Put', expr: 'P = K e^(-rT) N(-d₂) - S e^(-qT) N(-d₁)' }],
    insights: ['An at-the-money option is worth roughly 0.4 × S × σ × √T. Use that to sanity-check any screen.', 'Theta and gamma are two sides of one trade: you pay theta to own gamma.', 'N(d₂) is a risk-neutral probability. The real-world chance depends on the expected return, which the price does not reveal.'],
    assumptions: BSM_ASSUMPTIONS,
  }),

  define({
    slug: 'covered-call',
    about: 'Own the stock and sell a call against it: income now in exchange for the upside above the strike.',
    inputs: { ...contract, size: int('Shares', 100, { min: 1, max: 1e9 }) },
    presets: [{ name: '30-day, 5% out of the money', values: { s: 100, k: 105, t: 0.082, sigma: 25 } }, { name: 'High-volatility stock', values: { s: 40, k: 46, t: 0.12, sigma: 70 } }],
    compute: (v) => {
      const input = market(v);
      const premium = bsm(input).call;
      const st = strategy([{ type: 'stock', qty: 1, cost: v.s }, { type: 'call', qty: -1, strike: v.k, cost: premium }], v.size, v.s, 'Covered call at expiry', true);
      const called = (v.k - v.s + premium) / v.s;
      return {
        headline: m('prem', 'Premium collected', premium * v.size, 'money'),
        metrics: [m('max', st.maxProfit < 0 ? 'Best case, still a loss' : 'Maximum profit', st.maxProfit, 'money'), m('loss', 'Maximum loss', st.maxLoss, 'money', 'If the stock goes to zero'), ...breakevenMetrics(st.breakevens), m('static', 'Return if unchanged', (premium + Math.min(0, v.k - v.s)) / v.s, 'pct'), m('called', 'Return if called away', called, 'pct'), m('ann', 'Premium yield, annualized', premium / v.s / v.t, 'pct', 'Simple, before dividends'), m('prob', 'Risk-neutral chance of being called', bsm(input).nd2, 'pct'), m('delta', 'Position delta', v.size * (1 - greeks(input, 'call').delta), 'num2')],
        ...st.result,
      };
    },
    formulas: [{ name: 'Maximum profit', expr: '(K - S₀ + C) × shares' }, { name: 'Break-even', expr: 'S₀ - C' }],
    insights: ['By put-call parity a covered call has the same payoff as a short put at the same strike. If you would not sell the put, do not sell the call.', 'The premium is not free income. It is payment for the upside you gave up, and you keep nearly all of the downside.'],
    assumptions: ['The call is priced by Black-Scholes at your volatility. A real quote includes the bid-ask spread.', ...BSM_ASSUMPTIONS.slice(1), 'Dividends received are not in the profit figures.'],
  }),

  define({
    slug: 'protective-put',
    about: 'Own the stock and buy a put as insurance. Shows the floor, what it costs, and how far the stock must rise to pay for it.',
    inputs: { ...contract, k: money('Put strike', 95, { min: 0.01 }), size: int('Shares', 100, { min: 1, max: 1e9 }) },
    presets: [{ name: '5% deductible, 3 months', values: { s: 100, k: 95, t: 0.25 } }, { name: 'Crash insurance, 1 year', values: { s: 100, k: 80, t: 1, sigma: 30 } }],
    compute: (v) => {
      const premium = bsm(market(v)).put;
      const st = strategy([{ type: 'stock', qty: 1, cost: v.s }, { type: 'put', qty: 1, strike: v.k, cost: premium }], v.size, v.s, 'Protective put at expiry', true);
      return {
        headline: m('loss', 'Worst case', st.maxLoss, 'money', 'However far the stock falls'),
        metrics: [m('prem', 'Insurance cost', premium * v.size, 'money'), m('pct', 'Cost as a share of the position', premium / v.s, 'pct'), m('ann', 'Cost, annualized', premium / v.s / v.t, 'pct'), m('floor', 'Worst-case return', (v.k - v.s - premium) / v.s, 'pct'), ...breakevenMetrics(st.breakevens), m('max', 'Maximum profit', st.maxProfit, 'money')],
        ...st.result,
      };
    },
    formulas: [{ name: 'Worst case', expr: '(K - S₀ - P) × shares, when K ≤ S₀ + P' }, { name: 'Break-even', expr: 'S₀ + P' }],
    insights: ['Compare the annualized cost with your expected return. Insurance at 8% a year on an asset expected to earn 8% leaves you nothing.', 'Implied volatility usually exceeds realized volatility, so systematic put buying loses money on average. It buys certainty.'],
    assumptions: BSM_ASSUMPTIONS,
  }),

  define({
    slug: 'straddle-strangle',
    about: 'Buys or sells a call and a put together to trade the size of a move rather than its direction.',
    inputs: { side: choice('Position', 'long', { long: 'Long (buy volatility)', short: 'Short (sell volatility)' }), ...contract, k: money('Put strike', 100, { min: 0.01 }), k2: money('Call strike', 100, { min: 0.01, help: 'Same as the put strike for a straddle, higher for a strangle.' }), size: int('Contract multiplier × contracts', 100, { min: 1, max: 1e9 }) },
    presets: [{ name: 'Straddle', values: { side: 'long', s: 100, k: 100, k2: 100 } }, { name: 'Strangle', values: { side: 'long', s: 100, k: 92, k2: 108 } }, { name: 'Short strangle', values: { side: 'short', s: 100, k: 90, k2: 110, t: 0.12 } }],
    compute: (v) => {
      if (v.k2 < v.k) throw new InputError('The call strike must be at or above the put strike.', 'k2');
      const sign = v.side === 'long' ? 1 : -1;
      const input = market(v);
      const [put, call] = [bsm(input).put, bsm({ ...input, k: v.k2 }).call];
      const st = strategy([{ type: 'put', qty: sign, strike: v.k, cost: put }, { type: 'call', qty: sign, strike: v.k2, cost: call }], v.size, v.s, `${v.side === 'long' ? 'Long' : 'Short'} ${v.k === v.k2 ? 'straddle' : 'strangle'} at expiry`, false);
      const [low, high] = [v.k - put - call, v.k2 + put + call];
      const g = [greeks(input, 'put'), greeks({ ...input, k: v.k2 }, 'call')];
      const total = (key: 'delta' | 'gamma' | 'vega' | 'theta') => sign * v.size * (g[0][key] + g[1][key]);
      const chance = (k: number) => (k <= 0 ? 1 : bsm({ ...input, k }).nd2);
      const outside = 1 - chance(low) + chance(high);
      return {
        headline: m('prem', v.side === 'long' ? 'Premium paid' : 'Premium received', (put + call) * v.size, 'money'),
        metrics: [m('max', 'Maximum profit', st.maxProfit, 'money'), m('loss', 'Maximum loss', st.maxLoss, 'money', undefined, v.side === 'short' ? 'bad' : undefined), ...breakevenMetrics(st.breakevens), m('move', 'Move needed to break even', Math.max(...st.breakevens.map((b) => Math.abs(b / v.s - 1))), 'pct', st.breakevens.length > 1 ? 'The larger of the two sides' : 'To the only break-even price'), m('pop', 'Risk-neutral chance of profit', v.side === 'long' ? outside : 1 - outside, 'pct'), m('delta', 'Delta', total('delta'), 'num2'), m('gamma', 'Gamma', total('gamma'), 'num2'), m('vega', 'Vega per vol point', total('vega') / 100, 'money'), m('theta', 'Theta per day', total('theta') / 365, 'money')],
        ...st.result,
        warnings: v.side === 'short' ? ['A short straddle or strangle has unlimited loss on the upside. Brokers margin it accordingly.'] : [],
      };
    },
    formulas: [{ name: 'Break-evens', expr: 'K_put - (P + C)  and  K_call + (P + C)' }],
    insights: ['The at-the-money straddle price is the market’s expected absolute move, scaled by about 0.8 of one standard deviation.', 'You can be right about a big move and still lose if implied volatility falls after the event.'],
    assumptions: ['Both options use one volatility. In equity markets the put usually trades at a higher one.', ...BSM_ASSUMPTIONS],
  }),

  define({
    slug: 'implied-volatility',
    about: 'Backs out the volatility a market price implies and turns it into the daily move and price range the market expects.',
    inputs: { type: choice('Option', 'call', { call: 'Call', put: 'Put' }), price: money('Market price', 4.2, { min: 0.0001 }), s: contract.s, k: contract.k, t: contract.t, r: contract.r, q: contract.q, realized: pct('Your volatility forecast', 22, { max: 500, step: 1 }) },
    presets: [{ name: 'Out-of-the-money put', values: { type: 'put', price: 1.35, s: 100, k: 90, t: 0.25 } }, { name: 'Near-expiry call', values: { type: 'call', price: 1.8, s: 100, k: 100, t: 0.04 } }],
    compute: (v) => {
      const input = { s: v.s, k: v.k, t: v.t, r: v.r / 100, q: v.q / 100 };
      const iv = impliedVol(v.price, input, v.type);
      const floor = bsm({ ...input, sigma: 0 })[v.type];
      if (iv === null) throw new InputError(`No volatility reproduces this price. It must be above the discounted intrinsic value of ${n(floor, 2)} and below ${v.type === 'call' ? `the spot price${v.q > 0 ? ' discounted at the dividend yield' : ''}` : 'the discounted strike'}.`, 'price');
      const fair = bsm({ ...input, sigma: v.realized / 100 })[v.type];
      const vega = greeks({ ...input, sigma: iv }, v.type).vega / 100;
      const vols = linspace(0.01, Math.max(1, iv * 1.8), 80);
      return {
        headline: m('iv', 'Implied volatility', iv, 'pct'),
        metrics: [m('daily', 'Expected daily move', iv / Math.sqrt(252), 'pct', 'One standard deviation'), m('lo', 'One-sigma low by expiry', v.s * Math.exp(-iv * Math.sqrt(v.t)), 'money'), m('hi', 'One-sigma high by expiry', v.s * Math.exp(iv * Math.sqrt(v.t)), 'money'), m('fair', 'Value at your forecast', fair, 'money'), m('edge', 'Edge if you are right', fair - v.price, 'money'), m('vega', 'Vega per vol point', vega, 'money')],
        verdict: near(fair, v.price) ? { tone: 'neutral', title: 'No edge at this price', text: 'Your forecast gives the option its market price, so neither side has an edge.' } : { tone: 'neutral', title: iv > v.realized / 100 ? 'The market expects more volatility than you do' : 'The market expects less volatility than you do', text: `The option implies ${p(iv)} against your forecast of ${n(v.realized)}%. ${iv > v.realized / 100 ? 'Selling and delta-hedging it' : 'Buying and delta-hedging it'} would profit if your forecast holds.` },
        charts: [{ type: 'line', title: 'Option price against volatility', x: { label: 'Volatility', format: 'pct' }, y: { label: 'Price', format: 'money' }, series: [{ name: 'Model price', points: vols.map((sigma) => [sigma, bsm({ ...input, sigma })[v.type]]) }], refs: [{ axis: 'y', value: v.price, label: 'Market price' }, { axis: 'x', value: iv, label: 'Implied' }] }],
      };
    },
    formulas: [{ name: 'Implied volatility', expr: 'σ such that BSM(S, K, T, r, q, σ) = market price' }],
    insights: ['Divide implied volatility by 16 for the daily move it implies: 32% is about 2% a day.', 'Quoting in volatility strips out strike and expiry, so options become comparable.', 'Deep in-the-money options have almost no vega, so their implied volatilities are mostly noise.'],
    assumptions: BSM_ASSUMPTIONS,
  }),

  define({
    slug: 'american-options',
    about: 'Values options you can exercise early with a Cox-Ross-Rubinstein tree, and shows the premium over the European price and where exercise is optimal.',
    inputs: { type: choice('Option', 'put', { call: 'Call', put: 'Put' }), ...contract, k: money('Strike price', 100, { min: 0.01 }), t: num('Years to expiry', 1, { min: 0.002, max: 30, step: 0.25 }), steps: int('Tree steps', 200, { min: 2, max: 500 }) },
    presets: [{ name: 'Deep in-the-money put', values: { type: 'put', s: 80, k: 100, t: 1, r: 5 } }, { name: 'Call on a high-dividend stock', values: { type: 'call', s: 110, k: 100, t: 1, q: 7, r: 4 } }],
    compute: (v) => {
      const input = market(v);
      const tree = crr(input, v.type, v.steps, true);
      const american = americanPrice(input, v.type, v.steps);
      if (!tree || american === null) throw new InputError('The tree has no valid probabilities at this step size. Use more steps or a higher volatility.', 'steps');
      const european = bsm(input)[v.type];
      const intrinsic = Math.max((v.type === 'call' ? 1 : -1) * (v.s - v.k), 0);
      const sizes = [5, 10, 15, 20, 30, 40, 50, 75, 100, 150, 200].filter((x) => crr(input, v.type, x, true));
      const dt = v.t / v.steps;
      const small = crr(input, v.type, Math.min(6, v.steps), true);
      const gain = american - intrinsic;
      const even = gain < 1e-6 * v.k;
      return {
        headline: m('am', 'American value', american, 'money'),
        metrics: [m('eu', 'European value', european, 'money', 'Black-Scholes'), m('prem', 'Early-exercise premium', american - european, 'money'), m('intrinsic', 'Exercise now', intrinsic, 'money'), m('p', 'Risk-neutral up probability', tree.p, 'pct'), m('u', 'Up factor per step', tree.up, 'num')],
        // The European value tells a tie from a loss: it is what waiting to expiry is worth.
        verdict: even && european > intrinsic - 1e-6 * v.k ? { tone: 'neutral', title: 'Holding and exercising are even', text: `Both are worth about ${n(intrinsic, 2)} today.` } : even ? { tone: 'warn', title: 'Exercise now', text: 'Holding is worth no more than the intrinsic value.' } : { tone: 'good', title: 'Hold', text: `Keeping the option alive is worth ${gain < 0.005 ? '' : `${n(gain, 2)} `}more than exercising today.` },
        charts: [
          { type: 'line', title: 'Optimal exercise boundary', x: { label: 'Years from now', format: 'num2' }, y: { label: 'Spot price', format: 'money' }, series: [{ name: v.type === 'put' ? 'Exercise at or below' : 'Exercise at or above', points: tree.boundary.map((b, i): [number, number | null] => [i * dt, b]) }], refs: [{ axis: 'y', value: v.k, label: 'Strike' }], note: 'No line means early exercise is never optimal in the range the tree reaches.' },
          { type: 'line', title: 'Convergence as steps increase', x: { label: 'Steps', format: 'int' }, y: { label: 'Tree price', format: 'money' }, series: [{ name: 'American, raw tree', points: sizes.map((x) => [x, crr(input, v.type, x, true)!.price]) }], refs: [{ axis: 'y', value: american, label: 'Accelerated' }] },
          ...(small ? [{ type: 'lattice' as const, title: 'First steps of a coarse price tree', format: 'money' as const, levels: range(0, Math.min(6, v.steps)).map((i) => range(0, i).map((j) => v.s * small.up ** (2 * j - i))) }] : []),
        ],
      };
    },
    formulas: [{ name: 'Factors', expr: 'u = e^(σ√Δt),  d = 1/u,  p = (e^((r-q)Δt) - d)/(u - d)' }, { name: 'Node value', expr: 'V = max(exercise, e^(-rΔt)[pV_u + (1-p)V_d])' }],
    insights: ['Never exercise an American call early on a stock that pays no dividend: selling it always beats exercising it.', 'Puts are exercised early to collect interest on the strike, so the premium grows with the rate.'],
    assumptions: ['A continuous dividend yield. Discrete dividends move the exercise boundary to the day before each ex-date.', 'The price uses a smoothed tree with Richardson extrapolation (BBSR), which lands within about 0.01% of an 8,000-step tree at the default 200 steps.'],
  }),

  define({
    slug: 'volatility-smile',
    about: 'Shapes an implied volatility smile with the SVI parameterization, checks it for butterfly arbitrage, and shows the return distribution the market is pricing.',
    inputs: { s: money('Forward price', 100, { min: 0.01 }), t: num('Years to expiry', 0.25, { min: 0.01, max: 10, step: 0.05 }), a: num('Level (a)', 0.006, { min: -1, max: 5, step: 0.001 }), b: num('Wing slope (b)', 0.045, { min: 0, max: 5, step: 0.005 }), rho: num('Skew (ρ)', -0.55, { min: -0.999, max: 0.999, step: 0.05 }), mu: num('Shift (m)', 0.02, { min: -2, max: 2, step: 0.01 }), eta: num('Curvature (η)', 0.12, { min: 0.0001, max: 5, step: 0.01 }) },
    presets: [{ name: 'Equity index skew', values: { a: 0.006, b: 0.045, rho: -0.55, mu: 0.02, eta: 0.12 } }, { name: 'FX smile', values: { a: 0.0015, b: 0.02, rho: 0, mu: 0, eta: 0.08 } }, { name: 'Broken: arbitrage in the wing', values: { a: -0.041, b: 0.133, rho: 0.306, mu: 0.3586, eta: 0.4153, t: 1 } }],
    compute: (v) => {
      const w = (k: number) => v.a + v.b * (v.rho * (k - v.mu) + Math.sqrt((k - v.mu) ** 2 + v.eta ** 2));
      if (v.a + v.b * v.eta * Math.sqrt(1 - v.rho ** 2) <= 0) throw new InputError('These parameters give zero or negative variance. Raise a, b, or η.', 'a');
      const vol = (k: number) => Math.sqrt(w(k) / v.t);
      // Gatheral-Jacquier g(k): negative means a negative implied density.
      const g = (k: number) => {
        const root = Math.sqrt((k - v.mu) ** 2 + v.eta ** 2);
        const [w0, w1, w2] = [w(k), v.b * (v.rho + (k - v.mu) / root), (v.b * v.eta ** 2) / root ** 3];
        return (1 - (k * w1) / (2 * w0)) ** 2 - (w1 ** 2 / 4) * (1 / w0 + 0.25) + w2 / 2;
      };
      const span = Math.max(0.3, 4 * Math.sqrt(w(0)));
      const density = (k: number) => { const sw = Math.sqrt(w(k)); const d2 = -k / sw - sw / 2; return (g(k) * Math.exp(-0.5 * d2 * d2)) / (sw * Math.sqrt(2 * Math.PI)); };
      // Covers every point of the density chart, so the verdict cannot miss what the chart shows.
      const ks = [...linspace(-1.5, 1.5, 601), ...linspace(-span, span, 201)].sort((x, y) => x - y);
      const bad: [number, number][] = [];
      ks.forEach((k, i) => { if (g(k) >= 0) return; if (i > 0 && g(ks[i - 1]) < 0) bad.at(-1)![1] = k; else bad.push([k, k]); });
      const strike = (k: number) => n(v.s * Math.exp(k), v.s < 10 ? 4 : 1);
      const atm = vol(0);
      const flat = (k: number) => { const sw = atm * Math.sqrt(v.t); const d2 = -k / sw - sw / 2; return Math.exp(-0.5 * d2 * d2) / (sw * Math.sqrt(2 * Math.PI)); };
      const delta25 = (sign: 1 | -1) => { let [lo, hi] = [0, sign * 3]; for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; const sw = Math.sqrt(w(mid)); const d1 = -mid / sw + sw / 2; if (normCdf(sign * d1) > 0.25) lo = mid; else hi = mid; } return (lo + hi) / 2; };
      const [kc, kp] = [delta25(1), delta25(-1)];
      return {
        headline: m('atm', 'At-the-money volatility', atm, 'pct'),
        metrics: [m('rr', '25-delta risk reversal', vol(kc) - vol(kp), 'pct', 'Call volatility minus put volatility'), m('fly', '25-delta butterfly', (vol(kc) + vol(kp)) / 2 - atm, 'pct', 'Wing volatility over at-the-money'), m('v25c', '25-delta call volatility', vol(kc), 'pct'), m('v25p', '25-delta put volatility', vol(kp), 'pct'), m('ming', 'Lowest arbitrage check g(k)', Math.min(...ks.map(g)), 'num', 'Must stay at or above zero')],
        verdict: bad.length ? { tone: 'bad', title: 'Butterfly arbitrage', text: `The implied density is negative near strikes of ${bad.map(([from, to]) => (strike(from) === strike(to) ? strike(from) : `${strike(from)} to ${strike(to)}`)).join(' and ')}. A butterfly there costs less than nothing.` } : { tone: 'good', title: 'No butterfly arbitrage', text: 'The implied density is non-negative across the strikes checked.' },
        charts: [
          { type: 'line', title: 'Implied volatility smile', x: { label: 'Strike', format: 'money' }, y: { label: 'Implied volatility', format: 'pct' }, series: [{ name: 'SVI smile', points: linspace(-span, span, 121).map((k) => [v.s * Math.exp(k), vol(k)]) }], refs: [{ axis: 'x', value: v.s, label: 'Forward' }] },
          { type: 'line', title: 'Implied distribution of log returns', x: { label: 'Log return to expiry', format: 'pct' }, y: { label: 'Density', format: 'num2' }, series: [{ name: 'From the smile', points: curve(density, -span, span, 201) }, { name: 'Lognormal at at-the-money vol', muted: true, points: curve(flat, -span, span, 201) }] },
        ],
      };
    },
    formulas: [{ name: 'SVI total variance', expr: 'w(k) = a + b [ρ(k - m) + √((k - m)² + η²)]' }, { name: 'Volatility', expr: 'σ(k) = √(w(k) / T),  k = ln(K/F)' }],
    insights: ['Equity skew slopes down because crash protection is in demand and volatility rises when prices fall.', 'The smile is the market’s statement that returns are not lognormal: the density chart shows the fat left tail being paid for.', 'The third preset is Axel Vogt’s well-known counterexample: a harmless-looking smile that is not arbitrage-free.'],
    assumptions: ['One expiry. A full surface must also rule out calendar arbitrage: total variance has to rise with maturity.'],
    sources: [{ label: 'Gatheral and Jacquier, Arbitrage-free SVI volatility surfaces', url: 'https://arxiv.org/abs/1204.0646' }],
  }),

  define({
    slug: 'exotic-options',
    about: 'Prices barrier, Asian, lookback, and digital options by Monte Carlo with antithetic paths and a control variate, and reports how certain the answer is.',
    inputs: { product: choice('Product', 'asian', { asian: 'Asian (arithmetic average)', downout: 'Down-and-out barrier', upout: 'Up-and-out barrier', lookback: 'Lookback (fixed strike)', digital: 'Cash-or-nothing digital' }), type: choice('Option', 'call', { call: 'Call', put: 'Put' }), ...contract, k: money('Strike price', 100, { min: 0.01 }), t: num('Years to expiry', 1, { min: 0.01, max: 10, step: 0.25 }), barrier: money('Barrier', 85, { min: 0.01, when: (v) => v.product === 'downout' || v.product === 'upout' }), payout: money('Digital payout', 10, { when: (v) => v.product === 'digital' }), steps: int('Monitoring dates', 52, { min: 1, max: 252 }), paths: int('Path pairs', 5000, { min: 500, max: 20000 }), seed: int('Random seed', 42, { max: 1e9 }) },
    presets: [{ name: 'Asian call', values: { product: 'asian', type: 'call' } }, { name: 'Down-and-out call', values: { product: 'downout', type: 'call', barrier: 85 } }, { name: 'Up-and-out call', values: { product: 'upout', type: 'call', barrier: 130 } }, { name: 'Lookback put', values: { product: 'lookback', type: 'put' } }],
    heavy: true,
    compute: (v) => {
      if (v.product === 'downout' && v.barrier >= v.s) throw new InputError('A down-and-out barrier must be below spot, or the option is already dead.', 'barrier');
      if (v.product === 'upout' && v.barrier <= v.s) throw new InputError('An up-and-out barrier must be above spot, or the option is already dead.', 'barrier');
      const input = market(v);
      const sign = v.type === 'call' ? 1 : -1;
      const dt = v.t / v.steps;
      const [drift, vol, discount] = [(input.r - input.q! - input.sigma ** 2 / 2) * dt, input.sigma * Math.sqrt(dt), Math.exp(-input.r * v.t)];
      const draw = normalSampler(v.seed);
      const vanillaExact = bsm(input)[v.type];
      const shock = new Float64Array(v.steps);
      const sample: [number, number][][] = [];
      const run = (flip: 1 | -1, record: boolean): [number, number] => {
        let [x, total, hi, lo, alive] = [Math.log(v.s), 0, v.s, v.s, true];
        const path: [number, number][] = [[0, v.s]];
        for (let i = 0; i < v.steps; i++) {
          x += drift + flip * vol * shock[i];
          const s = Math.exp(x);
          total += s;
          if (s > hi) hi = s;
          if (s < lo) lo = s;
          if ((v.product === 'downout' && s <= v.barrier) || (v.product === 'upout' && s >= v.barrier)) alive = false;
          if (record) path.push([(i + 1) * dt, s]);
        }
        if (record) sample.push(path);
        const s = Math.exp(x);
        const vanilla = Math.max(sign * (s - v.k), 0);
        const payoff = v.product === 'asian' ? Math.max(sign * (total / v.steps - v.k), 0)
          : v.product === 'lookback' ? Math.max(sign * ((sign > 0 ? hi : lo) - v.k), 0)
          : v.product === 'digital' ? (sign * (s - v.k) > 0 ? v.payout : 0)
          : alive ? vanilla : 0;
        return [discount * payoff, discount * vanilla];
      };
      const raw: number[] = [];
      const control: number[] = [];
      for (let i = 0; i < v.paths; i++) {
        for (let j = 0; j < v.steps; j++) shock[j] = draw();
        const [a, b] = [run(1, i < 15), run(-1, false)];
        raw.push((a[0] + b[0]) / 2);
        control.push((a[1] + b[1]) / 2);
      }
      const [mr, mc] = [mean(raw), mean(control)];
      let [cross, square] = [0, 0];
      for (let i = 0; i < raw.length; i++) { cross += (raw[i] - mr) * (control[i] - mc); square += (control[i] - mc) ** 2; }
      const beta = square > 0 ? cross / square : 0;
      const adjusted = raw.map((x, i) => x - beta * (control[i] - vanillaExact));
      const price = mean(adjusted);
      const se = stdev(adjusted) / Math.sqrt(v.paths);
      const plain = stdev(raw) / Math.sqrt(v.paths);
      const running: [number, number][] = [];
      let total = 0;
      adjusted.forEach((x, i) => { total += x; if ((i + 1) % Math.ceil(v.paths / 100) === 0) running.push([i + 1, total / (i + 1)]); });
      return {
        headline: m('price', 'Price', price, 'money'),
        metrics: [m('se', 'Standard error', se, 'num'), m('lo', '95% interval, low', price - 1.96 * se, 'money'), m('hi', '95% interval, high', price + 1.96 * se, 'money'), m('vanilla', 'Same-strike vanilla', vanillaExact, 'money', 'Black-Scholes'), m('ratio', 'Price relative to the vanilla', vanillaExact > 0 ? price / vanillaExact : null, 'pct'), m('reduction', 'Variance removed by the control', plain > 0 ? 1 - (se / plain) ** 2 : null, 'pct', 'Against antithetic paths alone')],
        charts: [
          { type: 'line', title: 'Convergence', x: { label: 'Path pairs', format: 'int' }, y: { label: 'Running price', format: 'money' }, series: [{ name: 'Running price', points: running }], refs: [{ axis: 'y', value: price, label: 'Final' }] },
          { type: 'line', title: 'Sample paths', x: { label: 'Years', format: 'num2' }, y: { label: 'Price', format: 'money' }, series: sample.map((points, i) => ({ name: `Path ${i + 1}`, points, muted: i > 0 })), refs: [{ axis: 'y', value: v.k, label: 'Strike' }, ...(v.product === 'downout' || v.product === 'upout' ? [{ axis: 'y' as const, value: v.barrier, label: 'Barrier' }] : [])], note: 'The readout and the data table follow the highlighted path.' },
        ],
        warnings: v.product === 'lookback' || v.product.endsWith('out') ? ['The path is checked only on monitoring dates. A continuously monitored barrier knocks out more often and a continuous lookback is worth more.'] : [],
      };
    },
    formulas: [{ name: 'Estimator', expr: 'V̂ = mean[ e^(-rT) payoff - β(vanilla_MC - vanilla_BSM) ]' }],
    insights: ['A Monte Carlo price without a standard error is a guess. Report both.', 'The control variate works because the vanilla’s exact price is known: its simulation error tells you how to correct the exotic’s.', 'Barrier options have discontinuous risk near the barrier: delta and gamma can explode on the last day.'],
    assumptions: ['Constant volatility. Barriers and digitals depend heavily on the smile, so a desk would price them on local or stochastic volatility.'],
  }),

  define({
    slug: 'delta-hedging',
    about: 'Sells an option, delta-hedges it along simulated paths, and shows where the profit comes from: the gap between implied and realized volatility, blurred by how often you rebalance.',
    inputs: { side: choice('Option position', 'short', { short: 'Short option', long: 'Long option' }), type: choice('Option', 'call', { call: 'Call', put: 'Put' }), s: contract.s, k: money('Strike price', 100, { min: 0.01 }), t: contract.t, r: contract.r, implied: pct('Implied volatility (trade and hedge)', 25, { min: 0.1, max: 300, step: 1 }), realized: pct('Realized volatility', 20, { min: 0, max: 300, step: 1 }), drift: pct('Stock drift', 8, { min: -100, step: 1 }), rebalances: int('Rebalances until expiry', 63, { min: 1, max: 500 }), cost: num('Cost per trade, bp of value', 1, { min: 0, max: 500, step: 1 }), paths: int('Paths', 1000, { min: 100, max: 5000 }), seed: int('Random seed', 5, { max: 1e9 }) },
    presets: [{ name: 'Sell rich volatility', values: { side: 'short', implied: 25, realized: 20 } }, { name: 'Fair volatility, daily hedge', values: { implied: 20, realized: 20, cost: 0 } }, { name: 'Weekly hedging', values: { implied: 20, realized: 20, rebalances: 13, cost: 0 } }],
    heavy: true,
    compute: (v) => {
      const [iv, rv, r, mu] = [v.implied / 100, v.realized / 100, v.r / 100, v.drift / 100];
      const side = v.side === 'short' ? -1 : 1;
      const dt = v.t / v.rebalances;
      const premium = bsm({ s: v.s, k: v.k, t: v.t, r, sigma: iv })[v.type];
      const draw = normalSampler(v.seed);
      const grow = Math.exp(r * dt);
      const delta = (s: number, left: number) => deltaOf({ s, k: v.k, t: left, r, sigma: iv }, v.type);
      const first: [number, number][] = [];
      const pnls = range(1, v.paths).map((_, path) => {
        let s = v.s;
        let held = -side * delta(s, v.t);
        let cash = -side * premium - held * s - Math.abs(held) * s * v.cost * 1e-4;
        if (path === 0) first.push([0, 0]);
        for (let i = 1; i <= v.rebalances; i++) {
          s *= Math.exp((mu - rv * rv / 2) * dt + rv * Math.sqrt(dt) * draw());
          cash *= grow;
          const left = v.t - i * dt;
          if (i < v.rebalances) {
            const target = -side * delta(s, left);
            cash -= (target - held) * s + Math.abs(target - held) * s * v.cost * 1e-4;
            held = target;
            if (path === 0) first.push([i * dt, cash + held * s + side * bsm({ s, k: v.k, t: left, r, sigma: iv })[v.type]]);
          }
        }
        const payoff = Math.max((v.type === 'call' ? 1 : -1) * (s - v.k), 0);
        const pnl = cash + held * s - Math.abs(held) * s * v.cost * 1e-4 + side * payoff;
        if (path === 0) first.push([v.t, pnl]);
        return pnl;
      });
      const expected = side * (bsm({ s: v.s, k: v.k, t: v.t, r, sigma: Math.max(rv, 1e-6) })[v.type] - premium) * Math.exp(r * v.t);
      const sorted = [...pnls].sort((a, b) => a - b);
      const bins = histogram(pnls, 30);
      const vega = greeks({ s: v.s, k: v.k, t: v.t, r, sigma: iv }, v.type).vega;
      return {
        headline: m('mean', 'Average hedged profit', mean(pnls), 'money', 'Per share, at expiry'),
        metrics: [m('sd', 'Standard deviation', stdev(pnls), 'money'), m('win', 'Share of paths that make money', pnls.filter((x) => x > 0).length / pnls.length, 'pct'), m('p5', '5th percentile', quantileSorted(sorted, 0.05), 'money'), m('p95', '95th percentile', quantileSorted(sorted, 0.95), 'money'), m('theory', 'Theoretical edge before costs', expected, 'money', `Option value at ${v.side === 'short' ? 'implied minus realized' : 'realized minus implied'} volatility, carried to expiry`), m('rule', 'Hedging error rule of thumb', Math.sqrt(Math.PI / 4) * vega * rv / Math.sqrt(v.rebalances), 'money', '√(π/4) × vega × σ / √N'), m('prem', 'Premium', premium, 'money')],
        charts: [{ type: 'bar', title: 'Distribution of hedged profit', x: { label: 'Profit per share' }, y: { label: 'Paths', format: 'int' }, categories: bins.centers.map((c) => n(c, 2)), series: [{ name: 'Paths', values: bins.counts }] }, { type: 'line', title: 'Mark-to-market profit on the first path', x: { label: 'Years', format: 'num2' }, y: { label: 'Profit per share', format: 'money' }, series: [{ name: 'Hedged position', points: first }], refs: [{ axis: 'y', value: 0, label: 'Zero' }] }],
      };
    },
    formulas: [{ name: 'Gamma-theta profit', expr: 'dΠ ≈ ½ Γ S² (σ_realized² - σ_implied²) dt, for a long option' }],
    insights: ['The stock’s drift hardly matters. Hedging removes direction and leaves a volatility trade.', 'Quadrupling the rebalancing frequency halves the hedging noise but roughly doubles the trading cost.', 'Even when you sell volatility that is too expensive, a single path can lose: the edge shows up across many trades.'],
    assumptions: ['Hedge ratios use implied volatility throughout. Realized volatility is constant with no jumps; a gap move is the real risk for a short option.', 'Cash earns and pays the risk-free rate.'],
  }),
];
