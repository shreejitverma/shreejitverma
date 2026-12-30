// Tools that depend on one country's rules. Figures are dated, sourced, and
// editable wherever the rule is a number that changes.

import { choice, flag, int, money, num, pct, years, date } from '../fields';
import { metric as m, n, p, range } from '../format';
import { addMonths, xirr, type DatedFlow } from '../math/finance';
import { InputError, define } from '../types';
import { above, atLeast, near } from './shared';
import { FILING, TAX_YEARS, US_TAX, US_TAX_SOURCES, gainsTax, investmentSurtax, ordinaryTax, payrollTax } from '../us-tax';

const lakh = 100_000;

// Resident payees, Income-tax Act 2025, tax year 2026-27. Rates: individual
// or HUF, company, anyone else. `excess`: tax applies only above the limit.
// `only`: the limit covers just these payees; anyone else is taxed from the
// first rupee.
interface TdsRule { label: string; old: string; rate: readonly [number, number, number]; limit: number; per: 'year' | 'month' | 'deal'; only?: { payee: 'person'; pan?: boolean; label: string }; single?: number; excess?: boolean; noPan?: number }
const TDS = {
  contractor: { label: 'Contractor payment', old: '194C', rate: [1, 2, 2], limit: 1 * lakh, single: 30_000, per: 'year' },
  professional: { label: 'Professional fees', old: '194J', rate: [10, 10, 10], limit: 50_000, per: 'year' },
  technical: { label: 'Technical services', old: '194J', rate: [2, 2, 2], limit: 50_000, per: 'year' },
  director: { label: 'Director fees (not salary)', old: '194J', rate: [10, 10, 10], limit: 0, per: 'year' },
  commission: { label: 'Commission or brokerage', old: '194H', rate: [2, 2, 2], limit: 20_000, per: 'year' },
  insurance: { label: 'Insurance commission', old: '194D', rate: [2, 10, 2], limit: 20_000, per: 'year' },
  building: { label: 'Rent: land, building, furniture', old: '194-I', rate: [10, 10, 10], limit: 50_000, per: 'month' },
  machinery: { label: 'Rent: plant and machinery', old: '194-I', rate: [2, 2, 2], limit: 50_000, per: 'month' },
  tenant: { label: 'Rent paid by an individual not under audit', old: '194-IB', rate: [2, 2, 2], limit: 50_000, per: 'month' },
  property: { label: 'Buying immovable property', old: '194-IA', rate: [1, 1, 1], limit: 50 * lakh, per: 'deal' },
  bank: { label: 'Bank or post office interest', old: '194A', rate: [10, 10, 10], limit: 50_000, per: 'year' },
  senior: { label: 'Bank interest, senior citizen', old: '194A', rate: [10, 10, 10], limit: 1 * lakh, per: 'year' },
  interest: { label: 'Other interest', old: '194A', rate: [10, 10, 10], limit: 10_000, per: 'year' },
  securities: { label: 'Interest on securities', old: '193', rate: [10, 10, 10], limit: 10_000, per: 'year', only: { payee: 'person', label: 'only individuals and HUFs' } },
  dividend: { label: 'Dividends', old: '194', rate: [10, 10, 10], limit: 10_000, per: 'year', only: { payee: 'person', label: 'only individuals, not HUFs' } },
  fund: { label: 'Mutual fund income', old: '194K', rate: [10, 10, 10], limit: 10_000, per: 'year' },
  goods: { label: 'Purchase of goods', old: '194Q', rate: [0.1, 0.1, 0.1], limit: 50 * lakh, per: 'year', excess: true, noPan: 5 },
  ecommerce: { label: 'E-commerce operator to seller', old: '194-O', rate: [0.1, 0.1, 0.1], limit: 5 * lakh, per: 'year', only: { payee: 'person', pan: true, label: 'only individuals and HUFs who gave a PAN' }, noPan: 5 },
  crypto: { label: 'Virtual digital assets', old: '194S', rate: [1, 1, 1], limit: 10_000, per: 'year' },
  partner: { label: 'Firm to partner', old: '194T', rate: [10, 10, 10], limit: 20_000, per: 'year' },
  lottery: { label: 'Lottery and puzzle winnings', old: '194B', rate: [30, 30, 30], limit: 10_000, per: 'deal' },
  gaming: { label: 'Online game winnings', old: '194BA', rate: [30, 30, 30], limit: 0, per: 'year' },
  horse: { label: 'Horse race winnings', old: '194BB', rate: [30, 30, 30], limit: 10_000, per: 'deal' },
  life: { label: 'Taxable life insurance payout', old: '194DA', rate: [2, 2, 2], limit: 1 * lakh, per: 'year' },
  cash: { label: 'Cash withdrawal', old: '194N', rate: [2, 2, 2], limit: 100 * lakh, per: 'year', excess: true },
  epf: { label: 'Early EPF withdrawal', old: '192A', rate: [10, 10, 10], limit: 50_000, per: 'deal' },
} as const satisfies Record<string, TdsRule>;
type TdsKind = keyof typeof TDS;

