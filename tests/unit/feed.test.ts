import { describe, expect, it } from 'vitest';
import { absolutizeUrls, buildJsonFeed, buildRss, escapeXml, type FeedChannel, type FeedItem } from '@/app/lib/content/feed';
import { renderMarkdown } from '@/app/lib/content/markdown';
import { FINANCE_DISCLAIMER } from '@/app/lib/content/schema';

const SITE = 'https://www.example.com';
const channel: FeedChannel = {
  siteUrl: SITE,
  title: 'Example - Writing',
  description: 'Articles & notes',
  homePath: '/writing',
  author: { name: 'A. Writer', url: SITE, avatar: `${SITE}/me.jpg` },
};

const item = (patch: Partial<FeedItem> = {}): FeedItem => ({
  url: `${SITE}/writing/older`,
  canonical: `${SITE}/writing/older`,
  title: 'Older <post>',
  summary: 'Summary with "quotes" & ampersands',
  contentHtml:
    '<p>Body with <a href="/writing">a link</a> and <img src="/images/a.png" alt="A"> and <a href="https://x.com/a">x</a> and <a href="#expected-shortfall">see below</a></p>',
  published: '2026-10-09',
  tags: ['Risk & Capital'],
  finance: false,
  ...patch,
});

const newer = item({
  url: `${SITE}/writing/newer`,
  canonical: 'https://elsewhere.example.org/original',
  title: 'Newer',
  published: '2026-12-01T09:30:00-05:00',
  updated: '2026-12-03',
  finance: true,
  contentHtml: '<p>Contains ]]> which must not end the CDATA section</p>',
  image: `${SITE}/images/cover.png`,
});

describe('absolutizeUrls', () => {
  it('rewrites site-relative href and src, and points fragment links at the page', () => {
    const page = `${SITE}/writing/a`;
    expect(absolutizeUrls('<a href="/a">x</a><img src="/b.png"><a href="//cdn.example.com/c">y</a><a href="#d">z</a><a href="https://x.com/#e">w</a>', SITE, page)).toBe(
      `<a href="${SITE}/a">x</a><img src="${SITE}/b.png"><a href="//cdn.example.com/c">y</a><a href="${page}#d">z</a><a href="https://x.com/#e">w</a>`,
    );
  });
});

describe('code samples in feed content', () => {
  const body = [
    'Link [home](/about) and [below](#setup), with `<img src="/a.png">` inline.',
    '',
    '```html',
    '<a href="/about">About</a> <a href="#setup">Setup</a>',
    '```',
    '',
    '![A > B chart](https://cdn.example.com/c.png)',
  ].join('\n');
  const { html, issues } = renderMarkdown(body, { localImageSize: () => 'does not exist under public/' });
  const sample = item({ url: `${SITE}/writing/older`, contentHtml: html });

  it('keeps HTML shown as code verbatim in both feeds while real links become absolute', () => {
    expect(issues).toEqual([]);
    const page = `${SITE}/writing/older`;
    const rss = buildRss(channel, [sample]);
    const json = buildJsonFeed(channel, [sample]).items[0].content_html;
    for (const content of [rss, json]) {
      expect(content).toContain(`<a href="${SITE}/about">home</a>`);
      expect(content).toContain(`<a href="${page}#setup">below</a>`);
      expect(content).toContain('<code>&#x3C;img src="/a.png"></code>');
      expect(content).toContain('&#x3C;a href="/about">About&#x3C;/a> &#x3C;a href="#setup">Setup&#x3C;/a>');
      expect(content).not.toContain(`href="${SITE}/about">About`);
    }
  });
});

