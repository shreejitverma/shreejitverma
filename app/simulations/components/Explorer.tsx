'use client';

import Link from '@/app/components/PageLink';
import { useDeferredValue, useEffect, useRef, useState } from 'react';
import { Search, Star, X } from 'lucide-react';
import { CATEGORIES, SIMULATIONS, findSimulation, searchSimulations, topicPath, type CatalogEntry, type CategoryId } from '@/app/lib/simulations/catalog';
import type { Region } from '@/app/lib/simulations/types';
import { SimulationCard } from './SimulationCard';
import { control } from './Inputs';
import { REGION_LABELS } from './regions';
import { useHydrated } from '@/app/components/useHydrated';
import { useFavorites, useRecent } from './stores';

const ORDER = Object.keys(CATEGORIES) as CategoryId[];
const grid = 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';

export function Explorer() {
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState<Region | 'all'>('all');
  const [favorites, toggle] = useFavorites();
  const recent = useRecent();
  const box = useRef<HTMLInputElement>(null);
  const search = useDeferredValue(query);
  const hydrated = useHydrated();

  // "/" jumps to the search box, as on GitHub, unless something is being typed.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey || target.closest('input, textarea, select, [contenteditable]')) return;
      event.preventDefault();
      box.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const pool = region === 'all' ? SIMULATIONS : SIMULATIONS.filter((s) => s.region === region);
  const searching = search.trim() !== '';
  const found = searchSimulations(search, pool);
  const known = (slugs: string[]) => slugs.flatMap((slug) => findSimulation(slug) ?? []);
  const card = (entry: CatalogEntry) => {
    const saved = favorites.includes(entry.slug);
    return (
      <li key={entry.slug}>
        <SimulationCard entry={entry} heading='h3' action={
          <button type='button' onClick={() => toggle(entry.slug)} aria-pressed={saved} aria-label={`Save ${entry.title}`} title={saved ? 'Remove from saved' : 'Save'} className='relative z-10 -m-2 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary'>
            <Star className={`h-4 w-4 ${saved ? 'fill-current text-warn' : ''}`} aria-hidden='true' />
          </button>
        } />
      </li>
    );
  };

  // Disabled until React is attached, so early typing is never lost.
  return (
    <fieldset disabled={!hydrated} className='min-w-0'>
      <div className='sticky top-16 z-20 -mx-4 mb-8 border-b border-border bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6'>
        <div className='flex flex-col gap-3 sm:flex-row'>
          <div className='relative flex-1'>
            <Search className='pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground' aria-hidden='true' />
            <input ref={box} type='text' role='searchbox' value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setQuery(''); }} aria-label='Search simulations' placeholder='Search: LBO, implied vol, mortgage, t-test' autoComplete='off' className={`${control} h-11 pl-10 pr-10 text-base sm:text-sm`} />
            {query && <button type='button' onClick={() => { setQuery(''); box.current?.focus(); }} aria-label='Clear search' className='absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary'><X className='h-4 w-4' aria-hidden='true' /></button>}
          </div>
          <select aria-label='Region' value={region} onChange={(e) => setRegion(e.target.value as Region | 'all')} className={`${control} h-11 px-3 sm:w-48`}>
            <option value='all'>All regions</option>
            {(Object.keys(REGION_LABELS) as Region[]).map((r) => <option key={r} value={r}>{REGION_LABELS[r]}{r === 'global' ? '' : ' rules'}</option>)}
          </select>
        </div>
        {!searching && (
          <nav aria-label='Topics' className='mt-3 flex gap-2 overflow-x-auto pb-1'>
            {ORDER.filter((id) => pool.some((s) => s.category === id)).map((id) => <a key={id} href={`#${id}`} className='shrink-0 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary focus-visible:outline-2 focus-visible:outline-primary'>{CATEGORIES[id].short}</a>)}
          </nav>
        )}
      </div>

      <p role='status' aria-live='polite' className={searching ? 'mb-4 text-sm text-muted-foreground' : 'sr-only'}>{searching ? `${found.length} ${found.length === 1 ? 'simulation matches' : 'simulations match'} "${search.trim()}"` : ''}</p>
      {searching ? (
        found.length ? <><h2 className='sr-only'>Search results</h2><ul className={grid}>{found.map(card)}</ul></> : (
          <div className='rounded-2xl border border-dashed border-border p-10 text-center'>
            <p className='font-semibold text-foreground'>No match</p>
            <p className='mt-1 text-sm text-muted-foreground'>Try a shorter word, an abbreviation such as IRR or VaR, or another region.</p>
          </div>
        )
      ) : (
        <div className='space-y-14'>
          {([['Saved', known(favorites)], ['Recently opened', known(recent).filter((s) => !favorites.includes(s.slug)).slice(0, 4)]] as const).map(([name, entries]) => entries.length > 0 && (
            <section key={name} aria-label={name}><h2 className='mb-4 text-xl font-bold text-foreground'>{name}</h2><ul className={grid}>{entries.map(card)}</ul></section>
          ))}
          {ORDER.map((id) => {
            const entries = pool.filter((s) => s.category === id);
            return entries.length > 0 && (
              <section key={id} id={id} aria-labelledby={`${id}-title`} className='scroll-mt-52 sm:scroll-mt-44'>
                <div className='mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-1'>
                  <h2 id={`${id}-title`} className='text-2xl font-bold text-foreground'><Link href={topicPath(id)} className='underline-offset-4 transition-colors hover:text-primary hover:underline'>{CATEGORIES[id].title}</Link></h2>
                  <p className='text-sm text-muted-foreground'>{CATEGORIES[id].blurb}</p>
                </div>
                <ul className={grid}>{entries.map(card)}</ul>
              </section>
            );
          })}
        </div>
      )}
    </fieldset>
  );
}
