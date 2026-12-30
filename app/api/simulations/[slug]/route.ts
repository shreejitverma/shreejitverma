import type { NextRequest } from 'next/server';
import { corsPreflight, jsonResponse } from '@/app/lib/agent/http';
import { describeSimulation, runSimulation } from '@/app/lib/simulations/api';

// GET /api/simulations/<slug>?<input>=<value>: runs the simulation, with
// defaults for anything left out. `?describe` returns its inputs instead.
export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const query = request.nextUrl.searchParams;
  const outcome = query.has('describe') ? await describeSimulation(slug) : await runSimulation(slug, Object.fromEntries(query));
  return jsonResponse(outcome.body, 'application/json', outcome.status === 200 ? { request } : { status: outcome.status, cacheControl: 'no-store' });
}

export const OPTIONS = corsPreflight;
