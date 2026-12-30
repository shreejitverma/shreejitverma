import { choice, int, money, num, pct, type NumberField } from '../fields';
import { linspace, metric as m, n, p } from '../format';
import { DAYS_PER, hpyFrom, yieldsFromHpy, type YieldKind, type YieldSet } from '../math/finance';
import { InputError, define, type AnyDefinition, type Metric, type Result } from '../types';

const NAMES: Record<YieldKind, { name: string; short: string; hint: string }> = {
  hpy: { name: 'Holding period yield', short: 'HPY', hint: 'Return over the holding period, not annualized' },
  eay: { name: 'Effective annual yield', short: 'EAY', hint: 'Compounded, 365-day year' },
  bey: { name: 'Bond equivalent yield', short: 'BEY', hint: 'Twice the semiannual effective yield, how US Treasuries are quoted' },
  mmy: { name: 'Money market yield', short: 'MMY', hint: 'Simple interest on price, 360-day year' },
  bdy: { name: 'Bank discount yield', short: 'BDY', hint: 'Discount from face value, 360-day year, how US T-bills are quoted' },
};
const KINDS = Object.keys(NAMES) as YieldKind[];
const UNITS = { days: 'Days', weeks: 'Weeks', months: 'Months', quarters: 'Quarters', years: 'Years' } as const;

function toDays(value: number, unit: keyof typeof UNITS): number {
  const days = value * DAYS_PER[unit];
  if (days > 36_525) throw new InputError('Keep each period under 100 years.');
  return days;
}
const yieldMetric = (kind: YieldKind, value: number): Metric => m(kind, NAMES[kind].name, value, 'pct4', NAMES[kind].hint);

// A return for a worked step, with enough digits that one near 0% or -100%
// still gives the printed answer.
const exact = (x: number) => p(x, Math.min(16, Math.max(4, 1 - Math.floor(Math.log10(Math.min(Math.abs(x), 1 + x))))));

const FORMULAS = [
  { name: 'EAY', expr: '(1 + HPY)^(365/t) - 1' },
  { name: 'BEY', expr: '2 × [(1 + EAY)^½ - 1]' },
  { name: 'MMY', expr: 'HPY × 360 / t' },
  { name: 'BDY', expr: '(Discount / Face) × 360 / t' },
];
const INSIGHTS = [
  'The bank discount yield understates the return twice: it divides by face value instead of price, and it uses a 360-day year.',
  'Compare securities on EAY. HPY ignores how long you wait, and the other three are quoting conventions.',
];
const ASSUMPTIONS = ['No cash flows before maturity unless you add one.', 'Months and quarters convert at 365/12 and 365/4 days. Enter days for an exact trade.'];

function steps(set: YieldSet, days: number): NonNullable<Result['steps']> {
  return [
    { label: 'EAY', formula: FORMULAS[0].expr, calc: `(1 + ${exact(set.hpy)})^(365/${n(days)}) - 1 = ${p(set.eay, 4)}` },
    { label: 'BEY', formula: FORMULAS[1].expr, calc: `2 × [(1 + ${exact(set.eay)})^½ - 1] = ${p(set.bey, 4)}` },
    { label: 'MMY', formula: FORMULAS[2].expr, calc: `${exact(set.hpy)} × 360 / ${n(days)} = ${p(set.mmy, 4)}` },
    { label: 'BDY', formula: 'MMY / (1 + HPY)', calc: `${p(set.mmy, 4)} / (1 + ${exact(set.hpy)}) = ${p(set.bdy, 4)}` },
  ];
}

// Every annualized convention, for one return, across horizons.
function horizonChart(eay: number, maxDays: number): NonNullable<Result['charts']>[number] {
  const horizons = linspace(7, Math.max(365, Math.min(maxDays, 3650)), 60);
  return {
    type: 'line', title: 'The same effective return, quoted four ways', x: { label: 'Days to maturity', format: 'int' }, y: { label: 'Quoted yield', format: 'pct' },
    series: (['eay', 'bey', 'mmy', 'bdy'] as const).map((kind) => ({ name: NAMES[kind].short, points: horizons.map((d) => { const y = yieldsFromHpy((1 + eay) ** (d / 365) - 1, d)[kind]; return [d, Number.isFinite(y) ? y : null]; }) })),
    note: 'Holds the effective annual yield constant and restates it at each maturity.',
  };
}

