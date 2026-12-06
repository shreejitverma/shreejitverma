import type { NextRequest } from 'next/server';
import { searchResultsMarkdown, searchUsageMarkdown } from '@/app/lib/agent/agent-search';
import { corsPreflight, textResponse } from '@/app/lib/agent/http';
import { parseSearchLimit, searchProfile } from '@/app/lib/agent/knowledge';

// GET /.well-known/search?q=<query>&limit=<1-20>: Search for Agents
// (Markdown). Advertised by the agent:* meta tags in app/layout.tsx and the
// front matter of every Markdown page.
export function GET(request: NextRequest) {
  const query = (request.nextUrl.searchParams.get('q') ?? '').trim();
  if (!query || query.length > 200) {
    return textResponse(searchUsageMarkdown(), 'text/markdown', { status: 400, cacheControl: 'no-store' });
  }
  const limit = parseSearchLimit(request.nextUrl.searchParams.get('limit'));
  return textResponse(searchResultsMarkdown(query, searchProfile(query, limit)), 'text/markdown', { request });
}

export const OPTIONS = corsPreflight;
