// The words on the corporate finance pages must agree with their numbers.
// Expected values are hand arithmetic, definitions, or identities.

import { describe, expect, it } from 'vitest';
import { corporate } from '@/app/lib/simulations/defs/corporate';
import { defaultsOf, resolveValues } from '@/app/lib/simulations/fields';
import type { BarChart, LineChart, Result } from '@/app/lib/simulations/types';

function run(slug: string, input: Record<string, unknown> = {}): Result & { metric: (id: string) => Result['headline'] } {
  const d = corporate.find((x) => x.slug === slug)!;
  const { values, errors } = resolveValues(d.inputs, input);
  expect(errors).toEqual({});
  const result = d.compute({ ...defaultsOf(d.inputs), ...values });
  return Object.assign(result, { metric: (id: string) => [result.headline, ...result.metrics].find((x) => x.id === id)! });
}

describe('capital-budgeting', () => {
  const project = (label: string, cost: number, rate: number, y1: number, y2 = 0) => ({ label, cost, rate, y1, y2, y3: 0, y4: 0, y5: 0, y6: 0, y7: 0, y8: 0, option: 0 });
  it('claims a disagreement between IRR and NPV only when there is one', () => {
    // Both return 20%, so the rankings agree.
    expect(run('capital-budgeting', { projects: [project('Small', 100, 0, 120), project('Large', 200, 0, 240)] }).verdict!.text).not.toContain('IRR');
    // Same NPV of 20, at 20% and 10%: neither adds more.
    expect(run('capital-budgeting', { projects: [project('Small', 100, 0, 120), project('Large', 200, 0, 220)] }).verdict!.text).not.toContain('IRR');
    // 50% on 100 adds 50; 20% on 1,000 adds 200.
    const projects = [project('Small', 100, 0, 150), project('Large', 1000, 0, 1200)];
    expect(run('capital-budgeting', { projects }).verdict!.text).toBe('Small has the highest IRR, but Large adds more value. When they disagree, follow NPV.');
    // The larger one is out of reach, so the plan does not follow it.
    expect(run('capital-budgeting', { projects, budget: 500 }).verdict).toMatchObject({ title: 'Fund Small', text: expect.not.stringContaining('Large') });
  });
  it('a budget that equals the total cost funds every project', () => {
    for (const [a, b] of [[1.1, 2.2], [0.1, 0.2], [0.7, 0.1], [2.2, 4.4]]) {
      const r = run('capital-budgeting', { budget: Number((a + b).toFixed(1)), projects: [project('A', a, 0, 2 * a), project('B', b, 0, 2 * b)] });
      expect(r.verdict!.title, `${a} + ${b}`).toBe('Fund A, B');
      expect(r.headline.value).toBeCloseTo(a + b, 12);
    }
  });
  it('equal inflows that add up to the cost pay it back in the last year', () => {
    for (const part of [0.1, 0.7, 0.8, 1.1, 1.4]) {
      const even = { ...project('Even', Number((3 * part).toFixed(1)), 0, part, part), y3: part };
      expect(run('capital-budgeting', { projects: [even] }).tables![0].rows[0], String(part)).toContainEqual(expect.closeTo(3, 9));
    }
  });
  it('a project that earns exactly its discount rate breaks even', () => {
    // 10% on each cost, discounted at 10%.
    for (const cost of [100, 300, 700, 1100, 500_000]) {
      const r = run('capital-budgeting', { projects: [project('Even', cost, 10, cost * 0.1, cost * 1.1)] });
      expect(r.headline.value).toBe(0);
      expect(r.verdict!.title).toBe('Fund nothing');
      expect(r.tables![0].rows[0].at(-1)).toBe('Breaks even');
    }
  });
  it('does not promise an IRR to a project that never pays', () => {
    const r = run('capital-budgeting', { projects: [project('Sunk', 500_000, 10, 0)] });
    expect(r.tables![0].rows[0][4]).toBeNull();
    expect((r.charts![0] as LineChart).note).not.toContain('Each curve crosses zero');
  });
});

