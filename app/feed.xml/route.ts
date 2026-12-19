import { buildRss } from '@/app/lib/content/feed';
import { FEED_CHANNEL, feedItems } from '@/app/lib/feeds';

// RSS 2.0 feed of every article with its full content (content:encoded),
// newest first. Prerendered at build time from app/lib/writing.ts; the JSON
// Feed twin is app/feed.json. Both are advertised in every page's <head>.
export const dynamic = 'force-static';

export function GET() {
  return new Response(buildRss(FEED_CHANNEL, feedItems()), {
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
  });
}
