import { test, expect, type Page } from '@playwright/test';
import { SIMULATION_PAGES } from '../app/lib/agent/pages';
import { ARTICLES, PAGES, SITE, TARGETS_LOOPBACK, instant } from './helpers';

// Crawl efficiency: honest sitemap dates, revalidation with 304s, and the
// RSS and JSON feeds. XML is parsed with the browser's DOMParser so assertions are
// about the documents' meaning, not their text.

async function parseXml(page: Page, path: string) {
  await page.goto('/robots.txt');
  return page.evaluate(async (url) => {
    const doc = new DOMParser().parseFromString(await (await fetch(url)).text(), 'application/xml');
    if (doc.querySelector('parsererror')) throw new Error(`${url} is not well-formed XML`);
    return doc.documentElement.outerHTML;
  }, path);
}

test.describe('Sitemap dates', () => {
  test('only pages with a real date carry lastmod, and it equals that date', async ({ page }) => {
    await page.goto('/robots.txt');
    const entries = await page.evaluate(async () => {
      const doc = new DOMParser().parseFromString(await (await fetch('/sitemap.xml')).text(), 'application/xml');
      return [...doc.getElementsByTagName('url')].map((u) => ({
        loc: u.getElementsByTagName('loc')[0].textContent,
        lastmod: u.getElementsByTagName('lastmod')[0]?.textContent ?? null,
      }));
    });
    const dates = new Map(
      [...ARTICLES, ...SIMULATION_PAGES.map((p) => ({ path: p.path, published: p.published!, updated: p.updated }))].map(({ path, published, updated }) => [`${SITE}${path}`, instant(updated ?? published).toISOString().slice(0, 10)]),
    );
    const expectedLocations = [...PAGES.map(({ canonical }) => canonical), ...SIMULATION_PAGES.map(({ path }) => `${SITE}${path}`), `${SITE}/Shreejit_Verma_Resume.pdf`].sort();
    expect(entries.map(({ loc }) => loc).sort()).toEqual(expectedLocations);
    for (const { loc, lastmod } of entries) {
      const published = dates.get(loc);
      if (published) {
        expect(lastmod, loc).not.toBeNull();
        expect(new Date(lastmod!).toISOString().slice(0, 10), loc).toBe(published);
      } else {
        // Undated pages must not claim a change on every deploy.
        expect(lastmod, loc).toBeNull();
      }
    }
  });
});

