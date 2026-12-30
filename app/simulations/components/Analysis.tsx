'use client';

// Sensitivity curve, driver ranking, and goal seek for the current scenario.

import { useMemo, useState } from 'react';
import { Crosshair, Play } from 'lucide-react';
import { evaluate, goalSeek, numericMetrics, rankInputs, sweep, sweepable, type GoalResult } from '@/app/lib/simulations/analysis';
import { COMMA_HELP, parseNumber, type NumberField } from '@/app/lib/simulations/fields';
import { formatValue, type Currency } from '@/app/lib/simulations/format';
import type { AnyDefinition, Chart, Format, Metric, Result, Values } from '@/app/lib/simulations/types';
import { ChartCard } from './Charts';
import { control, show } from './Inputs';

const AXIS: Partial<Record<NumberField['unit'], Format>> = { money: 'money' };
const showInput = (field: NumberField, x: number, currency: Currency) => (field.unit === 'money' ? formatValue(x, 'money', currency) : `${show(Number(x.toPrecision(6)))}${field.unit === 'percent' ? '%' : field.unit === 'bps' ? ' bp' : field.unit === 'x' ? 'x' : ''}`);
// Lowercases a label for the middle of a sentence, leaving EBITDA and FX alone.
const inline = (label: string) => (/^[A-Z][a-z\s-]/.test(label) ? label[0].toLowerCase() + label.slice(1) : label);
const isRate = (format: Format) => format === 'pct' || format === 'pct4';

const TABS = { curve: 'Sensitivity', rank: 'What matters most', goal: 'Goal seek' } as const;

