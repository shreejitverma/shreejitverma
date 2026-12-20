import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { ARTICLES, E2E_BUILD, FIXTURE_ARTICLE, SITE, instant } from './helpers';

// The writing pipeline end to end: the index across hand-written (TSX) and
// Markdown (content/writing/*.mdx) articles, an MDX article page with its
// SEO, IndieWeb, newsletter, and comments extras, drafts, and the feeds.
// Specs that need the fixture article or the placeholder integrations from
// e2e/e2e.env skip against a deployment built without them.

const FINANCE_DISCLAIMER = 'Not investment advice. Views are my own and not those of my employer.';
const NEWSLETTER_URL = 'https://newsletter.example.com/#/portal/signup';
const DRAFT_PATH = '/writing/draft-fixture';

const newestFirst = () => [...ARTICLES].sort((a, b) => instant(b.published).getTime() - instant(a.published).getTime());

test.describe('Writing index', () => {
  test('lists every article of both kinds, newest first, with feed links', async ({ page }) => {
    await page.goto('/writing');
    const links = page.locator('main li h2 a');
    expect(await links.evaluateAll((anchors) => anchors.map((a) => a.getAttribute('href')))).toEqual(newestFirst().map((a) => a.path));
    await expect(page.getByRole('link', { name: 'RSS', exact: true })).toHaveAttribute('href', '/feed.xml');
    await expect(page.getByRole('link', { name: 'JSON Feed' })).toHaveAttribute('href', '/feed.json');
  });

  test('every article page answers 200 with its title as the only h1', async ({ page }) => {
    for (const { path } of ARTICLES) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(200);
      await expect(page.locator('h1'), path).toHaveCount(1);
    }
  });
});