describe('earnings-per-share', () => {
  const result = (r: Result, label: string) => r.tables![0].rows.find((row) => row[0] === label)![4];
  it('a conversion that leaves EPS unchanged is neutral', () => {
    // 40M + 4M × 9/12 - 1.5M × 3/12 = 42.625M shares; (91.25M - 6M) / 42.625M = 2 = 6M / 3M.
    const r = run('earnings-per-share', { income: 91_250_000, options: 0, debtShares: 0, prefShares: 3_000_000 });
    expect(r.metric('basic').value).toBeCloseTo(2, 12);
    expect(result(r, 'Convertible preferred')).toBe('Neutral, excluded');
    expect(result(run('earnings-per-share'), 'Convertible preferred')).toBe('Antidilutive, excluded'); // 6M / 1M = 6 a share
  });
  it('has no dilution percentage without positive earnings, and does not call zero a loss', () => {
    const loss = run('earnings-per-share', { income: 0 });
    expect(loss.metric('dilution').value).toBeNull();
    expect(loss.warnings![0]).toContain('With a loss');
    const zero = run('earnings-per-share', { income: 6_000_000 });
    expect(zero.metric('dilution').value).toBeNull();
    expect(zero.warnings![0]).not.toContain('loss');
    expect(result(zero, 'Options (treasury stock)')).toBe('Neutral, excluded');
  });
});

describe('modigliani-miller', () => {
  it('debt is past the optimum only when more than 5% above it', () => {
    // sqrt(24% / 24%) is 1: the best debt is the unlevered value, 76 / 7.6% = 1,000.
    const at = (debt: number) => run('modigliani-miller', { ebit: 100, r0: 7.6, rd: 5, tax: 24, distress: 8, debt }).verdict!.title;
    expect([at(1050), at(1051), at(950), at(949)]).toEqual(['Close to the optimum', 'Past the optimum', 'Close to the optimum', 'Room for more debt']);
  });
  it('without taxes or distress cost, no mix of debt and equity is better', () => {
    for (const input of [{ theory: 'none' }, { theory: 'tax', tax: 0 }, { theory: 'tradeoff', tax: 0, distress: 0 }]) {
      const r = run('modigliani-miller', input);
      expect(r.metric('vl').value).toBeCloseTo(r.metric('vu').value as number, 9);
      expect(r.verdict!.title).toBe('Capital structure does not matter');
    }
  });
  it('does not call debt cheap when it costs more than the business earns', () => {
    const r = run('modigliani-miller', { theory: 'none', rd: 15 });
    expect(r.metric('re').value).toBeCloseTo(0.1 + (0.1 - 0.15) * (300 / 900), 12); // Proposition II
    expect(r.verdict!.text).not.toMatch(/cheaper/i);
  });
  it('finds the peak where the marginal tax shield equals the marginal distress cost', () => {
    // T = 3h(D / V)², so D = 900 × √(0.25 / 1.8).
    expect(run('modigliani-miller').metric('opt').value).toBeCloseTo(900 * Math.sqrt(0.25 / 1.8), 9);
    // A mild distress cost moves the peak past 90% leverage: 900 × √(0.25 / 0.3).
    expect(run('modigliani-miller', { distress: 10 }).metric('opt').value).toBeCloseTo(900 * Math.sqrt(0.25 / 0.3), 9);
  });
  it('reports no peak when value rises with every unit of debt', () => {
    for (const distress of [0, 5]) {
      const r = run('modigliani-miller', { distress });
      expect(r.metric('opt').value).toBeNull();
      expect(r.metric('optl').value).toBeNull();
      expect(r.verdict!.title).toBe('More debt is always better at these inputs');
    }
  });
  it('with distress cost and no tax to save, the best debt is none', () => {
    const r = run('modigliani-miller', { tax: 0 });
    expect(r.metric('opt').value).toBe(0);
    expect(r.verdict).toMatchObject({ title: 'Past the optimum', text: expect.stringContaining('no debt') });
    expect(run('modigliani-miller', { tax: 0, debt: 0 }).verdict!.title).toBe('Close to the optimum');
  });
});

