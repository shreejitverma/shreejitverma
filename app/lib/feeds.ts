// The site's article feeds: every published article of both kinds, built at
// build time by the force-static routes app/feed.xml and app/feed.json.

import { escapeXml, type FeedChannel, type FeedItem } from './content/feed';
import { HEADLINE, SITE_URL } from './profile';
import { ARTICLES, articleUrl, findMdxArticle, type Article } from './writing';

export const FEED_CHANNEL: FeedChannel = {
  siteUrl: SITE_URL,
  title: `${HEADLINE.name} - Writing`,
  description: 'Articles on low-latency systems, market risk, quantitative finance, and AI engineering.',
  homePath: '/writing',
  author: { name: HEADLINE.name, url: SITE_URL, avatar: `${SITE_URL}/images/profile-square.jpg` },
};

// MDX articles ship their full body. Hand-written TSX articles are React
// components that cannot be rendered to an HTML string inside the app
// (Next.js forbids react-dom/server there), so their entry is the summary
// and a link; moving one to content/writing gives it a full-content entry.
function contentHtml(article: Article, url: string): string {
  const mdx = article.source === 'mdx' ? findMdxArticle(article.slug) : undefined;
  if (mdx) return mdx.html;
  return `<p>${escapeXml(article.description)}</p>\n<p><a href="${escapeXml(url)}">Read the full article on shreejitverma.com</a></p>`;
}

export function feedItems(): FeedItem[] {
  return ARTICLES.filter((article) => !article.draft).map((article) => {
    const path = articleUrl(article.slug);
    const url = `${SITE_URL}${path}`;
    const cover = article.source === 'mdx' ? findMdxArticle(article.slug)?.cover : undefined;
    return {
      url,
      canonical: article.canonical,
      title: article.title,
      summary: article.description,
      contentHtml: contentHtml(article, url),
      published: article.published,
      ...(article.updated ? { updated: article.updated } : {}),
      tags: article.tags,
      finance: article.finance,
      image: cover ? `${SITE_URL}${cover.src}` : `${url}/opengraph-image`,
    };
  });
}
