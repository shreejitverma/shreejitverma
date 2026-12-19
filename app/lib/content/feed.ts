// RSS 2.0 (/feed.xml) and JSON Feed 1.1 (/feed.json) documents. Pure
// functions of their input, so the routes stay thin and the unit tests check
// the exact output: escaping, absolute URLs, ordering, and the disclaimer.

import { FINANCE_DISCLAIMER, lastRevision, toInstant } from './schema';

export interface FeedItem {
  url: string; // absolute URL of the page on this site; also the item's id
  canonical: string; // absolute; differs from url only for a piece first published elsewhere
  title: string;
  summary: string;
  contentHtml: string; // site-relative URLs allowed; made absolute here
  published: string;
  updated?: string;
  tags: string[];
  finance: boolean;
  image?: string; // absolute URL
}

export interface FeedChannel {
  siteUrl: string; // https://www.example.com, no trailing slash
  title: string;
  description: string;
  homePath: string; // the HTML page the feed mirrors, e.g. /writing
  author: { name: string; url: string; avatar?: string };
}

export const RSS_PATH = '/feed.xml';
export const JSON_FEED_PATH = '/feed.json';

export const escapeXml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

// Feed readers resolve relative URLs inconsistently (many ignore xml:base),
// so every href and src in the content points at the site explicitly, and an
// in-page fragment link points at the article's own page. Only attributes of
// real tags change: text escapes "<", so a code sample such as
// &#x3C;a href="/about"> never matches TAG and is published as written.
const TAG = /<[a-zA-Z](?:[^>"]|"[^"]*")*>/g;

export function absolutizeUrls(html: string, siteUrl: string, pageUrl: string): string {
  return html.replace(TAG, (tag) =>
    tag.replace(/(\s)(href|src)="\/(?!\/)/g, `$1$2="${siteUrl}/`).replace(/(\s)href="#/g, `$1href="${pageUrl}#`),
  );
}

export const disclaimerHtml = () => `<hr><p><em>${escapeXml(FINANCE_DISCLAIMER)}</em></p>`;

export function itemHtml(item: FeedItem, siteUrl: string): string {
  return absolutizeUrls(item.contentHtml, siteUrl, item.url) + (item.finance ? disclaimerHtml() : '');
}

// A CDATA section cannot contain "]]>"; split it across two sections.
const cdata = (text: string) => `<![CDATA[${text.replace(/]]>/g, ']]]]><![CDATA[>')}]]>`;

const rfc822 = (date: string) => toInstant(date).toUTCString();
const rfc3339 = (date: string) => toInstant(date).toISOString().replace('.000Z', 'Z');

const newestFirst = (items: FeedItem[]) =>
  [...items].sort((a, b) => toInstant(b.published).getTime() - toInstant(a.published).getTime());

// The newest publication or revision among the items. Deterministic: the
// build time would claim a change on every deploy.
function lastChange(items: FeedItem[]): string | undefined {
  return items
    .map((item) => lastRevision(item.published, item.updated))
    .sort((a, b) => toInstant(b).getTime() - toInstant(a).getTime())[0];
}

export function buildRss(channel: FeedChannel, items: FeedItem[]): string {
  const sorted = newestFirst(items);
  const last = lastChange(sorted);
  const entries = sorted.map((item) => {
    const lines = [
      `      <title>${escapeXml(item.title)}</title>`,
      `      <link>${escapeXml(item.url)}</link>`,
      `      <guid isPermaLink="true">${escapeXml(item.url)}</guid>`,
      `      <pubDate>${rfc822(item.published)}</pubDate>`,
      `      <dc:creator>${escapeXml(channel.author.name)}</dc:creator>`,
      ...item.tags.map((tag) => `      <category>${escapeXml(tag)}</category>`),
      `      <description>${escapeXml(item.summary)}</description>`,
      `      <content:encoded>${cdata(itemHtml(item, channel.siteUrl))}</content:encoded>`,
    ];
    return `    <item>\n${lines.join('\n')}\n    </item>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>${escapeXml(channel.title)}</title>
    <link>${escapeXml(channel.siteUrl + channel.homePath)}</link>
    <description>${escapeXml(channel.description)}</description>
    <language>en-us</language>
    <atom:link href="${escapeXml(channel.siteUrl + RSS_PATH)}" rel="self" type="application/rss+xml"/>
${last ? `    <lastBuildDate>${rfc822(last)}</lastBuildDate>\n` : ''}${entries.join('\n')}
  </channel>
</rss>
`;
}

export function buildJsonFeed(channel: FeedChannel, items: FeedItem[]) {
  const author = { name: channel.author.name, url: channel.author.url, ...(channel.author.avatar ? { avatar: channel.author.avatar } : {}) };
  return {
    version: 'https://jsonfeed.org/version/1.1',
    title: channel.title,
    home_page_url: channel.siteUrl + channel.homePath,
    feed_url: channel.siteUrl + JSON_FEED_PATH,
    description: channel.description,
    language: 'en-US',
    authors: [author],
    items: newestFirst(items).map((item) => ({
      id: item.url,
      url: item.url,
      ...(item.canonical !== item.url ? { external_url: item.canonical } : {}),
      title: item.title,
      summary: item.summary,
      content_html: itemHtml(item, channel.siteUrl),
      date_published: rfc3339(item.published),
      ...(item.updated ? { date_modified: rfc3339(lastRevision(item.published, item.updated)) } : {}),
      tags: item.tags,
      ...(item.image ? { image: item.image } : {}),
      authors: [author],
      language: 'en-US',
    })),
  };
}
