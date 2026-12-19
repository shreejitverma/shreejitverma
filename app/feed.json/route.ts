import { buildJsonFeed } from '@/app/lib/content/feed';
import { FEED_CHANNEL, feedItems } from '@/app/lib/feeds';

// JSON Feed 1.1 (https://jsonfeed.org/version/1.1) twin of /feed.xml.
export const dynamic = 'force-static';

export function GET() {
  return new Response(JSON.stringify(buildJsonFeed(FEED_CHANNEL, feedItems()), null, 2), {
    headers: { 'Content-Type': 'application/feed+json; charset=utf-8' },
  });
}
