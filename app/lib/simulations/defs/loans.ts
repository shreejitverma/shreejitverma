import { choice, flag, int, money, num, pct } from '../fields';
import { linspace, metric as m, n, p, range } from '../format';
import { amortize, byYear, irr, payment, type LoanRow } from '../math/finance';
import { InputError, define, type Table } from '../types';
import { above, atLeast, minus, near } from './shared';

const FREQ: Record<string, string> = { 12: 'Monthly', 26: 'Every two weeks', 4: 'Quarterly', 2: 'Semiannual', 1: 'Annual' };
const total = (list: LoanRow[], key: 'interest' | 'extra' | 'payment') => list.reduce((t, r) => t + r[key], 0);
const scheduleTable = (list: LoanRow[], title = 'Full schedule'): Table => ({ title, columns: [{ label: 'Payment', format: 'int' }, { label: 'Opening', format: 'money' }, { label: 'Installment', format: 'money' }, { label: 'Interest', format: 'money' }, { label: 'Principal', format: 'money' }, { label: 'Extra', format: 'money' }, { label: 'Closing', format: 'money' }], rows: list.map((r) => [r.period, r.opening, r.payment, r.interest, r.principal, r.extra, r.closing]) });
const splitChart = (list: LoanRow[], per: number) => { const years = byYear(list, per); return { type: 'bar' as const, title: 'Interest and principal by year', x: { label: 'Year' }, y: { label: 'Paid', format: 'money0' as const }, categories: years.map((y) => String(y.year)), series: [{ name: 'Principal', values: years.map((y) => y.principal) }, { name: 'Interest', values: years.map((y) => y.interest) }], stacked: true }; };

