import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';
import { SIMULATIONS } from '../app/lib/simulations/catalog';
import { pageHeading, searchTitle } from '../app/lib/simulations/seo';
import { SITE, isIgnoredConsoleError } from './helpers';

// Chromium on macOS scrolls the page on End; the caret moves with Cmd+Right.
const LINE_END = process.platform === 'darwin' ? 'Meta+ArrowRight' : 'End';

const headline = (page: Page) => page.getByTestId('headline');

test.describe('Simulations hub', () => {
  test('lists every simulation once, and search narrows it', async ({ page }) => {
    await page.goto('/simulations');
    await expect(page.locator('article')).toHaveCount(SIMULATIONS.length);
    await page.getByRole('searchbox', { name: 'Search simulations' }).fill('implied vol');
    await expect(page.locator('article').first()).toContainText('Implied Volatility');
    await expect(page.getByRole('status')).toContainText('match');
    await page.getByRole('searchbox').fill('zzzzz');
    await expect(page.getByText('No match', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Clear search' }).click();
    await expect(page.locator('article')).toHaveCount(SIMULATIONS.length);
  });

  test('"/" focuses search, and the region filter works', async ({ page }) => {
    await page.goto('/simulations');
    // The shortcut is attached on hydration.
    await expect(async () => {
      await page.keyboard.press('/');
      await expect(page.getByRole('searchbox')).toBeFocused({ timeout: 500 });
    }).toPass();
    await page.getByRole('combobox', { name: 'Region' }).selectOption('in');
    await expect(page.locator('article')).toHaveCount(SIMULATIONS.filter((s) => s.region === 'in').length);
  });

  test('a saved simulation survives a reload', async ({ page }) => {
    await page.goto('/simulations');
    const star = page.getByRole('button', { name: 'Save Volatility Smile (SVI)' }).first();
    await expect(async () => {
      if ((await star.getAttribute('aria-pressed')) !== 'true') await star.click();
      await expect(star).toHaveAttribute('aria-pressed', 'true', { timeout: 500 });
    }).toPass();
    await page.reload();
    await expect(page.getByRole('region', { name: 'Saved' })).toContainText('Volatility Smile');
  });
});

test.describe('Running a simulation', () => {
  test('the default result is in the HTML, before any script runs', async ({ request }) => {
    const html = await (await request.get('/simulations/black-scholes')).text();
    expect(html).toContain('$3.37');
  });

  test('editing an input recomputes; an invalid one is explained and the last result stays', async ({ page }) => {
    await page.goto('/simulations/black-scholes');
    await expect(headline(page)).toHaveText('$3.37');
    const vol = page.getByRole('textbox', { name: 'Volatility' });
    await vol.fill('40');
    await expect(headline(page)).toHaveText('$6.32');
    await vol.fill('abc');
    await expect(page.getByText('Volatility: enter a number.')).toBeVisible();
    await expect(vol).toHaveAttribute('aria-invalid', 'true');
    await expect(headline(page)).toHaveText('$6.32');
    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(vol).toHaveValue('25');
    await expect(headline(page)).toHaveText('$3.37');
  });

  test('a decimal comma is refused with advice, and the last result stays', async ({ page }) => {
    await page.goto('/simulations/black-scholes');
    const vol = page.getByRole('textbox', { name: 'Volatility' });
    await vol.fill('40,5');
    await expect(page.getByText('Volatility: use a point for decimals')).toBeVisible();
    await expect(headline(page)).toHaveText('$3.37');
    await vol.fill('40');
    await expect(headline(page)).toHaveText('$6.32');
    await page.getByRole('tab', { name: 'Goal seek' }).click();
    await page.getByLabel('Target for call value').fill('7,5');
    await expect(page.getByText('Target: use a point for decimals')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Solve' })).toBeDisabled();
  });

  test('a grouped number can be edited digit by digit', async ({ page }) => {
    await page.goto('/simulations/mortgage');
    const price = page.getByRole('textbox', { name: 'Home price' });
    const before = await headline(page).innerText();
    await expect(price).toHaveValue('450,000');
    await expect(price).toBeEnabled();
    await price.focus();
    await expect(price).toHaveValue('450000');
    await page.keyboard.press(LINE_END);
    await page.keyboard.press('Backspace');
    await expect(price).toHaveValue('45000');
    await expect(headline(page)).not.toHaveText(before);
    await expect(price).toHaveAttribute('aria-invalid', 'false');
    await page.keyboard.press('0');
    await expect(headline(page)).toHaveText(before);
    await page.keyboard.press('ArrowUp');
    await expect(price).toHaveValue('460000');
    await page.keyboard.press('ArrowDown');
    await price.blur();
    await expect(price).toHaveValue('450,000');
    // Correct grouping may be typed; a misplaced comma stays as typed.
    await price.fill('');
    await page.keyboard.type('4,50,000');
    await expect(price).toHaveValue('4,50,000');
    await price.blur();
    await expect(price).toHaveValue('450,000');
    await expect(headline(page)).toHaveText(before);
    await price.fill('450');
    await expect(headline(page)).not.toHaveText(before);
    const last = await headline(page).innerText();
    await page.keyboard.type(',00');
    await price.blur();
    await expect(price).toHaveValue('450,00');
    await expect(page.getByText('Home price: use a point for decimals')).toBeVisible();
    await expect(headline(page)).toHaveText(last);
    await page.locator('input[type=range]').first().fill('500000');
    await expect(price).toHaveValue('500,000');
    await expect(page.getByText('Home price: use a point for decimals')).toHaveCount(0);
  });

  test('clicking into a grouped number keeps the caret by the same digit', async ({ page }, info) => {
    await page.goto('/simulations/mortgage');
    const price = page.getByRole('textbox', { name: 'Home price' });
    await expect(price).toBeEnabled();
    const before = await headline(page).innerText();
    // The x position just after "450," in the box's own font.
    const x = await price.evaluate((input: HTMLInputElement) => {
      const style = getComputedStyle(input);
      const ruler = document.body.appendChild(document.createElement('span'));
      Object.assign(ruler.style, { fontFamily: style.fontFamily, fontSize: style.fontSize, fontWeight: style.fontWeight, letterSpacing: style.letterSpacing, fontVariantNumeric: style.fontVariantNumeric, position: 'absolute', whiteSpace: 'pre' });
      ruler.textContent = '450,';
      const width = ruler.getBoundingClientRect().width;
      ruler.remove();
      return parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth) + width;
    });
    if (info.project.name === 'mobile') await price.tap({ position: { x, y: 20 } });
    else await price.click({ position: { x, y: 20 } });
    await expect(price).toHaveValue('450000');
    expect(await price.evaluate((input: HTMLInputElement) => [input.selectionStart, input.selectionEnd])).toEqual([3, 3]);
    await expect(headline(page)).toHaveText(before);
  });

  test('table cells and the goal seek target can be edited digit by digit', async ({ page }) => {
    await page.goto('/simulations/capital-budgeting');
    const cell = page.getByRole('row').getByRole('textbox', { name: /row 1, Cost$/ });
    const grouped = await cell.inputValue();
    expect(grouped).toMatch(/^\d{1,3}(,\d{3})+$/);
    const plain = grouped.replaceAll(',', '');
    await expect(cell).toBeEnabled();
    await cell.focus();
    await page.keyboard.press(LINE_END);
    await page.keyboard.press('Backspace');
    await expect(cell).toHaveValue(plain.slice(0, -1));
    await expect(page.getByText('use a point for decimals')).toHaveCount(0);
    await page.keyboard.press(plain.at(-1)!);
    await cell.blur();
    await expect(cell).toHaveValue(grouped);

    await page.goto('/simulations/mortgage');
    await page.getByRole('tab', { name: 'Goal seek' }).click();
    const target = page.getByLabel('Target for monthly housing payment');
    await target.fill('4000');
    await target.blur();
    await expect(target).toHaveValue('4,000');
    await target.focus();
    await page.keyboard.press(LINE_END);
    await page.keyboard.press('Backspace');
    await expect(target).toHaveValue('400');
    await page.keyboard.press('0');
    await expect(page.getByRole('button', { name: 'Solve' })).toBeEnabled();
  });

  test('an exchange rate keeps its digits in the analysis panel', async ({ page }) => {
    await page.goto('/simulations/forward-futures-pricing');
    await page.getByRole('button', { name: 'Euro FX' }).click();
    await page.getByLabel('Input to change').selectOption({ label: 'Spot price' });
    await expect(page.getByRole('tabpanel').getByText('Now: $1.085', { exact: true })).toBeVisible();
    await page.getByRole('tab', { name: 'Goal seek' }).click();
    await page.getByLabel('Target for fair futures price').fill('1.0951');
    await page.getByRole('button', { name: 'Solve' }).click();
    // 1.0951 e^(-(4.2% - 2.4%) / 2) = 1.085288
    await expect(page.getByRole('tabpanel')).toContainText('$1.08529');
  });

  test('inputs that conflict get a plain message', async ({ page }) => {
    await page.goto('/simulations/gordon-growth-model');
    await page.getByRole('textbox', { name: 'Perpetual dividend growth' }).fill('12');
    await expect(page.getByRole('status')).toContainText('Growth must be below the required return');
  });

  test('presets, comparison, and share links', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'clipboard permissions are Chromium-only');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/simulations/lbo-model');
    await expect(headline(page)).toHaveText(/19\.75%/);
    await page.getByRole('button', { name: 'Compare' }).click();
    await page.getByRole('button', { name: 'Multiple contraction' }).click();
    await expect(headline(page)).not.toHaveText(/19\.75%/);
    await expect(page.getByText(/from 19\.75%/).first()).toBeVisible();
    const changed = await headline(page).innerText();
    await page.getByRole('button', { name: 'Copy link' }).click();
    await expect(page.getByRole('button', { name: 'Link copied' })).toBeVisible();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toContain('exit=8.5');
    await page.goto(link);
    await expect(headline(page)).toHaveText(changed);
  });

  test('a damaged share link falls back to defaults and says so', async ({ page }) => {
    await page.goto('/simulations/black-scholes?sigma=-9&s=110');
    await expect(page.getByText('Part of this link was not valid')).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Volatility' })).toHaveValue('25');
    await expect(page.getByRole('textbox', { name: 'Spot price' })).toHaveValue('110');
  });

  test('table inputs can be edited, added, and removed', async ({ page }) => {
    await page.goto('/simulations/xirr');
    await expect(headline(page)).toHaveText(/9\.81%/);
    await page.getByRole('button', { name: 'Remove row 2 from Cash flows' }).click();
    await expect(headline(page)).not.toHaveText(/9\.81%/);
    await page.getByRole('button', { name: 'Add a row' }).click();
    await expect(page.getByRole('textbox', { name: 'Cash flows, row 5, Amount' })).toBeVisible();
  });

  test('goal seek finds an input and applies it', async ({ page }) => {
    await page.goto('/simulations/black-scholes');
    await page.getByRole('tab', { name: 'Goal seek' }).click();
    await page.getByLabel('Input to change').selectOption({ label: 'Volatility' });
    await page.getByLabel('Target for call value').fill('5');
    await page.getByRole('button', { name: 'Solve' }).click();
    await page.getByRole('button', { name: 'Use this value' }).click();
    await expect(headline(page)).toHaveText('$5.00');
  });

  test('a goal seek answer goes away when the scenario changes', async ({ page }) => {
    await page.goto('/simulations/black-scholes');
    await page.getByRole('tab', { name: 'Goal seek' }).click();
    await page.getByLabel('Input to change').selectOption({ label: 'Volatility' });
    await page.getByLabel('Target for call value').fill('5');
    await page.getByRole('button', { name: 'Solve' }).click();
    const answer = page.getByRole('button', { name: 'Use this value' });
    await expect(answer).toBeVisible();
    await page.getByRole('textbox', { name: 'Spot price' }).fill('98');
    await expect(answer).toHaveCount(0);
    await page.getByRole('button', { name: 'Solve' }).click();
    await answer.click();
    await expect(headline(page)).toHaveText('$5.00');
  });

  test('input ranking explains the result, and heavy models wait for a click', async ({ page }) => {
    await page.goto('/simulations/gordon-growth-model');
    await page.getByRole('tab', { name: 'What matters most' }).click();
    await expect(page.getByRole('tabpanel').getByRole('listitem').first()).toContainText('Required return');
    await page.goto('/simulations/monte-carlo-simulation');
    await page.getByRole('button', { name: 'Run the analysis' }).click();
    await expect(page.getByRole('tabpanel').getByRole('img')).toBeVisible();
  });

  test('pasted data replaces the sample and stays out of the link', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/simulations/beta-capm');
    await expect(page.getByText(/Synthetic sample data/)).toBeVisible();
    // Asset returns are exactly twice the market's.
    let [market, asset] = [100, 100];
    const lines = ['date,MKT,TWICE', ...Array.from({ length: 40 }, (_, i) => { const r = 0.01 * Math.sin(i * 1.7); market *= 1 + r; asset *= 1 + 2 * r; return `d${i},${market},${asset}`; })];
    await page.getByRole('textbox', { name: 'Your data (optional)' }).fill(lines.join('\n'));
    await expect(headline(page)).toHaveText('2.00');
    await expect(page.getByText(/Synthetic sample data/)).toHaveCount(0);
    await page.getByRole('button', { name: 'Copy link' }).click();
    await expect(page.getByRole('button', { name: 'Link copied' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).not.toContain('TWICE');
  });

  test('a paste over the size limit is refused, not cut short', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/simulations/beta-capm');
    const box = page.getByRole('textbox', { name: 'Your data (optional)' });
    await expect(box).toBeEnabled();
    await page.evaluate(() => navigator.clipboard.writeText(`date,MKT,A\n${Array.from({ length: 40_000 }, (_, i) => `d${i},${100 + (i % 7)},${50 + (i % 5)}`).join('\n')}`));
    await box.click();
    await page.keyboard.press('ControlOrMeta+V');
    await expect(page.getByText('too large (limit 400 KB)')).toBeVisible();
    await expect(page.getByText(/Synthetic sample data/)).toBeVisible();
  });

  test('exports CSV with inputs and results, and charts as PNG', async ({ page }) => {
    await page.goto('/simulations/mortgage');
    const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'CSV', exact: true }).click()]);
    expect(csv.suggestedFilename()).toBe('mortgage.csv');
    const text = await readFile((await csv.path())!, 'utf8');
    expect(text).toContain('Home price,450000');
    expect(text).toContain('Monthly housing payment,');
    expect(text.split('\n').length).toBeGreaterThan(360);
    const [png] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^Download PNG/ }).first().click()]);
    const bytes = await readFile((await png.path())!);
    expect(bytes.subarray(1, 4).toString()).toBe('PNG');
    expect(bytes.length).toBeGreaterThan(3000);
  });

  test('charts can be read with the keyboard and as a table', async ({ page }) => {
    await page.goto('/simulations/black-scholes');
    const chart = page.getByRole('img', { name: /^Option value against spot/ });
    await expect(async () => {
      await chart.focus();
      await page.keyboard.press('Home');
      await expect(page.getByText(/^Spot price: \$/)).toBeVisible({ timeout: 500 });
    }).toPass();
    await page.getByRole('button', { name: 'Show data table: Option value against spot' }).click();
    await expect(page.getByRole('region', { name: 'Data: Option value against spot' }).getByRole('columnheader', { name: 'Spot price' })).toBeVisible();
  });

  test('the sample paths of an exotic option can be read and tabulated', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/simulations/exotic-options');
    const chart = page.getByRole('img', { name: /^Sample paths/ });
    await expect(async () => {
      await chart.focus();
      await page.keyboard.press('Home');
      await expect(page.getByText(/^Years: 0\.00$/)).toBeVisible({ timeout: 500 });
    }).toPass();
    await chart.hover();
    await expect(page.getByText(/^Years: 0\.[1-9]/)).toBeVisible();
    await page.getByRole('button', { name: 'Show data table: Sample paths' }).click();
    // The first row is today: time zero at the default spot price.
    await expect(page.getByRole('region', { name: 'Data: Sample paths' }).locator('tbody tr').first()).toHaveText('0.00$100.00');
    expect(errors).toEqual([]);
  });

  test('a payoff chart marks its break-even and names its lines where they fit', async ({ page }, info) => {
    await page.goto('/simulations/covered-call');
    const figure = page.getByRole('figure').filter({ hasText: 'Covered call at expiry' }).first();
    const chart = page.getByRole('img', { name: /^Covered call at expiry/ });
    // A covered call breaks even once: at the stock price less the premium.
    await expect(chart.locator('circle')).toHaveCount(1);
    const wide = info.project.name === 'desktop';
    await expect(chart.getByText('Stock only', { exact: true })).toHaveCount(wide ? 1 : 0);
    await expect(figure.getByRole('listitem').filter({ hasText: 'Stock only' })).toHaveCount(wide ? 0 : 1);
  });

  test('topic pages lead to every simulation in them, and each simulation leads back', async ({ page }) => {
    await page.goto('/simulations/topics/options');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Options Calculators');
    const list = page.getByRole('region', { name: 'Which one do you need?' });
    await expect(list.getByRole('link')).toHaveCount(SIMULATIONS.filter((s) => s.category === 'options').length);
    await list.getByRole('link', { name: 'Delta Hedging Simulator' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Delta Hedging Simulator');
    await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Options and volatility' }).click();
    await expect(page).toHaveURL(/\/simulations\/topics\/options$/);
  });

  test('a guide links the subjects it mentions', async ({ page }) => {
    await page.goto('/simulations/wacc');
    await page.getByRole('article', { name: 'Understanding WACC' }).getByRole('link', { name: 'capital asset pricing model' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Beta Calculator');
  });

  test('the guide is one jump away and quotes the result on screen', async ({ page }) => {
    await page.goto('/simulations/black-scholes');
    const call = await headline(page).textContent();
    await page.getByRole('link', { name: 'Read the guide' }).click();
    const guide = page.getByRole('article', { name: 'Understanding Black-Scholes-Merton' });
    await expect(guide.getByRole('heading', { level: 2 })).toBeInViewport();
    await expect(guide.getByText(`The call is worth ${call!.trim()}`)).toBeVisible();
  });

  test('currency changes the symbol; country tools keep their own', async ({ page }) => {
    await page.goto('/simulations/black-scholes');
    await page.getByRole('combobox', { name: 'Currency' }).selectOption('GBP');
    await expect(headline(page)).toHaveText('£3.37');
    await page.goto('/simulations/employees-provident-fund');
    await expect(headline(page)).toContainText('₹');
    await expect(page.getByRole('combobox', { name: 'Currency' })).toHaveCount(0);
  });
});

test.describe('Every simulation page', () => {
  test('has its own title, description, canonical, structured data, and Markdown twin', async ({ request, page }, info) => {
    test.skip(info.project.name !== 'desktop', 'server output is the same for every device');
    test.setTimeout(120_000);
    await page.goto('/robots.txt');
    const titles = new Set<string>();
    const queue = [...SIMULATIONS];
    await Promise.all(Array.from({ length: 8 }, async () => {
      for (let s = queue.shift(); s; s = queue.shift()) {
        const path = `/simulations/${s.slug}`;
        const response = await request.get(path);
        expect(response.status(), path).toBe(200);
        const seen = await page.evaluate((html) => {
          const doc = new DOMParser().parseFromString(html, 'text/html');
          const meta = (name: string) => doc.querySelector(`meta[name="${name}"]`)?.getAttribute('content') ?? '';
          return { title: doc.title, description: meta('description'), canonical: doc.querySelector('link[rel="canonical"]')?.getAttribute('href'), h1: [...doc.querySelectorAll('h1')].map((h) => h.textContent), types: [...doc.querySelectorAll('main script[type="application/ld+json"]')].map((x) => JSON.parse(x.textContent!)['@graph'][0]['@type']).flat(), headline: doc.querySelector('[data-testid="headline"]')?.textContent };
        }, await response.text());
        expect(seen.canonical).toBe(`${SITE}${path}`);
        expect(seen.h1).toEqual([pageHeading(s.slug)]);
        expect(seen.title).toBe(`${searchTitle(s.slug)} | Shreejit Verma`);
        expect(seen.description.length, path).toBeGreaterThan(80);
        expect(seen.types).toContain('WebApplication');
        expect(seen.headline, path).toMatch(/\S/);
        titles.add(seen.title);
        const markdown = await request.get(`${path}.md`);
        expect(markdown.status(), `${path}.md`).toBe(200);
        const twin = await markdown.text();
        expect(twin).toContain('## Assumptions and limits');
        expect(twin, path).toContain(`## Understanding ${s.title}`);
        for (const part of ['The idea', 'How it works', 'A worked example', 'Where it is used', 'Common mistakes']) expect(twin, path).toContain(`### ${part}`);
      }
    }));
    expect(titles.size).toBe(SIMULATIONS.length);
    expect((await request.get('/simulations/not-a-simulation')).status()).toBe(404);
  });

  // One page per chart type and input type; the audit of all pages is manual.
  const SAMPLE = ['comparable-companies', 'interest-rate-tree', 'us-income-tax', 'efficient-frontier', 'capital-budgeting', 'cap-table'];
  for (const slug of SAMPLE) {
    test(`${slug} fits the screen and logs no errors`, async ({ page }) => {
      const errors: string[] = [];
      page.on('console', (m) => { if (m.type() === 'error' && !isIgnoredConsoleError(m)) errors.push(m.text()); });
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(`/simulations/${slug}`);
      await expect(headline(page)).toBeVisible();
      await page.waitForTimeout(500);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      expect(errors).toEqual([]);
    });
    for (const theme of ['dark', 'light']) {
      test(`${slug} (${theme}) has no serious accessibility violations`, async ({ page }) => {
        await page.addInitScript((value) => window.localStorage.setItem('theme', value), theme);
        await page.goto(`/simulations/${slug}`);
        await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`));
        await page.waitForTimeout(1000);
        const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
        const blocking = violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
        expect(blocking, blocking.map((v) => `${v.id}: ${v.nodes.slice(0, 5).map((x) => x.target.join(' ')).join('; ')}`).join('\n')).toEqual([]);
      });
    }
  }
});

test.describe('Simulations for agents', () => {
  test('the API lists, describes, runs, and rejects', async ({ request }) => {
    const list = await (await request.get('/api/simulations?q=lbo')).json();
    expect(list.simulations[0].slug).toBe('lbo-model');
    expect((await request.get('/api/simulations?category=nope')).status()).toBe(400);
    const about = await (await request.get('/api/simulations/black-scholes?describe')).json();
    expect(about.inputs.map((i: { id: string }) => i.id)).toEqual(['s', 'k', 't', 'sigma', 'r', 'q']);
    const run = await (await request.get('/api/simulations/black-scholes?s=100&k=105&sigma=25')).json();
    expect(run.headline.value).toBeCloseTo(3.36534, 4);
    const bad = await request.get('/api/simulations/black-scholes?sigma=-1');
    expect(bad.status()).toBe(400);
    expect((await bad.json()).details.sigma).toContain('Volatility');
    expect((await request.get('/api/simulations/market-making?paths=3000')).status()).toBe(400);
    expect((await request.get('/api/simulations/nope')).status()).toBe(404);
  });

  test('MCP runs a simulation and reports a bad input as an error', async ({ request }) => {
    const call = async (args: object) => {
      const response = await request.post('/mcp', { headers: { Accept: 'application/json, text/event-stream', 'Content-Type': 'application/json' }, data: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'run_simulation', arguments: args } } });
      const body = await response.text();
      return JSON.parse(body.startsWith('{') ? body : body.split('\n').find((l) => l.startsWith('data:'))!.slice(5)).result as { isError?: boolean; content: { text: string }[] };
    };
    const good = await call({ slug: 'gordon-growth-model', inputs: { d0: 2, ke: 9, g: 4 } });
    expect(good.isError).toBeFalsy();
    expect(JSON.parse(good.content[0].text).headline.value).toBeCloseTo(41.6, 9);
    expect((await call({ slug: 'gordon-growth-model', inputs: { g: 20 } })).isError).toBe(true);
  });
});
