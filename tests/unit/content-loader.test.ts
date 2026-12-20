import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { compileArticle, loadArticles, localImageSizer, renderModule, splitFrontmatter } from '@/app/lib/content/loader';
import { renderMarkdown, urlProblem } from '@/app/lib/content/markdown';

const FILE = 'content/writing/an-article.mdx';
const noImages = () => 'does not exist under public/';
const square = () => ({ width: 640, height: 640 });

const frontmatter = (patch: Record<string, string> = {}) => {
  const fields: Record<string, string> = {
    title: '"An article"',
    slug: 'an-article',
    summary: '"What it says."',
    published: '2026-12-19',
    pillar: 'ai_engineering',
    tags: '[Agents, MCP]',
    finance: 'false',
    draft: 'false',
    ...patch,
  };
  return `---\n${Object.entries(fields).filter(([, v]) => v !== '').map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n`;
};

const source = (body = 'A paragraph with enough words to count.\n', patch?: Record<string, string>) => `${frontmatter(patch)}\n${body}`;

describe('splitFrontmatter', () => {
  it('requires an opening and a closing fence', () => {
    expect(splitFrontmatter('title: x\n')).toBe('the file must start with a --- frontmatter block');
    expect(splitFrontmatter('---\ntitle: x\n')).toBe('the frontmatter block is not closed with a --- line');
  });

  it('reports the body line so errors point into the file', () => {
    const split = splitFrontmatter('---\na: 1\nb: 2\n---\nbody\n');
    expect(split).toEqual({ yaml: 'a: 1\nb: 2\n', body: 'body\n', bodyLine: 5 });
  });
});

describe('compileArticle', () => {
  it('compiles a valid file and keeps an unquoted date as written', () => {
    const { article, errors } = compileArticle(source(), FILE, noImages);
    expect(errors).toEqual([]);
    expect(article).toMatchObject({
      slug: 'an-article',
      published: '2026-12-19',
      canonical: 'https://www.shreejitverma.com/writing/an-article',
      readingMinutes: 1,
      tags: ['Agents', 'MCP'],
      sourcePath: FILE,
    });
    expect(article?.html).toBe('<p>A paragraph with enough words to count.</p>');
  });

  it('keeps an explicit canonical URL', () => {
    const { article } = compileArticle(source(undefined, { canonical: 'https://example.com/original' }), FILE, noImages);
    expect(article?.canonical).toBe('https://example.com/original');
  });

  it('rejects a slug that does not match the file name', () => {
    const { article, errors } = compileArticle(source(undefined, { slug: 'other-slug' }), FILE, noImages);
    expect(article).toBeUndefined();
    expect(errors).toEqual([`${FILE}: slug "other-slug" must match the file name (an-article.mdx)`]);
  });

  it('reports YAML 1.1 booleans and every schema problem at once', () => {
    const { errors } = compileArticle(source(undefined, { finance: 'yes', pillar: 'crypto' }), FILE, noImages);
    expect(errors).toEqual([
      expect.stringContaining('pillar must be one of'),
      `${FILE}: finance must be true or false`,
    ]);
  });

  it('reports invalid YAML, such as a duplicate key, at its line in the file', () => {
    const { errors } = compileArticle('---\ntitle: x\ntitle: y\n---\nbody\n', FILE, noImages);
    expect(errors).toEqual([`${FILE}:3: frontmatter is not valid YAML: Map keys must be unique`]);
  });

  it('requires the cover image to exist and records its size', () => {
    const missing = compileArticle(source(undefined, { cover: '/images/c.png', cover_alt: 'A chart' }), FILE, noImages);
    expect(missing.errors).toEqual([`${FILE}: cover: /images/c.png does not exist under public/`]);
    const present = compileArticle(source(undefined, { cover: '/images/c.png', cover_alt: 'A chart' }), FILE, square);
    expect(present.article?.cover).toEqual({ src: '/images/c.png', alt: 'A chart', width: 640, height: 640 });
  });

  it('points body errors at the line in the file', () => {
    const { errors } = compileArticle(source('Fine.\n\n<div>raw</div>\n'), FILE, noImages);
    // 10 frontmatter lines (fences included), a blank line, "Fine.", a blank line.
    expect(errors).toEqual([`${FILE}:14: raw HTML and JSX are not allowed in the body (found "<div>raw</div>"); use Markdown`]);
  });
});

