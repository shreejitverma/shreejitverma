// The Cloudflare Workers bindings (Durable Objects, service bindings) when the
// app runs on Workers through OpenNext, and undefined under `next start` or
// `next dev`, where getCloudflareContext throws because no Worker context
// exists. Callers that need a binding in production must fail closed on
// undefined themselves (see requiresProductionConfig).

import { getCloudflareContext } from '@opennextjs/cloudflare';

export function cloudflareEnv(): CloudflareEnv | undefined {
  try {
    return getCloudflareContext().env;
  } catch {
    return undefined;
  }
}
