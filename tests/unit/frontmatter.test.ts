import { describe, expect, it } from 'vitest';
import { calendarDay, frontmatterSchema, isValidPublishDate, lastRevision, toInstant } from '@/app/lib/content/schema';

const valid = {
  title: 'A title',
  slug: 'a-title',
  summary: 'A summary.',
  published: '2026-12-19',
  pillar: 'finance',
  tags: ['FRTB'],
  finance: true,
  draft: false,
};

const messages = (input: unknown) => {
  const result = frontmatterSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
};

describe('frontmatter schema', () => {
  it('accepts the minimal contract and every optional field', () => {
    expect(messages(valid)).toEqual([]);
    expect(
      messages({
        ...valid,
        published: '2026-12-19T09:30:00-05:00',
        updated: '2026-12-20T10:00:00Z',
        cover: '/images/writing/cover.png',
        cover_alt: 'A chart',
        canonical: 'https://www.shreejitverma.com/writing/a-title',
        tags: [],
      }),
    ).toEqual([]);
  });

  it.each([
    ['a bare-date update on the day of a datetime publication', '2026-12-19T09:30:00-05:00', '2026-12-19'],
    ['a datetime update on the day of a bare-date publication', '2026-12-19', '2026-12-19T01:00:00+05:00'],
    ['a same-day revision a few hours later', '2026-12-19T09:30:00-05:00', '2026-12-19T15:00:00-05:00'],
  ])('accepts %s', (_, published, updated) => {
    expect(messages({ ...valid, published, updated })).toEqual([]);
  });

  it.each(['open_source', 'cryozen', 'finance', 'ai_engineering', 'journey', 'learning'])('accepts pillar %s', (pillar) => {
    expect(messages({ ...valid, pillar })).toEqual([]);
  });

  it.each([
    ['summary over 280 characters', { summary: 'x'.repeat(281) }, 'summary: summary must be at most 280 characters'],
    ['an empty title', { title: '  ' }, 'title: title must not be empty'],
    ['a slug that is not kebab-case', { slug: 'A_Title' }, 'slug: slug must be kebab-case'],
    ['a slug with a double hyphen', { slug: 'a--title' }, 'slug: slug must be kebab-case'],
    ['an unknown pillar', { pillar: 'crypto' }, 'pillar: pillar must be one of'],
    ['an impossible date', { published: '2026-02-30' }, 'published: must be a real date'],
    ['a datetime without an offset', { published: '2026-12-19T09:30:00' }, 'published: must be a real date'],
    ['a non-ISO date', { published: 'Dec 19, 2026' }, 'published: must be a real date'],
    ['finance as a string', { finance: 'yes' }, 'finance: finance must be true or false'],
    ['draft missing', { draft: undefined }, 'draft: draft must be true or false'],
    ['tags that are not a list', { tags: 'FRTB' }, 'tags: tags must be a list'],
    ['a duplicate tag (case-insensitive)', { tags: ['FRTB', 'frtb'] }, 'tags: duplicate tag "frtb"'],
    ['a cover without alt text', { cover: '/images/a.png' }, 'cover_alt: cover_alt is required when cover is set'],
    ['alt text without a cover', { cover_alt: 'A chart' }, 'cover: cover_alt is set but cover is missing'],
    ['a cover that is not a site image path', { cover: 'https://cdn.example.com/a.png', cover_alt: 'x' }, 'cover: must be a site path'],
    ['an http canonical', { canonical: 'http://example.com/a' }, 'canonical: canonical must be an absolute https URL'],
    ['updated before published', { updated: '2026-12-18' }, 'updated: updated must not be earlier than published'],
    [
      'a bare-date update before a datetime publication',
      { published: '2026-12-19T09:30:00-05:00', updated: '2026-12-18' },
      'updated: updated must not be earlier than published',
    ],
    [
      'a datetime update earlier the same day',
      { published: '2026-12-19T09:30:00-05:00', updated: '2026-12-19T09:00:00-05:00' },
      'updated: updated must not be earlier than published',
    ],
    ['a misspelled key', { sumary: 'x' }, ': unknown field(s): sumary'],
  ])('rejects %s', (_, patch, expected) => {
    const errors = messages({ ...valid, ...patch });
    expect(errors.some((message) => message.startsWith(expected)), errors.join('\n')).toBe(true);
  });
});

describe('publish dates', () => {
  it('validates real calendar dates and offset datetimes', () => {
    expect(isValidPublishDate('2028-02-29')).toBe(true);
    expect(isValidPublishDate('2026-02-29')).toBe(false);
    expect(isValidPublishDate('2026-12-19T23:59:59.123+05:30')).toBe(true);
    expect(isValidPublishDate('2026-12-19T24:00:00Z')).toBe(false);
    // Python's datetime.isoformat() writes microseconds; RFC 3339 allows any number of fraction digits.
    expect(isValidPublishDate('2026-12-19T09:30:00.123456-05:00')).toBe(true);
    expect(isValidPublishDate('2026-12-19T09:30:00.-05:00')).toBe(false);
  });

  it('places a bare date at midnight UTC and keeps the author\'s calendar day', () => {
    expect(toInstant('2026-12-19').toISOString()).toBe('2026-12-19T00:00:00.000Z');
    expect(toInstant('2026-12-19T22:00:00-05:00').toISOString()).toBe('2026-12-20T03:00:00.000Z');
    expect(calendarDay('2026-12-19T22:00:00-05:00')).toBe('2026-12-19');
  });
});

describe('lastRevision', () => {
  it('is the update unless a bare-date update would precede the publication instant', () => {
    expect(lastRevision('2026-12-19')).toBe('2026-12-19');
    expect(lastRevision('2026-12-19', '2026-12-21')).toBe('2026-12-21');
    expect(lastRevision('2026-12-19T09:30:00-05:00', '2026-12-19T15:00:00-05:00')).toBe('2026-12-19T15:00:00-05:00');
    expect(lastRevision('2026-12-19T09:30:00-05:00', '2026-12-19')).toBe('2026-12-19T09:30:00-05:00');
  });

  it('dates a later-day bare revision after a late-evening publication (the JSON-LD dateModified and og modified_time)', () => {
    // 22:00 New York time is 03:00Z the next UTC day, after midnight UTC of the revision day.
    const published = '2026-12-19T22:00:00-05:00';
    const revised = lastRevision(published, '2026-12-20');
    expect(calendarDay(revised)).toBe('2026-12-20');
    expect(toInstant(revised).toISOString()).toBe('2026-12-20T05:00:00.000Z');
    expect(toInstant(revised).getTime()).toBeGreaterThan(toInstant(published).getTime());
  });

  it('never dates a revision before its publication', () => {
    expect(lastRevision('2026-12-19', '2026-12-19T01:00:00+05:00')).toBe('2026-12-19');
    expect(lastRevision('2026-12-19T09:30:00.123456Z', '2026-12-21')).toBe('2026-12-21T00:00:00Z');
  });
});
