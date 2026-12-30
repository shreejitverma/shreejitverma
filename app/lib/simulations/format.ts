// Number formatting for simulation results. The currency only changes the
// symbol and digit grouping; it never converts amounts.

import type { Format, Metric } from './types';

export const CURRENCIES = {
  USD: { label: 'US dollar', locale: 'en-US' },
  EUR: { label: 'Euro', locale: 'en-IE' },
  GBP: { label: 'Pound sterling', locale: 'en-GB' },
  INR: { label: 'Indian rupee', locale: 'en-IN' },
  JPY: { label: 'Japanese yen', locale: 'en-US' },
} as const;
export type Currency = keyof typeof CURRENCIES;

export const isCurrency = (value: unknown): value is Currency => typeof value === 'string' && Object.hasOwn(CURRENCIES, value);

const cache = new Map<string, Intl.NumberFormat>();
function formatter(locale: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = locale + JSON.stringify(options);
  let format = cache.get(key);
  if (!format) cache.set(key, (format = new Intl.NumberFormat(locale, options)));
  return format;
}

const DASH = '-';

// Avoids "-0.00" for values that round to zero.
const settle = (value: number, digits: number) => (Math.abs(value) < 0.5 * 10 ** -digits ? 0 : value);

export function formatValue(value: number | string | null | undefined, format: Format, currency: Currency = 'USD'): string {
  if (value === null || value === undefined) return DASH;
  if (typeof value === 'string') return value;
  if (Number.isNaN(value)) return DASH;
  if (!Number.isFinite(value)) return value > 0 ? 'Unlimited' : '-Unlimited';
  const { locale } = CURRENCIES[currency];
  const plain = (digits: number, min = digits) =>
    formatter(locale, { minimumFractionDigits: min, maximumFractionDigits: digits }).format(settle(value, digits));
  switch (format) {
    case 'money':
    case 'money0':
    case 'price': {
      const digits = format === 'money0' || currency === 'JPY' ? 0 : 2;
      const size = Math.abs(value);
      const most = format === 'price' && size > 0 && size < 10 ? Math.min(12, 5 - Math.floor(Math.log10(size))) : digits;
      return formatter(locale, { style: 'currency', currency, currencyDisplay: 'narrowSymbol', minimumFractionDigits: digits, maximumFractionDigits: most }).format(settle(value, most));
    }
    case 'pct': return `${formatter(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(settle(value * 100, 2))}%`;
    case 'pct4': return `${formatter(locale, { minimumFractionDigits: 4, maximumFractionDigits: 4 }).format(settle(value * 100, 4))}%`;
    case 'num': return plain(4, 0);
    case 'num2': return plain(2);
    case 'fx': return formatter(locale, { maximumSignificantDigits: 6 }).format(settle(value, 12));
    case 'int': return plain(0);
    case 'x': return `${plain(2)}x`;
    case 'bps': return `${plain(1)} bp`;
    case 'years': return `${plain(2, 0)} yr`;
    case 'months': return `${plain(1, 0)} mo`;
    case 'year': return String(Math.round(value));
  }
}

// Short axis labels: 1.2M, 15%, 2.5x. Digits follow the tick spacing, so
// neighboring ticks never print the same text.
export function formatTick(value: number, format: Format, currency: Currency, step: number): string {
  const { locale } = CURRENCIES[currency];
  // As many decimals as the step itself has, so 2.5% steps never print 3%, 5%, 8%.
  const digitsFor = (s: number) => { let d = 0; while (d < 8 && Math.abs(s * 10 ** d - Math.round(s * 10 ** d)) > 1e-6 * Math.max(1, Math.abs(s * 10 ** d))) d++; return d; };
  const compact = (v: number, s: number) => {
    const large = Math.abs(v) >= 10_000 || Math.abs(s) >= 1_000;
    return large
      ? formatter(locale, { notation: 'compact', maximumFractionDigits: 3 }).format(v)
      : formatter(locale, { maximumFractionDigits: digitsFor(s) }).format(settle(v, digitsFor(s)));
  };
  switch (format) {
    case 'money':
    case 'money0':
    case 'price': {
      const symbol = formatter(locale, { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find((p) => p.type === 'currency')?.value ?? '';
      return `${value < 0 ? '-' : ''}${symbol}${compact(Math.abs(value), step)}`;
    }
    case 'pct':
    case 'pct4': return `${compact(value * 100, step * 100)}%`;
    case 'x': return `${compact(value, step)}x`;
    case 'year': return String(Math.round(value));
    default: return compact(value, step);
  }
}

// Plain numbers inside worked calculations.
export const n = (value: number, digits = 4) => (Number.isFinite(value) ? formatter('en-US', { maximumFractionDigits: digits }).format(settle(value, digits)) : DASH);
export const p = (value: number, digits = 2) => (Number.isFinite(value) ? `${formatter('en-US', { maximumFractionDigits: digits }).format(settle(value * 100, digits))}%` : DASH);

export const metric = (id: string, label: string, value: Metric['value'], format: Format, hint?: string, tone?: Metric['tone']): Metric =>
  ({ id, label, value, format, ...(hint ? { hint } : {}), ...(tone ? { tone } : {}) });

// Evenly spaced values from a to b, inclusive.
export const linspace = (a: number, b: number, count: number) => Array.from({ length: count }, (_, i) => a + ((b - a) * i) / (count - 1));
export const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
