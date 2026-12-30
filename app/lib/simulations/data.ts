// Return series for the simulations that need market data. Two sources only:
// a synthetic sample generated from a documented factor model with a fixed
// seed, and whatever the visitor pastes, which is parsed in the browser and
// never uploaded. No vendor's prices are fetched or redistributed.

import { COMMA_HELP, ungroup } from './fields';
import { normalSampler } from './math/random';
import { InputError } from './types';

export const TRADING_DAYS = 252;

export interface ReturnData {
  names: string[];
  returns: number[][]; // one simple-return series per name
  prices: number[][]; // same order, one longer than returns
  synthetic: boolean;
}

// Daily return = alpha + beta * market + sector + own noise. MKT comes first.
const SAMPLE = [
  { name: 'MKT', beta: 1, alpha: 0, noise: 0 },
  { name: 'CHIP', beta: 1.55, alpha: 0.00035, noise: 0.0135 },
  { name: 'BANK', beta: 1.15, alpha: 0.00005, noise: 0.0095 },
  { name: 'DRUG', beta: 0.62, alpha: 0.0001, noise: 0.0088 },
  { name: 'UTIL', beta: 0.38, alpha: 0.00004, noise: 0.0072 },
] as const;
const SAMPLE_DAYS = 504;

let cached: ReturnData | undefined;

export function sampleData(): ReturnData {
  if (cached) return cached;
  const draw = normalSampler(20260102);
  const returns: number[][] = SAMPLE.map(() => []);
  for (let day = 0; day < SAMPLE_DAYS; day++) {
    const market = 0.00036 + 0.0098 * draw();
    SAMPLE.forEach((asset, i) => returns[i].push(asset.alpha + asset.beta * market + asset.noise * draw()));
  }
  return (cached = { names: SAMPLE.map((a) => a.name), returns, prices: returns.map(toPrices), synthetic: true });
}

const toPrices = (series: number[]) => series.reduce<number[]>((prices, r) => [...prices, prices.at(-1)! * (1 + r)], [100]);

// Splits one line on the delimiter, except inside double quotes.
function splitCells(line: string, delimiter: string): string[] {
  const cells = [''];
  let quoted = false;
  for (const char of line) {
    if (char === '"') quoted = !quoted;
    else if (char === delimiter && !quoted) cells.push('');
    else cells[cells.length - 1] += char;
  }
  return cells.map((cell) => cell.trim());
}

function toNumber(cell: string): number {
  const text = ungroup(cell.replace(/^([-+]?)\$/, '$1').replace(/%$/, ''));
  return text === '' ? NaN : Number(text);
}

export const MAX_SERIES = 8;

// Parses "date,SPY,AAPL" style text: a header row, an optional leading
// non-numeric column, one numeric column per asset, oldest row first.
export function parseSeries(text: string, kind: 'prices' | 'returns', minColumns: number, maxColumns = MAX_SERIES): ReturnData {
  const lines = text.split(/\r?\n/).filter((line) => line.trim());
  if (lines.length < 12) throw new InputError('Paste a header row and at least 11 rows of data, oldest first.', 'csv');
  const delimiter = lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : ',';
  const [header, ...body] = lines.map((line) => splitCells(line, delimiter));
  const uneven = body.findIndex((cells) => cells.length !== header.length);
  if (uneven >= 0) throw new InputError(`Row ${uneven + 2} has ${body[uneven].length} cells, but the header has ${header.length}. Put double quotes around numbers that contain the separator.`, 'csv');
  const firstIsLabel = (body[0][0] !== '' && !Number.isFinite(toNumber(body[0][0]))) || /date|time/i.test(header[0]);
  const start = firstIsLabel ? 1 : 0;
  const names = header.slice(start).map((name, i) => name || `Series ${i + 1}`);
  if (names.length < minColumns) throw new InputError(`Needs at least ${minColumns} numeric columns; found ${names.length}.`, 'csv');
  if (names.length > maxColumns) throw new InputError(`This simulation takes at most ${maxColumns} series; found ${names.length}. Remove the columns you do not need.`, 'csv');
  const columns = names.map(() => [] as number[]);
  body.forEach((cells, row) => {
    names.forEach((name, i) => {
      const cell = cells[start + i];
      const value = toNumber(cell);
      if (!Number.isFinite(value)) throw new InputError(`Row ${row + 2}, column "${name}" is not a number ("${cell}").${cell.includes(',') ? ` In numbers, ${COMMA_HELP}` : ''}`, 'csv');
      if (kind === 'prices' && value <= 0) throw new InputError(`Row ${row + 2}, column "${name}": prices must be above zero.`, 'csv');
      columns[i].push(kind === 'returns' && cell.endsWith('%') ? value / 100 : value);
    });
  });
  if (kind === 'returns') {
    if (columns.some((c) => c.some((r) => Math.abs(r) > 1))) throw new InputError('A return is above 100%. Use decimals (0.012) or a percent sign (1.2%), or switch the data type to prices.', 'csv');
    return { names, returns: columns, prices: columns.map(toPrices), synthetic: false };
  }
  return { names, prices: columns, returns: columns.map((c) => c.slice(1).map((v, i) => v / c[i] - 1)), synthetic: false };
}

export const loadData = (text: string, kind: 'prices' | 'returns', minColumns: number, maxColumns?: number) =>
  text.trim() ? parseSeries(text, kind, minColumns, maxColumns) : sampleData();

// For models that divide by a variance. The tolerance absorbs rounding, such
// as in the returns of a price that grows at a constant rate.
export function requireVariation(series: readonly number[], name: string): void {
  const [lo, hi] = series.reduce(([a, b], x) => [Math.min(a, x), Math.max(b, x)], [Infinity, -Infinity]);
  if (hi - lo < 1e-12) throw new InputError(`${name} does not vary, so its risk is zero and this model is undefined. Use a series that moves.`, 'csv');
}

export const SAMPLE_NOTE = 'Synthetic sample data from a fixed-seed factor model, not real securities. Paste your own series to replace it.';
