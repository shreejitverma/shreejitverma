// US federal tax parameters by tax year. 2026: Rev. Proc. 2025-32. 2027:
// Rev. Proc. 2026-35, checked against the published tables. Retirement plan
// limits: IRS Notice 2026-66 and its predecessor. Wage base: SSA.
// Add a year here when the IRS publishes it (usually October and November).

export const FILING = { single: 'Single', joint: 'Married filing jointly', head: 'Head of household' } as const;
export type Filing = keyof typeof FILING;
export const TAX_YEARS = { 2027: '2027', 2026: '2026' } as const;

export const BRACKET_RATES = [0.1, 0.12, 0.22, 0.24, 0.32, 0.35, 0.37];

interface TaxYear {
  brackets: Record<Filing, number[]>; // upper edge of each bracket but the last
  standard: Record<Filing, number>;
  gains: Record<Filing, [zeroTo: number, fifteenTo: number]>; // taxable income
  wageBase: number;
  deferral: number; // 401(k), 403(b), 457
  catchUp50: number;
  catchUp60: number; // ages 60 to 63
  additions: number; // section 415(c)
  compensation: number; // section 401(a)(17), the most pay a plan may count
  ira: number;
}

export const US_TAX: Record<string, TaxYear> = {
  2026: {
    brackets: { single: [12_400, 50_400, 105_700, 201_775, 256_225, 640_600], joint: [24_800, 100_800, 211_400, 403_550, 512_450, 768_700], head: [17_700, 67_450, 105_700, 201_750, 256_200, 640_600] },
    standard: { single: 16_100, joint: 32_200, head: 24_150 },
    gains: { single: [49_450, 545_500], joint: [98_900, 613_700], head: [66_200, 579_600] },
    wageBase: 184_500, deferral: 24_500, catchUp50: 8_000, catchUp60: 11_250, additions: 72_000, compensation: 360_000, ira: 7_500,
  },
  2027: {
    brackets: { single: [12_800, 52_025, 109_125, 208_325, 264_550, 661_375], joint: [25_600, 104_050, 218_250, 416_650, 529_100, 793_650], head: [18_250, 69_650, 109_100, 208_300, 264_550, 661_350] },
    standard: { single: 16_600, joint: 33_200, head: 24_925 },
    gains: { single: [51_050, 563_200], joint: [102_100, 633_600], head: [68_350, 598_400] },
    wageBase: 192_300, deferral: 25_500, catchUp50: 8_500, catchUp60: 11_750, additions: 75_000, compensation: 375_000, ira: 7_500,
  },
};

// Not indexed for inflation.
const SURTAX_FLOOR: Record<Filing, number> = { single: 200_000, joint: 250_000, head: 200_000 };

export function ordinaryTax(taxable: number, year: string, filing: Filing): { tax: number; marginal: number; slices: { rate: number; from: number; to: number; tax: number }[] } {
  const edges = [0, ...US_TAX[year].brackets[filing], Infinity];
  const slices = BRACKET_RATES.map((rate, i) => ({ rate, from: edges[i], to: edges[i + 1], tax: Math.max(0, Math.min(taxable, edges[i + 1]) - edges[i]) * rate }));
  return { tax: slices.reduce((t, s) => t + s.tax, 0), marginal: slices.findLast((s) => taxable > s.from)?.rate ?? BRACKET_RATES[0], slices };
}

// Long-term gains sit on top of ordinary taxable income.
export function gainsTax(ordinary: number, gains: number, year: string, filing: Filing): number {
  const [zero, fifteen] = US_TAX[year].gains[filing];
  const top = ordinary + gains;
  const within = (from: number, to: number) => Math.max(0, Math.min(top, to) - Math.max(ordinary, from));
  return within(zero, fifteen) * 0.15 + within(fifteen, Infinity) * 0.2;
}

export function payrollTax(wages: number, year: string, filing: Filing) {
  return { socialSecurity: Math.min(wages, US_TAX[year].wageBase) * 0.062, medicare: wages * 0.0145 + Math.max(0, wages - SURTAX_FLOOR[filing]) * 0.009 };
}

export const investmentSurtax = (investment: number, magi: number, filing: Filing) => 0.038 * Math.max(0, Math.min(investment, magi - SURTAX_FLOOR[filing]));

export const US_TAX_SOURCES = [
  { label: 'IRS, inflation adjustments for tax year 2027', url: 'https://www.irs.gov/newsroom/irs-releases-tax-inflation-adjustments-for-tax-year-2027-taxpayers-continue-to-benefit-from-the-working-families-tax-cuts' },
  { label: 'SSA, contribution and benefit base', url: 'https://www.ssa.gov/oact/cola/cbb.html' },
];
