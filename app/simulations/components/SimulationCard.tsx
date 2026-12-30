import Link from 'next/link';
import type { ReactNode } from 'react';
import { simulationPath, type CatalogEntry } from '@/app/lib/simulations/catalog';
import { REGION_LABELS } from './regions';

// One simulation in a list. The whole card is the link target; `action`
// sits above it.
export function SimulationCard({ entry, heading: Heading, action }: { entry: CatalogEntry; heading: 'h3' | 'h4'; action?: ReactNode }) {
  return (
    <article className='group relative flex h-full flex-col rounded-2xl border border-border bg-card p-4 transition-colors hover:border-primary/50'>
      <div className='flex items-start justify-between gap-2'>
        <Heading className='font-semibold leading-snug text-foreground'>
          <Link href={simulationPath(entry.slug)} prefetch={false} className='outline-none transition-colors after:absolute after:inset-0 after:rounded-2xl group-hover:text-primary focus-visible:after:outline-2 focus-visible:after:outline-primary'>{entry.title}</Link>
        </Heading>
        {action}
      </div>
      <p className='mt-1.5 text-sm leading-relaxed text-muted-foreground'>{entry.summary}</p>
      {entry.region !== 'global' && <p className='mt-auto pt-3 font-mono text-xs text-primary'>{REGION_LABELS[entry.region]}</p>}
    </article>
  );
}
