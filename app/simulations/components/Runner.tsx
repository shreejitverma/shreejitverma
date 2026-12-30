'use client';

// Runs one simulation: inputs on the left, live results on the right. The
// model is a pure function, so every edit recomputes in the browser and
// nothing is sent anywhere.

import { useDeferredValue, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { AlertTriangle, Check, CheckCircle2, Info, Link2, Pin, PinOff, Printer, RotateCcw, Sheet, Star, XCircle } from 'lucide-react';
import { defaultsOf, resolveValues, toParams, type Field } from '@/app/lib/simulations/fields';
import { CURRENCIES, formatValue, isCurrency, type Currency } from '@/app/lib/simulations/format';
import { useHydrated } from '@/app/components/useHydrated';
import { InputError, type AnyDefinition, type Metric, type Region, type Result, type Tone, type Values } from '@/app/lib/simulations/types';
import { Analysis } from './Analysis';
import { ChartCard } from './Charts';
import { FieldControl } from './Inputs';
import { ResultTable } from './ResultTable';
import { downloadCsv, resultCsv } from './download';
import { recordVisit, useCurrency, useFavorites } from './stores';

// `embed`: shown in a frame on another site (app/embed), with no site around it.
export interface RunnerProps { slug: string; title: string; region: Region; embed?: boolean }

type Outcome = { result: Result; error?: undefined; field?: undefined } | { result?: undefined; error: string; field?: string };

function run(definition: AnyDefinition, values: Values): Outcome {
  try {
    return { result: definition.compute(values) };
  } catch (error) {
    if (error instanceof InputError) return { error: error.message, field: error.field };
    console.error(`Simulation ${definition.slug} failed`, error);
    return { error: 'This combination of inputs could not be computed. Reset, or try values closer to the defaults.' };
  }
}

const TONE: Record<Tone, { text: string; border: string; Icon: typeof Info; name: string }> = {
  good: { text: 'text-good', border: 'border-good/40', Icon: CheckCircle2, name: 'Good' },
  warn: { text: 'text-warn', border: 'border-warn/50', Icon: AlertTriangle, name: 'Caution' },
  bad: { text: 'text-bad', border: 'border-bad/40', Icon: XCircle, name: 'Problem' },
  neutral: { text: 'text-primary', border: 'border-border', Icon: Info, name: 'Note' },
};

// Share-link parameters are only known in the browser. Remounting on them
// keeps the server HTML and the first client render identical.
const noop = () => () => {};
export function Runner({ definition, ...props }: RunnerProps & { definition: AnyDefinition }) {
  const search = useSyncExternalStore(noop, () => window.location.search, () => '');
  return <Workbench key={search} definition={definition} search={search} {...props} />;
}

function Workbench({ definition, search, slug, title, region, embed }: RunnerProps & { definition: AnyDefinition; search: string }) {
  const [initial] = useState(() => resolveValues(definition.inputs, Object.fromEntries(new URLSearchParams(search))));
  const [values, setValues] = useState<Values>(initial.values);
  // What is being typed, kept only while it differs from the parsed value.
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [baseline, setBaseline] = useState<Result | null>(null);
  const [copied, setCopied] = useState(false);
  const [linkShown, setLinkShown] = useState<string | null>(null);
  const linkBox = useRef<HTMLInputElement>(null);
  const [currency, setCurrency] = useCurrency();
  const [favorites, toggleFavorite] = useFavorites();
  const panelId = useId();
  const hydrated = useHydrated();
  useEffect(() => { if (!embed) recordVisit(slug); }, [embed, slug]);

  const shown: Currency = region === 'in' ? 'INR' : region === 'us' ? 'USD' : currency;
  const settled = useDeferredValue(values);
  const outcome = useMemo(() => run(definition, settled), [definition, settled]);
  // The last good result stays on screen, dimmed, while an input is invalid.
  const [last, setLast] = useState<{ result: Result; values: Values } | null>(outcome.result ? { result: outcome.result, values: settled } : null);
  if (outcome.result && outcome.result !== last?.result) setLast({ result: outcome.result, values: settled });
  const result = outcome.result ?? last?.result;

  const change = (id: string, raw: unknown) => {
    const { values: parsed, errors: found } = resolveValues({ [id]: definition.inputs[id] }, { [id]: raw });
    const text = typeof raw === 'string' ? raw : Array.isArray(raw) ? JSON.stringify(raw) : null;
    setDrafts((all) => { const { [id]: _old, ...rest } = all; void _old; return text === null ? rest : { ...rest, [id]: text }; });
    setErrors((all) => { const { [id]: _old, ...rest } = all; void _old; return found[id] ? { ...rest, [id]: found[id] } : rest; });
    if (!found[id]) setValues((all) => ({ ...all, [id]: parsed[id] }));
  };
  const load = (next: Values) => { setValues(next); setDrafts({}); setErrors({}); };
  const reset = () => { load(defaultsOf(definition.inputs)); setBaseline(null); };

  // Links made in an embed lead to the full page, never to the bare frame.
  const page = () => window.location.origin + (embed ? window.location.pathname.replace(/^\/embed/, '') : window.location.pathname);
  const link = () => { const query = toParams(definition.inputs, values).toString(); return `${page()}${query ? `?${query}` : ''}`; };
  const confirmCopy = () => { setCopied(true); setTimeout(() => setCopied(false), 2000); };
  const share = async () => {
    try {
      await navigator.clipboard.writeText(link());
      setLinkShown(null);
      confirmCopy();
    } catch {
      // Clipboard blocked: put the link in the address bar instead. A frame has
      // no address bar, and most browsers block its clipboard, so there the
      // link is shown, selected, and copied with the older command if allowed.
      if (!embed) return window.history.replaceState(null, '', link());
      flushSync(() => setLinkShown(link()));
      linkBox.current?.select();
      if (document.execCommand('copy')) confirmCopy();
    }
  };

  const visible = Object.entries(definition.inputs).filter(([, field]) => !field.when || field.when(values));
  const wide = (field: Field) => field.kind === 'rows' && Object.keys(field.columns).length > 2;
  const groups = [...new Set(visible.filter(([, f]) => !wide(f)).map(([, f]) => f.group ?? 'Inputs'))];
  const control = ([id, field]: [string, Field]) => <FieldControl key={id} name={id} field={field} value={values[id]} text={field.kind === 'rows' || field.kind === 'number' || field.kind === 'date' ? drafts[id] : undefined} error={errors[id] ?? (outcome.field === id ? outcome.error : undefined)} currency={shown} onChange={(raw) => change(id, raw)} />;
  const tables = visible.filter(([, f]) => wide(f));
  const favorite = favorites.includes(slug);
  const badLink = Object.keys(initial.errors).length > 0;
  const action = 'inline-flex h-9 items-center gap-1.5 rounded border border-border px-3 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary focus-visible:outline-2 focus-visible:outline-primary';

  // The server sends a finished page, so its controls stay disabled until
  // React is attached. Otherwise an early edit would be silently dropped.
  return (
    <fieldset disabled={!hydrated} className='min-w-0'>
      <div data-agent='skip' className='no-print mb-5 flex flex-wrap items-center gap-2'>
        {(definition.presets ?? []).map((preset) => (
          <button key={preset.name} type='button' onClick={() => load({ ...defaultsOf(definition.inputs), ...preset.values })} className='h-9 rounded-full border border-border bg-card px-3.5 text-xs font-medium text-foreground transition-colors hover:border-primary/60 hover:text-primary focus-visible:outline-2 focus-visible:outline-primary'>{preset.name}</button>
        ))}
        <div className='flex flex-wrap gap-2 md:ml-auto'>
          {region === 'global' && (
            <select aria-label='Currency' value={currency} onChange={(e) => { if (isCurrency(e.target.value)) setCurrency(e.target.value); }} className={`${action} bg-background`}>
              {Object.entries(CURRENCIES).map(([code, c]) => <option key={code} value={code}>{code} - {c.label}</option>)}
            </select>
          )}
          <button type='button' onClick={reset} className={action}><RotateCcw className='h-3.5 w-3.5' aria-hidden='true' /> Reset</button>
          <button type='button' onClick={() => setBaseline(baseline ? null : result ?? null)} aria-pressed={Boolean(baseline)} className={action} title='Compare later changes with the current result'>{baseline ? <PinOff className='h-3.5 w-3.5' aria-hidden='true' /> : <Pin className='h-3.5 w-3.5' aria-hidden='true' />} {baseline ? 'Clear comparison' : 'Compare'}</button>
          <button type='button' onClick={share} className={action}>{copied ? <Check className='h-3.5 w-3.5 text-good' aria-hidden='true' /> : <Link2 className='h-3.5 w-3.5' aria-hidden='true' />} <span aria-live='polite'>{copied ? 'Link copied' : 'Copy link'}</span></button>
          <button type='button' disabled={!outcome.result} onClick={() => outcome.result && downloadCsv(slug, resultCsv(title, link(), definition, settled, outcome.result))} className={`${action} ${outcome.result ? '' : 'opacity-40'}`}><Sheet className='h-3.5 w-3.5' aria-hidden='true' /> CSV</button>
          {!embed && <button type='button' onClick={() => window.print()} className={action}><Printer className='h-3.5 w-3.5' aria-hidden='true' /> Print</button>}
          {!embed && <button type='button' onClick={() => toggleFavorite(slug)} aria-pressed={favorite} className={action}><Star className={`h-3.5 w-3.5 ${favorite ? 'fill-current text-warn' : ''}`} aria-hidden='true' /> {favorite ? 'Saved' : 'Save'}</button>}
        </div>
      </div>

      {linkShown !== null && (
        <label className='no-print mb-5 grid gap-1 text-xs font-medium text-muted-foreground'>Link to these inputs on the full page
          <input ref={linkBox} readOnly value={linkShown} onFocus={(e) => e.target.select()} className='h-9 w-full rounded border border-border bg-background px-2.5 font-mono text-xs text-foreground focus-visible:outline-2 focus-visible:outline-primary' />
        </label>
      )}

      {badLink && <Callout tone='warn' title='Part of this link was not valid'>Defaults were used for: {Object.values(initial.errors).join(' ')}</Callout>}

      <div className={`grid items-start gap-6 ${groups.length ? 'lg:grid-cols-[20rem_minmax(0,1fr)] xl:grid-cols-[22rem_minmax(0,1fr)]' : ''}`}>
        {groups.length > 0 && <form aria-label='Inputs' data-agent='skip' onSubmit={(e) => e.preventDefault()} className={`min-w-0 lg:sticky lg:overflow-y-auto ${embed ? 'lg:top-4 lg:max-h-[calc(100dvh-5rem)]' : 'lg:top-20 lg:max-h-[calc(100dvh-6rem)]'}`}>
          {result && (
            <div className={`no-print sticky z-20 -mx-1 mb-3 flex items-baseline justify-between gap-3 rounded-xl border border-border bg-card px-4 py-2.5 shadow-md lg:hidden ${embed ? 'top-2' : 'top-16'}`} aria-hidden='true'>
              <span className='truncate text-xs text-muted-foreground'>{result.headline.label}</span>
              <span className='shrink-0 text-lg font-bold tabular-nums text-foreground'>{formatValue(result.headline.value, result.headline.format, shown)}</span>
            </div>
          )}
          <div className='space-y-3'>
            {groups.map((group) => (
              <section key={group} aria-labelledby={`${panelId}-${group}`} className='rounded-2xl border border-border bg-card p-4'>
                <h2 id={`${panelId}-${group}`} className='mb-3 text-xs font-bold uppercase tracking-wider text-muted-foreground'>{group}</h2>
                <div className='grid gap-4 sm:max-lg:grid-cols-2'>{visible.filter(([, f]) => !wide(f) && (f.group ?? 'Inputs') === group).map(control)}</div>
              </section>
            ))}
          </div>
        </form>}

        <div className='min-w-0 space-y-6'>
          {tables.length > 0 && <div className='space-y-5 rounded-2xl border border-border bg-card p-4 md:p-5'>{tables.map(control)}</div>}
          <div role='status' aria-live='polite' className='empty:absolute'>{outcome.error && <Callout tone='bad' title='Check the inputs'>{outcome.error}</Callout>}</div>
          {result && (
            <div className={`space-y-6 transition-opacity ${outcome.error ? 'opacity-40' : settled !== values ? 'opacity-70' : ''}`}>
              <Headline result={result} baseline={baseline} currency={shown} />
              {result.warnings?.map((text) => <Callout key={text} tone='warn' title='Note'>{text}</Callout>)}
              {result.charts?.map((chart, i) => <ChartCard key={`${chart.type}-${i}`} chart={chart} currency={shown} name={slug} />)}
              {result.tables?.map((table) => <ResultTable key={table.title} table={table} currency={shown} />)}
              {result.steps && result.steps.length > 0 && (
                <section className='rounded-2xl border border-border bg-card p-4 md:p-5'>
                  <h2 className='mb-3 text-lg font-bold text-foreground'>The calculation</h2>
                  <ol className='space-y-3 text-sm'>
                    {result.steps.map((s) => (
                      <li key={s.label}><p className='font-medium text-foreground'>{s.label}</p><p className='font-mono text-xs text-muted-foreground'>{s.formula}</p><p className='break-words font-mono text-xs text-foreground'>{s.calc}</p></li>
                    ))}
                  </ol>
                </section>
              )}
              {outcome.result && <Analysis definition={definition} values={settled} result={outcome.result} currency={shown} onApply={(id, x) => { change(id, x); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />}
            </div>
          )}
        </div>
      </div>
    </fieldset>
  );
}

function Callout({ tone, title, children }: { tone: Tone; title: string; children: ReactNode }) {
  const { text, border, Icon, name } = TONE[tone];
  return (
    <div className={`mb-0 flex gap-3 rounded-xl border ${border} bg-card p-4 text-sm`}>
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${text}`} aria-label={name} role='img' />
      <div><p className='font-semibold text-foreground'>{title}</p><p className='mt-0.5 leading-relaxed text-muted-foreground'>{children}</p></div>
    </div>
  );
}

function Delta({ metric, baseline, currency }: { metric: Metric; baseline: Result | null; currency: Currency }) {
  if (!baseline) return null;
  const before = [baseline.headline, ...baseline.metrics].find((m) => m.id === metric.id)?.value;
  if (typeof before !== 'number' || typeof metric.value !== 'number' || !Number.isFinite(before) || !Number.isFinite(metric.value)) return null;
  const change = metric.value - before;
  return <p className='mt-1 text-xs tabular-nums text-muted-foreground'>{change === 0 ? 'No change' : `${change > 0 ? '+' : ''}${formatValue(change, metric.format, currency)}`} from {formatValue(before, metric.format, currency)}</p>;
}

function Headline({ result, baseline, currency }: { result: Result; baseline: Result | null; currency: Currency }) {
  const { headline, metrics, verdict } = result;
  const tone = headline.tone && headline.tone !== 'neutral' ? TONE[headline.tone] : null;
  return (
    <section aria-label='Results' className='rounded-2xl border border-border bg-card p-5 md:p-6'>
      <p className='text-sm font-medium text-muted-foreground'>{headline.label}</p>
      <p data-testid='headline' className='mt-1 flex items-center gap-3 break-words text-4xl font-bold tracking-tight text-foreground md:text-5xl'>
        {formatValue(headline.value, headline.format, currency)}
        {tone && <tone.Icon className={`h-6 w-6 shrink-0 ${tone.text}`} role='img' aria-label={tone.name} />}
      </p>
      {headline.hint && <p className='mt-1 text-xs text-muted-foreground'>{headline.hint}</p>}
      <Delta metric={headline} baseline={baseline} currency={currency} />
      {verdict && (
        <div className={`mt-4 border-l-2 pl-4 ${TONE[verdict.tone].border}`}>
          <p className={`text-sm font-semibold ${TONE[verdict.tone].text}`}>{verdict.title}</p>
          <p className='mt-0.5 text-sm leading-relaxed text-muted-foreground'>{verdict.text}</p>
        </div>
      )}
      <dl className='mt-5 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-border pt-5 xl:grid-cols-3'>
        {metrics.map((m) => {
          const mark = m.tone && m.tone !== 'neutral' ? TONE[m.tone] : null;
          return (
            <div key={m.id} className='min-w-0'>
              <dt className='text-xs leading-snug text-muted-foreground'>{m.label}</dt>
              <dd className='mt-0.5'>
                <span className='flex items-center gap-1.5 break-words text-lg font-semibold tabular-nums text-foreground'>{formatValue(m.value, m.format, currency)}{mark && <mark.Icon className={`h-4 w-4 shrink-0 ${mark.text}`} role='img' aria-label={mark.name} />}</span>
                {m.hint && <span className='block text-xs leading-snug text-muted-foreground'>{m.hint}</span>}
                <Delta metric={m} baseline={baseline} currency={currency} />
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
