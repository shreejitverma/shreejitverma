// Reads, validates, and compiles content/writing/<slug>.mdx at build time.
// scripts/build-content.ts is the command-line wrapper; this module holds the
// logic so the unit tests exercise exactly what the build runs.
//
// Imported under Node's type stripping: packages, and relative modules only by
// their full `.ts` file name.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join, relative, sep } from 'node:path';
import { imageSize } from 'image-size';
import { parseDocument } from 'yaml';
import { renderMarkdown, readingMinutes, type ImageSize } from './markdown.ts';
import { defaultCanonical, frontmatterSchema, toInstant, type MdxArticle } from './schema.ts';

export const CONTENT_DIR = 'content/writing';
export const FIXTURE_DIR = 'e2e/fixtures/content/writing';

export interface LoadOptions {
  root: string; // repository root
  dirs: string[]; // repository-relative directories of *.mdx files
  includeDrafts: boolean;
}

export interface LoadResult {
  articles: MdxArticle[]; // newest first
  errors: string[]; // "path:line: message", one per problem
  skippedDrafts: number;
  files: number;
}

const toPosix = (path: string) => path.split(sep).join('/');

function measureImage(root: string, sitePath: string): ImageSize | string {
  let path: string;
  try {
    path = decodeURIComponent(sitePath);
  } catch {
    return 'is not a valid path: write a literal % as %25';
  }
  const file = join(root, 'public', path);
  if (path.includes('..') || !existsSync(file)) return 'does not exist under public/';
  let size: ImageSize | undefined;
  try {
    const { width, height } = imageSize(readFileSync(file));
    size = width && height ? { width, height } : undefined;
  } catch {
    size = undefined;
  }
  return size ?? 'is not a readable image: the file is damaged or not a PNG, JPEG, WebP, AVIF, or GIF';
}

export function localImageSizer(root: string): (sitePath: string) => ImageSize | string {
  const cache = new Map<string, ImageSize | string>();
  return (sitePath) => {
    let result = cache.get(sitePath);
    if (result === undefined) {
      result = measureImage(root, sitePath);
      cache.set(sitePath, result);
    }
    return result;
  };
}

// Slugs already taken by hand-written pages (app/writing/<slug>/page.tsx).
// An MDX article with the same slug would be shadowed by the static route.
export function reservedSlugs(root: string): Set<string> {
  const dir = join(root, 'app/writing');
  if (!existsSync(dir)) return new Set();
  return new Set(
    readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && /^[a-z0-9-]+$/.test(entry.name))
      .map((entry) => entry.name),
  );
}

interface Split {
  yaml: string;
  body: string;
  bodyLine: number; // 1-based line of the body's first line
}

export function splitFrontmatter(source: string): Split | string {
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (!text.startsWith('---\n')) return 'the file must start with a --- frontmatter block';
  const end = text.indexOf('\n---', 3);
  if (end === -1 || (text[end + 4] !== undefined && text[end + 4] !== '\n')) {
    return 'the frontmatter block is not closed with a --- line';
  }
  const yaml = text.slice(4, end + 1);
  const body = text.slice(end + 5);
  return { yaml, body, bodyLine: yaml.split('\n').length + 2 };
}

