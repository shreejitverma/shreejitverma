// Every indexable HTML page on the site. The sitemap, llms.txt, the Markdown
// endpoint's allowlist, and the agent tools all read from here, so a page
// added to this list becomes discoverable everywhere at once. The individual
// simulations are in SIMULATION_PAGES, below.

import type { MetadataRoute } from 'next';
import { KNOWLEDGE_BASES, OPEN_SOURCE_PATH, kbPath } from '../open-source';
import { PUBLISHED, SIMULATIONS, SIMULATIONS_PATH, simulationPath, topicPath, updatedOn } from '../simulations/catalog';
import { searchTitle } from '../simulations/seo';
import { TOPICS, TOPIC_IDS } from '../simulations/topics';
import { ARTICLES, articleUrl } from '../writing';

export interface SitePage {
  path: string; // canonical path; '/' for home
  title: string;
  summary: string; // one line, shown in llms.txt and agent tool output
  changeFrequency: NonNullable<MetadataRoute.Sitemap[number]['changeFrequency']>;
  priority: number;
  published?: string; // YYYY-MM-DD or ISO datetime; pages with a real date only
  updated?: string; // same format; when the page was last revised
}

export const SITE_PAGES: SitePage[] = [
  {
    path: '/',
    title: 'Home',
    summary: 'Profile, experience, research, projects, skills, education, GitHub activity, and writing',
    changeFrequency: 'weekly',
    priority: 1,
  },
  {
    path: '/resume',
    title: 'Resume',
    summary: 'Full resume as a web page, including certifications',
    changeFrequency: 'monthly',
    priority: 0.95,
  },
  {
    path: '/work/trishul',
    title: 'Trishul case study',
    summary: 'AI-integrated FPGA market-making system (MS thesis): sub-10us tick-to-trade design and results',
    changeFrequency: 'monthly',
    priority: 0.9,
  },
  {
    path: OPEN_SOURCE_PATH,
    title: 'Open-source knowledge bases',
    summary: 'The Quant Prep, The Distinguished Engineer, The Data Scientist, and The Data Engineer: free, MIT-licensed knowledge bases for quant finance interviews, low-latency C++, system design, agentic AI, data science, and data engineering',
    changeFrequency: 'weekly',
    priority: 0.9,
  },
  ...KNOWLEDGE_BASES.map((kb) => ({
    path: kbPath(kb),
    title: kb.name,
    summary: `${kb.tagline} ${kb.stats.slice(0, 3).map((s) => `${s.value} ${s.label}`).join('; ')}`,
    changeFrequency: 'weekly' as const,
    priority: 0.85,
  })),
  {
    path: '/writing',
    title: 'Writing',
    summary: 'Articles on low-latency systems, market risk, quantitative finance, and AI engineering',
    changeFrequency: 'weekly',
    priority: 0.8,
  },
  ...ARTICLES.map((article) => ({
    path: articleUrl(article.slug),
    title: article.title,
    summary: article.description,
    changeFrequency: 'yearly' as const,
    priority: 0.8,
    published: article.published,
    ...(article.updated ? { updated: article.updated } : {}),
  })),
  {
    path: SIMULATIONS_PATH,
    title: 'Finance simulations',
    summary: `${SIMULATIONS.length} interactive models that run in the browser: options, rates, credit, investment banking, portfolio risk, trading, corporate finance, statistics, loans, and personal finance`,
    changeFrequency: 'monthly',
    priority: 0.85,
  },
  {
    path: '/value-investing',
    title: 'Value Intelligence Platform',
    summary: 'Reproducible value-investing screen with a deterministic multi-factor scoring engine',
    changeFrequency: 'monthly',
    priority: 0.6,
  },
  {
    path: '/books',
    title: 'Reading List',
    summary: 'Curated finance and engineering library',
    changeFrequency: 'monthly',
    priority: 0.5,
  },
];

// The topic pages, then one page per simulation. Kept apart from SITE_PAGES because that list is
// inlined into every page (WebMCP) and rendered whole for /llms-full.txt, and
// a hundred tool pages would swamp both. They are in the sitemap and
// llms.txt, and every one has a Markdown version.
export const SIMULATION_PAGES: SitePage[] = [
  ...TOPIC_IDS.map((id): SitePage => ({
    path: topicPath(id),
    title: TOPICS[id].heading,
    summary: TOPICS[id].description,
    changeFrequency: 'monthly',
    priority: 0.8,
    published: PUBLISHED,
  })),
  ...SIMULATIONS.map((entry): SitePage => ({
    path: simulationPath(entry.slug),
    title: searchTitle(entry.slug),
    summary: entry.summary,
    changeFrequency: 'monthly',
    priority: 0.7,
    published: PUBLISHED,
    updated: updatedOn(entry.slug),
  })),
];

export function findPage(path: string): SitePage | undefined {
  return SITE_PAGES.find((page) => page.path === path) ?? SIMULATION_PAGES.find((page) => page.path === path);
}

// The `.md` twin of a page: `/` is served as `/index.md`, `/resume` as `/resume.md`.
export function markdownPath(path: string): string {
  return path === '/' ? '/index.md' : `${path}.md`;
}