export const regional = [
  define({
    slug: 'us-401k',
    about: 'Projects a 401(k) with your employer’s match and the current IRS limits, and shows what leaving match on the table costs.',
    inputs: { year: choice('Limits for', '2027', TAX_YEARS), salary: money('Salary', 120_000, { min: 1 }), pctOwn: pct('You contribute', 10, { step: 1 }), match: pct('Employer matches', 50, { max: 300, help: 'Share of each dollar you put in.' }), upTo: pct('Up to this share of salary', 6, { step: 0.5 }), age: int('Age', 35, { min: 18, max: 75 }), retire: int('Retirement age', 65, { min: 19, max: 80 }), balance: money('Current balance', 85_000), raise: pct('Yearly raise', 3, { max: 50, step: 0.5 }), index: pct('Yearly growth in IRS limits', 2.5, { max: 20, step: 0.5 }), ret: pct('Return', 6.5, { min: -10, max: 50, step: 0.25 }), fee: pct('Plan fees', 0.4, { max: 5, step: 0.05 }) },
    presets: [{ name: 'Maximum contribution', values: { salary: 200_000, pctOwn: 13 } }, { name: 'Missing the match', values: { pctOwn: 3 } }],
    compute: (v) => {
      if (v.retire <= v.age) throw new InputError('Retirement age must be above your current age.', 'retire');
      const L = US_TAX[v.year];
      const net = (1 + v.ret / 100) * (1 - v.fee / 100) - 1;
      const run = (growth: number) => {
        let x = v.balance;
        let lost = 0; // the match not claimed, with its growth
        const first = { ideal: 0, missed: 0 };
        const list = [];
        for (let a = v.age; a < v.retire; a++) {
          const k = a - v.age;
          const up = (1 + v.index / 100) ** k;
          const pay = v.salary * (1 + v.raise / 100) ** k;
          const catchUp = a >= 60 && a <= 63 ? L.catchUp60 : a >= 50 ? L.catchUp50 : 0;
          const most = (L.deferral + catchUp) * up;
          const mine = Math.min((pay * v.pctOwn) / 100, most);
          const matched = (Math.min(pay, L.compensation * up) * v.upTo) / 100;
          const employer = (own: number) => Math.min((Math.min(own, matched) * v.match) / 100, Math.max(0, L.additions * up - Math.min(own, L.deferral * up)));
          const theirs = employer(mine);
          // Both sides share the additions limit, so beyond `full` each dollar
          // you add takes one away from a generous match.
          const full = (L.additions * up) / (1 + v.match / 100);
          const ideal = Math.min(matched, most, full < L.deferral * up ? full : Infinity);
          const best = employer(ideal);
          const missed = best - theirs < 0.5 ? 0 : best - theirs;
          if (k === 0) Object.assign(first, { ideal, missed });
          lost += lost * growth + missed * (1 + growth / 2);
          const gain = x * growth + ((mine + theirs) * growth) / 2;
          x += mine + theirs + gain;
          list.push([a + 1, pay, mine, theirs, gain, x]);
        }
        return { list, lost, ...first };
      };
      const { list, lost, ideal, missed } = run(net);
      const last = list.at(-1)![5];
      const [mine, theirs] = [list[0][2], list[0][3]];
      const need = n((100 * ideal) / v.salary);
      const offered = v.match > 0 && v.upTo > 0;
      const limit = L.deferral + (v.age >= 60 && v.age <= 63 ? L.catchUp60 : v.age >= 50 ? L.catchUp50 : 0);
      return {
        headline: m('bal', `Balance at ${v.retire}`, last, 'money0'),
        metrics: [m('mine', 'You put in this year', mine, 'money0', `Limit ${n(limit)}`), m('match', 'Employer adds this year', theirs, 'money0'), m('missed', 'Match you are missing a year', missed, 'money0', offered ? undefined : 'Your employer offers no match', missed > 0 ? 'bad' : offered ? 'good' : 'neutral'), m('cost', 'Cost of that by retirement', lost, 'money0', 'The match you miss every year, with its growth'), m('real', 'In today’s money at 2.5% inflation', last / 1.025 ** (v.retire - v.age), 'money0'), m('fees', 'Balance lost to fees', run(v.ret / 100).list.at(-1)![5] - last, 'money0'), m('inc', 'Yearly income at a 4% withdrawal', last * 0.04, 'money0')],
        verdict: missed > 0 ? mine < ideal ? { tone: 'bad', title: 'You are turning down part of your pay', text: `Raising your contribution to ${need}% earns an instant ${n(v.match)}% return on the extra money.` } : { tone: 'warn', title: 'Your own money is crowding out the match', text: `You and your employer share one yearly limit of ${n(L.additions)}. Lowering your contribution to ${need}% gets you the largest match it allows.` } : { tone: offered ? 'good' : 'neutral', title: offered ? 'You get the full match' : 'There is no match to claim', text: mine >= limit - 1 ? 'You are also at the IRS limit.' : `You could still add ${n(limit - mine, 0)} this year.` },
        charts: [{ type: 'bar', title: 'Where the balance comes from', x: { label: 'Age' }, y: { label: 'Balance', format: 'money0' }, categories: list.map((r) => String(r[0])), series: (() => { let [a, b] = [v.balance, 0]; const own: number[] = []; const emp: number[] = []; const grow: number[] = []; for (const r of list) { a += r[2]; b += r[3]; own.push(a); emp.push(b); grow.push(Math.max(0, r[5] - a - b)); } return [{ name: 'Your money', values: own }, { name: 'Employer match', values: emp }, { name: 'Growth', values: grow }]; })(), stacked: true }],
        tables: [{ title: 'Year by year', columns: [{ label: 'Age', format: 'int' }, { label: 'Salary', format: 'money0' }, { label: 'You', format: 'money0' }, { label: 'Employer', format: 'money0' }, { label: 'Growth', format: 'money0' }, { label: 'Balance', format: 'money0' }], rows: list }],
      };
    },
    formulas: [{ name: 'Match', expr: 'rate × min(your contribution, cap % × min(salary, IRS pay limit))' }],
    insights: ['Contribute at least enough for the full match before paying extra on almost any debt.', 'High earners who hit the limit early in the year can lose match if the employer pays it per paycheck. Ask about a true-up.'],
    assumptions: ['Contributions are spread through the year and earn half a year’s return. Limits grow at the rate you enter.', `The match counts pay only up to the IRS compensation limit: $${n(US_TAX[2026].compensation)} for 2026 and $${n(US_TAX[2027].compensation)} for 2027.`, 'Vesting schedules are ignored. From 2026, catch-up money for higher earners must go in as Roth.'],
    sources: [{ label: 'IRS, 401(k) limit increases to $25,500 for 2027', url: 'https://content.govdelivery.com/accounts/USIRS/bulletins/4328e49' }],
  }),

  define({
    slug: 'roth-vs-traditional',
    about: 'Compares Roth and traditional retirement saving on equal terms, investing the traditional tax saving, and finds the future tax rate where they tie.',
    inputs: { amount: money('Yearly contribution', US_TAX[2027].ira, { min: 1 }), now: pct('Marginal tax rate now', 24), later: pct('Tax rate on withdrawals', 18, { help: 'Your average rate on the withdrawals, often below your top bracket.' }), t: int('Years until withdrawal', 30, { min: 1, max: 70 }, 'years'), ret: pct('Return', 6.5, { min: -10, max: 50, step: 0.25 }), side: choice('Traditional tax saving is', 'invested', { invested: 'Invested in a taxable account', spent: 'Spent' }), drag: pct('Yearly tax drag on the taxable account', 0.4, { max: 10, step: 0.1 }), cg: pct('Capital gains tax', 15) },
    presets: [{ name: 'Early career', values: { now: 12, later: 22, t: 40 } }, { name: 'Peak earnings', values: { now: 35, later: 20, t: 15 } }],
    compute: (v) => {
      const g = v.ret / 100;
      const fv = (x: number, r: number) => range(1, v.t).reduce((t, k) => t + x * (1 + r) ** k, 0);
      const pot = fv(v.amount, g);
      const saving = (v.amount * v.now) / 100;
      const net = g - v.drag / 100;
      const sidePot = v.side === 'invested' ? fv(saving, net) : 0;
      const sideAfter = sidePot - Math.max(0, sidePot - saving * v.t) * (v.cg / 100);
      const traditional = (later: number) => pot * (1 - later) + sideAfter;
      const trad = traditional(v.later / 100);
      const tie = 1 - (pot - sideAfter) / pot;
      const roth = pot;
      const diff = roth - trad;
      const even = near(roth, trad);
      return {
        headline: m('diff', even ? 'Difference after tax' : diff > 0 ? 'Roth ends ahead by' : 'Traditional ends ahead by', Math.abs(diff), 'money0'),
        metrics: [m('roth', 'Roth, after tax', roth, 'money0'), m('trad', 'Traditional, after tax', trad, 'money0', v.side === 'invested' ? 'Includes the invested tax saving' : 'Tax saving was spent'), m('tie', 'Break-even future tax rate', tie, 'pct', 'Roth wins above this'), m('save', 'Tax saved now with traditional', saving, 'money0', 'Each year'), m('pct', 'Difference', trad ? diff / trad : null, 'pct')],
        verdict: even ? { tone: 'neutral', title: 'A tie', text: 'Both leave you the same amount after tax, so choose on other grounds.' } : { tone: 'neutral', title: diff > 0 ? 'Roth looks better' : 'Traditional looks better', text: v.side === 'spent' ? 'Spending the tax saving tilts this toward Roth: a Roth contribution of the same size simply saves more.' : `The break-even is ${p(tie)}. You expect ${p(v.later / 100)} in retirement.` },
        charts: [{ type: 'line', title: 'Final value against your future tax rate', x: { label: 'Tax rate on withdrawals', format: 'pct' }, y: { label: 'After-tax value', format: 'money0' }, series: [{ name: 'Traditional', points: range(0, 50).map((x) => [x / 100, traditional(x / 100)]) }, { name: 'Roth', points: range(0, 50).map((x) => [x / 100, roth]) }], refs: [{ axis: 'x', value: v.later / 100, label: 'Your estimate' }] }],
      };
    },
    formulas: [{ name: 'Roth', expr: 'C × FV' }, { name: 'Traditional', expr: 'C × FV × (1 - t_later) + invested tax saving' }],
    insights: ['With equal tax rates and equal after-tax cost the two are identical. The choice is a bet on your tax rate.', 'Holding both gives you a lever in retirement: you can fill low brackets from the traditional account and take the rest from the Roth.', 'A maxed-out Roth shelters more money than a maxed-out traditional account, since the limit is the same but the Roth is already taxed.'],
    assumptions: ['Contributions at the start of each year. Income limits on Roth IRAs and on IRA deductions are not checked.', 'Required minimum distributions, which apply to traditional accounts, are not modeled.'],
  }),

  define({
    slug: 'us-income-tax',
    about: 'Estimates US federal income tax, FICA, and take-home pay for 2026 or 2027, with long-term gains stacked on top the way the IRS does it.',
    inputs: { year: choice('Tax year', '2027', TAX_YEARS), filing: choice('Filing status', 'single', FILING), wages: money('Wages', 165_000), other: money('Interest, short-term gains, and other income', 2_000), gains: money('Long-term gains and qualified dividends', 8_000), pretax: money('Pre-tax 401(k) and similar', 15_000, { help: 'Reduces income tax but not FICA.' }), cafeteria: money('Pre-tax health premiums and HSA through payroll', 3_600, { help: 'Reduces both income tax and FICA.' }), itemized: money('Itemized deductions (0 = standard)', 0), credits: money('Tax credits', 0), state: pct('State and local tax, share of taxable income', 5.5, { max: 20, step: 0.25 }), periods: choice('Paychecks a year', '24', { 12: '12', 24: '24', 26: '26', 52: '52' }) },
    presets: [{ name: 'Married couple, one income', values: { filing: 'joint', wages: 210_000, credits: 4_400 } }, { name: 'Banking associate with bonus', values: { wages: 400_000, pretax: 25_500, state: 9 } }, { name: 'Retiree living on gains', values: { wages: 0, other: 12_000, gains: 48_000, pretax: 0, cafeteria: 0, state: 0 } }],
    compute: (v) => {
      const L = US_TAX[v.year];
      const fica = payrollTax(Math.max(0, v.wages - v.cafeteria), v.year, v.filing);
      const ordinary = Math.max(0, v.wages - v.pretax - v.cafeteria) + v.other;
      const deduction = Math.max(v.itemized, L.standard[v.filing]);
      const taxable = Math.max(0, ordinary + v.gains - deduction);
      const gains = Math.min(v.gains, taxable);
      const base = taxable - gains;
      const o = ordinaryTax(base, v.year, v.filing);
      const lt = gainsTax(base, gains, v.year, v.filing);
      const surtax = investmentSurtax(v.other + v.gains, ordinary + v.gains, v.filing);
      const income = Math.max(0, o.tax + lt + surtax - v.credits);
      const state = (taxable * v.state) / 100;
      const payroll = fica.socialSecurity + fica.medicare;
      const gross = v.wages + v.other + v.gains;
      const all = income + payroll + state;
      const home = gross - all - v.pretax - v.cafeteria;
      // Tax on 100 more of wages, so phase-ins and caps are included.
      const next = (() => { const w = v.wages + 100; const f = payrollTax(Math.max(0, w - v.cafeteria), v.year, v.filing); const b = Math.max(0, Math.max(0, w - v.pretax - v.cafeteria) + v.other + v.gains - deduction); const g = Math.min(v.gains, b); const i = ordinaryTax(b - g, v.year, v.filing).tax + gainsTax(b - g, g, v.year, v.filing) + investmentSurtax(v.other + v.gains, Math.max(0, w - v.pretax - v.cafeteria) + v.other + v.gains, v.filing); return (Math.max(0, i - v.credits) + f.socialSecurity + f.medicare + (b * v.state) / 100 - all) / 100; })();
      return {
        headline: m('home', 'Take-home a year', home, 'money0', 'After tax and pre-tax savings'),
        metrics: [m('check', 'Per paycheck, from wages', (home - v.gains - v.other) / Number(v.periods), 'money', 'Assumes gains and other income arrive separately'), m('fed', 'Federal income tax', income, 'money0'), m('fica', 'Social Security and Medicare', payroll, 'money0'), m('st', 'State and local', state, 'money0'), m('eff', 'Effective rate, all taxes', gross ? all / gross : null, 'pct'), m('feff', 'Effective federal income tax rate', gross ? income / gross : null, 'pct'), m('bracket', 'Top federal bracket', above(base, 0) ? o.marginal : 0, 'pct', above(base, 0) ? undefined : 'No ordinary income is taxed'), m('next', 'Tax on the next dollar of wages', next, 'pct', 'Federal, FICA, and state together')],
        charts: [{ type: 'split', title: 'Where the money goes', format: 'money0', parts: [{ label: 'Take-home', value: Math.max(0, home) }, { label: 'Federal tax', value: income }, { label: 'FICA', value: payroll }, { label: 'State', value: state }, { label: 'Pre-tax savings', value: v.pretax + v.cafeteria }] }, { type: 'bar', title: 'Federal tax by bracket', x: { label: 'Bracket' }, y: { label: 'Tax', format: 'money0' }, categories: o.slices.map((s) => p(s.rate, 0)), series: [{ name: 'Tax', values: o.slices.map((s) => s.tax) }] }],
        tables: [{ title: 'Brackets on ordinary income', columns: [{ label: 'Rate', format: 'pct' }, { label: 'From', format: 'money0' }, { label: 'To' }, { label: 'Tax in this bracket', format: 'money' }], rows: o.slices.map((s) => [s.rate, s.from, Number.isFinite(s.to) ? n(s.to) : 'and above', s.tax]) }, { title: 'Calculation', columns: [{ label: 'Item' }, { label: 'Amount', format: 'money0' }], rows: [['Total income', gross], ['Pre-tax contributions', -(v.pretax + v.cafeteria)], [v.itemized > L.standard[v.filing] ? 'Itemized deductions' : 'Standard deduction', -deduction], ['Taxable income', taxable], ['Tax on ordinary income', o.tax], ['Tax on long-term gains', lt], ['Net investment income tax', surtax], ['Credits', -v.credits], ['Federal income tax', income]] }],
      };
    },
    formulas: [{ name: 'Federal tax', expr: 'Σ bracket rate × income in bracket + gains tax + 3.8% surtax - credits' }, { name: 'FICA', expr: '6.2% up to the wage base + 1.45% + 0.9% above $200K or $250K' }],
    insights: ['Moving into a higher bracket never lowers your take-home pay. Only the income above the line is taxed at the new rate.', 'Long-term gains fill the space above your ordinary income, so a low-income year is the time to realize them at 0%.'],
    assumptions: ['An estimate, not tax advice. It leaves out the AMT, self-employment tax, credit phase-outs, and the temporary deductions for tips, overtime, seniors, and car loans.', 'State tax is a flat share of federal taxable income. Married couples are treated as having one set of wages for the Social Security cap.'],
    sources: US_TAX_SOURCES,
  }),

  define({
    slug: 'college-savings-529',
    about: 'Projects a US 529 plan against the future cost of college and compares it with the same money in a taxable account.',
    inputs: { age: int('Child’s age', 3, { min: 0, max: 17 }), start: int('College starts at', 18, { min: 14, max: 25 }), length: int('Years of college', 4, { min: 1, max: 8 }), cost: money('Yearly cost today', 32_000), infl: pct('College cost growth', 3.5, { max: 20, step: 0.25 }), balance: money('Saved so far', 8_000), monthly: money('Saved each month', 350), ret: pct('Return', 6, { min: -5, max: 30, step: 0.25 }), state: pct('State deduction value', 5, { max: 15, step: 0.5, help: 'Your state tax rate if it allows a deduction, else 0.' }), cap: money('State deduction limit a year', 10_000), tax: pct('Tax on gains in a taxable account', 18, { max: 50 }) },
    presets: [{ name: 'Private college', values: { cost: 68_000, monthly: 900 } }, { name: 'Starting late', values: { age: 13, monthly: 600 } }],
    compute: (v) => {
      if (v.start <= v.age) throw new InputError('College must start after the child’s current age.', 'start');
      const wait = v.start - v.age;
      const r = (1 + v.ret / 100) ** (1 / 12) - 1;
      const build = (monthly: number) => { let x = v.balance; const out = [x]; for (let y = 0; y < wait; y++) { for (let k = 0; k < 12; k++) x = x * (1 + r) + monthly; out.push(x); } return out; };
      const costs = range(0, v.length - 1).map((k) => v.cost * (1 + v.infl / 100) ** (wait + k));
      const need = costs.reduce((t, c, k) => t + c / (1 + v.ret / 100) ** k, 0);
      const pot = build(v.monthly);
      const have = pot.at(-1)!;
      const unit = build(1).at(-1)! - build(0).at(-1)!;
      const required = Math.max(0, (need - build(0).at(-1)!) / unit);
      const paid = v.balance + v.monthly * 12 * wait;
      const gain = Math.max(0, have - paid);
      const deduct = (Math.min(v.monthly * 12, v.cap) * v.state) / 100;
      let x = have;
      const spend = costs.map((c, k) => { const open = x; const use = Math.min(x, c); x = (x - use) * (1 + v.ret / 100); return [v.start + k, c, open, use, c - use]; });
      const gap = spend.reduce((t, s) => t + (s[4] as number), 0);
      return {
        headline: m('cover', 'Share of cost covered', need > 0 ? Math.min(1, have / need) : 1, 'pct', need > 0 ? undefined : 'No college cost entered', need <= 0 ? 'neutral' : atLeast(have, need) ? 'good' : atLeast(have, need * 0.6) ? 'warn' : 'bad'),
        metrics: [m('have', `Saved by age ${v.start}`, have, 'money0'), m('need', 'Needed by then', need, 'money0'), m('total', 'Total future cost', costs.reduce((a, b) => a + b, 0), 'money0'), m('month', 'Monthly saving to cover it all', required, 'money0'), m('gap', 'Shortfall during college', gap, 'money0'), m('fed', 'Tax avoided on growth', (gain * v.tax) / 100, 'money0', 'Against a taxable account'), m('state', 'State tax saved over the years', deduct * wait, 'money0')],
        charts: [{ type: 'line', title: 'Savings and what is needed', x: { label: 'Child’s age', format: 'int' }, y: { label: 'Balance', format: 'money0', zero: true }, series: [{ name: 'Your plan', points: pot.map((y, i) => [v.age + i, y]) }, { name: 'To cover it all', points: build(required).map((y, i) => [v.age + i, y]) }] }],
        tables: [{ title: 'College years', columns: [{ label: 'Age', format: 'int' }, { label: 'Cost', format: 'money0' }, { label: 'Balance', format: 'money0' }, { label: 'Paid from the plan', format: 'money0' }, { label: 'Shortfall', format: 'money0' }], rows: spend }],
      };
    },
    formulas: [{ name: 'Needed', expr: 'Σ costₖ / (1 + r)ᵏ at the start of college' }],
    insights: ['You do not have to fund all of it. Many planners aim for a third from savings, a third from income, and a third from aid and loans.', 'Leftover money can move to a sibling, and up to $35,000 over a lifetime can roll into the child’s Roth IRA once the account is 15 years old.'],
    assumptions: ['Withdrawals pay for qualified expenses, so growth is free of federal tax. Otherwise gains are taxed with a 10% penalty.', 'One return throughout. Most plans shift to bonds as college approaches.'],
  }),

  define({
    slug: 'sukanya-samriddhi-yojana',
    about: 'Projects an Indian Sukanya Samriddhi account for a girl child: 15 years of deposits, tax-free growth, and maturity 21 years after opening.',
    inputs: { deposit: money('Deposit each year', 1 * lakh, { min: 250, max: 1.5 * lakh, step: 5000 }), rate: pct('Interest rate', 8.2, { max: 20, step: 0.1, help: '8.2% through December 2026. The government resets it every quarter.' }), age: int('Girl’s age at opening', 4, { min: 0, max: 9, help: 'The account must be opened before she turns ten.' }), year: int('Year opened', 2027, { min: 2015, max: 2060 }), half: flag('Withdraw 50% at age 18 for education', false), inflation: pct('Inflation', 5, { max: 30, step: 0.5 }) },
    presets: [{ name: 'Maximum deposit', values: { deposit: 1.5 * lakh } }],
    compute: (v) => {
      let x = 0;
      let taken = 0;
      const list = range(1, 21).map((k) => {
        const open = x;
        const put = k <= 15 ? v.deposit : 0;
        const out = v.half && v.age + k - 1 === 18 ? open / 2 : 0;
        const interest = ((open + put - out) * v.rate) / 100;
        x = open + put - out + interest;
        taken += out;
        return [v.year + k - 1, v.age + k - 1, open, put, out, interest, x];
      });
      const paid = v.deposit * 15;
      const flows: DatedFlow[] = [...list.map((r) => ({ date: `${r[0]}-01-01`, amount: (r[4] as number) - (r[3] as number) })), { date: `${v.year + 21}-01-01`, amount: x }];
      return {
        headline: m('mat', `Maturity value in ${v.year + 21}`, x, 'money0'),
        metrics: [m('paid', 'Total deposited', paid, 'money0'), m('int', 'Interest earned', x + taken - paid, 'money0', 'Tax-free'), m('mult', 'Multiple of deposits', (x + taken) / paid, 'x'), ...(taken ? [m('taken', 'Withdrawn at 18', taken, 'money0')] : []), m('real', 'Maturity in today’s money', x / (1 + v.inflation / 100) ** 21, 'money0'), m('irr', 'Annual return', xirr(flows), 'pct'), m('age', 'Her age at maturity', v.age + 21, 'int')],
        charts: [{ type: 'line', title: 'Account balance', x: { label: 'Year', format: 'year' }, y: { label: 'Balance', format: 'money0', zero: true }, series: [{ name: 'Balance', points: list.map((r) => [r[0], r[6]]) }, { name: 'Total deposited', points: list.map((r, i) => [r[0], v.deposit * Math.min(15, i + 1)]) }] }],
        tables: [{ title: 'Year by year', columns: [{ label: 'Year', format: 'year' }, { label: 'Age', format: 'int' }, { label: 'Opening', format: 'money0' }, { label: 'Deposit', format: 'money0' }, { label: 'Withdrawn', format: 'money0' }, { label: 'Interest', format: 'money0' }, { label: 'Closing', format: 'money0' }], rows: list }],
      };
    },
    formulas: [{ name: 'Yearly', expr: 'Closing = (Opening + Deposit) × (1 + r)' }],
    insights: ['Deposit before the 5th of April each year. Interest is worked out on the lowest balance between the 5th and the end of the month.', 'It pays more than PPF with the same tax treatment, but the money is tied to one child and one purpose.'],
    assumptions: ['Deposits at the start of each year and one rate throughout. The real rate changes quarterly.', 'Deposits qualify for the ₹1.5 lakh deduction (section 123, formerly 80C) only under the old tax regime.'],
    sources: [{ label: 'Sukanya Samriddhi Account rules and rate history', url: 'https://en.wikipedia.org/wiki/Sukanya_Samriddhi_Account' }],
  }),

  define({
    slug: 'employees-provident-fund',
    about: 'Projects an Indian EPF balance to retirement, splitting the employer’s share between EPF and the pension scheme under the ₹25,000 wage ceiling in force since September 2026.',
    inputs: { wage: money('Monthly basic + DA', 60_000, { min: 1 }), own: pct('Your contribution', 12, { min: 0 }), er: pct('Employer contribution', 12), eps: flag('Employer share funds the pension scheme (EPS)', true, { help: 'Leave on if you joined while your basic wage was within the ceiling, or before September 2014. If you first join on a higher wage you are not a member: turn it off, and the whole employer share goes to EPF.' }), ceiling: money('EPS wage ceiling', 25_000), raise: pct('Yearly raise', 7, { max: 50, step: 0.5 }), rate: pct('EPF interest rate', 8.25, { max: 20, step: 0.05, help: '8.25% was declared for 2025-26.' }), age: int('Age', 27, { min: 18, max: 57 }), retire: int('Retirement age', 58, { min: 19, max: 60 }), balance: money('Current balance', 2 * lakh), inflation: pct('Inflation', 5, { max: 30, step: 0.5 }) },
    presets: [{ name: 'Extra voluntary saving (VPF)', values: { own: 20 } }],
    compute: (v) => {
      if (v.retire <= v.age) throw new InputError('Retirement age must be above your current age.', 'retire');
      let [x, mine, theirs, pension, interest] = [v.balance, 0, 0, 0, 0];
      const r = v.rate / 1200;
      const list = range(v.age, v.retire - 1).map((a, k) => {
        const wage = v.wage * (1 + v.raise / 100) ** k;
        const own = (wage * v.own) / 100;
        const toEps = v.eps && a < 58 ? Math.min((wage * v.er) / 100, Math.min(wage, v.ceiling) * 0.0833) : 0;
        const er = (wage * v.er) / 100 - toEps;
        // Monthly running balance, credited once a year.
        let [balance, credit] = [x, 0];
        for (let q = 0; q < 12; q++) { credit += balance * r; balance += own + er; }
        x = balance + credit;
        mine += own * 12; theirs += er * 12; pension += toEps * 12; interest += credit;
        return [a + 1, wage, own * 12, er * 12, toEps * 12, credit, x];
      });
      const span = v.retire - v.age;
      const taxed = Math.max(0, (v.wage * v.own * 12) / 100 - 2.5 * lakh);
      return {
        headline: m('bal', `EPF balance at ${v.retire}`, x, 'money0'),
        metrics: [m('real', 'In today’s money', x / (1 + v.inflation / 100) ** span, 'money0'), m('mine', 'Your contributions', mine, 'money0'), m('er', 'Employer to EPF', theirs, 'money0'), m('eps', 'Employer to pension (EPS)', pension, 'money0', v.eps ? 'Pays a pension, not a lump sum' : 'You are not a member'), m('int', 'Interest', interest, 'money0'), m('month', 'Going into EPF each month now', (list[0][2] + list[0][3]) / 12, 'money0')],
        charts: [{ type: 'line', title: 'Balance by age', x: { label: 'Age', format: 'int' }, y: { label: 'Balance', format: 'money0', zero: true }, series: [{ name: 'EPF balance', points: [[v.age, v.balance], ...list.map((q): [number, number] => [q[0], q[6]])] }] }],
        tables: [{ title: 'Year by year', columns: [{ label: 'Age', format: 'int' }, { label: 'Monthly wage', format: 'money0' }, { label: 'You', format: 'money0' }, { label: 'Employer to EPF', format: 'money0' }, { label: 'To EPS', format: 'money0' }, { label: 'Interest', format: 'money0' }, { label: 'Balance', format: 'money0' }], rows: list }],
        warnings: taxed > 0 ? ['Your own contribution is above ₹2.5 lakh a year. Interest on the part above that is taxable.'] : [],
      };
    },
    formulas: [{ name: 'EPS share', expr: '8.33% × min(wage, ceiling)' }, { name: 'Employer to EPF', expr: 'Employer share - EPS share' }],
    insights: ['Calculators that put the whole employer 12% into EPF overstate the balance of a pension scheme member. They are right for someone who first joins on a basic wage above the ceiling, who gets a larger balance and no pension.', 'Transfer the account when you change jobs. Withdrawing resets decades of compounding.'],
    assumptions: ['One interest rate throughout. Interest accrues monthly and is credited yearly.', 'Pension scheme contributions stop at 58. From then on the whole employer share goes to EPF.', 'The higher ceiling took effect on 17 September 2026; earlier service used ₹15,000.'],
    sources: [{ label: 'EPF wage ceiling raised to ₹25,000', url: 'https://www.caclubindia.com/articles/epf-wage-ceiling-increased-to-rs-25000-from-rs-15000-new-rules-from-17th-september-2026-56352.asp' }, { label: 'PIB: Central Board of Trustees recommends 8.25% for 2025-26', url: 'https://www.pib.gov.in/PressReleasePage.aspx?PRID=2234502&reg=48&lang=2' }],
  }),

  define({
    slug: 'elss-tax-saver',
    about: 'Projects an Indian equity-linked savings scheme with its 3-year lock-in, the tax saved going in, and the tax due coming out.',
    inputs: { mode: choice('Invest', 'monthly', { monthly: 'Every month (SIP)', yearly: 'Every year', once: 'Once' }), amount: money('Amount each time', 12_500, { min: 500 }), start: date('First investment', '2027-01-05'), t: years('Years', 15, { min: 3, max: 50, integer: true }), ret: pct('Expected return', 11, { min: -20, max: 50, step: 0.5 }), regime: choice('Tax regime', 'old', { old: 'Old (deduction allowed)', new: 'New (no deduction)' }), slab: pct('Tax slab', 30, { max: 45, when: (v) => v.regime === 'old' }), used: money('Section 123 limit already used', 0, { max: 1.5 * lakh, when: (v) => v.regime === 'old' }), cg: pct('Long-term gains tax', 12.5, { step: 0.5, help: 'Before the 4% cess, which is added.' }), free: money('Yearly tax-free gain', 1.25 * lakh) },
    presets: [{ name: 'One-time ₹1.5 lakh', values: { mode: 'once', amount: 1.5 * lakh } }, { name: 'New regime', values: { regime: 'new' } }],
    compute: (v) => {
      const gap = v.mode === 'monthly' ? 1 : v.mode === 'yearly' ? 12 : 0;
      const months = Math.round(v.t * 12);
      const count = v.mode === 'once' ? 1 : v.mode === 'monthly' ? months : Math.round(v.t);
      const g = (1 + v.ret / 100) ** (1 / 12);
      const value = (at: number) => range(0, count - 1).reduce((t, k) => (k * gap < at || (at === 0 && k === 0) ? t + v.amount * g ** (at - k * gap) : t), 0);
      const final = value(months);
      const paid = v.amount * count;
      const tax = (Math.max(0, final - paid - v.free) * v.cg * 1.04) / 100;
      const yearly = v.mode === 'monthly' ? v.amount * 12 : v.amount;
      const room = Math.max(0, 1.5 * lakh - v.used);
      const saved = v.regime === 'old' ? (Math.min(yearly, room) * v.slab * 1.04) / 100 : 0;
      const years = v.mode === 'once' ? 1 : Math.round(v.t);
      const end = addMonths(v.start, months);
      const flows: DatedFlow[] = [...range(0, count - 1).map((k) => ({ date: addMonths(v.start, k * gap), amount: -v.amount })), ...(saved ? range(0, years - 1).map((k) => ({ date: addMonths(v.start, k * 12 + 11), amount: saved })) : []), { date: end, amount: final - tax }].sort((a, b) => a.date.localeCompare(b.date));
      const last = addMonths(v.start, (count - 1) * gap);
      return {
        headline: m('net', 'Value after tax', final - tax, 'money0'),
        metrics: [m('final', 'Value before tax', final, 'money0'), m('paid', 'Total invested', paid, 'money0'), m('tax', 'Tax on the gain', tax, 'money0', 'If sold all at once, with 4% cess'), m('saved', v.mode === 'once' ? 'Tax saved in the first year' : 'Tax saved each year', saved, 'money0', 'With 4% cess'), m('all', 'Tax saved in total', saved * years, 'money0'), m('irr', 'Return including the tax saving', xirr(flows), 'pct'), m('first', 'First units unlock', addMonths(v.start, 36), 'num'), m('last', 'Last units unlock', addMonths(last, 36), 'num')],
        ...(v.regime === 'new' ? { verdict: { tone: 'warn' as const, title: 'No deduction in the new regime', text: 'Without it, a plain index fund does the same job with no lock-in.' } } : {}),
        charts: [{ type: 'line', title: 'Invested against value', x: { label: 'Years', format: 'num' }, y: { label: 'Amount', format: 'money0', zero: true }, series: [{ name: 'Value', points: range(0, Math.round(v.t)).map((y) => [y, value(y * 12)]) }, { name: 'Invested', points: range(0, Math.round(v.t)).map((y) => [y, v.amount * Math.min(count, v.mode === 'once' ? 1 : v.mode === 'monthly' ? Math.max(1, y * 12) : Math.max(1, y))]) }] }],
        warnings: v.regime === 'old' && above(yearly, room) ? [`Only ${n(room)} a year qualifies for the deduction.`] : [],
      };
    },
    formulas: [{ name: 'Tax saved', expr: 'min(invested, ₹1.5 lakh) × slab × 1.04' }],
    insights: ['In a monthly plan every installment has its own 3-year lock. Money invested in year three unlocks in year six.', 'You can sell enough each year to use the tax-free allowance and reinvest, which lowers the final bill.'],
    assumptions: ['A steady return. Equity funds do not deliver one, so treat this as a midpoint.', 'The final value, tax, and return count every unit as sold on the last day. In a monthly or yearly plan, units from the last three years would still be locked then.', 'Section 123 of the Income-tax Act 2025 replaced section 80C from April 2026 with the same ₹1.5 lakh limit.'],
    sources: [{ label: 'Income Tax Department: section 123', url: 'https://www.incometaxindia.gov.in/w/section-123-92' }],
  }),

  define({
    slug: 'tds-india',
    about: 'Checks whether Indian tax must be deducted at source on a payment to a resident, and how much, under section 393 of the Income-tax Act 2025.',
    inputs: { kind: choice('Payment', 'professional', Object.fromEntries(Object.entries(TDS).map(([k, x]) => [k, x.label])) as Record<TdsKind, string>), amount: money('This payment, before GST', 80_000), earlier: money('Paid earlier this year', 0, { help: 'To the same person for the same purpose.' }), payee: choice('Paid to', 'person', { person: 'Individual or HUF', company: 'Company', other: 'Firm, LLP, or other' }), pan: flag('PAN given', true), override: num('Use this rate instead, % (0 = standard)', 0, { min: 0, max: 100, step: 0.1, help: 'For a lower-deduction certificate or a rate that has changed.' }) },
    presets: [{ name: 'Small contractor bill', values: { kind: 'contractor', amount: 28_000, earlier: 60_000 } }, { name: 'Office rent', values: { kind: 'building', amount: 1.2 * lakh } }, { name: 'Flat purchase', values: { kind: 'property', amount: 85 * lakh } }],
    compute: (v) => {
      const rule: TdsRule = TDS[v.kind];
      const covered = !rule.only || (v.payee === rule.only.payee && (v.pan || !rule.only.pan));
      const limit = covered ? rule.limit : 0;
      const total = rule.per === 'year' ? v.earlier + v.amount : v.amount;
      const before = rule.per === 'year' ? v.earlier : 0;
      const crossed = v.kind === 'property' ? total >= limit : total > limit;
      const due = crossed || (rule.single !== undefined && v.amount > rule.single);
      const wasDue = before > limit;
      const standard = rule.rate[{ person: 0, company: 1, other: 2 }[v.payee]];
      const chosen = v.override > 0 ? v.override : standard;
      const rate = v.pan ? chosen : Math.max(chosen, rule.noPan ?? 20);
      // Once the yearly limit is crossed, earlier untaxed payments are caught
      // too, unless the rule taxes only the excess.
      const base = !due ? 0 : rule.excess ? Math.min(v.amount, total - limit) : crossed && !wasDue ? total : v.amount;
      const tax = Math.round((base * rate) / 100);
      // One total for earlier payments cannot show which bills were over the
      // single-payment limit, and so taxed already.
      const unsure = rule.single !== undefined && base > v.amount && v.earlier > rule.single;
      const per = { year: 'a year', month: 'a month', deal: 'per payment' }[rule.per];
      return {
        headline: m('tds', 'Tax to deduct', tax, 'money0'),
        metrics: [m('net', 'Pay the recipient', v.amount - tax, 'money0'), m('rate', 'Rate', due ? rate / 100 : 0, 'pct', due && !v.pan && rate > chosen ? 'Higher rate because no PAN was given' : undefined), m('base', 'Amount taxed', base, 'money0'), m('limit', 'Limit', limit === 0 ? 'None' : limit, 'money0', covered ? per + (rule.single ? `, or ${n(rule.single)} in one payment` : '') + (rule.only ? `, ${rule.only.label}` : '') : `The limit covers ${rule.only?.label}`), m('left', 'Room before the limit', Math.max(0, limit - total), 'money0'), m('sec', 'Section', v.kind === 'epf' ? '392(7)' : '393', 'num', `Section ${rule.old} in the 1961 Act`)],
        verdict: due && tax === 0 ? { tone: 'neutral', title: 'Nothing to deduct', text: `${limit > 0 ? 'The limit has been passed' : 'There is no limit'}, but the tax on this payment rounds to zero.` } : due ? { tone: 'warn', title: 'Deduct tax', text: unsure ? 'This payment crosses the yearly limit, so earlier payments that were not taxed yet are taxed now as well. The amount shown assumes that none of them was.' : base > v.amount ? 'This payment crosses the yearly limit, so tax on the earlier payments is due now as well.' : 'Deposit it by the 7th of next month (30 April for March).' } : { tone: 'good', title: 'No deduction', text: 'The payment is within the limit.' },
        tables: [{ title: 'Rates and limits for residents, 2026-27', columns: [{ label: 'Payment' }, { label: 'Old section' }, { label: 'Individual' }, { label: 'Company' }, { label: 'Limit' }], rows: Object.values<TdsRule>(TDS).map((x) => [x.label, x.old, `${x.rate[0]}%`, `${x.rate[1]}%`, x.limit === 0 ? 'None' : `${new Intl.NumberFormat('en-IN').format(x.limit)} ${{ year: 'a year', month: 'a month', deal: 'per payment' }[x.per]}${x.only ? `, ${x.only.label}` : ''}`]), highlight: [Object.keys(TDS).indexOf(v.kind)] }],
        warnings: [...(unsure ? [`Subtract any tax you already deducted on an earlier bill above ${n(rule.single!)}: a bill over that limit is taxed when it is paid.`] : []), ...(tax > v.amount ? ['The tax due is larger than this payment because of earlier payments. Recover the rest from the recipient.'] : [])],
      };
    },
    formulas: [{ name: 'Deduction', expr: 'Rate × (amount, or total for the year once the limit is crossed)' }],
    insights: ['The Income-tax Act 2025 folded about 40 separate sections into section 393 from April 2026. Most rates and limits carried over, but forms and codes changed.', 'Deduct on the amount before GST when the invoice shows GST separately.'],
    assumptions: ['Resident recipients only. Payments to non-residents follow other rates and treaties.', 'Rates were compiled in December 2026 from published charts, which disagree on a few rows. Check the official table before filing, and use the override if a rate differs.', 'The dividend limit is for individual shareholders. A HUF does not get it, so tax on dividends to a HUF is due from the first rupee, even though this tool groups HUFs with individuals.'],
    sources: [{ label: 'Income Tax Department: section 393', url: 'https://www.incometaxindia.gov.in/w/section-393-6' }],
  }),
];
