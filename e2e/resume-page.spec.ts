import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from '@playwright/test';

test.describe('Resume page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/resume');
  });

  test('states name, roles, and location', async ({ page }) => {
    await expect(page.locator('h1')).toHaveText('Shreejit Verma');
    const header = page.locator('header').last();
    await expect(header).toContainText('Quantitative Developer');
    await expect(header).toContainText('Quantitative Researcher');
    await expect(header).toContainText('Quantitative Trading Engineer');
    await expect(header).toContainText('New York');
  });

  test('offers the PDF download and contact links', async ({ page }) => {
    const pdfLink = page.locator('a[href="/Shreejit_Verma_Resume.pdf"]').first();
    await expect(pdfLink).toBeVisible();
    await expect(page.locator('main a[href^="mailto:shreejitverma@gmail.com"]').first()).toBeVisible();
    await expect(page.locator('main a[href*="linkedin.com/in/shreejitverma"]').first()).toBeVisible();
    await expect(page.locator('main a[href*="github.com/shreejitverma"]').first()).toBeVisible();
  });

  test('renders every resume section', async ({ page }) => {
    for (const heading of ['Summary', 'Professional Experience', 'Education', 'Skills', 'Research & Selected Projects', 'Achievements & Certifications']) {
      await expect(page.getByRole('heading', { name: heading }), `section ${heading} missing`).toBeVisible();
    }
  });

  test('lists all six employment entries in order', async ({ page }) => {
    const companies = page.locator('#resume-experience ~ div article h3, section[aria-labelledby="resume-experience"] article h3');
    await expect(companies).toHaveCount(6);
    const texts = await companies.allTextContents();
    expect(texts[0]).toContain('Barclays');
    expect(texts[1]).toContain('BNP Paribas');
    expect(texts[2]).toContain('LogiNext');
    expect(texts[3]).toContain('Versor');
    expect(texts[4]).toContain('Bank of America');
    expect(texts[5]).toContain('Bank of America');
  });

  test('certifications render finance and CS credentials with links', async ({ page }) => {
    const section = page.locator('section[aria-labelledby="resume-achievements"]');
    await expect(section.locator('#resume-certifications')).toHaveCount(1);
    await expect(section).toContainText('CFA Level 1');
    await expect(section).toContainText('Deep Learning Specialization');
    expect(await section.locator('a[href^="http"]').count()).toBeGreaterThanOrEqual(15);
  });

  test('contains headline quantitative achievements', async ({ page }) => {
    const main = page.locator('main');
    await expect(main).toContainText('$500M');
    await expect(main).toContainText('$8.5 Billion');
    await expect(main).toContainText(/sub-10us/i);
  });

  // Every text surface that carries the project. The PDF is not covered: it is a
  // Word export whose source is outside this repository.
  test('statistical arbitrage entry states the correction, not the withdrawn figures', async ({ request }) => {
    const surfaces: Record<string, string> = { 'README.md': readFileSync(join(__dirname, '../README.md'), 'utf8') };
    for (const path of ['/', '/resume', '/index.md', '/resume.md', '/resume.json', '/llms-full.txt']) {
      const response = await request.get(path);
      expect(response.ok(), `${path} is not served`).toBe(true);
      surfaces[path] = await response.text();
    }
    for (const [surface, text] of Object.entries(surfaces)) {
      // Booleans, so a failure names the surface instead of printing the whole page.
      const states = (pattern: RegExp) => pattern.test(text);
      expect.soft(states(/Found and corrected [^.]*my own 120-day crypto momentum backtest/), `${surface}: correction missing`).toBe(true);
      expect.soft(states(/does not beat Bitcoin buy-and-hold on annualized return or Sharpe/), `${surface}: comparison missing`).toBe(true);
      expect.soft(states(/155\.76|\b1\.94\b|outperform\w* (the )?Bitcoin/i), `${surface}: withdrawn figure present`).toBe(false);
    }
  });
});
