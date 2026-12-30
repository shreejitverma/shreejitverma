import { test, expect } from '@playwright/test';

test.describe('Navigation and interactions', () => {
  test('desktop nav links target existing sections', async ({ page, isMobile }) => {
    test.skip(isMobile, 'desktop nav is hidden on mobile');
    await page.goto('/');
    const navAnchors = page.locator('nav a[href^="#"]');
    const count = await navAnchors.count();
    expect(count).toBeGreaterThanOrEqual(6);
    for (let i = 0; i < count; i++) {
      const href = (await navAnchors.nth(i).getAttribute('href')) ?? '';
      await expect(page.locator(href), `target ${href} missing`).toHaveCount(1);
    }
  });

  test('mobile menu opens, navigates, and closes', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'mobile-only interaction');
    await page.goto('/');
    const menuButton = page.getByRole('button', { name: 'Toggle navigation menu' });
    // The dropdown stays mounted and is collapsed with max-h-0/overflow-hidden,
    // so assert its state class rather than Playwright visibility.
    const dropdown = page.locator('nav div.absolute.top-full');
    await expect(dropdown).toHaveClass(/max-h-0/);
    await menuButton.click();
    await expect(dropdown).not.toHaveClass(/max-h-0/);
    await expect(dropdown.getByRole('link', { name: 'Reading List' })).toBeVisible();
    await expect(dropdown.getByRole('link', { name: 'Simulations' })).toBeVisible();
    await expect(dropdown.getByRole('link', { name: 'Intelligence Platform' })).toBeVisible();
    await expect(menuButton).toHaveAttribute('aria-expanded', 'true');
    const menuLink = dropdown.locator('a[href="#experience"]').first();
    await menuLink.click();
    await expect(dropdown).toHaveClass(/max-h-0/);
    await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
  });

  test('theme toggle switches between dark and light', async ({ page }) => {
    await page.goto('/');
    const toggle = page.getByRole('button', { name: 'Toggle theme' }).first();
    await expect(toggle).toBeVisible();
    const before = (await page.locator('html').getAttribute('class')) ?? '';
    await toggle.click();
    await expect
      .poll(async () => (await page.locator('html').getAttribute('class')) ?? '')
      .not.toBe(before);
  });

  test('dark: utilities follow the site theme, not the OS color scheme', async ({ browser }) => {
    // Regression: without a class-based dark variant, a light-OS visitor saw
    // text-slate-900 award titles on the default dark background.
    const context = await browser.newContext({ colorScheme: 'light' });
    const page = await context.newPage();
    await page.goto('/');
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    const award = page.getByText('Global Recognition Gold Award').first();
    const luminance = await award.evaluate((el) => {
      const canvas = document.createElement('canvas').getContext('2d')!;
      canvas.fillStyle = getComputedStyle(el).color;
      canvas.fillRect(0, 0, 1, 1);
      const [r, g, b] = canvas.getImageData(0, 0, 1, 1).data;
      return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    });
    expect(luminance, 'award title must be light text on the dark theme').toBeGreaterThan(0.7);
    await context.close();
  });

  test('desktop nav links to the standalone pages', async ({ page, isMobile }) => {
    test.skip(isMobile, 'desktop nav is hidden on mobile');
    await page.goto('/');
    await expect(page.locator('nav').getByRole('link', { name: 'Open Source', exact: true })).toHaveAttribute('href', '/open-source');
    await expect(page.locator('nav').getByRole('link', { name: 'Simulations', exact: true })).toHaveAttribute('href', '/simulations');
    await expect(page.locator('nav').getByRole('link', { name: 'Intelligence', exact: true })).toHaveAttribute('href', '/value-investing');
    await expect(page.locator('nav').getByRole('link', { name: 'Reading List', exact: true })).toHaveAttribute('href', '/books');
  });

  test('cross-page navigation links work', async ({ page }) => {
    await page.goto('/value-investing');
    await page.getByRole('link', { name: 'Home', exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
  });
});

test.describe('Prefetching', () => {
  test('a page is fetched ahead only when a visitor points at its link', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'hover needs a mouse');
    const fetched: string[] = [];
    page.on('request', (r) => { if (r.url().includes('_rsc=')) fetched.push(new URL(r.url()).pathname); });
    await page.goto('/simulations/wacc');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(1000);
    expect(fetched).toEqual([]);
    await page.getByRole('contentinfo').getByRole('link', { name: 'Finance simulations' }).hover();
    await expect.poll(() => fetched).toContain('/simulations');
  });
});