describe('altman-z-score', () => {
  it('a score on a cutoff is in the gray zone', () => {
    // 0 + 1.4 × 0.38 + 3.3 × 0.1 + 0.6 × 0.2 + 0.828 = 1.81
    const base = { ca: 260, cl: 260, ta: 1000, tl: 500, re: 380, ebit: 100, mve: 100 };
    expect(run('altman-z-score', { ...base, sales: 828 }).verdict!.title).toBe('Gray zone');
    expect(run('altman-z-score', { ...base, sales: 827 }).verdict!.title).toBe('Distress zone');
    // 1.18 more from sales reaches 2.99.
    expect(run('altman-z-score', { ...base, sales: 2008 }).verdict!.title).toBe('Gray zone');
    expect(run('altman-z-score', { ...base, sales: 2009 }).verdict!.title).toBe('Safe zone');
  });
});

it('piotroski-f-score: a company that only grew has improved nothing', () => {
  // Every line grew by a third, so each ratio is what it was. Four signals
  // remain: a profit, a cash flow, cash above profit, and no new shares.
  const items: [string, number, number][] = [['Revenue', 4.4, 3.3], ['Cost of goods sold', 2.8, 2.1], ['Net income', 0.4, 0.3], ['Operating cash flow', 0.8, 0.6], ['Total assets, year end', 16 / 3, 4], ['Total assets, year start', 4, 3], ['Current assets', 1.2, 0.9], ['Current liabilities', 0.8, 0.6], ['Long-term debt', 1.6, 1.2], ['Shares outstanding', 7, 7]];
  const r = run('piotroski-f-score', { data: items.map(([label, current, prior]) => ({ label, current, prior })) });
  expect(r.tables![0].rows.filter((row) => row[3] === 'Pass').map((row) => row[1])).toEqual(['Positive return on assets', 'Positive operating cash flow', 'Cash flow exceeds earnings', 'No new shares issued']);
  expect(r.headline.value).toBe(4);
});

describe('dupont-analysis', () => {
  it('warns only when a burden ratio is undefined', () => {
    // 450 - 250 - 200 = 0: no profit, but both burdens have a positive base.
    const zero = run('dupont-analysis', { ebit: 450 });
    expect(zero.metric('taxb').value).toBe(0);
    expect(zero.metric('intb').value).toBeCloseTo(200 / 450, 12);
    expect(zero.warnings).toEqual([]);
    const even = run('dupont-analysis', { ebit: 250 }); // pre-tax income is zero
    expect(even.metric('taxb').value).toBeNull();
    expect(even.warnings).toHaveLength(1);
    expect(even.warnings![0]).not.toContain('negative');
  });
});