export function compileArticle(
  source: string,
  file: string,
  sizer: (sitePath: string) => ImageSize | string,
): { article?: MdxArticle; errors: string[] } {
  const errors: string[] = [];
  const fail = (message: string, line?: number) => errors.push(`${file}${line ? `:${line}` : ''}: ${message}`);

  const split = splitFrontmatter(source);
  if (typeof split === 'string') {
    fail(split, 1);
    return { errors };
  }

  // YAML 1.2 core schema: an unquoted 2026-12-19 stays a string (YAML 1.1
  // parsers turn it into a Date at local midnight), and yes/no are not booleans.
  const doc = parseDocument(split.yaml, { version: '1.2', schema: 'core', uniqueKeys: true });
  if (doc.errors.length > 0) {
    // linePos is 1-based within the block, which starts on the file's line 2.
    for (const error of doc.errors) fail(`frontmatter is not valid YAML: ${error.message.split('\n')[0].replace(/ at line \d+, column \d+:?$/, '')}`, error.linePos ? error.linePos[0].line + 1 : 1);
    return { errors };
  }

  const parsed = frontmatterSchema.safeParse(doc.toJS() ?? {});
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = issue.path.join('.');
      fail(field && !issue.message.startsWith(field) ? `${field}: ${issue.message}` : issue.message);
    }
  }

  const expectedSlug = basename(file, '.mdx');
  if (parsed.success && parsed.data.slug !== expectedSlug) {
    fail(`slug "${parsed.data.slug}" must match the file name (${expectedSlug}.mdx)`);
  }

  let cover: MdxArticle['cover'];
  if (parsed.success && parsed.data.cover && parsed.data.cover_alt) {
    const size = sizer(parsed.data.cover);
    if (typeof size === 'string') fail(`cover: ${parsed.data.cover} ${size}`);
    else cover = { src: parsed.data.cover, alt: parsed.data.cover_alt, ...size };
  }

  const body = renderMarkdown(split.body, { localImageSize: sizer, firstLine: split.bodyLine });
  for (const issue of body.issues) fail(issue.message, issue.line);

  if (!parsed.success || errors.length > 0) return { errors };
  const data = parsed.data;
  return {
    errors,
    article: {
      slug: data.slug,
      title: data.title,
      summary: data.summary,
      published: data.published,
      ...(data.updated ? { updated: data.updated } : {}),
      pillar: data.pillar,
      tags: data.tags,
      finance: data.finance,
      ...(cover ? { cover } : {}),
      canonical: data.canonical ?? defaultCanonical(data.slug),
      draft: data.draft,
      readingMinutes: readingMinutes(body.words),
      html: body.html,
      sourcePath: file,
    },
  };
}

export function loadArticles({ root, dirs, includeDrafts }: LoadOptions): LoadResult {
  const sizer = localImageSizer(root);
  const reserved = reservedSlugs(root);
  const seen = new Map<string, string>();
  const errors: string[] = [];
  const articles: MdxArticle[] = [];
  let skippedDrafts = 0;
  let files = 0;

  for (const dir of dirs) {
    const absolute = join(root, dir);
    if (!existsSync(absolute)) continue;
    for (const entry of readdirSync(absolute, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (!entry.isFile()) continue;
      const file = toPosix(relative(root, join(absolute, entry.name)));
      if (!entry.name.endsWith('.mdx')) {
        if (entry.name.endsWith('.md')) errors.push(`${file}: articles must use the .mdx extension`);
        continue;
      }
      files += 1;
      const { article, errors: fileErrors } = compileArticle(readFileSync(join(absolute, entry.name), 'utf8'), file, sizer);
      errors.push(...fileErrors);
      if (!article) continue;
      if (reserved.has(article.slug)) {
        errors.push(`${file}: slug "${article.slug}" is already a hand-written article (app/writing/${article.slug}/)`);
        continue;
      }
      const previous = seen.get(article.slug);
      if (previous) {
        errors.push(`${file}: slug "${article.slug}" is already used by ${previous}`);
        continue;
      }
      seen.set(article.slug, file);
      // Drafts are validated like any article, so a broken draft fails CI
      // before it is published, but they are only compiled into dev builds.
      if (article.draft && !includeDrafts) {
        skippedDrafts += 1;
        continue;
      }
      articles.push(article);
    }
  }

  articles.sort((a, b) => toInstant(b.published).getTime() - toInstant(a.published).getTime() || a.slug.localeCompare(b.slug));
  return { articles, errors, skippedDrafts, files };
}

// The generated module app code imports. Plain data, so the Worker bundle
// needs neither the filesystem nor a Markdown parser at request time.
export function renderModule(articles: MdxArticle[]): string {
  return `// Generated by scripts/build-content.ts from ${CONTENT_DIR}/*.mdx. Do not edit; run \`npm run content\`.
import type { MdxArticle } from './schema';

export const MDX_ARTICLES: readonly MdxArticle[] = ${JSON.stringify(articles, null, 2)};
`;
}
