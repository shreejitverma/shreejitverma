import { notFound } from 'next/navigation';
import { MDX_ARTICLES, findArticle } from '@/app/lib/writing';
import { ARTICLE_CARD_SIZE, articleCard } from '../og-card';

export const alt = 'Article by Shreejit Verma';
export const size = ARTICLE_CARD_SIZE;
export const contentType = 'image/png';

// Prerender one card per article at build time, like the pages themselves:
// the card reads the profile photo from disk, which the Worker cannot do at
// request time.
export const dynamicParams = false;

export function generateStaticParams() {
  return MDX_ARTICLES.map((article) => ({ slug: article.slug }));
}

export default async function OpenGraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const article = findArticle((await params).slug);
  if (!article || article.source !== 'mdx') notFound();
  return articleCard(article);
}