describe('ratio-analysis', () => {
  it('has no multiple of an EBITDA of zero', () => {
    for (const [a, b] of [[0.1, 0.3], [1.1, 2.2], [0.1, 0.7], [2.2, 4.4]]) {
      const income = [['Revenue', 10, Number((a + b).toFixed(1))], ['Cost of goods sold', 5, a], ['Operating expenses', 1, b], ['Depreciation', 0, 0], ['Interest', 0, 0], ['Tax', 0, 0]].map(([label, y2, y3]) => ({ label, y2, y3 }));
      const row = run('ratio-analysis', { income }).tables!.find((x) => x.title === 'Solvency')!.rows.find((x) => x[0] === 'Debt / EBITDA')!;
      expect(row.slice(2), `${a} + ${b}`).toEqual(['-', '-']);
    }
  });
  const balance = (rows: [number, number, number][]) => ['Cash', 'Receivables', 'Inventory', 'Property', 'Payables', 'Short-term debt', 'Long-term debt'].map((label, i) => ({ label, y1: rows[i][0], y2: rows[i][1], y3: rows[i][2] }));
  const income = (rows: [number, number][]) => ['Revenue', 'Cost of goods sold', 'Operating expenses', 'Depreciation', 'Interest', 'Tax'].map((label, i) => ({ label, y2: rows[i][0], y3: rows[i][1] }));
  const direction = (r: Result, label: string) => r.tables!.flatMap((t) => t.rows).find((row) => row[0] === label)![3];
  const steady: [number, number, number][] = [[50, 50, 50], [100, 100, 100], [100, 100, 100], [500, 500, 500], [80, 80, 80], [20, 20, 20], [200, 200, 200]];
  const cash = (y2: number, y3: number): [number, number, number][] => [[y2, y2, y3], ...steady.slice(1)];
  const year: [number, number][] = [[1000, 1000], [700, 700], [150, 150], [50, 50], [10, 10], [35, 35]];
  it('does not judge net debt to EBITDA between two years of net cash', () => {
    // Debt is 220. Net cash falls from 180 to 130 while EBITDA falls from 200 to 100.
    const r = run('ratio-analysis', { balance: balance(cash(400, 350)), income: income([[1000, 900], ...year.slice(1)]) });
    expect(direction(r, 'Net debt / EBITDA')).toBe('Lower');
    // From net debt to net cash is an improvement whatever EBITDA does.
    expect(direction(run('ratio-analysis', { balance: balance(cash(50, 400)), income: income(year) }), 'Net debt / EBITDA')).toBe('Improved');
  });
  it('does not praise a loss for being spread over more interest', () => {
    // EBIT is -100 in both years and interest rises from 20 to 50: -5x to -2x.
    const r = run('ratio-analysis', { income: income([[1000, 1000], [900, 900], [200, 200], [50, 50], [20, 50], [0, 0]]), balance: balance(steady) });
    expect(direction(r, 'Interest coverage (EBIT)')).toBe('Higher');
  });
  it('two identical years are unchanged, not worse', () => {
    const r = run('ratio-analysis', { balance: balance(steady), income: income(year) });
    expect(r.verdict).toMatchObject({ tone: 'neutral', title: expect.stringMatching(/^0 of/) });
  });
  it('a year in which everything grows by the same factor changes no ratio', () => {
    const k = [1, 1.1, 1.1 ** 2];
    const r = run('ratio-analysis', { balance: balance(steady.map(([x]) => k.map((f) => x * f) as [number, number, number])), income: income(year.map(([x]) => [x * k[1], x * k[2]])) });
    expect(new Set(r.tables!.flatMap((t) => t.rows.map((row) => row[3])))).toEqual(new Set(['Unchanged']));
  });
});

describe('a price equal to the value is neither good nor bad', () => {
  it('dividend discount model: 2 forever at 10% is 20', () => {
    const input = { d0: 2, ke: 10, terminal: 0, stages: [{ years: 1, g: 0 }] };
    expect(run('dividend-discount-model', { ...input, price: 20 }).metric('upside').tone).toBe('neutral');
    expect(run('dividend-discount-model', { ...input, price: 21 }).metric('upside').tone).toBe('bad');
  });
  it('Gordon growth: 2 forever at 10% is 20', () => {
    for (const [price, tone] of [[19, 'good'], [20, 'neutral'], [21, 'bad']] as const) expect(run('gordon-growth-model', { d0: 2, ke: 10, g: 0, price }).metric('up').tone).toBe(tone);
  });
});

describe('pvgo', () => {
  it('a price equal to the no-growth value pays nothing for growth', () => {
    const r = run('pvgo', { price: 11, eps: 0.66, ke: 6 }); // 0.66 / 0.06 = 11
    expect(r.headline.value).toBe(0);
    expect(r.verdict).toMatchObject({ tone: 'neutral', title: 'Nothing is paid for growth' });
  });
  it('says what growth does at each return on new investment', () => {
    for (const [roe, words] of [[8, 'destroys value'], [9, 'adds no value'], [10, 'adds value']] as const) expect(run('pvgo', { roe, ke: 9 }).verdict!.text).toContain(words);
    // With everything paid out, the Gordon value is the no-growth value.
    const paid = run('pvgo', { payout: 100, roe: 5 });
    expect(paid.metric('model').value).toBeCloseTo(paid.metric('base').value as number, 9);
    expect(paid.verdict!.text).toContain('nothing is reinvested');
  });
});

