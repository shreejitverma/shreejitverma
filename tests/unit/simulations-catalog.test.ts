import { beforeAll, describe, expect, it } from 'vitest';
import { CATEGORIES, SIMULATIONS, TRACKS, findSimulation, relatedSimulations, searchSimulations } from '@/app/lib/simulations/catalog';
import { MODULES } from '@/app/lib/simulations/registry';
import { defaultsOf, parseNumber, resolveValues, toParams, type Field, type NumberField } from '@/app/lib/simulations/fields';
import { InputError, type AnyDefinition, type Result, type Values } from '@/app/lib/simulations/types';
import { formatValue } from '@/app/lib/simulations/format';
import { sliderSpan, sliderValue } from '@/app/lib/simulations/slider';
import { mulberry32 } from '@/app/lib/simulations/math/random';
import { chartData } from '@/app/simulations/components/Charts';
import { show } from '@/app/simulations/components/Inputs';

const definitions = new Map<string, AnyDefinition>();
beforeAll(async () => {
  for (const load of Object.values(MODULES)) for (const definition of await load()) definitions.set(definition.slug, definition);
});

const bad = (x: unknown) => typeof x === 'number' && Number.isNaN(x);

// Structural contract every result must meet, whatever the inputs.
function problems(result: Result): string[] {
  const out: string[] = [];
  const metrics = [result.headline, ...result.metrics];
  for (const metric of metrics) if (bad(metric.value)) out.push(`metric ${metric.id} is NaN`);
  // An undefined number is written as a lone dash, which does not read as text.
  for (const text of [...metrics.flatMap((x) => [x.label, x.hint?.replace(/\(.*?\)/g, '')]), result.verdict?.title, result.verdict?.text, ...(result.warnings ?? [])]) if (text && /(^|\s)-(?=[\s,.%:)]|$)|NaN|Infinity/.test(text)) out.push(`text "${text}"`);
  if (new Set(metrics.map((x) => x.id)).size !== metrics.length) out.push('duplicate metric ids');
  for (const chart of result.charts ?? []) {
    const at = `chart "${chart.title}"`;
    if (chart.type === 'line' || chart.type === 'scatter') {
      const series = chart.type === 'line' ? chart.series : [...chart.groups, ...(chart.lines ?? [])];
      for (const s of series) for (const [x, y] of s.points) if (!Number.isFinite(x) || (y !== null && !Number.isFinite(y))) { out.push(`${at}: ${s.name} has a non-finite point (${x}, ${y})`); break; }
      if (chart.type === 'line' && !chartData(chart).rows.length) out.push(`${at}: empty data table`);
      if (chart.type === 'line') for (const ref of chart.refs ?? []) if (bad(ref.value)) out.push(`${at}: reference ${ref.label} is NaN`);
      if (new Set(series.map((s) => s.name)).size !== series.length) out.push(`${at}: duplicate series names`);
    }
    if (chart.type === 'line') for (const name of chart.band ?? []) if (!chart.series.some((s) => s.name === name && !s.muted)) out.push(`${at}: band names a missing series, ${name}`);
    if (chart.type === 'bar') for (const s of chart.series) { if (s.values.length !== chart.categories.length) out.push(`${at}: ${s.name} length mismatch`); if (s.values.some((y) => !Number.isFinite(y))) out.push(`${at}: ${s.name} has a non-finite value`); }
    if (chart.type === 'bridge' && chart.steps.some((s) => !Number.isFinite(s.value))) out.push(`${at}: non-finite step`);
    if (chart.type === 'split' && chart.parts.some((s) => !Number.isFinite(s.value) || s.value < 0)) out.push(`${at}: invalid part`);
    if (chart.type === 'range' && chart.bars.some((b) => !Number.isFinite(b.low) || !Number.isFinite(b.high) || b.low > b.high)) out.push(`${at}: invalid range`);
    if (chart.type === 'lattice' && chart.levels.some((l, i) => l.length !== i + 1 || l.some((x) => !Number.isFinite(x)))) out.push(`${at}: invalid lattice`);
  }
  for (const table of result.tables ?? []) {
    for (const row of table.rows) if (row.length !== table.columns.length) { out.push(`table "${table.title}" row has ${row.length} cells for ${table.columns.length} columns`); break; }
    if (table.rows.some((row) => row.some(bad))) out.push(`table "${table.title}" contains NaN`);
  }
  return out;
}

