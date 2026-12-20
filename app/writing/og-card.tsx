import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { calendarDay, PILLAR_LABELS } from '@/app/lib/content/schema';
import { HEADLINE } from '@/app/lib/profile';
import { OG_IMAGE } from '@/app/lib/seo';
import type { Article } from '@/app/lib/writing';

// Share card for one article, in the visual language of the site card
// (app/opengraph-image.tsx): the article's title and summary instead of the
// resume, so a link on LinkedIn, X, or Slack previews what it points at.
// Rendered at build time by each article's opengraph-image.tsx.

export const ARTICLE_CARD_SIZE = { width: OG_IMAGE.width, height: OG_IMAGE.height };

// Satori has no reliable multi-line ellipsis, so long text is cut on a word
// boundary before layout.
function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 20)).replace(/[\s,;:.-]+$/, '')}…`;
}

const titleSize = (title: string) => (title.length <= 60 ? 68 : title.length <= 100 ? 56 : 46);

const formatDay = (date: string) =>
  new Date(`${calendarDay(date)}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export async function articleCard(article: Article): Promise<ImageResponse> {
  const photo = await readFile(join(process.cwd(), 'public/images/profile-square.jpg'));
  const photoSrc = `data:image/jpeg;base64,${photo.toString('base64')}`;
  const topic = article.pillar ? PILLAR_LABELS[article.pillar] : article.tags[0];
  const eyebrow = ['Writing', topic, formatDay(article.published)].filter(Boolean).join(' · ');

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 80px',
          background: 'linear-gradient(135deg, #000000 0%, #0a0a0a 55%, #082f3a 100%)',
          color: '#fafafa',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: 26, color: '#22d3ee', marginBottom: 22 }}>{eyebrow}</div>
          <div style={{ display: 'flex', fontSize: titleSize(article.title), fontWeight: 700, letterSpacing: -1.5, lineHeight: 1.08 }}>
            {clip(article.title, 140)}
          </div>
          <div style={{ display: 'flex', fontSize: 28, color: '#a1a1aa', marginTop: 24, lineHeight: 1.35, maxWidth: 1040 }}>
            {clip(article.description, 150)}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center' }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- Satori renders plain <img>; next/image does not apply */}
          <img src={photoSrc} alt='' width={64} height={64} style={{ borderRadius: 999, border: '3px solid #27272a', objectFit: 'cover' }} />
          <div style={{ display: 'flex', flexDirection: 'column', marginLeft: 20 }}>
            <div style={{ display: 'flex', fontSize: 26, fontWeight: 700 }}>{HEADLINE.name}</div>
            <div style={{ display: 'flex', fontSize: 22, color: '#71717a', marginTop: 2 }}>
              {`${article.readingMinutes} min read · shreejitverma.com`}
            </div>
          </div>
        </div>
      </div>
    ),
    ARTICLE_CARD_SIZE,
  );
}
