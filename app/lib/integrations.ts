// Optional third-party integrations, configured by environment variables at
// build time. Each one renders nothing when its variables are unset, so the
// site builds and works with none of them.
//
// | Variable              | Enables                                           |
// | --------------------- | ------------------------------------------------- |
// | GISCUS_REPO           | giscus comments (all four GISCUS_* or none)       |
// | GISCUS_REPO_ID        |                                                   |
// | GISCUS_CATEGORY       |                                                   |
// | GISCUS_CATEGORY_ID    |                                                   |
// | NEWSLETTER_URL        | the newsletter call to action under each article  |
// | WEBMENTION_ENDPOINT   | <link rel="webmention"> on every page              |
//
// next.config.ts validates them (a half-configured integration fails the
// build) and inlines them into the bundle through its `env` key, so a page
// rendered at request time on the Worker (the ISR home page) sees the same
// values as the pages prerendered at build. Setup: docs/flywheel-content.md.

export const INTEGRATION_KEYS = [
  'GISCUS_REPO',
  'GISCUS_REPO_ID',
  'GISCUS_CATEGORY',
  'GISCUS_CATEGORY_ID',
  'NEWSLETTER_URL',
  'WEBMENTION_ENDPOINT',
] as const;

export type IntegrationKey = (typeof INTEGRATION_KEYS)[number];
export type IntegrationEnv = Partial<Record<IntegrationKey, string>>;

export interface GiscusConfig {
  repo: `${string}/${string}`;
  repoId: string;
  category: string;
  categoryId: string;
}

export interface Integrations {
  giscus: GiscusConfig | null;
  newsletterUrl: string | null;
  webmentionEndpoint: string | null;
}

export class IntegrationConfigError extends Error {
  constructor(readonly problems: string[]) {
    super(`Invalid integration environment variables:\n${problems.map((p) => `  - ${p}`).join('\n')}\nSee docs/flywheel-content.md.`);
    this.name = 'IntegrationConfigError';
  }
}

// Unset and empty are the same: GitHub Actions expands a missing variable to ''.
const value = (raw: string | undefined) => {
  const trimmed = raw?.trim();
  return trimmed ? trimmed : null;
};

function httpsUrl(name: string, raw: string | undefined, problems: string[]): string | null {
  const url = value(raw);
  if (!url) return null;
  try {
    if (new URL(url).protocol === 'https:') return url;
  } catch {
    // reported below
  }
  problems.push(`${name} must be an absolute https URL (got ${JSON.stringify(url)})`);
  return null;
}

export function readIntegrations(env: IntegrationEnv): Integrations {
  const problems: string[] = [];

  const giscusValues = {
    GISCUS_REPO: value(env.GISCUS_REPO),
    GISCUS_REPO_ID: value(env.GISCUS_REPO_ID),
    GISCUS_CATEGORY: value(env.GISCUS_CATEGORY),
    GISCUS_CATEGORY_ID: value(env.GISCUS_CATEGORY_ID),
  };
  const missing = Object.entries(giscusValues).filter(([, v]) => !v).map(([k]) => k);
  let giscus: GiscusConfig | null = null;
  if (missing.length > 0 && missing.length < 4) {
    problems.push(`giscus needs all four GISCUS_* variables; missing ${missing.join(', ')}`);
  } else if (missing.length === 0) {
    const { GISCUS_REPO: repo, GISCUS_REPO_ID: repoId, GISCUS_CATEGORY: category, GISCUS_CATEGORY_ID: categoryId } = giscusValues;
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo!)) {
      problems.push(`GISCUS_REPO must be owner/name (got ${JSON.stringify(repo)})`);
    } else {
      giscus = { repo: repo as GiscusConfig['repo'], repoId: repoId!, category: category!, categoryId: categoryId! };
    }
  }

  const newsletterUrl = httpsUrl('NEWSLETTER_URL', env.NEWSLETTER_URL, problems);
  const webmentionEndpoint = httpsUrl('WEBMENTION_ENDPOINT', env.WEBMENTION_ENDPOINT, problems);

  if (problems.length > 0) throw new IntegrationConfigError(problems);
  return { giscus, newsletterUrl, webmentionEndpoint };
}

// Each read is a literal `process.env.NAME`, the form next.config.ts `env`
// inlines at build time; reading process.env indirectly would not be inlined.
export const INTEGRATIONS: Integrations = readIntegrations({
  GISCUS_REPO: process.env.GISCUS_REPO,
  GISCUS_REPO_ID: process.env.GISCUS_REPO_ID,
  GISCUS_CATEGORY: process.env.GISCUS_CATEGORY,
  GISCUS_CATEGORY_ID: process.env.GISCUS_CATEGORY_ID,
  NEWSLETTER_URL: process.env.NEWSLETTER_URL,
  WEBMENTION_ENDPOINT: process.env.WEBMENTION_ENDPOINT,
});