describe('economic-value-added', () => {
  it('covering the capital charge exactly is neutral, and zero profit is breaking even', () => {
    const even = run('economic-value-added', { ebit: 288 }); // 288 × 0.75 = 216 = 9% of 2,400
    expect(even.headline).toMatchObject({ value: 0, tone: 'neutral' });
    expect(even.verdict).toMatchObject({ tone: 'neutral', title: 'Covering its cost of capital' });
    expect(run('economic-value-added', { ebit: 0 }).verdict!.text).toBe('The business only breaks even after tax, when it needs a profit of 216 to satisfy its investors.');
  });
  it('keeps the decimals of a company entered in billions', () => {
    // 0.2 × 0.75 = 0.15 against 9% of 2.4 = 0.216
    expect(run('economic-value-added', { ebit: 0.2, capital: 2.4 }).verdict!.text).toBe('The business reports a profit of 0.15 but needs 0.22 to satisfy its investors.');
  });
});

describe('net-cash-flow', () => {
  it('spending exactly what there is leaves zero, not a deficit', () => {
    const still = { ni: 0, da: 0, sbc: 0, nwc: 0, capex: 0, acq: 0, sales: 0, issue: 0, repay: 0, equity: 0, buyback: 0, div: 0 };
    for (const [buyback, div] of [[0.1, 0.2], [1.1, 2.2], [0.7, 2.2], [4.4, 7.7]]) {
      const open = Number((buyback + div).toFixed(1));
      const r = run('net-cash-flow', { ...still, open, buyback, div });
      expect([r.metric('close').value, r.warnings], `${buyback} + ${div}`).toEqual([0, []]);
      // The same amounts earned and tied up in working capital: no cash was used.
      expect(run('net-cash-flow', { ...still, ni: buyback, da: div, nwc: open }).metric('cfo').value).toBe(0);
    }
  });
  const flows = (cfo: number, cfi: number, cff: number) => run('net-cash-flow', { ni: cfo, da: 0, sbc: 0, nwc: 0, capex: Math.max(0, -cfi), acq: 0, sales: Math.max(0, cfi), issue: Math.max(0, cff), repay: 0, equity: 0, buyback: 0, div: Math.max(0, -cff) });
  it.each([
    [625, -275, -195, 'Mature and self-funding'],
    [625, -275, 0, 'Mature and self-funding'],
    [75, -965, -345, 'Outspending its cash flow'], // cash falls by 1,235
    [75, -965, 0, 'Outspending its cash flow'],
    [500, -100, -600, 'Returning more than it has left'],
    [75, -965, 900, 'Growing faster than it can fund'],
    [1045, -75, 155, 'Self-funding, and raising money too'],
    [500, 100, -300, 'Shrinking or restructuring'],
    [500, 100, 300, 'Building cash'],
    [-57, -12, 150, 'Funded by investors'],
    [-57, 0, 150, 'Funded by investors'], // no assets sold
    [-57, -12, 20, 'Burning cash'],
    [-57, -12, 0, 'Drawing down cash'],
    [-57, 40, 20, 'Under stress'],
    [-57, 40, -20, 'Liquidating'],
  ])('%d, %d, %d reads "%s"', (cfo, cfi, cff, title) => {
    const r = flows(cfo, cfi, cff);
    expect(r.headline.value).toBe(cfo + cfi + cff);
    expect(r.verdict!.title).toBe(title);
    if (cff === 0) expect(r.verdict!.text).not.toContain('return cash');
  });
  it('flows that cancel leave cash unchanged', () => expect(flows(0.3, -0.1, -0.2).headline).toMatchObject({ value: 0, tone: 'neutral' }));
});

