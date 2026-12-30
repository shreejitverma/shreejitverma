import { choice, date, flag, int, money, num, pct, rows, shares, years } from '../fields';
import { linspace, metric as m, n, p, range } from '../format';
import { addMonths, annuityPv, daysBetween, xirr, xnpv } from '../math/finance';
import { normalSampler } from '../math/random';
import { normInv } from '../math/stats';
import { InputError, define } from '../types';
import { above, atLeast, minus, near } from './shared';

const COMPOUNDING = { 1: 'Annually', 2: 'Semiannually', 4: 'Quarterly', 12: 'Monthly', 365: 'Daily' };

export const investing = [
  define({
    slug: 'cagr',
    about: 'Reduces any start and end value to one steady annual growth rate, before and after inflation, and shows how long doubling takes at that pace.',
    inputs: { start: money('Starting value', 10_000, { min: 0.01 }), end: money('Ending value', 18_500, { min: 0 }), t: num('Years', 7, { min: 0.05, max: 200, step: 1 }), inflation: pct('Inflation', 2.5, { min: -20, step: 0.25 }) },
    presets: [{ name: 'Revenue 4x in 5 years', values: { start: 25, end: 100, t: 5 } }],
    compute: (v) => {
      const g = (v.end / v.start) ** (1 / v.t) - 1;
      const real = (1 + g) / (1 + v.inflation / 100) - 1;
      const avg = (v.end / v.start - 1) / v.t;
      return {
        headline: m('cagr', 'Compound annual growth rate', g, 'pct'),
        metrics: [m('real', 'After inflation', real, 'pct'), m('total', 'Total growth', v.end / v.start - 1, 'pct'), m('mult', 'Multiple', v.end / v.start, 'x'), m('double', 'Years to double', g > 0 ? Math.LN2 / Math.log1p(g) : null, 'years'), m('avg', 'Simple average a year', avg, 'pct', near(avg, g) ? 'The same as the compound rate here' : `${avg > g ? 'Overstates' : 'Understates'} growth because it ignores compounding`)],
        charts: [{ type: 'line', title: 'Steady growth path', x: { label: 'Years', format: 'num' }, y: { label: 'Value', format: 'money0' }, series: [{ name: 'At the CAGR', points: linspace(0, v.t, 41).map((t) => [t, v.start * (1 + g) ** t]) }, { name: 'In starting-year money', points: linspace(0, v.t, 41).map((t) => [t, v.start * (1 + real) ** t]) }] }],
        steps: [{ label: 'CAGR', formula: '(End / Start)^(1/years) - 1', calc: `(${n(v.end)} / ${n(v.start)})^(1/${n(v.t)}) - 1 = ${p(g)}` }],
      };
    },
    formulas: [{ name: 'CAGR', expr: '(V_end / V_start)^(1/n) - 1' }],
    insights: ['CAGR hides the ride. Down 50% then up 100% has a CAGR of zero and an average return of 25%.', 'Check the endpoints. Starting at a market bottom can double the figure.'],
    assumptions: ['No money added or taken out in between. Use XIRR if there was.'],
  }),

  define({
    slug: 'lump-sum-growth',
    about: 'Projects a one-time investment with a realistic range of outcomes, after fees, tax, and inflation, and compares it with investing gradually.',
    inputs: { amount: money('Amount invested', 25_000, { min: 1 }), asset: choice('Start from', 'balanced', { equity: 'Stocks (7%, 16% volatility)', balanced: 'Balanced (5.5%, 10%)', bonds: 'Bonds (4.3%, 5%)', custom: 'My own numbers' }), mu: pct('Expected return', 8, { min: -50, max: 200, when: (v) => v.asset === 'custom' }), sigma: pct('Volatility', 18, { max: 200, when: (v) => v.asset === 'custom' }), t: years('Years', 20, { min: 1, max: 60 }), fee: pct('Annual fee', 0.2, { max: 10, step: 0.05 }), tax: pct('Tax on the final gain', 15, { max: 60 }), inflation: pct('Inflation', 2.5, { min: -10, max: 100, step: 0.25 }), months: int('Compare with investing over', 12, { min: 2, max: 60 }, 'months') },
    presets: [{ name: 'High-fee fund', values: { asset: 'equity', fee: 1.5 } }, { name: 'Stocks for 30 years', values: { asset: 'equity', t: 30 } }],
    compute: (v) => {
      const [mu, sigma] = { equity: [0.07, 0.16], balanced: [0.055, 0.1], bonds: [0.043, 0.05], custom: [v.mu / 100, v.sigma / 100] }[v.asset];
      const net = (1 + mu) * (1 - v.fee / 100) - 1;
      const drift = Math.log1p(net) - sigma ** 2 / 2;
      const at = (t: number, q: number) => v.amount * Math.exp(drift * t + normInv(q) * sigma * Math.sqrt(t));
      const mean = (t: number) => v.amount * (1 + net) ** t;
      const after = (x: number) => x - Math.max(0, x - v.amount) * (v.tax / 100);
      const ts = linspace(0, v.t, 41);
      const gradual = range(0, v.months - 1).reduce((t, k) => t + (v.amount / v.months) * (1 + net) ** Math.max(0, v.t - k / 12), 0);
      const median = at(v.t, 0.5);
      return {
        headline: m('median', 'Median value', median, 'money0'),
        metrics: [m('lo', 'Bad case (1 in 10)', at(v.t, 0.1), 'money0'), m('hi', 'Good case (1 in 10)', at(v.t, 0.9), 'money0'), m('real', 'Median after tax, in today’s money', after(median) / (1 + v.inflation / 100) ** v.t, 'money0'), m('mean', 'Average value', mean(v.t), 'money0', sigma > 0 ? 'Pulled up by rare large outcomes' : 'Equal to the median: with no volatility there is one outcome'), m('fees', 'Average value lost to fees', v.amount * (1 + mu) ** v.t - mean(v.t), 'money0'), m('dca', `Average if invested over ${v.months} months`, gradual, 'money0', 'Cash waiting on the side earns nothing here')],
        charts: [{ type: 'line', title: 'Range of outcomes', band: ['Bad case', 'Good case'], x: { label: 'Years', format: 'num' }, y: { label: 'Value', format: 'money0', zero: true }, series: [{ name: 'Median', points: ts.map((t) => [t, at(t, 0.5)]) }, { name: 'Good case', points: ts.map((t) => [t, at(t, 0.9)]) }, { name: 'Bad case', points: ts.map((t) => [t, at(t, 0.1)]) }] }],
      };
    },
    formulas: [{ name: 'Quantile', expr: 'V_q = V₀ exp[(ln(1+μ) - σ²/2)t + z_q σ√t]' }],
    insights: ['Historically, investing at once has beaten spreading it out about two thirds of the time, because markets usually rise. Spreading it out buys comfort, not return.', 'A 1% fee over 30 years takes about a quarter of the final value.'],
    assumptions: ['Return and volatility presets are round planning numbers, not forecasts. Yearly returns are independent.', 'Tax is charged once at the end on the whole gain.'],
  }),

  define({
    slug: 'stock-profit-loss',
    about: 'Works out what a stock trade really earned after commissions, dividends, and tax, with the break-even price and what is left in the position.',
    inputs: { buy: money('Purchase price', 100, { min: 0.0001 }), qty: shares('Shares bought', 100, { min: 0.0001 }), sell: money('Sale price', 124), sold: shares('Shares sold', 60, { min: 0 }), fees: money('Commission per trade', 0), div: money('Dividends per share received', 1.2), start: date('Bought on', '2025-06-16'), end: date('Sold on', '2026-12-15'), short: pct('Short-term tax rate', 24, { help: 'US short-term gains are taxed as ordinary income.' }), long: pct('Long-term tax rate', 15) },
    presets: [{ name: 'Sold at a loss', values: { sell: 81, sold: 100 } }],
    compute: (v) => {
      if (v.sold > v.qty) throw new InputError('You cannot sell more shares than you bought.', 'sold');
      const days = daysBetween(v.start, v.end);
      if (days < 0) throw new InputError('The sale must come after the purchase.', 'end');
      const isLong = v.end > addMonths(v.start, 12);
      const basis = v.buy * v.sold + (v.qty ? (v.fees * v.sold) / v.qty : 0);
      const proceeds = v.sell * v.sold - (v.sold ? v.fees : 0);
      const gain = proceeds - basis;
      const even = near(proceeds, basis);
      const dividends = v.div * v.qty;
      const tax = Math.max(0, gain) * ((isLong ? v.long : v.short) / 100) + dividends * (v.long / 100);
      const net = gain + dividends - tax;
      const left = v.qty - v.sold;
      const invested = v.buy * v.qty + v.fees;
      return {
        headline: m('gain', 'Realized gain or loss', gain, 'money', undefined, even ? 'neutral' : gain > 0 ? 'good' : 'bad'),
        metrics: [m('pct', 'Return on shares sold', basis ? gain / basis : null, 'pct'), m('term', 'Holding period', isLong ? 'Long-term' : 'Short-term', 'num', `${n(days)} days`), m('net', 'After tax, with dividends', net, 'money'), m('tax', 'Estimated tax', tax, 'money'), m('be', 'Break-even sale price', v.sold ? (basis + v.fees) / v.sold : null, 'money'), m('left', 'Value of remaining shares', left * v.sell, 'money'), m('open', 'Unrealized gain', left * (v.sell - v.buy) - (v.fees * left) / v.qty, 'money'), m('cost', 'Total invested', invested, 'money')],
        ...(gain < 0 && !even ? { verdict: { tone: 'warn' as const, title: 'A deductible loss', text: 'It offsets other gains, then up to $3,000 of ordinary income a year in the US. Buying the stock back within 30 days triggers the wash sale rule and defers the loss.' } } : {}),
        charts: [{ type: 'bridge', title: 'From proceeds to profit', format: 'money0', steps: [{ label: 'Sale proceeds', value: proceeds, total: true }, { label: 'Cost basis', value: -basis }, { label: 'Dividends', value: dividends }, { label: 'Tax', value: -tax }, { label: 'Net profit', value: net, total: true }] }],
      };
    },
    formulas: [{ name: 'Gain', expr: '(Sale price - Purchase price) × Shares - Commissions' }],
    insights: ['In the US, one day decides the rate: hold for more than a year and the gain is long-term.', 'A 50% loss needs a 100% gain to recover.'],
    assumptions: ['Dividends are qualified and taxed at the long-term rate. State tax and the 3.8% net investment income tax are left out.'],
  }),

  define({
    slug: 'stock-split',
    about: 'Adjusts shares, price, cost basis, and option contracts for a forward or reverse split, including cash paid for fractional shares.',
    inputs: { price: money('Price before the split', 960, { min: 0.0001 }), qty: shares('Shares owned', 35, { min: 0 }), basis: money('Cost basis per share', 410), to: num('New shares', 10, { min: 0.0001, max: 10000, step: 1 }), from: num('For every old shares', 1, { min: 0.0001, max: 10000, step: 1 }), cash: flag('Fractional shares paid in cash', true), strike: money('Option strike you hold (0 = none)', 1000) },
    presets: [{ name: '1-for-15 reverse split', values: { price: 0.72, qty: 1000, basis: 4.1, to: 1, from: 15, strike: 0 } }, { name: '3-for-2', values: { price: 90, qty: 101, basis: 60, to: 3, from: 2, strike: 0 } }],
    compute: (v) => {
      const ratio = v.to / v.from;
      const raw = v.qty * ratio;
      const whole = v.cash && ratio !== 1 ? Math.floor(raw + 1e-9) : raw;
      const price = v.price / ratio;
      const cash = (raw - whole) * price;
      const paid = raw - whole > 1e-9;
      const clean = Number.isInteger(ratio);
      return {
        headline: m('shares', 'Shares after', whole, 'num'),
        metrics: [m('price', 'Theoretical price after', price, 'money'), m('basis', 'Cost basis per share after', v.basis / ratio, 'money'), m('value', 'Position value', whole * price + cash, 'money', 'Unchanged by the split'), m('cash', 'Cash for fractions', cash, 'money'), m('gain', 'Unrealized gain', whole * (price - v.basis / ratio), 'money'), ...(v.strike > 0 ? [m('strike', 'Adjusted option strike', v.strike / ratio, 'money'), m('contracts', clean ? 'Contracts for each one held' : 'Shares per contract', clean ? ratio : 100 * ratio, 'num')] : [])],
        verdict: ratio === 1 ? { tone: 'neutral', title: 'No split', text: 'One new share for each old one leaves your position as it was.' } : ratio < 1 ? { tone: 'warn', title: 'A reverse split', text: `Often done to stay above an exchange’s minimum price. It changes nothing about the business, but it is rarely a sign of health.${paid ? ' Your fraction of a share is paid in cash, so you own a smaller part of the company.' : ''}` } : { tone: 'neutral', title: 'A forward split', text: paid ? 'More pieces of the same pie. Your total value is unchanged, but your fraction of a share is paid in cash, so you own a smaller part of the company.' : 'More pieces of the same pie. Value, earnings yield, and ownership are unchanged.' },
        charts: [{ type: 'bar', title: 'Price per share', x: { label: 'Stage' }, y: { label: 'Price', format: 'money' }, categories: ['Before', 'After'], series: [{ name: 'Price', values: [v.price, price] }] }, { type: 'bar', title: 'Shares held', x: { label: 'Stage' }, y: { label: 'Shares', format: 'num' }, categories: ['Before', 'After'], series: [{ name: 'Shares', values: [v.qty, whole] }] }],
      };
    },
    formulas: [{ name: 'After the split', expr: 'Shares × (new/old),  Price ÷ (new/old)' }],
    insights: ['When you backtest, use split-adjusted prices. An unadjusted 10-for-1 split looks like a 90% crash.', 'Cash for a fraction is a small taxable sale. The split itself is not taxable in the US.'],
    assumptions: ['Theoretical price with no market reaction. Whole-number splits multiply option contracts; others change the shares per contract.'],
  }),

  define({
    slug: 'xirr',
    about: 'Finds the annual return on money that moved in and out on irregular dates, the right measure for a real portfolio, fund, or property.',
    inputs: { flows: rows('Cash flows', { date: { label: 'Date', type: 'date' }, amount: { label: 'Amount (negative = paid in)', type: 'number' } }, [{ date: '2023-01-15', amount: -50_000 }, { date: '2023-09-01', amount: -20_000 }, { date: '2024-06-30', amount: 4_000 }, { date: '2025-03-15', amount: -15_000 }, { date: '2026-12-15', amount: 112_000 }], { minRows: 2, maxRows: 60 }), hurdle: pct('Compare with a return of', 8, { min: -90, max: 500 }) },
    presets: [{ name: 'Private equity fund', values: { flows: [['2020-03-31', -4], ['2021-02-15', -8], ['2022-05-10', -6], ['2024-04-01', 7], ['2025-08-20', 12], ['2026-11-30', 16]].map(([d, a]) => ({ date: String(d), amount: Number(a) * 1e6 })) } }],
    compute: (v) => {
      const flows = [...v.flows].sort((a, b) => a.date.localeCompare(b.date));
      const paid = -flows.reduce((t, f) => t + Math.min(0, f.amount), 0);
      const back = flows.reduce((t, f) => t + Math.max(0, f.amount), 0);
      if (!(paid > 0 && back > 0)) throw new InputError('Enter at least one amount paid in (negative) and one received (positive).', 'flows');
      const span = daysBetween(flows[0].date, flows.at(-1)!.date);
      if (span < 1) throw new InputError('The cash flows need at least two different dates.', 'flows');
      const r = xirr(flows);
      if (r === null) throw new InputError('No single annual rate balances these cash flows.', 'flows');
      const end = flows.at(-1)!.date;
      const grown = (rate: number, sign: 1 | -1) => flows.reduce((t, f) => t + Math.max(0, sign * f.amount) * (1 + rate) ** (daysBetween(f.date, end) / 365), 0);
      const h = v.hurdle / 100;
      const value = xnpv(h, flows);
      const signs = flows.filter((f) => f.amount !== 0).map((f) => Math.sign(f.amount));
      const flips = signs.slice(1).filter((s, i) => s !== signs[i]).length;
      let run = 0;
      const table = flows.map((f) => { run += f.amount; return [f.date, f.amount, run, f.amount / (1 + r) ** (daysBetween(flows[0].date, f.date) / 365)]; });
      const grid = linspace(Math.max(-0.9, r - 0.4), r + 0.4, 61);
      return {
        headline: m('xirr', 'Annual return (XIRR)', r, 'pct', signs[0] > 0 && flips === 1 ? 'You received money first, so this is what it cost you' : undefined, near(paid + value, paid) ? 'neutral' : value > 0 ? 'good' : 'warn'),
        metrics: [m('gain', 'Total gain', back - paid, 'money'), m('moic', 'Multiple of money in', back / paid, 'x'), m('npv', `Present value at ${n(v.hurdle)}%`, value, 'money'), m('pme', 'Received against the same money at that rate', grown(h, 1) / grown(h, -1), 'x', 'Above 1x beats the comparison'), m('years', 'Time covered', span / 365, 'years'), m('paid', 'Total paid in', paid, 'money')],
        charts: [{ type: 'bar', title: 'Cash flows', x: { label: 'Date' }, y: { label: 'Amount', format: 'money0' }, categories: flows.map((f) => f.date), series: [{ name: 'Cash flow', values: flows.map((f) => f.amount) }] }, { type: 'line', title: 'Present value against the discount rate', x: { label: 'Rate', format: 'pct' }, y: { label: 'Present value', format: 'money0' }, series: [{ name: 'Present value', points: grid.map((x) => [x, xnpv(x, flows)]) }], refs: [{ axis: 'y', value: 0, label: 'Zero' }] }],
        tables: [{ title: 'Schedule', columns: [{ label: 'Date' }, { label: 'Amount', format: 'money' }, { label: 'Running total', format: 'money' }, { label: 'Discounted at XIRR', format: 'money' }], rows: table }],
        warnings: flips > 1 ? ['The flows change direction more than once, so more than one rate can solve the equation. This shows the one closest to zero.'] : [],
      };
    },
    formulas: [{ name: 'XIRR', expr: 'Σ CFᵢ / (1 + r)^(dᵢ/365) = 0' }],
    insights: ['XIRR rewards the timing of your deposits. To judge a manager who does not control them, use a time-weighted return.', 'Over short periods, annualizing flatters or punishes: 5% in one month becomes 80% a year.'],
    assumptions: ['Actual days over a 365-day year, matching the Excel XIRR function.'],
  }),

  define({
    slug: 'margin-trading',
    about: 'Shows what leverage does to a stock trade: the return on your own money, the price that triggers a margin call, and the drag from interest and commissions.',
    inputs: { side: choice('Position', 'long', { long: 'Buy on margin', short: 'Sell short' }), price: money('Opening price', 80, { min: 0.01 }), qty: shares('Shares', 500, { min: 1 }), initial: pct('Initial margin', 50, { min: 1, help: 'The US Regulation T minimum is 50%.' }), maint: pct('Maintenance margin', 25, { min: 0, max: 99, help: 'FINRA minimums: 25% long, 30% short. Many brokers ask for more.' }), close: money('Closing price', 92), div: money('Dividends per share', 0.8), rate: pct('Margin interest rate', 9, { max: 50, step: 0.25 }), days: int('Days held', 180, { min: 0, max: 3650 }, 'days'), comm: money('Commission per share', 0.005) },
    presets: [{ name: 'A 25% fall', values: { close: 60 } }, { name: 'Short squeeze', values: { side: 'short', maint: 30, close: 120, div: 0 } }],
    compute: (v) => {
      if (v.maint >= v.initial) throw new InputError('Maintenance margin must be below initial margin.', 'maint');
      const long = v.side === 'long';
      const value = v.price * v.qty;
      const equity = (value * v.initial) / 100;
      const loan = long ? value - equity : 0;
      const interest = (loan * v.rate * v.days) / 36_000;
      const fees = 2 * v.comm * v.qty;
      const sign = long ? 1 : -1;
      const profit = (x: number) => sign * (x - v.price + v.div) * v.qty - interest - fees;
      const paid = equity + v.comm * v.qty;
      const [im, mm] = [v.initial / 100, v.maint / 100];
      const call = long ? (v.price * (1 - im)) / (1 - mm) : (v.price * (1 + im)) / (1 + mm);
      const owned = long && v.initial === 100; // nothing borrowed, so nothing to call
      const even = minus(v.price + (sign * (interest + fees)) / v.qty, v.div);
      const made = profit(v.close);
      const left = equity + sign * (v.close - v.price) * v.qty;
      // What a call asks for: enough to restore the maintenance margin.
      const shortfall = owned ? 0 : Math.max(0, minus(mm * v.close * v.qty, left));
      const plain = long ? (v.close - v.price + v.div) / v.price : null;
      const xs = linspace(v.price * 0.4, v.price * 1.6, 61);
      return {
        headline: m('roe', 'Return on your money', made / paid, 'pct', undefined, near(paid + made, paid) ? 'neutral' : made > 0 ? 'good' : 'bad'),
        metrics: [m('profit', 'Profit or loss', made, 'money'), m('call', 'Margin call price', owned ? null : call, 'money', owned ? 'None: the shares are fully paid' : `${p(call / v.price - 1)} from the opening price`), m('lev', 'Leverage', value / equity, 'x'), ...(plain !== null ? [m('plain', 'Return without leverage', plain, 'pct')] : []), m('equity', 'Your money in', paid, 'money'), m('int', 'Margin interest', interest, 'money'), m('be', 'Break-even price', even < 0 ? null : even, 'money', even < 0 ? (long ? 'None: dividends alone cover the cost' : 'None: it loses at any price') : undefined), m('now', 'Margin at the closing price', v.close > 0 ? left / (v.close * v.qty) : null, 'pct')],
        verdict: shortfall > 0 ? { tone: 'bad', title: 'Margin call', text: `You must add ${n(Math.ceil(shortfall * 100 - 1e-6) / 100, 2)} to get back to the maintenance margin, or the broker can close the position without asking.` } : owned ? { tone: 'neutral', title: 'No loan, so no margin call', text: 'You paid for the shares in full.' } : { tone: 'good', title: 'No margin call at this price', text: v.close > 0 ? `The price can still move ${p(Math.abs(call / v.close - 1))} against you.` : `The shares are worthless, so the price can fall no further.${made < 0 ? ' Dividends and costs still leave a loss.' : ''}` },
        charts: [{ type: 'line', title: 'Return on your money against the closing price', zones: true, x: { label: 'Closing price', format: 'money' }, y: { label: 'Return', format: 'pct' }, series: [{ name: long ? 'On margin' : 'Short sale', points: xs.map((x) => [x, profit(x) / paid]) }, ...(long ? [{ name: 'Fully paid', points: xs.map((x): [number, number] => [x, (x - v.price + v.div) / v.price]) }] : [])], refs: [...(owned ? [] : [{ axis: 'x' as const, value: call, label: 'Margin call' }]), { axis: 'y', value: 0, label: 'Break even' }] }],
      };
    },
    formulas: [{ name: 'Margin call, long', expr: 'P₀ (1 - IM) / (1 - MM)' }, { name: 'Margin call, short', expr: 'P₀ (1 + IM) / (1 + MM)' }],
    insights: ['At 2x leverage a 25% fall costs half your money, and you need a 100% gain on what is left to recover.', 'A short seller pays the dividends and has no limit on losses.'],
    assumptions: ['Interest is simple, on a 360-day year. Stock borrow fees on shorts are left out.', 'Dividends are paid at the end and do not support the margin account.'],
  }),

  define({
    slug: 'certificate-of-deposit',
    about: 'Shows what a CD or fixed deposit pays at maturity, compares simple with compound interest, and tests whether breaking it early still beats staying in savings.',
    inputs: { amount: money('Deposit', 20_000, { min: 1 }), rate: pct('Interest rate', 4.2, { step: 0.05 }), comp: choice('Compounded', '365', COMPOUNDING), t: num('Term', 18, { min: 0.1, max: 3650, step: 1 }), unit: choice('Term in', 'months', { days: 'Days', months: 'Months', years: 'Years' }), penalty: int('Early withdrawal penalty, days of interest', 180, { min: 0, max: 730 }), out: int('Withdraw after, months', 9, { min: 0, max: 240 }), alt: pct('Savings account APY', 3.6, { step: 0.05 }), tax: pct('Tax rate on interest', 24) },
    presets: [{ name: 'Indian FD, quarterly', values: { amount: 500_000, rate: 6.8, comp: '4', t: 3, unit: 'years', alt: 3, tax: 30 } }],
    compute: (v) => {
      const years = v.unit === 'days' ? v.t / 365 : v.unit === 'months' ? v.t / 12 : v.t;
      const k = Number(v.comp);
      const grow = (t: number) => v.amount * (1 + v.rate / 100 / k) ** (k * t);
      const simple = (t: number) => v.amount * (1 + (v.rate / 100) * t);
      const final = grow(years);
      const interest = final - v.amount;
      const matured = v.out / 12 >= years;
      const early = matured ? years : v.out / 12;
      const kept = grow(early) - (matured ? 0 : (v.amount * (v.rate / 100) * v.penalty) / 365);
      const saved = v.amount * (1 + v.alt / 100) ** early;
      return {
        headline: m('final', 'Value at maturity', final, 'money'),
        metrics: [m('int', 'Interest earned', interest, 'money'), m('apy', 'APY', (1 + v.rate / 100 / k) ** k - 1, 'pct'), m('simple', 'Interest if it were simple', simple(years) - v.amount, 'money'), m('extra', 'Difference from simple interest', final - simple(years), 'money'), m('tax', 'After-tax interest', interest * (1 - v.tax / 100), 'money'), m('early', matured ? 'Value withdrawn at maturity' : `Value if withdrawn after ${v.out} months`, kept, 'money', matured ? 'The CD has matured by then, so there is no penalty' : undefined), m('vs', matured ? 'Held to maturity against savings' : 'Early withdrawal against savings', kept - saved, 'money', undefined, near(kept, saved) ? 'neutral' : kept > saved ? 'good' : 'warn')],
        charts: [{ type: 'line', title: 'Growth to maturity', x: { label: 'Months', format: 'num' }, y: { label: 'Balance', format: 'money0' }, series: [{ name: 'Compound', points: linspace(0, years, 41).map((t) => [t * 12, grow(t)]) }, { name: 'Simple', points: linspace(0, years, 41).map((t) => [t * 12, simple(t)]) }, { name: 'Savings account', points: linspace(0, years, 41).map((t) => [t * 12, v.amount * (1 + v.alt / 100) ** t]) }] }],
      };
    },
    formulas: [{ name: 'Maturity value', expr: 'P (1 + r/k)^(k t)' }],
    insights: ['Compare CDs on APY, not on the stated rate.', 'Lock in when you expect rates to fall. The penalty is the price of being wrong.', 'In the US, deposit insurance covers $250,000 per depositor, per bank, per ownership category. Other countries set their own limits.'],
    assumptions: ['The penalty is simple interest on the deposit and can eat into principal, as US banks allow.'],
  }),

  define({
    slug: 'deposit-schedule-and-ladder',
    about: 'Gives a period-by-period breakdown of a deposit’s interest and compares one long CD with a ladder that keeps part of your money within reach.',
    inputs: { amount: money('Total to deposit', 50_000, { min: 1 }), rungs: rows('Rates by term', { years: { label: 'Term, years', type: 'number', min: 1, max: 10 }, rate: { label: 'APY %', type: 'number', min: 0, max: 50 } }, [{ years: 1, rate: 4.1 }, { years: 2, rate: 3.95 }, { years: 3, rate: 3.9 }, { years: 4, rate: 3.95 }, { years: 5, rate: 4 }], { minRows: 2, maxRows: 10, help: 'Each term becomes one rung with an equal share.' }), shift: pct('Change in rates each year', 0, { min: -5, max: 5, step: 0.25 }) },
    presets: [{ name: 'Rates fall 0.5 a year', values: { shift: -0.5 } }, { name: 'Rates rise 0.5 a year', values: { shift: 0.5 } }],
    compute: (v) => {
      const rungs = v.rungs.map((r) => ({ years: Math.round(r.years), rate: r.rate / 100 })).sort((a, b) => a.years - b.years);
      if (new Set(rungs.map((r) => r.years)).size !== rungs.length) throw new InputError('Each term can appear only once.', 'rungs');
      const longest = rungs.at(-1)!;
      const horizon = longest.years;
      const share = v.amount / rungs.length;
      const rateAt = (base: number, year: number) => Math.max(0, base + (v.shift / 100) * year);
      const positions = rungs.map((r) => ({ matures: r.years, rate: r.rate, value: share }));
      const table: (number | string | null)[][] = [];
      let single = v.amount;
      for (let year = 1; year <= horizon; year++) {
        let [interest, due] = [0, 0];
        for (const q of positions) { const gain = q.value * q.rate; interest += gain; q.value += gain; if (q.matures === year) { due += q.value; q.matures = year + longest.years; q.rate = rateAt(longest.rate, year); } }
        const open = single;
        single *= 1 + longest.rate;
        table.push([year, open, single - open, single, positions.reduce((t, q) => t + q.value, 0), interest, due]);
      }
      const ladder = positions.reduce((t, q) => t + q.value, 0);
      const yearly = rungs.length === horizon; // a rung for every year
      const roll = range(0, horizon - 1).reduce((x, y) => x * (1 + rateAt(rungs[0].rate, y)), v.amount);
      return {
        headline: m('ladder', `Ladder value after ${horizon} years`, ladder, 'money'),
        metrics: [m('single', 'One long CD', single, 'money'), m('roll', `Rolling the ${rungs[0].years}-year CD`, rungs[0].years === 1 ? roll : null, 'money', rungs[0].years === 1 ? undefined : 'Needs a 1-year rate'), m('diff', 'Ladder against one long CD', ladder - single, 'money'), m('avail', yearly ? 'Comes due every year' : 'Starting share of each rung', `About ${p(1 / rungs.length, 0)}`, 'num', yearly ? undefined : 'In some years nothing comes due'), m('avg', 'Average starting APY', rungs.reduce((t, r) => t + r.rate, 0) / rungs.length, 'pct')],
        charts: [{ type: 'line', title: 'Ladder against one long CD', x: { label: 'Year', format: 'int' }, y: { label: 'Value', format: 'money0' }, series: [{ name: 'Ladder', points: [[0, v.amount], ...table.map((r): [number, number] => [r[0] as number, r[4] as number])] }, { name: 'One long CD', points: [[0, v.amount], ...table.map((r): [number, number] => [r[0] as number, r[3] as number])] }] }],
        tables: [{ title: 'Year by year', columns: [{ label: 'Year', format: 'int' }, { label: 'Long CD opening', format: 'money' }, { label: 'Interest', format: 'money' }, { label: 'Long CD closing', format: 'money' }, { label: 'Ladder value', format: 'money' }, { label: 'Ladder interest', format: 'money' }, { label: 'Ladder maturing', format: 'money' }], rows: table }],
      };
    },
    formulas: [{ name: 'Each rung', expr: 'Matures, then rolls into the longest term at that year’s rate' }],
    insights: ['A ladder gives up a little yield to avoid two risks: needing the money early, and locking everything in on the wrong day.'],
    assumptions: ['Interest compounds yearly and stays in the CD. All rates move by the same amount each year and never fall below zero.'],
  }),

  define({
    slug: 'retirement-income',
    about: 'Projects savings to retirement, finds the income they can support, and stress-tests the plan with 1,000 random market histories.',
    inputs: { age: int('Current age', 35, { min: 16, max: 90, group: 'You' }), retire: int('Retirement age', 65, { min: 17, max: 95, group: 'You' }), until: int('Plan until age', 93, { min: 30, max: 115, group: 'You' }), saved: money('Saved so far', 120_000, { group: 'You' }), add: money('Saved each year', 18_000, { group: 'You' }), growth: pct('Raise savings each year by', 3, { max: 50, step: 0.5, group: 'You' }), spend: money('Spending wanted in retirement, today’s money', 70_000, { group: 'Retirement' }), other: money('Social Security or pension, today’s money', 28_000, { group: 'Retirement' }), pre: pct('Return before retirement', 6.5, { min: -10, max: 50, step: 0.25, group: 'Markets' }), post: pct('Return in retirement', 5, { min: -10, max: 50, step: 0.25, group: 'Markets' }), vol: pct('Volatility', 11, { max: 100, group: 'Markets' }), inflation: pct('Inflation', 2.5, { min: -5, max: 50, step: 0.25, group: 'Markets' }), tax: pct('Tax on withdrawals', 14, { max: 70, group: 'Retirement' }), seed: int('Random seed', 12, { max: 1e9, group: 'Markets' }) },
    presets: [{ name: 'Late starter', values: { age: 50, saved: 60_000, add: 30_000 } }, { name: 'Retire at 50', values: { age: 30, retire: 50, saved: 200_000, add: 60_000, spend: 55_000, other: 15_000 } }],
    heavy: true,
    compute: (v) => {
      if (v.retire <= v.age) throw new InputError('Retirement age must be above your current age.', 'retire');
      if (v.until <= v.retire) throw new InputError('The plan must run past retirement.', 'until');
      const [work, rest] = [v.retire - v.age, v.until - v.retire];
      const inf = 1 + v.inflation / 100;
      const gross = Math.max(0, v.spend - v.other) / (1 - v.tax / 100);
      const run = (shock: (year: number) => number) => {
        let x = v.saved;
        const path = [x];
        // The age at the first withdrawal the balance cannot fully fund.
        let dry: number | null = null;
        for (let y = 0; y < work; y++) { x = Math.max(0, (x + v.add * (1 + v.growth / 100) ** y) * (1 + v.pre / 100) * shock(y)); path.push(x); }
        for (let y = 0; y < rest; y++) { const bill = gross * inf ** (work + y); if (dry === null && x < bill * (1 - 1e-9)) dry = v.retire + y; x = Math.max(0, (x - bill) * (1 + v.post / 100) * shock(work + y)); path.push(x); }
        return { path, dry };
      };
      const { path: base, dry } = run(() => 1);
      const nest = base[work];
      const real = (1 + v.post / 100) / inf - 1;
      const factor = annuityPv(real, rest) * (1 + real);
      const income = (nest / inf ** work / factor) * (1 - v.tax / 100) + v.other;
      const need = gross * factor * inf ** work;
      const draw = normalSampler(v.seed);
      const s = v.vol / 100;
      const runs = 1000;
      const all = range(1, runs).map(() => run(() => Math.exp(s * draw() - (s * s) / 2)));
      const ok = all.filter((x) => x.dry === null).length / runs;
      const band = (q: number) => base.map((_, i): [number, number] => { const list = all.map((x) => x.path[i]).sort((a, b) => a - b); return [v.age + i, list[Math.floor(q * (runs - 1))]]; });
      const ages = base.map((_, i) => v.age + i);
      const extra = need > nest ? (need - nest) / range(0, work - 1).reduce((t, y) => t + (1 + v.growth / 100) ** y * (1 + v.pre / 100) ** (work - y), 0) : 0;
      return {
        headline: m('ok', 'Chance the money lasts', ok, 'pct', `${n(runs)} random histories`, ok >= 0.8 ? 'good' : ok >= 0.6 ? 'warn' : 'bad'),
        metrics: [m('income', 'Yearly spending the plan supports', income, 'money0', 'Today’s money, after tax, at average returns'), m('nest', 'Savings at retirement', nest, 'money0'), m('nestr', 'In today’s money', nest / inf ** work, 'money0'), m('rate', 'First-year withdrawal rate', nest > 0 ? (gross * inf ** work) / nest : null, 'pct', 'The familiar rule of thumb is 4%'), m('need', 'Savings needed for your target', need, 'money0'), m('extra', 'Extra to save this year', extra, 'money0', 'Growing with your raises'), m('dry', 'Runs out at average returns', dry === null ? 'Does not run out' : `Age ${dry}`, 'num', undefined, dry === null ? 'good' : 'bad')],
        verdict: ok >= 0.8 ? { tone: 'good', title: 'On track', text: 'The plan survives most market histories. Very high odds can mean you are saving more than you need.' } : dry === null ? { tone: 'warn', title: 'Works on average, with little margin', text: `At average returns the money lasts, but it runs out in ${p(1 - ok, 1)} of the random histories. Saving more, retiring later, or spending less adds margin.` } : { tone: 'warn', title: 'Needs work', text: `Saving ${n(Math.max(1, extra), 0)} more a year, working longer, or spending less would each help. Working two more years usually helps most.` },
        charts: [{ type: 'line', title: 'Savings by age', band: ['Poor markets (1 in 10)', 'Strong markets (1 in 10)'], x: { label: 'Age', format: 'int' }, y: { label: 'Savings', format: 'money0', zero: true }, series: [{ name: 'Median', points: band(0.5) }, { name: 'Poor markets (1 in 10)', points: band(0.1) }, { name: 'Strong markets (1 in 10)', points: band(0.9) }], refs: [{ axis: 'x', value: v.retire, label: 'Retire' }] }],
        tables: [{ title: 'Year by year at average returns', columns: [{ label: 'Age', format: 'int' }, { label: 'Savings', format: 'money0' }, { label: 'In today’s money', format: 'money0' }], rows: ages.map((a, i) => [a, base[i], base[i] / inf ** i]) }],
      };
    },
    formulas: [{ name: 'Sustainable income', expr: 'Savings / [annuity factor at the real return], paid at the start of each year' }],
    insights: ['Average returns hide the danger. Two plans with the same average can end very differently if the bad years come first.', 'Delaying retirement helps three ways: more saving, more growth, and fewer years to fund.'],
    assumptions: ['Yearly lognormal returns, independent, with the average you enter. Spending rises with inflation and never adjusts, though real retirees cut back.', 'Other income starts at retirement and keeps up with inflation.'],
  }),

  define({
    slug: 'net-worth',
    about: 'Adds up what you own and owe, checks the ratios a financial planner would, and projects where you will be if you keep saving.',
    inputs: { cash: money('Cash and savings', 35_000, { group: 'Assets' }), invest: money('Taxable investments', 80_000, { group: 'Assets' }), retire: money('Retirement accounts', 160_000, { group: 'Assets' }), home: money('Home value', 450_000, { group: 'Assets' }), estate: money('Other real estate', 0, { group: 'Assets' }), other: money('Vehicles, business, and other', 25_000, { group: 'Assets' }), mortgage: money('Mortgage', 320_000, { group: 'Debts' }), student: money('Student loans', 18_000, { group: 'Debts' }), car: money('Car loans', 9_000, { group: 'Debts' }), cards: money('Credit cards and other short-term debt', 4_000, { group: 'Debts' }), spend: money('Monthly spending', 5_500, { group: 'Plan', min: 1 }), save: money('Saved each year', 30_000, { group: 'Plan' }), ret: pct('Investment return', 6, { min: -20, max: 50, step: 0.5, group: 'Plan' }), house: pct('Home price growth', 3, { min: -20, max: 50, step: 0.5, group: 'Plan' }), pay: money('Debt repaid each year', 14_000, { group: 'Plan' }), t: int('Years ahead', 15, { min: 1, max: 50, group: 'Plan' }, 'years') },
    presets: [{ name: 'New graduate', values: { cash: 6_000, invest: 2_000, retire: 4_000, home: 0, other: 8_000, mortgage: 0, student: 42_000, car: 11_000, cards: 2_500, spend: 3_200, save: 9_000, pay: 6_000 } }],
    compute: (v) => {
      const assets = v.cash + v.invest + v.retire + v.home + v.estate + v.other;
      const debts = v.mortgage + v.student + v.car + v.cards;
      const net = minus(assets, debts);
      let [f, h, d] = [v.cash + v.invest + v.retire, v.home + v.estate, debts];
      const path = [[0, assets, debts, net]];
      for (let y = 1; y <= v.t; y++) { f = f * (1 + v.ret / 100) + v.save; h *= 1 + v.house / 100; d = Math.max(0, d - v.pay); path.push([y, f + h + v.other, d, f + h + v.other - d]); }
      const months = v.cash / v.spend;
      const million = path.find((r) => atLeast(r[3], 1e6))?.[0];
      // Adds digits while rounding would put a value on the limit it is judged by.
      const show = (value: number, format: 'num2' | 'pct', limit: number) => { let d = format === 'pct' ? 0 : 1; const text = () => (format === 'pct' ? p(value, d) : n(value, d)); while (d < 8 && !near(value, limit) && text() === (format === 'pct' ? p(limit, d) : n(limit, d))) d++; return text(); };
      const ratios: [string, number | null, 'num2' | 'pct', string, number, (x: number) => boolean][] = [['Months of spending in cash', months, 'num2', 'At least 3', 3, (x) => atLeast(x, 3)], ['Debt / assets', assets ? debts / assets : null, 'pct', 'Below 50%', 0.5, (x) => above(0.5, x)], ['Cash / short-term debt', v.cards ? v.cash / v.cards : null, 'num2', 'Above 1', 1, (x) => above(x, 1)], ['Property share of assets', assets ? (v.home + v.estate) / assets : null, 'pct', 'Below 60%', 0.6, (x) => above(0.6, x)], ['Investable share of net worth', net > 0 ? (v.cash + v.invest + v.retire) / net : null, 'pct', 'Above 50%', 0.5, (x) => above(x, 0.5)]];
      return {
        headline: m('net', 'Net worth', net, 'money0', undefined, net === 0 ? 'neutral' : net > 0 ? 'good' : 'bad'),
        metrics: [m('assets', 'Total assets', assets, 'money0'), m('debts', 'Total debts', debts, 'money0'), m('future', `In ${v.t} years`, path.at(-1)![3], 'money0'), m('months', 'Emergency fund', months, 'months', undefined, atLeast(months, 3) ? 'good' : 'warn'), m('home', 'Home equity', v.home - v.mortgage, 'money0'), m('mil', 'Reaches 1,000,000', million === undefined ? 'Not within the plan' : million === 0 ? 'Already there' : `In ${million} years`, 'num')],
        charts: [{ type: 'split', title: 'What you own', format: 'money0', parts: [{ label: 'Cash', value: v.cash }, { label: 'Investments', value: v.invest }, { label: 'Retirement', value: v.retire }, { label: 'Property', value: v.home + v.estate }, { label: 'Other', value: v.other }] }, { type: 'line', title: 'Projection', x: { label: 'Years from now', format: 'int' }, y: { label: 'Amount', format: 'money0' }, series: [{ name: 'Net worth', points: path.map((r) => [r[0], r[3]]) }, { name: 'Assets', points: path.map((r) => [r[0], r[1]]) }, { name: 'Debts', points: path.map((r) => [r[0], r[2]]) }] }],
        tables: [{ title: 'Health check', columns: [{ label: 'Ratio' }, { label: 'You' }, { label: 'Guide' }, { label: 'Status' }], rows: ratios.map(([label, value, format, guide, limit, good]) => [label, value === null ? '-' : show(value, format, limit), guide, value === null ? '-' : good(value) ? 'Healthy' : 'Needs attention']) }],
      };
    },
    formulas: [{ name: 'Net worth', expr: 'Assets - Debts' }],
    insights: ['Track the change, not the level. Early on it comes from saving; later, investment growth takes over.', 'Pre-tax retirement accounts carry a tax bill. Count them at 75% to 85% for a stricter figure.'],
    assumptions: ['Debt repaid means principal. Vehicles and other items keep their value here, though cars lose it.', 'Nothing you enter leaves your browser unless you share a link.'],
  }),
];
