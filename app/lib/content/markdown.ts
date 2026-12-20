// Markdown body -> HTML for content/writing/*.mdx, at build time only.
//
// The body is CommonMark plus GFM tables (the Flywheel contract), parsed as
// Markdown rather than MDX: no JSX, no expressions, no imports. Raw HTML is
// rejected instead of passed through, so a piece can never inject markup,
// scripts, or styles into the page or the feeds. Everything that would render
// wrong or inaccessibly (an empty alt, a second h1, a javascript: link) is a
// build error with a line number, not a silent fallback.
//
// Imported by scripts/build-content.ts under Node's type stripping: packages,
// and relative modules only by their full `.ts` file name.

import type { Element, ElementContent, Root as HastRoot } from 'hast';
import type { Root as MdastRoot } from 'mdast';
import { gfmTableFromMarkdown } from 'mdast-util-gfm-table';
import { toString } from 'mdast-util-to-string';
import { gfmTable } from 'micromark-extension-gfm-table';
import rehypeSlug from 'rehype-slug';
import rehypeStringify from 'rehype-stringify';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified, type Processor } from 'unified';
import { visit } from 'unist-util-visit';

export interface BodyIssue {
  line?: number; // 1-based line in the source file
  message: string;
}

export interface ImageSize {
  width: number;
  height: number;
}

export interface RenderOptions {
  // Size of an image under public/ by its site path ('/images/a.png'), or why
  // it cannot be used, such as 'does not exist under public/'.
  localImageSize: (sitePath: string) => ImageSize | string;
  // Line of the body's first line in the source file, so issues point at the
  // file the author edits rather than at the body alone.
  firstLine?: number;
}

export interface RenderedBody {
  html: string;
  words: number;
  issues: BodyIssue[];
}

export const WORDS_PER_MINUTE = 230;

export const readingMinutes = (words: number) => Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));

// Schemes a reader's browser can follow safely. Anything else (javascript:,
// data:, vbscript:, file:) is refused; scheme-less URLs are site-relative.
const SAFE_SCHEMES = new Set(['http:', 'https:', 'mailto:']);

export function urlProblem(url: string): string | null {
  const trimmed = url.trim();
  if (trimmed.startsWith('//')) return 'protocol-relative URLs are ambiguous; write https:// explicitly';
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(trimmed)?.[1];
  if (scheme && !SAFE_SCHEMES.has(`${scheme.toLowerCase()}:`)) return `the ${scheme}: scheme is not allowed`;
  return null;
}

// CommonMark plus GFM tables only. remark-gfm would also enable footnotes,
// strikethrough, task lists, and bare-URL autolinks, which the contract (and
// Flywheel's per-platform renderers) do not promise.
function remarkGfmTables(this: Processor) {
  const data = this.data();
  (data.micromarkExtensions ??= []).push(gfmTable());
  (data.fromMarkdownExtensions ??= []).push(gfmTableFromMarkdown());
}