export function Analysis({ definition, values, result, currency, onApply }: { definition: AnyDefinition; values: Values; result: Result; currency: Currency; onApply: (id: string, value: number) => void }) {
  const metrics = numericMetrics([result.headline, ...result.metrics]);
  const inputs = sweepable(definition, values);
  const [tab, setTab] = useState<keyof typeof TABS>('curve');
  const [metricId, setMetricId] = useState(result.headline.id);
  const [inputId, setInputId] = useState(inputs[0]?.id ?? '');
  // Heavy models wait for a click; the click covers one exact scenario.
  const [ran, setRan] = useState<Values | null>(null);
  const metric = metrics.find((m) => m.id === metricId) ?? metrics[0];
  const input = inputs.find((x) => x.id === inputId) ?? inputs[0];
  const ready = !definition.heavy || ran === values;

  if (!metric || !input) return null;
  const picker = 'grid gap-1 text-xs font-medium text-muted-foreground';
  return (
    <section data-agent='skip' className='no-print rounded-2xl border border-border bg-card p-4 md:p-5' aria-labelledby='analysis-title'>
      <h2 id='analysis-title' className='text-lg font-bold text-foreground'>Test the answer</h2>
      <div className='mt-3 flex flex-wrap gap-1 border-b border-border' role='tablist' aria-label='Analysis tools'>
        {(Object.keys(TABS) as (keyof typeof TABS)[]).map((id, i, all) => (
          <button key={id} type='button' role='tab' id={`tab-${id}`} aria-selected={tab === id} aria-controls='analysis-panel' tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}
            onKeyDown={(e) => { const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!step) return; const next = all[(i + step + all.length) % all.length]; setTab(next); document.getElementById(`tab-${next}`)?.focus(); }}
            className={`-mb-px rounded-t border-b-2 px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-primary ${tab === id ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>{TABS[id]}</button>
        ))}
      </div>
      <div id='analysis-panel' role='tabpanel' aria-labelledby={`tab-${tab}`} className='pt-4'>
        <div className='mb-4 grid gap-3 sm:grid-cols-2'>
          <label className={picker}>Result<select value={metric.id} onChange={(e) => setMetricId(e.target.value)} className={`${control} h-10 px-2.5`}>{metrics.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
          {tab !== 'rank' && <label className={picker}>Input to change<select value={input.id} onChange={(e) => setInputId(e.target.value)} className={`${control} h-10 px-2.5`}>{inputs.map((x) => <option key={x.id} value={x.id}>{x.field.label}</option>)}</select></label>}
        </div>
        {tab === 'goal' ? <GoalSeek key={`${metric.id}-${input.id}`} definition={definition} values={values} metric={metric} input={input} currency={currency} onApply={onApply} />
          : !ready ? (
            <div className='rounded-xl border border-dashed border-border p-6 text-center'>
              <p className='text-sm text-muted-foreground'>This simulation is computed many times over for this view.</p>
              <button type='button' onClick={() => setRan(values)} className='mt-3 inline-flex items-center gap-2 rounded bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'><Play className='h-4 w-4' aria-hidden='true' /> Run the analysis</button>
            </div>
          ) : tab === 'curve' ? <Curve definition={definition} values={values} metric={metric} inputId={input.id} currency={currency} />
          : <Ranking definition={definition} values={values} metric={metric} currency={currency} onPick={(id) => { setInputId(id); setTab('curve'); }} />}
      </div>
    </section>
  );
}

function Curve({ definition, values, metric, inputId, currency }: { definition: AnyDefinition; values: Values; metric: Metric; inputId: string; currency: Currency }) {
  const field = definition.inputs[inputId] as NumberField;
  const points = useMemo(() => sweep(definition, values, inputId, metric.id), [definition, values, inputId, metric.id]);
  const chart: Chart = {
    type: 'line', title: `${metric.label} against ${inline(field.label)}`,
    x: { label: field.label + (field.unit === 'percent' ? ' (%)' : field.unit === 'bps' ? ' (bp)' : ''), format: AXIS[field.unit] ?? 'num' },
    y: { label: metric.label, format: metric.format },
    series: [{ name: metric.label, points }], refs: [{ axis: 'x', value: values[inputId] as number, label: 'Now' }],
  };
  return <ChartCard chart={chart} currency={currency} name={definition.slug} plain />;
}

const SIDES = [['low', 'var(--viz-2)', 1], ['high', 'var(--viz-1)', 11]] as const;

function Ranking({ definition, values, metric, currency, onPick }: { definition: AnyDefinition; values: Values; metric: Metric; currency: Currency; onPick: (id: string) => void }) {
  const { base, ranking } = useMemo(() => ({ base: evaluate(definition, values, metric.id), ranking: rankInputs(definition, values, metric.id) }), [definition, values, metric.id]);
  if (base === null || ranking.length === 0) return <p className='text-sm text-muted-foreground'>None of the number inputs changes this result.</p>;
  const reach = ranking[0].size;
  const out = (x: number | null) => formatValue(x, metric.format, currency);
  return (
    <>
      <p className='mb-3 text-sm text-muted-foreground'>How far {inline(metric.label)} moves from {out(base)} when each input is 10% lower or higher and everything else stays put.</p>
      <ul className='space-y-2'>
        {ranking.slice(0, 10).map((r) => (
          <li key={r.id} className='grid grid-cols-[minmax(0,8rem)_1fr] items-center gap-3 text-xs sm:grid-cols-[minmax(0,14rem)_1fr]'>
            <button type='button' onClick={() => onPick(r.id)} className='text-left leading-snug text-foreground hover:text-primary focus-visible:outline-2 focus-visible:outline-primary' title={`Plot ${r.label}`}>{r.label}</button>
            <div>
              <div className='relative h-5' aria-hidden='true'>
                <span className='absolute inset-y-0 left-1/2 w-px bg-muted-foreground/60' />
                {SIDES.map(([key, fill, top]) => {
                  const v = r[key];
                  return v !== null && <span key={key} className='absolute rounded-sm' style={{ background: fill, top, height: 8, width: `${(Math.abs(v - base) / reach) * 50}%`, ...(v < base ? { right: '50%' } : { left: '50%' }) }} />;
                })}
              </div>
              <p className='mt-0.5 flex flex-wrap justify-between gap-x-2 tabular-nums text-muted-foreground'><span>10% lower: {out(r.low)}</span><span>10% higher: {out(r.high)}</span></p>
            </div>
          </li>
        ))}
      </ul>
      <p className='mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground'>
        {SIDES.map(([key, fill]) => <span key={key} className='inline-flex items-center gap-1.5'><span className='h-2.5 w-2.5 rounded-sm' style={{ background: fill }} aria-hidden='true' />Input 10% {key === 'low' ? 'lower' : 'higher'}</span>)}
      </p>
    </>
  );
}

function GoalSeek({ definition, values, metric, input, currency, onApply }: { definition: AnyDefinition; values: Values; metric: Metric; input: { id: string; field: NumberField }; currency: Currency; onApply: (id: string, value: number) => void }) {
  const rate = isRate(metric.format);
  const [text, setText] = useState(show(Number(((metric.value as number) * (rate ? 100 : 1)).toPrecision(5))));
  // An answer holds only for the scenario it was solved in.
  const [solved, setSolved] = useState<{ result: GoalResult; target: number; values: Values } | null>(null);
  const answer = solved?.values === values ? solved : null;
  const target = parseNumber(text);
  const solve = () => target !== null && setSolved({ result: goalSeek(definition, values, input.id, metric.id, target / (rate ? 100 : 1)), target: target / (rate ? 100 : 1), values });
  const out = (x: number | null) => formatValue(x, metric.format, currency);
  return (
    <form onSubmit={(e) => { e.preventDefault(); solve(); }}>
      <div className='flex flex-wrap items-end gap-3'>
        <label className='grid min-w-40 flex-1 gap-1 text-xs font-medium text-muted-foreground'>Target for {inline(metric.label)}{rate ? ' (%)' : ''}
          <input type='text' inputMode='decimal' value={text} onChange={(e) => { setText(e.target.value); setSolved(null); }} aria-invalid={target === null} className={`${control} h-10 px-3 tabular-nums`} />
        </label>
        <button type='submit' disabled={target === null} className='inline-flex h-10 items-center gap-2 rounded bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50'><Crosshair className='h-4 w-4' aria-hidden='true' /> Solve</button>
      </div>
      <div aria-live='polite' className='mt-4 text-sm text-muted-foreground'>
        {target === null ? <p className='text-bad'>{text.includes(',') ? `Target: ${COMMA_HELP}` : 'Target: enter a number.'}</p> : !answer ? <p>Finds the {inline(input.field.label)} that reaches your target, with every other input unchanged.</p>
          : answer.result.found ? (
            <p>
              Set <strong className='text-foreground'>{inline(input.field.label)}</strong> to <strong className='text-foreground tabular-nums'>{showInput(input.field, answer.result.value, currency)}</strong> to get {out(answer.result.reached)}.{' '}
              <button type='button' onClick={() => { if (answer.result.found) onApply(input.id, Number(answer.result.value.toPrecision(10))); }} className='font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary'>Use this value</button>
            </p>
          ) : <p>No {inline(input.field.label)} within its allowed range reaches {out(answer.target)}.{answer.result.low !== null && ` The model gave ${out(answer.result.low)} to ${out(answer.result.high)}.`} Try another input.</p>}
      </div>
    </form>
  );
}
