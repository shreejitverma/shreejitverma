import type { ConsoleMessage } from '@playwright/test';

export const SITE = 'https://www.shreejitverma.com';

// The server under test: `next start` by default, or any running deployment
// (e.g. the Worker from `npm run cf:preview`) through E2E_BASE_URL. Specs that
// write state run only when it is a loopback host (TARGETS_LOOPBACK).
export const BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:3000';

const LOOPBACK_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]']);

// True for a server on this machine (`next start`, `wrangler dev`), false for a
// deployment behind Cloudflare's edge.
export const TARGETS_LOOPBACK = LOOPBACK_HOSTNAMES.has(new URL(BASE_URL).hostname);

// True when the server under test was built with e2e/e2e.env: the fixture
// articles under e2e/fixtures/content/writing and placeholder integration
// settings (giscus, newsletter, webmention). That is always the case for the
// server playwright.config.ts builds (no E2E_BASE_URL), and for an external
// one only when SITE_CONTENT_FIXTURES=1 says so (the e2e-worker CI job).
// Decided from the environment the runner starts with, not from values the
// config sets later, because Playwright collects tests (and evaluates
// test.skip conditions in describe blocks) before the config's side effects
// reach every process. Against any other deployment the fixture specs skip.
export const E2E_BUILD = !process.env.E2E_BASE_URL || process.env.SITE_CONTENT_FIXTURES === '1';

export const FIXTURE_ARTICLE = {
  path: '/writing/content-pipeline-fixture',
  published: '2026-12-01T09:30:00-05:00',
  updated: '2026-12-03',
};

// Every published article, oldest first (the order is not under test here).
// `lastmod` is the day the sitemap must report: the revision, else publication.
export const ARTICLES: { path: string; published: string; updated?: string }[] = [
  { path: '/writing/frtb-for-engineers', published: '2026-10-09' },
  { path: '/writing/fpga-pre-trade-risk-gate', published: '2026-10-15' },
  ...(E2E_BUILD ? [FIXTURE_ARTICLE] : []),
];

// The instant a publish date names: a bare date is midnight UTC.
export const instant = (date: string) => new Date(/^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T00:00:00Z` : date);

export const PAGES: { path: string; canonical: string }[] = [
  { path: '/', canonical: SITE },
  { path: '/resume', canonical: `${SITE}/resume` },
  { path: '/work/trishul', canonical: `${SITE}/work/trishul` },
  { path: '/open-source', canonical: `${SITE}/open-source` },
  { path: '/open-source/the-quant-prep', canonical: `${SITE}/open-source/the-quant-prep` },
  { path: '/open-source/the-distinguished-engineer', canonical: `${SITE}/open-source/the-distinguished-engineer` },
  { path: '/open-source/the-data-scientist', canonical: `${SITE}/open-source/the-data-scientist` },
  { path: '/open-source/the-data-engineer', canonical: `${SITE}/open-source/the-data-engineer` },
  { path: '/writing', canonical: `${SITE}/writing` },
  ...ARTICLES.map(({ path }) => ({ path, canonical: `${SITE}${path}` })),
  { path: '/books', canonical: `${SITE}/books` },
  { path: '/value-investing', canonical: `${SITE}/value-investing` },
  { path: '/simulations', canonical: `${SITE}/simulations` },
];

// Console noise from third-party services that is identifiable by message
// text alone and must not fail the suite.
const IGNORED_CONSOLE_PATTERNS = [/visitor-badge/i, /third-party cookie/i];

// Resource-load failures are only ignorable when the failing URL belongs to a
// third-party origin (unreachable or rate-limited in CI); same-origin
// failures indicate a broken first-party asset and must fail the suite.
const RESOURCE_FAILURE_PATTERNS = [/net::ERR_/i, /Failed to load resource/i];

const FIRST_PARTY_ORIGIN = new URL(BASE_URL).origin;

export function isIgnoredConsoleError(message: ConsoleMessage): boolean {
  const text = message.text();
  if (IGNORED_CONSOLE_PATTERNS.some((pattern) => pattern.test(text))) {
    return true;
  }
  if (RESOURCE_FAILURE_PATTERNS.some((pattern) => pattern.test(text))) {
    const { url } = message.location();
    if (!url) return false;
    try {
      const parsed = new URL(url);
      return parsed.origin !== FIRST_PARTY_ORIGIN;
    } catch {
      return false;
    }
  }
  return false;
}