describe('renderMarkdown', () => {
  const issues = (body: string, sizer = noImages) => renderMarkdown(body, { localImageSize: sizer }).issues.map((i) => i.message);

  it.each([
    ['JSX components', '<Chart data={x} />', 'raw HTML and JSX are not allowed'],
    ['an h1', '# Title again', 'level-1 headings are reserved for the title'],
    ['MDX imports', "import Chart from './chart'", 'MDX import/export statements are not supported'],
    ['javascript: links', '[x](javascript:alert(1))', 'the javascript: scheme is not allowed'],
    ['data: images', '![x](data:image/png;base64,AAAA)', 'the data: scheme is not allowed'],
    ['images without alt text', '![](/a.png)', 'every image needs alt text'],
    ['missing local images', '![A chart](/images/none.png)', 'does not exist under public/'],
    ['relative image paths', '![A chart](chart.png)', 'use a site path (/images/...) or an https URL'],
    ['an empty body', '\n\n', 'the body is empty'],
    ['JSX with an expression prop CommonMark reads as text', 'See <Chart data={[1, 2, 3]} /> here.', 'JSX and MDX expressions are not allowed'],
    ['a JSX component on its own line', 'Intro\n<Callout type="note" body={a b} />', 'JSX and MDX expressions are not allowed'],
    ['MDX comments', '{/* note to self */}', 'JSX and MDX expressions are not allowed'],
  ])('rejects %s', (_, body, expected) => {
    expect(issues(body).some((m) => m.includes(expected)), issues(body).join('\n')).toBe(true);
  });

  it.each([
    ['C++ generics in prose', 'A std::map<Price, Level> indexes the book, and std::vector<std::pair<int, int>> holds fills.'],
    ['comparisons and braces in prose', 'Costs fall when n <N, so f(x) = {x} and a < B /> c hold.'],
    ['JSX shown as inline code', 'Write `<Chart data={[1, 2]} />` in a component, not here.'],
    ['JSX shown in a code block', '```tsx\n<Chart data={[1, 2, 3]} />\n{/* note */}\n```'],
  ])('accepts %s', (_, body) => {
    expect(issues(body)).toEqual([]);
  });

  it('renders GFM tables in a focusable scroll region', () => {
    const { html, issues: found } = renderMarkdown('| a | b |\n| - | - |\n| 1 | 2 |\n', { localImageSize: noImages });
    expect(found).toEqual([]);
    expect(html).toContain('<div class="table-scroll" tabindex="0" role="region" aria-label="Table 1"><table>');
  });

  it('makes code blocks keyboard-scrollable', () => {
    const { html } = renderMarkdown('```cpp\nint x;\n```\n', { localImageSize: noImages });
    expect(html).toBe('<pre tabindex="0"><code class="language-cpp">int x;\n</code></pre>');
  });

  it('does not enable GFM extensions beyond tables', () => {
    const { html } = renderMarkdown('~~struck~~ and https://example.com\n', { localImageSize: noImages });
    expect(html).toBe('<p>~~struck~~ and https://example.com</p>');
  });

  it('gives headings ids and local images their size and lazy loading', () => {
    const { html } = renderMarkdown('## Expected Shortfall\n\n![A chart](/images/a.png)\n', { localImageSize: square });
    expect(html).toContain('<h2 id="expected-shortfall">Expected Shortfall</h2>');
    expect(html).toContain('<img src="/images/a.png" alt="A chart" width="640" height="640" loading="lazy" decoding="async">');
  });

  it('counts words for reading time', () => {
    expect(renderMarkdown(`${'word '.repeat(461)}\n`, { localImageSize: noImages }).words).toBe(461);
  });

  it('allows https, mailto, and site-relative links only', () => {
    expect(urlProblem('https://example.com')).toBeNull();
    expect(urlProblem('mailto:a@example.com')).toBeNull();
    expect(urlProblem('/writing#top')).toBeNull();
    expect(urlProblem('#section')).toBeNull();
    expect(urlProblem('//example.com')).toMatch(/protocol-relative/);
    expect(urlProblem(' JavaScript:alert(1)')).toMatch(/not allowed/);
  });
});

