// Return series for the simulations that need market data. Two sources only:
// a synthetic sample generated from a documented factor model with a fixed
// seed, and whatever the visitor pastes, which is parsed in the browser and
// never uploaded. No vendor's prices are fetched or redistributed.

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

// Parses "date,SPY,AAPL" style text: a header row, an optional leading
// non-numeric column, one numeric column per asset, oldest row first.
export function parseSeries(text: string, kind: 'prices' | 'returns', minColumns: number): ReturnData {
  const lines = text.trim().split(/\r?\n/).filter((line) => line.trim());
  if (lines.length < 12) throw new InputError('Paste a header row and at least 11 rows of data, oldest first.', 'csv');
  const delimiter = lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : ',';
  const split = (line: string) => line.split(delimiter).map((cell) => cell.trim().replace(/^"|"$/g, ''));
  const header = split(lines[0]);
  const body = lines.slice(1).map(split);
  const firstIsLabel = !Number.isFinite(Number(body[0][0])) || /date|time/i.test(header[0]);
  const start = firstIsLabel ? 1 : 0;
  const names = header.slice(start, start + 8).map((name, i) => name || `Series ${i + 1}`);
  if (names.length < minColumns) throw new InputError(`Needs at least ${minColumns} numeric columns; found ${names.length}.`, 'csv');
  const columns = names.map(() => [] as number[]);
  body.forEach((cells, row) => {
    names.forEach((name, i) => {
      const cell = cells[start + i];
      const value = cell ? Number(cell.replace(/[$,]/g, '').replace(/%$/, '')) : NaN;
      if (!Number.isFinite(value)) throw new InputError(`Row ${row + 2}, column "${name}" is not a number ("${cell ?? ''}").`, 'csv');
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

export const loadData = (text: string, kind: 'prices' | 'returns', minColumns: number) =>
  text.trim() ? parseSeries(text, kind, minColumns) : sampleData();

export const SAMPLE_NOTE = 'Synthetic sample data from a fixed-seed factor model, not real securities. Paste your own series to replace it.';
