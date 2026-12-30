// Time value of money: annuities, IRR and XIRR, loan schedules, and yields.

// Level payment that amortizes `principal` over n periods at periodic rate r.
export const payment = (principal: number, r: number, n: number) =>
  r === 0 ? principal / n : (principal * r) / -Math.expm1(-n * Math.log1p(r));

// Present value of an ordinary annuity of 1.
export const annuityPv = (r: number, n: number) => (r === 0 ? n : -Math.expm1(-n * Math.log1p(r)) / r);
// Future value of an ordinary annuity of 1.
export const annuityFv = (r: number, n: number) => (r === 0 ? n : Math.expm1(n * Math.log1p(r)) / r);

// Whether a perpetuity growing at g has a value at discount rate k. Rates that
// are equal up to rounding do not: 1 / (k - g) would be pure noise.
export const converges = (k: number, g: number) => k - g > 1e-9;

// flows[0] is at time zero.
export const npv = (r: number, flows: readonly number[]) => flows.reduce((total, cf, t) => total + cf / (1 + r) ** t, 0);

// Every root of f on [lo, hi], found by scanning a grid for sign changes and
// bisecting each one. IRR equations can have several roots, and callers must
// be able to tell "one answer" from "several" rather than get whichever root
// Newton happened to land on.
export function findRoots(f: (x: number) => number, grid: readonly number[]): number[] {
  const roots: number[] = [];
  let previousX = grid[0];
  let previous = f(previousX);
  if (previous === 0) roots.push(previousX);
  for (const x of grid.slice(1)) {
    const value = f(x);
    if (value === 0) roots.push(x);
    else if (Number.isFinite(value) && Number.isFinite(previous) && value * previous < 0) {
      let a = previousX;
      let b = x;
      const sign = Math.sign(previous);
      for (let i = 0; i < 200; i++) {
        const mid = (a + b) / 2;
        if (mid === a || mid === b) break;
        if (Math.sign(f(mid)) === sign) a = mid;
        else b = mid;
      }
      roots.push((a + b) / 2);
    }
    previousX = x;
    previous = value;
  }
  return roots;
}

// Rates from -99.9% to +100,000%, denser near zero where answers live.
const RATE_GRID = [
  ...Array.from({ length: 100 }, (_, i) => -0.999 + i * 0.00999),
  ...Array.from({ length: 200 }, (_, i) => i * 0.01),
  ...Array.from({ length: 200 }, (_, i) => 2 * 1.032 ** i),
];

export const irrAll = (flows: readonly number[]) => findRoots((r) => npv(r, flows), RATE_GRID);

// The IRR nearest zero, or null when the flows never change sign.
export function irr(flows: readonly number[]): number | null {
  const roots = irrAll(flows);
  return roots.length ? roots.reduce((best, r) => (Math.abs(r) < Math.abs(best) ? r : best)) : null;
}

export interface DatedFlow {
  date: string; // YYYY-MM-DD
  amount: number;
}

export const toUtc = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
export const daysBetween = (from: string, to: string) => Math.round((toUtc(to) - toUtc(from)) / 86_400_000);
export const isoDate = (utc: number) => new Date(utc).toISOString().slice(0, 10);

// Calendar month arithmetic that clamps to the month's end: 31 Jan + 1 month
// is 28 or 29 Feb, never 3 Mar.
export function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return isoDate(Date.UTC(y, m - 1 + months, Math.min(d, lastDay)));
}

export const xnpv = (r: number, flows: readonly DatedFlow[]) =>
  flows.reduce((total, { date, amount }) => total + amount / (1 + r) ** (daysBetween(flows[0].date, date) / 365), 0);

export function xirr(flows: readonly DatedFlow[]): number | null {
  // Dates become year fractions once, not on every trial rate.
  const timed = flows.map(({ date, amount }) => ({ amount, t: daysBetween(flows[0].date, date) / 365 }));
  const roots = findRoots((r) => timed.reduce((total, f) => total + f.amount / (1 + r) ** f.t, 0), RATE_GRID);
  return roots.length ? roots.reduce((best, r) => (Math.abs(r) < Math.abs(best) ? r : best)) : null;
}

export interface LoanRow {
  period: number;
  opening: number;
  payment: number; // scheduled installment actually paid
  interest: number;
  principal: number; // scheduled principal
  extra: number;
  closing: number;
}

// Amortization schedule. `extraAt` returns the prepayment made with the given
// period's installment; the loan ends as soon as the balance is cleared.
export function amortize(principal: number, r: number, n: number, extraAt: (period: number) => number = () => 0, installment = payment(principal, r, n)): LoanRow[] {
  const rows: LoanRow[] = [];
  let balance = principal;
  for (let period = 1; balance > principal * 1e-10 && period <= n; period++) {
    const interest = balance * r;
    const due = period === n ? balance + interest : Math.min(installment, balance + interest);
    const scheduled = due - interest;
    const extra = Math.min(Math.max(0, extraAt(period)), balance - scheduled);
    const closing = Math.max(0, balance - scheduled - extra);
    rows.push({ period, opening: balance, payment: due, interest, principal: scheduled, extra, closing: closing < principal * 1e-10 ? 0 : closing });
    balance = closing;
  }
  return rows;
}

// Collapses a periodic schedule into loan years for charts.
export function byYear(rows: readonly LoanRow[], perYear: number) {
  const years: { year: number; interest: number; principal: number; closing: number }[] = [];
  for (const row of rows) {
    const year = Math.ceil(row.period / perYear);
    const current = years.at(-1)?.year === year ? years.at(-1)! : (years.push({ year, interest: 0, principal: 0, closing: 0 }), years.at(-1)!);
    current.interest += row.interest;
    current.principal += row.principal + row.extra;
    current.closing = row.closing;
  }
  return years;
}

// --- Money market yields --------------------------------------------------
// One holding period yield over a number of days fixes every quoted form:
// effective annual (365-day compounding), bond equivalent (twice the
// semiannual effective rate), money market (360-day simple), and bank
// discount (360-day simple on face value).

export type YieldKind = 'hpy' | 'eay' | 'bey' | 'mmy' | 'bdy';
export type YieldSet = Record<YieldKind, number>;

export function yieldsFromHpy(hpy: number, days: number): YieldSet {
  const eay = (1 + hpy) ** (365 / days) - 1;
  const mmy = (hpy * 360) / days;
  return { hpy, eay, bey: 2 * (Math.sqrt(1 + eay) - 1), mmy, bdy: mmy / (1 + hpy) };
}

export function hpyFrom(kind: YieldKind, value: number, days: number): number {
  switch (kind) {
    case 'hpy': return value;
    case 'eay': return (1 + value) ** (days / 365) - 1;
    case 'bey': return (1 + value / 2) ** ((2 * days) / 365) - 1;
    case 'mmy': return (value * days) / 360;
    case 'bdy': {
      const discount = (value * days) / 360;
      return discount / (1 - discount);
    }
  }
}

export const DAYS_PER = { days: 1, weeks: 7, months: 365 / 12, quarters: 365 / 4, years: 365 } as const;