describe('catalog', () => {
  it('has one definition for every entry and no orphans', () => {
    expect([...definitions.keys()].sort()).toEqual(SIMULATIONS.map((s) => s.slug).sort());
    expect(new Set(SIMULATIONS.map((s) => s.slug)).size).toBe(SIMULATIONS.length);
    expect(SIMULATIONS).toHaveLength(100);
  });

  it('files each definition under the module the catalog names', async () => {
    for (const entry of SIMULATIONS) expect((await MODULES[entry.module]()).some((d) => d.slug === entry.slug), entry.slug).toBe(true);
  });

  it('uses every category and only real slugs in tracks', () => {
    for (const id of Object.keys(CATEGORIES)) expect(SIMULATIONS.some((s) => s.category === id), id).toBe(true);
    for (const track of TRACKS) for (const slug of track.slugs) expect(findSimulation(slug), slug).toBeDefined();
  });

  it('suggests related simulations without repeating the current one', () => {
    for (const entry of SIMULATIONS) {
      const related = relatedSimulations(entry);
      expect(related).toHaveLength(4);
      expect(related.map((r) => r.slug)).not.toContain(entry.slug);
    }
  });

  it.each([['lbo', 'lbo-model'], ['emi', 'loan-payment'], ['80c', 'elss-tax-saver'], ['npv', 'capital-budgeting'], ['fifo', 'inventory-valuation'], ['sharpe', 'risk-adjusted-returns'], ['401k', 'us-401k'], ['hhi', 'market-concentration-hhi'], ['moratorium', 'loan-deferment'], ['black scholes', 'black-scholes'], ['expected shortfall', 'var-expected-shortfall']])('finds "%s" first', (query, slug) => {
    expect(searchSimulations(query)[0]?.slug).toBe(slug);
  });
  it('returns nothing for nonsense', () => expect(searchSimulations('zzzz qqqq')).toEqual([]));

  it('has complete written content without em dashes', () => {
    for (const d of definitions.values()) {
      expect(d.about.length, d.slug).toBeGreaterThan(60);
      for (const list of [d.formulas, d.insights, d.assumptions]) expect(list.length, d.slug).toBeGreaterThan(0);
      const { compute: _compute, ...text } = d;
      void _compute;
      expect(JSON.stringify(text), d.slug).not.toMatch(/[\u2013\u2014]/);
    }
  });
});

