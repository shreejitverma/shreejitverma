import { choice, int, money, num, pct, rows, shares } from '../fields';
import { linspace, metric as m, n, p, range } from '../format';
import { converges, irrAll, npv } from '../math/finance';
import { InputError, define, type Metric, type Tone } from '../types';
import { above, atLeast, minus, near } from './shared';

const YEARS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
const cashColumns = Object.fromEntries(YEARS.map((y) => [`y${y}`, { label: `Year ${y}`, type: 'number' as const }])) as Record<`y${(typeof YEARS)[number]}`, { label: string; type: 'number' }>;
const project = (label: string, cost: number, rate: number, flows: number[], option = 0) =>
  ({ label, cost, rate, ...Object.fromEntries(YEARS.map((y) => [`y${y}`, flows[y - 1] ?? 0])), option }) as { label: string; cost: number; rate: number; option: number } & Record<keyof typeof cashColumns, number>;

// Undefined unless the denominator is positive: a ratio to a loss flips sign and
// would read as better when it is worse.
const safe = (a: number, b: number) => (b > 1e-9 * Math.max(1, Math.abs(a)) ? a / b : null);

export const corporate = [
  define({
    slug: 'capital-budgeting',
    about: 'Ranks competing projects on NPV, IRR, MIRR, payback, and profitability index, then picks the set that creates the most value within your budget.',
    inputs: {
      budget: money('Capital available', 900_000),
      mode: choice('Projects are', 'independent', { independent: 'Independent', exclusive: 'Mutually exclusive' }),
      projects: rows('Projects', { label: { label: 'Project', type: 'text' }, cost: { label: 'Cost', type: 'number', min: 0.01 }, rate: { label: 'Discount %', type: 'number', min: -50, max: 200 }, ...cashColumns, option: { label: 'Real option value', type: 'number' } },
        [project('New plant', 500_000, 10, [90_000, 130_000, 160_000, 170_000, 160_000, 120_000]), project('Automation', 300_000, 10, [110_000, 110_000, 100_000, 80_000]), project('Market entry', 400_000, 13, [20_000, 60_000, 140_000, 210_000, 230_000, 240_000], 35_000), project('IT refresh', 200_000, 9, [70_000, 70_000, 60_000])], { maxRows: 10, help: 'Real option value is an amount you add for flexibility: the right to expand, delay, or abandon.' }),
    },
    presets: [{ name: 'Mutually exclusive', values: { mode: 'exclusive' } }, { name: 'Tight budget', values: { budget: 500_000 } }],
    compute: (v) => {
      const analyzed = v.projects.map((q) => {
        const flows = [-q.cost, ...YEARS.map((y) => q[`y${y}`])];
        const last = flows.findLastIndex((f) => f !== 0);
        const used = flows.slice(0, last + 1);
        const r = q.rate / 100;
        const value = npv(r, used);
        // A project that earns exactly its discount rate adds nothing, not a rounding error.
        const adjusted = near(value + q.option + q.cost, q.cost) ? 0 : value + q.option;
        const roots = irrAll(used);
        const fvIn = used.reduce((t, f, i) => t + Math.max(f, 0) * (1 + r) ** (last - i), 0);
        const pvOut = used.reduce((t, f, i) => t + Math.max(-f, 0) / (1 + r) ** i, 0);
        let total = 0;
        let payback: number | null = null;
        used.forEach((f, i) => { const before = total; total = near(q.cost + total + f, q.cost) ? 0 : total + f; if (payback === null && i > 0 && before < 0 && total >= 0) payback = i - 1 + -before / f; });
        return { label: q.label, cost: q.cost, used, r, npv: value, adjusted, irr: roots.length === 1 ? roots[0] : null, several: roots.length > 1, mirr: last > 0 && fvIn > 0 ? (fvIn / pvOut) ** (1 / last) - 1 : null, payback: payback as number | null, pi: 1 + adjusted / q.cost };
      });
      // At most 10 projects, so every subset can be checked exactly.
      let best: number[] = [];
      let bestValue = 0;
      for (let mask = 1; mask < 1 << analyzed.length; mask++) {
        const chosen = analyzed.flatMap((_, i) => (mask & (1 << i) ? [i] : []));
        if (v.mode === 'exclusive' && chosen.length > 1) continue;
        const cost = chosen.reduce((t, i) => t + analyzed[i].cost, 0);
        const value = chosen.reduce((t, i) => t + analyzed[i].adjusted, 0);
        if (atLeast(v.budget, cost) && above(value, bestValue)) [best, bestValue] = [chosen, value];
      }
      const spent = best.reduce((t, i) => t + analyzed[i].cost, 0);
      const byIrr = [...analyzed].filter((a) => a.irr !== null).sort((a, b) => b.irr! - a.irr!)[0];
      const byNpv = [...analyzed].sort((a, b) => b.adjusted - a.adjusted)[0];
      const disagree = byNpv.irr !== null && best.includes(analyzed.indexOf(byNpv)) && !near(byIrr.irr!, byNpv.irr) && !near(byIrr.adjusted, byNpv.adjusted);
      return {
        headline: m('value', 'Value created by the best plan', bestValue, 'money0'),
        metrics: [m('spent', 'Capital used', spent, 'money0'), m('left', 'Capital left over', v.budget - spent, 'money0'), m('count', 'Projects funded', best.length, 'int')],
        verdict: best.length ? { tone: 'good', title: `Fund ${best.map((i) => analyzed[i].label).join(', ')}`, text: disagree ? `${byIrr.label} has the highest IRR, but ${byNpv.label} adds more value. When they disagree, follow NPV.` : 'This combination has the highest total adjusted NPV within the budget.' } : { tone: 'bad', title: 'Fund nothing', text: 'No affordable project has a positive adjusted NPV.' },
        charts: [
          { type: 'line', title: 'NPV against the discount rate', x: { label: 'Discount rate', format: 'pct' }, y: { label: 'NPV', format: 'money0' }, series: analyzed.slice(0, 6).map((a) => ({ name: a.label, points: linspace(0, 0.4, 41).map((r): [number, number] => [r, npv(r, a.used)]) })), refs: [{ axis: 'y', value: 0, label: 'Zero' }], note: `A curve that crosses zero does so at an IRR of that project. Where two curves cross, their ranking flips.${analyzed.length > 6 ? ' Only the first 6 projects are drawn; the table has all of them.' : ''}` },
        ],
        tables: [{ title: 'Project comparison', columns: [{ label: 'Project' }, { label: 'Cost', format: 'money0' }, { label: 'NPV', format: 'money0' }, { label: 'Adjusted NPV', format: 'money0' }, { label: 'IRR', format: 'pct' }, { label: 'MIRR', format: 'pct' }, { label: 'Payback', format: 'years' }, { label: 'Profitability index', format: 'num2' }, { label: 'Decision' }], rows: analyzed.map((a, i) => [a.label, a.cost, a.npv, a.adjusted, a.irr, a.mirr, a.payback, a.pi, best.includes(i) ? 'Fund' : a.adjusted === 0 ? 'Breaks even' : a.adjusted < 0 ? 'Reject' : 'Over budget or outranked']), highlight: best }],
        warnings: analyzed.filter((a) => a.several).map((a) => `${a.label}: the cash flows change sign more than once, so there are several IRRs. Use NPV or MIRR.`),
      };
    },
    formulas: [{ name: 'NPV', expr: 'NPV = -C₀ + Σ CFₜ / (1 + r)ᵗ' }, { name: 'IRR', expr: 'r where NPV = 0' }, { name: 'MIRR', expr: '(FV of inflows / PV of outflows)^(1/n) - 1' }],
    insights: ['Reading IRR as the yearly return on the whole investment assumes interim cash is reinvested at the IRR. MIRR reinvests it at the discount rate, which is usually more realistic.', 'With a budget, the best set is not always the top-ranked projects: a pair of smaller ones can beat one big one. This checks every combination.'],
    assumptions: ['Annual cash flows at year end. Projects cannot be partly funded.'],
  }),

  define({
    slug: 'earnings-per-share',
    about: 'Computes basic and diluted EPS the way US GAAP (ASC 260) requires: weighted share counts, the treasury stock method for options, and if-converted for convertibles.',
    inputs: {
      income: money('Net income', 150_000_000), prefDiv: money('Preferred dividends', 6_000_000), tax: pct('Tax rate', 21), start: shares('Shares at start of year', 40_000_000, { min: 1 }), price: money('Average share price', 62, { min: 0.01 }),
      events: rows('Share changes during the year', { type: { label: 'Type (issue, buyback, split)', type: 'text' }, month: { label: 'After month', type: 'number', min: 0, max: 12 }, qty: { label: 'Shares, or split ratio', type: 'number', min: 0 } }, [{ type: 'issue', month: 3, qty: 4_000_000 }, { type: 'buyback', month: 9, qty: 1_500_000 }], { minRows: 0, maxRows: 8, help: 'For a 2-for-1 split enter 2. Splits restate every earlier share.' }),
      options: shares('Options outstanding', 5_000_000, { group: 'Dilutive securities' }), strike: money('Average exercise price', 38, { group: 'Dilutive securities' }),
      debt: money('Convertible debt, face', 100_000_000, { group: 'Dilutive securities' }), coupon: pct('Convertible coupon', 3, { group: 'Dilutive securities', step: 0.25 }), debtShares: shares('Shares if the debt converts', 1_800_000, { group: 'Dilutive securities' }),
      prefShares: shares('Shares if the preferred converts', 1_000_000, { group: 'Dilutive securities' }),
    },
    presets: [{ name: 'Simple capital structure', values: { prefDiv: 0, options: 0, debt: 0, debtShares: 0, prefShares: 0 } }, { name: 'Two-for-one split in June', values: { events: [{ type: 'split', month: 6, qty: 2 }] } }],
    compute: (v) => {
      const events = [...v.events].sort((a, b) => a.month - b.month);
      let [outstanding, weighted, previous] = [v.start, 0, 0];
      const log: (string | number | null)[][] = [['Opening', 0, null, outstanding]];
      for (const e of events) {
        const type = e.type.trim().toLowerCase();
        weighted += (outstanding * (e.month - previous)) / 12;
        previous = e.month;
        if (type === 'issue') outstanding += e.qty;
        else if (type === 'buyback') outstanding -= e.qty;
        else if (type === 'split') { if (!(e.qty > 0)) throw new InputError('A split ratio must be above zero.', 'events'); outstanding *= e.qty; weighted *= e.qty; }
        else throw new InputError(`Share change type must be issue, buyback, or split (got "${e.type}").`, 'events');
        if (!(outstanding > 0)) throw new InputError('Buybacks exceed the shares outstanding.', 'events');
        log.push([type, e.month, e.qty, outstanding]);
      }
      weighted += (outstanding * (12 - previous)) / 12;
      const available = v.income - v.prefDiv;
      const basic = available / weighted;
      const candidates = [
        { label: 'Options (treasury stock)', add: 0, shares: Math.max(0, v.options * (1 - v.strike / v.price)) },
        { label: 'Convertible debt', add: v.debt * (v.coupon / 100) * (1 - v.tax / 100), shares: v.debtShares },
        { label: 'Convertible preferred', add: v.prefDiv, shares: v.prefShares },
      ].filter((c) => c.shares > 0).map((c) => ({ ...c, each: c.add / c.shares })).sort((a, b) => a.each - b.each);
      // Most dilutive first; stop as soon as a security would raise EPS.
      let [numerator, denominator] = [available, weighted];
      const tests = candidates.map((c) => {
        const neutral = near(c.each, numerator / denominator);
        const dilutive = !neutral && c.each < numerator / denominator;
        if (dilutive) { numerator += c.add; denominator += c.shares; }
        return [c.label, c.add, c.shares, c.each, dilutive ? 'Dilutive' : neutral ? 'Neutral, excluded' : 'Antidilutive, excluded', numerator / denominator];
      });
      const diluted = numerator / denominator;
      return {
        headline: m('diluted', 'Diluted EPS', diluted, 'money'),
        metrics: [m('basic', 'Basic EPS', basic, 'money'), m('dilution', 'Dilution', basic > 0 ? 1 - diluted / basic : null, 'pct'), m('wavg', 'Weighted average shares', weighted, 'int'), m('dshares', 'Diluted shares', denominator, 'int'), m('avail', 'Income available to common', available, 'money0'), m('pe', 'P/E on diluted EPS', diluted > 0 ? v.price / diluted : null, 'x')],
        charts: [{ type: 'bar', title: 'EPS as each security is included', x: { label: 'Step' }, y: { label: 'EPS', format: 'money' }, categories: ['Basic', ...tests.map((t) => String(t[0]))], series: [{ name: 'EPS', values: [basic, ...tests.map((t) => t[5] as number)] }] }],
        tables: [{ title: 'Dilution test, most dilutive first', columns: [{ label: 'Security' }, { label: 'Income added back', format: 'money0' }, { label: 'Shares added', format: 'int' }, { label: 'Per added share', format: 'money' }, { label: 'Result' }, { label: 'EPS after', format: 'money' }], rows: tests }, { title: 'Share count timeline', columns: [{ label: 'Event' }, { label: 'After month', format: 'num' }, { label: 'Quantity', format: 'num' }, { label: 'Shares outstanding', format: 'int' }], rows: log }],
        warnings: available < 0 ? ['With a loss, every potential share is antidilutive, so diluted EPS equals basic EPS.'] : available === 0 ? ['Nothing is left for common shareholders, so no potential share can dilute EPS.'] : [],
      };
    },
    formulas: [{ name: 'Basic', expr: '(Net income - Preferred dividends) / Weighted average shares' }, { name: 'Treasury stock method', expr: 'New shares = Options × (1 - Strike / Average price)' }],
    insights: ['Order matters: test the most dilutive security first, or an antidilutive one can slip in.', 'Buybacks at a P/E above the inverse of the after-tax cost of cash reduce EPS, whatever the press release says.'],
    assumptions: ['Share changes happen at month ends. Options were outstanding all year.', 'Under current US GAAP, convertibles use the if-converted method even when settled partly in cash; this treats them as fully share-settled.'],
  }),

  define({
    slug: 'modigliani-miller',
    about: 'Shows how debt changes a company’s value and cost of capital under the Modigliani-Miller propositions, with taxes, and with the cost of financial distress.',
    inputs: { theory: choice('Theory', 'tradeoff', { none: 'No taxes', tax: 'With corporate taxes', tradeoff: 'Trade-off (taxes and distress)' }), ebit: money('Annual EBIT, perpetual', 120, { min: 0.01 }), r0: pct('Unlevered cost of equity', 10, { min: 0.1 }), rd: pct('Cost of debt', 5.5), tax: pct('Corporate tax rate', 25, { when: (v) => v.theory !== 'none' }), debt: money('Debt', 300), distress: pct('Distress cost at 100% leverage', 60, { help: 'Expected value lost if the firm were all debt. The cost rises with the cube of leverage.', when: (v) => v.theory === 'tradeoff' }) },
    presets: [{ name: 'Proposition I and II, no taxes', values: { theory: 'none' } }, { name: 'US federal rate only', values: { theory: 'tax', tax: 21 } }],
    compute: (v) => {
      const [r0, rd] = [v.r0 / 100, v.rd / 100];
      const t = v.theory === 'none' ? 0 : v.tax / 100;
      const vu = (v.ebit * (1 - t)) / r0;
      if (!(vu > 0)) throw new InputError('A 100% tax rate leaves nothing for investors, so the firm has no value. Lower the tax rate.', 'tax');
      const hit = v.theory === 'tradeoff' ? v.distress / 100 : 0;
      const at = (debt: number) => {
        const share = debt / vu;
        const value = vu + t * debt - hit * vu * share ** 3;
        const equity = value - debt;
        const re = equity > 0 ? (v.ebit - rd * debt) * (1 - t) / equity : null;
        return { value, equity, re, wacc: (v.ebit * (1 - t)) / value };
      };
      if (atLeast(v.debt, at(v.debt).value)) throw new InputError('Debt is larger than the value of the firm. Lower the debt.', 'debt');
      const now = at(v.debt);
      const grid = linspace(0, 0.9, 181).map((x) => x * vu).filter((d) => at(d).equity > vu * 0.02);
      // Value peaks where its slope, T - 3h(D / V_U)², is zero. There is no peak
      // when that takes more debt than the firm is worth.
      const peak = hit > 0 ? vu * Math.sqrt(t / (3 * hit)) : null;
      const best = peak !== null && peak < at(peak).value ? peak : null;
      return {
        headline: m('vl', 'Value of the levered firm', now.value, 'money'),
        metrics: [m('vu', 'Value with no debt', vu, 'money'), m('shield', 'Value of the tax shield', t * v.debt, 'money'), m('distress', 'Expected distress cost', hit * vu * (v.debt / vu) ** 3, 'money'), m('wacc', 'WACC', now.wacc, 'pct'), m('re', 'Cost of equity', now.re, 'pct'), m('de', 'Debt / equity', v.debt / now.equity, 'x'), ...(v.theory === 'tradeoff' ? [m('opt', 'Value-maximizing debt', best, 'money', best === null ? 'No single best level at these inputs' : undefined), m('optl', 'Optimal debt / firm value', best === null ? null : best / at(best).value, 'pct')] : [])],
        verdict: t === 0 && hit === 0 ? { tone: 'neutral', title: 'Capital structure does not matter', text: 'Whatever the debt costs, the cost of equity adjusts to offset it exactly, so WACC never moves.' }
          : v.theory === 'tax' ? { tone: 'neutral', title: 'More debt is always better in this theory', text: 'Every unit of debt adds the tax rate in value. Real companies stop well short, which is what the trade-off view explains.' }
          : best === null ? { tone: 'neutral', title: 'More debt is always better at these inputs', text: 'At every level of debt the firm could carry, the next unit of tax shield is worth more than the next unit of distress cost.' }
          : { tone: above(v.debt, best * 1.05) ? 'warn' : 'good', title: above(v.debt, best * 1.05) ? 'Past the optimum' : above(best * 0.95, v.debt) ? 'Room for more debt' : 'Close to the optimum', text: best === 0 ? 'With no tax to save, debt only adds distress cost, so value is highest with no debt.' : `Value peaks at about ${n(best, 0)} of debt, where the next unit of tax shield equals the next unit of distress cost.` },
        charts: [{ type: 'line', title: 'Firm value against debt', x: { label: 'Debt', format: 'money0' }, y: { label: 'Firm value', format: 'money0' }, series: [{ name: 'Levered value', points: grid.map((d) => [d, at(d).value]) }], refs: [{ axis: 'x', value: v.debt, label: 'Current debt' }, { axis: 'y', value: vu, label: 'Unlevered' }] }, { type: 'line', title: 'Cost of capital against leverage', x: { label: 'Debt / firm value', format: 'pct' }, y: { label: 'Rate', format: 'pct', zero: true }, series: [{ name: 'Cost of equity', points: grid.filter((d) => d / at(d).value < 0.7).map((d) => [d / at(d).value, at(d).re]) }, { name: 'WACC', points: grid.filter((d) => d / at(d).value < 0.7).map((d) => [d / at(d).value, at(d).wacc]) }, { name: 'Cost of debt', points: grid.filter((d) => d / at(d).value < 0.7).map((d) => [d / at(d).value, rd]) }] }],
      };
    },
    formulas: [{ name: 'Proposition I with taxes', expr: 'V_L = V_U + T × D' }, { name: 'Proposition II', expr: 'r_E = r₀ + (r₀ - r_D)(1 - T) D/E' }],
    insights: ['Debt is not cheap because its coupon is low. Without taxes, the saving is handed straight to riskier equity.', 'The tax shield is worth less in the US since 2018: a 21% federal rate and a cap on interest deductions both shrink it.'],
    assumptions: ['Perpetual, constant EBIT and permanent debt at a fixed rate. The distress cost curve is a stylized shape, not an estimate.'],
  }),

  define({
    slug: 'altman-z-score',
    about: 'Combines five balance sheet and income ratios into one distress score, using the version that fits the company: public manufacturer, private, or non-manufacturer.',
    inputs: { model: choice('Company type', 'public', { public: 'Public manufacturer (Z)', private: 'Private manufacturer (Z′)', service: 'Non-manufacturer or emerging market (Z″)' }), ca: money('Current assets', 420), cl: money('Current liabilities', 260), ta: money('Total assets', 1_150, { min: 0.01 }), tl: money('Total liabilities', 640, { min: 0.01 }), re: money('Retained earnings', 280, { min: -1e12 }), ebit: money('EBIT', 118, { min: -1e12 }), mve: money('Market value of equity', 980, { when: (v) => v.model === 'public' }), sales: money('Sales', 1_320, { when: (v) => v.model !== 'service' }) },
    presets: [{ name: 'Distressed retailer', values: { ca: 310, cl: 420, ta: 980, tl: 940, re: -180, ebit: -25, mve: 60, sales: 1400 } }, { name: 'Software company', values: { model: 'service', ca: 600, cl: 250, ta: 1400, tl: 500, re: 350, ebit: 260 } }],
    compute: (v) => {
      const equity = v.model === 'public' ? v.mve : v.ta - v.tl;
      const x = [(v.ca - v.cl) / v.ta, v.re / v.ta, v.ebit / v.ta, equity / v.tl, v.sales / v.ta];
      const spec = { public: { w: [1.2, 1.4, 3.3, 0.6, 1], safe: 2.99, bad: 1.81 }, private: { w: [0.717, 0.847, 3.107, 0.42, 0.998], safe: 2.9, bad: 1.23 }, service: { w: [6.56, 3.26, 6.72, 1.05, 0], safe: 2.6, bad: 1.1 } }[v.model];
      const parts = x.map((value, i) => value * spec.w[i]);
      const z = parts.reduce((a, b) => a + b, 0);
      const names = ['Working capital / assets', 'Retained earnings / assets', 'EBIT / assets', `${v.model === 'public' ? 'Market' : 'Book'} equity / liabilities`, 'Sales / assets'];
      const used = v.model === 'service' ? 4 : 5;
      const [tone, title]: [Tone, string] = above(z, spec.safe) ? ['good', 'Safe zone'] : atLeast(z, spec.bad) ? ['warn', 'Gray zone'] : ['bad', 'Distress zone'];
      return {
        headline: m('z', 'Z-score', z, 'num2', undefined, tone),
        metrics: x.slice(0, used).map((value, i) => m(`x${i + 1}`, `X${i + 1}: ${names[i]}`, value, 'num')),
        verdict: { tone, title, text: `For this model, above ${spec.safe} is safe and below ${spec.bad} signals distress.` },
        charts: [{ type: 'bridge', title: 'What drives the score', format: 'num2', steps: [...parts.slice(0, used).map((value, i) => ({ label: names[i], value })), { label: 'Z-score', value: z, total: true }] }],
        tables: [{ title: 'Components', columns: [{ label: 'Ratio' }, { label: 'Value', format: 'num' }, { label: 'Weight', format: 'num' }, { label: 'Contribution', format: 'num' }], rows: names.slice(0, used).map((label, i) => [label, x[i], spec.w[i], parts[i]]) }],
      };
    },
    formulas: [{ name: 'Z (public)', expr: '1.2X₁ + 1.4X₂ + 3.3X₃ + 0.6X₄ + 1.0X₅' }, { name: 'Z′ (private)', expr: '0.717X₁ + 0.847X₂ + 3.107X₃ + 0.420X₄ + 0.998X₅' }, { name: 'Z″ (non-manufacturer)', expr: '6.56X₁ + 3.26X₂ + 6.72X₃ + 1.05X₄' }],
    insights: ['EBIT over assets carries the largest weight: earning power, not leverage, is the first line of defense.', 'Track the direction. A score sliding from 3.5 to 2.2 says more than a stable 2.0.'],
    assumptions: ['Fitted to US manufacturers from the 1960s. Not valid for banks, insurers, or other financial companies.', 'Buybacks can turn retained earnings negative at healthy companies and drag the score down.'],
  }),

  define({
    slug: 'piotroski-f-score',
    about: 'Scores a company from 0 to 9 on whether profitability, balance sheet strength, and efficiency are improving. Built to separate cheap winners from value traps.',
    inputs: { data: rows('Financials', { label: { label: 'Item', type: 'text' }, current: { label: 'This year', type: 'number' }, prior: { label: 'Last year', type: 'number' } }, [['Revenue', 2329, 1779], ['Cost of goods sold', 1271, 1031], ['Net income', 101, 30], ['Operating cash flow', 307, 184], ['Total assets, year end', 1626, 1313], ['Total assets, year start', 1313, 834], ['Current assets', 751, 602], ['Current liabilities', 684, 579], ['Long-term debt', 398, 379], ['Shares outstanding', 435, 477]].map(([label, current, prior]) => ({ label: String(label), current: Number(current), prior: Number(prior) })), { minRows: 10, maxRows: 10, help: 'Any consistent unit.' }) },
    compute: (v) => {
      const [rev, cogs, ni, cfo, ta, ta0, ca, cl, debt, sh] = v.data;
      if (![rev.current, rev.prior, ta0.current, ta0.prior, cl.current, cl.prior, ta.current, ta.prior].every((x) => x > 0)) throw new InputError('Revenue, assets, and current liabilities must be above zero in both years.', 'data');
      const roa = [ni.current / ta0.current, ni.prior / ta0.prior];
      const cash = cfo.current / ta0.current;
      const lev = [debt.current / ((ta.current + ta0.current) / 2), debt.prior / ((ta.prior + ta0.prior) / 2)];
      const cr = [ca.current / cl.current, ca.prior / cl.prior];
      const gm = [1 - cogs.current / rev.current, 1 - cogs.prior / rev.prior];
      const turn = [rev.current / ta0.current, rev.prior / ta0.prior];
      const tests: [string, string, boolean, string][] = [
        ['Profitability', 'Positive return on assets', roa[0] > 0, p(roa[0])], ['Profitability', 'Positive operating cash flow', cash > 0, p(cash)], ['Profitability', 'Return on assets improved', above(roa[0], roa[1]), `${p(roa[1])} to ${p(roa[0])}`], ['Profitability', 'Cash flow exceeds earnings', above(cash, roa[0]), `${p(cash)} against ${p(roa[0])}`],
        ['Balance sheet', 'Long-term leverage fell', above(lev[1], lev[0]), `${p(lev[1])} to ${p(lev[0])}`], ['Balance sheet', 'Current ratio improved', above(cr[0], cr[1]), `${n(cr[1], 2)} to ${n(cr[0], 2)}`], ['Balance sheet', 'No new shares issued', sh.current <= sh.prior, `${n(sh.prior)} to ${n(sh.current)}`],
        ['Efficiency', 'Gross margin improved', above(gm[0], gm[1]), `${p(gm[1])} to ${p(gm[0])}`], ['Efficiency', 'Asset turnover improved', above(turn[0], turn[1]), `${n(turn[1], 2)} to ${n(turn[0], 2)}`],
      ];
      const score = tests.filter((t) => t[2]).length;
      const group = (name: string) => tests.filter((t) => t[0] === name && t[2]).length;
      const [tone, title]: [Tone, string] = score >= 8 ? ['good', 'Strong'] : score >= 5 ? ['neutral', 'Average'] : score >= 3 ? ['warn', 'Weak'] : ['bad', 'Very weak'];
      return {
        headline: m('score', 'F-score out of 9', score, 'int', undefined, tone),
        metrics: [m('prof', 'Profitability (of 4)', group('Profitability'), 'int'), m('bs', 'Balance sheet (of 3)', group('Balance sheet'), 'int'), m('eff', 'Efficiency (of 2)', group('Efficiency'), 'int')],
        verdict: { tone, title, text: `${score} of 9 signals passed. Missed: ${tests.filter((t) => !t[2]).map((t) => t[1].toLowerCase()).join('; ') || 'none'}.` },
        tables: [{ title: 'The nine signals', columns: [{ label: 'Group' }, { label: 'Signal' }, { label: 'Evidence' }, { label: 'Result' }], rows: tests.map((t) => [t[0], t[1], t[3], t[2] ? 'Pass' : 'Fail']) }],
      };
    },
    formulas: [{ name: 'Score', expr: 'F = Σ of nine pass/fail signals' }],
    insights: ['Piotroski applied this to the cheapest fifth of stocks by book-to-market, not to the whole market. It works best among neglected companies.', 'Cash flow below earnings is the most useful single warning: profits that never turn into cash often reverse.'],
    assumptions: ['Return on assets and turnover use opening assets, as in the original paper.', 'Each signal counts the same, however small the change.'],
  }),

  define({
    slug: 'dupont-analysis',
    about: 'Splits return on equity into margin, asset turnover, and leverage, so you can see whether a high ROE comes from a good business or from borrowing.',
    inputs: { revenue: money('Revenue', 5000, { min: 0.01 }), ebit: money('EBIT', 1250, { min: -1e12 }), interest: money('Interest expense', 250), tax: money('Tax expense', 200, { min: -1e12 }), ta1: money('Total assets, last year', 5000, { min: 0.01 }), ta2: money('Total assets, this year', 5400, { min: 0.01 }), eq1: money('Equity, last year', 2000, { min: 0.01 }), eq2: money('Equity, this year', 2200, { min: 0.01 }) },
    presets: [{ name: 'Grocery: thin margin, fast turnover', values: { revenue: 150000, ebit: 4300, interest: 450, tax: 850, ta1: 50000, ta2: 51000, eq1: 11000, eq2: 11600 } }, { name: 'Bank: leverage', values: { revenue: 9000, ebit: 3600, interest: 0, tax: 750, ta1: 210000, ta2: 220000, eq1: 20500, eq2: 21500 } }],
    compute: (v) => {
      const ebt = v.ebit - v.interest;
      const ni = ebt - v.tax;
      const [assets, equity] = [(v.ta1 + v.ta2) / 2, (v.eq1 + v.eq2) / 2];
      const f = { tax: safe(ni, ebt), interest: safe(ebt, v.ebit), margin: v.ebit / v.revenue, turnover: v.revenue / assets, leverage: assets / equity };
      const split = f.tax !== null && f.interest !== null;
      const roe = ni / equity;
      return {
        headline: m('roe', 'Return on equity', roe, 'pct'),
        metrics: [m('npm', 'Net profit margin', ni / v.revenue, 'pct'), m('turn', 'Asset turnover', f.turnover, 'x'), m('lev', 'Leverage', f.leverage, 'x'), m('taxb', 'Tax burden', f.tax, 'num', 'Net income / pre-tax income'), m('intb', 'Interest burden', f.interest, 'num', 'Pre-tax income / EBIT'), m('ebitm', 'EBIT margin', f.margin, 'pct'), m('roa', 'Return on assets', ni / assets, 'pct')],
        ...(split ? { charts: [{ type: 'bridge' as const, title: 'How each driver builds ROE', format: 'pct' as const, steps: [{ label: 'EBIT margin', value: f.margin, total: true }, { label: 'Turnover', value: f.margin * (f.turnover - 1) }, { label: 'Leverage', value: f.margin * f.turnover * (f.leverage - 1) }, { label: 'Interest', value: f.margin * f.turnover * f.leverage * (f.interest! - 1) }, { label: 'Tax', value: f.margin * f.turnover * f.leverage * f.interest! * (f.tax! - 1) }, { label: 'ROE', value: roe, total: true }], note: 'Each step multiplies the running total by the next driver.' }] } : {}),
        steps: [{ label: 'Three-step', formula: 'Margin × Turnover × Leverage', calc: `${p(ni / v.revenue)} × ${n(f.turnover)} × ${n(f.leverage)} = ${p(roe)}` }, { label: 'Five-step', formula: 'Tax × Interest × EBIT margin × Turnover × Leverage', calc: f.tax === null || f.interest === null ? 'Undefined: pre-tax income or EBIT is not above zero' : `${n(f.tax)} × ${n(f.interest)} × ${p(f.margin)} × ${n(f.turnover)} × ${n(f.leverage)} = ${p(roe)}` }],
        warnings: split ? [] : ['Pre-tax income is not above zero, so splitting the margin into tax and interest burdens has no meaning. Read the margins instead.'],
      };
    },
    formulas: [{ name: 'Five-step', expr: 'ROE = (NI/EBT)(EBT/EBIT)(EBIT/Revenue)(Revenue/Assets)(Assets/Equity)' }],
    insights: ['Two companies with a 20% ROE can be opposites: one earns it on margin, the other on eight times leverage.', 'Buybacks raise ROE by shrinking equity. The leverage term catches it.'],
    assumptions: ['Averages of opening and closing balances. Seasonal businesses need more points.'],
  }),

  define({
    slug: 'ratio-analysis',
    about: 'Builds a full ratio dashboard from two income statements and three balance sheets: profitability, liquidity, solvency, activity, and cash conversion, each with the year-over-year change.',
    inputs: {
      balance: rows('Balance sheet', { label: { label: 'Item', type: 'text' }, y1: { label: 'Two years ago', type: 'number', min: 0 }, y2: { label: 'Last year', type: 'number', min: 0 }, y3: { label: 'This year', type: 'number', min: 0 } }, [['Cash and securities', 5500, 9000, 13500], ['Receivables', 25000, 26000, 27000], ['Inventory', 30000, 32000, 34000], ['Property and other long-term assets', 163000, 185000, 201000], ['Payables', 16244, 17000, 18500], ['Short-term debt', 7256, 9000, 10000], ['Long-term debt', 40000, 41000, 38000]].map(([label, y1, y2, y3]) => ({ label: String(label), y1: Number(y1), y2: Number(y2), y3: Number(y3) })), { minRows: 7, maxRows: 7, help: 'Equity is the balancing item. Any consistent unit.' }),
      income: rows('Income statement', { label: { label: 'Item', type: 'text' }, y2: { label: 'Last year', type: 'number', min: 0 }, y3: { label: 'This year', type: 'number', min: 0 } }, [['Revenue', 187543, 207444], ['Cost of goods sold', 136000, 150200], ['Operating expenses', 21932, 24113], ['Depreciation (within the costs above)', 9000, 9800], ['Interest', 3100, 3000], ['Tax', 6600, 7500]].map(([label, y2, y3]) => ({ label: String(label), y2: Number(y2), y3: Number(y3) })), { minRows: 6, maxRows: 6, help: 'Enter costs as positive numbers.' }),
    },
    compute: (v) => {
      const year = (k: 'y1' | 'y2' | 'y3') => {
        const [cash, rec, inv, ppe, pay, std, ltd] = v.balance.map((r) => r[k]);
        const assets = cash + rec + inv + ppe;
        return { cash, rec, inv, pay, debt: std + ltd, ca: cash + rec + inv, cl: pay + std, assets, equity: minus(assets, pay + std + ltd) };
      };
      const [b1, b2, b3] = [year('y1'), year('y2'), year('y3')];
      if ([b1, b2, b3].some((b) => b.equity <= 0)) throw new InputError('Liabilities exceed assets in one of the years, so equity-based ratios are undefined.', 'balance');
      const ratios = (k: 'y2' | 'y3', a: typeof b1, b: typeof b1) => {
        const [rev, cogs, opex, dep, int, tax] = v.income.map((r) => r[k]);
        if (!(rev > 0 && cogs > 0)) throw new InputError('Revenue and cost of goods sold must be above zero.', 'income');
        const avg = (key: keyof typeof a) => (a[key] + b[key]) / 2;
        const ebit = rev - cogs - opex;
        const ebitda = ebit + dep;
        const ni = ebit - int - tax;
        const paid = safe(avg('pay'), cogs + b.inv - a.inv);
        const [dso, dio, dpo] = [(avg('rec') / rev) * 365, (avg('inv') / cogs) * 365, paid === null ? null : paid * 365];
        const nopat = ebit * (1 - (safe(tax, ebit - int) ?? 0));
        return {
          'Profitability|Gross margin|pct|1': (rev - cogs) / rev, 'Profitability|EBITDA margin|pct|1': ebitda / rev, 'Profitability|Operating margin|pct|1': ebit / rev, 'Profitability|Net margin|pct|1': ni / rev, 'Profitability|Return on assets|pct|1': ni / avg('assets'), 'Profitability|Return on equity|pct|1': ni / avg('equity'), 'Profitability|Return on invested capital|pct|1': safe(nopat, avg('debt') + avg('equity') - avg('cash')),
          'Liquidity|Current ratio|x|1': safe(b.ca, b.cl), 'Liquidity|Quick ratio|x|1': safe(b.cash + b.rec, b.cl), 'Liquidity|Cash ratio|x|1': safe(b.cash, b.cl), 'Liquidity|Working capital / revenue|pct|0': (b.ca - b.cl) / rev, 'Liquidity|Defensive interval (days)|num2|1': safe(b.cash + b.rec, (cogs + opex - dep) / 365),
          'Solvency|Debt / equity|x|-1': b.debt / b.equity, 'Solvency|Debt / capital|pct|-1': b.debt / (b.debt + b.equity), 'Solvency|Net debt / EBITDA|x|-1': safe(b.debt - b.cash, ebitda), 'Solvency|Debt / EBITDA|x|-1': safe(b.debt, ebitda), 'Solvency|Interest coverage (EBIT)|x|1': safe(ebit, int), 'Solvency|Interest coverage (EBITDA)|x|1': safe(ebitda, int), 'Solvency|Equity multiplier|x|-1': b.assets / b.equity,
          'Activity|Asset turnover|x|1': rev / avg('assets'), 'Activity|Receivables turnover|x|1': safe(rev, avg('rec')), 'Activity|Inventory turnover|x|1': safe(cogs, avg('inv')), 'Activity|Days sales outstanding|num2|-1': dso, 'Activity|Days inventory|num2|-1': dio, 'Activity|Days payables|num2|0': dpo, 'Activity|Cash conversion cycle (days)|num2|-1': dpo === null ? null : dso + dio - dpo, 'Activity|Working capital turnover|x|0': safe(rev, (a.ca - a.cl + b.ca - b.cl) / 2),
          'Coverage|Effective tax rate|pct|0': safe(tax, ebit - int),
        } as Record<string, number | null>;
      };
      const [prior, now] = [ratios('y2', b1, b2), ratios('y3', b2, b3)];
      const change = (key: string) => { const [a, b] = [prior[key], now[key]]; return a === null || b === null ? null : near(a, b) ? 0 : Math.sign(b - a); };
      const keys = Object.keys(now).map((key) => {
        const [group, label, format, good] = key.split('|');
        // Below zero in both years, a solvency ratio (net cash to EBITDA, a loss to
        // interest) also moves when its denominator does, so neither way is better.
        const ambiguous = group === 'Solvency' && (prior[key] ?? 0) < 0 && (now[key] ?? 0) < 0;
        return { key, group, label, format: format as Metric['format'], good: ambiguous ? 0 : Number(good) };
      });
      const judged = keys.filter((k) => k.good && change(k.key) !== null);
      const improved = judged.filter((k) => change(k.key) === k.good).length;
      const worsened = judged.filter((k) => change(k.key) === -k.good).length;
      const get = (label: string) => { const k = keys.find((x) => x.label === label)!; return m(label.toLowerCase().replace(/[^a-z]+/g, '-'), label, now[k.key], k.format); };
      const groups = [...new Set(keys.map((k) => k.group))];
      const margins = keys.filter((k) => k.group === 'Profitability' && prior[k.key] !== null && now[k.key] !== null);
      return {
        headline: get('Return on equity'),
        metrics: [get('Return on invested capital'), get('Operating margin'), get('Current ratio'), get('Net debt / EBITDA'), get('Interest coverage (EBIT)'), get('Cash conversion cycle (days)')],
        verdict: { tone: improved >= judged.length * 0.6 ? 'good' : worsened > judged.length * 0.6 ? 'warn' : 'neutral', title: `${improved} of ${judged.length} ratios improved`, text: 'Counts only ratios where one direction is generally better.' },
        charts: [{ type: 'bar', title: 'Margins and returns', x: { label: 'Ratio' }, y: { label: 'Percent', format: 'pct' }, categories: margins.map((k) => k.label), series: [{ name: 'Last year', values: margins.map((k) => prior[k.key]!) }, { name: 'This year', values: margins.map((k) => now[k.key]!) }] }],
        tables: groups.map((group) => ({ title: group, columns: [{ label: 'Ratio' }, { label: 'Last year' }, { label: 'This year' }, { label: 'Direction' }], rows: keys.filter((k) => k.group === group).map((k) => { const [a, b] = [prior[k.key], now[k.key]]; const show = (x: number | null) => (x === null ? '-' : k.format === 'pct' ? p(x) : k.format === 'x' ? `${n(x, 2)}x` : n(x, 2)); const c = change(k.key); return [k.label, show(a), show(b), c === null ? '-' : c === 0 ? 'Unchanged' : k.good === 0 ? (c > 0 ? 'Higher' : 'Lower') : c === k.good ? 'Improved' : 'Worsened']; }) })),
      };
    },
    formulas: [{ name: 'ROIC', expr: 'NOPAT / (Debt + Equity - Cash), averaged' }, { name: 'Cash conversion cycle', expr: 'DSO + DIO - DPO' }],
    insights: ['Rising days inventory with falling margin is the classic early sign of a demand problem.', 'A current ratio is only as good as the inventory in it. Compare it with the quick ratio.'],
    assumptions: ['Flow ratios use average balances; point-in-time ratios use the closing balance.', 'Benchmarks differ by industry, so compare with peers rather than a universal target.'],
  }),

  define({
    slug: 'dividend-discount-model',
    about: 'Values a stock from dividends that grow at different rates over up to three stages before settling into a perpetual rate.',
    inputs: { d0: money('Current annual dividend', 2.4, { min: 0 }), ke: pct('Cost of equity', 9, { min: 0.1, step: 0.25 }), shape: choice('Between stages', 'step', { step: 'Growth steps down', fade: 'Growth fades linearly' }), stages: rows('Growth stages', { years: { label: 'Years', type: 'number', min: 1, max: 50 }, g: { label: 'Growth %', type: 'number', min: -50, max: 200 } }, [{ years: 5, g: 11 }, { years: 5, g: 7 }], { minRows: 1, maxRows: 3 }), terminal: pct('Perpetual growth', 3.5, { min: -20, max: 50, step: 0.25 }), price: money('Market price (0 = none)', 72) },
    presets: [{ name: 'Two-stage', values: { stages: [{ years: 6, g: 9 }] } }, { name: 'H-model style fade', values: { shape: 'fade', stages: [{ years: 10, g: 12 }] } }],
    compute: (v) => {
      const [ke, gt] = [v.ke / 100, v.terminal / 100];
      if (gt >= ke) throw new InputError('Perpetual growth must be below the cost of equity, or the value is infinite.', 'terminal');
      const growths = v.stages.flatMap((s, i) => { const next = v.stages[i + 1]?.g ?? v.terminal; const count = Math.round(s.years); return range(1, count).map((k) => (v.shape === 'fade' ? s.g + ((next - s.g) * (k - 1)) / count : s.g) / 100); });
      const value = (k: number, g: number) => { let [d, pv] = [v.d0, 0]; const list = growths.map((x, i) => { d *= 1 + x; const each = d / (1 + k) ** (i + 1); pv += each; return [i + 1, x, d, each]; }); const tv = (d * (1 + g)) / (k - g); const pvTv = tv / (1 + k) ** growths.length; return { list, pv, tv, pvTv, total: pv + pvTv }; };
      const base = value(ke, gt);
      const [kes, gs] = [[-0.01, -0.005, 0, 0.005, 0.01].map((x) => ke + x), [-0.01, -0.005, 0, 0.005, 0.01].map((x) => gt + x)];
      const upside = v.price > 0 ? base.total / v.price - 1 : null;
      return {
        headline: m('value', 'Intrinsic value per share', base.total, 'money'),
        metrics: [m('upside', 'Against market price', upside, 'pct', undefined, upside === null ? undefined : near(base.total, v.price) ? 'neutral' : upside > 0 ? 'good' : 'bad'), m('pvd', 'Value of staged dividends', base.pv, 'money'), m('pvt', 'Value of the terminal stage', base.pvTv, 'money'), m('share', 'Terminal share of value', base.total ? base.pvTv / base.total : null, 'pct', undefined, above(base.pvTv / base.total, 0.75) ? 'warn' : undefined), m('yield', 'Forward dividend yield at this value', base.total ? (base.list[0][2] as number) / base.total : null, 'pct')],
        charts: [{ type: 'bar', title: 'Dividends and their present value', x: { label: 'Year' }, y: { label: 'Per share', format: 'money' }, categories: base.list.map((r) => String(r[0])), series: [{ name: 'Dividend', values: base.list.map((r) => r[2]) }, { name: 'Present value', values: base.list.map((r) => r[3]) }] }],
        tables: [{ title: 'Value by cost of equity and perpetual growth', columns: [{ label: 'Cost of equity', format: 'pct' }, ...gs.map((g) => ({ label: p(g), format: 'money' as const }))], rows: kes.map((k) => [k, ...gs.map((g) => (converges(k, g) ? value(k, g).total : null))]), highlight: [2], heat: true }, { title: 'Dividend schedule', columns: [{ label: 'Year', format: 'int' }, { label: 'Growth', format: 'pct' }, { label: 'Dividend', format: 'money' }, { label: 'Present value', format: 'money' }], rows: base.list }],
      };
    },
    formulas: [{ name: 'Value', expr: 'V = Σ Dₜ/(1 + kₑ)ᵗ + [D_N(1 + g)/(kₑ - g)]/(1 + kₑ)ᴺ' }],
    insights: ['If the terminal stage is over 75% of the value, you are really valuing one number: the gap between the cost of equity and perpetual growth.', 'Keep perpetual growth at or below long-run nominal GDP. Above that, the company eventually becomes the economy.'],
    assumptions: ['Dividends track cash the company can afford. For firms that mostly buy back stock, use total payout or a DCF.'],
  }),

  define({
    slug: 'gordon-growth-model',
    about: 'Values a stable dividend payer with one formula, or inverts it to find the growth rate the market price already assumes.',
    inputs: { d0: money('Current annual dividend', 2, { min: 0.0001 }), ke: pct('Required return', 9, { min: 0.1, step: 0.25 }), g: pct('Perpetual dividend growth', 4, { min: -20, max: 50, step: 0.25 }), price: money('Market price', 38, { min: 0.01 }) },
    presets: [{ name: 'Regulated utility', values: { d0: 3.1, ke: 7.8, g: 3.5, price: 70 } }],
    compute: (v) => {
      const [ke, g] = [v.ke / 100, v.g / 100];
      if (g >= ke) throw new InputError('Growth must be below the required return, or the value is infinite.', 'g');
      const value = (v.d0 * (1 + g)) / (ke - g);
      const implied = (v.price * ke - v.d0) / (v.price + v.d0);
      const steeper = converges(ke, g + 0.0025);
      const grid = linspace(-0.01, ke - 0.004, 80);
      return {
        headline: m('value', 'Intrinsic value', value, 'money'),
        metrics: [m('up', 'Against market price', value / v.price - 1, 'pct', undefined, near(value, v.price) ? 'neutral' : value > v.price ? 'good' : 'bad'), m('ig', 'Growth the market price implies', implied, 'pct'), m('ir', 'Return the market price implies', (v.d0 * (1 + g)) / v.price + g, 'pct', 'Forward yield plus growth'), m('d1', 'Next year’s dividend', v.d0 * (1 + g), 'money'), m('sens', 'Value change per 0.25% more growth', steeper ? (v.d0 * (1 + g + 0.0025)) / (ke - g - 0.0025) / value - 1 : null, 'pct', steeper ? undefined : 'Undefined: growth would reach the required return')],
        charts: [{ type: 'line', title: 'Value against growth', x: { label: 'Perpetual growth', format: 'pct' }, y: { label: 'Value per share', format: 'money0', max: value * 4 }, series: [{ name: 'Value', points: grid.map((x) => { const y = (v.d0 * (1 + x)) / (ke - x); return [x, y <= value * 4 ? y : null]; }) }], refs: [{ axis: 'x', value: g, label: 'Your growth' }, { axis: 'y', value: v.price, label: 'Market price' }] }],
        steps: [{ label: 'Value', formula: 'D₀(1 + g) / (kₑ - g)', calc: `${n(v.d0 * (1 + g))} / ${p(ke - g)} = ${n(value, 2)}` }],
      };
    },
    formulas: [{ name: 'Value', expr: 'V₀ = D₁ / (kₑ - g)' }, { name: 'Implied growth', expr: 'g = (P kₑ - D₀) / (P + D₀)' }],
    insights: ['Read it backwards. The implied growth rate is easier to argue about than a price target.', 'Expected return is dividend yield plus growth. That identity is most of what you need for long-run equity forecasts.'],
    assumptions: ['Dividends grow at one rate forever, below the required return.'],
  }),

  define({
    slug: 'pvgo',
    about: 'Splits a share price into what the business is worth if it never grows and what investors are paying for future growth.',
    inputs: { price: money('Share price', 150, { min: 0.01 }), eps: money('Next year’s earnings per share', 6, { min: 0.0001 }), ke: pct('Cost of equity', 9, { min: 0.1, step: 0.25 }), roe: pct('Return on new investment', 18, { min: 0.1, max: 500 }), payout: pct('Payout ratio', 40) },
    presets: [{ name: 'Mature utility', values: { price: 70, eps: 4.6, ke: 7.5, roe: 9, payout: 70 } }, { name: 'Growth stock', values: { price: 480, eps: 7, ke: 10, roe: 35, payout: 0 } }],
    compute: (v) => {
      const base = v.eps / (v.ke / 100);
      const growth = near(v.price, base) ? 0 : v.price - base;
      const g = (1 - v.payout / 100) * (v.roe / 100);
      const model = converges(v.ke / 100, g) ? (v.eps * v.payout) / 100 / (v.ke / 100 - g) : null;
      return {
        headline: m('pvgo', 'Value of growth opportunities', growth, 'money'),
        metrics: [m('share', 'Growth share of the price', growth / v.price, 'pct'), m('base', 'No-growth value', base, 'money'), m('pe', 'Forward P/E', v.price / v.eps, 'x'), m('pe0', 'No-growth P/E', 1 / (v.ke / 100), 'x'), m('g', 'Sustainable growth', g, 'pct', 'Retention × return on new investment'), m('model', 'Gordon value at that growth', model, 'money', model === null ? 'Undefined: growth is at or above the cost of equity' : undefined)],
        verdict: growth < 0 ? { tone: 'bad', title: 'Priced for value destruction', text: 'The price is below the no-growth value: the market expects earnings to shrink or reinvestment to waste money.' } : growth === 0 ? { tone: 'neutral', title: 'Nothing is paid for growth', text: 'The price equals the no-growth value.' } : { tone: above(growth / v.price, 0.6) ? 'warn' : 'neutral', title: `${p(growth / v.price, 0)} of the price depends on growth`, text: v.payout === 100 ? 'All earnings are paid out, so nothing is reinvested and these inputs give no growth.' : near(v.roe, v.ke) ? 'New investment earns exactly the cost of equity, so growth adds no value at these inputs.' : v.roe > v.ke ? 'New investment earns more than the cost of equity, so growth adds value.' : 'New investment earns less than the cost of equity, so growth destroys value at these inputs.' },
        charts: [{ type: 'split', title: 'What the price pays for', format: 'money', parts: [{ label: 'No-growth value', value: Math.max(0, Math.min(base, v.price)) }, { label: 'Growth opportunities', value: Math.max(0, growth) }] }],
      };
    },
    formulas: [{ name: 'Price', expr: 'P = EPS₁ / kₑ + PVGO' }],
    insights: ['A high P/E is not expensive by itself. It is a claim about growth, and this says how large the claim is.', 'Growth only creates value when the return on new investment exceeds the cost of equity.'],
    assumptions: ['Current earnings could be sustained forever with zero net investment.'],
  }),

  define({
    slug: 'economic-value-added',
    about: 'Charges a business for all the capital it uses, equity included, to show whether accounting profit is economic profit.',
    inputs: { ebit: money('EBIT', 420, { min: -1e12 }), tax: pct('Tax rate', 25), capital: money('Invested capital, start of year', 2400, { min: 0.01 }), wacc: pct('WACC', 9, { min: 0.1, step: 0.25 }), growth: pct('Growth in invested capital', 5, { min: -50, step: 0.5 }), years: int('Years of excess returns', 10, { min: 1, max: 40 }, 'years') },
    presets: [{ name: 'Profitable but destroying value', values: { ebit: 220, capital: 2400, wacc: 9 } }],
    compute: (v) => {
      const taxes = (v.ebit * v.tax) / 100;
      const nopat = v.ebit - taxes;
      const charge = (v.capital * v.wacc) / 100;
      const eva = near(nopat, charge) ? 0 : nopat - charge;
      const roic = nopat / v.capital;
      const w = v.wacc / 100;
      const tone: Tone = eva > 0 ? 'good' : eva === 0 ? 'neutral' : 'bad';
      const flow = range(1, v.years).map((t) => { const e = eva * (1 + v.growth / 100) ** (t - 1); return [t, e, e / (1 + w) ** t]; });
      const mva = flow.reduce((t, r) => t + r[2], 0);
      return {
        headline: m('eva', 'Economic value added', eva, 'money', undefined, tone),
        metrics: [m('nopat', 'NOPAT', nopat, 'money'), m('charge', 'Capital charge', charge, 'money'), m('roic', 'Return on invested capital', roic, 'pct'), m('spread', 'Spread over WACC', roic - w, 'pct'), m('mva', 'Market value added', mva, 'money', `Present value of ${v.years} years of EVA`), m('ev', 'Implied enterprise value', v.capital + mva, 'money')],
        verdict: { tone, title: eva > 0 ? 'Creating value' : eva === 0 ? 'Covering its cost of capital' : 'Destroying value', text: eva > 0 ? `Each unit of capital earns ${p(roic - w)} more than it costs.` : eva === 0 ? 'The return on capital equals its cost, so value is neither created nor destroyed.' : nopat < 0 ? `The business reports a loss of ${n(-nopat, 2)} after tax, when it needs a profit of ${n(charge, 2)} to satisfy its investors.` : nopat === 0 ? `The business only breaks even after tax, when it needs a profit of ${n(charge, 2)} to satisfy its investors.` : `The business reports a profit of ${n(nopat, 2)} but needs ${n(charge, 2)} to satisfy its investors.` },
        charts: [{ type: 'bridge', title: 'From EBIT to economic profit', format: 'money0', steps: [{ label: 'EBIT', value: v.ebit, total: true }, { label: 'Taxes', value: -taxes }, { label: 'NOPAT', value: nopat, total: true }, { label: 'Capital charge', value: -charge }, { label: 'EVA', value: eva, total: true }] }],
        steps: [{ label: 'EVA', formula: 'EBIT(1 - t) - WACC × Capital', calc: `${n(nopat, 2)} - ${n(charge, 2)} = ${n(eva, 2)}` }],
      };
    },
    formulas: [{ name: 'EVA', expr: 'NOPAT - WACC × Invested capital' }, { name: 'Enterprise value', expr: 'Capital + Σ EVAₜ/(1 + WACC)ᵗ' }],
    insights: ['EVA discounted at WACC gives exactly the same value as a DCF. It just shows when the value is created.', 'Growing a business whose spread is negative destroys value faster.'],
    assumptions: ['No accounting adjustments. Practitioners often capitalize R&D and operating leases first.', 'Excess returns stop after the period you set.', 'A loss earns a tax benefit at the tax rate, because the wider group can usually use it.'],
  }),

  define({
    slug: 'net-cash-flow',
    about: 'Builds a cash flow statement from net income down to the change in cash, with free cash flow and what the pattern says about the business.',
    inputs: { ni: money('Net income', 480, { min: -1e12, group: 'Operating' }), da: money('Depreciation and amortization', 160, { group: 'Operating' }), sbc: money('Stock-based compensation and other non-cash', 45, { min: -1e12, group: 'Operating' }), nwc: money('Increase in net working capital', 60, { min: -1e12, group: 'Operating', help: 'Positive uses cash.' }), capex: money('Capital expenditure', 210, { group: 'Investing' }), acq: money('Acquisitions and investments bought', 90, { group: 'Investing' }), sales: money('Asset sales', 25, { group: 'Investing' }), issue: money('Debt issued', 150, { group: 'Financing' }), repay: money('Debt repaid', 120, { group: 'Financing' }), equity: money('Shares issued', 10, { group: 'Financing' }), buyback: money('Buybacks', 140, { group: 'Financing' }), div: money('Dividends', 95, { group: 'Financing' }), open: money('Opening cash', 300), revenue: money('Revenue', 3200, { min: 0.01 }), interest: money('After-tax interest', 30, { help: 'Added back to get free cash flow to the firm.' }) },
    presets: [{ name: 'Startup burning cash', values: { ni: -80, da: 6, sbc: 22, nwc: 5, capex: 12, acq: 0, sales: 0, issue: 0, repay: 0, equity: 150, buyback: 0, div: 0, open: 40, revenue: 60, interest: 0 } }],
    compute: (v) => {
      const cfo = minus(v.ni + v.da + v.sbc, v.nwc);
      const cfi = minus(v.sales, v.capex + v.acq);
      const cff = minus(v.issue + v.equity, v.repay + v.buyback + v.div);
      const burn = minus(cfo, -cfi);
      const net = minus(burn, -cff);
      const closing = minus(v.open, -net);
      const fcfe = cfo - v.capex + v.issue - v.repay;
      const fcff = cfo + v.interest - v.capex;
      const [title, text] = cfo < 0
        ? cfi > 0 ? (cff > 0 ? ['Under stress', 'Operations use cash, while asset sales and outside money bring it in.'] : ['Liquidating', 'Operations use cash, and asset sales are the only thing bringing it in.'])
          : cff <= 0 ? ['Drawing down cash', 'Operations use cash, and nothing else brings it in.']
          : net >= 0 ? ['Funded by investors', 'Outside money covers all the cash that operations and investment use, as at many young companies.']
          : ['Burning cash', 'Outside money covers only part of the cash that operations and investment use.']
        : cfi > 0 ? (cff < 0 ? ['Shrinking or restructuring', 'The business sells more assets than it buys, and returns money to lenders and shareholders.'] : ['Building cash', 'No activity uses cash, which sometimes happens ahead of a deal.'])
        : burn < 0 ? (cff > 0 ? ['Growing faster than it can fund', 'Investment takes more than operations bring in, so it needs outside money.'] : ['Outspending its cash flow', 'Investment takes more than operations bring in, and no outside money fills the gap, so cash falls.'])
        : cff > 0 ? ['Self-funding, and raising money too', 'Operations already pay for investment, so the outside money adds to cash.']
        : net < 0 ? ['Returning more than it has left', 'Operations pay for investment, but lenders and shareholders receive more than what remains, so cash falls.']
        : ['Mature and self-funding', cff < 0 ? 'Operations pay for investment and return cash to investors.' : 'Operations pay for investment without outside money.'];
      return {
        headline: m('net', 'Change in cash', net, 'money', undefined, net > 0 ? 'good' : net < 0 ? 'warn' : 'neutral'),
        metrics: [m('cfo', 'Operating cash flow', cfo, 'money'), m('cfi', 'Investing cash flow', cfi, 'money'), m('cff', 'Financing cash flow', cff, 'money'), m('close', 'Closing cash', closing, 'money', undefined, closing < 0 ? 'bad' : undefined), m('fcff', 'Free cash flow to the firm', fcff, 'money'), m('fcfe', 'Free cash flow to equity', fcfe, 'money'), m('conv', 'Cash conversion', v.ni > 0 ? cfo / v.ni : null, 'pct', 'Operating cash flow over net income'), m('margin', 'Free cash flow margin', fcff / v.revenue, 'pct'), ...(burn < 0 && closing > 0 ? [m('run', 'Runway at this burn', (closing / -burn) * 12, 'months')] : [])],
        verdict: { tone: 'neutral', title, text },
        charts: [{ type: 'bridge', title: 'From opening to closing cash', format: 'money0', steps: [{ label: 'Opening', value: v.open, total: true }, { label: 'Operating', value: cfo }, { label: 'Investing', value: cfi }, { label: 'Financing', value: cff }, { label: 'Closing', value: closing, total: true }] }],
        warnings: closing < 0 ? ['Closing cash is negative: this plan needs more financing.'] : [],
      };
    },
    formulas: [{ name: 'Operating', expr: 'Net income + D&A + Non-cash items - ΔNWC' }, { name: 'FCFF', expr: 'CFO + Interest(1 - t) - Capex' }],
    insights: ['Profit that never becomes cash is the most common thread in accounting failures. Watch cash conversion over several years.', 'Stock compensation is non-cash but not free: it is paid by dilution, and often by the buybacks that offset it.'],
    assumptions: ['Interest is an operating cash flow, as under US GAAP. IFRS allows a choice.'],
  }),

  define({
    slug: 'inventory-valuation',
    about: 'Values cost of goods sold and closing inventory under FIFO, LIFO, and weighted average from the same purchases, and shows the tax effect of the choice.',
    inputs: { lots: rows('Purchases, oldest first', { date: { label: 'Date', type: 'date' }, units: { label: 'Units', type: 'number', min: 0 }, cost: { label: 'Unit cost', type: 'number', min: 0 } }, [{ date: '2026-01-05', units: 1500, cost: 36 }, { date: '2026-02-10', units: 950, cost: 37.5 }, { date: '2026-03-18', units: 1400, cost: 38 }, { date: '2026-05-06', units: 1700, cost: 40.5 }, { date: '2026-06-22', units: 1150, cost: 42 }], { maxRows: 24 }), sold: num('Units sold', 4200, { min: 0, step: 100 }), price: money('Selling price per unit', 58), tax: pct('Tax rate', 25) },
    presets: [{ name: 'Falling prices', values: { lots: [{ date: '2026-01-05', units: 1500, cost: 42 }, { date: '2026-03-01', units: 1500, cost: 38 }, { date: '2026-05-01', units: 1500, cost: 34 }] } }],
    compute: (v) => {
      const lots = [...v.lots].sort((a, b) => a.date.localeCompare(b.date));
      const units = lots.reduce((t, l) => t + l.units, 0);
      const total = lots.reduce((t, l) => t + l.units * l.cost, 0);
      if (above(v.sold, units)) throw new InputError(`Only ${n(units)} units were purchased.`, 'sold');
      if (units === 0) throw new InputError('Enter at least one purchase.', 'lots');
      const consume = (order: typeof lots) => { let left = v.sold; return order.map((l) => { const used = Math.min(left, l.units); left -= used; return { ...l, used, cost$: used * l.cost }; }); };
      const fifoLots = consume(lots);
      const cogs = { fifo: fifoLots.reduce((t, l) => t + l.cost$, 0), lifo: consume([...lots].reverse()).reduce((t, l) => t + l.cost$, 0), avg: (total / units) * v.sold };
      const deferred = near(cogs.lifo, cogs.fifo) ? 0 : ((cogs.lifo - cogs.fifo) * v.tax) / 100;
      const revenue = v.sold * v.price;
      const row = (label: string, c: number) => [label, c, total - c, revenue - c, ((revenue - c) * v.tax) / 100, revenue ? (revenue - c) / revenue : null];
      return {
        headline: m('cogs', 'Cost of goods sold (FIFO)', cogs.fifo, 'money'),
        metrics: [m('close', 'Closing inventory (FIFO)', total - cogs.fifo, 'money'), m('units', 'Units left', units - v.sold, 'int'), m('gp', 'Gross profit (FIFO)', revenue - cogs.fifo, 'money'), m('reserve', 'LIFO reserve', cogs.lifo - cogs.fifo, 'money', 'FIFO inventory minus LIFO inventory'), m('taxd', 'Tax deferred by using LIFO', deferred, 'money', deferred < 0 ? 'Negative: LIFO raises the tax bill here' : undefined), m('avg', 'Weighted average unit cost', total / units, 'money')],
        charts: [{ type: 'bar', title: 'Cost and closing inventory by method', x: { label: 'Method' }, y: { label: 'Amount', format: 'money0' }, categories: ['FIFO', 'Weighted average', 'LIFO'], series: [{ name: 'Cost of goods sold', values: [cogs.fifo, cogs.avg, cogs.lifo] }, { name: 'Closing inventory', values: [total - cogs.fifo, total - cogs.avg, total - cogs.lifo] }], stacked: true }],
        tables: [{ title: 'Method comparison', columns: [{ label: 'Method' }, { label: 'COGS', format: 'money' }, { label: 'Closing inventory', format: 'money' }, { label: 'Gross profit', format: 'money' }, { label: 'Tax', format: 'money' }, { label: 'Gross margin', format: 'pct' }], rows: [row('FIFO', cogs.fifo), row('Weighted average', cogs.avg), row('LIFO', cogs.lifo)] }, { title: 'FIFO layers', columns: [{ label: 'Purchased' }, { label: 'Units', format: 'int' }, { label: 'Unit cost', format: 'money' }, { label: 'Units sold', format: 'int' }, { label: 'Cost of units sold', format: 'money' }, { label: 'Units left', format: 'int' }], rows: fifoLots.map((l) => [l.date, l.units, l.cost, l.used, l.cost$, l.units - l.used]) }],
      };
    },
    formulas: [{ name: 'Identity', expr: 'Cost of goods available = COGS + Closing inventory' }, { name: 'LIFO reserve', expr: 'FIFO inventory - LIFO inventory' }],
    insights: ['When costs rise, FIFO shows higher profit and LIFO pays less tax. The cash is better under LIFO even though the earnings look worse.', 'To compare a US company on LIFO with a peer on FIFO, add the LIFO reserve back to inventory.'],
    assumptions: ['Periodic system: all purchases happen before the sales are costed.', 'US GAAP allows LIFO; IFRS and Ind AS do not. A US company that uses LIFO for tax must also use it in its accounts.'],
  }),

  define({
    slug: 'net-realizable-value',
    about: 'Tests whether inventory must be written down to what it can be sold for after the cost of repairing and selling it.',
    inputs: { units: int('Units', 100_000, { min: 1 }), cost: money('Carrying cost per unit', 52), price: money('Expected selling price per unit', 60), repair: money('Repair cost per defective unit', 20), selling: money('Selling cost per unit', 2), defective: pct('Defective share', 10) },
    presets: [{ name: 'Obsolete stock', values: { cost: 52, price: 48, defective: 25, repair: 12 } }],
    compute: (v) => {
      const bad = Math.round((v.units * v.defective) / 100);
      const good = v.units - bad;
      const [ng, nb] = [Math.max(0, v.price - v.selling), Math.max(0, v.price - v.selling - v.repair)];
      const total = good * ng + bad * nb;
      const book = v.units * v.cost;
      const short = (nrv: number) => (near(nrv, v.cost) ? 0 : Math.max(0, v.cost - nrv));
      const down = good * short(ng) + bad * short(nb);
      return {
        headline: m('nrv', 'Net realizable value', total, 'money0'),
        metrics: [m('book', 'Carrying cost', book, 'money0'), m('down', 'Write-down required', down, 'money0', undefined, down > 0 ? 'bad' : 'good'), m('carry', 'Value to report', book - down, 'money0'), m('ug', 'Per sound unit', ng, 'money'), m('ub', 'Per defective unit', nb, 'money'), m('bad', 'Defective units', bad, 'int')],
        verdict: down > 0 ? { tone: 'bad', title: 'Write the inventory down', text: `${n(down, 2)} must be charged to cost of goods sold this period.` } : { tone: 'good', title: 'No write-down', text: 'Every group can be sold for at least its carrying cost.' },
        charts: [{ type: 'bar', title: 'Cost against realizable value per unit', x: { label: 'Group' }, y: { label: 'Per unit', format: 'money' }, categories: ['Sound', 'Defective'], series: [{ name: 'Carrying cost', values: [v.cost, v.cost] }, { name: 'Net realizable value', values: [ng, nb] }] }],
        tables: [{ title: 'By group', columns: [{ label: 'Group' }, { label: 'Units', format: 'int' }, { label: 'NRV per unit', format: 'money' }, { label: 'NRV', format: 'money0' }, { label: 'Cost', format: 'money0' }, { label: 'Reported at', format: 'money0' }], rows: [['Sound', good, ng, good * ng, good * v.cost, good * Math.min(ng, v.cost)], ['Defective', bad, nb, bad * nb, bad * v.cost, bad * Math.min(nb, v.cost)]] }],
      };
    },
    formulas: [{ name: 'NRV', expr: 'Selling price - Cost to complete - Cost to sell' }, { name: 'Carrying value', expr: 'min(Cost, NRV)' }],
    insights: ['Test defective and sound units separately. Averaging them hides a write-down behind the profit on the good units.', 'A write-down cuts this year’s profit and raises next year’s margin, so check for it when margins jump.'],
    assumptions: ['Lower of cost and NRV, as in ASC 330 for FIFO and average cost, and IAS 2. US companies on LIFO or the retail method use lower of cost or market.', 'IFRS allows a reversal later. US GAAP does not.'],
  }),

  define({
    slug: 'depreciation',
    about: 'Builds a depreciation schedule under five methods, including the US tax system (MACRS) with bonus depreciation, and compares the tax shields.',
    inputs: { cost: money('Asset cost', 250_000, { min: 1 }), salvage: money('Salvage value', 25_000), life: int('Useful life', 7, { min: 1, max: 50 }, 'years'), method: choice('Method', 'sl', { sl: 'Straight line', ddb: 'Double declining balance', wdv: 'Declining balance (WDV)', syd: 'Sum of the years’ digits', uop: 'Units of production', macrs: 'US MACRS (tax)' }), rate: pct('Declining balance rate', 20, { min: 0.1, max: 99, when: (v) => v.method === 'wdv' }), cls: choice('MACRS class', '7', { 3: '3-year', 5: '5-year (computers, vehicles)', 7: '7-year (machinery, furniture)', 15: '15-year (land improvements)' }, { when: (v) => v.method === 'macrs' }), bonus: pct('Bonus depreciation', 0, { when: (v) => v.method === 'macrs', help: '100% is available for most qualified property acquired after January 19, 2025.' }), units: rows('Units produced', { units: { label: 'Units', type: 'number', min: 0 } }, [12000, 15000, 16000, 14000, 11000, 8000, 6000].map((units) => ({ units })), { minRows: 1, maxRows: 50, when: (v) => v.method === 'uop', help: 'One row per year. The total is the asset’s lifetime capacity.' }), tax: pct('Tax rate', 25), discount: pct('Discount rate for tax savings', 8, { min: 0 }) },
    presets: [{ name: 'MACRS 7-year', values: { method: 'macrs', cls: '7' } }, { name: '100% bonus', values: { method: 'macrs', cls: '7', bonus: 100 } }, { name: 'Double declining', values: { method: 'ddb' } }],
    compute: (v) => {
      if (v.salvage >= v.cost && v.method !== 'macrs') throw new InputError('Salvage value must be below the cost.', 'salvage');
      const MACRS: Record<string, number[]> = { 3: [33.33, 44.45, 14.81, 7.41], 5: [20, 32, 19.2, 11.52, 11.52, 5.76], 7: [14.29, 24.49, 17.49, 12.49, 8.93, 8.92, 8.93, 4.46], 15: [5, 9.5, 8.55, 7.7, 6.93, 6.23, 5.9, 5.9, 5.91, 5.9, 5.91, 5.9, 5.91, 5.9, 5.91, 2.95] };
      const base = v.cost - v.salvage;
      const schedule = (method: string): number[] => {
        if (method === 'sl') return range(1, v.life).map(() => base / v.life);
        if (method === 'syd') return range(1, v.life).map((t) => (base * (v.life - t + 1)) / ((v.life * (v.life + 1)) / 2));
        if (method === 'uop') { const total = v.units.reduce((t, u) => t + u.units, 0); if (!(total > 0)) throw new InputError('Enter some production.', 'units'); return v.units.map((u) => (base * u.units) / total); }
        if (method === 'macrs') return MACRS[v.cls].map((q, i) => v.cost * ((1 - v.bonus / 100) * (q / 100) + (i === 0 ? v.bonus / 100 : 0)));
        let book = v.cost;
        const rate = method === 'ddb' ? Math.min(1, 2 / v.life) : v.rate / 100;
        return range(1, v.life).map((t) => {
          // Double declining switches to straight line once that is faster,
          // so the asset reaches salvage on schedule.
          const straight = (book - v.salvage) / (v.life - t + 1);
          const d = Math.min(book - v.salvage, method === 'ddb' ? Math.max(book * rate, straight) : book * rate);
          book -= d;
          return d;
        });
      };
      const mine = schedule(v.method);
      let book = v.cost;
      const table = mine.map((d, i) => { const open = book; book -= d; return [i + 1, open, d, v.cost - book, book, (d * v.tax) / 100]; });
      const shield = (list: number[]) => list.reduce((t, d, i) => t + (d * v.tax) / 100 / (1 + v.discount / 100) ** (i + 1), 0);
      const compare = (base > 0 ? (['sl', 'syd', 'ddb', 'macrs'] as const) : (['macrs'] as const)).map((k) => ({ label: { sl: 'Straight line', syd: 'Sum of digits', ddb: 'Double declining', macrs: `MACRS ${v.cls}-year` }[k], list: schedule(k) }));
      const bookOf = (list: number[]) => { let b = v.cost; return [b, ...list.map((d) => (b -= d))]; };
      return {
        headline: m('first', 'First-year depreciation', mine[0], 'money'),
        metrics: [m('total', 'Total depreciation', mine.reduce((a, b) => a + b, 0), 'money'), m('end', 'Final book value', book, 'money'), m('years', 'Years on the schedule', mine.length, 'int'), m('shield', 'Present value of tax savings', shield(mine), 'money'), m('vs', 'Gain over straight line', base > 0 ? shield(mine) - shield(schedule('sl')) : null, 'money', base <= 0 ? 'Straight line needs a salvage value below the cost' : v.method === 'macrs' && v.salvage > 0 ? 'Includes the tax saved by writing off the salvage value, before any tax on resale' : undefined)],
        charts: [{ type: 'line', title: 'Book value by method', x: { label: 'Year', format: 'int' }, y: { label: 'Book value', format: 'money0', zero: true }, series: compare.map((c) => ({ name: c.label, points: bookOf(c.list).map((b, i): [number, number] => [i, Math.max(0, b)]) })) }, { type: 'bar', title: 'Annual depreciation, your method', x: { label: 'Year' }, y: { label: 'Depreciation', format: 'money0' }, categories: mine.map((_, i) => String(i + 1)), series: [{ name: 'Depreciation', values: mine }] }],
        tables: [{ title: 'Schedule', columns: [{ label: 'Year', format: 'int' }, { label: 'Opening book', format: 'money' }, { label: 'Depreciation', format: 'money' }, { label: 'Accumulated', format: 'money' }, { label: 'Closing book', format: 'money' }, { label: 'Tax saving', format: 'money' }], rows: table }],
        warnings: [...(v.method === 'macrs' ? [v.bonus === 100 ? 'MACRS ignores salvage value, and a 100% bonus deducts the full cost in the first year.' : `MACRS ignores salvage value and spreads ${v.bonus > 0 ? 'what the bonus leaves' : 'the cost'} over one more calendar year than its name because of the half-year convention.`] : []), ...(v.method === 'wdv' && book > v.salvage * 1.01 + 1 ? ['At this rate the asset is still above salvage value at the end of its life.'] : [])],
      };
    },
    formulas: [{ name: 'Straight line', expr: '(Cost - Salvage) / Life' }, { name: 'Double declining', expr: 'max(2/Life × Book, straight line on what is left)' }],
    insights: ['Among methods that end at salvage value, the choice changes only the timing of the expense, never the total. MACRS ignores salvage value and deducts the full cost.', 'US companies keep two sets of schedules: straight line for investors and MACRS for the IRS. The gap is the deferred tax liability.'],
    assumptions: ['MACRS uses the IRS half-year convention tables. Heavy fourth-quarter purchases require the mid-quarter tables.', 'Tax savings arrive at year end and the company has enough income to use them. Tax on a gain when the asset is sold is left out.'],
    sources: [{ label: 'IRS Publication 946, How to Depreciate Property', url: 'https://www.irs.gov/publications/p946' }],
  }),

  define({
    slug: 'market-concentration-hhi',
    about: 'Computes the Herfindahl-Hirschman Index and screens a merger against the thresholds US antitrust agencies apply.',
    inputs: { firms: rows('Firms', { name: { label: 'Firm', type: 'text' }, share: { label: 'Share %', type: 'number', min: 0, max: 100 } }, [{ name: 'Alpha', share: 28 }, { name: 'Beta', share: 21 }, { name: 'Gamma', share: 17 }, { name: 'Delta', share: 12 }, { name: 'Epsilon', share: 8 }], { minRows: 1, maxRows: 15 }), a: int('Merging firm, row', 2, { min: 1, max: 15 }), b: int('With firm, row', 4, { min: 1, max: 15 }), rest: choice('Unlisted share belongs to', 'small', { small: 'Many tiny firms', one: 'One more firm' }) },
    presets: [{ name: 'Fragmented market', values: { firms: [9, 8, 8, 7, 6, 6, 5, 5].map((share, i) => ({ name: `Firm ${i + 1}`, share })), a: 1, b: 2 } }, { name: 'Four to three', values: { firms: [32, 27, 23, 18].map((share, i) => ({ name: `Carrier ${i + 1}`, share })), a: 3, b: 4 } }],
    compute: (v) => {
      const total = v.firms.reduce((t, f) => t + f.share, 0);
      if (total > 100.01) throw new InputError(`Shares add up to ${n(total, 2)}%. They cannot exceed 100%.`, 'firms');
      if (v.a === v.b || v.a > v.firms.length || v.b > v.firms.length) throw new InputError('Choose two different rows from the list.', 'b');
      const [fa, fb] = [v.firms[v.a - 1], v.firms[v.b - 1]];
      const other = Math.max(0, 100 - total);
      const firms = v.rest === 'one' && other > 0.01 ? [...v.firms, { name: 'Unlisted firm', share: other }] : v.firms;
      const pre = firms.reduce((t, f) => t + f.share ** 2, 0);
      const delta = 2 * fa.share * fb.share;
      const post = pre + delta;
      const combined = fa.share + fb.share;
      const high = (h: number) => above(h, 1800);
      const presumed = above(delta, 100) && (high(post) || above(combined, 30));
      const band = (h: number) => (high(h) ? 'Highly concentrated' : atLeast(h, 1000) ? 'Moderately concentrated' : 'Unconcentrated');
      const cr4 = [...firms].sort((x, y) => y.share - x.share).slice(0, 4).reduce((t, f) => t + f.share, 0);
      return {
        headline: m('post', 'HHI after the merger', post, 'int'),
        metrics: [m('pre', 'HHI before', pre, 'int', band(pre)), m('delta', 'Change', delta, 'int'), m('share', 'Combined share', combined / 100, 'pct'), m('cr4', 'Four-firm concentration', cr4 / 100, 'pct'), m('eq', 'Equivalent number of equal firms', pre > 0 ? 10_000 / pre : null, 'num2'), m('band', 'Market after the merger', band(post), 'num')],
        verdict: presumed ? { tone: 'bad', title: 'Presumed to harm competition', text: high(post) ? 'The market would be highly concentrated and the index rises by more than 100.' : 'The merged firm would hold over 30% of the market and the index rises by more than 100.' } : { tone: 'good', title: 'Below the structural presumption', text: 'The agencies can still challenge the deal on other grounds, such as lost potential competition.' },
        charts: [{ type: 'bar', title: 'Contribution to the index', x: { label: 'Firm' }, y: { label: 'Share squared', format: 'int' }, categories: firms.map((f) => f.name), series: [{ name: 'Share²', values: firms.map((f) => f.share ** 2) }] }],
        tables: [{ title: 'Firms', columns: [{ label: 'Firm' }, { label: 'Share', format: 'pct' }, { label: 'Contribution', format: 'int' }], rows: firms.map((f) => [f.name, f.share / 100, f.share ** 2]), highlight: [v.a - 1, v.b - 1] }],
        warnings: other > 0.01 ? [`The listed firms cover ${n(total, 1)}% of the market. The rest is treated as ${v.rest === 'small' ? 'many tiny firms that add nothing to the index' : 'one more firm'}.`] : [],
      };
    },
    formulas: [{ name: 'HHI', expr: 'Σ (share in %)²' }, { name: 'Merger effect', expr: 'Δ = 2 × share_a × share_b' }],
    insights: ['The 2023 Merger Guidelines lowered the highly concentrated line from 2,500 to 1,800, so older textbooks and calculators clear deals the agencies would now challenge.', 'Market definition decides most cases. The same deal can score 900 nationally and 4,000 in one city.'],
    assumptions: ['A screen, not a legal conclusion.'],
    sources: [{ label: '2023 Merger Guidelines, US DOJ and FTC', url: 'https://www.justice.gov/atr/2023-merger-guidelines' }],
  }),
];
