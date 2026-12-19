import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ArticleLayout from '@/app/components/ArticleLayout';
import { lastRevision, PILLAR_LABELS } from '@/app/lib/content/schema';
import { SITE_URL } from '@/app/lib/profile';
import { articleCardImage, socialMetadata } from '@/app/lib/seo';
import { MDX_ARTICLES, articleUrl, findMdxArticle } from '@/app/lib/writing';

// Articles compiled from content/writing/<slug>.mdx (scripts/build-content.ts).
// Every page is prerendered at build time; an unknown slug is a 404, never a
// request-time render, so the Worker needs neither the files nor a parser.
// Hand-written articles are static siblings (app/writing/<slug>/page.tsx),
// which Next.js matches before this dynamic segment; the content compiler
// refuses an MDX slug that collides with one.

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return MDX_ARTICLES.map((article) => ({ slug: article.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const article = findMdxArticle((await params).slug);
  if (!article) return {};
  const path = articleUrl(article.slug);
  return {
    title: article.title,
    description: article.summary,
    keywords: article.tags,
    ...socialMetadata({
      path,
      title: article.title,
      description: article.summary,
      published: article.published,
      modified: article.updated && lastRevision(article.published, article.updated),
      tags: article.tags,
      section: PILLAR_LABELS[article.pillar],
      canonical: article.canonical,
      noindex: article.draft,
      image: articleCardImage(path, article.title),
    }),
  };
}

export default async function MdxArticlePage({ params }: Props) {
  const article = findMdxArticle((await params).slug);
  if (!article) notFound();
  const path = articleUrl(article.slug);
  const section = PILLAR_LABELS[article.pillar];

  return (
    <ArticleLayout
      eyebrow={[section, ...article.tags.slice(0, 2)].join(' · ')}
      title={article.title}
      description={article.summary}
      path={path}
      readingMinutes={article.readingMinutes}
      back={{ href: '/writing', label: 'All writing' }}
      article={{
        published: article.published,
        updated: article.updated,
        canonical: article.canonical,
        schemaType: 'Article',
        tags: article.tags,
        section,
        finance: article.finance,
        image: `${SITE_URL}${articleCardImage(path, article.title).url}`,
        cover: article.cover,
        draft: article.draft,
      }}
      html={article.html}
    />
  );
}
