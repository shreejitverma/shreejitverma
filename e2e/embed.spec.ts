import { readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';
import { BASE_URL, SITE, isIgnoredConsoleError } from './helpers';

// Simulations framed on other sites, and the panel that hands out the code.

const SLUG = 'black-scholes';
const EMBED = `/embed/simulations/${SLUG}`;

test.describe('Embedded simulation', () => {
  // Someone else's page: another origin, with nothing but a frame.
  let host: Server;
  let hostUrl: string;
  test.beforeAll(async () => {
    host = createServer((request, response) => {
      const query = new URL(request.url ?? '/', 'http://host').search;
      response.setHeader('Content-Type', 'text/html; charset=utf-8');
      response.end(`<!DOCTYPE html><html lang="en"><title>A blog post</title><body style="margin:0"><iframe src="${BASE_URL}${EMBED}${query}" title="Simulation" width="100%" height="900" style="border:0"></iframe></body></html>`);
    });
    await new Promise<void>((resolve) => host.listen(0, '127.0.0.1', resolve));
    hostUrl = `http://127.0.0.1:${(host.address() as AddressInfo).port}/`;
  });
  test.afterAll(() => new Promise((resolve) => host.close(resolve)));

  test('runs on another origin, and its links lead to the full page', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error' && !isIgnoredConsoleError(m)) errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(hostUrl);
    const frame = page.frameLocator('iframe');
    const headline = frame.getByTestId('headline');
    await expect(headline).toHaveText('$3.37');
    await frame.getByRole('textbox', { name: 'Volatility' }).fill('40');
    await expect(headline).toHaveText('$6.32');

    // Before the next click: Chromium reports the blocked clipboard here.
    expect(errors).toEqual([]);

    // The frame has no clipboard permission, so the link is shown as well.
    const full = `${new URL(BASE_URL).origin}/simulations/${SLUG}?sigma=40`;
    await frame.getByRole('button', { name: 'Copy link' }).click();
    await expect(frame.getByRole('textbox', { name: 'Link to these inputs on the full page' })).toHaveValue(full);

    const download = page.waitForEvent('download');
    await frame.getByRole('button', { name: 'CSV' }).click();
    expect((await readFile(await (await download).path(), 'utf8')).split('\r\n')[1]).toBe(full);

    for (const name of ['Black-Scholes Calculator by Shreejit Verma', 'Open the full version']) {
      const credit = frame.getByRole('link', { name });
      await expect(credit).toHaveAttribute('href', `/simulations/${SLUG}`);
      await expect(credit).toHaveAttribute('target', '_blank');
      await expect(credit).toHaveAttribute('rel', 'noopener');
    }
  });

  test('holds only the simulation, without the site or its background animation', async ({ page }) => {
    const scripts: string[] = [];
    page.on('request', (r) => { if (r.url().includes('/js/')) scripts.push(r.url()); });
    await page.goto(EMBED);
    await expect(page.getByRole('textbox', { name: 'Volatility' })).toBeEnabled();
    for (const name of ['Save', 'Print', 'Toggle theme']) await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
    await expect(page.locator('nav, article, aside')).toHaveCount(0);
    await page.waitForTimeout(1500);
    await expect(page.locator('#demo-canvas')).toHaveCount(0);
    expect(scripts).toEqual([]);
    expect(await page.evaluate(() => window.localStorage.length)).toBe(0);
  });

  test('is kept out of the index in favor of the full page', async ({ request }) => {
    const response = await request.get(EMBED);
    const html = await response.text();
    expect(html).toContain('$3.37');
    expect(html.match(/<meta name="(robots|googlebot)"[^>]*>/g)).toEqual(['<meta name="robots" content="noindex, follow"/>']);
    expect(html).toContain(`<link rel="canonical" href="${SITE}/simulations/${SLUG}"/>`);
    expect(html).not.toMatch(/<link[^>]*text\/markdown/);
    expect(response.headers()['x-frame-options']).toBeUndefined();
    expect(response.headers()['content-security-policy']).toBeUndefined();
    expect(await (await request.get('/sitemap.xml')).text()).not.toContain('/embed/');
    expect((await request.get('/embed/simulations/nope')).status()).toBe(404);
  });

  for (const [query, theme] of [['', 'dark'], ['?theme=light', 'light'], ['?theme=dark', 'dark']]) {
    test(`"${query}" is ${theme} from the first paint, whatever the site's own theme is`, async ({ page }) => {
      await page.addInitScript((other) => {
        window.localStorage.setItem('theme', other);
        const seen = new Set<string>();
        Object.assign(window, { seen });
        const look = () => { if (document.querySelector('main')) seen.add(getComputedStyle(document.body).backgroundColor); requestAnimationFrame(look); };
        requestAnimationFrame(look);
      }, theme === 'dark' ? 'light' : 'dark');
      await page.goto(`${EMBED}${query}`);
      await expect(page.getByRole('textbox', { name: 'Volatility' })).toBeEnabled();
      await page.waitForTimeout(500);
      expect(await page.evaluate(() => [...(window as unknown as { seen: Set<string> }).seen])).toEqual([theme === 'dark' ? 'rgb(0, 0, 0)' : 'rgb(250, 250, 250)']);
      expect(await page.evaluate(() => window.localStorage.getItem('theme'))).toBe(theme === 'dark' ? 'light' : 'dark');
    });
  }

  test('fits any width from 320 to 1200 px', async ({ page }) => {
    for (const slug of [SLUG, 'market-making', 'comparable-companies', 'us-income-tax', 'interest-rate-tree']) {
      for (const width of [320, 480, 768, 1200]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/embed/simulations/${slug}`);
        await expect(page.getByTestId('headline')).toBeVisible();
        await page.waitForTimeout(200);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${slug} at ${width}px`).toBeLessThanOrEqual(0);
      }
    }
  });
});

