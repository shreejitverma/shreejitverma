import type { Metadata } from 'next';
import { markdownPath } from './agent/pages';
import { HEADLINE, SITE_URL } from './profile';

export const SITE_NAME = 'Shreejit Verma Portfolio';
export const TWITTER_HANDLE = '@shreejitverma';

// The generated card served by app/opengraph-image.tsx.
export const OG_IMAGE = {
  url: '/opengraph-image',
  width: 1200,
  height: 630,
  alt: `${HEADLINE.name} - ${HEADLINE.current}, ${HEADLINE.location}`,
};

// Canonical URL plus the page's Markdown twin, advertised to agents with
// <link rel="alternate" type="text/markdown">. `canonical` overrides the
// default (this site's URL for the path) for a piece first published elsewhere.
export function markdownAlternates(path: string, canonical?: string): NonNullable<Metadata['alternates']> {
  return {
    canonical: canonical ?? `${SITE_URL}${path === '/' ? '' : path}`,
    types: { 'text/markdown': `${SITE_URL}${markdownPath(path)}` },
  };
}

interface SocialMetadataInput {
  path: string;
  title: string;
  description: string;
  type?: 'website' | 'article' | 'profile';
  published?: string; // ISO date or datetime; article pages only
  modified?: string; // same format; article pages only
  tags?: string[]; // article:tag; article pages only
  section?: string; // article:section; article pages only
  canonical?: string; // absolute; defaults to this site's URL for the path
  noindex?: boolean; // drafts in development builds
  // A route's own generated card (an opengraph-image.tsx beside the page);
  // defaults to the site card.
  image?: { url: string; width: number; height: number; alt: string };
}

// Next.js replaces a parent's openGraph and twitter objects wholesale instead
// of merging them, so every route restates both or its link preview falls back
// to the home page card. Restating openGraph also drops the inherited card
// image, so it is listed again here.
export function socialMetadata({
  path, title, description, type = 'website', published, modified, tags, section, canonical, noindex, image = OG_IMAGE,
}: SocialMetadataInput): Metadata {
  const url = canonical ?? `${SITE_URL}${path}`;
  const openGraph = { url, title, description, siteName: SITE_NAME, locale: 'en_US', images: [image] };
  return {
    alternates: markdownAlternates(path, canonical),
    openGraph: published
      ? {
          ...openGraph,
          type: 'article',
          publishedTime: published,
          ...(modified ? { modifiedTime: modified } : {}),
          authors: [HEADLINE.name],
          ...(tags?.length ? { tags } : {}),
          ...(section ? { section } : {}),
        }
      : { ...openGraph, type },
    twitter: { card: 'summary_large_image', title, description, creator: TWITTER_HANDLE, images: [image] },
    ...(noindex ? { robots: { index: false, follow: false } } : {}),
  };
}

// The generated share card beside an article (app/writing/**/opengraph-image.tsx).
export function articleCardImage(path: string, title: string) {
  return { url: `${path}/opengraph-image`, width: OG_IMAGE.width, height: OG_IMAGE.height, alt: title };
}
