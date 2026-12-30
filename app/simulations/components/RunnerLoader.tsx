'use client';

// Picks the code chunk that holds a simulation's model. next/dynamic keeps
// server rendering, so the default result is in the HTML, and splits each
// module out, so a page downloads its own dozen models and not all hundred.

import dynamic from 'next/dynamic';
import type { ModuleId } from '@/app/lib/simulations/catalog';
import type { RunnerProps } from './Runner';

const RUNNERS = {
  statistics: dynamic(() => import('./runners/statistics')),
  yields: dynamic(() => import('./runners/yields')),
  rates: dynamic(() => import('./runners/rates')),
  options: dynamic(() => import('./runners/options')),
  credit: dynamic(() => import('./runners/credit')),
  portfolio: dynamic(() => import('./runners/portfolio')),
  quant: dynamic(() => import('./runners/quant')),
  banking: dynamic(() => import('./runners/banking')),
  corporate: dynamic(() => import('./runners/corporate')),
  loans: dynamic(() => import('./runners/loans')),
  investing: dynamic(() => import('./runners/investing')),
  regional: dynamic(() => import('./runners/regional')),
} satisfies Record<ModuleId, unknown>;

export function RunnerLoader({ module, ...props }: RunnerProps & { module: ModuleId }) {
  const Run = RUNNERS[module];
  return <Run {...props} />;
}