function result(set: YieldSet, days: number, from: YieldKind | null, extra: Metric[] = [], second?: number): Result {
  if (!(set.hpy > -1)) throw new InputError('These inputs imply losing the whole investment or more. Check the yield and the period.');
  const targets = KINDS.filter((k) => k !== from);
  const lead: YieldKind = from === 'eay' ? 'hpy' : 'eay';
  const other = second ? yieldsFromHpy((1 + set.eay) ** (second / 365) - 1, second) : null;
  if ([set, other].some((y) => y && KINDS.some((k) => !Number.isFinite(y[k])))) throw new InputError('This return is too extreme to annualize. Lengthen the period or check the prices.');
  return {
    headline: yieldMetric(lead, set[lead]),
    metrics: [...targets.filter((k) => k !== lead).map((k) => yieldMetric(k, set[k])), ...extra],
    charts: [horizonChart(set.eay, days * 1.5)],
    ...(other ? { tables: [{ title: 'Same effective yield over a different holding period', columns: [{ label: 'Convention' }, { label: `${n(days)} days`, format: 'pct4' as const }, { label: `${n(second!)} days`, format: 'pct4' as const }], rows: KINDS.map((k) => [NAMES[k].name, set[k], other[k]]) }] } : {}),
    steps: steps(set, days),
  };
}

const period = (value: number) => num('Holding period', value, { min: 0.01, max: 36500, step: 1 });
const period2 = (value: number) => num('Compare with a period of', value, { min: 0.01, max: 36500, step: 1, help: 'Restates the same effective annual yield for a security with a different life.' });
const yieldInput = (kind: YieldKind, value: number): NumberField => pct(NAMES[kind].name, value, { min: -99, max: 1000, step: 0.05, help: NAMES[kind].hint });

function converter(slug: string, kind: YieldKind, value: number, days: number, about: string): AnyDefinition {
  return define({
    slug, about,
    inputs: { rate: yieldInput(kind, value), t: period(days), unit: choice('Period unit', 'days', UNITS), t2: period2(kind === 'hpy' ? 180 : 91), unit2: choice('Comparison unit', 'days', UNITS) },
    presets: [{ name: '4-week bill', values: { t: 28, unit: 'days' } }, { name: '13-week bill', values: { t: 91, unit: 'days' } }, { name: '26-week bill', values: { t: 182, unit: 'days' } }],
    compute: (v) => {
      const days = toDays(v.t, v.unit);
      const rate = v.rate / 100;
      if (kind === 'bdy' && (rate * days) / 360 >= 1) throw new InputError('This discount is larger than the face value. Lower the yield or shorten the period.', 'rate');
      return result(yieldsFromHpy(hpyFrom(kind, rate, days), days), days, kind, [], toDays(v.t2, v.unit2));
    },
    formulas: FORMULAS, insights: INSIGHTS, assumptions: ASSUMPTIONS,
  });
}

