'use client';

import { useState } from 'react';
import { formatValue, type Currency } from '@/app/lib/simulations/format';
import type { Table } from '@/app/lib/simulations/types';

const PREVIEW = 12;

export function ResultTable({ table, currency }: { table: Table; currency: Currency }) {
  const [open, setOpen] = useState(false);
  const rows = open ? table.rows : table.rows.slice(0, PREVIEW);
  const numbers = table.heat ? table.rows.flatMap((r) => r.slice(1)).filter((x): x is number => typeof x === 'number' && Number.isFinite(x)) : [];
  const [lo, hi] = [Math.min(...numbers), Math.max(...numbers)];
  const tint = (x: unknown, k: number) => (table.heat && k > 0 && typeof x === 'number' && hi > lo ? { background: `color-mix(in srgb, var(--viz-1) ${Math.round(4 + 26 * ((x - lo) / (hi - lo)))}%, transparent)` } : undefined);
  return (
    <section className='min-w-0 rounded-2xl border border-border bg-card'>
      <h3 className='px-4 pb-3 pt-4 text-sm font-semibold text-foreground md:px-5'>{table.title}</h3>
      <div className={`overflow-auto focus-visible:outline-2 focus-visible:outline-primary ${open ? 'max-h-[70vh]' : ''}`} tabIndex={0} role='region' aria-label={`${table.title}, scrollable table`}>
        <table className='w-full text-xs tabular-nums md:text-sm'>
          <thead className='sticky top-0 bg-muted'>
            <tr>{table.columns.map((c, i) => <th key={i} scope='col' className={`whitespace-nowrap px-3 py-2 font-medium text-foreground first:pl-4 last:pr-4 md:first:pl-5 md:last:pr-5 ${c.format && i > 0 ? 'text-right' : 'text-left'}`}>{c.label}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((row, i) => {
              const strong = table.highlight?.includes(i);
              return (
                <tr key={i} className={`border-t border-border ${strong ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}>
                  {row.map((cell, k) => <td key={k} style={tint(cell, k)} className={`px-3 py-2 first:pl-4 last:pr-4 md:first:pl-5 md:last:pr-5 ${table.columns[k].format ? 'whitespace-nowrap' : 'min-w-28'} ${table.columns[k].format && k > 0 ? 'text-right' : 'text-left'} ${table.heat && k > 0 ? 'text-foreground' : ''}`}>{typeof cell === 'number' ? formatValue(cell, table.columns[k].format ?? 'num', currency) : cell ?? '-'}</td>)}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {table.rows.length > PREVIEW && (
        <button type='button' onClick={() => setOpen(!open)} aria-expanded={open} className='no-print w-full rounded-b-2xl border-t border-border px-4 py-2.5 text-xs font-medium text-primary hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary'>
          {open ? 'Show fewer rows' : `Show all ${table.rows.length.toLocaleString('en-US')} rows`}
        </button>
      )}
      {table.note && <p className='px-4 pb-4 pt-3 text-xs text-muted-foreground md:px-5'>{table.note}</p>}
    </section>
  );
}
