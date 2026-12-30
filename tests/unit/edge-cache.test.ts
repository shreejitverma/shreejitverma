import { describe, expect, it } from 'vitest';
import { SIMULATION_PAGES, SITE_PAGES } from '@/app/lib/agent/pages';
import { cacheablePageRequest, edgeCacheControl, toClientPage, toStoredPage } from '@/worker/edge-cache';

const ORIGIN = 'https://www.shreejitverma.com';
const NEXT_VARY = 'rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch';
const request = (path: string, headers: Record<string, string> = {}, method = 'GET') =>
  new Request(new URL(path, ORIGIN), { method, headers });
const html = (cacheControl: string | null, init: { status?: number; headers?: Record<string, string> } = {}) =>
  new Response('<p>page</p>', {
    status: init.status ?? 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      ...(cacheControl === null ? {} : { 'cache-control': cacheControl }),
      vary: NEXT_VARY,
      etag: '"abc"',
      ...init.headers,
    },
  });

describe('cacheablePageRequest', () => {
  it('accepts every registered page', () => {
    const uncached = [...SITE_PAGES, ...SIMULATION_PAGES].map((page) => page.path).filter((path) => !cacheablePageRequest(request(path)));
    expect(uncached, 'add these to PAGE_PATHS in worker/edge-cache.ts').toEqual([]);
    expect(cacheablePageRequest(request('/simulations/topics/options'))).not.toBeNull();
    expect(cacheablePageRequest(request('/embed/simulations/black-scholes?theme=light'))?.url).toBe(`${ORIGIN}/embed/simulations/black-scholes`);
  });

  it.each([
    '/api/simulations', '/api/search', '/mcp', '/mcp/recruiter', '/a2a', '/agent/identity', '/oauth/authorize', '/oauth/token',
    '/claim', '/claim/complete', '/md', '/md/resume', '/resume.md', '/index.md', '/auth.md', '/.well-known/search', '/.well-known/security.txt',
    '/feed.xml', '/feed.json', '/sitemap.xml', '/robots.txt', '/llms.txt', '/resume.json', '/openapi.json', '/opengraph-image',
    '/writing/frtb-for-engineers/opengraph-image', '/simulations/black-scholes/opengraph-image', '/_next/image', '/_next/static/x.js',
    '/resume/', '//resume', '/resume%2f', '/Resume', '/unknown', '/work', '/simulations/topics/a/b', '/embed', '/embed/simulations',
  ])('leaves %s to Next.js', (path) => {
    expect(cacheablePageRequest(new Request(`${ORIGIN}${path}`))).toBeNull();
  });

  it.each([
    ['authorization', 'Bearer x'], ['rsc', '1'], ['next-router-prefetch', '1'], ['next-router-state-tree', '[]'],
    ['next-router-segment-prefetch', '/_tree'], ['next-url', '/'], ['next-action', 'id'], ['x-nextjs-data', '1'],
    ['upgrade', 'websocket'],
    ['accept', 'text/markdown'], ['accept', 'text/html;q=0.5, Text/Markdown'],
    // OpenNext's ISR queue (DOQueueHandler.executeRevalidation).
    ['x-isr', '1'], ['x-prerender-revalidate', 'id'],
  ])('leaves a request with %s: %s to Next.js', (name, value) => {
    expect(cacheablePageRequest(request('/resume', { [name]: value }))).toBeNull();
  });

  it('leaves other methods, RSC queries, and other hosts to Next.js', () => {
    expect(cacheablePageRequest(request('/resume', {}, 'POST'))).toBeNull();
    expect(cacheablePageRequest(request('/resume', {}, 'OPTIONS'))).toBeNull();
    expect(cacheablePageRequest(request('/resume?_rsc=abc'))).toBeNull();
    expect(cacheablePageRequest(new Request('https://shreejitverma.com/resume'))).toBeNull();
  });

  it('forwards nothing of the client but the method and the path', () => {
    const forwarded = cacheablePageRequest(request('/simulations/black-scholes?s=120&utm_source=x', {
      accept: 'text/html,*/*', cookie: 'a=b', range: 'bytes=0-9', 'if-none-match': '"abc"', 'accept-encoding': 'br',
      'user-agent': 'x', 'x-forwarded-host': 'evil.example', 'x-original-url': '/claim',
    }, 'HEAD'));
    expect(forwarded?.url).toBe(`${ORIGIN}/simulations/black-scholes`);
    expect(forwarded?.method).toBe('HEAD');
    expect(Object.fromEntries(forwarded!.headers)).toEqual({ accept: 'text/html', host: 'www.shreejitverma.com' });
  });
});

