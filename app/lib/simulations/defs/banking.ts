import { choice, flag, int, money, mult, num, pct, rows, shares } from '../fields';
import { linspace, metric as m, n, p, range } from '../format';
import { converges, findRoots } from '../math/finance';
import { quantileSorted } from '../math/stats';
import { InputError, define, type Table } from '../types';
import { above, atLeast, minus, near } from './shared';

const around = (center: number, step: number) => [-2, -1, 0, 1, 2].map((i) => center + i * step);

export const banking = [
  define({
    slug: 'wacc',
    about: 'Builds a cost of capital the way a valuation team does: unlever peer betas, relever at the target capital structure, and add the pieces. Shows how WACC moves with leverage.',
    inputs: {
      peers: rows('Peer companies', { name: { label: 'Peer', type: 'text' }, beta: { label: 'Levered beta', type: 'number', min: -5, max: 10 }, de: { label: 'Debt / equity %', type: 'number', min: 0, max: 2000 }, tax: { label: 'Tax %', type: 'number', min: 0, max: 60 } }, [{ name: 'Peer A', beta: 1.18, de: 35, tax: 24 }, { name: 'Peer B', beta: 1.02, de: 18, tax: 25 }, { name: 'Peer C', beta: 1.34, de: 62, tax: 23 }, { name: 'Peer D', beta: 1.1, de: 28, tax: 26 }], { maxRows: 12 }),
      stat: choice('Peer beta to use', 'median', { median: 'Median', mean: 'Average' }), leverage: pct('Target debt / total capital', 25, { max: 95 }), tax: pct('Marginal tax rate', 25, { help: 'US federal 21% plus state, net of the federal deduction.' }),
      rf: pct('Risk-free rate', 4.3, { min: -5, step: 0.05, help: 'Usually the 10- or 20-year Treasury yield.' }), erp: pct('Equity risk premium', 5, { step: 0.1 }), size: pct('Size and specific premium', 0.8, { min: -10, step: 0.1 }), kd: pct('Pre-tax cost of debt', 6, { step: 0.05 }), blume: flag('Adjust beta toward 1 (Blume)', false),
    },
    presets: [{ name: 'All-equity target', values: { leverage: 0 } }, { name: 'Leveraged target', values: { leverage: 55, kd: 8.5 } }],
    compute: (v) => {
      const unlevered = v.peers.map((q) => q.beta / (1 + (1 - q.tax / 100) * (q.de / 100)));
      const asset = v.stat === 'median' ? quantileSorted([...unlevered].sort((a, b) => a - b), 0.5) : unlevered.reduce((a, b) => a + b, 0) / unlevered.length;
      const t = v.tax / 100;
      const at = (w: number, spread = 0) => { let beta = asset * (1 + ((1 - t) * w) / (1 - w)); if (v.blume) beta = 0.67 * beta + 0.33; const ke = (v.rf + beta * v.erp + v.size) / 100; const kd = v.kd / 100 + spread; return { beta, ke, kd, wacc: (1 - w) * ke + w * kd * (1 - t) }; };
      const w = v.leverage / 100;
      const now = at(w);
      // Debt gets dearer with leverage: a stylized curve through the entered
      // cost of debt at the target.
      const extra = (x: number) => 0.12 * (Math.max(0, x - 0.3) ** 2 - Math.max(0, w - 0.3) ** 2);
      const grid = linspace(0, 0.8, 41);
      return {
        headline: m('wacc', 'WACC', now.wacc, 'pct'),
        metrics: [m('ke', 'Cost of equity', now.ke, 'pct'), m('kd', 'After-tax cost of debt', now.kd * (1 - t), 'pct'), m('beta', 'Relevered beta', now.beta, 'num2'), m('asset', `${v.stat === 'median' ? 'Median' : 'Average'} unlevered beta`, asset, 'num2'), m('capm', 'CAPM return before premiums', (v.rf + now.beta * v.erp) / 100, 'pct')],
        charts: [{ type: 'bridge', title: 'Building the cost of capital', format: 'pct', steps: [{ label: 'Risk-free', value: v.rf / 100 }, { label: 'Beta × premium', value: (now.beta * v.erp) / 100 }, { label: 'Size premium', value: v.size / 100 }, { label: 'Cost of equity', value: now.ke, total: true }, { label: 'Effect of debt', value: now.wacc - now.ke }, { label: 'WACC', value: now.wacc, total: true }] }, { type: 'line', title: 'Cost of capital against leverage', x: { label: 'Debt / total capital', format: 'pct' }, y: { label: 'Rate', format: 'pct', zero: true }, series: [{ name: 'Cost of equity', points: grid.map((x) => [x, at(x, extra(x)).ke]) }, { name: 'WACC', points: grid.map((x) => [x, at(x, extra(x)).wacc]) }, { name: 'After-tax debt', points: grid.map((x) => [x, at(x, extra(x)).kd * (1 - t)]) }], refs: [{ axis: 'x', value: w, label: 'Target' }], note: 'The cost of debt rises past 30% leverage on a stylized curve. Replace it with quotes at each leverage level for a real decision.' }],
        tables: [{ title: 'Peer betas', columns: [{ label: 'Peer' }, { label: 'Levered', format: 'num2' }, { label: 'Debt / equity', format: 'pct' }, { label: 'Unlevered', format: 'num2' }], rows: v.peers.map((q, i) => [q.name, q.beta, q.de / 100, unlevered[i]]) }, { title: 'WACC by equity risk premium and beta', columns: [{ label: 'Beta', format: 'num2' }, ...around(v.erp, 0.5).map((e) => ({ label: `${n(e, 2)}%`, format: 'pct' as const }))], rows: around(now.beta, 0.1).map((b) => [b, ...around(v.erp, 0.5).map((e) => (1 - w) * ((v.rf + b * e + v.size) / 100) + w * now.kd * (1 - t))]), highlight: [2], heat: true }],
      };
    },
    formulas: [{ name: 'Unlever', expr: 'β_U = β_L / [1 + (1 - t) D/E]' }, { name: 'Relever', expr: 'β_L = β_U [1 + (1 - t) D/E]' }, { name: 'WACC', expr: 'E/V × k_E + D/V × k_D (1 - t)' }],
    insights: ['Use market values and the target mix, not book values and today’s mix.', 'Match the risk-free rate’s maturity to the cash flows. Pairing a 3-month bill with a perpetuity understates the rate.', 'A one-point error in WACC moves a typical DCF by 15% to 25%, so show the range, not a point.'],
    assumptions: ['Hamada’s formula: debt has zero beta and the debt level is fixed.', 'The equity risk premium is a judgment. Published US estimates run from about 4% to 6%.'],
  }),

  define({
    slug: 'dcf-valuation',
    about: 'An unlevered discounted cash flow model: operating forecast, mid-year discounting, terminal value by growth or exit multiple, the bridge to a share price, and what the market price implies.',
    inputs: {
      revenue: money('Last twelve months revenue', 2_400, { group: 'Operations', min: 0.01 }), g1: pct('Year 1 growth', 12, { min: -50, group: 'Operations' }), gN: pct('Final year growth', 5, { min: -50, group: 'Operations' }), m1: pct('Year 1 EBITDA margin', 24, { min: -100, group: 'Operations' }), mN: pct('Final year EBITDA margin', 28, { min: -100, group: 'Operations' }), n: int('Forecast years', 7, { min: 3, max: 15, group: 'Operations' }, 'years'),
      da: pct('D&A, share of revenue', 4, { group: 'Cash items', step: 0.25 }), capex: pct('Capex, share of revenue', 5, { group: 'Cash items', step: 0.25 }), nwc: pct('Working capital, share of added revenue', 10, { min: -100, group: 'Cash items' }), tax: pct('Cash tax rate', 25, { group: 'Cash items' }), sbc: pct('Stock compensation, share of revenue', 2, { group: 'Cash items', step: 0.25, help: 'Treated as a real cost: it is deducted, not added back.' }),
      wacc: pct('WACC', 9, { min: 0.5, group: 'Valuation', step: 0.25 }), mid: flag('Mid-year discounting', true, { group: 'Valuation' }), tv: choice('Terminal value', 'growth', { growth: 'Perpetual growth', multiple: 'Exit multiple' }, { group: 'Valuation' }), g: pct('Perpetual growth', 2.5, { min: -10, max: 20, step: 0.25, group: 'Valuation', when: (v) => v.tv === 'growth' }), exit: mult('Exit EV / EBITDA', 11, { group: 'Valuation', step: 0.5, when: (v) => v.tv === 'multiple' }),
      debt: money('Net debt and other claims', 1_100, { min: -1e12, group: 'Bridge to equity', help: 'Debt, leases, preferred stock, minorities, and pension deficits, less cash.' }), shares: shares('Diluted shares', 180, { min: 0.0001, group: 'Bridge to equity' }), price: money('Current share price', 46, { min: 0.01, group: 'Bridge to equity' }),
    },
    presets: [{ name: 'Mature business, exit multiple', values: { g1: 5, gN: 3, m1: 22, mN: 22, tv: 'multiple', exit: 9 } }, { name: 'High growth', values: { g1: 32, gN: 8, m1: 8, mN: 30, wacc: 11, n: 10 } }],
    compute: (v) => {
      const lerp = (a: number, b: number, t: number) => (a + ((b - a) * (t - 1)) / (v.n - 1)) / 100;
      const forecast = (bump = 0) => { let rev = v.revenue; return range(1, v.n).map((t) => { const before = rev; const g = lerp(v.g1, v.gN, t) + bump; rev *= 1 + g; const margin = lerp(v.m1, v.mN, t); const ebitda = near(margin, 0) ? 0 : rev * margin; const da = (rev * v.da) / 100; const ebit = ebitda - da - (rev * v.sbc) / 100; const taxes = Math.max(0, (ebit * v.tax) / 100); const capex = (rev * v.capex) / 100; const dn = ((rev - before) * v.nwc) / 100; return { t, g, rev, ebitda, ebit, taxes, da, capex, dn, fcf: ebit - taxes + da - capex - dn }; }); };
      const value = (rows: ReturnType<typeof forecast>, wacc: number, tvInput: number) => {
        const last = rows.at(-1)!;
        const shift = v.mid ? 0.5 : 0;
        const pv = rows.reduce((t, r) => t + r.fcf / (1 + wacc) ** (r.t - shift), 0);
        // A perpetuity of mid-year flows is itself discounted from mid-year;
        // an exit multiple is a sale at year end.
        const tv = v.tv === 'growth' ? (last.fcf * (1 + tvInput)) / (wacc - tvInput) : last.ebitda * tvInput;
        const pvTv = tv / (1 + wacc) ** (v.n - (v.tv === 'growth' ? shift : 0));
        return { pv, tv, pvTv, ev: pv + pvTv, share: (pv + pvTv - v.debt) / v.shares };
      };
      const wacc = v.wacc / 100;
      const terminal = v.tv === 'growth' ? v.g / 100 : v.exit;
      if (v.tv === 'growth' && terminal >= wacc) throw new InputError('Perpetual growth must be below WACC.', 'g');
      const rowsNow = forecast();
      const base = value(rowsNow, wacc, terminal);
      const last = rowsNow.at(-1)!;
      // Restated from mid-year to the year-end sale an exit multiple assumes.
      const impliedMultiple = last.ebitda > 0 ? (base.tv * (v.mid ? Math.sqrt(1 + wacc) : 1)) / last.ebitda : null;
      const flow = last.fcf * (v.mid ? Math.sqrt(1 + wacc) : 1);
      const produces = above(last.ebit + last.da, last.taxes + last.capex + last.dn);
      const impliedGrowth = produces && base.tv >= 0 ? (base.tv * wacc - flow) / (base.tv + flow) : null;
      // The smallest growth shift, applied every year, that justifies today's
      // price. With negative margins more growth can mean less value.
      const fair = near(base.share, v.price);
      const shifts = findRoots((x) => value(forecast(x), wacc, terminal).share - v.price, linspace(-0.39, 0.39, 79));
      const shift = fair ? 0 : shifts.length ? shifts.reduce((best, x) => (Math.abs(x) < Math.abs(best) ? x : best)) : null;
      const dear = v.price > base.share;
      const points = shift === null ? 0 : Math.abs(shift) * 100;
      const tvs = around(terminal, v.tv === 'growth' ? 0.005 : 1);
      return {
        headline: m('share', 'Value per share', base.share, 'money', undefined, fair ? 'neutral' : dear ? 'bad' : 'good'),
        metrics: [m('up', 'Upside to current price', base.share / v.price - 1, 'pct'), m('ev', 'Enterprise value', base.ev, 'money0'), m('eq', 'Equity value', base.ev - v.debt, 'money0'), m('tvs', 'Terminal value share of EV', base.ev > 0 ? base.pvTv / base.ev : null, 'pct', undefined, base.ev > 0 && above(base.pvTv, 0.8 * base.ev) ? 'warn' : undefined), v.tv === 'growth' ? m('im', 'Implied exit EV / EBITDA', impliedMultiple, 'x') : m('ig', 'Implied perpetual growth', impliedGrowth, 'pct', impliedGrowth === null ? 'Needs a positive final-year cash flow and terminal value' : undefined, impliedGrowth !== null && above(impliedGrowth, 0.04) ? 'warn' : undefined), m('ltm', 'EV / next year’s EBITDA', rowsNow[0].ebitda > 0 ? base.ev / rowsNow[0].ebitda : null, 'x'), m('rev', 'Growth change the market price implies', shift, 'pct', 'Added to every forecast year')],
        verdict: fair ? { tone: 'neutral', title: 'The market price matches this forecast', text: `At ${p(wacc)} WACC, today’s price needs exactly the growth you entered.` }
          : shift === null ? { tone: 'neutral', title: 'No plausible growth rate explains the price', text: 'Check the margins, net debt, and share count first.' }
          : { tone: 'neutral', title: `The market expects ${dear ? 'more' : 'less'} than this forecast`, text: `At ${p(wacc)} WACC, today’s price needs growth ${points < 0.1 ? 'less than 0.1' : n(points, 1)} points a year ${shift > 0 ? 'above' : 'below'} your forecast.${shift > 0 === dear ? '' : ' With these inputs, faster growth lowers the value.'}` },
        charts: [{ type: 'bridge', title: 'From cash flows to equity value', format: 'money0', steps: [{ label: 'PV of forecast', value: base.pv }, { label: 'PV of terminal', value: base.pvTv }, { label: 'Enterprise value', value: base.ev, total: true }, { label: 'Net debt', value: -v.debt }, { label: 'Equity value', value: base.ev - v.debt, total: true }] }, { type: 'bar', title: 'EBITDA and free cash flow', x: { label: 'Year' }, y: { label: 'Amount', format: 'money0' }, categories: rowsNow.map((r) => String(r.t)), series: [{ name: 'EBITDA', values: rowsNow.map((r) => r.ebitda) }, { name: 'Unlevered free cash flow', values: rowsNow.map((r) => r.fcf) }] }],
        tables: [{ title: v.tv === 'growth' ? 'Value per share by WACC and perpetual growth' : 'Value per share by WACC and exit multiple', columns: [{ label: 'WACC', format: 'pct' }, ...tvs.map((x) => ({ label: v.tv === 'growth' ? p(x) : `${n(x, 1)}x`, format: 'money' as const }))], rows: around(wacc, 0.005).map((w) => [w, ...tvs.map((x) => (v.tv === 'growth' && !converges(w, x) ? null : value(rowsNow, w, x).share))]), highlight: [2], heat: true }, { title: 'Forecast', columns: [{ label: 'Year', format: 'int' }, { label: 'Growth', format: 'pct' }, { label: 'Revenue', format: 'money0' }, { label: 'EBITDA', format: 'money0' }, { label: 'EBIT after SBC', format: 'money0' }, { label: 'Taxes', format: 'money0' }, { label: 'D&A', format: 'money0' }, { label: 'Capex', format: 'money0' }, { label: 'Added NWC', format: 'money0' }, { label: 'Free cash flow', format: 'money0' }], rows: rowsNow.map((r) => [r.t, r.g, r.rev, r.ebitda, r.ebit, r.taxes, r.da, r.capex, r.dn, r.fcf]) }],
        warnings: [...(v.tv === 'growth' && v.capex < v.da && v.g >= 0 ? [`Capex is below D&A in perpetuity, so the asset base shrinks to nothing while revenue ${v.g > 0 ? 'grows' : 'holds steady'}. Raise capex in the terminal year.`] : []), ...(!produces ? ['Final-year free cash flow is not positive, so the terminal value is unreliable. Extend the forecast.'] : [])],
      };
    },
    formulas: [{ name: 'Free cash flow', expr: 'EBIT(1 - t) + D&A - Capex - ΔNWC' }, { name: 'Terminal value', expr: 'FCF(1 + g)/(WACC - g)  or  EBITDA × multiple' }, { name: 'Enterprise value', expr: 'Σ FCFₜ/(1 + WACC)^(t-½) + TV' }],
    insights: ['Always cross-check: a growth terminal value implies a multiple, and a multiple implies a growth rate. If the implied growth is above 4%, the multiple is too high.', 'Adding back stock compensation overstates value unless you also model the future dilution.', 'The reverse question, what must be true for today’s price, is usually more useful than the point estimate.'],
    assumptions: ['Growth and margins move in a straight line between the first and final years.', 'No tax credit for early losses. Build an NOL schedule if they are material.', 'Valuation date is the start of year 1.'],
  }),

  define({
    slug: 'lbo-model',
    about: 'A leveraged buyout with sources and uses, two debt tranches, a cash sweep, the US interest deduction cap, sponsor returns, and a breakdown of where those returns come from.',
    inputs: {
      ebitda: money('LTM EBITDA', 100, { min: 0.01, group: 'Transaction' }), entry: mult('Entry EV / EBITDA', 10, { min: 0.1, step: 0.5, group: 'Transaction' }), fees: pct('Fees, share of EV', 2.5, { step: 0.25, group: 'Transaction' }), minCash: money('Minimum cash funded', 10, { group: 'Transaction' }), roll: money('Management rollover', 25, { group: 'Transaction' }),
      tl: mult('Term loan / EBITDA', 4, { step: 0.25, group: 'Financing' }), tlRate: pct('Term loan rate', 8.5, { step: 0.25, group: 'Financing' }), amort: pct('Mandatory amortization a year', 1, { step: 0.5, group: 'Financing' }), sweep: pct('Excess cash swept to debt', 100, { group: 'Financing' }), notes: mult('Senior notes / EBITDA', 1.5, { step: 0.25, group: 'Financing' }), noteRate: pct('Notes coupon', 10, { step: 0.25, group: 'Financing' }),
      revenue: money('LTM revenue', 500, { min: 0.01, group: 'Operations' }), g: pct('Revenue growth', 7, { min: -50, group: 'Operations' }), margin: pct('EBITDA margin gain a year', 0.5, { min: -20, max: 20, step: 0.1, group: 'Operations' }), da: pct('D&A, share of revenue', 4, { group: 'Operations', step: 0.5 }), capex: pct('Capex, share of revenue', 3.5, { group: 'Operations', step: 0.5 }), nwc: pct('Working capital, share of added revenue', 10, { min: -100, group: 'Operations' }), tax: pct('Tax rate', 25, { group: 'Operations' }), cap: flag('Limit interest deduction to 30% of EBITDA (US 163(j))', true, { group: 'Operations' }),
      hold: int('Exit year', 5, { min: 2, max: 10, group: 'Exit' }, 'years'), exit: mult('Exit EV / EBITDA', 10, { min: 0.1, step: 0.5, group: 'Exit' }), pool: pct('Management option pool', 10, { max: 50, group: 'Exit', help: 'Share of equity gains above cost.' }),
    },
    presets: [{ name: 'Multiple contraction', values: { exit: 8.5 } }, { name: 'High leverage', values: { tl: 5, notes: 2.25, tlRate: 9.25, noteRate: 11.5 } }, { name: 'Growth buyout', values: { entry: 14, exit: 14, g: 18, margin: 1, tl: 3.5, notes: 0 } }],
    compute: (v) => {
      type Row = { t: number; rev: number; ebitda: number; interest: number; tax: number; fcf: number; loan: number; notes: number; cash: number };
      const run = (entry: number, exit: number, hold = v.hold) => {
        const ev = v.ebitda * entry;
        const uses = ev * (1 + v.fees / 100) + v.minCash;
        const [loan0, notes] = [v.ebitda * v.tl, v.ebitda * v.notes];
        const equity = uses - loan0 - notes;
        const sponsor = equity - v.roll;
        if (!above(uses, loan0 + notes + v.roll)) return null;
        let [rev, loan, cash, carry, m0] = [v.revenue, loan0, v.minCash, 0, v.ebitda / v.revenue];
        const list: Row[] = [];
        for (let t = 1; t <= hold; t++) {
          const before = rev;
          rev *= 1 + v.g / 100;
          m0 += v.margin / 100;
          const ebitda = near(m0, 0) ? 0 : rev * m0;
          const interest = (loan * v.tlRate + notes * v.noteRate) / 100;
          // Disallowed interest carries forward and can be used later.
          const allowed = v.cap ? Math.min(interest + carry, Math.max(0, 0.3 * ebitda)) : interest;
          carry = v.cap ? carry + interest - allowed : 0;
          const tax = Math.max(0, ((ebitda - (rev * v.da) / 100 - allowed) * v.tax) / 100);
          const fcf = ebitda - interest - tax - (rev * v.capex) / 100 - ((rev - before) * v.nwc) / 100;
          const required = Math.min(loan, (loan0 * v.amort) / 100);
          const available = cash + fcf - required - v.minCash;
          const extra = Math.min(loan - required, Math.max(0, available) * (v.sweep / 100));
          loan = minus(loan, required + extra);
          cash += fcf - required - extra;
          list.push({ t, rev, ebitda, interest, tax, fcf, loan, notes, cash });
        }
        const last = list.at(-1)!;
        const exitEv = last.ebitda * exit;
        const net = last.loan + last.notes - last.cash;
        const exitEquity = Math.max(0, exitEv - net);
        const poolCost = (Math.max(0, exitEquity - equity) * v.pool) / 100;
        const proceeds = ((exitEquity - poolCost) * sponsor) / equity;
        const moic = proceeds / sponsor;
        return { ev, uses, loan0, notes, equity, sponsor, list, exitEv, net, exitEquity, poolCost, proceeds, moic, irr: moic > 0 ? moic ** (1 / hold) - 1 : -1, last };
      };
      const base = run(v.entry, v.exit);
      if (!base) throw new InputError('Debt and rollover cover the whole purchase, leaving no sponsor equity. Lower the leverage or raise the price.', 'tl');
      const growth = (base.last.ebitda - v.ebitda) * v.entry;
      const expansion = (v.exit - v.entry) * base.last.ebitda;
      const paydown = base.loan0 + base.notes - v.minCash - base.net;
      const costs = -(v.ebitda * v.entry * v.fees) / 100;
      const short = base.list.find((r) => r.cash < v.minCash - 1e-6);
      const leverage = base.list.map((r) => (r.ebitda > 0 ? (r.loan + r.notes - r.cash) / r.ebitda : null));
      const cover = base.list.map((r) => (r.interest > 0 ? r.ebitda / r.interest : null));
      const covers = cover.filter((c) => c !== null);
      const lowest = covers.length ? Math.min(...covers) : null;
      const meets = (hurdle: number) => atLeast(base.irr, hurdle);
      const grid = (label: string, format: 'pct' | 'x', pick: (r: NonNullable<ReturnType<typeof run>>) => number): Table => ({ title: label, columns: [{ label: 'Entry multiple', format: 'x' }, ...around(v.exit, 1).map((x) => ({ label: `${n(x, 1)}x exit`, format }))], rows: around(v.entry, 1).map((e) => [e, ...around(v.exit, 1).map((x) => { const r = e > 0 && x > 0 ? run(e, x) : null; return r ? pick(r) : null; })]), highlight: [2], heat: true });
      const affordable = (target: number) => { let [lo, hi] = [Math.max(0.1, (v.ebitda * (v.tl + v.notes) + v.roll - v.minCash) / (v.ebitda * (1 + v.fees / 100)) + 1e-6), 60]; if ((run(lo + 1e-4, v.exit)?.irr ?? 0) < target) return null; while ((run(hi, v.exit)?.irr ?? 9) > target) hi *= 2; for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if ((run(mid, v.exit)?.irr ?? 9) > target) lo = mid; else hi = mid; } return (lo + hi) / 2; };
      return {
        headline: m('irr', 'Sponsor IRR', base.irr, 'pct', undefined, meets(0.2) ? 'good' : meets(0.15) ? 'neutral' : 'bad'),
        metrics: [m('moic', 'Money multiple', base.moic, 'x'), m('eq', 'Sponsor equity', base.sponsor, 'money'), m('eqp', 'Equity share of capital', base.equity / base.uses, 'pct'), m('lev0', 'Total leverage at entry', v.tl + v.notes, 'x'), m('levN', 'Net leverage at exit', leverage.at(-1)!, 'x'), m('cov', 'Lowest interest coverage', lowest, 'x', lowest === null ? 'There is no interest to cover' : 'EBITDA / interest', lowest !== null && above(2, lowest) ? 'warn' : undefined), m('proceeds', 'Sponsor proceeds', base.proceeds, 'money'), m('max', 'Highest entry multiple for a 20% IRR', affordable(0.2), 'x')],
        verdict: meets(0.25) ? { tone: 'good', title: 'Clears a 25% hurdle', text: 'Test it with a lower exit multiple before trusting it.' } : meets(0.2) ? { tone: 'good', title: 'Meets the usual 20% hurdle', text: 'The margin over it is under 5 points a year, so test a weaker exit.' } : { tone: 'warn', title: 'Below the usual 20% hurdle', text: 'The deal needs a lower price, more growth, or a better exit.' },
        charts: [{ type: 'bridge', title: 'Where the equity value comes from', format: 'money0', steps: [{ label: 'Equity in', value: base.equity, total: true }, { label: 'EBITDA growth', value: growth }, { label: 'Multiple change', value: expansion }, { label: 'Debt paydown and cash', value: paydown }, { label: 'Deal fees', value: costs }, { label: 'Exit equity', value: base.exitEv - base.net, total: true }] }, { type: 'bar', title: 'Debt outstanding', x: { label: 'Year' }, y: { label: 'Balance', format: 'money0' }, categories: ['Close', ...base.list.map((r) => String(r.t))], series: [{ name: 'Term loan', values: [base.loan0, ...base.list.map((r) => r.loan)] }, { name: 'Senior notes', values: [base.notes, ...base.list.map((r) => r.notes)] }], stacked: true }, { type: 'line', title: 'IRR by exit year', x: { label: 'Exit year', format: 'int' }, y: { label: 'IRR', format: 'pct' }, series: [{ name: 'Sponsor IRR', points: range(2, 10).map((h) => [h, run(v.entry, v.exit, h)?.irr ?? null]) }], refs: [{ axis: 'y', value: 0.2, label: '20% hurdle' }] }],
        tables: [
          { title: 'Sources and uses', columns: [{ label: 'Item' }, { label: 'Amount', format: 'money' }, { label: 'x EBITDA', format: 'x' }, { label: 'Share', format: 'pct' }], rows: [['Term loan', base.loan0, v.tl, base.loan0 / base.uses], ['Senior notes', base.notes, v.notes, base.notes / base.uses], ['Management rollover', v.roll, v.roll / v.ebitda, v.roll / base.uses], ['Sponsor equity', base.sponsor, base.sponsor / v.ebitda, base.sponsor / base.uses], ['Total sources', base.uses, base.uses / v.ebitda, 1], ['Purchase price', base.ev, v.entry, base.ev / base.uses], ['Fees', -costs, -costs / v.ebitda, -costs / base.uses], ['Cash to balance sheet', v.minCash, v.minCash / v.ebitda, v.minCash / base.uses]] },
          grid('Sponsor IRR by entry and exit multiple', 'pct', (r) => r.irr), grid('Money multiple by entry and exit multiple', 'x', (r) => r.moic),
          { title: 'Projections and debt schedule', columns: [{ label: 'Year', format: 'int' }, { label: 'Revenue', format: 'money0' }, { label: 'EBITDA', format: 'money' }, { label: 'Interest', format: 'money' }, { label: 'Cash tax', format: 'money' }, { label: 'Free cash flow', format: 'money' }, { label: 'Term loan', format: 'money' }, { label: 'Notes', format: 'money' }, { label: 'Cash', format: 'money' }, { label: 'Net leverage', format: 'x' }, { label: 'Coverage', format: 'x' }], rows: base.list.map((r, i) => [r.t, r.rev, r.ebitda, r.interest, r.tax, r.fcf, r.loan, r.notes, r.cash, leverage[i], cover[i]]) },
        ],
        warnings: [...(short ? [`Cash falls below the minimum in year ${short.t}. The company would need a revolver or an equity cure.`] : []), ...(above(base.net, base.exitEv) ? [`Net debt${base.last.cash < 0 ? ', including the cash shortfall,' : ''} exceeds enterprise value at exit, so the equity is worth nothing.`] : [])],
      };
    },
    formulas: [{ name: 'IRR', expr: '(Proceeds / Equity)^(1/years) - 1, with no interim dividends' }, { name: 'Value creation', expr: 'EBITDA growth × entry multiple + Δmultiple × exit EBITDA + net debt paid' }],
    insights: ['Doubling your money takes 15% a year over five years; tripling it takes 25%. Those two anchors let you check any returns table in your head.', 'A deal that only works with multiple expansion is a market call, not an operating plan.', 'The 163(j) cap matters most when leverage is high: disallowed interest raises cash taxes just when cash is tight.'],
    assumptions: ['Interest is charged on opening balances, which avoids a circular reference and slightly overstates it.', 'Purchase price is cash-free and debt-free. Financing fees are expensed rather than amortized, and no step-up is modeled.', 'The interest cap uses 30% of EBITDA, the basis US law restored for tax years beginning after 2024.'],
  }),

  define({
    slug: 'merger-model',
    about: 'Tests whether an acquisition raises or lowers the buyer’s earnings per share, how much synergy it needs to break even, and who owns the combined company.',
    inputs: {
      aPrice: money('Acquirer share price', 80, { min: 0.01, group: 'Acquirer' }), aShares: shares('Acquirer diluted shares', 500, { min: 0.0001, group: 'Acquirer' }), aIncome: money('Acquirer net income', 2_000, { min: -1e12, group: 'Acquirer' }),
      tPrice: money('Target share price', 40, { min: 0.01, group: 'Target' }), tShares: shares('Target diluted shares', 150, { min: 0.0001, group: 'Target' }), tIncome: money('Target net income', 330, { min: -1e12, group: 'Target' }), tBook: money('Target tangible book value', 1_800, { min: -1e12, group: 'Target' }),
      premium: pct('Premium paid', 30, { min: -50, max: 300, group: 'Deal' }), stock: pct('Paid in stock', 40, { group: 'Deal' }), cash: money('Balance sheet cash used', 1_000, { group: 'Deal' }), kd: pct('Cost of new debt', 6, { step: 0.25, group: 'Deal' }), yieldCash: pct('Yield lost on cash', 4, { step: 0.25, group: 'Deal' }), fees: money('Deal fees', 80, { group: 'Deal' }),
      syn: money('Pre-tax synergies, run rate', 250, { group: 'Synergies and accounting' }), phase: pct('Synergies realized', 100, { group: 'Synergies and accounting' }), intang: pct('Excess price given to intangibles', 25, { group: 'Synergies and accounting' }), life: int('Amortization life', 10, { min: 1, max: 40, group: 'Synergies and accounting' }, 'years'), tax: pct('Tax rate', 25, { group: 'Synergies and accounting' }),
    },
    presets: [{ name: 'All stock', values: { stock: 100, cash: 0 } }, { name: 'All cash, debt funded', values: { stock: 0, cash: 0 } }, { name: 'High-multiple target', values: { tIncome: 110, premium: 45 } }],
    compute: (v) => {
      const keep = 1 - v.tax / 100;
      const run = (premium: number, stock: number, synergies: number) => {
        const offer = v.tPrice * (1 + premium / 100);
        const price = offer * v.tShares;
        const stockPart = (price * stock) / 100;
        const cashNeed = price - stockPart + v.fees;
        const cash = Math.min(v.cash, cashNeed);
        const debt = cashNeed - cash;
        const issued = stockPart / v.aPrice;
        const excess = Math.max(0, price - v.tBook);
        const intangibles = (excess * v.intang) / 100;
        const amort = intangibles / v.life;
        const cost = (debt * v.kd) / 100 + (cash * v.yieldCash) / 100;
        const income = v.aIncome + v.tIncome + (synergies - amort - cost) * keep;
        const total = v.aShares + issued;
        return { offer, price, stockPart, cash, debt, issued, intangibles, amort, cost, income, total, eps: income / total, cashEps: (income + amort * keep) / total, goodwill: price - v.tBook - intangibles + intangibles * (v.tax / 100) };
      };
      const synergy = (v.syn * v.phase) / 100;
      const deal = run(v.premium, v.stock, synergy);
      const alone = v.aIncome / v.aShares;
      const accretion = (eps: number) => (alone > 0 ? eps / alone - 1 : null);
      const a = accretion(deal.eps);
      const none = run(v.premium, v.stock, 0);
      const even = a !== null && near(a, 0);
      // After-tax income still missing without synergies, and the pre-tax
      // synergies that would supply it. At a 100% tax rate none would.
      const gap = near(alone * none.total, none.income) ? 0 : Math.max(0, alone * none.total - none.income);
      const breakeven = gap === 0 ? 0 : keep > 0 ? gap / keep : null;
      const paid = deal.price - v.tPrice * v.tShares;
      const value = (synergy * keep) / 0.1;
      const overpaid = paid > 0 && above(paid, value);
      const [tpe, ape] = [v.tIncome > 0 ? deal.price / v.tIncome : null, alone > 0 ? v.aPrice / alone : null];
      const premiums = around(v.premium, 10).filter((x) => x > -50);
      const mixes = [0, 25, 50, 75, 100];
      return {
        headline: m('acc', 'EPS accretion or dilution', a, 'pct', undefined, a === null ? undefined : even ? 'neutral' : a > 0 ? 'good' : 'bad'),
        metrics: [m('eps', 'Combined EPS', deal.eps, 'money'), m('eps0', 'Acquirer EPS alone', alone, 'money'), m('cash', 'Accretion before deal amortization', accretion(deal.cashEps), 'pct'), m('be', 'Synergies needed to break even', breakeven, 'money', breakeven === null ? 'At a 100% tax rate, synergies add nothing' : breakeven === 0 ? 'None needed' : 'Pre-tax'), m('price', 'Equity purchase price', deal.price, 'money0'), m('own', 'Target holders own', deal.issued / deal.total, 'pct'), m('tpe', 'P/E paid', tpe, 'x'), m('ape', 'Acquirer P/E', ape, 'x'), m('debt', 'New debt', deal.debt, 'money0'), m('gw', 'Goodwill created', deal.goodwill, 'money0'), m('syv', 'Synergies capitalized at 10% against premium', paid > 0 ? value / paid : null, 'x', 'Below 1x, the premium costs more than the synergies are worth', overpaid ? 'warn' : undefined)],
        verdict: a === null ? { tone: 'neutral', title: 'Accretion is undefined', text: 'The acquirer has no positive earnings to compare with.' } : { tone: even ? 'neutral' : a > 0 ? 'good' : 'bad', title: even ? 'Neutral to earnings per share' : a > 0 ? 'Accretive' : 'Dilutive', text: `${overpaid ? `${a > 0 && !even ? 'Accretion is not value: at' : 'At'} these inputs the premium is larger than the capitalized synergies. ` : ''}Before synergies, fees, and amortization, the earnings yield acquired is ${p(v.tIncome / deal.price)} against a blended after-tax funding cost of ${p(((deal.stockPart * (ape ? 1 / ape : 0)) + deal.cost * keep) / (deal.price + v.fees))}.` },
        charts: [{ type: 'bridge', title: 'Combined net income', format: 'money0', steps: [{ label: 'Acquirer', value: v.aIncome }, { label: 'Target', value: v.tIncome }, { label: 'Synergies', value: synergy * keep }, { label: 'Funding cost', value: -deal.cost * keep }, { label: 'Amortization', value: -deal.amort * keep }, { label: 'Combined', value: deal.income, total: true }] }, { type: 'split', title: 'Ownership of the combined company', format: 'int', parts: [{ label: 'Acquirer holders', value: v.aShares }, { label: 'Target holders', value: deal.issued }] }],
        tables: [{ title: 'Accretion by premium and stock share', columns: [{ label: 'Premium', format: 'pct' }, ...mixes.map((x) => ({ label: `${x}% stock`, format: 'pct' as const }))], rows: premiums.map((q) => [q / 100, ...mixes.map((x) => accretion(run(q, x, synergy).eps))]), highlight: [premiums.indexOf(v.premium)], heat: true }, { title: 'Accretion by synergies and premium', columns: [{ label: 'Synergies', format: 'money0' }, ...premiums.map((q) => ({ label: p(q / 100, 0), format: 'pct' as const }))], rows: [0, 0.5, 1, 1.5, 2].map((k) => [synergy * k, ...premiums.map((q) => accretion(run(q, v.stock, synergy * k).eps))]), highlight: [2], heat: true }],
      };
    },
    formulas: [{ name: 'Combined EPS', expr: '[NI_A + NI_T + (Synergies - Funding - Amortization)(1 - t)] / (Shares_A + New shares)' }],
    insights: ['The shortcut for all-stock deals: buying a company with a lower P/E than yours is accretive, a higher one dilutive. It says nothing about value.', 'Debt-funded deals are accretive whenever the target’s earnings yield beats the after-tax cost of debt, which is a low bar. Both shortcuts leave out synergies, fees, and amortization.', 'Compare the capitalized synergies with the premium. If the premium is larger, the seller’s shareholders got all of the value.'],
    assumptions: ['Stock deal for tax: no step-up, so a deferred tax liability is added to goodwill.', 'Synergy value uses a 10% capitalization rate with no growth and no integration cost.', 'A full first year of combined earnings.'],
  }),

  define({
    slug: 'comparable-companies',
    about: 'Trading comps with a football field: peer multiples, the value range each one implies for your company, and how that lines up with a DCF, precedent deals, and the trading range.',
    inputs: {
      peers: rows('Peers', { name: { label: 'Peer', type: 'text' }, ev: { label: 'Enterprise value', type: 'number', min: 0.01 }, cap: { label: 'Equity value', type: 'number', min: 0.01 }, rev: { label: 'Revenue', type: 'number', min: 0.01 }, ebitda: { label: 'EBITDA', type: 'number' }, ni: { label: 'Net income', type: 'number' }, g: { label: 'Growth %', type: 'number' } }, [{ name: 'Peer A', ev: 5200, cap: 4600, rev: 1900, ebitda: 460, ni: 235, g: 9 }, { name: 'Peer B', ev: 8800, cap: 8100, rev: 2600, ebitda: 690, ni: 390, g: 13 }, { name: 'Peer C', ev: 3100, cap: 2500, rev: 1450, ebitda: 310, ni: 140, g: 5 }, { name: 'Peer D', ev: 6900, cap: 6500, rev: 2300, ebitda: 560, ni: 320, g: 11 }, { name: 'Peer E', ev: 2400, cap: 1900, rev: 1200, ebitda: 255, ni: 105, g: 3 }], { minRows: 3, maxRows: 15 }),
      rev: money('Company revenue', 1_600, { group: 'Company' }), ebitda: money('Company EBITDA', 390, { min: -1e12, group: 'Company' }), ni: money('Company net income', 190, { min: -1e12, group: 'Company' }), debt: money('Company net debt', 550, { min: -1e12, group: 'Company' }), shares: shares('Diluted shares', 100, { min: 0.0001, group: 'Company' }), price: money('Current share price', 34, { group: 'Company' }),
      dcfLow: money('DCF, low per share', 33, { group: 'Other methods' }), dcfHigh: money('DCF, high per share', 47, { group: 'Other methods' }), dealLow: mult('Precedent deals, low EV / EBITDA', 11.5, { step: 0.5, group: 'Other methods' }), dealHigh: mult('Precedent deals, high EV / EBITDA', 14, { step: 0.5, group: 'Other methods' }), low52: money('52-week low', 27, { group: 'Other methods' }), high52: money('52-week high', 41, { group: 'Other methods' }),
    },
    compute: (v) => {
      const multiples = v.peers.map((q) => ({ name: q.name, sales: q.ev / q.rev, ebitda: q.ebitda > 0 ? q.ev / q.ebitda : null, pe: q.ni > 0 ? q.cap / q.ni : null, margin: q.ebitda / q.rev, g: q.g / 100 }));
      const stats = (key: 'sales' | 'ebitda' | 'pe') => { const list = multiples.flatMap((x) => (x[key] === null ? [] : [x[key]])).sort((a, b) => a - b); if (!list.length) return null; return { q1: quantileSorted(list, 0.25), med: quantileSorted(list, 0.5), q3: quantileSorted(list, 0.75), mean: list.reduce((a, b) => a + b, 0) / list.length }; };
      const share = (ev: number) => Math.max(0, ev - v.debt) / v.shares;
      const [s, e, q] = [stats('sales'), stats('ebitda'), stats('pe')];
      const bars = [
        ...(s ? [{ label: 'EV / Revenue', low: share(s.q1 * v.rev), high: share(s.q3 * v.rev), mid: share(s.med * v.rev) }] : []),
        ...(e && v.ebitda > 0 ? [{ label: 'EV / EBITDA', low: share(e.q1 * v.ebitda), high: share(e.q3 * v.ebitda), mid: share(e.med * v.ebitda) }] : []),
        ...(q && v.ni > 0 ? [{ label: 'P/E', low: (q.q1 * v.ni) / v.shares, high: (q.q3 * v.ni) / v.shares, mid: (q.med * v.ni) / v.shares }] : []),
        ...(v.ebitda > 0 ? [{ label: 'Precedent deals', low: share(v.dealLow * v.ebitda), high: share(v.dealHigh * v.ebitda) }] : []),
        { label: 'DCF', low: v.dcfLow, high: v.dcfHigh }, { label: '52-week range', low: v.low52, high: v.high52 },
      ].map((b) => ({ ...b, low: Math.min(b.low, b.high), high: Math.max(b.low, b.high) }));
      const trading = bars.filter((b): b is typeof b & { mid: number } => 'mid' in b && b.mid !== undefined);
      const mid = trading.length ? trading.reduce((t, b) => t + b.mid, 0) / trading.length : null;
      const now = { ev: v.price * v.shares + v.debt };
      return {
        headline: m('mid', 'Average of peer-median values per share', mid, 'money'),
        metrics: [m('up', 'Against current price', mid !== null && v.price > 0 ? mid / v.price - 1 : null, 'pct'), m('e', 'Peer median EV / EBITDA', e?.med ?? null, 'x'), m('ce', 'Company EV / EBITDA', v.ebitda > 0 ? now.ev / v.ebitda : null, 'x'), m('p', 'Peer median P/E', q?.med ?? null, 'x'), m('cp', 'Company P/E', v.ni > 0 ? (v.price * v.shares) / v.ni : null, 'x'), m('s', 'Peer median EV / Revenue', s?.med ?? null, 'x')],
        charts: [{ type: 'range', title: 'Football field: value per share', format: 'money', bars, ref: { value: v.price, label: 'Current price' }, note: 'Peer ranges run from the 25th to the 75th percentile. The mark is the median.' }, { type: 'scatter', title: 'Do faster growers trade at higher multiples?', x: { label: 'Growth', format: 'pct' }, y: { label: 'EV / EBITDA', format: 'x' }, groups: [{ name: 'Peers', points: multiples.flatMap((x): [number, number][] => (x.ebitda === null ? [] : [[x.g, x.ebitda]])), labels: multiples.filter((x) => x.ebitda !== null).map((x) => x.name) }] }],
        tables: [{ title: 'Peer multiples', columns: [{ label: 'Company' }, { label: 'EV / Revenue', format: 'x' }, { label: 'EV / EBITDA', format: 'x' }, { label: 'P/E', format: 'x' }, { label: 'EBITDA margin', format: 'pct' }, { label: 'Growth', format: 'pct' }], rows: [...multiples.map((x) => [x.name, x.sales, x.ebitda, x.pe, x.margin, x.g]), ['25th percentile', s?.q1 ?? null, e?.q1 ?? null, q?.q1 ?? null, null, null], ['Median', s?.med ?? null, e?.med ?? null, q?.med ?? null, null, null], ['75th percentile', s?.q3 ?? null, e?.q3 ?? null, q?.q3 ?? null, null, null]], highlight: [multiples.length + 1] }],
      };
    },
    formulas: [{ name: 'Per share', expr: '(Multiple × Metric - Net debt) / Diluted shares' }],
    insights: ['Match numerator and denominator: enterprise value goes with revenue and EBITDA, equity value goes with net income.', 'Precedent deals sit above trading comps because they include a control premium.', 'A company deserves the median multiple only if it has median growth, margins, and risk.'],
    assumptions: ['Peers and company use the same period (all LTM or all forward), calendarized, with one-off items removed.', 'Where net debt is larger than the enterprise value a multiple gives, the shares count as worth zero.'],
  }),

  define({
    slug: 'three-statement-model',
    about: 'Links an income statement, balance sheet, and cash flow statement over five years, with a revolver that funds any shortfall, and checks that the balance sheet balances every year.',
    inputs: {
      rev: money('Opening revenue', 1_000, { min: 0.01, group: 'Income statement' }), g: pct('Revenue growth', 8, { min: -50, group: 'Income statement' }), gross: pct('Gross margin', 42, { min: -50, group: 'Income statement' }), opex: pct('Operating costs, share of revenue', 24, { group: 'Income statement', help: 'Excluding depreciation.' }), tax: pct('Tax rate', 25, { group: 'Income statement' }),
      dso: num('Days receivable', 45, { min: 0, max: 365, step: 1, group: 'Balance sheet' }), dio: num('Days inventory', 60, { min: 0, max: 720, step: 1, group: 'Balance sheet' }), dpo: num('Days payable', 40, { min: 0, max: 365, step: 1, group: 'Balance sheet' }), ppe: money('Opening fixed assets', 420, { group: 'Balance sheet' }), cash: money('Opening cash', 80, { group: 'Balance sheet' }), debt: money('Opening term debt', 300, { group: 'Balance sheet' }),
      capex: pct('Capex, share of revenue', 6, { step: 0.5, group: 'Cash flow' }), dep: pct('Depreciation, share of opening fixed assets', 12, { group: 'Cash flow' }), repay: money('Debt repaid each year', 40, { group: 'Cash flow' }), payout: pct('Dividend payout', 30, { group: 'Cash flow' }), rate: pct('Interest rate', 6.5, { step: 0.25, group: 'Cash flow' }), min: money('Minimum cash', 50, { group: 'Cash flow' }),
    },
    presets: [{ name: 'Fast growth needs funding', values: { g: 35, capex: 12, payout: 0 } }, { name: 'Shrinking business', values: { g: -8, capex: 3 } }],
    compute: (v) => {
      const wc = (rev: number) => { const cogs = rev * (1 - v.gross / 100); return { ar: (rev * v.dso) / 365, inv: (cogs * v.dio) / 365, ap: (cogs * v.dpo) / 365 }; };
      let w = wc(v.rev);
      let [rev, ppe, cash, debt, revolver] = [v.rev, v.ppe, v.cash, v.debt, 0];
      let equity = minus(cash + w.ar + w.inv + ppe, w.ap + debt);
      if (equity <= 0) throw new InputError('Opening liabilities exceed assets. Lower the debt or raise the assets.', 'debt');
      const list = range(1, 5).map((t) => {
        rev *= 1 + v.g / 100;
        const grossProfit = (rev * v.gross) / 100;
        const dep = (ppe * v.dep) / 100;
        const ebitda = grossProfit - (rev * v.opex) / 100;
        const interest = ((debt + revolver) * v.rate) / 100;
        const ebt = ebitda - dep - interest;
        const tax = Math.max(0, (ebt * v.tax) / 100);
        const ni = ebt - tax;
        const next = wc(rev);
        const dWc = next.ar + next.inv - next.ap - (w.ar + w.inv - w.ap);
        const cfo = ni + dep - dWc;
        const capex = (rev * v.capex) / 100;
        const dividends = Math.max(0, (ni * v.payout) / 100);
        const repay = Math.min(debt, v.repay);
        const before = cash + cfo - capex - dividends - repay;
        // Draw when cash is short, repay the revolver when it is not.
        const draw = Math.max(-revolver, minus(v.min, before));
        const close = before + draw;
        w = next; ppe += capex - dep; debt -= repay; revolver += draw; equity += ni - dividends;
        const net = close - cash;
        cash = close;
        const assets = cash + w.ar + w.inv + ppe;
        return { t, rev, grossProfit, ebitda, dep, ebit: ebitda - dep, interest, tax, ni, cfo, dWc, capex, dividends, repay, draw, net, cash, ar: w.ar, inv: w.inv, ppe, assets, ap: w.ap, debt, revolver, equity, check: assets - w.ap - debt - revolver - equity };
      });
      const last = list.at(-1)!;
      const peak = Math.max(...list.map((r) => r.revolver));
      const borrows = peak > 0;
      const total = (rows: typeof list, pick: (r: (typeof list)[number]) => number) => rows.reduce((t, r) => t + pick(r), 0);
      const due = (r: (typeof list)[number]) => r.capex + r.dividends + r.repay;
      const thin = list.filter((r) => above(due(r), r.cfo)).length;
      // What used the cash up to the year the revolver peaks.
      const toPeak = list.slice(0, list.findIndex((r) => r.revolver === peak) + 1);
      const [earned, invested, owed] = [total(toPeak, (r) => r.cfo), total(toPeak, (r) => r.capex), total(toPeak, due)];
      const cause = earned < 0 ? 'Operations use cash instead of producing it.' : above(invested, earned) ? 'Capital spending takes more cash than operations produce.' : above(owed, earned) ? 'Operations cover capital spending, but not dividends and debt repayments as well.' : 'Operations cover every payment, so the revolver is drawn only to lift cash to the minimum.';
      const line = (label: string, pick: (r: (typeof list)[number]) => number) => [label, ...list.map(pick)];
      const columns = [{ label: 'Line' }, ...list.map((r) => ({ label: `Year ${r.t}`, format: 'money0' as const }))];
      const ok = list.every((r) => Math.abs(r.check) < 1e-6 * r.assets);
      return {
        headline: m('ni', 'Year 5 net income', last.ni, 'money0'),
        metrics: [m('fcf', 'Free cash flow, 5 years', list.reduce((t, r) => t + r.cfo - r.capex, 0), 'money0'), m('cash', 'Closing cash', last.cash, 'money0'), m('peak', 'Peak revolver balance', peak, 'money0', undefined, borrows ? 'warn' : 'good'), m('lev', 'Net debt / EBITDA, year 5', last.ebitda > 0 ? (last.debt + last.revolver - last.cash) / last.ebitda : null, 'x'), m('roe', 'Return on equity, year 5', last.equity + list[3].equity > 0 ? last.ni / ((last.equity + list[3].equity) / 2) : null, 'pct'), m('check', 'Balance check', ok ? 'Balances' : 'Does not balance', 'num', undefined, ok ? 'good' : 'bad')],
        verdict: borrows ? { tone: 'warn', title: 'The plan needs outside funding', text: `The revolver peaks at ${n(peak, peak < 10 ? 2 : 0)}. ${cause}` }
          : !thin ? { tone: 'good', title: 'Self-funding', text: 'Operations cover investment, dividends, and debt repayments every year.' }
          : atLeast(last.cash, v.cash) ? { tone: 'good', title: 'Self-funding over five years', text: `Operations cover investment, dividends, and debt repayments over the five years as a whole. In ${thin} of them they fall short, and cash in hand fills the gap.` }
          : { tone: 'neutral', title: 'Paid for partly from cash in hand', text: 'Operations do not cover investment, dividends, and debt repayments, so cash in hand pays the rest. The plan does not borrow.' },
        charts: [{ type: 'bar', title: 'EBITDA, net income, and free cash flow', x: { label: 'Year' }, y: { label: 'Amount', format: 'money0' }, categories: list.map((r) => String(r.t)), series: [{ name: 'EBITDA', values: list.map((r) => r.ebitda) }, { name: 'Net income', values: list.map((r) => r.ni) }, { name: 'Free cash flow', values: list.map((r) => r.cfo - r.capex) }] }, { type: 'line', title: 'Cash and debt', x: { label: 'Year', format: 'int' }, y: { label: 'Balance', format: 'money0', zero: true }, series: [{ name: 'Cash', points: [[0, v.cash], ...list.map((r): [number, number] => [r.t, r.cash])] }, { name: 'Total debt', points: [[0, v.debt], ...list.map((r): [number, number] => [r.t, r.debt + r.revolver])] }] }],
        tables: [
          { title: 'Income statement', columns, rows: [line('Revenue', (r) => r.rev), line('Gross profit', (r) => r.grossProfit), line('EBITDA', (r) => r.ebitda), line('Depreciation', (r) => -r.dep), line('EBIT', (r) => r.ebit), line('Interest', (r) => -r.interest), line('Tax', (r) => -r.tax), line('Net income', (r) => r.ni)], highlight: [7] },
          { title: 'Cash flow statement', columns, rows: [line('Net income', (r) => r.ni), line('Depreciation', (r) => r.dep), line('Change in working capital', (r) => -r.dWc), line('Operating cash flow', (r) => r.cfo), line('Capital expenditure', (r) => -r.capex), line('Dividends', (r) => -r.dividends), line('Debt repaid', (r) => -r.repay), line('Revolver drawn or repaid', (r) => r.draw), line('Change in cash', (r) => r.net)], highlight: [8] },
          { title: 'Balance sheet', columns, rows: [line('Cash', (r) => r.cash), line('Receivables', (r) => r.ar), line('Inventory', (r) => r.inv), line('Fixed assets', (r) => r.ppe), line('Total assets', (r) => r.assets), line('Payables', (r) => r.ap), line('Revolver', (r) => r.revolver), line('Term debt', (r) => r.debt), line('Equity', (r) => r.equity), line('Assets less liabilities and equity', (r) => r.check)], highlight: [4] },
        ],
      };
    },
    formulas: [{ name: 'Link 1', expr: 'Net income → retained earnings and cash flow' }, { name: 'Link 2', expr: 'Closing cash → balance sheet' }, { name: 'Link 3', expr: 'Capex and depreciation → fixed assets' }],
    insights: ['The classic interview question: depreciation up 10 at a 25% tax rate. Net income falls 7.5, cash rises 2.5, fixed assets fall 10, equity falls 7.5.', 'Growth with positive working capital consumes cash even at a healthy profit. The revolver line shows how much.'],
    assumptions: ['Interest is on opening debt, which avoids a circular reference. No interest income, no tax-loss carryforward.'],
  }),

  define({
    slug: 'ipo-pricing',
    about: 'Works through an IPO: what the company raises, what the bankers earn, what the greenshoe does, and how much money is left on the table by a first-day jump.',
    inputs: { equity: money('Fair equity value before the deal', 2_000, { min: 0.01, help: 'In millions, or any unit consistent with share counts.' }), existing: shares('Existing diluted shares', 100, { min: 0.0001 }), discount: pct('IPO discount', 15, { max: 90 }), primary: shares('New shares sold by the company', 15), secondary: shares('Shares sold by existing holders', 5), shoe: pct('Greenshoe', 15, { max: 15, help: 'FINRA caps the over-allotment at 15% of the deal.' }), spread: pct('Underwriting spread', 6, { max: 15, step: 0.25 }), costs: money('Other offering costs', 6), pop: pct('First-day return', 18, { min: -80, max: 500 }) },
    presets: [{ name: 'Broken deal', values: { pop: -12 } }, { name: 'Hot tech IPO', values: { discount: 20, pop: 75, secondary: 0 } }],
    compute: (v) => {
      const fair = v.equity / v.existing;
      const offer = fair * (1 - v.discount / 100);
      const base = v.primary + v.secondary;
      if (!(base > 0)) throw new InputError('The deal needs at least some shares for sale.', 'primary');
      if (v.secondary > v.existing) throw new InputError('Holders cannot sell more shares than exist.', 'secondary');
      const shoe = (base * v.shoe) / 100;
      const exercised = v.pop >= 0;
      const newShares = v.primary + (exercised ? shoe : 0);
      const sold = v.primary + v.secondary + (exercised ? shoe : 0);
      const gross = newShares * offer;
      const net = gross * (1 - v.spread / 100) - v.costs;
      const close = offer * (1 + v.pop / 100);
      const total = v.existing + newShares;
      const left = sold * (close - offer);
      const profitShort = exercised ? 0 : shoe * (offer - close);
      return {
        headline: m('offer', 'Offer price', offer, 'money'),
        metrics: [m('fair', 'Fair value per share', fair, 'money'), m('net', 'Net proceeds to the company', net, 'money'), m('sell', 'Net proceeds to selling holders', v.secondary * offer * (1 - v.spread / 100), 'money'), m('cap', 'Market value at the first close', total * close, 'money0'), m('left', 'Money left on the table', left, 'money', 'Shares sold × first-day gain', left > 0 ? 'warn' : undefined), m('fees', 'Underwriting fees', sold * offer * (v.spread / 100), 'money'), m('float', 'Free float', sold / total, 'pct'), m('dil', 'Dilution to existing holders', newShares / total, 'pct'), m('shoe', 'Greenshoe shares', shoe, 'num2', shoe === 0 ? 'This deal has no greenshoe' : exercised ? 'Exercised: the stock is at or above the offer' : 'Not exercised: underwriters buy in the market to support the price')],
        verdict: v.pop > 0 ? { tone: 'warn', title: `${n(left, 1)} went to first-day buyers`, text: v.spread > 0 ? `That is ${p(left / (sold * offer * (v.spread / 100)), 0)} of what the bankers were paid in fees.` : 'The sellers could have had that money at a higher offer price.' } : v.pop === 0 ? { tone: 'neutral', title: 'The stock closed at the offer price', text: 'First-day buyers gained nothing, and the underwriters have no price to support.' } : { tone: 'bad', title: 'The deal broke issue', text: shoe === 0 ? 'With no greenshoe, the syndicate has no short position to cover, so nothing obliges it to buy shares and support the price.' : `The syndicate covers its ${n(shoe, 2)}-share short below the offer price, which supports the stock and earns ${n(profitShort, 2)}.` },
        charts: [{ type: 'split', title: 'Ownership after the IPO', format: 'num2', parts: [{ label: 'Existing holders', value: v.existing - v.secondary }, { label: 'IPO investors', value: sold }] }, { type: 'line', title: 'Cost of underpricing', x: { label: 'First-day return', format: 'pct' }, y: { label: 'Money left on the table', format: 'money0' }, series: [{ name: 'Left on the table', points: linspace(Math.min(0, v.pop / 100), Math.max(1, v.pop / 100), 41).map((x) => [x, (base + (x >= 0 ? shoe : 0)) * offer * x]) }], refs: [{ axis: 'x', value: v.pop / 100, label: 'This deal' }] }],
      };
    },
    formulas: [{ name: 'Money left on the table', expr: 'Shares sold × (First close - Offer price)' }],
    insights: ['The spread on mid-sized US IPOs has clustered at 7% for decades. Large deals negotiate far less.', 'A greenshoe lets underwriters sell up to 15% extra and then either exercise the option or buy back stock. Either way it steadies the first weeks.', 'Issuers often tolerate a pop: they only sold a slice, and the rest of their holding just got marked up.'],
    assumptions: ['Greenshoe shares are new shares from the company, and are exercised in full or not at all.', 'Existing holders are locked up and sell nothing beyond the shares in the deal.'],
  }),

  define({
    slug: 'cap-table',
    about: 'Follows founder ownership through funding rounds and option pools, then splits an exit between preferred and common, including the point where investors convert.',
    inputs: {
      founders: shares('Founder shares', 8_000_000, { min: 1 }), pool0: shares('Initial option pool', 2_000_000),
      rounds: rows('Funding rounds', { name: { label: 'Round', type: 'text' }, pre: { label: 'Pre-money', type: 'number', min: 1 }, raise: { label: 'Raise', type: 'number', min: 1 }, pool: { label: 'Pool after %', type: 'number', min: 0, max: 60 }, pref: { label: 'Preference x', type: 'number', min: 0, max: 5 } }, [{ name: 'Seed', pre: 9_000_000, raise: 2_500_000, pool: 12, pref: 1 }, { name: 'Series A', pre: 32_000_000, raise: 10_000_000, pool: 12, pref: 1 }, { name: 'Series B', pre: 110_000_000, raise: 30_000_000, pool: 10, pref: 1 }], { minRows: 1, maxRows: 7, help: 'Pool after % tops up the option pool inside the pre-money, the usual term.' }),
      exit: money('Exit value', 90_000_000), participating: flag('Preferred participates', false, { help: 'Participating preferred takes its preference and then shares in the rest.' }),
    },
    presets: [{ name: 'Down round', values: { rounds: [{ name: 'Seed', pre: 12_000_000, raise: 3_000_000, pool: 10, pref: 1 }, { name: 'Series A', pre: 60_000_000, raise: 15_000_000, pool: 10, pref: 1 }, { name: 'Series B', pre: 35_000_000, raise: 12_000_000, pool: 12, pref: 1.5 }] } }, { name: 'Small exit', values: { exit: 25_000_000 } }],
    compute: (v) => {
      let [total, pool] = [v.founders + v.pool0, v.pool0];
      const investors: { name: string; shares: number; invested: number; pref: number; price: number }[] = [];
      const timeline: { name: string; founders: number; pool: number; investors: number }[] = [{ name: 'Founding', founders: v.founders / total, pool: pool / total, investors: 0 }];
      const table: (string | number | null)[][] = [];
      for (const r of v.rounds) {
        const post = r.pre + r.raise;
        const own = r.raise / post;
        // Solve the post-round total so the pool ends at its target with the
        // new pool shares priced into the pre-money.
        const others = total - pool;
        const target = r.pool / 100;
        let newPool = pool;
        if (above(1, own + target) && pool / (total / (1 - own)) < target) newPool = (target * others) / (1 - own - target);
        else if (atLeast(own + target, 1)) throw new InputError(`${r.name}: the raise and pool together take the whole company.`, 'rounds');
        const preShares = others + newPool;
        const price = r.pre / preShares;
        const issued = r.raise / price;
        pool = newPool;
        total = preShares + issued;
        investors.push({ name: r.name, shares: issued, invested: r.raise, pref: r.pref, price });
        timeline.push({ name: r.name, founders: v.founders / total, pool: pool / total, investors: 1 - (v.founders + pool) / total });
        table.push([r.name, r.pre, r.raise, post, price, own, v.founders / total, pool / total]);
      }
      const payout = (exit: number) => {
        const claims = investors.map((i) => i.invested * i.pref);
        if (v.participating) { const pref = Math.min(exit, claims.reduce((a, b) => a + b, 0)); const all = claims.reduce((a, b) => a + b, 0); const each = (exit - pref) / total; return { investors: investors.map((i, k) => (all ? (pref * claims[k]) / all : 0) + i.shares * each), common: each, converted: investors.map(() => false) }; }
        // Lowest preference per share converts first; each converts only if
        // sharing beats its preference given everyone below has converted.
        const order = investors.map((_, k) => k).sort((a, b) => claims[a] / investors[a].shares - claims[b] / investors[b].shares);
        const converted = investors.map(() => false);
        for (const k of order) {
          const standing = claims.reduce((t, c, j) => t + (converted[j] || j === k ? 0 : c), 0);
          const sharing = v.founders + pool + investors.reduce((t, i, j) => t + (converted[j] || j === k ? i.shares : 0), 0);
          if (above((exit - standing) / sharing, claims[k] / investors[k].shares)) converted[k] = true;
          else break;
        }
        const standing = claims.reduce((t, c, j) => t + (converted[j] ? 0 : c), 0);
        const paid = Math.min(exit, standing);
        const sharing = v.founders + pool + investors.reduce((t, i, j) => t + (converted[j] ? i.shares : 0), 0);
        const each = (exit - paid) / sharing;
        return { investors: investors.map((i, k) => (converted[k] ? i.shares * each : standing ? (paid * claims[k]) / standing : 0)), common: each, converted };
      };
      const now = payout(v.exit);
      const last = timeline.at(-1)!;
      const top = Math.max(v.exit * 2, investors.reduce((t, i) => t + i.invested, 0) * 4);
      const exits = linspace(0, top, 81);
      return {
        headline: m('founder', 'Founders receive at exit', v.founders * now.common, 'money0'),
        metrics: [m('own', 'Founder ownership', last.founders, 'pct'), m('take', 'Founder share of the exit', v.exit > 0 ? (v.founders * now.common) / v.exit : null, 'pct'), m('raised', 'Total raised', investors.reduce((t, i) => t + i.invested, 0), 'money0'), m('pref', 'Total liquidation preference', investors.reduce((t, i) => t + i.invested * i.pref, 0), 'money0'), m('pool', 'Option holders receive', pool * now.common, 'money0'), m('common', 'Value per common share', now.common, 'money')],
        charts: [{ type: 'bar', title: 'Ownership after each round', x: { label: 'Round' }, y: { label: 'Ownership', format: 'pct' }, categories: timeline.map((t) => t.name), series: [{ name: 'Founders', values: timeline.map((t) => t.founders) }, { name: 'Investors', values: timeline.map((t) => t.investors) }, { name: 'Option pool', values: timeline.map((t) => t.pool) }], stacked: true }, { type: 'line', title: 'Who gets what at each exit value', x: { label: 'Exit value', format: 'money0' }, y: { label: 'Payout', format: 'money0' }, series: [{ name: 'Founders', points: exits.map((x) => [x, v.founders * payout(x).common]) }, { name: 'Investors', points: exits.map((x) => [x, payout(x).investors.reduce((a, b) => a + b, 0)]) }, { name: 'Option pool', points: exits.map((x) => [x, pool * payout(x).common]) }], refs: [{ axis: 'x', value: v.exit, label: 'Your exit' }] }],
        tables: [{ title: 'Rounds', columns: [{ label: 'Round' }, { label: 'Pre-money', format: 'money0' }, { label: 'Raised', format: 'money0' }, { label: 'Post-money', format: 'money0' }, { label: 'Share price', format: 'money' }, { label: 'New investors own', format: 'pct' }, { label: 'Founders after', format: 'pct' }, { label: 'Pool after', format: 'pct' }], rows: table }, { title: 'Exit payout', columns: [{ label: 'Holder' }, { label: 'Payout', format: 'money0' }, { label: 'Multiple', format: 'x' }, { label: 'Choice' }], rows: [...investors.map((i, k) => [i.name, now.investors[k], now.investors[k] / i.invested, v.participating ? 'Preference plus share' : now.converted[k] ? 'Converts to common' : 'Takes preference']), ['Founders', v.founders * now.common, null, 'Common'], ['Option pool', pool * now.common, null, 'Common']] }],
      };
    },
    formulas: [{ name: 'Price per share', expr: 'Pre-money / Fully diluted shares, including the new pool' }, { name: 'Conversion', expr: 'Convert when the as-converted share exceeds the preference' }],
    insights: ['A pool top-up inside the pre-money is a price cut. The headline valuation and the effective one can differ by 10% or more.', 'Preferences matter in modest exits. Below the total raised, founders with 40% on paper may receive nothing.'],
    assumptions: ['All preferred ranks equally and carries no dividends or anti-dilution protection. Options are fully vested with no exercise price.'],
  }),
];

