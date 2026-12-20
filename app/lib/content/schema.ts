// The frontmatter contract for content/writing/<slug>.mdx. Flywheel's content
// loader and site adapter write exactly these fields, so the contract is
// fixed: change it here and in Flywheel together, never on one side.
//
// This module is imported by the build-time content compiler, which Node runs
// directly with type stripping (scripts/build-content.ts), so it may import
// packages, and relative modules only by their full `.ts` file name.

import { z } from 'zod';
import { SITE_URL } from '../profile.ts';

export const PILLARS = ['open_source', 'cryozen', 'finance', 'ai_engineering', 'journey', 'learning'] as const;
export type Pillar = (typeof PILLARS)[number];

export const PILLAR_LABELS: Record<Pillar, string> = {
  open_source: 'Open source',
  cryozen: 'CryoZen',
  finance: 'Finance',
  ai_engineering: 'AI engineering',
  journey: 'Journey',
  learning: 'Learning',
};

export const SUMMARY_MAX = 280;

// Shown on the page and appended to both feeds for every `finance: true` piece
// (Flywheel decision D8: the owner works at a regulated bank).
export const FINANCE_DISCLAIMER = 'Not investment advice. Views are my own and not those of my employer.';

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
// A datetime must carry its offset: without one the instant depends on the
// build machine's time zone, and feed order could change between machines.
const DATETIME = /^(\d{4})-(\d{2})-(\d{2})T([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;

const OFFSET = /(?:Z|[+-]\d{2}:\d{2})$/;

function isRealCalendarDate(year: number, month: number, day: number): boolean {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function isValidPublishDate(value: string): boolean {
  const match = DATE.exec(value) ?? DATETIME.exec(value);
  if (!match) return false;
  return isRealCalendarDate(Number(match[1]), Number(match[2]), Number(match[3]));
}

// The instant a publish date names. A bare date is midnight UTC, matching the
// hand-written articles, so both kinds sort on one timeline.
export function toInstant(value: string): Date {
  return new Date(DATE.test(value) ? `${value}T00:00:00Z` : value);
}

// The calendar day as the author wrote it (the date part of a datetime is the
// author's local day, which is what a reader expects to see).
export function calendarDay(value: string): string {
  return value.slice(0, 10);
}

// Whether `later` does not precede `earlier`. A bare date names a whole day,
// so against it only the calendar day counts: a revision dated 2026-12-19 is
// not earlier than a piece published at 09:30 that same day.
export function isNotBefore(later: string, earlier: string): boolean {
  if (DATE.test(later) || DATE.test(earlier)) return calendarDay(later) >= calendarDay(earlier);
  return toInstant(later) >= toInstant(earlier);
}

// The last revision as one point in time for machine-readable dates (sitemap
// lastmod, feed dates, JSON-LD dateModified), never before the publication. A
// bare-date revision of a datetime publication names the author's local day:
// on the publication day it adds nothing, and on a later day it starts at
// local midnight in the publication's offset, which is after the publication.
export function lastRevision(published: string, updated?: string): string {
  if (!updated) return published;
  let revised = updated;
  if (DATE.test(updated) && !DATE.test(published)) {
    if (calendarDay(updated) === calendarDay(published)) return published;
    revised = `${updated}T00:00:00${OFFSET.exec(published)?.[0] ?? 'Z'}`;
  }
  return toInstant(revised) >= toInstant(published) ? revised : published;
}

const publishDate = z
  .string({ error: 'must be a date (YYYY-MM-DD) or an ISO 8601 datetime with an offset, quoted or unquoted' })
  .refine(isValidPublishDate, {
    error: 'must be a real date (YYYY-MM-DD) or an ISO 8601 datetime with an offset (for example 2026-12-19T09:30:00-05:00)',
  });

const sitePath = z
  .string()
  .regex(/^\/(?!\/)[^\s?#]*\.(?:png|jpe?g|webp|avif|gif)$/i, { error: 'must be a site path to an image under public/, such as /images/writing/cover.png' });

const nonEmpty = (field: string) => z.string({ error: `${field} must be text` }).trim().min(1, { error: `${field} must not be empty` });

export const frontmatterSchema = z
  .strictObject(
    {
      title: nonEmpty('title').max(200, { error: 'title must be at most 200 characters' }),
      slug: z.string().regex(SLUG, { error: 'slug must be kebab-case: lowercase letters and digits separated by single hyphens' }),
      summary: nonEmpty('summary').max(SUMMARY_MAX, { error: `summary must be at most ${SUMMARY_MAX} characters` }),
      published: publishDate,
      updated: publishDate.optional(),
      pillar: z.enum(PILLARS, { error: `pillar must be one of ${PILLARS.join(', ')}` }),
      tags: z.array(nonEmpty('each tag').max(60, { error: 'each tag must be at most 60 characters' }), { error: 'tags must be a list' }),
      finance: z.boolean({ error: 'finance must be true or false' }),
      cover: sitePath.optional(),
      cover_alt: nonEmpty('cover_alt').optional(),
      canonical: z.url({ protocol: /^https$/, error: 'canonical must be an absolute https URL' }).optional(),
      draft: z.boolean({ error: 'draft must be true or false' }),
    },
    // A misspelled key (sumary, cover-alt) would otherwise be dropped silently.
    { error: (issue) => (issue.code === 'unrecognized_keys' ? `unknown field(s): ${issue.keys.join(', ')}` : undefined) },
  )
  .superRefine((data, ctx) => {
    if (data.cover && !data.cover_alt) {
      ctx.addIssue({ code: 'custom', path: ['cover_alt'], message: 'cover_alt is required when cover is set' });
    }
    if (data.cover_alt && !data.cover) {
      ctx.addIssue({ code: 'custom', path: ['cover'], message: 'cover_alt is set but cover is missing' });
    }
    if (data.updated && !isNotBefore(data.updated, data.published)) {
      ctx.addIssue({ code: 'custom', path: ['updated'], message: 'updated must not be earlier than published' });
    }
    const seen = new Set<string>();
    for (const tag of data.tags) {
      const key = tag.toLowerCase();
      if (seen.has(key)) ctx.addIssue({ code: 'custom', path: ['tags'], message: `duplicate tag "${tag}"` });
      seen.add(key);
    }
  });

export type Frontmatter = z.infer<typeof frontmatterSchema>;

// One compiled MDX article, as written to app/lib/content/articles.generated.ts.
export interface MdxArticle {
  slug: string;
  title: string;
  summary: string;
  published: string;
  updated?: string;
  pillar: Pillar;
  tags: string[];
  finance: boolean;
  cover?: { src: string; alt: string; width: number; height: number };
  canonical: string;
  draft: boolean;
  readingMinutes: number;
  html: string; // the body, rendered; site-relative URLs stay relative
  sourcePath: string; // repository-relative, for error messages and edit links
}

export const defaultCanonical = (slug: string) => `${SITE_URL}/writing/${slug}`;