export const loans = [
  define({
    slug: 'loan-amortization',
    about: 'Builds a payment-by-payment loan schedule and measures what extra payments save in interest and time.',
    inputs: { amount: money('Loan amount', 350_000, { min: 1 }), rate: pct('Annual rate', 6.5, { step: 0.125 }), t: num('Term in years', 30, { min: 0.25, max: 50, step: 1 }), freq: choice('Payments', '12', FREQ), extra: money('Extra payment', 200), when: choice('Extra is paid', 'each', { each: 'With every payment', yearly: 'Once a year', once: 'One time' }), at: int('In payment number', 12, { min: 1, max: 2600, when: (v) => v.when === 'once' }) },
    presets: [{ name: '5-year car loan', values: { amount: 38_000, rate: 7.2, t: 5, extra: 50 } }, { name: 'One lump sum', values: { extra: 25_000, when: 'once', at: 24 } }],
    compute: (v) => {
      const per = Number(v.freq);
      const [r, count] = [v.rate / 100 / per, Math.max(1, Math.round(v.t * per))];
      const base = amortize(v.amount, r, count);
      const list = amortize(v.amount, r, count, (k) => (v.when === 'each' ? v.extra : v.when === 'yearly' ? (k % per === 0 ? v.extra : 0) : k === v.at ? v.extra : 0));
      const saved = total(base, 'interest') - total(list, 'interest');
      return {
        headline: m('pay', `${FREQ[v.freq]} payment`, payment(v.amount, r, count), 'money'),
        metrics: [m('int', 'Total interest', total(list, 'interest'), 'money'), m('saved', 'Interest saved by paying extra', saved, 'money', undefined, saved > 0.5 ? 'good' : undefined), m('time', 'Paid off in', list.length / per, 'years'), m('early', 'Time saved', (base.length - list.length) / per, 'years'), m('all', 'Total paid', total(list, 'payment') + total(list, 'extra'), 'money'), m('ratio', 'Interest per unit borrowed', total(list, 'interest') / v.amount, 'num2')],
        charts: [{ type: 'line', title: 'Balance over time', x: { label: 'Years', format: 'num' }, y: { label: 'Balance', format: 'money0', zero: true }, series: [{ name: 'With extra payments', points: [[0, v.amount], ...list.map((q): [number, number] => [q.period / per, q.closing])] }, { name: 'As scheduled', points: [[0, v.amount], ...base.map((q): [number, number] => [q.period / per, q.closing])] }] }, splitChart(list, per)],
        tables: [scheduleTable(list)],
      };
    },
    formulas: [{ name: 'Payment', expr: 'P r / (1 - (1 + r)^-n)' }],
    insights: ['An extra payment earns exactly the loan’s rate, risk free. Compare it with what else the money could do after tax.', 'Early extra payments save the most, because interest is front-loaded.'],
    assumptions: ['The periodic rate is the annual rate divided by payments per year. Extra money reduces principal at once and there is no prepayment penalty.'],
  }),

  define({
    slug: 'mortgage',
    about: 'The full monthly cost of a US home: principal, interest, property tax, insurance, and PMI until it drops off, plus the debt-to-income ratios a lender checks and a refinancing test.',
    inputs: {
      price: money('Home price', 450_000, { min: 1, group: 'Purchase' }), down: pct('Down payment', 10, { max: 99, group: 'Purchase' }), rate: pct('Mortgage rate', 6.4, { step: 0.125, group: 'Purchase' }), t: choice('Term', '30', { 30: '30 years', 20: '20 years', 15: '15 years', 10: '10 years' }, { group: 'Purchase' }), points: num('Discount points', 0, { min: 0, max: 6, step: 0.25, group: 'Purchase', help: 'One point costs 1% of the loan up front.' }), cut: num('Rate cut per point', 0.25, { min: 0, max: 1, step: 0.05, group: 'Purchase', when: (v) => Number(v.points) > 0 }),
      tax: pct('Property tax, share of price', 1.1, { max: 10, step: 0.1, group: 'Monthly costs' }), ins: money('Homeowners insurance a year', 2_200, { group: 'Monthly costs' }), pmi: pct('PMI, share of loan a year', 0.55, { max: 5, step: 0.05, group: 'Monthly costs' }), hoa: money('HOA dues a month', 0, { group: 'Monthly costs' }), extra: money('Extra principal a month', 0, { group: 'Monthly costs' }),
      income: money('Gross household income a year', 145_000, { min: 1, group: 'Affordability' }), debts: money('Other debt payments a month', 450, { group: 'Affordability' }),
      refi: pct('Refinance to rate', 5.4, { step: 0.125, group: 'Refinance' }), when: int('After months', 36, { min: 1, max: 350, group: 'Refinance' }, 'months'), cost: money('Refinancing cost', 7_500, { group: 'Refinance' }),
    },
    presets: [{ name: '20% down, 15 years', values: { down: 20, t: '15', rate: 5.7 } }, { name: '3% down first-time buyer', values: { price: 320_000, down: 3, pmi: 0.9, income: 92_000 } }, { name: 'Buy two points', values: { points: 2 } }],
    compute: (v) => {
      const loan = v.price * (1 - v.down / 100);
      const rate = Math.max(0, v.rate - v.points * v.cut);
      const [r, count] = [rate / 1200, Number(v.t) * 12];
      const list = amortize(loan, r, count, () => v.extra);
      const pi = payment(loan, r, count);
      const pmi0 = v.down < 20 ? (loan * v.pmi) / 1200 : 0;
      // Borrowers can request removal at 80% of the original value.
      const drop = v.down < 20 ? (list.find((q) => atLeast(0.8 * v.price, q.closing))?.period ?? count) : 0;
      const tax = (v.price * v.tax) / 1200;
      const house = pi + tax + v.ins / 12 + pmi0 + v.hoa;
      const income = v.income / 12;
      const [front, back] = [house / income, (house + v.debts) / income];
      const pointsCost = (loan * v.points) / 100;
      const saving = payment(loan, v.rate / 1200, count) - pi;
      // A cost is recovered only if the loan lasts long enough to save that much.
      const pointsPay = v.points > 0 && saving > 0 && total(amortize(loan, v.rate / 1200, count, () => v.extra), 'interest') - total(list, 'interest') >= pointsCost;
      const at = Math.min(v.when, list.length);
      const balance = list[at - 1].closing;
      // Both loans pay the same extra and end on the same date, so only the
      // rate differs. `left` is the exact payoff time, in fractional months.
      const paid = pi + v.extra;
      const left = r === 0 ? balance / paid : -Math.log1p((-balance * r) / paid) / Math.log1p(r);
      const fresh = balance > 0 ? payment(balance, v.refi / 1200, left) : paid;
      const refiSave = Math.abs(paid - fresh) < 0.01 ? 0 : paid - fresh;
      const rest = list.slice(at);
      const refiInterest = balance > 0 ? minus(total(rest, 'interest'), total(amortize(balance, v.refi / 1200, rest.length, undefined, fresh), 'interest') + v.cost) : 0;
      return {
        headline: m('all', 'Monthly housing payment', house, 'money', 'Before any extra principal'),
        metrics: [m('pi', 'Principal and interest', pi, 'money'), m('loan', 'Loan amount', loan, 'money0'), m('cash', 'Cash needed for down payment and points', v.price - loan + pointsCost, 'money0'), m('int', 'Total interest', total(list, 'interest'), 'money0'), m('pmiend', 'PMI can end after', v.down < 20 ? drop : 0, 'months', v.down < 20 ? 'When the balance reaches 80% of the price' : 'Not required at 20% down'), m('front', 'Housing share of income', front, 'pct', 'Lenders like 28% or less', above(front, 0.28) ? 'warn' : 'good'), m('back', 'Total debt share of income', back, 'pct', 'Many programs stop at 43% to 50%', above(back, 0.43) ? 'bad' : above(back, 0.36) ? 'warn' : 'good'), ...(v.points > 0 ? [m('pt', 'Points break even after', pointsPay ? pointsCost / saving : null, 'months', pointsPay ? undefined : 'Never: the loan ends before the points pay off')] : []), m('refi', 'Monthly saving from refinancing', refiSave, 'money', refiSave < 0 ? 'Negative: the new payment is higher' : undefined), m('rbe', 'Refinance breaks even after', refiSave > 0 && refiInterest >= 0 ? v.cost / refiSave : null, 'months', v.cost > 0 && (refiSave <= 0 || refiInterest < 0) ? 'Never: the loan ends before the cost is recovered' : undefined), m('rnet', 'Lifetime saving from refinancing, net', refiInterest, 'money0', refiInterest < 0 ? 'Negative: refinancing costs more overall' : 'Same payoff date, after costs')],
        charts: [{ type: 'split', title: 'Where the monthly payment goes', format: 'money', parts: [{ label: 'Principal', value: list[0].principal }, { label: 'Interest', value: list[0].interest }, { label: 'Property tax', value: tax }, { label: 'Insurance', value: v.ins / 12 }, { label: 'PMI and HOA', value: pmi0 + v.hoa }] }, splitChart(list, 12)],
        tables: [scheduleTable(list)],
      };
    },
    formulas: [{ name: 'Payment', expr: 'L r / (1 - (1 + r)^-n)' }, { name: 'Refinance break-even', expr: 'Closing costs / Monthly saving' }],
    insights: ['In the first month of a 30-year loan at 6.4%, about 85 cents of each dollar goes to interest.', 'Refinancing into a fresh 30-year term lowers the payment partly by restarting the clock. This test keeps the payoff date you are already on, extra payments included, so the saving is real.', 'PMI ends automatically at 78% of the original value, but you can ask at 80%.'],
    assumptions: ['Fixed rate. Tax and insurance stay flat; in practice they rise. PMI rules shown are for conventional loans, not FHA.', 'Rates and costs are your inputs, not live quotes.'],
    sources: [{ label: 'CFPB: when PMI can be removed', url: 'https://www.consumerfinance.gov/ask-cfpb/when-can-i-remove-private-mortgage-insurance-pmi-from-my-loan-en-202/' }],
  }),

  define({
    slug: 'loan-deferment',
    about: 'Shows what a payment pause (a moratorium, deferment, or forbearance) really costs when interest keeps building.',
    inputs: { amount: money('Original loan', 40_000, { min: 1 }), rate: pct('Annual rate', 8, { step: 0.25 }), n: int('Original term', 120, { min: 2, max: 480 }, 'months'), paid: int('Payments already made', 24, { min: 0, max: 479 }, 'months'), pause: int('Months paused', 6, { min: 1, max: 60 }, 'months'), interest: choice('Interest during the pause', 'compound', { compound: 'Added to the balance monthly', simple: 'Accrues, added at the end', waived: 'Waived (subsidized)' }), mode: choice('Afterwards', 'term', { term: 'Keep the payment, extend the term', pay: 'Keep the end date, raise the payment' }) },
    presets: [{ name: 'Student loan deferment', values: { amount: 32_000, rate: 6.5, n: 120, paid: 0, pause: 12, interest: 'simple' } }, { name: 'Mortgage forbearance', values: { amount: 320_000, rate: 6.2, n: 360, paid: 48, pause: 6 } }],
    compute: (v) => {
      if (v.paid >= v.n) throw new InputError('The loan is already paid off.', 'paid');
      const r = v.rate / 1200;
      const pay = payment(v.amount, r, v.n);
      const list = amortize(v.amount, r, v.n);
      const before = v.paid ? list[v.paid - 1].closing : v.amount;
      const left = v.n - v.paid;
      const run = (pause: number) => {
        const after = v.interest === 'waived' ? before : v.interest === 'simple' ? before * (1 + r * pause) : before * (1 + r) ** pause;
        if (v.mode === 'term') {
          const months = r === 0 ? after / pay : atLeast(after * r, pay) ? null : -Math.log(1 - (after * r) / pay) / Math.log1p(r);
          return { after, pay, months, cost: months === null ? null : months * pay - left * pay };
        }
        const months = Math.max(1, left - pause);
        const fresh = payment(after, r, months);
        return { after, pay: fresh, months, cost: fresh * months - left * pay };
      };
      const now = run(v.pause);
      if (now.months === null || now.cost === null) throw new InputError('After this pause the old payment no longer covers the interest. Choose the higher payment instead.', 'mode');
      const free = near(left * pay + now.cost, left * pay);
      const pauses = range(1, Math.max(12, v.pause));
      const costs = pauses.map((k) => run(k).cost).filter((x) => x !== null);
      return {
        headline: m('cost', 'Extra cost of the pause', now.cost, 'money', free ? 'The pause costs nothing' : now.cost < 0 ? 'Negative: the pause saves money' : undefined, free ? 'neutral' : now.cost < 0 ? 'good' : 'warn'),
        metrics: [m('b0', 'Balance before', before, 'money'), m('b1', 'Balance after', now.after, 'money'), m('acc', 'Interest added', now.after - before, 'money'), m('p0', 'Original payment', pay, 'money'), m('p1', 'New payment', now.pay, 'money'), m('m1', 'Payments remaining', now.months, 'months', `${left} before the pause`)],
        charts: [{ type: 'bar', title: 'Extra cost by length of pause', x: { label: 'Months paused' }, y: { label: 'Extra cost', format: 'money0' }, categories: pauses.slice(0, costs.length).map(String), series: [{ name: 'Extra cost', values: costs }], ...(costs.length < pauses.length ? { note: `After a pause of ${costs.length + 1} months or more, the old payment never pays off the loan, so no cost is shown.` } : {}) }],
        tables: [{ title: 'By length of pause', columns: [{ label: 'Months', format: 'int' }, { label: 'Balance after', format: 'money' }, { label: 'Payment', format: 'money' }, { label: 'Payments left', format: 'months' }, { label: 'Extra cost', format: 'money' }], rows: pauses.map((k) => { const x = run(k); return [k, x.after, x.pay, x.months, x.cost]; }), highlight: [v.pause - 1] }],
      };
    },
    formulas: [{ name: 'Balance after', expr: 'B × (1 + r)^m' }, { name: 'New term', expr: '-ln(1 - B r / PMT) / ln(1 + r)' }],
    insights: ['A pause early in a long loan is the most expensive, because the added interest compounds for decades.', 'If you can, pay just the interest during the pause. The balance stays flat, and that interest is then the whole cost.'],
    assumptions: ['Extra cost is total future payments compared with never pausing, not discounted.'],
  }),

  define({
    slug: 'loan-payment',
    about: 'Works out the equal installment (EMI) on any loan, the total interest, and how the payment changes with the term and rate.',
    inputs: { amount: money('Loan amount', 25_000, { min: 1 }), rate: pct('Annual rate', 7.5, { step: 0.25 }), t: num('Term in years', 5, { min: 0.25, max: 50, step: 1 }), freq: choice('Payments', '12', FREQ), fee: pct('Origination fee', 1, { max: 20, step: 0.25, help: 'Deducted from the amount you receive.' }) },
    presets: [{ name: 'Personal loan', values: { amount: 15_000, rate: 13.5, t: 3, fee: 5 } }, { name: 'Business loan', values: { amount: 500_000, rate: 9, t: 7, freq: '4' } }],
    compute: (v) => {
      const per = Number(v.freq);
      const count = Math.max(1, Math.round(v.t * per));
      const r = v.rate / 100 / per;
      const list = amortize(v.amount, r, count);
      const pay = payment(v.amount, r, count);
      const interest = pay * count - v.amount;
      const received = v.amount * (1 - v.fee / 100);
      const periodic = irr([received, ...Array<number>(count).fill(-pay)]);
      const terms = [...new Set([0.5, 0.75, 1, 1.25, 1.5].map((k) => Math.max(1, Math.round(v.t * k))))];
      const ratesList = [-2, -1, 0, 1, 2].map((d) => v.rate + d).filter((x) => x >= 0);
      return {
        headline: m('pay', `${FREQ[v.freq]} payment`, pay, 'money'),
        metrics: [m('int', 'Total interest', interest, 'money'), m('all', 'Total repaid', pay * count, 'money'), m('share', 'Interest share of payments', interest / (pay * count), 'pct'), m('apr', 'APR including the fee', periodic === null ? null : periodic * per, 'pct', 'The rate US lenders must disclose'), m('eff', 'Effective annual rate', periodic === null ? null : (1 + periodic) ** per - 1, 'pct'), m('n', 'Number of payments', count, 'int')],
        charts: [splitChart(list, per)],
        tables: [{ title: 'Payment by rate and term', columns: [{ label: 'Rate', format: 'pct' }, ...terms.map((t) => ({ label: `${t} yr`, format: 'money' as const }))], rows: ratesList.map((x) => [x / 100, ...terms.map((t) => payment(v.amount, x / 100 / per, Math.max(1, t * per)))]), highlight: [ratesList.indexOf(v.rate)] }, scheduleTable(list)],
        steps: [r === 0 ? { label: 'Payment', formula: 'P / n', calc: `${n(v.amount)} / ${count} = ${n(pay, 2)}` } : { label: 'Payment', formula: 'P r / (1 - (1 + r)^-n)', calc: `${n(v.amount)} × ${p(r, 4)} / (1 - ${n(1 + r, 6)}^-${count}) = ${n(pay, 2)}` }],
      };
    },
    formulas: [{ name: 'Installment', expr: 'EMI = P r (1 + r)ⁿ / ((1 + r)ⁿ - 1)' }],
    insights: ['A longer term always lowers the payment and always raises the total cost. Decide on the total first.', 'Compare loans by APR. A low rate with a 5% fee can cost more than a higher rate with none.'],
    assumptions: ['Fixed rate and equal payments at the end of each period.'],
  }),

  define({
    slug: 'mortgage-prepayment-psa',
    about: 'Projects the cash flows of a US mortgage pool under the PSA prepayment benchmark and prices the pass-through security at your yield.',
    inputs: { balance: money('Pool balance', 100_000_000, { min: 1 }), wac: pct('Borrower rate (WAC)', 6.5, { step: 0.125 }), fee: pct('Servicing and guarantee fee', 0.5, { max: 5, step: 0.05 }), term: int('Original term', 360, { min: 12, max: 480 }, 'months'), age: int('Loan age', 0, { min: 0, max: 470 }, 'months'), psa: int('PSA speed', 150, { min: 0, max: 1500 }), y: pct('Investor yield', 5.6, { step: 0.05, min: 0 }) },
    presets: [{ name: 'Rates fall: 400 PSA', values: { psa: 400 } }, { name: 'Rates rise: 75 PSA', values: { psa: 75 } }, { name: 'Seasoned pool', values: { age: 60 } }],
    compute: (v) => {
      if (v.age >= v.term) throw new InputError('Loan age must be below the term.', 'age');
      if (v.fee > v.wac) throw new InputError('The fee cannot exceed the borrower rate.', 'fee');
      const r = v.wac / 1200;
      const run = (psa: number) => {
        let balance = v.balance;
        const list: number[][] = [];
        for (let k = v.age + 1; k <= v.term && balance > 0.005; k++) {
          const cpr = Math.min(1, (Math.min(k, 30) * 0.002 * psa) / 100);
          const smm = 1 - (1 - cpr) ** (1 / 12);
          const interest = balance * r;
          const scheduled = Math.min(balance, payment(balance, r, v.term - k + 1) - interest);
          const prepaid = (balance - scheduled) * smm;
          const investor = (balance * (v.wac - v.fee)) / 1200;
          const close = balance - scheduled - prepaid;
          list.push([k - v.age, balance, investor, scheduled, prepaid, investor + scheduled + prepaid, Math.max(0, close), cpr]);
          balance = close;
        }
        const principal = list.reduce((t, x) => t + x[3] + x[4], 0);
        const wal = list.reduce((t, x) => t + (x[0] / 12) * (x[3] + x[4]), 0) / principal;
        const price = (y: number) => list.reduce((t, x) => t + x[5] / (1 + y / 12) ** x[0], 0) / v.balance;
        return { list, wal, price };
      };
      const base = run(v.psa);
      const y = v.y / 100;
      const px = base.price(y);
      const yearly = range(0, Math.ceil(base.list.length / 12) - 1).map((i) => { const slice = base.list.slice(i * 12, i * 12 + 12); return [i + 1, ...[2, 3, 4].map((c) => slice.reduce((t, x) => t + x[c], 0)), slice.at(-1)![6]]; });
      const speeds = [0, 50, 100, 150, 200, 300, 400, 600];
      return {
        headline: m('wal', 'Weighted average life', base.wal, 'years'),
        metrics: [m('px', 'Price per 100 of balance', px * 100, 'num2'), m('coupon', 'Pass-through coupon', (v.wac - v.fee) / 100, 'pct'), m('peak', 'Peak annual prepayment rate (CPR)', Math.max(...base.list.map((x) => x[7])), 'pct'), m('dur', 'Duration at a fixed speed', (base.price(y - 1e-4) - base.price(y + 1e-4)) / (2e-4 * px), 'num2', 'Ignores the change in speed when rates move'), m('int', 'Total interest to investors', base.list.reduce((t, x) => t + x[2], 0), 'money0'), m('pre', 'Principal returned early', base.list.reduce((t, x) => t + x[4], 0) / v.balance, 'pct'), m('scale', 'Payment at month one', payment(v.balance, r, v.term - v.age), 'money0')],
        charts: [{ type: 'bar', title: 'Cash flow to investors by year', x: { label: 'Year' }, y: { label: 'Cash flow', format: 'money0' }, categories: yearly.map((x) => String(x[0])), series: [{ name: 'Interest', values: yearly.map((x) => x[1]) }, { name: 'Scheduled principal', values: yearly.map((x) => x[2]) }, { name: 'Prepaid principal', values: yearly.map((x) => x[3]) }], stacked: true }, { type: 'line', title: 'Balance left at different speeds', x: { label: 'Years', format: 'num' }, y: { label: 'Balance', format: 'money0', zero: true }, series: [...new Set([0, 100, v.psa, 400])].slice(0, 4).map((s) => ({ name: `${s} PSA`, points: [[0, v.balance] as [number, number], ...run(s).list.map((x): [number, number] => [x[0] / 12, x[6]])] })) }],
        tables: [{ title: 'Average life and price by speed', columns: [{ label: 'PSA', format: 'int' }, { label: 'Average life', format: 'years' }, { label: 'Price per 100', format: 'num2' }], rows: speeds.map((s) => { const x = run(s); return [s, x.wal, x.price(y) * 100]; }) }, { title: 'Yearly cash flow', columns: [{ label: 'Year', format: 'int' }, { label: 'Interest', format: 'money0' }, { label: 'Scheduled', format: 'money0' }, { label: 'Prepaid', format: 'money0' }, { label: 'Closing balance', format: 'money0' }], rows: yearly }],
      };
    },
    formulas: [{ name: '100 PSA', expr: 'CPR = 0.2% × month, up to 6% from month 30' }, { name: 'Monthly rate', expr: 'SMM = 1 - (1 - CPR)^(1/12)' }],
    insights: ['Homeowners refinance when rates fall, so you get your money back when reinvesting is worst. That is negative convexity.', 'A pool priced above par wants slow speeds; one priced below par wants fast ones.'],
    assumptions: ['PSA is a benchmark, not a forecast: it ignores rates, home prices, and burnout.', 'No payment delay, which slightly overstates the price.'],
  }),

  define({
    slug: 'securitization-waterfall',
    about: 'Runs a loan pool through a three-tranche structure with an overcollateralization account, and shows how each tranche’s return responds to defaults.',
    inputs: { loans: int('Loans in the pool', 100, { min: 1, max: 1e6 }), face: money('Face value per loan', 1_000_000, { min: 1 }), coupon: pct('Loan rate', 9, { step: 0.25 }), t: int('Life of the deal', 5, { min: 1, max: 30 }, 'years'), dr: pct('Annual default rate', 3, { step: 0.25 }), rec: pct('Recovery rate', 40), senior: pct('Senior share', 80, { group: 'Tranches' }), sc: pct('Senior coupon', 6, { step: 0.25, group: 'Tranches' }), mezz: pct('Mezzanine share', 12, { group: 'Tranches' }), mc: pct('Mezzanine coupon', 9.5, { step: 0.25, group: 'Tranches' }), cap: money('Yearly amount diverted to the reserve', 1_500_000, { group: 'Reserve account' }), er: pct('Reserve interest rate', 4, { group: 'Reserve account' }) },
    presets: [{ name: 'Benign', values: { dr: 1 } }, { name: 'Stress', values: { dr: 8, rec: 35 } }, { name: '2008-style', values: { dr: 14, rec: 25 } }],
    compute: (v) => {
      if (atLeast(v.senior + v.mezz, 100)) throw new InputError('Senior and mezzanine must leave some equity.', 'mezz');
      const pool = v.loans * v.face;
      const [S, M] = [(pool * v.senior) / 100, (pool * v.mezz) / 100];
      const E = pool - S - M;
      const run = (dr: number) => {
        let [alive, reserve] = [pool, 0];
        let [owedS, owedM] = [0, 0];
        const [fs, fm, fe] = [[-S], [-M], [-E]];
        const list: number[][] = [];
        for (let t = 1; t <= v.t; t++) {
          const lost = (alive * dr) / 100;
          alive -= lost;
          const interest = (alive * v.coupon) / 100;
          const recovery = (lost * v.rec) / 100;
          reserve = reserve * (1 + v.er / 100) + recovery;
          const last = t === v.t;
          owedS += (S * v.sc) / 100 + (last ? S : 0);
          owedM += (M * v.mc) / 100 + (last ? M : 0);
          let cash = interest + (last ? alive + reserve : 0);
          if (last) reserve = 0;
          const pay = (owed: number) => { let paid = Math.min(cash, owed); cash -= paid; const draw = Math.min(reserve, owed - paid); reserve -= draw; paid += draw; return paid; };
          const ps = pay(owedS); owedS -= ps;
          const pm = pay(owedM); owedM -= pm;
          const hold = last ? 0 : Math.min(cash, v.cap);
          reserve += hold;
          const pe = cash - hold;
          fs.push(ps); fm.push(pm); fe.push(pe);
          list.push([t, alive, lost, interest, recovery, ps, pm, pe, reserve]);
        }
        return { list, fs, fm, fe, lossS: S ? owedS / S : 0, lossM: M ? owedM / M : 0 };
      };
      // Separate from `run`, because the break-even search needs no returns.
      const returns = ({ fs, fm, fe }: ReturnType<typeof run>) => { const [s, m, e] = [fs, fm, fe].map((f) => (f[0] === 0 ? null : f.slice(1).every((x) => x <= 0) ? -1 : irr(f))); return { s, m, e }; };
      const at = run(v.dr);
      const base = { ...at, ...returns(at) };
      const sweep = linspace(0, 20, 41).map((d) => ({ x: d / 100, ...returns(run(d)) }));
      const breaks = (key: 'lossS' | 'lossM') => { if (run(100)[key] < 1e-9) return null; let [lo, hi] = [0, 100]; for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (run(mid)[key] > 1e-9) hi = mid; else lo = mid; } return lo / 100; };
      return {
        headline: m('e', 'Equity IRR', base.e, 'pct', undefined, above(base.e ?? -1, 0.1) ? 'good' : above(base.e ?? -1, 0) ? 'warn' : 'bad'),
        metrics: [m('s', 'Senior IRR', base.s, 'pct'), m('m', 'Mezzanine IRR', base.m, 'pct'), m('bs', 'Default rate where senior is first not paid in full', breaks('lossS'), 'pct', 'A year, every year'), m('bm', 'Default rate where mezzanine is first not paid in full', breaks('lossM'), 'pct', 'A year, every year'), m('cum', 'Cumulative defaults', 1 - (1 - v.dr / 100) ** v.t, 'pct'), m('loss', 'Pool loss after recovery', (1 - (1 - v.dr / 100) ** v.t) * (1 - v.rec / 100), 'pct'), m('sub', 'Protection below senior', S ? 1 - v.senior / 100 : null, 'pct'), m('xs', 'Excess spread', (v.coupon - (v.sc * v.senior + v.mc * v.mezz) / 100) / 100, 'pct', 'Pool rate less weighted tranche coupons')],
        verdict: base.lossS > 1e-9 ? above(0, base.s ?? -1) ? { tone: 'bad', title: 'Senior noteholders lose money', text: 'Losses have gone through every junior tranche.' } : { tone: 'bad', title: 'Senior is impaired', text: 'Losses have gone through every junior tranche. Senior gets back at least what it put in, but less than it was promised.' } : base.lossM > 1e-9 ? { tone: 'bad', title: 'Mezzanine is impaired', text: 'Equity gets nothing at maturity, and mezzanine is not repaid in full.' } : { tone: 'good', title: 'Every rated tranche is paid in full', text: 'Equity and excess spread absorb any losses.' },
        charts: [{ type: 'line', title: 'Tranche returns against the default rate', x: { label: 'Annual default rate', format: 'pct' }, y: { label: 'IRR', format: 'pct', min: -0.5 }, series: [...(S ? [{ name: 'Senior', points: sweep.map((d): [number, number | null] => [d.x, d.s]) }] : []), ...(M ? [{ name: 'Mezzanine', points: sweep.map((d): [number, number] => [d.x, Math.max(-0.5, d.m ?? -0.5)]) }] : []), { name: 'Equity', points: sweep.map((d) => [d.x, Math.max(-0.5, d.e ?? -0.5)]) }], refs: [{ axis: 'x', value: v.dr / 100, label: 'Your case' }], note: 'Returns below -50% are drawn at -50%.' }, { type: 'bar', title: 'Cash to each tranche', x: { label: 'Year' }, y: { label: 'Cash', format: 'money0' }, categories: base.list.map((r) => String(r[0])), series: [{ name: 'Senior', values: base.list.map((r) => r[5]) }, { name: 'Mezzanine', values: base.list.map((r) => r[6]) }, { name: 'Equity', values: base.list.map((r) => r[7]) }], stacked: true }],
        tables: [{ title: 'Waterfall', columns: [{ label: 'Year', format: 'int' }, ...['Performing loans', 'Defaults', 'Interest', 'Recoveries', 'Senior', 'Mezzanine', 'Equity', 'Reserve'].map((label) => ({ label, format: 'money0' as const }))], rows: base.list }],
      };
    },
    formulas: [{ name: 'Priority', expr: 'Senior → Mezzanine → Reserve (up to the cap) → Equity' }],
    insights: ['Mezzanine is a bet on a narrow range: it earns its coupon until equity runs out, then loses fast. That cliff is what surprised investors in 2008.', 'Expected loss alone does not describe senior risk. If defaults arrive together, the senior tranche takes losses no average scenario shows.'],
    assumptions: ['Interest-only loans repaid at maturity, one default rate every year, and unpaid coupons owed without interest on interest.', 'Defaults hit before the year’s interest. Recoveries go to the reserve, which covers coupon shortfalls and is released at maturity.'],
  }),

  define({
    slug: 'hedge-fund-fees',
    about: 'Splits a fund’s return between manager and investor with a management fee, an incentive fee, a hard or soft hurdle, and a high-water mark.',
    inputs: { start: money('Fund value at start of year', 500_000_000, { min: 1 }), ret: pct('Gross return', 14, { min: -100, max: 1000 }), mgmt: pct('Management fee', 2, { max: 10, step: 0.25 }), base: choice('Charged on', 'start', { start: 'Opening value', end: 'Closing value' }), inc: pct('Incentive fee', 20), net: flag('Incentive fee is after the management fee', true), hurdle: pct('Hurdle rate', 5, { step: 0.5 }), kind: choice('Hurdle type', 'hard', { hard: 'Hard: fee only on the excess', soft: 'Soft: fee on all profit once cleared' }), hwm: money('High-water mark', 500_000_000) },
    presets: [{ name: 'Classic 2 and 20', values: { mgmt: 2, inc: 20, hurdle: 0 } }, { name: '1 and 30, over T-bills', values: { mgmt: 1, inc: 30, hurdle: 4.3 } }, { name: 'Recovering from a loss', values: { hwm: 560_000_000 } }],
    compute: (v) => {
      const run = (g: number) => {
        const end = v.start * (1 + g);
        const mgmt = Math.min(end, ((v.base === 'start' ? v.start : end) * v.mgmt) / 100);
        const value = v.net ? end - mgmt : end;
        const mark = Math.max(v.start, v.hwm);
        const gain = Math.max(0, value - mark);
        const need = (v.start * v.hurdle) / 100;
        const over = minus(value, v.start + need);
        const feeBase = over <= 0 ? 0 : v.kind === 'hard' ? Math.min(gain, over) : gain;
        const inc = (feeBase * v.inc) / 100;
        return { end, mgmt, inc, net: end - mgmt - inc, r: (end - mgmt - inc) / v.start - 1 };
      };
      const x = run(v.ret / 100);
      const gross = x.end - v.start;
      const fees = x.mgmt + x.inc;
      const long = (r: number, years: number) => (1 + r) ** years;
      return {
        headline: m('net', 'Net return to investors', x.r, 'pct'),
        metrics: [m('fees', 'Total fees', fees, 'money0'), m('mgmt', 'Management fee', x.mgmt, 'money0'), m('inc', 'Incentive fee', x.inc, 'money0'), m('drag', 'Return lost to fees', v.ret / 100 - x.r, 'pct'), m('share', 'Manager’s share of the profit', gross > 0 ? fees / gross : null, 'pct'), m('value', 'Investor value at year end', x.net, 'money0'), m('ten', 'Wealth kept after 10 such years', v.ret > -100 && x.r > -1 ? long(x.r, 10) / long(v.ret / 100, 10) : null, 'pct', 'Ignores the high-water mark after year one')],
        charts: [{ type: 'line', title: 'Net against gross return', x: { label: 'Gross return', format: 'pct' }, y: { label: 'Net return', format: 'pct' }, series: [{ name: 'Net to investors', points: linspace(-0.3, 0.5, 161).map((g) => [g, run(g).r]) }, { name: 'No fees', muted: true, points: [[-0.3, -0.3], [0.5, 0.5]] }], refs: [{ axis: 'x', value: v.ret / 100, label: 'Your case' }] }, { type: 'bridge', title: 'From gross to net profit', format: 'money0', steps: [{ label: 'Gross profit', value: gross, total: true }, { label: 'Management fee', value: -x.mgmt }, { label: 'Incentive fee', value: -x.inc }, { label: 'Net profit', value: gross - fees, total: true }] }],
      };
    },
    formulas: [{ name: 'Hard hurdle', expr: 'Fee = rate × max(0, Profit - Hurdle)' }, { name: 'Soft hurdle', expr: 'Fee = rate × Profit, if Profit > Hurdle' }],
    insights: ['An incentive fee is a call option on the fund, given to the manager. It is worth more when the fund takes more risk.', 'After a deep loss the high-water mark can leave a manager with no realistic prospect of a fee, which is why some close and start again.'],
    assumptions: ['One share class, one year, and fees taken at year end. The soft hurdle has no catch-up band.'],
  }),
];

