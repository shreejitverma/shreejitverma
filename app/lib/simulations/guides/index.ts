// Server-side only: the guides are rendered into the page, so their text is
// never part of the client bundle.

import type { ModuleId } from '../catalog';
import { defaultsOf, type Field } from '../fields';
import { formatValue, type Currency } from '../format';
import type { AnyDefinition, Format, Metric } from '../types';
import type { Guide } from './types';

export type { Guide } from './types';

export const GUIDES: Record<ModuleId, () => Promise<Record<string, Guide>>> = {
  statistics: () => import('./statistics').then((x) => x.statistics),
  yields: () => import('./yields').then((x) => x.yields),
  rates: () => import('./rates').then((x) => x.rates),
  options: () => import('./options').then((x) => x.options),
  credit: () => import('./credit').then((x) => x.credit),
  portfolio: () => import('./portfolio').then((x) => x.portfolio),
  quant: () => import('./quant').then((x) => x.quant),
  banking: () => import('./banking').then((x) => x.banking),
  corporate: () => import('./corporate').then((x) => x.corporate),
  loans: () => import('./loans').then((x) => x.loans),
  investing: () => import('./investing').then((x) => x.investing),
  regional: () => import('./regional').then((x) => x.regional),
};

// An input as a sentence needs it: "$450,000", "6.5%", "30".
function inputText(field: Field | undefined, value: unknown, currency: Currency): string | undefined {
  if (field?.kind === 'rows' && Array.isArray(value)) return String(value.length);
  if (field?.kind === 'choice') return String(value);
  if (field?.kind !== 'number' || typeof value !== 'number') return undefined;
  if (field.unit === 'money') return formatValue(value, Number.isInteger(value) ? 'money0' : 'price', currency);
  if (field.unit === 'percent') return `${value}%`;
  return formatValue(value, field.integer ? 'int' : 'num', currency);
}

const WORDS: Partial<Record<Format, string>> = { years: ' years', months: ' months', x: ' times', bps: ' basis points' };

// A result as a sentence needs it: units as words, "18%" and not "18.00%", and
// no cents on large amounts.
function metricText({ value, format }: Metric, currency: Currency): string | undefined {
  if (value === null || (typeof value === 'number' && !Number.isFinite(value))) return undefined;
  if (typeof value === 'string') {
    return /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? new Date(`${value}T00:00:00Z`).toLocaleDateString(currency === 'INR' ? 'en-GB' : 'en-US', { dateStyle: 'long', timeZone: 'UTC' })
      : value;
  }
  const word = WORDS[format];
  const plain = word ? 'num2' : format === 'pct4' && Math.abs(value) >= 0.1 ? 'pct' : format === 'money' && Math.abs(value) >= 1000 ? 'money0' : format;
  return formatValue(value, plain, currency).replace(/\.00(?=%|$)/, '') + (word ?? '');
}

// Replaces each token with the figure from the model's default run. A token
// that names nothing throws, so a renamed metric fails the build instead of
// leaving a hole in the text.
export function fillGuide(guide: Guide, definition: AnyDefinition, currency: Currency): Guide {
  const inputs = defaultsOf(definition.inputs);
  const { headline, metrics } = definition.compute(inputs);
  const byId = new Map([headline, ...metrics].map((metric) => [metric.id, metric]));
  const fill = (text: string) => text.replace(/\{([\w.-]+)\}/g, (token, name: string) => {
    const [, prefix, id] = /^(in\.|abs\.)?(.+)$/.exec(name)!;
    const metric = byId.get(id);
    const found = prefix === 'in.'
      ? inputText(definition.inputs[id], inputs[id], currency)
      : metric && metricText(prefix && typeof metric.value === 'number' ? { ...metric, value: Math.abs(metric.value) } : metric, currency);
    if (found === undefined) throw new Error(`Guide for ${definition.slug}: ${token} has no value.`);
    return found;
  });
  return { idea: fill(guide.idea), how: fill(guide.how), example: fill(guide.example), practice: fill(guide.practice), mistakes: guide.mistakes.map(fill) };
}

export const paragraphs = (text: string): string[] => text.split(/\n\s*\n/).map((x) => x.trim());