// JSX that CommonMark does not recognise as an HTML tag (an expression prop
// with spaces, such as <Chart data={[1, 2]} />) and MDX comments ({/* */})
// arrive as plain text and would be published literally. A component tag
// starts a line or follows whitespace, so prose like vector<Order> is fine.
const JSX_IN_TEXT = /\{\/\*|(?:^|\s)<[A-Z][\w.]*(?=[\s/>])[^<>]*?(?:=\{|\/>)/m;

function check(tree: MdastRoot, options: RenderOptions): BodyIssue[] {
  const issues: BodyIssue[] = [];
  const offset = (options.firstLine ?? 1) - 1;
  const at = (node: { position?: { start: { line: number } } }) =>
    node.position ? node.position.start.line + offset : undefined;

  visit(tree, (node) => {
    switch (node.type) {
      case 'html':
        issues.push({
          line: at(node),
          message: `raw HTML and JSX are not allowed in the body (found ${JSON.stringify(node.value.trim().slice(0, 40))}); use Markdown`,
        });
        break;
      case 'text':
        if (JSX_IN_TEXT.test(node.value)) {
          issues.push({
            line: at(node),
            message: `JSX and MDX expressions are not allowed in the body (found ${JSON.stringify(node.value.trim().slice(0, 40))}); use Markdown, or code formatting to show code`,
          });
        }
        break;
      case 'heading':
        if (node.depth === 1) {
          issues.push({ line: at(node), message: 'level-1 headings are reserved for the title; start sections at ##' });
        }
        break;
      case 'paragraph': {
        const first = node.children[0];
        if (first?.type === 'text' && /^(import|export)\s/.test(first.value)) {
          issues.push({ line: at(node), message: 'MDX import/export statements are not supported; the body is plain Markdown' });
        }
        break;
      }
      case 'link':
      case 'definition': {
        const problem = urlProblem(node.url);
        if (problem) issues.push({ line: at(node), message: `link ${JSON.stringify(node.url)}: ${problem}` });
        break;
      }
      case 'image':
      case 'imageReference':
        if (!node.alt?.trim()) {
          issues.push({ line: at(node), message: 'every image needs alt text: ![what the image shows](/path.png)' });
        }
        if (node.type === 'image') {
          const problem = urlProblem(node.url);
          const local = !problem && node.url.startsWith('/') ? options.localImageSize(node.url) : undefined;
          if (problem) {
            issues.push({ line: at(node), message: `image ${JSON.stringify(node.url)}: ${problem}` });
          } else if (typeof local === 'string') {
            issues.push({ line: at(node), message: `image ${JSON.stringify(node.url)} ${local}` });
          } else if (!node.url.startsWith('/') && !/^https:\/\//i.test(node.url)) {
            issues.push({ line: at(node), message: `image ${JSON.stringify(node.url)}: use a site path (/images/...) or an https URL` });
          }
        }
        break;
    }
  });
  return issues;
}

// Images get their intrinsic size (no layout shift while they load) and load
// lazily; tables scroll inside their own focusable region on narrow screens
// instead of widening the page; code blocks, which scroll horizontally, are
// focusable so keyboard users can scroll them too (WCAG 2.1.1).
function rehypeArticle(options: RenderOptions) {
  return (tree: HastRoot) => {
    let tables = 0;
    visit(tree, 'element', (node: Element, index, parent) => {
      if (node.tagName === 'img') {
        const src = String(node.properties.src ?? '');
        const size = src.startsWith('/') ? options.localImageSize(src) : undefined;
        node.properties = {
          ...node.properties,
          ...(typeof size === 'object' ? { width: size.width, height: size.height } : {}),
          loading: 'lazy',
          decoding: 'async',
        };
      }
      if (node.tagName === 'pre') {
        node.properties = { ...node.properties, tabIndex: 0 };
      }
      if (node.tagName === 'table' && parent && typeof index === 'number') {
        tables += 1;
        const wrapper: ElementContent = {
          type: 'element',
          tagName: 'div',
          properties: { className: ['table-scroll'], tabIndex: 0, role: 'region', ariaLabel: `Table ${tables}` },
          children: [node],
        };
        parent.children[index] = wrapper;
        return 'skip';
      }
    });
  };
}

export function renderMarkdown(body: string, options: RenderOptions): RenderedBody {
  const parser = unified().use(remarkParse).use(remarkGfmTables);
  const tree = parser.parse(body) as MdastRoot;
  const issues = check(tree, options);
  const words = toString(tree).split(/\s+/).filter(Boolean).length;
  if (words === 0) issues.push({ line: options.firstLine, message: 'the body is empty' });

  // remark-rehype drops raw HTML nodes (no allowDangerousHtml); check() has
  // already reported each one, so nothing is lost silently.
  const processor = unified().use(remarkRehype).use(rehypeSlug).use(rehypeArticle, options).use(rehypeStringify);
  const html = processor.stringify(processor.runSync(tree));

  return { html, words, issues };
}
