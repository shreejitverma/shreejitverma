// Input fields and the one place untrusted input (URL parameters, API and MCP
// arguments, form text) is turned into typed values.

import type { Values, Value } from './types';

export type Unit = 'money' | 'percent' | 'years' | 'months' | 'days' | 'x' | 'bps' | 'shares' | 'none';

interface Base {
  label: string;
  help?: string;
  group?: string;
  // Hides the field (its default still applies) unless this returns true.
  when?: (values: Values) => boolean;
}

export interface NumberField extends Base {
  kind: 'number';
  default: number; // percents are entered as 5, not 0.05
  unit: Unit;
  min: number;
  max: number;
  step: number;
  integer?: boolean;
}
export interface ChoiceField<K extends string = string> extends Base {
  kind: 'choice';
  default: K;
  options: Record<K, string>;
}
export interface FlagField extends Base {
  kind: 'flag';
  default: boolean;
}
export interface DateField extends Base {
  kind: 'date';
  default: string; // YYYY-MM-DD
}
export type Column = { label: string; type: 'number'; unit?: Unit; min?: number; max?: number } | { label: string; type: 'text' | 'date' };
export type RowValue = Record<string, number | string>;
export interface RowsField<C extends Record<string, Column> = Record<string, Column>> extends Base {
  kind: 'rows';
  columns: C;
  default: RowValue[];
  minRows: number;
  maxRows: number;
}
export interface CsvField extends Base {
  kind: 'csv';
  default: string; // empty: use the simulation's own sample
}

export type Field = NumberField | ChoiceField | FlagField | DateField | RowsField | CsvField;

type NumberOptions = Partial<Pick<NumberField, 'min' | 'max' | 'step' | 'help' | 'group' | 'when' | 'integer'>>;
type Options = Pick<Base, 'help' | 'group' | 'when'>;

const LIMIT = 1e12;

// Step for inputs that default to zero, where the value gives no scale.
const ZERO_STEP: Partial<Record<Unit, number>> = { money: 100, percent: 0.5, bps: 5, shares: 100 };

const number = (unit: Unit, defaults: { min: number; max: number }) =>
  (label: string, value: number, options: NumberOptions = {}): NumberField => ({
    kind: 'number', unit, label, default: value, ...defaults,
    step: options.integer ? 1 : value === 0 ? ZERO_STEP[unit] ?? 0.1 : 10 ** Math.floor(Math.log10(Math.max(Math.abs(value), 0.01)) - 1),
    ...options,
  });

export const money = number('money', { min: 0, max: LIMIT });
export const pct = number('percent', { min: 0, max: 100 });
export const years = number('years', { min: 0, max: 100 });
export const num = number('none', { min: -LIMIT, max: LIMIT });
export const mult = number('x', { min: 0, max: 1000 });
export const bps = number('bps', { min: 0, max: 10_000 });
export const shares = number('shares', { min: 0, max: LIMIT });
export const int = (label: string, value: number, options: NumberOptions = {}, unit: Unit = 'none'): NumberField =>
  number(unit, { min: 0, max: LIMIT })(label, value, { ...options, integer: true });

export const choice = <const K extends string>(label: string, value: NoInfer<K>, options: Record<K, string>, extra: Options = {}): ChoiceField<K> =>
  ({ kind: 'choice', label, default: value, options, ...extra });
export const flag = (label: string, value: boolean, extra: Options = {}): FlagField => ({ kind: 'flag', label, default: value, ...extra });
export const date = (label: string, value: string, extra: Options = {}): DateField => ({ kind: 'date', label, default: value, ...extra });
export const rows = <const C extends Record<string, Column>>(
  label: string, columns: C, value: { [P in keyof C]: C[P] extends { type: 'number' } ? number : string }[],
  extra: Options & { minRows?: number; maxRows?: number } = {},
): RowsField<C> => ({ kind: 'rows', label, columns, default: value as RowValue[], minRows: 1, maxRows: 12, ...extra });
export const csv = (label: string, extra: Options = {}): CsvField => ({ kind: 'csv', label, default: '', ...extra });

const MAX_CSV_CHARS = 400_000;

const isIsoDate = (text: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(`${text}T00:00:00Z`)) && new Date(`${text}T00:00:00Z`).toISOString().startsWith(text);

// Drops commas that group digits, Western (1,234,567.8) or Indian
// (12,34,567.8). Any other comma stays, so a decimal comma (7,5) is not a
// number instead of being read as a different one.
const GROUPED = /^[+-]?(?!0)(\d{1,3}(,\d{3})+|\d{1,2}(,\d{2})+,\d{3})(\.\d*)?$/;
export const ungroup = (text: string) => (GROUPED.test(text) ? text.replaceAll(',', '') : text);