export const yields = [
  converter('holding-period-yield', 'hpy', 1.1, 91, 'Turns a raw holding period return into the four annualized conventions the money market and bond desks quote.'),
  converter('effective-annual-yield', 'eay', 4.5, 91, 'Starts from the effective annual yield, the only convention that compares fairly across maturities, and restates it in the quoting conventions.'),
  converter('bank-discount-yield', 'bdy', 4.2, 91, 'Converts the discount rate quoted on US Treasury bills into the yields that actually measure return.'),
  converter('bond-equivalent-yield', 'bey', 4.3, 182, 'Restates a semiannual bond equivalent yield, the convention for US Treasuries, as effective and money market yields.'),
  converter('money-market-yield', 'mmy', 4.4, 91, 'Converts an actual/360 simple yield, the convention for CDs, repo, and SOFR, into the other forms.'),

  define({
    slug: 'purchase-price-yields',
    about: 'Works out the yield on a short-term investment from what you paid, what you received, and how long you held it.',
    inputs: { buy: money('Purchase price', 9875, { min: 0.01 }), sell: money('Sale or maturity price', 10000), income: money('Income received at the end', 0), t: period(91), unit: choice('Period unit', 'days', UNITS), t2: period2(180), unit2: choice('Comparison unit', 'days', UNITS) },
    presets: [{ name: 'T-bill held to maturity', values: { buy: 9875, sell: 10000, income: 0, t: 91 } }, { name: 'Six-month CD', values: { buy: 25000, sell: 25000, income: 540, t: 182 } }],
    compute: (v) => {
      const days = toDays(v.t, v.unit);
      const hpy = (v.sell + v.income) / v.buy - 1;
      const base = result(yieldsFromHpy(hpy, days), days, null, [], toDays(v.t2, v.unit2));
      return { ...base, metrics: [...base.metrics, m('gain', 'Gain', v.sell + v.income - v.buy, 'money')], steps: [{ label: 'HPY', formula: '(Sale + Income) / Purchase - 1', calc: `(${n(v.sell)} + ${n(v.income)}) / ${n(v.buy)} - 1 = ${exact(hpy)}` }, ...base.steps!] };
    },
    formulas: [{ name: 'HPY', expr: '(P₁ - P₀ + CF) / P₀' }, ...FORMULAS], insights: INSIGHTS, assumptions: [...ASSUMPTIONS, 'Bank discount yield treats the final value as face value.'],
  }),

  define({
    slug: 'quoted-price-yields',
    about: 'US Treasury bills trade on a discount rate. This takes the rate as a futures-style price, 100 minus the rate, and turns it into the invoice price and every yield convention.',
    inputs: { quote: num('Quoted price', 95.8, { min: 0.01, max: 100, step: 0.05, help: '100 minus the annualized discount rate, as T-bill futures are quoted. Dealers quote the discount rate itself: 4.2, not 95.8.' }), days: int('Days to maturity', 91, { min: 1, max: 360 }), face: money('Face value', 10000, { min: 1 }), t2: period2(182), unit2: choice('Comparison unit', 'days', UNITS) },
    presets: [{ name: '13-week bill', values: { quote: 95.8, days: 91 } }, { name: '26-week bill', values: { quote: 96, days: 182 } }],
    compute: (v) => {
      const discount = (100 - v.quote) / 100;
      const price = 1 - (discount * v.days) / 360;
      if (!(price > 0)) throw new InputError('The discount is larger than the face value. Raise the quote or shorten the maturity.', 'quote');
      const base = result(yieldsFromHpy(1 / price - 1, v.days), v.days, null, [], toDays(v.t2, v.unit2));
      return { ...base, metrics: [m('price', 'Purchase price', price * v.face, 'money'), m('disc', 'Discount', (1 - price) * v.face, 'money'), ...base.metrics], steps: [{ label: 'Purchase price', formula: 'Face × [1 - d × t / 360]', calc: `${n(v.face)} × [1 - ${p(discount, 4)} × ${v.days} / 360] = ${n(price * v.face)}` }, ...base.steps!] };
    },
    formulas: [{ name: 'Discount rate', expr: 'd = (100 - Quote) / 100' }, { name: 'Price', expr: 'P = Face × (1 - d × t / 360)' }, ...FORMULAS], insights: ['A quote of 95.80 does not mean you pay 95.80. For a 91-day bill you pay about 98.94.', ...INSIGHTS], assumptions: ['Face value is repaid in full at maturity.'],
  }),

  define({
    slug: 'yield-converter',
    about: 'One converter for all five conventions. Enter any quoted yield and its period to get the other four.',
    inputs: { rate: pct('Quoted yield', 4.25, { min: -99, max: 1000, step: 0.05 }), kind: choice('Quoted as', 'bdy', { hpy: 'Holding period (HPY)', eay: 'Effective annual (EAY)', bey: 'Bond equivalent (BEY)', mmy: 'Money market (MMY)', bdy: 'Bank discount (BDY)' }), t: period(91), unit: choice('Period unit', 'days', UNITS) },
    presets: [{ name: 'T-bill discount rate', values: { rate: 4.25, kind: 'bdy', t: 91 } }, { name: 'Commercial paper', values: { rate: 4.6, kind: 'bdy', t: 30 } }, { name: 'High-yield savings APY', values: { rate: 4.1, kind: 'eay', t: 365 } }],
    compute: (v) => {
      const days = toDays(v.t, v.unit);
      if (v.kind === 'bdy' && (v.rate / 100) * (days / 360) >= 1) throw new InputError('This discount is larger than the face value.', 'rate');
      return result(yieldsFromHpy(hpyFrom(v.kind, v.rate / 100, days), days), days, v.kind);
    },
    formulas: FORMULAS, insights: INSIGHTS, assumptions: ASSUMPTIONS,
  }),

  define({
    slug: 'compounding-converter',
    about: 'Converts a nominal rate between compounding frequencies so they describe the same growth, from annual to continuous.',
    inputs: { rate: pct('Nominal annual rate', 6, { min: -50, max: 500, step: 0.1 }), from: choice('Compounded', '12', { 1: 'Annually', 2: 'Semiannually', 4: 'Quarterly', 12: 'Monthly', 52: 'Weekly', 365: 'Daily', inf: 'Continuously' }), amount: money('Amount', 10000), t: num('Years', 10, { min: 0.01, max: 100, step: 1 }) },
    presets: [{ name: 'Credit card, daily', values: { rate: 24, from: '365', amount: 5000, t: 1 } }, { name: 'Mortgage, monthly', values: { rate: 6.5, from: '12' } }, { name: 'Model input, continuous', values: { rate: 4.4, from: 'inf' } }],
    compute: (v) => {
      const labels = { 1: 'Annual', 2: 'Semiannual', 4: 'Quarterly', 12: 'Monthly', 52: 'Weekly', 365: 'Daily' } as const;
      const r = v.rate / 100;
      const continuous = v.from === 'inf' ? r : Number(v.from) * Math.log1p(r / Number(v.from));
      if (!Number.isFinite(continuous)) throw new InputError('This rate loses the whole balance in one period.', 'rate');
      const effective = Math.expm1(continuous);
      const equivalents = Object.entries(labels).map(([k, label]) => ({ k, label, rate: Number(k) * Math.expm1(continuous / Number(k)) }));
      const horizon = linspace(0, v.t, 41);
      return {
        headline: m('eay', 'Effective annual rate (APY)', effective, 'pct4'),
        metrics: [...equivalents.map((e) => m(`f${e.k}`, `${e.label} nominal rate`, e.rate, 'pct4')), m('cont', 'Continuous rate', continuous, 'pct4'), m('fv', `Value after ${n(v.t)} years`, v.amount * Math.exp(continuous * v.t), 'money')],
        charts: [{ type: 'line', title: 'Compound growth against simple interest', x: { label: 'Years', format: 'num' }, y: { label: 'Value', format: 'money0' }, series: [{ name: 'Compounded as quoted', points: horizon.map((t) => [t, v.amount * Math.exp(continuous * t)]) }, { name: 'Simple interest', points: horizon.map((t) => [t, v.amount * (1 + r * t)]) }] }],
        steps: [{ label: 'Effective rate', formula: v.from === 'inf' ? 'e^r - 1' : '(1 + r/m)^m - 1', calc: p(effective, 4) }, { label: 'Continuous rate', formula: 'ln(1 + EAR)', calc: p(continuous, 4) }],
      };
    },
    formulas: [{ name: 'Effective', expr: '(1 + r/m)^m - 1' }, { name: 'Continuous', expr: 'r_c = m ln(1 + r/m)' }],
    insights: ['In US lending, APR is the nominal rate and APY is the effective one. Lenders advertise APR on loans and APY on savings because each looks better that way.', 'Compounding frequency matters more as the rate rises: at 5% daily beats annual by 13 basis points, at 24% by over 3 points.'],
    assumptions: ['The rate is constant and interest is reinvested at the same rate.'],
  }),
];