async function seriousViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  return violations.filter((v) => v.impact === 'critical' || v.impact === 'serious').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join('; ')}`);
}

for (const theme of ['dark', 'light']) {
  test(`the embed and the share panel (${theme}) have no serious accessibility violations`, async ({ page }) => {
    await page.goto(`${EMBED}?theme=${theme}`);
    await page.waitForTimeout(1000);
    expect(await seriousViolations(page)).toEqual([]);
    await page.evaluate((value) => window.localStorage.setItem('theme', value), theme);
    await page.goto(`/simulations/${SLUG}`);
    await page.waitForTimeout(1000);
    expect(await seriousViolations(page)).toEqual([]);
  });
}

test.describe('Embed and cite panel', () => {
  const box = (page: Page, name: string) => page.getByRole('group', { name, exact: true });

  test('the copied code is a working iframe with no link in it', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto(`/simulations/${SLUG}`);
    await page.getByRole('button', { name: 'Copy HTML code' }).click();
    await expect(page.getByText('Copied', { exact: true })).toBeVisible();
    const code = await page.evaluate(() => navigator.clipboard.readText());
    await expect(box(page, 'HTML code')).toHaveText(code);
    expect(code).not.toMatch(/<a\b/i);
    const attributes = await page.evaluate((html) => {
      const holder = document.createElement('template');
      holder.innerHTML = html;
      const [frame, ...rest] = holder.content.children;
      return { tag: frame.tagName, more: rest.length, ...Object.fromEntries([...frame.attributes].map((a) => [a.name, a.value])) };
    }, code);
    expect(attributes).toEqual({ tag: 'IFRAME', more: 0, src: `${SITE}${EMBED}`, title: 'Black-Scholes Calculator', loading: 'lazy', width: '100%', height: '900', style: 'border:0' });
  });

  test('without the clipboard permission the text is selected to copy by hand', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('blocked')) } });
      document.execCommand = () => false;
    });
    await page.goto(`/simulations/${SLUG}`);
    await page.getByRole('button', { name: 'Copy APA' }).click();
    await expect(page.getByText('Selected. Press Ctrl+C or Cmd+C to copy.')).toBeVisible();
    expect(await page.evaluate(() => window.getSelection()?.toString())).toBe(await box(page, 'APA').innerText());
  });

  test('citations name the author, site, and page, in the HTML and in Markdown', async ({ page, request }) => {
    await page.goto(`/simulations/${SLUG}`);
    const siteName = await page.locator('meta[property="og:site_name"]').getAttribute('content');
    const url = `${SITE}/simulations/${SLUG}`;
    const apa = await box(page, 'APA').innerText();
    expect(apa).toMatch(/^Verma, S\. \(\d{4}, [A-Z][a-z]+ \d{1,2}\)\. Black-Scholes Calculator \[Interactive simulation\]\. /);
    expect(apa.endsWith(`. ${siteName}. ${url}`)).toBe(true);
    const bibtex = await box(page, 'BibTeX').innerText();
    for (const field of ['author = {Verma, Shreejit}', 'title = {{Black-Scholes Calculator}}', `howpublished = {${siteName}}`, `url = {${url}}`]) expect(bibtex).toContain(field);
    const markdown = await (await request.get(`/simulations/${SLUG}.md`)).text();
    for (const text of [`src="${SITE}${EMBED}"`, apa, bibtex]) expect(markdown).toContain(text);
  });
});
