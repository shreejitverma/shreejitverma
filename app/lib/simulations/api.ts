// Simulations for machines: the JSON API (/api/simulations), the MCP tools,
// and the WebMCP tools all answer from here, using the same definitions as
// the pages.

import { SITE_URL } from '../profile';
import { CATEGORIES, SIMULATIONS, findSimulation, searchSimulations, simulationPath, type CatalogEntry } from './catalog';
import { resolveValues, type Field } from './fields';
import { loadDefinition } from './registry';
import { InputError, type AnyDefinition, type Metric, type Table } from './types';

const link = (entry: CatalogEntry) => `${SITE_URL}${simulationPath(entry.slug)}`;

export function listSimulations(query = '', category?: string) {
  const pool = category ? SIMULATIONS.filter((s) => s.category === category) : SIMULATIONS;
  return searchSimulations(query, pool).map((s) => ({ slug: s.slug, title: s.title, summary: s.summary, category: s.category, region: s.region, url: link(s) }));
}

// A request may not make the server do unbounded work, so the inputs named
// `paths` and `steps` are capped below what the page allows. The response says
// so. Delta hedging's `rebalances` (at most 500) is deliberately not capped: a
// full run stays far below the Worker's 5 s CPU limit.
const SERVER_LIMITS: Record<string, number> = { paths: 1000, steps: 260 };

function serverField(id: string, field: Field): Field {
  return field.kind === 'number' && id in SERVER_LIMITS && field.max > SERVER_LIMITS[id] ? { ...field, max: SERVER_LIMITS[id], default: Math.min(field.default, SERVER_LIMITS[id]) } : field;
}
// Pasted data needs a request body; only the page accepts it.
const serverInputs = (definition: AnyDefinition) =>
  Object.fromEntries(Object.entries(definition.inputs).filter(([id, f]) => f.kind !== 'csv' && id !== 'csvKind').map(([id, f]) => [id, serverField(id, f)]));

function describeInput(id: string, field: Field) {
  const base = { id, label: field.label, default: 'default' in field ? field.default : undefined, ...(field.help ? { help: field.help } : {}) };
  switch (field.kind) {
    case 'number': return { ...base, type: field.integer ? 'integer' : 'number', unit: field.unit, min: field.min, max: field.max };
    case 'choice': return { ...base, type: 'choice', options: field.options };
    case 'rows': return { ...base, type: 'rows', minRows: field.minRows, maxRows: field.maxRows, columns: Object.entries(field.columns).map(([key, c]) => ({ id: key, label: c.label, type: c.type })) };
    default: return { ...base, type: field.kind === 'flag' ? 'boolean' : field.kind };
  }
}

const NOTES = ['Percent inputs are entered as 5 for 5%. Results with format "pct" or "pct4" are decimals: 0.05 means 5%.', 'For learning and analysis, not investment, tax, or legal advice.'];

export type RunOutcome = { status: 200; body: unknown } | { status: 400 | 404; body: { error: string; details?: Record<string, string> } };

export async function describeSimulation(slug: string): Promise<RunOutcome> {
  const entry = findSimulation(slug);
  const definition = await loadDefinition(slug);
  if (!entry || !definition) return missing(slug);
  return {
    status: 200,
    body: {
      slug, title: entry.title, category: CATEGORIES[entry.category].title, url: link(entry), about: definition.about,
      inputs: Object.entries(serverInputs(definition)).map(([id, field]) => describeInput(id, field)),
      presets: definition.presets ?? [], formulas: definition.formulas, assumptions: definition.assumptions, ...(definition.sources ? { sources: definition.sources } : {}), notes: NOTES,
    },
  };
}

const missing = (slug: string): RunOutcome => ({ status: 404, body: { error: `No simulation called "${slug.slice(0, 80)}". List them at ${SITE_URL}/api/simulations.` } });

export const MAX_TABLE_ROWS = 60;
const trim = (table: Table) => ({ title: table.title, columns: table.columns, rows: table.rows.slice(0, MAX_TABLE_ROWS), ...(table.rows.length > MAX_TABLE_ROWS ? { totalRows: table.rows.length } : {}) });
// JSON has no infinity; an unlimited payoff must not turn into null.
const metric = ({ id, label, value, format, hint }: Metric) => ({ id, label, value: value === Infinity ? 'Unlimited' : value === -Infinity ? '-Unlimited' : value, format, ...(hint ? { hint } : {}) });

export async function runSimulation(slug: string, raw: Record<string, unknown>): Promise<RunOutcome> {
  const entry = findSimulation(slug);
  const definition = await loadDefinition(slug);
  if (!entry || !definition) return missing(slug);
  const inputs = serverInputs(definition);
  const unknown = Object.keys(raw).filter((id) => !Object.hasOwn(inputs, id));
  if (unknown.length) return { status: 400, body: { error: `Unknown input: ${unknown.slice(0, 5).join(', ').slice(0, 200)}. This simulation takes: ${Object.keys(inputs).join(', ')}.` } };
  const { values, errors } = resolveValues(inputs, raw);
  if (Object.keys(errors).length) return { status: 400, body: { error: 'Some inputs are not valid.', details: errors } };
  try {
    // Fields left out of the server set still need their defaults.
    const result = definition.compute({ ...resolveValues(definition.inputs, {}).values, ...values });
    return {
      status: 200,
      body: {
        slug, title: entry.title, url: link(entry), inputs: values,
        headline: metric(result.headline), metrics: result.metrics.map(metric),
        ...(result.verdict ? { verdict: `${result.verdict.title}. ${result.verdict.text}` } : {}), ...(result.warnings?.length ? { warnings: result.warnings } : {}),
        ...(result.tables?.length ? { tables: result.tables.map(trim) } : {}), notes: NOTES,
      },
    };
  } catch (error) {
    if (error instanceof InputError) return { status: 400, body: { error: error.message, ...(error.field ? { details: { [error.field]: error.message } } : {}) } };
    throw error;
  }
}