describe('localImageSizer', () => {
  // A 3x2 PNG: signature, then IHDR with big-endian width 3 and height 2 (PNG spec, section 11.2.2).
  const PNG = Buffer.from('89504e470d0a1a0a0000000d494844520000000300000002080600000000000000', 'hex');
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'images-'));
    mkdirSync(join(root, 'public/images'), { recursive: true });
    writeFileSync(join(root, 'public/images/chart one.png'), PNG);
    writeFileSync(join(root, 'public/images/page.png'), '<!doctype html><title>Not an image</title>');
    writeFileSync(join(root, 'secret.png'), PNG);
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('measures an image under public/, decoding the site path', () => {
    expect(localImageSizer(root)('/images/chart%20one.png')).toEqual({ width: 3, height: 2 });
  });

  it('explains why a path cannot be used instead of throwing', () => {
    const sizer = localImageSizer(root);
    expect(sizer('/images/100%.png')).toMatch(/^is not a valid path/);
    expect(sizer('/images/page.png')).toMatch(/^is not a readable image/);
    expect(sizer('/images/none.png')).toBe('does not exist under public/');
    expect(sizer('/%2e%2e/secret.png')).toBe('does not exist under public/');
  });

  it('reports a bad body image at its line and a bad cover in the file', () => {
    const sizer = localImageSizer(root);
    const { errors } = compileArticle(
      source('Intro.\n\n![A chart](/images/100%.png)\n\n![A page](/images/page.png)\n', { cover: '/images/page.png', cover_alt: 'A page' }),
      FILE,
      sizer,
    );
    // 12 frontmatter lines (fences included) and a blank line put "Intro." on line 14.
    expect(errors).toEqual([
      `${FILE}: cover: /images/page.png is not a readable image: the file is damaged or not a PNG, JPEG, WebP, AVIF, or GIF`,
      `${FILE}:16: image "/images/100%.png" is not a valid path: write a literal % as %25`,
      `${FILE}:18: image "/images/page.png" is not a readable image: the file is damaged or not a PNG, JPEG, WebP, AVIF, or GIF`,
    ]);
  });
});

describe('loadArticles', () => {
  let root: string;
  const write = (path: string, text: string) => {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), text);
  };

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'content-'));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('treats a missing content directory as no articles', () => {
    expect(loadArticles({ root, dirs: ['content/writing'], includeDrafts: false })).toEqual({ articles: [], errors: [], skippedDrafts: 0, files: 0 });
  });

  it('sorts newest first by instant and skips drafts unless asked', () => {
    write('content/writing/older.mdx', source(undefined, { slug: 'older', published: '2026-12-01' }));
    write('content/writing/newer.mdx', source(undefined, { slug: 'newer', published: '2026-12-01T09:00:00-05:00' }));
    write('content/writing/draft.mdx', source(undefined, { slug: 'draft', published: '2027-01-01', draft: 'true' }));

    const production = loadArticles({ root, dirs: ['content/writing'], includeDrafts: false });
    expect(production.errors).toEqual([]);
    expect(production.articles.map((a) => a.slug)).toEqual(['newer', 'older']);
    expect(production.skippedDrafts).toBe(1);

    const development = loadArticles({ root, dirs: ['content/writing'], includeDrafts: true });
    expect(development.articles.map((a) => a.slug)).toEqual(['draft', 'newer', 'older']);
  });

  it('still validates drafts in production builds', () => {
    write('content/writing/draft.mdx', source(undefined, { slug: 'draft', draft: 'true', pillar: 'nope' }));
    expect(loadArticles({ root, dirs: ['content/writing'], includeDrafts: false }).errors).toHaveLength(1);
  });

  it('rejects a slug taken by a hand-written article or another directory', () => {
    mkdirSync(join(root, 'app/writing/frtb-for-engineers'), { recursive: true });
    mkdirSync(join(root, 'app/writing/[slug]'), { recursive: true });
    write('content/writing/frtb-for-engineers.mdx', source(undefined, { slug: 'frtb-for-engineers' }));
    write('content/writing/shared.mdx', source(undefined, { slug: 'shared' }));
    write('fixtures/shared.mdx', source(undefined, { slug: 'shared' }));

    const { errors, articles } = loadArticles({ root, dirs: ['content/writing', 'fixtures'], includeDrafts: false });
    expect(articles.map((a) => a.slug)).toEqual(['shared']);
    expect(errors).toEqual([
      'content/writing/frtb-for-engineers.mdx: slug "frtb-for-engineers" is already a hand-written article (app/writing/frtb-for-engineers/)',
      'fixtures/shared.mdx: slug "shared" is already used by content/writing/shared.mdx',
    ]);
  });

  it('flags .md files instead of ignoring them', () => {
    write('content/writing/note.md', source());
    expect(loadArticles({ root, dirs: ['content/writing'], includeDrafts: false }).errors).toEqual([
      'content/writing/note.md: articles must use the .mdx extension',
    ]);
  });

  it('renders a module with the articles as typed data', () => {
    write('content/writing/an-article.mdx', source());
    const { articles } = loadArticles({ root, dirs: ['content/writing'], includeDrafts: false });
    const generated = renderModule(articles);
    expect(generated).toContain("import type { MdxArticle } from './schema';");
    expect(generated).toContain('export const MDX_ARTICLES: readonly MdxArticle[] = [');
    expect(generated).toContain('"slug": "an-article"');
  });
});