describe('RSS 2.0', () => {
  const rss = buildRss(channel, [item(), newer]);

  it('declares the channel, its self link, and a deterministic lastBuildDate', () => {
    expect(rss.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"')).toBe(true);
    expect(rss).toContain('<title>Example - Writing</title>');
    expect(rss).toContain('<description>Articles &amp; notes</description>');
    expect(rss).toContain(`<atom:link href="${SITE}/feed.xml" rel="self" type="application/rss+xml"/>`);
    // The newest change is the newer item's update, not the build time.
    expect(rss).toContain('<lastBuildDate>Thu, 03 Dec 2026 05:00:00 GMT</lastBuildDate>');
  });

  it('lists items newest first with RFC 822 dates and escaped text', () => {
    expect(rss.indexOf('<title>Newer</title>')).toBeLessThan(rss.indexOf('<title>Older &lt;post&gt;</title>'));
    expect(rss).toContain('<pubDate>Tue, 01 Dec 2026 14:30:00 GMT</pubDate>');
    expect(rss).toContain(`<guid isPermaLink="true">${SITE}/writing/older</guid>`);
    expect(rss).toContain('<category>Risk &amp; Capital</category>');
    expect(rss).toContain('<description>Summary with &quot;quotes&quot; &amp; ampersands</description>');
  });

  it('carries the full content with absolute URLs, and the disclaimer only on finance items', () => {
    expect(rss).toContain(`<a href="${SITE}/writing">a link</a>`);
    expect(rss).toContain(`<img src="${SITE}/images/a.png" alt="A">`);
    expect(rss).toContain(`<a href="${SITE}/writing/older#expected-shortfall">see below</a>`);
    expect(rss).toContain('<![CDATA[<p>Contains ]]]]><![CDATA[> which must not end the CDATA section</p>');
    expect(rss.split(escapeXml(FINANCE_DISCLAIMER)).length - 1).toBe(1);
    const newerItem = rss.slice(rss.indexOf('<title>Newer</title>'), rss.indexOf('</item>', rss.indexOf('<title>Newer</title>')));
    expect(newerItem).toContain(`<hr><p><em>${escapeXml(FINANCE_DISCLAIMER)}</em></p>]]></content:encoded>`);
  });

  it('is well formed with no items', () => {
    const empty = buildRss(channel, []);
    expect(empty).not.toContain('<item>');
    expect(empty).not.toContain('lastBuildDate');
    expect(empty).toContain('</channel>\n</rss>');
  });
});

describe('JSON Feed 1.1', () => {
  const feed = buildJsonFeed(channel, [item(), newer]);

  it('declares version 1.1 and the feed URLs', () => {
    expect(feed).toMatchObject({
      version: 'https://jsonfeed.org/version/1.1',
      home_page_url: `${SITE}/writing`,
      feed_url: `${SITE}/feed.json`,
      language: 'en-US',
      authors: [{ name: 'A. Writer', url: SITE, avatar: `${SITE}/me.jpg` }],
    });
  });

  it('lists items newest first with RFC 3339 dates, full content, and the disclaimer', () => {
    expect(feed.items.map((i) => i.id)).toEqual([`${SITE}/writing/newer`, `${SITE}/writing/older`]);
    const [first, second] = feed.items;
    expect(first).toMatchObject({
      url: `${SITE}/writing/newer`,
      external_url: 'https://elsewhere.example.org/original',
      date_published: '2026-12-01T14:30:00Z',
      date_modified: '2026-12-03T05:00:00Z',
      image: `${SITE}/images/cover.png`,
    });
    expect(first.content_html.endsWith(`<hr><p><em>${escapeXml(FINANCE_DISCLAIMER)}</em></p>`)).toBe(true);
    expect(second).not.toHaveProperty('external_url');
    expect(second).not.toHaveProperty('date_modified');
    expect(second.content_html).toContain(`<a href="${SITE}/writing">a link</a>`);
    expect(second.content_html).toContain(`<a href="${SITE}/writing/older#expected-shortfall">see below</a>`);
    expect(second.content_html).not.toContain(FINANCE_DISCLAIMER);
    expect(second.summary).toBe('Summary with "quotes" & ampersands');
  });
});

describe('revision dates', () => {
  it('reports a later-day bare-date revision of a late-evening publication as a change', () => {
    const lateEvening = item({ published: '2026-12-19T22:00:00-05:00', updated: '2026-12-20' });
    const [entry] = buildJsonFeed(channel, [lateEvening]).items;
    expect(entry).toMatchObject({ date_published: '2026-12-20T03:00:00Z', date_modified: '2026-12-20T05:00:00Z' });
    expect(Date.parse(entry.date_modified!)).toBeGreaterThan(Date.parse(entry.date_published));
    expect(buildRss(channel, [lateEvening])).toContain('<lastBuildDate>Sun, 20 Dec 2026 05:00:00 GMT</lastBuildDate>');
  });

  // A bare-date update on the publication day must not move the feed's last change before the publication.
  const sameDay = item({ published: '2026-12-19T09:30:00-05:00', updated: '2026-12-19' });

  it('never dates a same-day bare-date revision before the publication', () => {
    expect(buildRss(channel, [sameDay])).toContain('<lastBuildDate>Sat, 19 Dec 2026 14:30:00 GMT</lastBuildDate>');
    expect(buildJsonFeed(channel, [sameDay]).items[0]).toMatchObject({
      date_published: '2026-12-19T14:30:00Z',
      date_modified: '2026-12-19T14:30:00Z',
    });
  });
});
