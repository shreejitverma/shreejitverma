import type { NextRequest } from 'next/server';
import { corsPreflight, jsonResponse } from '@/app/lib/agent/http';
import { CATEGORIES } from '@/app/lib/simulations/catalog';
import { listSimulations } from '@/app/lib/simulations/api';

// GET /api/simulations?q=<keywords>&category=<id>, described in /openapi.json.
export function GET(request: NextRequest) {
  const query = (request.nextUrl.searchParams.get('q') ?? '').slice(0, 200);
  const category = request.nextUrl.searchParams.get('category') ?? undefined;
  if (category !== undefined && !Object.hasOwn(CATEGORIES, category)) {
    return jsonResponse({ error: `Unknown category. Use one of: ${Object.keys(CATEGORIES).join(', ')}.` }, 'application/json', { status: 400, cacheControl: 'no-store' });
  }
  const simulations = listSimulations(query, category);
  return jsonResponse({ total: simulations.length, simulations }, 'application/json', { request });
}

export const OPTIONS = corsPreflight;
