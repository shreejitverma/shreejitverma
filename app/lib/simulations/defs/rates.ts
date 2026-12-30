import { above, curve, minus, near } from './shared';
import { bps, choice, date, flag, int, money, num, pct, rows, years } from '../fields';
import { formatValue, linspace, metric as m, n, p, range } from '../format';
import { addMonths, daysBetween, findRoots } from '../math/finance';
import { normalSampler } from '../math/random';
import { normCdf, normPdf, quantileSorted } from '../math/stats';
import { InputError, define } from '../types';

const YIELD_GRID = [...linspace(-0.2, 0.3, 101), ...linspace(0.31, 3, 60)];

interface BondTerms { face: number; coupon: number; freq: number; t: number; redemption: number }

// Cash flow times (in coupon periods) and amounts for a bond with t years
// left. The first period is a stub when settlement falls between coupons.
function bondFlows({ face, coupon, freq, t, redemption }: BondTerms) {
  const periods = Math.max(1, Math.ceil(t * freq - 1e-9));
  const stub = t * freq - (periods - 1);
  const c = (face * coupon) / freq;
  return { accrued: c * (1 - stub), flows: range(1, periods).map((i) => ({ at: stub + i - 1, amount: c + (i === periods ? redemption : 0) })) };
}
function dirtyPrice(terms: BondTerms, y: number): number {
  return bondFlows(terms).flows.reduce((total, f) => total + f.amount / (1 + y / terms.freq) ** f.at, 0);
}
const solveYield = (terms: BondTerms, clean: number) => findRoots((y) => dirtyPrice(terms, y) - bondFlows(terms).accrued - clean, YIELD_GRID)[0] ?? null;

function risk(terms: BondTerms, y: number) {
  const { flows } = bondFlows(terms);
  const { freq } = terms;
  const price = dirtyPrice(terms, y);
  let duration = 0;
  let convexity = 0;
  for (const { at, amount } of flows) {
    const pv = amount / (1 + y / freq) ** at;
    duration += (at / freq) * pv;
    convexity += (at * (at + 1) * pv) / (freq * freq * (1 + y / freq) ** 2);
  }
  const macaulay = duration / price;
  const modified = macaulay / (1 + y / freq);
  return { price, macaulay, modified, convexity: convexity / price, dv01: modified * price * 1e-4 };
}

// Zero curve from (years, continuously compounded rate) points: linear in the
// zero rate between points, flat outside them.
type ZeroPoint = { t: number; z: number };
function zeroAt(points: ZeroPoint[], t: number): number {
  if (t <= points[0].t) return points[0].z;
  for (let i = 1; i < points.length; i++) {
    if (t <= points[i].t) return points[i - 1].z + ((points[i].z - points[i - 1].z) * (t - points[i - 1].t)) / (points[i].t - points[i - 1].t);
  }
  return points.at(-1)!.z;
}
const sortedCurve = (input: { t: number; rate: number }[], field: string): ZeroPoint[] => {
  const points = input.map((r) => ({ t: r.t, z: r.rate / 100 })).sort((a, b) => a.t - b.t);
  if (points.some((q, i) => i > 0 && q.t === points[i - 1].t)) throw new InputError('Two curve points share the same maturity.', field);
  return points;
};

const ZERO_CURVE = rows('Zero curve (continuous)', { t: { label: 'Years', type: 'number', min: 0.01, max: 50 }, rate: { label: 'Zero rate %', type: 'number', min: -5, max: 50 } },
  [{ t: 0.5, rate: 3.9 }, { t: 1, rate: 3.75 }, { t: 2, rate: 3.65 }, { t: 5, rate: 3.8 }, { t: 10, rate: 4.15 }, { t: 30, rate: 4.5 }], { minRows: 1, maxRows: 12, help: 'Illustrative levels, not a live curve. Replace with the curve you want to price on.' });