test.describe('Revalidation', () => {
  const opaqueTag = (etag: string) => (TARGETS_LOOPBACK ? etag : etag.replace(/^W\//, ''));

  for (const path of ['/resume.json', '/llms.txt', '/mcp/server-card', '/.well-known/agent-card.json', '/index.md']) {
    test(`${path} answers a matching If-None-Match with 304 and no body`, async ({ request }) => {
      const first = await request.get(path);
      expect(first.status()).toBe(200);
      // The site sends a strong tag. Against a deployment behind Cloudflare,
      // the edge weakens it (W/) when it compresses the response, which is
      // correct (RFC 9110 8.8.1), so there the opaque tag is compared with any
      // W/ prefix removed; on a loopback host the tag must stay strong.
      const etag = opaqueTag(first.headers()['etag']);
      expect(etag).toMatch(/^"[\w-]+"$/);

      const again = await request.get(path, { headers: { 'If-None-Match': etag } });
      expect(again.status()).toBe(304);
      expect((await again.body()).length).toBe(0);
      expect(opaqueTag(again.headers()['etag'])).toBe(etag);
      expect(again.headers()['content-type']).toBeUndefined();

      // A weak form of the same tag from an intermediary still matches (RFC 9110 13.1.2).
      expect((await request.get(path, { headers: { 'If-None-Match': `W/${etag}` } })).status()).toBe(304);
      expect((await request.get(path, { headers: { 'If-None-Match': `"stale", ${etag}` } })).status()).toBe(304);
      expect((await request.get(path, { headers: { 'If-None-Match': '*' } })).status()).toBe(304);
      // A stale tag gets the full representation.
      expect((await request.get(path, { headers: { 'If-None-Match': '"stale"' } })).status()).toBe(200);
    });
  }

  test('error responses carry no validator', async ({ request }) => {
    const missing = await request.get('/api/search');
    expect(missing.status()).toBe(400);
    expect(missing.headers()['etag']).toBeUndefined();
  });
});

test.describe('Feeds', () => {
  const newestFirst = () =>
    [...ARTICLES].sort((a, b) => instant(b.published).getTime() - instant(a.published).getTime()).map(({ path }) => `${SITE}${path}`);

  test('/feed.xml is well-formed RSS 2.0 listing every article with full content, newest first', async ({ page, request }) => {
    const response = await request.get('/feed.xml');
    expect(response.headers()['content-type']).toContain('application/rss+xml');
    await parseXml(page, '/feed.xml');
    const feed = await page.evaluate(async () => {
      const doc = new DOMParser().parseFromString(await (await fetch('/feed.xml')).text(), 'application/xml');
      const content = 'http://purl.org/rss/1.0/modules/content/';
      return {
        version: doc.documentElement.getAttribute('version'),
        self: doc.querySelector('channel > link[rel="self"]')?.getAttribute('href'),
        items: [...doc.querySelectorAll('item')].map((item) => {
          const html = item.getElementsByTagNameNS(content, 'encoded')[0]?.textContent ?? '';
          // Relative URLs break in feed readers. Only real attributes count:
          // HTML shown as code (&#x3C;a href="/x">) is text, and stays as written.
          const relativeUrls = [...new DOMParser().parseFromString(html, 'text/html').querySelectorAll('[href],[src]')]
            .flatMap((el) => [el.getAttribute('href'), el.getAttribute('src')])
            .filter((url): url is string => url !== null && /^(?:\/(?!\/)|#)/.test(url));
          return {
            guid: item.querySelector('guid')?.textContent,
            pubDate: item.querySelector('pubDate')?.textContent ?? '',
            content: html,
            relativeUrls,
          };
        }),
      };
    });
    expect(feed.version).toBe('2.0');
    expect(feed.self).toBe(`${SITE}/feed.xml`);
    expect(feed.items.map((item) => item.guid)).toEqual(newestFirst());
    for (const item of feed.items) {
      expect(Number.isNaN(Date.parse(item.pubDate)), item.pubDate).toBe(false);
      expect(item.content.length, `${item.guid} has no content`).toBeGreaterThan(50);
      expect(item.relativeUrls, item.guid ?? '').toEqual([]);
    }
  });

  test('/feed.json is JSON Feed 1.1 with the same items', async ({ request }) => {
    const response = await request.get('/feed.json');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('application/feed+json');
    const feed = await response.json();
    expect(feed.version).toBe('https://jsonfeed.org/version/1.1');
    expect(feed.feed_url).toBe(`${SITE}/feed.json`);
    expect(feed.items.map((item: { id: string }) => item.id)).toEqual(newestFirst());
    for (const item of feed.items) {
      expect(item.url).toBe(item.id);
      expect(item.content_html.length).toBeGreaterThan(50);
      expect(new Date(item.date_published).toISOString()).toBeTruthy();
    }
  });

  test('every page advertises both feeds', async ({ page }) => {
    await page.goto('/resume');
    await expect(page.locator('head link[rel="alternate"][type="application/rss+xml"]')).toHaveAttribute('href', '/feed.xml');
    await expect(page.locator('head link[rel="alternate"][type="application/feed+json"]')).toHaveAttribute('href', '/feed.json');
  });
});

test.describe('security.txt', () => {
  // RFC 9116: served as text/plain at /.well-known/security.txt, with a
  // Contact and an Expires that has not passed.
  test('/.well-known/security.txt names a contact and has not expired', async ({ request }) => {
    const response = await request.get('/.well-known/security.txt');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('text/plain');
    const body = await response.text();
    expect(body).toMatch(/^Contact: https:\/\/\S+$/m);
    expect(body).toContain(`Canonical: ${SITE}/.well-known/security.txt`);
    const expires = body.match(/^Expires: (\S+)$/m)?.[1];
    expect(expires).toBeDefined();
    expect(Date.parse(expires!)).toBeGreaterThan(Date.now());
  });
});
