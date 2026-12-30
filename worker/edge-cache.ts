// What Workers Cache may store, and how (https://developers.cloudflare.com/workers/cache/).
//
// Every page a reader opens is prerendered at build time or by ISR, so its
// HTML is the same for everybody. The gateway in index.ts sends requests for
// that HTML to the cached StaticPages entrypoint, and a hit never starts
// Next.js. Everything else (Markdown, React Server Component payloads, APIs,
// auth) goes to Next.js as before.
//
// The cache key is the path and query string only. A request is therefore
// forwarded with nothing else of the client's in it: a header or parameter
// that Next.js never sees can neither split the cache nor poison an entry.
//
// Pure functions without Workers imports, unit-tested in
// tests/unit/edge-cache.test.ts.

// The prerendered pages. An allowlist, so a new route is uncached until it is
// added here. Patterns rather than an import of app/lib/agent/pages.ts, which
// would add 490 kB (article bodies, zod) to the code every isolate evaluates
// before its first request; the unit test fails when a registered page is
// missing. An unknown slug matches too: Next.js answers 404, never stored.
const PAGE_PATHS = [
  /^\/(?:resume|books|value-investing|work\/trishul)?$/,
  /^\/(?:open-source|writing|simulations)(?:\/[a-z0-9-]+)?$/,
  /^\/simulations\/topics\/[a-z0-9-]+$/,
  // Framed by other sites, and in no page registry; ?theme= is read in the browser.
  /^\/embed\/simulations\/[a-z0-9-]+$/,
];

// The Worker's cache is shared by all its hostnames, so only the canonical
// one is served from it: the apex must keep answering with its redirect
// (next.config.ts) if the zone rule that normally does so is ever removed.
const PAGE_HOSTS = new Set(['www.shreejitverma.com', 'localhost', '127.0.0.1', '[::1]']);

// Requests that want something other than the page's HTML:
// - rsc, next-*, x-nextjs-*, x-middleware-*: the Next.js router and actions.
// - x-isr, x-prerender-revalidate: OpenNext's queue regenerating an ISR page.
//   It calls this Worker through its public entrypoint, so answering it from
//   the cache would freeze those pages until the next deploy.
const BYPASS_HEADERS = /^(?:authorization|upgrade|rsc|next-.+|x-nextjs-.+|x-middleware-.+|x-isr|x-prerender-.+)$/;

// At least as broad as the Accept rule in next.config.ts, which decides.
const ACCEPTS_MARKDOWN = /text\/markdown/i;

// next build marks a page that is never regenerated with this s-maxage.
const PRERENDERED_FOR_GOOD = 31536000;
const DAY = 86400;
const HOUR = 3600;
const ISR_MAX_AGE = 600;

const EDGE_CACHE_CONTROL = 'cloudflare-cdn-cache-control';
// Marks a stored page and carries the Vary that Next.js sent with it, from
// the cached entrypoint to the gateway.
const STORED_VARY = 'x-edge-vary';

// Browsers revalidate every time, so a deploy is visible at once.
const BROWSER_CACHE_CONTROL = 'public, max-age=0, must-revalidate';

// The request for the cached entrypoint, or null when Next.js must answer.
export function cacheablePageRequest(request: Request): Request | null {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  const url = new URL(request.url);
  if (!PAGE_HOSTS.has(url.hostname) || !PAGE_PATHS.some((pattern) => pattern.test(url.pathname))) return null;
  if (url.searchParams.has('_rsc')) return null;
  if (ACCEPTS_MARKDOWN.test(request.headers.get('accept') ?? '')) return null;
  for (const name of request.headers.keys()) if (BYPASS_HEADERS.test(name)) return null;
  // No page reads its query string on the server; ?s= (simulation share
  // links) and utm_* are read in the browser, from its own address bar.
  return pageRequest(request.method, `${url.origin}${url.pathname}`);
}

// Also applied inside the cached entrypoint: Workers Cache adds
// If-None-Match when it refreshes an entry, and a 304 from Next.js has no
// HTML to judge or store. Host is what OpenNext puts in its ISR queue message.
export function pageRequest(method: string, url: string): Request {
  return new Request(url, { method, headers: { accept: 'text/html', host: new URL(url).host } });
}

// How long Workers Cache may keep a response, or null for not at all.
export function edgeCacheControl(response: Response): string | null {
  const cacheControl = response.headers.get('cache-control') ?? '';
  if (response.status !== 200 || response.headers.has('set-cookie')) return null;
  if (!response.headers.get('content-type')?.startsWith('text/html')) return null;
  if (/\b(?:no-store|no-cache|private)\b/i.test(cacheControl)) return null;
  const sharedMaxAge = Number(/\bs-maxage=(\d+)/i.exec(cacheControl)?.[1] ?? 0);
  if (sharedMaxAge === 0) return null;
  // max-age, not s-maxage: s-maxage turns stale-while-revalidate off.
  if (sharedMaxAge >= PRERENDERED_FOR_GOOD) return `public, max-age=${DAY}, stale-while-revalidate=${DAY}, stale-if-error=${DAY}`;
  // ISR. OpenNext sends the seconds left, and 2 for a page it is regenerating.
  return `public, max-age=${Math.min(sharedMaxAge, ISR_MAX_AGE)}, stale-while-revalidate=${HOUR}, stale-if-error=${DAY}`;
}

// What the cached entrypoint returns, and so what Workers Cache stores.
export function toStoredPage(response: Response): Response {
  const stored = new Response(response.body, response);
  const cacheControl = edgeCacheControl(response);
  // Explicit, because a response without a directive is stored by default.
  stored.headers.set(EDGE_CACHE_CONTROL, cacheControl ?? 'no-store');
  if (cacheControl) {
    stored.headers.set(STORED_VARY, response.headers.get('vary') ?? '');
    stored.headers.delete('vary');
    // Set by the gateway instead: must-revalidate next to the edge directive
    // could turn stale-while-revalidate off.
    stored.headers.delete('cache-control');
  }
  return stored;
}

// What the gateway sends to the client for a response of the cached entrypoint.
export function toClientPage(request: Request, stored: Response): Response {
  const headers = new Headers(stored.headers);
  headers.delete(EDGE_CACHE_CONTROL);
  const cacheStatus = headers.get('cf-cache-status');
  if (cacheStatus) headers.set('x-page-cache', cacheStatus);

  const vary = headers.get(STORED_VARY);
  if (vary === null) return new Response(stored.body, { status: stored.status, statusText: stored.statusText, headers });
  headers.delete(STORED_VARY);
  headers.set('cache-control', BROWSER_CACHE_CONTROL);
  // The browser keeps this response, and its router asks for React Server
  // Component payloads at the same path: they must not match each other.
  if (vary) headers.set('vary', vary);

  if (matchesEtag(request.headers.get('if-none-match'), headers.get('etag'))) {
    void stored.body?.cancel();
    headers.delete('content-type');
    return new Response(null, { status: 304, headers });
  }
  return new Response(stored.body, { status: stored.status, headers });
}

// Weak comparison (RFC 9110, 13.1.2): Cloudflare weakens the ETag of a
// response it compresses. Next.js ETags never contain a comma.
function matchesEtag(ifNoneMatch: string | null, etag: string | null): boolean {
  if (!ifNoneMatch || !etag) return false;
  const opaque = (tag: string) => tag.trim().replace(/^W\//, '');
  return ifNoneMatch.trim() === '*' || ifNoneMatch.split(',').some((tag) => opaque(tag) === opaque(etag));
}