test.describe('MDX article', () => {
  test.skip(!E2E_BUILD, 'needs the fixture article from e2e/e2e.env');

  test('renders the Markdown body inside the article layout', async ({ page }) => {
    await page.goto(FIXTURE_ARTICLE.path);
    await expect(page.locator('h1')).toHaveText('Content Pipeline Fixture: Every Markdown Feature the Site Renders');
    await expect(page.getByRole('link', { name: 'All writing' })).toHaveAttribute('href', '/writing');
    await expect(page.locator('header time.dt-published')).toHaveText('December 1, 2026');
    await expect(page.locator('header time.dt-updated')).toHaveText('December 3, 2026');

    const body = page.locator('.prose-article');
    await expect(body.locator('h2#inline-formatting')).toHaveText('Inline formatting');
    await expect(body.locator('pre code.language-cpp')).toContainText('kMaxOrderQuantity');
    await expect(body.getByRole('region', { name: 'Table 1' }).locator('th')).toHaveText(['Field', 'Type', 'Required', 'Notes']);
    const image = body.getByRole('img', { name: "Square portrait photo of the site's author" });
    await expect(image).toHaveAttribute('width', '640');
    await expect(image).toHaveAttribute('height', '640');
    await expect(image).toHaveAttribute('loading', 'lazy');

    await expect(page.getByRole('img', { name: /placeholder cover/ })).toBeVisible();
    await expect(page.locator('.e-content')).toContainText(FINANCE_DISCLAIMER);
  });

  test('a table scrolls inside its region instead of widening the page', async ({ page }) => {
    await page.goto(FIXTURE_ARTICLE.path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('declares Article JSON-LD, the canonical URL, and article social cards', async ({ page, request }) => {
    await page.goto(FIXTURE_ARTICLE.path);
    const url = `${SITE}${FIXTURE_ARTICLE.path}`;
    await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href', url);

    const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
    const article = blocks.map((b) => JSON.parse(b)).find((d) => d['@type'] === 'Article');
    expect(article, 'Article JSON-LD missing').toBeTruthy();
    expect(article).toMatchObject({
      headline: 'Content Pipeline Fixture: Every Markdown Feature the Site Renders',
      url,
      datePublished: FIXTURE_ARTICLE.published,
      author: { name: 'Shreejit Verma' },
      articleSection: 'Finance',
      keywords: 'Test Fixture, Content Pipeline, Markdown',
    });
    expect(article.image[0]).toBe(`${url}/opengraph-image`);
    // A bare-date revision names the author's day (December 3) and must date after the publication.
    const expectRevision = (value: string | null) => {
      expect(value?.slice(0, 10)).toBe(FIXTURE_ARTICLE.updated);
      expect(instant(value ?? '').getTime()).toBeGreaterThan(instant(FIXTURE_ARTICLE.published).getTime());
    };
    expectRevision(article.dateModified);

    const meta = (selector: string) => page.locator(`head meta[${selector}]`).first().getAttribute('content');
    expect(await meta('property="og:type"')).toBe('article');
    expect(await meta('property="article:published_time"')).toBe(FIXTURE_ARTICLE.published);
    expectRevision(await meta('property="article:modified_time"'));
    expect(await meta('name="twitter:card"')).toBe('summary_large_image');
    const ogImage = (await meta('property="og:image"')) ?? '';
    expect(ogImage).toContain(`${FIXTURE_ARTICLE.path}/opengraph-image`);
    expect(await meta('name="twitter:image"')).toContain(`${FIXTURE_ARTICLE.path}/opengraph-image`);

    const card = await request.get(new URL(ogImage).pathname);
    expect(card.status()).toBe(200);
    expect(card.headers()['content-type']).toContain('image/png');
    const png = await card.body();
    // PNG IHDR: width and height are big-endian at bytes 16 and 20.
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  });

  test('is an h-entry for IndieWeb readers and webmention receivers', async ({ page }) => {
    await page.goto(FIXTURE_ARTICLE.path);
    const entry = page.locator('article.h-entry');
    await expect(entry.locator('.p-name')).toHaveText(/Content Pipeline Fixture/);
    await expect(entry.locator('.p-author.h-card')).toHaveAttribute('href', SITE);
    await expect(entry.locator('a.u-url')).toHaveAttribute('href', `${SITE}${FIXTURE_ARTICLE.path}`);
    await expect(entry.locator('.e-content')).toContainText('Inline formatting');
  });

  test('ends with the newsletter call to action', async ({ page }) => {
    await page.goto(FIXTURE_ARTICLE.path);
    const cta = page.getByRole('region', { name: 'Get the next article by email' });
    await expect(cta.getByRole('link', { name: 'Subscribe' })).toHaveAttribute('href', NEWSLETTER_URL);
    await expect(cta.getByRole('link', { name: 'Or follow by RSS' })).toHaveAttribute('href', '/feed.xml');
  });

  test('has no serious accessibility violations with every section loaded', async ({ page }) => {
    await page.goto(FIXTURE_ARTICLE.path);
    await page.getByRole('heading', { name: 'Comments' }).scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).exclude('iframe').analyze();
    const blocking = results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
    expect(blocking, blocking.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`).join('\n')).toEqual([]);
  });
});

test.describe('Drafts', () => {
  test.skip(!E2E_BUILD, 'needs the draft fixture from e2e/e2e.env');

  test('never render in a production build', async ({ page, request }) => {
    expect((await request.get(DRAFT_PATH)).status()).toBe(404);
    for (const path of ['/writing', '/sitemap.xml', '/feed.xml', '/feed.json']) {
      expect(await (await request.get(path)).text(), path).not.toContain('draft-fixture');
    }
    await page.goto('/writing');
    await expect(page.getByText('Draft Fixture')).toHaveCount(0);
  });
});

test.describe('Feeds content', () => {
  test.skip(!E2E_BUILD, 'needs the fixture article from e2e/e2e.env');

  test('carry the full MDX body and append the finance disclaimer only to finance pieces', async ({ request }) => {
    const feed = await (await request.get('/feed.json')).json();
    const fixture = feed.items.find((item: { id: string }) => item.id === `${SITE}${FIXTURE_ARTICLE.path}`);
    expect(fixture.content_html).toContain('<h2 id="inline-formatting">Inline formatting</h2>');
    expect(fixture.content_html).toContain(`src="${SITE}/images/profile-square.jpg"`);
    expect(fixture.content_html).toContain(FINANCE_DISCLAIMER);
    expect(fixture.image).toBe(`${SITE}/images/user-profile.png`);
    const handWritten = feed.items.find((item: { id: string }) => item.id === `${SITE}/writing/frtb-for-engineers`);
    expect(handWritten.content_html).not.toContain(FINANCE_DISCLAIMER);

    const rss = await (await request.get('/feed.xml')).text();
    expect(rss.split(FINANCE_DISCLAIMER).length - 1).toBe(1);
  });
});

test.describe('IndieWeb identity', () => {
  test('every page links the owner\'s profiles with rel="me"', async ({ page }) => {
    await page.goto('/writing');
    const hrefs = await page.locator('head link[rel="me"]').evaluateAll((links) => links.map((l) => l.getAttribute('href')));
    expect(hrefs).toEqual(expect.arrayContaining([
      'https://github.com/shreejitverma',
      'https://www.linkedin.com/in/shreejitverma/',
      'https://x.com/shreejitverma',
    ]));
  });

  test('advertises the webmention endpoint when configured', async ({ page }) => {
    test.skip(!E2E_BUILD, 'needs WEBMENTION_ENDPOINT from e2e/e2e.env');
    await page.goto(FIXTURE_ARTICLE.path);
    await expect(page.locator('head link[rel="webmention"]')).toHaveAttribute('href', 'https://webmention.io/www.shreejitverma.com/webmention');
  });
});

// giscus.app is stubbed: client.js mounts an iframe the way the real client
// does, and the widget page records the postMessage calls it receives.
async function stubGiscus(page: Page) {
  await page.route('https://giscus.app/client.js', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `(() => {
        const script = document.currentScript;
        const frame = document.createElement('iframe');
        frame.className = 'giscus-frame';
        frame.title = 'Comments';
        frame.src = 'https://giscus.app/widget?theme=' + script.dataset.theme + '&repo=' + script.dataset.repo;
        (script.closest('.giscus') || script.parentElement).appendChild(frame);
      })();`,
    }),
  );
  await page.route('https://giscus.app/widget**', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><title>giscus stub</title><script>
        window.received = [];
        addEventListener('message', (event) => window.received.push(event.data));
        parent.postMessage({ giscus: { resizeHeight: 120 } }, '*');
      </script>`,
    }),
  );
}

test.describe('Comments', () => {
  test.skip(!E2E_BUILD, 'needs the placeholder GISCUS_* settings from e2e/e2e.env');

  test('load only near the viewport, in the site theme, and follow the theme toggle', async ({ page }) => {
    await stubGiscus(page);
    await page.addInitScript(() => window.localStorage.setItem('theme', 'dark'));
    await page.goto(FIXTURE_ARTICLE.path);
    await page.waitForLoadState('load');
    await expect(page.locator('.giscus script')).toHaveCount(0);

    await page.getByRole('heading', { name: 'Comments' }).scrollIntoViewIfNeeded();
    const script = page.locator('.giscus script');
    await expect(script).toHaveAttribute('src', 'https://giscus.app/client.js');
    await expect(script).toHaveAttribute('data-repo', 'e2e-owner/e2e-comments');
    await expect(script).toHaveAttribute('data-mapping', 'pathname');
    await expect(script).toHaveAttribute('data-theme', 'transparent_dark');
    await expect(page.locator('iframe.giscus-frame')).toHaveAttribute('src', /theme=transparent_dark/);

    const widget = () => page.frame({ url: /giscus\.app\/widget/ });
    await expect.poll(() => widget()?.evaluate(() => (window as unknown as { received: unknown[] }).received.length)).toBeGreaterThan(0);

    await page.getByRole('button', { name: 'Toggle theme' }).first().click();
    await expect(page.locator('html')).toHaveClass(/\blight\b/);
    await expect
      .poll(() => widget()?.evaluate(() => (window as unknown as { received: { giscus?: { setConfig?: { theme?: string } } }[] }).received.at(-1)?.giscus?.setConfig?.theme))
      .toBe('light');
  });

  test('are absent from case studies', async ({ page }) => {
    await page.goto('/work/trishul');
    await expect(page.getByRole('heading', { name: 'Comments' })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Get the next article by email' })).toHaveCount(0);
  });
});