export const rates = [
  define({
    slug: 'bond-valuation',
    about: 'Prices a fixed-coupon bond between coupon dates, or solves its yield from a market price. Reports yield to maturity, call, and worst, with the duration, convexity, and DV01 a desk hedges on.',
    inputs: {
      mode: choice('Solve for', 'price', { price: 'Price from yield', yield: 'Yield from clean price' }),
      face: money('Face value', 1000, { min: 1 }),
      coupon: pct('Annual coupon rate', 4.5, { step: 0.125 }),
      y: pct('Required yield', 4.25, { min: -5, step: 0.05, when: (v) => v.mode === 'price' }),
      clean: money('Clean market price', 985, { min: 0.01, when: (v) => v.mode === 'yield' }),
      t: num('Years to maturity', 10, { min: 0.02, max: 100, step: 0.25 }),
      freq: choice('Coupons per year', '2', { 1: 'Annual', 2: 'Semiannual (US)', 4: 'Quarterly', 12: 'Monthly' }),
      callable: flag('Callable', false),
      callPrice: money('Call price', 1020, { min: 1, when: (v) => v.callable === true }),
      callT: num('Years to first call', 5, { min: 0.02, max: 100, step: 0.25, when: (v) => v.callable === true }),
      holding: money('Face amount held', 1_000_000),
    },
    presets: [
      { name: '10-year Treasury', values: { mode: 'price', coupon: 4.5, y: 4.25, t: 10, freq: '2', callable: false } },
      { name: 'Callable corporate', values: { mode: 'yield', coupon: 6.25, clean: 1045, t: 8, callable: true, callPrice: 1031.25, callT: 3 } },
      { name: 'Long zero-coupon', values: { mode: 'price', coupon: 0, y: 4.6, t: 30, callable: false } },
    ],
    compute: (v) => {
      const freq = Number(v.freq);
      const terms: BondTerms = { face: v.face, coupon: v.coupon / 100, freq, t: v.t, redemption: v.face };
      const { accrued } = bondFlows(terms);
      const y = v.mode === 'price' ? v.y / 100 : solveYield(terms, v.clean);
      if (y === null) throw new InputError('No yield between -20% and 300% reproduces this price.', 'clean');
      const r = risk(terms, y);
      const clean = r.price - accrued;
      let ytc: number | null = null;
      if (v.callable) {
        if (v.callT >= v.t) throw new InputError('The first call must come before maturity.', 'callT');
        ytc = solveYield({ ...terms, t: v.callT, redemption: v.callPrice }, clean);
      }
      // Without a solution the yield to call is below -20% (price above the call price) or above 300%.
      const callWorst = v.callable && (ytc === null ? clean > v.callPrice : above(y, ytc));
      const ytw = callWorst ? ytc : y;
      const units = v.holding / v.face;
      const shifts = [-300, -200, -100, -50, 0, 50, 100, 200, 300];
      const at = (s: number) => dirtyPrice(terms, y + s / 1e4) - accrued;
      const grid = linspace(Math.max(-0.02, y - 0.04), y + 0.04, 61);
      return {
        headline: v.mode === 'price' ? m('clean', 'Clean price', clean, 'money') : m('ytm', 'Yield to maturity', y, 'pct4'),
        metrics: [
          v.mode === 'price' ? m('ytm', 'Yield to maturity', y, 'pct4') : m('clean', 'Clean price', clean, 'money'),
          m('dirty', 'Invoice (dirty) price', r.price, 'money', 'Clean price plus accrued interest'), m('accrued', 'Accrued interest', accrued, 'money'),
          m('ytw', 'Yield to worst', ytw, 'pct4'), ...(v.callable ? [m('ytc', 'Yield to first call', ytc, 'pct4', ytc === null ? `${callWorst ? 'Below -20%' : 'Above 300%'}, so it is not solved` : undefined)] : []),
          m('current', 'Current yield', (v.face * v.coupon) / 100 / clean, 'pct'),
          m('mod', 'Modified duration', r.modified, 'num2', 'Percent price change for a 1-point yield move'), m('mac', 'Macaulay duration', r.macaulay, 'years'), m('conv', 'Convexity', r.convexity, 'num2'),
          m('dv01', 'DV01 of the holding', r.dv01 * units, 'money', 'Dollar change for a one basis point move'),
        ],
        verdict: { tone: 'neutral', title: above(0.005 * v.face, Math.abs(clean - v.face)) ? 'Trades near par' : clean > v.face ? 'Trades at a premium' : 'Trades at a discount', text: `The coupon ${near(v.coupon / 100, y) ? 'equals' : v.coupon / 100 > y ? 'is above' : 'is below'} the ${p(y, 4)} yield the market requires.${callWorst ? ` The issuer has a reason to call${ytc === null ? '' : ', so quote the yield to call'}.` : ''}` },
        charts: [{ type: 'line', title: 'Price against yield', x: { label: 'Yield', format: 'pct' }, y: { label: 'Clean price', format: 'money0' }, series: [{ name: 'Actual price', points: grid.map((g) => [g, dirtyPrice(terms, g) - accrued]) }, { name: 'Duration estimate only', points: grid.map((g) => [g, clean - r.modified * r.price * (g - y)]) }], refs: [{ axis: 'x', value: y, label: 'Yield to maturity' }], note: 'The gap between the curve and the straight line is convexity.' }],
        tables: [{ title: 'Parallel yield shocks', columns: [{ label: 'Shift', format: 'bps' }, { label: 'Yield', format: 'pct' }, { label: 'Clean price', format: 'money' }, { label: 'Change', format: 'pct' }, { label: 'Holding P&L', format: 'money0' }, { label: 'Duration + convexity estimate', format: 'pct' }], rows: shifts.map((s) => [s, y + s / 1e4, at(s), (at(s) - clean) / r.price, (at(s) - clean) * units, -r.modified * (s / 1e4) + 0.5 * r.convexity * (s / 1e4) ** 2]), highlight: [4], note: 'Percent changes are relative to the invoice price.' }],
        warnings: v.callable ? ['Duration here is to maturity. A callable bond near its call price has shorter, and possibly negative-convexity, behavior; use an option-adjusted model to hedge it.'] : [],
      };
    },
    formulas: [{ name: 'Price', expr: 'P = Σ C/(1 + y/f)^(w+i) + F/(1 + y/f)^(w+N-1)' }, { name: 'Modified duration', expr: 'D* = D_mac / (1 + y/f)' }, { name: 'Price change', expr: 'ΔP/P ≈ -D* Δy + ½ C (Δy)²' }],
    insights: ['Hedge on DV01, not face value: two positions with equal DV01 offset for small parallel moves.', 'Convexity makes gains larger than losses for equal yield moves, so it is worth paying for when rates are volatile.', 'US corporates and Treasuries quote clean but settle dirty.'],
    assumptions: ['Accrued interest is a pro-rata share of the coupon period (as in 30/360 or actual/actual), with no ex-dividend window.', 'No default risk. Yield to call assumes redemption on the first call date.'],
  }),

  define({
    slug: 'yield-curve-bootstrap',
    about: 'Strips a par yield curve, the form the US Treasury publishes, into discount factors, zero rates, and forward rates, one semiannual maturity at a time.',
    inputs: { par: rows('Par yields', { t: { label: 'Years', type: 'number', min: 0.5, max: 30 }, rate: { label: 'Par yield %', type: 'number', min: -2, max: 40 } }, [{ t: 0.5, rate: 3.95 }, { t: 1, rate: 3.8 }, { t: 2, rate: 3.7 }, { t: 3, rate: 3.72 }, { t: 5, rate: 3.85 }, { t: 7, rate: 4 }, { t: 10, rate: 4.2 }, { t: 20, rate: 4.75 }, { t: 30, rate: 4.8 }], { minRows: 2, maxRows: 12, help: 'Illustrative levels, not a live curve.' }) },
    presets: [{ name: 'Inverted curve', values: { par: [{ t: 0.5, rate: 5.4 }, { t: 1, rate: 5.1 }, { t: 2, rate: 4.6 }, { t: 5, rate: 4.2 }, { t: 10, rate: 4.1 }, { t: 30, rate: 4.3 }] } }, { name: 'Flat at 4%', values: { par: [{ t: 0.5, rate: 4 }, { t: 30, rate: 4 }] } }],
    compute: (v) => {
      const points = sortedCurve(v.par, 'par');
      const count = Math.round(points.at(-1)!.t * 2);
      const df: number[] = [1];
      let annuity = 0;
      const table: number[][] = [];
      for (let i = 1; i <= count; i++) {
        const t = i / 2;
        const c = zeroAt(points, t) / 2;
        const d = (1 - c * annuity) / (1 + c);
        if (!(d > 0)) throw new InputError(`The curve implies a negative discount factor at ${t} years, which is an arbitrage. Lower the long-end yields.`, 'par');
        annuity += d;
        table.push([t, c * 2, d, 2 * (d ** (-1 / i) - 1), 2 * (df[i - 1] / d - 1)]);
        df.push(d);
      }
      const last = table.at(-1)!;
      const spans = (from: number, to: number) => points[0].t <= from && points.at(-1)!.t >= to;
      const slope = spans(2, 10) ? minus(zeroAt(points, 10), zeroAt(points, 2)) * 1e4 : null;
      const f5y5y = spans(5, 10) ? 2 * ((df[10] / df[20]) ** (1 / 10) - 1) : null;
      const negative = table.some((r) => above(0, r[4]));
      return {
        headline: m('z', `${last[0]}-year zero rate`, last[3], 'pct4', 'Semiannual compounding'),
        metrics: [m('df', `${last[0]}-year discount factor`, last[2], 'num'), m('slope', '2s10s slope', slope, 'bps', 'The 10-year minus the 2-year par yield', slope !== null && slope < 0 ? 'warn' : undefined), m('fwd', '5y5y forward', f5y5y, 'pct4', 'The 5-year rate the curve implies for 5 years from now'), m('maxf', 'Highest 6-month forward', Math.max(...table.map((r) => r[4])), 'pct')],
        charts: [{ type: 'line', title: 'Par, zero, and forward curves', x: { label: 'Years', format: 'num' }, y: { label: 'Rate', format: 'pct' }, series: [{ name: 'Par', points: table.map((r) => [r[0], r[1]]) }, { name: 'Zero', points: table.map((r) => [r[0], r[3]]) }, { name: '6-month forward', points: table.map((r) => [r[0], r[4]]) }] }],
        tables: [{ title: 'Bootstrapped curve', columns: [{ label: 'Years', format: 'num' }, { label: 'Par', format: 'pct' }, { label: 'Discount factor', format: 'num' }, { label: 'Zero', format: 'pct4' }, { label: '6m forward', format: 'pct4' }], rows: table }],
        warnings: negative ? ['Some forward rates are negative. That can be real, but usually means a kink in the inputs.'] : [],
      };
    },
    formulas: [{ name: 'Bootstrap', expr: 'dₙ = (1 - c Σᵢ₌₁ⁿ⁻¹ dᵢ) / (1 + c)' }, { name: 'Forward', expr: 'f = 2 (dₙ₋₁/dₙ - 1)' }],
    insights: ['When the curve slopes up, zeros sit above pars and forwards sit above both.', 'Forwards amplify kinks. A jagged forward curve is a sign of a bad input or a crude interpolation, which is why dealers use smooth splines.', 'Forwards are break-evens, not forecasts: they include a term premium.'],
    assumptions: ['Semiannual coupons on a 6-month grid, with par yields interpolated linearly between your points.'],
  }),

  define({
    slug: 'interest-rate-swap',
    about: 'Values a fixed-for-floating swap against SOFR on a single curve: the par rate, the mark-to-market, DV01, and projected cash flows.',
    inputs: { side: choice('Position', 'pay', { pay: 'Pay fixed', receive: 'Receive fixed' }), notional: money('Notional', 50_000_000, { min: 1 }), fixed: pct('Fixed rate', 3.9, { min: -5, step: 0.05 }), tenor: int('Tenor', 5, { min: 1, max: 30 }, 'years'), curve: ZERO_CURVE },
    presets: [{ name: 'Hedge a floating loan', values: { side: 'pay', tenor: 5, fixed: 3.9 } }, { name: 'Off-market legacy swap', values: { side: 'receive', tenor: 7, fixed: 2.1 } }],
    compute: (v) => {
      const points = sortedCurve(v.curve, 'curve');
      const df = (t: number, bump = 0) => Math.exp(-(zeroAt(points, t) + bump) * t);
      const sign = v.side === 'pay' ? 1 : -1;
      const pv = (bump: number) => {
        const annuity = range(1, v.tenor).reduce((total, t) => total + df(t, bump), 0);
        const floating = 1 - df(v.tenor, bump);
        return { annuity, floating, par: floating / annuity, value: sign * v.notional * (floating - (v.fixed / 100) * annuity) };
      };
      const base = pv(0);
      const table = range(1, v.tenor).map((t) => {
        const forward = df(t - 1) / df(t) - 1;
        const net = sign * v.notional * (forward - v.fixed / 100);
        return [t, forward, v.notional * forward, (v.notional * v.fixed) / 100, net, df(t), net * df(t)];
      });
      const shocks = linspace(-0.02, 0.02, 41);
      return {
        headline: m('npv', 'Swap value to you', base.value, 'money0', undefined, Math.abs(base.value) < 0.5 ? 'neutral' : base.value > 0 ? 'good' : 'bad'),
        metrics: [m('par', 'Par swap rate', base.par, 'pct4', 'The fixed rate that makes the swap worth zero'), m('dv01', 'DV01', (pv(1e-4).value - pv(-1e-4).value) / 2, 'money0', 'Value change for a 1 bp rise in the zero curve'), m('annuity', 'Annuity factor', base.annuity, 'num'), m('fixed', 'Fixed leg value', (v.notional * v.fixed * base.annuity) / 100, 'money0'), m('float', 'Floating leg value', v.notional * base.floating, 'money0')],
        charts: [
          { type: 'bar', title: 'Projected cash flows by year', x: { label: 'Year' }, y: { label: 'Cash flow', format: 'money0' }, categories: table.map((r) => String(r[0])), series: [{ name: 'Floating leg', values: table.map((r) => sign * r[2]) }, { name: 'Fixed leg', values: table.map((r) => -sign * r[3]) }] },
          { type: 'line', title: 'Value under parallel curve shifts', zones: true, x: { label: 'Shift', format: 'pct' }, y: { label: 'Swap value', format: 'money0' }, series: [{ name: 'Value', points: shocks.map((s) => [s, pv(s).value]) }], refs: [{ axis: 'y', value: 0, label: 'Zero' }] },
        ],
        tables: [{ title: 'Cash flow schedule', columns: [{ label: 'Year', format: 'int' }, { label: 'Forward', format: 'pct4' }, { label: 'Floating', format: 'money0' }, { label: 'Fixed', format: 'money0' }, { label: 'Net to you', format: 'money0' }, { label: 'Discount factor', format: 'num' }, { label: 'Present value', format: 'money0' }], rows: table }],
      };
    },
    formulas: [{ name: 'Par rate', expr: 'S = (1 - d_T) / Σ αᵢ dᵢ' }, { name: 'Value, pay fixed', expr: 'V = N [ (1 - d_T) - K Σ αᵢ dᵢ ]' }],
    insights: ['Paying fixed is economically a short bond position: you gain when rates rise.', 'A swap is worth zero at inception but not free. The dealer spread and the credit charge (CVA) sit in the fixed rate.', 'When you quote a swap DV01 of 45K, that is the hedge ratio against Treasuries or futures.'],
    assumptions: ['Annual payments on both legs with unit accruals, as in a standard SOFR OIS swap over one year, with no payment lag.', 'One curve for both projection and discounting, as SOFR swaps use.'],
  }),

  define({
    slug: 'caps-floors-swaptions',
    about: 'Prices caps, floors, and European swaptions under the lognormal Black-76 model or the normal Bachelier model that US rates desks quote.',
    inputs: {
      product: choice('Product', 'payer', { cap: 'Cap', floor: 'Floor', payer: 'Payer swaption', receiver: 'Receiver swaption' }),
      model: choice('Model', 'normal', { normal: 'Normal (Bachelier)', black: 'Lognormal (Black-76)' }),
      notional: money('Notional', 10_000_000, { min: 1 }),
      forward: pct('Forward rate', 3.9, { min: -5, max: 50, step: 0.05 }), strike: pct('Strike', 4, { min: -5, max: 50, step: 0.05 }),
      normalVol: bps('Normal volatility', 95, { max: 1000, min: 0.1, when: (v) => v.model === 'normal' }),
      blackVol: pct('Lognormal volatility', 25, { min: 0.1, max: 500, when: (v) => v.model === 'black' }),
      discount: pct('Discount rate (continuous)', 3.8, { min: -5, max: 50, step: 0.05 }),
      expiry: num('Option expiry', 1, { min: 0.05, max: 30, step: 0.25, help: 'Years to expiry. For a cap or floor, the reset date of the first caplet.' }),
      tenor: num('Underlying length', 5, { min: 0.25, max: 30, step: 1, help: 'Swap tenor after expiry, or the life of the cap in years.' }),
    },
    presets: [{ name: '1y5y payer', values: { product: 'payer', expiry: 1, tenor: 5 } }, { name: '3-year borrower cap', values: { product: 'cap', expiry: 0.25, tenor: 3, strike: 4.5 } }, { name: '10y10y receiver', values: { product: 'receiver', expiry: 10, tenor: 10, strike: 3.5 } }],
    compute: (v) => {
      const cap = v.product === 'cap' || v.product === 'floor';
      const sign = v.product === 'cap' || v.product === 'payer' ? 1 : -1;
      const [f0, k] = [v.forward / 100, v.strike / 100];
      if (v.model === 'black' && !(f0 > 0 && k > 0)) throw new InputError('Black-76 needs a positive forward and strike. Use the normal model for rates at or below zero.', 'model');
      const unit = (f: number, t: number, vol: number) => {
        const sd = vol * Math.sqrt(t);
        if (v.model === 'normal') {
          const d = (f - k) / sd;
          return sign * (f - k) * normCdf(sign * d) + sd * normPdf(d);
        }
        const d1 = Math.log(f / k) / sd + sd / 2;
        return sign * (f * normCdf(sign * d1) - k * normCdf(sign * (d1 - sd)));
      };
      const df = (t: number) => Math.exp((-v.discount / 100) * t);
      const vol0 = v.model === 'normal' ? v.normalVol / 1e4 : v.blackVol / 100;
      const step = cap ? 0.25 : 0.5;
      const count = Math.max(1, Math.round(v.tenor / step));
      const annuity = range(1, count).reduce((total, i) => total + step * df(v.expiry + i * step), 0);
      const price = (f: number, vol: number) => v.notional * (cap
        ? range(0, count - 1).reduce((total, i) => total + step * df(v.expiry + (i + 1) * step) * unit(f, v.expiry + i * step, vol), 0)
        : annuity * unit(f, v.expiry, vol));
      const value = price(f0, vol0);
      const h = v.model === 'black' ? Math.min(1e-4, f0 / 2) : 1e-4; // Black-76 needs a positive forward
      const volBump = v.model === 'normal' ? 1e-4 : 0.01;
      const grid = linspace(v.model === 'black' ? Math.max(0.0005, f0 - 0.03) : f0 - 0.03, f0 + 0.03, 61);
      const intrinsic = (f: number) => v.notional * annuity * Math.max(sign * (f - k), 0);
      return {
        headline: m('price', 'Premium', value, 'money0'),
        metrics: [m('bp', 'Premium', (value / v.notional) * 1e4, 'bps', 'Of notional'), m('intrinsic', 'Discounted intrinsic', intrinsic(f0), 'money0'), m('time', 'Time value', value - intrinsic(f0), 'money0'), m('delta', 'Forward DV01', ((price(f0 + h, vol0) - price(f0 - h, vol0)) / 2) * (1e-4 / h), 'money0', 'Value change for a 1 bp rise in the forward'), m('vega', v.model === 'normal' ? 'Vega per 1 bp of vol' : 'Vega per 1 vol point', price(f0, vol0 + volBump) - value, 'money0'), m('annuity', cap ? 'Annuity of the cap period' : 'Swap annuity', annuity, 'num'), ...(cap ? [m('caplets', 'Quarterly caplets', count, 'int')] : [])],
        charts: [{ type: 'line', title: 'Premium against the forward rate', x: { label: 'Forward rate', format: 'pct' }, y: { label: 'Value', format: 'money0', zero: true }, series: [{ name: 'Value today', points: grid.map((f) => [f, price(f, vol0)]) }, { name: 'Discounted intrinsic', points: grid.map((f) => [f, intrinsic(f)]) }], refs: [{ axis: 'x', value: k, label: 'Strike' }] }],
        warnings: count * step !== v.tenor ? [`The underlying length was rounded to ${count * step} years to fit whole periods.`] : [],
      };
    },
    formulas: [{ name: 'Bachelier', expr: 'V = A [ ±(F - K) Φ(±d) + σ√T φ(d) ],  d = (F - K)/(σ√T)' }, { name: 'Black-76', expr: 'V = A [ ±F Φ(±d₁) ∓ K Φ(±d₂) ]' }],
    insights: ['A payer swaption is a bet on higher rates or higher volatility. Combine a payer and a receiver at the same strike for a pure volatility position.', 'As a rule of thumb, normal vol ≈ lognormal vol × forward. At a 4% forward, 25% lognormal is about 100 bp.', 'Divide annual normal vol by about 16 for the daily move the market is pricing.'],
    assumptions: ['One forward rate and one volatility for every caplet. A desk would strip a caplet surface.', 'Caplets settle on a rate set in advance. SOFR caps are set in arrears, which adds slightly to their value.'],
  }),

  define({
    slug: 'short-rate-models',
    about: 'Simulates the Vasicek and Cox-Ingersoll-Ross short-rate models and compares the closed-form zero curve each one implies.',
    inputs: { model: choice('Model', 'vasicek', { vasicek: 'Vasicek', cir: 'Cox-Ingersoll-Ross' }), r0: pct('Current short rate', 4, { min: -5, max: 50, step: 0.1 }), kappa: num('Mean reversion speed', 0.3, { min: 0.001, max: 10, step: 0.05 }), theta: pct('Long-run rate', 3.5, { min: -5, max: 50, step: 0.1 }), sigma: num('Volatility', 0.011, { min: 0, max: 1, step: 0.001, help: 'Vasicek: absolute, 0.01 = 100 bp a year. CIR: multiplies √r, so 0.055 gives similar moves near 4%.' }), horizon: years('Horizon', 10, { min: 0.5, max: 30 }), paths: int('Paths', 500, { min: 50, max: 2000 }), seed: int('Random seed', 7, { max: 1e9 }) },
    presets: [{ name: 'Vasicek baseline', values: { model: 'vasicek', sigma: 0.011 } }, { name: 'CIR baseline', values: { model: 'cir', sigma: 0.055 } }, { name: 'Slow reversion, high vol', values: { model: 'vasicek', kappa: 0.05, sigma: 0.018 } }],
    heavy: true,
    compute: (v) => {
      const [r0, theta, k, s, cir] = [v.r0 / 100, v.theta / 100, v.kappa, v.sigma, v.model === 'cir'];
      if (cir && (r0 < 0 || theta <= 0)) throw new InputError('CIR needs a non-negative current rate and a positive long-run rate.', 'r0');
      const draw = normalSampler(v.seed);
      const steps = Math.min(120, Math.max(24, Math.round(v.horizon * 12)));
      const dt = v.horizon / steps;
      const paths = range(1, v.paths).map(() => {
        const path = [r0];
        for (let i = 0; i < steps; i++) {
          const r = path[i];
          // Vasicek steps are exact; CIR uses full-truncation Euler.
          path.push(cir
            ? r + k * (theta - Math.max(r, 0)) * dt + s * Math.sqrt(Math.max(r, 0) * dt) * draw()
            : theta + (r - theta) * Math.exp(-k * dt) + s * Math.sqrt(-Math.expm1(-2 * k * dt) / (2 * k)) * draw());
        }
        return cir ? path.map((r) => Math.max(r, 0)) : path;
      });
      const zero = (t: number) => {
        if (cir) {
          const g = Math.sqrt(k * k + 2 * s * s);
          const e = Math.expm1(g * t);
          const denominator = (g + k) * e + 2 * g;
          const b = (2 * e) / denominator;
          const lnA = s === 0 ? -theta * (t - b) : ((2 * k * theta) / (s * s)) * (Math.log(2 * g) + ((k + g) * t) / 2 - Math.log(denominator));
          return (b * r0 - lnA) / t;
        }
        const b = -Math.expm1(-k * t) / k;
        const lnA = (theta - (s * s) / (2 * k * k)) * (b - t) - (s * s * b * b) / (4 * k);
        return (b * r0 - lnA) / t;
      };
      const times = range(0, steps).map((i) => i * dt);
      const bands = times.map((_, i) => {
        const sorted = paths.map((q) => q[i]).sort((a, b) => a - b);
        return [0.05, 0.5, 0.95].map((q) => quantileSorted(sorted, q));
      });
      const T = v.horizon;
      const mean = theta + (r0 - theta) * Math.exp(-k * T);
      const sd = cir ? Math.sqrt((r0 * s * s * (Math.exp(-k * T) - Math.exp(-2 * k * T))) / k + (theta * s * s * (1 - Math.exp(-k * T)) ** 2) / (2 * k)) : s * Math.sqrt((1 - Math.exp(-2 * k * T)) / (2 * k));
      const feller = 2 * k * theta >= s * s || near(2 * k * theta, s * s, 1e-15);
      return {
        headline: m('mean', `Expected rate in ${n(T)} years`, mean, 'pct'),
        metrics: [m('sd', 'Standard deviation at the horizon', sd, 'pct'), m('half', 'Half-life of a shock', Math.LN2 / k, 'years', 'ln 2 / κ'), m('z10', `${n(T)}-year zero rate`, zero(T), 'pct4', 'Closed form'), m('neg', 'Probability of a negative rate at the horizon', cir ? 0 : sd === 0 ? (mean < 0 ? 1 : 0) : normCdf(-mean / sd), 'pct'), ...(cir ? [m('feller', 'Feller condition', feller ? 'Holds' : 'Fails', 'num', '2κθ ≥ σ² keeps the rate strictly above zero', feller ? 'good' : 'warn')] : [])],
        charts: [
          { type: 'line', title: 'Simulated short-rate paths', band: ['5th percentile', '95th percentile'], x: { label: 'Years', format: 'num' }, y: { label: 'Short rate', format: 'pct' }, series: [{ name: 'Median', points: times.map((t, i) => [t, bands[i][1]]) }, { name: '5th percentile', points: times.map((t, i) => [t, bands[i][0]]) }, { name: '95th percentile', points: times.map((t, i) => [t, bands[i][2]]) }, ...paths.slice(0, 20).map((q, j) => ({ name: `Path ${j + 1}`, muted: true, points: q.map((r, i): [number, number] => [times[i], r]) }))] },
          { type: 'line', title: 'Model zero curve', x: { label: 'Maturity in years', format: 'num' }, y: { label: 'Zero rate', format: 'pct' }, series: [{ name: 'Zero rate', points: curve(zero, 0.1, 30, 100) }] },
        ],
      };
    },
    formulas: [{ name: 'Vasicek', expr: 'dr = κ(θ - r)dt + σ dW' }, { name: 'CIR', expr: 'dr = κ(θ - r)dt + σ√r dW' }, { name: 'Bond price', expr: 'P(0,T) = A(T) e^(-B(T) r₀)' }],
    insights: ['Vasicek allows negative rates, which looked like a flaw until 2014 and then looked like realism.', 'Neither model fits today’s curve exactly. Hull-White adds a time-dependent drift to fix that, which is why desks use it for Bermudans.'],
    assumptions: ['Parameters are risk-neutral and constant.', 'CIR paths use a truncated Euler scheme, so small time steps matter at high volatility. The zero curve is exact.'],
  }),

  define({
    slug: 'interest-rate-tree',
    about: 'Builds a recombining binomial tree for the short rate with a drift and a volatility that decays with time, the structure often taught as Model 3.',
    inputs: { r0: pct('Current short rate', 4, { min: -5, max: 50, step: 0.1 }), sigma: bps('Initial annual volatility', 110, { max: 2000 }), alpha: num('Volatility decay (α)', 0.1, { min: 0, max: 5, step: 0.05 }), drift: bps('Annual drift (λ)', 10, { min: -1000, max: 1000 }), periods: int('Periods', 6, { min: 1, max: 12 }), dt: choice('Period length', '0.5', { '0.083333': 'Monthly', '0.25': 'Quarterly', '0.5': 'Semiannual', 1: 'Annual' }) },
    presets: [{ name: 'Constant volatility', values: { alpha: 0 } }, { name: 'Fast decay', values: { alpha: 0.6 } }, { name: 'Monthly steps', values: { dt: '0.083333', periods: 12 } }],
    compute: (v) => {
      const dt = Number(v.dt);
      const s = v.sigma / 1e4;
      const variance = (t: number) => (v.alpha === 0 ? s * s * t : (s * s * -Math.expm1(-2 * v.alpha * t)) / (2 * v.alpha));
      const mean = (i: number) => v.r0 / 100 + (v.drift / 1e4) * i * dt;
      const levels = range(0, v.periods).map((i) => range(0, i).map((j) => mean(i) + (i ? (2 * j - i) * Math.sqrt(variance(i * dt) / i) : 0)));
      const last = levels.at(-1)!;
      return {
        headline: m('mean', 'Expected rate at the last step', mean(v.periods), 'pct4'),
        metrics: [m('sd', 'Standard deviation at the last step', Math.sqrt(variance(v.periods * dt)) * 1e4, 'bps'), m('high', 'Highest node', last.at(-1)!, 'pct4'), m('low', 'Lowest node', last[0], 'pct4', undefined, above(0, last[0]) ? 'warn' : undefined), m('horizon', 'Horizon', v.periods * dt, 'years')],
        charts: [{ type: 'lattice', title: 'Short-rate tree', format: 'pct', levels, note: 'Up and down moves are equally likely. Scroll sideways on a small screen.' }],
        tables: [{ title: 'Distribution by step', columns: [{ label: 'Step', format: 'int' }, { label: 'Years', format: 'num' }, { label: 'Mean', format: 'pct4' }, { label: 'Std dev', format: 'bps' }, { label: 'Low', format: 'pct4' }, { label: 'High', format: 'pct4' }], rows: levels.map((l, i) => [i, i * dt, mean(i), Math.sqrt(variance(i * dt)) * 1e4, l[0], l.at(-1)!]) }],
        warnings: levels.some((l) => above(0, l[0])) ? ['Some nodes are negative. A normal model allows this; use a lognormal model if you need a floor at zero.'] : [],
      };
    },
    formulas: [{ name: 'Dynamics', expr: 'dr = λ dt + σ e^(-αt) dW' }, { name: 'Variance', expr: 'Var(rₜ) = σ² (1 - e^(-2αt)) / 2α' }],
    insights: ['Decaying volatility means far-dated rate changes are assumed to settle down, similar in effect to mean reversion for European claims.', 'With α = 0 this is the Ho-Lee structure: parallel shifts whose spread grows with √t.'],
    assumptions: ['Each step matches the model’s mean and variance at that date with equal up and down probabilities. Conditional moves between steps are approximate when α is above zero.'],
  }),

  define({
    slug: 'interest-rate-parity',
    about: 'Finds the no-arbitrage forward exchange rate from two interest rates, and the profit available if the market quotes something else.',
    inputs: { spot: num('Spot rate', 1.085, { min: 1e-6, max: 1e7, help: 'Units of domestic currency per unit of foreign.' }), rd: pct('Domestic interest rate', 4.3, { min: -5, step: 0.05 }), rf: pct('Foreign interest rate', 2.4, { min: -5, step: 0.05 }), t: num('Years', 1, { min: 0.01, max: 30, step: 0.25 }), market: num('Quoted forward (0 = none)', 1.112, { min: 0, max: 1e7 }), notional: money('Domestic amount to borrow', 1_000_000) },
    presets: [{ name: 'EUR/USD', values: { spot: 1.085, rd: 4.3, rf: 2.4, market: 1.112 } }, { name: 'USD/INR', values: { spot: 86.5, rd: 6.4, rf: 4.3, market: 0 } }, { name: 'USD/JPY carry', values: { spot: 152, rd: 0.5, rf: 4.3, market: 0 } }],
    compute: (v) => {
      const [gd, gf] = [(1 + v.rd / 100) ** v.t, (1 + v.rf / 100) ** v.t];
      const f = (v.spot * gd) / gf;
      const profit = v.market > 0 ? (v.notional / v.spot) * gf * v.market - v.notional * gd : null;
      const at = (dd: number, df: number) => v.spot * ((1 + v.rd / 100 + dd) / (1 + v.rf / 100 + df)) ** v.t;
      const shifts = linspace(-0.03, 0.03, 25);
      const tenors = [0.25, 0.5, 1, 2, 3, 5, 10];
      const gap = v.market / f - 1;
      return {
        headline: m('f', 'No-arbitrage forward', f, 'fx'),
        metrics: [m('prem', 'Forward premium on the foreign currency', f / v.spot - 1, 'pct4'), m('points', 'Forward points', f - v.spot, 'fx'), ...(profit !== null ? [m('gap', 'Quoted minus fair', v.market - f, 'fx'), m('profit', 'Arbitrage profit at maturity', Math.abs(profit), 'money', 'Before transaction costs')] : [])],
        ...(profit !== null ? { verdict: Math.abs(gap) > 1e-5 ? { tone: 'warn', title: 'The quoted forward breaks parity', text: gap > 0 ? 'Borrow domestic, convert at spot, invest abroad, and sell the proceeds forward.' : 'Borrow foreign, convert at spot, invest at home, and buy the foreign currency forward.' } : near(gap, 0) ? { tone: 'good', title: 'The quoted forward is fair', text: 'No covered arbitrage at these rates.' } : { tone: 'good', title: 'The quoted forward is close to fair', text: 'The gap is at most 0.001% of the fair rate, too small to cover normal trading costs.' } } : {}),
        charts: [{ type: 'line', title: 'Forward sensitivity to each interest rate', x: { label: 'Rate change', format: 'pct' }, y: { label: 'Forward rate', format: 'fx' }, series: [{ name: 'Domestic rate moves', points: shifts.map((s) => [s, at(s, 0)]) }, { name: 'Foreign rate moves', points: shifts.map((s) => [s, at(0, s)]) }] }],
        tables: [{ title: 'Forward curve', columns: [{ label: 'Years', format: 'num' }, { label: 'Forward', format: 'fx' }, { label: 'Premium', format: 'pct4' }], rows: tenors.map((t) => { const x = v.spot * ((1 + v.rd / 100) / (1 + v.rf / 100)) ** t; return [t, x, x / v.spot - 1]; }) }],
        steps: [{ label: 'Forward', formula: 'S (1 + r_d)^T / (1 + r_f)^T', calc: `${formatValue(v.spot, 'fx')} × ${n(gd, 6)} / ${n(gf, 6)} = ${formatValue(f, 'fx')}` }],
      };
    },
    formulas: [{ name: 'Covered parity', expr: 'F = S (1 + r_d)^T / (1 + r_f)^T' }],
    insights: ['The higher-yielding currency always trades at a forward discount. The carry trade is a bet that it falls by less than that.', 'Since 2008 covered parity has failed by a persistent basis, because bank balance sheet to arbitrage it is not free.'],
    assumptions: ['Annual compounding, and borrowing and lending at the same rate with no bid-ask spread.'],
  }),

  define({
    slug: 'currency-forward',
    about: 'Prices an FX forward the way dealers do, with simple interest and a day count, and converts between spot and forward in points and pips.',
    inputs: { start: date('Spot value date', '2027-01-04'), end: date('Forward value date', '2027-07-06'), basis: choice('Price currency day count', '360', { 360: 'Actual/360 (USD, EUR, JPY)', 365: 'Actual/365 (GBP, INR, CAD)' }), basis2: choice('Base currency day count', '360', { 360: 'Actual/360 (USD, EUR, JPY)', 365: 'Actual/365 (GBP, INR, CAD)' }), rp: pct('Price currency rate', 4.3, { min: -5, step: 0.05, help: 'The second currency in the pair: USD in EUR/USD.' }), rb: pct('Base currency rate', 2.4, { min: -5, step: 0.05, help: 'The first currency in the pair: EUR in EUR/USD.' }), dir: choice('Solve for', 'forward', { forward: 'Forward from spot', spot: 'Spot from forward' }), rate: num('Known rate', 1.085, { min: 1e-6, max: 1e7 }), pip: choice('Pip size', '0.0001', { '0.0001': '0.0001 (most pairs)', '0.01': '0.01 (JPY pairs)' }), notional: num('Base currency amount', 1_000_000, { min: 0 }) },
    presets: [{ name: 'EUR/USD 6 months', values: { rate: 1.085, rp: 4.3, rb: 2.4 } }, { name: 'USD/JPY 6 months', values: { rate: 152, rp: 0.5, rb: 4.3, pip: '0.01' } }],
    compute: (v) => {
      const days = daysBetween(v.start, v.end);
      if (days < 1) throw new InputError('The forward date must be after the spot date.', 'end');
      const growth = (rate: number, basis: string, d: number) => 1 + ((rate / 100) * d) / Number(basis);
      for (const [id, basis] of [['rp', v.basis], ['rb', v.basis2]] as const) if (!(growth(v[id], basis, days) > 1e-9)) throw new InputError('This negative rate uses up the whole balance before the forward date. Raise the rate or choose an earlier date.', id);
      const factor = (d: number) => growth(v.rp, v.basis, d) / growth(v.rb, v.basis2, d);
      const spot = v.dir === 'forward' ? v.rate : v.rate / factor(days);
      const forward = spot * factor(days);
      const tenors = [1, 2, 3, 6, 9, 12].map((months) => { const d = daysBetween(v.start, addMonths(v.start, months)); return { months, d, f: spot * factor(d) }; });
      return {
        headline: m('out', v.dir === 'forward' ? 'Forward rate' : 'Spot rate', v.dir === 'forward' ? forward : spot, 'fx'),
        metrics: [m('days', 'Days', days, 'int'), m('points', 'Forward points', forward - spot, 'fx'), m('pips', 'Pips', (forward - spot) / Number(v.pip), 'num2'), m('ann', 'Annualized premium', ((forward / spot - 1) * 365) / days, 'pct'), m('value', 'Price currency amount at maturity', v.notional * forward, 'num2', 'In units of the price currency')],
        verdict: near(factor(days), 1, 1e-12) ? { tone: 'neutral', title: 'The forward equals the spot rate', text: 'Both currencies earn the same interest over the period, so there are no forward points.' } : { tone: 'neutral', title: `The base currency trades at a forward ${factor(days) > 1 ? 'premium' : 'discount'}`, text: 'The currency that earns less interest over the period, after its day count, is worth more forward.' },
        charts: [{ type: 'line', title: 'Forward curve', x: { label: 'Months', format: 'int' }, y: { label: 'Rate', format: 'fx' }, series: [{ name: 'Forward', points: [[0, spot], ...tenors.map((t): [number, number] => [t.months, t.f])] }] }],
        tables: [{ title: 'Standard tenors', columns: [{ label: 'Tenor' }, { label: 'Date' }, { label: 'Days', format: 'int' }, { label: 'Forward', format: 'fx' }, { label: 'Pips', format: 'num2' }], rows: tenors.map((t) => [`${t.months} month${t.months > 1 ? 's' : ''}`, addMonths(v.start, t.months), t.d, t.f, (t.f - spot) / Number(v.pip)]) }],
        steps: [{ label: 'Forward', formula: 'S (1 + r_p d/basis) / (1 + r_b d/basis)', calc: `${formatValue(spot, 'fx')} × ${n(factor(days), 8)} = ${formatValue(forward, 'fx')}` }],
      };
    },
    formulas: [{ name: 'Forward', expr: 'F = S (1 + r_p d/D_p) / (1 + r_b d/D_b)' }],
    insights: ['Dealers quote the points, not the outright, because points barely move when spot does.', 'Mind which currency is the base: getting it backwards flips the sign of the points.'],
    assumptions: ['Mid-market rates, no spread, and dates used exactly as entered without holiday adjustment.'],
  }),

  define({
    slug: 'forward-futures-pricing',
    about: 'Cost-of-carry pricing for futures on equities, commodities, and currencies, the arbitrage trade when the market disagrees, and a margin account simulation.',
    inputs: {
      asset: choice('Underlying', 'index', { index: 'Equity index', commodity: 'Commodity', currency: 'Currency' }),
      s: money('Spot price', 6000, { min: 0.0001 }), r: pct('Financing rate (continuous)', 4.2, { min: -5, step: 0.05 }), t: num('Years to delivery', 0.5, { min: 0.01, max: 10, step: 0.05 }),
      q: pct('Dividend yield', 1.3, { step: 0.05, when: (v) => v.asset === 'index' }), storage: pct('Storage cost', 3, { step: 0.1, when: (v) => v.asset === 'commodity' }), convenience: pct('Convenience yield', 5, { step: 0.1, when: (v) => v.asset === 'commodity' }), foreign: pct('Foreign interest rate', 2.4, { min: -5, step: 0.05, when: (v) => v.asset === 'currency' }),
      market: money('Quoted futures price', 6110, { min: 0.0001 }),
      multiplier: num('Contract multiplier', 50, { min: 0.0001, group: 'Margin account' }), contracts: int('Contracts (negative = short)', 2, { min: -10000, max: 10000, group: 'Margin account' }), initial: money('Initial margin per contract', 21000, { group: 'Margin account' }), maintenance: money('Maintenance margin per contract', 19000, { group: 'Margin account' }), vol: pct('Annual volatility', 17, { max: 300, group: 'Margin account' }), seed: int('Random seed', 11, { max: 1e9, group: 'Margin account' }),
    },
    presets: [{ name: 'E-mini S&P 500', values: { asset: 'index', s: 6000, market: 6110, multiplier: 50, vol: 17 } }, { name: 'WTI crude', values: { asset: 'commodity', s: 68, market: 66.9, r: 4.2, storage: 3, convenience: 9, multiplier: 1000, initial: 6200, maintenance: 5600, vol: 34 } }, { name: 'Euro FX', values: { asset: 'currency', s: 1.085, market: 1.0951, foreign: 2.4, multiplier: 125000, initial: 2600, maintenance: 2400, vol: 7.5 } }],
    compute: (v) => {
      if (v.maintenance > v.initial) throw new InputError('Maintenance margin cannot exceed initial margin.', 'maintenance');
      const income = v.asset === 'index' ? v.q : v.asset === 'commodity' ? v.convenience - v.storage : v.foreign;
      const carry = (v.r - income) / 100;
      const fair = v.s * Math.exp(carry * v.t);
      const gap = v.market - fair;
      const days = Math.min(63, Math.max(5, Math.round(v.t * 252)));
      const draw = normalSampler(v.seed);
      const size = Math.abs(v.contracts);
      const [need, floor] = [v.initial * size, v.maintenance * size];
      let [price, balance, calls, deposited] = [v.market, need, 0, 0];
      const path: (number | string)[][] = [[0, price, 0, balance, 0]];
      const daily = v.vol / 100 / Math.sqrt(252);
      for (let day = 1; day <= days; day++) {
        const next = price * Math.exp(-0.5 * daily * daily + daily * draw());
        const pnl = (next - price) * v.multiplier * v.contracts;
        balance += pnl;
        const call = balance < floor ? need - balance : 0;
        if (call > 0) { calls++; deposited += call; balance = need; }
        path.push([day, next, pnl, balance, call]);
        price = next;
      }
      const cheap = gap < 0;
      const quote = v.asset === 'currency' ? 'fx' : 'money';
      const tolerance = Math.abs(gap) < fair * 1e-4;
      const deliveries = linspace(0, Math.max(1, v.t * 1.5), 40);
      return {
        headline: m('fair', 'Fair futures price', fair, quote),
        metrics: [m('gap', 'Quoted minus fair', gap, quote, undefined, tolerance ? 'good' : 'warn'), m('arb', 'Arbitrage value per contract', Math.abs(gap) * v.multiplier, 'money', 'At delivery, before costs'), m('basis', 'Basis (spot minus futures)', v.s - v.market, quote), m('carry', 'Net cost of carry', carry, 'pct'), m('implied', 'Implied repo rate', Math.log(v.market / v.s) / v.t + income / 100, 'pct', 'Financing rate the quoted price implies'), m('notional', 'Notional exposure', v.market * v.multiplier * size, 'money0'), m('lev', 'Leverage on initial margin', need ? (v.market * v.multiplier * size) / need : null, 'x'), m('calls', 'Margin calls on this path', calls, 'int'), m('dep', 'Cash added on this path', deposited, 'money0')],
        verdict: near(v.market / fair, 1) ? { tone: 'good', title: 'Priced at fair value', text: 'No carry arbitrage at these inputs.' } : tolerance ? { tone: 'good', title: 'Close to fair value', text: 'The quote is within 0.01% of fair value, a gap that trading costs usually exceed.' } : cheap ? { tone: 'warn', title: 'Futures are cheap: reverse cash and carry', text: 'Buy the future, sell the asset short, and lend the proceeds until delivery.' } : { tone: 'warn', title: 'Futures are rich: cash and carry', text: 'Sell the future, borrow, and buy the asset to deliver.' },
        charts: [
          { type: 'line', title: 'Fair futures curve', x: { label: 'Years to delivery', format: 'num' }, y: { label: 'Price', format: quote }, series: [{ name: 'Fair price', points: deliveries.map((t) => [t, v.s * Math.exp(carry * t)]) }], refs: [{ axis: 'y', value: v.s, label: 'Spot' }], note: near(carry, 0) ? 'Flat: the net cost of carry is zero.' : carry > 0 ? 'Upward sloping: contango.' : 'Downward sloping: backwardation.' },
          { type: 'line', title: 'Margin balance on a simulated price path', x: { label: 'Trading day', format: 'int' }, y: { label: 'Account balance', format: 'money0' }, series: [{ name: 'Balance after any top-up', points: path.map((r) => [r[0] as number, r[3] as number]) }], refs: [{ axis: 'y', value: floor, label: 'Maintenance' }], note: 'One random path. Change the seed for another.' },
        ],
        tables: [{ title: 'Daily settlement', columns: [{ label: 'Day', format: 'int' }, { label: 'Settlement', format: quote }, { label: 'Day P&L', format: 'money0' }, { label: 'Balance', format: 'money0' }, { label: 'Margin call', format: 'money0' }], rows: path }],
      };
    },
    formulas: [{ name: 'Cost of carry', expr: 'F = S e^((r + u - q - y)T)' }],
    insights: ['Backwardation signals that holding the physical asset is valuable now, usually because inventory is tight.', 'Margin calls are a liquidity risk, not a loss in themselves. Correct hedges have failed because the hedger could not fund them.', 'The implied repo rate is how desks compare cash and futures: if it beats your funding rate, the trade carries.'],
    assumptions: ['Continuous compounding and constant carry inputs.', 'Default margin levels are illustrative. Exchanges change them often; check the current CME schedule.', 'Gains stay in the account; withdrawals are ignored.'],
  }),
];

