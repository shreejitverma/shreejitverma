// Every published article, of both kinds, newest first. The /writing index,
// the home page, the sitemap, both feeds, llms.txt, and the agent tools all
// read ARTICLES, so a new article appears everywhere at once.
//
// - Hand-written articles are TSX pages at app/writing/<slug>/page.tsx, listed
//   in HAND_WRITTEN below.
// - MDX articles are content/writing/<slug>.mdx, compiled at build time by
//   scripts/build-content.ts (the content Flywheel publishes) and rendered by
//   app/writing/[slug]/page.tsx.

import { MDX_ARTICLES } from './content/articles.generated';
import { defaultCanonical, toInstant, type MdxArticle, type Pillar } from './content/schema';

export interface Article {
  slug: string;
  title: string;
  description: string;
  published: string; // YYYY-MM-DD or an ISO 8601 datetime with an offset
  updated?: string;
  readingMinutes: number;
  tags: string[];
  finance: boolean; // carries the finance disclaimer (FINANCE_DISCLAIMER)
  canonical: string; // absolute URL
  source: 'tsx' | 'mdx';
  pillar?: Pillar;
  draft?: boolean; // dev builds only; production builds never contain drafts
}

const HAND_WRITTEN: Omit<Article, 'source' | 'canonical'>[] = [
  {
    slug: 'fpga-pre-trade-risk-gate',
    title: 'A Pre-Trade Risk Gate in One FPGA Clock Cycle, and What I Would Fix Before Production',
    description:
      'How the SEC 15c3-5 credit, fat-finger, and duplicate-order checks in my FPGA market-making thesis run in parallel in a single 3.1 ns cycle, and a candid review of the design: overflow, state that never resets, timing, and hardware and software limits that may disagree by 100x.',
    published: '2026-10-15',
    readingMinutes: 7,
    tags: ['FPGA', 'Pre-Trade Risk', 'SEC 15c3-5', 'Low Latency', 'Market Making', 'Verilog'],
    finance: false,
  },
  {
    slug: 'frtb-for-engineers',
    title: 'FRTB for Engineers: What a Market Risk Capital Engine Actually Computes',
    description:
      'A systems view of the Fundamental Review of the Trading Book: Expected Shortfall with liquidity horizons, NMRF stress scenarios, the Default Risk Charge, the Sensitivities-Based Method, and the PLA and backtesting tests that decide whether a desk may use its internal model.',
    published: '2026-10-09',
    readingMinutes: 11,
    tags: ['FRTB', 'Basel IV', 'Market Risk', 'Expected Shortfall', 'Risk Engines'],
    finance: false,
  },
];

const fromMdx = (article: MdxArticle): Article => ({
  slug: article.slug,
  title: article.title,
  description: article.summary,
  published: article.published,
  ...(article.updated ? { updated: article.updated } : {}),
  readingMinutes: article.readingMinutes,
  tags: article.tags,
  finance: article.finance,
  canonical: article.canonical,
  source: 'mdx',
  pillar: article.pillar,
  ...(article.draft ? { draft: true } : {}),
});

const newestFirst = (a: Article, b: Article) =>
  toInstant(b.published).getTime() - toInstant(a.published).getTime() || a.slug.localeCompare(b.slug);

export const ARTICLES: Article[] = [
  ...HAND_WRITTEN.map((article): Article => ({ ...article, source: 'tsx', canonical: defaultCanonical(article.slug) })),
  ...MDX_ARTICLES.map(fromMdx),
].sort(newestFirst);

export const articleUrl = (slug: string) => `/writing/${slug}`;

export function findArticle(slug: string): Article | undefined {
  return ARTICLES.find((article) => article.slug === slug);
}

// A hand-written page's entry; throws at build time if the list and the
// page directory disagree, instead of rendering a page with no metadata.
export function handWrittenArticle(slug: string): Article {
  const article = ARTICLES.find((a) => a.slug === slug && a.source === 'tsx');
  if (!article) throw new Error(`app/lib/writing.ts has no hand-written article "${slug}"`);
  return article;
}

export function findMdxArticle(slug: string): MdxArticle | undefined {
  return MDX_ARTICLES.find((article) => article.slug === slug);
}

export { MDX_ARTICLES };
