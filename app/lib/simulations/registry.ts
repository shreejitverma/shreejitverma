// Loads a simulation's model on demand. Each ./defs file is its own chunk, so
// opening one page never downloads the other ninety-nine models.

import { findSimulation, type ModuleId } from './catalog';
import type { AnyDefinition } from './types';

export const MODULES: Record<ModuleId, () => Promise<AnyDefinition[]>> = {
  statistics: () => import('./defs/statistics').then((x) => x.statistics),
  yields: () => import('./defs/yields').then((x) => x.yields),
  rates: () => import('./defs/rates').then((x) => x.rates),
  options: () => import('./defs/options').then((x) => x.options),
  credit: () => import('./defs/credit').then((x) => x.credit),
  portfolio: () => import('./defs/portfolio').then((x) => x.portfolio),
  quant: () => import('./defs/quant').then((x) => x.quant),
  banking: () => import('./defs/banking').then((x) => x.banking),
  corporate: () => import('./defs/corporate').then((x) => x.corporate),
  loans: () => import('./defs/loans').then((x) => x.loans),
  investing: () => import('./defs/investing').then((x) => x.investing),
  regional: () => import('./defs/regional').then((x) => x.regional),
};

export async function loadDefinition(slug: string): Promise<AnyDefinition | undefined> {
  const entry = findSimulation(slug);
  return entry && (await MODULES[entry.module]()).find((definition) => definition.slug === slug);
}
