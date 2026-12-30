'use client';

import { useId, type KeyboardEvent } from 'react';
import { Plus, Trash2, Upload } from 'lucide-react';
import { CURRENCIES, type Currency } from '@/app/lib/simulations/format';
import { MAX_CSV_CHARS, parseNumber, type ChoiceField, type CsvField, type Field, type NumberField, type RowValue, type RowsField } from '@/app/lib/simulations/fields';
import type { Value } from '@/app/lib/simulations/types';

export const control = 'w-full rounded-lg border border-border bg-background text-sm text-foreground outline-none transition-colors hover:border-muted-foreground/60 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30';

const symbol = (currency: Currency) => new Intl.NumberFormat(CURRENCIES[currency].locale, { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find((p) => p.type === 'currency')?.value ?? '';
const SUFFIX: Partial<Record<NumberField['unit'], string>> = { percent: '%', years: 'years', months: 'months', days: 'days', x: 'x', bps: 'bp', shares: 'shares' };

const tidy = (x: number) => Number(x.toPrecision(12));
export const show = (x: number) => (Math.abs(x) >= 1e15 ? String(x) : tidy(x).toLocaleString('en-US', { maximumFractionDigits: 10 }));

// A slider span that suits the value: the full range when it is short, else
// zero to three times the default.
function sliderSpan(field: NumberField, value: number): [number, number, number] {
  const size = Math.max(Math.abs(field.default), field.step * 10);
  const short = field.max - field.min <= size * 12;
  const lo = short ? field.min : Math.max(field.min, field.default < 0 ? field.default * 3 : 0);
  const hi = short ? field.max : Math.min(field.max, size * 3);
  const step = field.integer ? 1 : 10 ** Math.floor(Math.log10(Math.max(hi - lo, 1e-9) / 100));
  return [Math.min(lo, value), Math.max(hi, value), field.integer ? Math.max(1, Math.round((hi - lo) / 400)) : step];
}

interface ControlProps<F> { id: string; field: F; value: Value; text?: string; error?: string; currency: Currency; onChange: (raw: unknown) => void }

function Shell({ id, label, help, error, children }: { id: string; label: string; help?: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className='mb-1 block text-sm font-medium text-foreground'>{label}</label>
      {children}
      {error ? <p id={`${id}-error`} className='mt-1 text-xs text-bad'>{error}</p> : help && <p id={`${id}-help`} className='mt-1 text-xs leading-snug text-muted-foreground'>{help}</p>}
    </div>
  );
}
const described = (id: string, help?: string, error?: string) => (error ? `${id}-error` : help ? `${id}-help` : undefined);

function NumberControl({ id, field, value, text, error, currency, onChange }: ControlProps<NumberField>) {
  const now = value as number;
  const [lo, hi, step] = sliderSpan(field, now);
  const nudge = (event: KeyboardEvent<HTMLInputElement>) => {
    const sign = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0;
    if (!sign) return;
    event.preventDefault();
    const next = tidy((parseNumber(text) ?? now) + sign * field.step * (event.shiftKey ? 10 : 1));
    onChange(show(Math.min(field.max, Math.max(field.min, next))));
  };
  const prefix = field.unit === 'money' ? symbol(currency) : null;
  const suffix = SUFFIX[field.unit];
  return (
    <Shell id={id} label={field.label} help={field.help} error={error}>
      <div className='relative'>
        {prefix && <span className='pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground' aria-hidden='true'>{prefix}</span>}
        <input
          id={id} type='text' inputMode='decimal' autoComplete='off' value={text ?? show(now)} onChange={(e) => onChange(e.target.value)} onKeyDown={nudge}
          aria-invalid={Boolean(error)} aria-describedby={described(id, field.help, error)}
          className={`${control} h-10 tabular-nums ${prefix ? 'pl-7' : 'pl-3'} ${suffix ? 'pr-16' : 'pr-3'} ${error ? 'border-bad' : ''}`}
        />
        {suffix && <span className='pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground' aria-hidden='true'>{suffix}</span>}
      </div>
      {/* The text box is the accessible control; the slider is a pointer shortcut for it. */}
      <input type='range' tabIndex={-1} aria-hidden='true' min={lo} max={hi} step={step} value={now} onChange={(e) => onChange(show(Number(e.target.value)))} className='mt-2 block h-4 w-full cursor-pointer accent-primary' />
    </Shell>
  );
}

function ChoiceControl({ id, field, value, error, onChange }: ControlProps<ChoiceField>) {
  const options = Object.entries(field.options);
  const compact = options.length <= 3 && options.every(([, label]) => label.length <= 16);
  if (compact) {
    return (
      <fieldset className='min-w-0'>
        <legend className='mb-1 text-sm font-medium text-foreground'>{field.label}</legend>
        <div className='grid auto-cols-fr grid-flow-col gap-1 rounded-lg border border-border bg-background p-1'>
          {options.map(([key, label]) => (
            <label key={key} className={`flex cursor-pointer items-center justify-center rounded-md px-2 py-1.5 text-center text-xs font-medium leading-tight has-focus-visible:outline-2 has-focus-visible:outline-primary ${value === key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
              <input type='radio' name={id} value={key} checked={value === key} onChange={() => onChange(key)} className='sr-only' />
              {label}
            </label>
          ))}
        </div>
        {field.help && <p className='mt-1 text-xs leading-snug text-muted-foreground'>{field.help}</p>}
      </fieldset>
    );
  }
  return (
    <Shell id={id} label={field.label} help={field.help} error={error}>
      <select id={id} value={String(value)} onChange={(e) => onChange(e.target.value)} aria-describedby={described(id, field.help, error)} className={`${control} h-10 px-2.5`}>
        {options.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </Shell>
  );
}

function CsvControl({ id, field, value, error, onChange }: ControlProps<CsvField>) {
  return (
    <Shell id={id} label={field.label} help={field.help} error={error}>
      <textarea id={id} rows={4} spellCheck={false} value={String(value)} onChange={(e) => onChange(e.target.value)} maxLength={MAX_CSV_CHARS} placeholder={'date,SPY,AAPL\n2026-01-02,585.1,243.4\n2026-01-05,588.7,245.0'} aria-describedby={described(id, field.help, error)} className={`${control} p-2.5 font-mono text-xs`} />
      <div className='mb-1 mt-1.5 flex gap-3 text-xs font-medium'>
        <label className='inline-flex cursor-pointer items-center gap-1.5 text-primary hover:underline has-focus-visible:outline-2 has-focus-visible:outline-primary'>
          <Upload className='h-3.5 w-3.5' aria-hidden='true' /> Open a CSV file
          <input type='file' accept='.csv,.tsv,.txt,text/csv,text/plain' className='sr-only' onChange={async (e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) onChange(await file.text()); }} />
        </label>
        {value !== '' && <button type='button' className='text-muted-foreground hover:text-foreground' onClick={() => onChange('')}>Clear, use the sample</button>}
      </div>
    </Shell>
  );
}

// An editable table. Cells keep the raw text while it is being typed, so the
// row list passed up may hold strings until they parse.
function RowsControl({ id, field, value, text, error, onChange }: ControlProps<RowsField>) {
  const rows = (text !== undefined ? JSON.parse(text) : value) as RowValue[];
  const columns = Object.entries(field.columns);
  const fixed = field.minRows === field.maxRows;
  const set = (i: number, key: string, cell: string) => onChange(rows.map((row, k) => (k === i ? { ...row, [key]: cell } : row)));
  const blank = (): RowValue => ({ ...(rows.at(-1) ?? field.default.at(-1) ?? Object.fromEntries(columns.map(([k, c]) => [k, c.type === 'number' ? 0 : '']))) });
  return (
    <fieldset className='min-w-0' aria-describedby={described(id, field.help, error)}>
      <legend className='mb-1 text-sm font-medium text-foreground'>{field.label}</legend>
      {field.help && <p id={`${id}-help`} className='mb-2 text-xs leading-snug text-muted-foreground'>{field.help}</p>}
      <div className='relative overflow-x-auto rounded-lg border border-border'>
        <table className='w-full text-xs'>
          <thead className='bg-muted text-left text-foreground'>
            <tr><th scope='col' className='w-8 px-2 py-2 font-medium'><span className='sr-only'>Row</span></th>{columns.map(([key, c]) => <th key={key} scope='col' className='px-1.5 py-2 font-medium'>{c.label}</th>)}{!fixed && <th scope='col' className='w-9'><span className='sr-only'>Remove</span></th>}</tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} className='border-t border-border'>
                <th scope='row' className='px-2 text-center font-normal tabular-nums text-muted-foreground'>{i + 1}</th>
                {columns.map(([key, c]) => (
                  <td key={key} className='p-1'>
                    {fixed && c.type === 'text' ? <span className='block min-w-36 px-1.5 text-foreground'>{String(row[key])}</span> : (
                      <input
                        type={c.type === 'date' ? 'date' : 'text'} inputMode={c.type === 'number' ? 'decimal' : undefined} autoComplete='off' aria-label={`${field.label}, row ${i + 1}, ${c.label}`}
                        value={typeof row[key] === 'number' ? show(row[key]) : row[key]} onChange={(e) => set(i, key, e.target.value)}
                        className={`${control} h-8 px-1.5 text-xs ${c.type === 'number' ? 'min-w-20 tabular-nums' : 'min-w-28'}`}
                      />
                    )}
                  </td>
                ))}
                {!fixed && <td className='p-1'><button type='button' disabled={rows.length <= field.minRows} onClick={() => onChange(rows.filter((_, k) => k !== i))} aria-label={`Remove row ${i + 1} from ${field.label}`} className={`inline-flex h-8 w-8 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary ${rows.length <= field.minRows ? 'opacity-30' : ''}`}><Trash2 className='h-3.5 w-3.5' aria-hidden='true' /></button></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {error && <p id={`${id}-error`} className='mt-1 text-xs text-bad'>{error}</p>}
      {!fixed && <button type='button' disabled={rows.length >= field.maxRows} onClick={() => onChange([...rows, blank()])} className={`mt-2 inline-flex items-center gap-1.5 rounded text-xs font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary ${rows.length >= field.maxRows ? 'opacity-40' : ''}`}><Plus className='h-3.5 w-3.5' aria-hidden='true' /> Add a row</button>}
    </fieldset>
  );
}

export function FieldControl(props: { name: string; field: Field; value: Value; text?: string; error?: string; currency: Currency; onChange: (raw: unknown) => void }) {
  const id = `${useId()}-${props.name}`;
  const { field } = props;
  switch (field.kind) {
    case 'number': return <NumberControl {...props} id={id} field={field} />;
    case 'choice': return <ChoiceControl {...props} id={id} field={field} />;
    case 'csv': return <CsvControl {...props} id={id} field={field} />;
    case 'rows': return <RowsControl {...props} id={id} field={field} />;
    case 'date': return <Shell id={id} label={field.label} help={field.help} error={props.error}><input id={id} type='date' value={props.text ?? String(props.value)} onChange={(e) => props.onChange(e.target.value)} aria-describedby={described(id, field.help, props.error)} className={`${control} h-10 px-3`} /></Shell>;
    case 'flag':
      return (
        <div>
          <label className='flex cursor-pointer items-start gap-2.5 text-sm font-medium text-foreground'>
            <input type='checkbox' checked={props.value === true} onChange={(e) => props.onChange(e.target.checked)} aria-describedby={described(id, field.help)} className='mt-0.5 h-4 w-4 shrink-0 accent-primary' />
            {field.label}
          </label>
          {field.help && <p id={`${id}-help`} className='mt-1 pl-6.5 text-xs text-muted-foreground'>{field.help}</p>}
        </div>
      );
  }
}