// Accepts numbers, numeric strings with separators ("1,250.5"), nothing else.
export function parseNumber(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw !== 'string') return null;
  const text = ungroup(raw.replace(/[\s_]/g, ''));
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

export const COMMA_HELP = 'use a point for decimals (7.5) and commas only between thousands (1,250).';
const bound = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: 6 });

function checkNumber(raw: unknown, { min, max, integer, label }: { min: number; max: number; integer?: boolean; label: string }): { value?: number; error?: string } {
  const value = parseNumber(raw);
  if (value === null) return { error: typeof raw === 'string' && raw.includes(',') ? `${label}: ${COMMA_HELP}` : `${label}: enter a number.` };
  if (integer && !Number.isInteger(value)) return { error: `${label}: enter a whole number.` };
  if (value < min || value > max) {
    return { error: max >= LIMIT ? `${label}: must be ${bound(min)} or more.` : `${label}: must be between ${bound(min)} and ${bound(max)}.` };
  }
  return { value };
}

export const checkCell = (raw: unknown, column: { min?: number; max?: number }, label: string) => checkNumber(raw, { min: column.min ?? -LIMIT, max: column.max ?? LIMIT, label });

function parseField(field: Field, raw: unknown): { value?: Value; error?: string } {
  switch (field.kind) {
    case 'number':
      return checkNumber(raw, field);
    case 'choice':
      return typeof raw === 'string' && Object.hasOwn(field.options, raw)
        ? { value: raw }
        : { error: `${field.label}: choose one of ${Object.keys(field.options).join(', ')}.` };
    case 'flag':
      if (typeof raw === 'boolean') return { value: raw };
      if (raw === 'true' || raw === '1') return { value: true };
      if (raw === 'false' || raw === '0') return { value: false };
      return { error: `${field.label}: use true or false.` };
    case 'date':
      return typeof raw === 'string' && isIsoDate(raw) ? { value: raw } : { error: `${field.label}: enter a valid date.` };
    case 'csv':
      if (typeof raw !== 'string') return { error: `${field.label}: expected text.` };
      return raw.length <= MAX_CSV_CHARS ? { value: raw } : { error: `${field.label}: too large (limit ${MAX_CSV_CHARS / 1000} KB).` };
    case 'rows': {
      let list: unknown = raw;
      if (typeof raw === 'string') {
        try {
          list = JSON.parse(raw);
        } catch {
          return { error: `${field.label}: expected a JSON array of rows.` };
        }
      }
      if (!Array.isArray(list)) return { error: `${field.label}: expected a list of rows.` };
      if (list.length < field.minRows || list.length > field.maxRows) return { error: `${field.label}: needs ${field.minRows} to ${field.maxRows} rows.` };
      const parsed: RowValue[] = [];
      for (const [i, row] of list.entries()) {
        const out: RowValue = {};
        for (const [id, column] of Object.entries(field.columns)) {
          const cell = (row as Record<string, unknown> | null)?.[id];
          const name = `${field.label}, row ${i + 1}, ${column.label}`;
          if (column.type === 'number') {
            const { value, error } = checkCell(cell, column, name);
            if (value === undefined) return { error };
            out[id] = value;
          } else {
            const text = String(cell ?? '').slice(0, 80);
            if (column.type === 'date' && !isIsoDate(text)) return { error: `${name}: enter a valid date.` };
            out[id] = text;
          }
        }
        parsed.push(out);
      }
      return { value: parsed };
    }
  }
}

export const defaultsOf = (inputs: Record<string, Field>): Values =>
  Object.fromEntries(Object.entries(inputs).map(([id, field]) => [id, field.default]));

// Fills in defaults for absent fields and reports every invalid one. On an
// error the field keeps its default, so `values` is always complete.
export function resolveValues(inputs: Record<string, Field>, raw: Record<string, unknown>): { values: Values; errors: Record<string, string> } {
  const values = defaultsOf(inputs);
  const errors: Record<string, string> = {};
  for (const [id, field] of Object.entries(inputs)) {
    if (!Object.hasOwn(raw, id) || raw[id] === undefined) continue;
    const { value, error } = parseField(field, raw[id]);
    if (error !== undefined) errors[id] = error;
    else if (value !== undefined) values[id] = value;
  }
  return { values, errors };
}

// Share-link parameters: only what differs from the defaults, never pasted
// data (it can be large, and it may be private).
export function toParams(inputs: Record<string, Field>, values: Values): URLSearchParams {
  const params = new URLSearchParams();
  for (const [id, field] of Object.entries(inputs)) {
    if (field.kind === 'csv') continue;
    const encode = (value: Value) => (field.kind === 'rows' ? JSON.stringify(value) : String(value));
    if (encode(values[id]) !== encode(field.default)) params.set(id, encode(values[id]));
  }
  return params;
}
