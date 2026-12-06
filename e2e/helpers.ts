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

export const ARTICLES: { path: string; published: string }[] = [
  { path: '/writing/frtb-for-engineers', published: '2026-10-09' },
  { path: '/writing/fpga-pre-trade-risk-gate', published: '2026-10-15' },
];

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
