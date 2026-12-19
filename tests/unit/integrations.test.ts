import { describe, expect, it } from 'vitest';
import { IntegrationConfigError, readIntegrations } from '@/app/lib/integrations';

const giscus = {
  GISCUS_REPO: 'shreejitverma/shreejitverma',
  GISCUS_REPO_ID: 'R_kgDOabc',
  GISCUS_CATEGORY: 'Comments',
  GISCUS_CATEGORY_ID: 'DIC_kwDOabc',
};

const problems = (env: Record<string, string>) => {
  try {
    readIntegrations(env);
    return [];
  } catch (error) {
    expect(error).toBeInstanceOf(IntegrationConfigError);
    return (error as IntegrationConfigError).problems;
  }
};

describe('readIntegrations', () => {
  it('disables everything when nothing is set, and treats empty strings as unset', () => {
    const none = { giscus: null, newsletterUrl: null, webmentionEndpoint: null };
    expect(readIntegrations({})).toEqual(none);
    expect(readIntegrations({ GISCUS_REPO: '', NEWSLETTER_URL: '  ', WEBMENTION_ENDPOINT: '' })).toEqual(none);
  });

  it('enables each integration from its variables', () => {
    expect(
      readIntegrations({
        ...giscus,
        NEWSLETTER_URL: 'https://newsletter.example.com/#/portal/signup',
        WEBMENTION_ENDPOINT: 'https://webmention.io/www.example.com/webmention',
      }),
    ).toEqual({
      giscus: { repo: 'shreejitverma/shreejitverma', repoId: 'R_kgDOabc', category: 'Comments', categoryId: 'DIC_kwDOabc' },
      newsletterUrl: 'https://newsletter.example.com/#/portal/signup',
      webmentionEndpoint: 'https://webmention.io/www.example.com/webmention',
    });
  });

  it('fails on a half-configured giscus instead of rendering a broken widget', () => {
    expect(problems({ GISCUS_REPO: giscus.GISCUS_REPO, GISCUS_CATEGORY: 'Comments' })).toEqual([
      'giscus needs all four GISCUS_* variables; missing GISCUS_REPO_ID, GISCUS_CATEGORY_ID',
    ]);
  });

  it('reports every malformed value at once', () => {
    expect(problems({ ...giscus, GISCUS_REPO: 'not a repo', NEWSLETTER_URL: 'http://insecure.example.com', WEBMENTION_ENDPOINT: 'webmention.io' })).toEqual([
      'GISCUS_REPO must be owner/name (got "not a repo")',
      'NEWSLETTER_URL must be an absolute https URL (got "http://insecure.example.com")',
      'WEBMENTION_ENDPOINT must be an absolute https URL (got "webmention.io")',
    ]);
  });
});
