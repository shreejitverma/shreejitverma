// The contract every simulation implements: typed inputs plus a pure
// `compute`. The page, the sensitivity and goal-seek tools, the JSON API, the
// MCP tools, and the unit tests all run the same definition, so a simulation
// is written once and every surface agrees on the answer.

import type { DateField, ChoiceField, CsvField, Field, FlagField, NumberField, RowsField, RowValue } from './fields';

export type Region = 'global' | 'us' | 'in';

// How a raw number is displayed. Rates are stored as decimals (0.05 = 5%).
export type Format =
  | 'money' // 2 decimals
  | 'money0' // whole units
  | 'price' // money, but 6 significant digits below 10, where it may be an exchange rate
  | 'pct' // 2 decimals
  | 'pct4'
  | 'num' // up to 4 decimals
  | 'num2'
  | 'fx' // exchange rate, 6 significant digits
  | 'int'
  | 'x' // multiple, 2 decimals
  | 'bps' // value is already in basis points
  | 'years'
  | 'months'
  | 'year'; // calendar year, no grouping

export type Tone = 'good' | 'warn' | 'bad' | 'neutral';

export interface Metric {
  id: string;
  label: string;
  // null means "undefined for these inputs"; it renders as a dash, never 0.
  value: number | string | null;
  format: Format;
  hint?: string;
  tone?: Tone;
}

export interface LineSeries {
  name: string;
  points: [x: number, y: number | null][];
  step?: boolean;
  // Context rather than data: drawn thin and gray (e.g. sample paths).
  muted?: boolean;
}

export interface LineChart {
  type: 'line';
  title: string;
  x: { label: string; format: Format };
  y: { label: string; format: Format; zero?: boolean; min?: number; max?: number };
  series: LineSeries[];
  refs?: { axis: 'x' | 'y'; value: number; label: string }[];
  // Fills under series[0] between two x values (rejection regions, tails).
  shade?: { from: number; to: number; label: string }[];
  // Tints series[0] green above zero and red below, and marks where it crosses.
  zones?: boolean;
  // Fills between two series, named low then high (a percentile range).
  band?: [low: string, high: string];
  note?: string;
}

export interface BarChart {
  type: 'bar';
  title: string;
  x: { label: string };
  y: { label: string; format: Format };
  categories: string[];
  series: { name: string; values: number[] }[];
  stacked?: boolean;
  note?: string;
}

// Running total: each step adds to the last; `total` restarts from zero.
export interface BridgeChart {
  type: 'bridge';
  title: string;
  format: Format;
  steps: { label: string; value: number; total?: boolean }[];
  note?: string;
}

export interface ScatterChart {
  type: 'scatter';
  title: string;
  x: { label: string; format: Format };
  y: { label: string; format: Format };
  groups: { name: string; points: [x: number, y: number][]; labels?: string[]; emphasis?: boolean }[];
  lines?: LineSeries[];
  note?: string;
}

// One whole split into parts.
export interface SplitChart {
  type: 'split';
  title: string;
  format: Format;
  parts: { label: string; value: number }[];
  note?: string;
}

// Low-to-high ranges on one axis (a valuation football field).
export interface RangeChart {
  type: 'range';
  title: string;
  format: Format;
  bars: { label: string; low: number; high: number; mid?: number }[];
  ref?: { value: number; label: string };
  note?: string;
}

// A recombining lattice; levels[i] holds i + 1 node values, lowest first.
export interface LatticeChart {
  type: 'lattice';
  title: string;
  format: Format;
  levels: number[][];
  note?: string;
}

export type Chart = LineChart | BarChart | BridgeChart | ScatterChart | SplitChart | RangeChart | LatticeChart;

export interface Table {
  title: string;
  columns: { label: string; format?: Format }[]; // no format: text
  rows: (number | string | null)[][];
  // Row indexes to emphasize (the current case in a scenario table).
  highlight?: number[];
  // Colors numeric cells by sign or magnitude in two-way tables.
  heat?: boolean;
  note?: string;
}

export interface Step {
  label: string;
  formula: string;
  calc: string;
}

export interface Result {
  headline: Metric;
  metrics: Metric[];
  verdict?: { tone: Tone; title: string; text: string };
  charts?: Chart[];
  tables?: Table[];
  steps?: Step[];
  warnings?: string[];
}

// Thrown by `compute` for inputs that are individually valid but
// meaningless together (growth above the discount rate). Shown to the user
// as-is, so the message says what to change.
export class InputError extends Error {
  readonly field?: string;
  constructor(message: string, field?: string) {
    super(message);
    this.name = 'InputError';
    this.field = field;
  }
}

export type Value = number | string | boolean | RowValue[];
export type Values = Record<string, Value>;

export type ValueOf<F> =
  F extends NumberField ? number
  : F extends ChoiceField<infer K> ? K
  : F extends FlagField ? boolean
  : F extends DateField | CsvField ? string
  : F extends RowsField<infer C> ? { [P in keyof C]: C[P] extends { type: 'number' } ? number : string }[]
  : never;

export type ValuesOf<I> = { [P in keyof I]: ValueOf<I[P]> };

export interface SimulationContent {
  // Two or three sentences: what it answers and when to reach for it.
  about: string;
  formulas: { name: string; expr: string }[];
  // How a practitioner reads the output.
  insights: string[];
  // What the model leaves out, stated plainly.
  assumptions: string[];
  // Dated rules and published sources behind any hard-coded figure.
  sources?: { label: string; url: string }[];
}

export interface Definition<I extends Record<string, Field> = Record<string, Field>> extends SimulationContent {
  slug: string;
  inputs: I;
  presets?: { name: string; values: Partial<ValuesOf<I>> }[];
  // True when one run is slow enough that sensitivity sweeps should wait for
  // a click (Monte Carlo).
  heavy?: boolean;
  compute: (values: ValuesOf<I>) => Result;
}

// Definitions with their input types erased, for the generic runner. The
// runner only ever passes values that `resolveValues` built from the same
// `inputs`, so the erased call is safe.
export type AnyDefinition = Omit<Definition, 'compute' | 'presets'> & {
  presets?: { name: string; values: Values }[];
  compute: (values: Values) => Result;
};

export function define<const I extends Record<string, Field>>(definition: Definition<I>): AnyDefinition {
  return definition as unknown as AnyDefinition;
}
