'use client';

// Small per-visitor preferences kept in this browser: currency, favorites,
// and recently opened simulations. Nothing here leaves the device.

import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { isCurrency, type Currency } from '@/app/lib/simulations/format';

const EVENT = 'simulations-store';

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null; // storage blocked: fall back to defaults
  }
}
function write(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage blocked or full. The preference lasts for this page only.
  }
  window.dispatchEvent(new Event(EVENT));
}
const subscribe = (notify: () => void) => {
  window.addEventListener(EVENT, notify);
  window.addEventListener('storage', notify);
  return () => {
    window.removeEventListener(EVENT, notify);
    window.removeEventListener('storage', notify);
  };
};
const useStored = (key: string) => useSyncExternalStore(subscribe, () => read(key), () => null);

export function useCurrency(): [Currency, (value: Currency) => void] {
  const stored = useStored('sim-currency');
  return [isCurrency(stored) ? stored : 'USD', useCallback((value) => write('sim-currency', value), [])];
}

function parseList(raw: string | null): string[] {
  try {
    const list: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function useFavorites(): [string[], (slug: string) => void] {
  const raw = useStored('sim-favorites');
  const list = useMemo(() => parseList(raw), [raw]);
  return [list, useCallback((slug) => {
    const now = parseList(read('sim-favorites'));
    write('sim-favorites', JSON.stringify(now.includes(slug) ? now.filter((s) => s !== slug) : [slug, ...now]));
  }, [])];
}

export function useRecent(): string[] {
  const raw = useStored('sim-recent');
  return useMemo(() => parseList(raw), [raw]);
}
export const recordVisit = (slug: string) => write('sim-recent', JSON.stringify([slug, ...parseList(read('sim-recent')).filter((s) => s !== slug)].slice(0, 8)));