describe('edgeCacheControl', () => {
  it('keeps a page prerendered for good for a day', () => {
    expect(edgeCacheControl(html('s-maxage=31536000'))).toBe('public, max-age=86400, stale-while-revalidate=86400, stale-if-error=86400');
  });

  it.each([[21600, 600], [21595, 600], [120, 120], [2, 2]])('keeps an ISR page with s-maxage=%i for %i seconds', (sent, kept) => {
    expect(edgeCacheControl(html(`s-maxage=${sent}, stale-while-revalidate=2592000`))).toMatch(new RegExp(`^public, max-age=${kept}, stale-while-revalidate=3600,`));
  });

  it.each<[string, Response]>([
    ['a 404', html('s-maxage=31536000', { status: 404 })],
    ['a redirect', html('s-maxage=31536000', { status: 308 })],
    ['a 500', html('s-maxage=31536000', { status: 500 })],
    ['Set-Cookie', html('s-maxage=31536000', { headers: { 'set-cookie': 'a=b' } })],
    ['no-store', html('private, no-cache, no-store, max-age=0, must-revalidate')],
    ['private', html('private, s-maxage=600')],
    ['no Cache-Control', html(null)],
    ['no s-maxage', html('public, max-age=600')],
    ['an RSC payload', html('s-maxage=31536000', { headers: { 'content-type': 'text/x-component' } })],
  ])('refuses %s', (_, response) => {
    expect(edgeCacheControl(response)).toBeNull();
    expect(toStoredPage(response).headers.get('cloudflare-cdn-cache-control')).toBe('no-store');
  });
});

describe('a page on its way to the client', () => {
  const stored = () => toStoredPage(html('s-maxage=31536000'));

  it('is stored without Vary or a browser directive', () => {
    expect(stored().headers.has('vary')).toBe(false);
    expect(stored().headers.has('cache-control')).toBe(false);
  });

  it('gets the Next.js Vary back and is revalidated by browsers', async () => {
    const response = toClientPage(request('/resume'), stored());
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('<p>page</p>');
    expect(Object.fromEntries(response.headers)).toEqual({
      'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, must-revalidate', vary: NEXT_VARY, etag: '"abc"',
    });
  });

  it('reports the cache status under a name Cloudflare does not manage', () => {
    const hit = stored();
    hit.headers.set('cf-cache-status', 'HIT');
    expect(toClientPage(request('/resume'), hit).headers.get('x-page-cache')).toBe('HIT');
  });

  it.each(['"abc"', 'W/"abc"', '"x", W/"abc"', '*'])('answers 304 to If-None-Match: %s', async (tag) => {
    const response = toClientPage(request('/resume', { 'if-none-match': tag }), stored());
    expect(response.status).toBe(304);
    expect(await response.text()).toBe('');
    expect(response.headers.get('etag')).toBe('"abc"');
    expect(response.headers.get('vary')).toBe(NEXT_VARY);
  });

  it('answers 200 to an outdated If-None-Match', () => {
    expect(toClientPage(request('/resume', { 'if-none-match': '"old"' }), stored()).status).toBe(200);
  });

  it('passes a response that was not stored through unchanged', () => {
    const cacheControl = 'private, no-cache, no-store, max-age=0, must-revalidate';
    const response = toClientPage(request('/writing/none', { 'if-none-match': '"abc"' }), toStoredPage(html(cacheControl, { status: 404 })));
    expect(response.status).toBe(404);
    expect(response.headers.get('cache-control')).toBe(cacheControl);
    expect(response.headers.get('vary')).toBe(NEXT_VARY);
    expect(response.headers.has('cloudflare-cdn-cache-control')).toBe(false);
  });
});
