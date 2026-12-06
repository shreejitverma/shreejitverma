// OpenNext adapter configuration for Cloudflare Workers
// (https://opennext.js.org/cloudflare/caching).
//
// The ISR pages (/, /open-source, revalidated every 6 hours for the GitHub
// numbers) keep their cache in R2, fronted by the Cache API in each
// location; revalidations run through a Durable Object queue so one stale
// page triggers one regeneration, not one per request. No tag cache: the app
// never calls revalidateTag or revalidatePath.

import { defineCloudflareConfig } from '@opennextjs/cloudflare';
import r2IncrementalCache from '@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache';
import { withRegionalCache } from '@opennextjs/cloudflare/overrides/incremental-cache/regional-cache';
import doQueue from '@opennextjs/cloudflare/overrides/queue/do-queue';

export default defineCloudflareConfig({
  incrementalCache: withRegionalCache(r2IncrementalCache, { mode: 'long-lived' }),
  queue: doQueue,
});