describe('inventory-valuation', () => {
  it('the whole stock can be sold', () => {
    const lots = [{ date: '2026-01-05', units: 0.1, cost: 30 }, { date: '2026-02-10', units: 0.7, cost: 40 }];
    expect(run('inventory-valuation', { lots, sold: 0.8 }).headline.value).toBeCloseTo(0.1 * 30 + 0.7 * 40, 12);
    expect(() => run('inventory-valuation', { lots, sold: 0.9 })).toThrow('Only 0.8 units were purchased.');
  });
  it('says that LIFO raises tax when costs fall', () => {
    const lots = [42, 38, 34].map((cost, i) => ({ date: `2026-0${i + 1}-05`, units: 1500, cost }));
    // FIFO sells 1500 at 42, 1500 at 38, and 1200 at 34; LIFO the reverse. The gap is 300 × 8 = 2,400, taxed at 25%.
    const falling = run('inventory-valuation', { lots }).metric('taxd');
    expect(falling.value).toBeCloseTo(-600, 9);
    expect(falling.hint).toContain('LIFO raises the tax bill');
    expect(run('inventory-valuation').metric('taxd').hint).toBeUndefined();
    expect(run('inventory-valuation', { lots: lots.map((l) => ({ ...l, cost: 36.1 })) }).metric('taxd')).toMatchObject({ value: 0 });
  });
});

describe('net-realizable-value', () => {
  it('goods worth exactly their cost need no write-down', () => {
    const r = run('net-realizable-value', { cost: 50.02, price: 52.12, selling: 2.1, defective: 0 });
    expect(r.metric('down').value).toBe(0);
    expect(r.verdict!.title).toBe('No write-down');
  });
});

describe('depreciation', () => {
  it('describes where the bonus puts the cost', () => {
    const full = run('depreciation', { method: 'macrs', bonus: 100 });
    expect(full.headline.value).toBe(250_000);
    expect(full.warnings![0]).toContain('full cost in the first year');
    expect(run('depreciation', { method: 'macrs', bonus: 40 }).warnings![0]).toContain('spreads what the bonus leaves');
    expect(run('depreciation', { method: 'macrs' }).warnings![0]).toContain('spreads the cost');
  });
  it('says when part of the gain over straight line is the salvage value', () => {
    expect(run('depreciation', { method: 'macrs' }).metric('vs').hint).toContain('salvage value');
    expect(run('depreciation', { method: 'macrs', salvage: 0 }).metric('vs').hint).toBeUndefined();
  });
});

describe('market-concentration-hhi', () => {
  it('counts the unlisted firm everywhere when it is one firm', () => {
    const r = run('market-concentration-hhi', { rest: 'one' }); // 28, 21, 17, 12, 8, and 14 unlisted
    expect(r.metric('cr4').value).toBeCloseTo(0.8, 12);
    expect(r.metric('pre').value).toBe(28 ** 2 + 21 ** 2 + 17 ** 2 + 12 ** 2 + 8 ** 2 + 14 ** 2);
    expect((r.charts![0] as BarChart).series[0].values.reduce((a, b) => a + b, 0)).toBe(r.metric('pre').value);
    expect(run('market-concentration-hhi').metric('cr4').value).toBeCloseTo(0.78, 12);
  });
  it('an index of exactly 1,800 is not above the line', () => {
    // (9 + 9)² + 9.6² + 37.2² = 324 + 92.16 + 1,383.84 = 1,800
    const at = (last: number) => run('market-concentration-hhi', { firms: [9, 9, 9.6, last].map((share, i) => ({ name: String(i), share })), a: 1, b: 2 });
    expect(at(37.2).verdict!.tone).toBe('good');
    expect(at(37.2).metric('band').value).toBe('Moderately concentrated');
    expect(at(37.3).verdict!.tone).toBe('bad');
  });
});