describe('every simulation', () => {
  it.each(SIMULATIONS.map((s) => s.slug))('%s: defaults and presets give a clean result', (slug) => {
    const d = definitions.get(slug)!;
    const defaults = defaultsOf(d.inputs);
    // The defaults themselves must pass validation.
    expect(resolveValues(d.inputs, defaults).errors).toEqual({});
    expect(problems(d.compute(defaults))).toEqual([]);
    for (const preset of d.presets ?? []) {
      for (const id of Object.keys(preset.values)) expect(Object.hasOwn(d.inputs, id), `${preset.name}: ${id}`).toBe(true);
      const { values, errors } = resolveValues(d.inputs, { ...defaults, ...preset.values });
      expect(errors, preset.name).toEqual({});
      expect(problems(d.compute(values)), preset.name).toEqual([]);
    }
  });

  it.each(SIMULATIONS.map((s) => s.slug))('%s: random inputs give a clean result or a clear message', (slug) => {
    const d = definitions.get(slug)!;
    const random = mulberry32(slug.length * 7919 + slug.charCodeAt(0));
    const bases = [{}, ...(d.presets ?? []).map((q) => q.values)];
    const mutate = (field: Field, value: Values[string]): Values[string] => {
      if (random() < 0.45) return value;
      switch (field.kind) {
        case 'number': {
          const near = (value as number) * (0.3 + 1.6 * random()) + (random() < 0.1 ? field.step * 3 : 0);
          const edge = random();
          const picked = edge < 0.06 ? field.min : edge < 0.1 && field.max < 1e6 ? field.max : near;
          const clamped = Math.min(field.max, Math.max(field.min, picked));
          return field.integer ? Math.min(field.max, Math.max(field.min, Math.round(clamped))) : clamped;
        }
        case 'choice': { const keys = Object.keys(field.options); return keys[Math.floor(random() * keys.length)]; }
        case 'flag': return random() < 0.5;
        case 'rows': return (value as Record<string, number | string>[]).map((row) => Object.fromEntries(Object.entries(row).map(([k, x]) => { const c = field.columns[k]; return [k, typeof x === 'number' && c.type === 'number' ? Math.min(c.max ?? 1e12, Math.max(c.min ?? -1e12, x * (random() < 0.5 ? 1 : 0.4 + 1.2 * random()))) : x]; })));
        default: return value;
      }
    };
    const runs = d.heavy ? 12 : 60;
    let computed = 0;
    for (let i = 0; i < runs; i++) {
      const base = { ...defaultsOf(d.inputs), ...bases[i % bases.length] } as Values;
      const raw = Object.fromEntries(Object.entries(d.inputs).map(([id, field]) => [id, mutate(field, base[id])]));
      for (const key of ['paths', 'steps']) if (typeof raw[key] === 'number' && d.heavy) raw[key] = Math.min(raw[key], Math.max((d.inputs[key] as { min: number }).min, 300));
      const { values, errors } = resolveValues(d.inputs, raw);
      expect(errors).toEqual({});
      try {
        expect(problems(d.compute(values)), JSON.stringify(raw)).toEqual([]);
        computed++;
      } catch (error) {
        if (!(error instanceof InputError)) throw new Error(`${slug} failed on ${JSON.stringify(raw)}: ${error instanceof Error ? error.message : error}`, { cause: error });
        expect(error.message.length).toBeGreaterThan(15);
      }
    }
    expect(computed, 'at least a fifth of random inputs should compute').toBeGreaterThan(runs / 5);
  });

  it.each(SIMULATIONS.map((s) => s.slug))('%s: each number at its limits and at zero gives a clean result or a clear message', (slug) => {
    const d = definitions.get(slug)!;
    const cap = (id: string, field: NumberField, x: number) => (d.heavy && ['paths', 'steps'].includes(id) ? Math.min(x, Math.max(field.min, 300)) : x);
    const numbers = Object.entries(d.inputs).filter((entry): entry is [string, NumberField] => entry[1].kind === 'number');
    const base = { ...defaultsOf(d.inputs), ...Object.fromEntries(numbers.map(([id, field]) => [id, cap(id, field, field.default)])) };
    const wrong: string[] = [];
    for (const [id, field] of numbers) for (const x of new Set([field.min, field.max, ...(field.min <= 0 && field.max >= 0 ? [0] : [])].map((y) => cap(id, field, y)))) {
      try {
        wrong.push(...problems(d.compute({ ...base, [id]: x })).map((problem) => `${id} = ${x}: ${problem}`));
      } catch (error) {
        if (!(error instanceof InputError)) wrong.push(`${id} = ${x}: threw ${error}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it.each(['beta-capm', 'risk-adjusted-returns', 'efficient-frontier', 'multiple-regression', 'var-expected-shortfall', 'garch-volatility', 'pairs-trading'])('%s: flat and identical pasted series give a clean result or a clear message', (slug) => {
    const d = definitions.get(slug)!;
    const random = mulberry32(5);
    const walk = () => { let x = 100; return Array.from({ length: 140 }, () => (x *= 1 + 0.02 * (random() - 0.5))); };
    const [a, b, flat] = [walk(), walk(), Array<number>(140).fill(100)];
    const steady = flat.map((x, i) => x * 1.01 ** i);
    const halted = a.map((x, i) => (i < 70 ? x : a[70]));
    const swing = flat.map((x, i) => x + (i % 2));
    const outcome = (...columns: number[][]) => {
      const csv = [columns.map((_, i) => `S${i + 1}`).join(','), ...columns[0].map((_, row) => columns.map((c) => c[row]).join(','))].join('\n');
      const { values, errors } = resolveValues(d.inputs, { ...(d.inputs.source ? { source: Object.keys((d.inputs.source as { options: object }).options).at(-1) } : {}), csv });
      expect(errors).toEqual({});
      try {
        expect(problems(d.compute(values))).toEqual([]);
        return 'clean';
      } catch (error) {
        if (!(error instanceof InputError)) throw error;
        return error.message;
      }
    };
    expect(outcome(a, b)).toBe('clean');
    for (const still of [flat, steady]) expect(outcome(still, still)).toMatch(/does not vary/);
    for (const pair of [[a, a], [a, flat], [flat, a], [a, steady], [steady, a], [a, halted], [halted, a], [a, swing], [swing, swing]]) expect(outcome(...pair).length).toBeGreaterThan(4);
  });

  it.each(SIMULATIONS.map((s) => s.slug))('%s: share links round-trip', (slug) => {
    const d = definitions.get(slug)!;
    expect(toParams(d.inputs, defaultsOf(d.inputs)).size).toBe(0);
    for (const preset of d.presets ?? []) {
      const { values } = resolveValues(d.inputs, preset.values);
      const back = resolveValues(d.inputs, Object.fromEntries(new URLSearchParams(toParams(d.inputs, values).toString())));
      expect(back.errors).toEqual({});
      expect(back.values).toEqual(values);
    }
  });
});

describe('sliders', () => {
  // What a browser lets a range input take: min + k * step, up to max.
  const stops = ({ min, max, step }: { min: number; max: number; step: number }) => Array.from({ length: Math.floor((max - min) / step + 1e-9) + 1 }, (_, k) => min + k * step);
  const reached = (field: NumberField) => { const span = sliderSpan(field, field.default); return stops(span).map((x) => sliderValue(field, x, span.step)); };

  it('can return to the default of every number input, and never leave its limits', () => {
    const wrong: string[] = [];
    for (const d of definitions.values()) for (const [id, field] of Object.entries(d.inputs)) {
      if (field.kind !== 'number') continue;
      const values = reached(field);
      if (!values.includes(field.default)) wrong.push(`${d.slug}.${id}: cannot reach ${field.default}`);
      if (values.some((x) => x < field.min || x > field.max || (field.integer && !Number.isInteger(x)))) wrong.push(`${d.slug}.${id}: leaves its limits`);
      if (values.length < 2 || values.some((x, i) => i > 0 && x <= values[i - 1])) wrong.push(`${d.slug}.${id}: stops do not increase`);
    }
    expect(wrong).toEqual([]);
  });
  it('stops at round values, and at the limit itself at the end', () => {
    const spot = reached(definitions.get('black-scholes')!.inputs.s as NumberField); // 100, at least 0.01
    expect(spot.slice(0, 3)).toEqual([0.01, 1, 2]);
    expect(spot.slice(99, 102)).toEqual([99, 100, 101]);
    const price = reached(definitions.get('mortgage')!.inputs.price as NumberField);
    expect(price[0]).toBe(1);
    expect(price.slice(1).every((x) => x % 1000 === 0)).toBe(true);
  });
  it('stretches to a typed value beyond the usual span', () => {
    const spot = definitions.get('black-scholes')!.inputs.s as NumberField;
    expect(sliderSpan(spot, 5000).max).toBeGreaterThanOrEqual(5000);
    expect(sliderSpan(spot, 5000).step).toBe(sliderSpan(spot, 100).step);
  });
});

describe('input parsing', () => {
  it('rejects what is not a plain number, and says which field', async () => {
    const d = definitions.get('black-scholes')!;
    for (const s of ['abc', '', '1e999', 'NaN', '0x10', null, {}, []]) expect(resolveValues(d.inputs, { s }).errors.s, String(s)).toMatch(/Spot price/);
    expect(resolveValues(d.inputs, { s: '1,250.50' }).values.s).toBe(1250.5);
    expect(resolveValues(d.inputs, { s: -5 }).errors.s).toMatch(/must be/);
  });
  it('takes commas only between thousands, Western or Indian', () => {
    const accepted: [string, number][] = [['450,000', 450_000], ['1,234,567.89', 1_234_567.89], ['-1,250.5', -1250.5], ['4,50,000', 450_000], ['1,00,00,000', 10_000_000], ['1,250.', 1250], ['7.5', 7.5], ['1e-5', 1e-5]];
    for (const [text, value] of accepted) expect(parseNumber(text), text).toBe(value);
    for (const text of ['7,5', '450,00', '0,125', '1,23', '12,34,56', '1,2345', ',500', '4.742,83', '1,000,00', '1,250e3']) expect(parseNumber(text), text).toBeNull();
    const { errors } = resolveValues(definitions.get('loan-payment')!.inputs, { rate: '7,5' });
    expect(errors.rate).toMatch(/use a point for decimals/);
  });
  it('reads back every number the page writes into its own boxes', () => {
    const random = mulberry32(11);
    for (let i = 0; i < 2000; i++) {
      const x = Number(((random() - 0.3) * 10 ** Math.floor(random() * 18 - 4)).toPrecision(12));
      const back = parseNumber(show(x));
      expect(back, show(x)).not.toBeNull();
      expect(Math.abs(back! - x), show(x)).toBeLessThanOrEqual(1e-10);
    }
  });
  it('prices keep two decimals, and more digits only when small', () => {
    for (const [x, text] of [[1.0852883, '$1.08529'], [0.0067123, '$0.0067123'], [2, '$2.00'], [52.5, '$52.50'], [6110, '$6,110.00'], [0, '$0.00']] as const) expect(formatValue(x, 'price')).toBe(text);
  });
  it('ignores unknown and inherited keys', () => {
    const d = definitions.get('cagr')!;
    const { values, errors } = resolveValues(d.inputs, JSON.parse('{"__proto__": 1, "nope": 2}'));
    expect(errors).toEqual({});
    expect(values).toEqual(defaultsOf(d.inputs));
  });
  it('never puts pasted data in a share link', () => {
    const d = definitions.get('beta-capm')!;
    expect(toParams(d.inputs, { ...defaultsOf(d.inputs), csv: 'secret,data' }).toString()).not.toContain('secret');
  });
});
