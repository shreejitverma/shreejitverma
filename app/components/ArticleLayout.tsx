import Image from 'next/image';
import Link from '@/app/components/PageLink';
import type { ReactNode } from 'react';
import SiteNav from './SiteNav';
import SiteFooter from './SiteFooter';
import Comments from './Comments';
import NewsletterCta from './NewsletterCta';
import { calendarDay, FINANCE_DISCLAIMER, lastRevision } from '@/app/lib/content/schema';
import { INTEGRATIONS } from '@/app/lib/integrations';
import { CONTACT, HEADLINE, SITE_URL } from '@/app/lib/profile';
import { PERSON_ID, WEBSITE_ID } from '@/app/lib/structured-data';

// What makes a page an article rather than a case study: its JSON-LD, the
// IndieWeb h-entry markup, and the reader-facing extras under the body
// (finance disclaimer, newsletter, comments).
export interface ArticleDetails {
  published: string; // YYYY-MM-DD or ISO datetime
  updated?: string;
  canonical: string; // absolute
  schemaType: 'Article' | 'TechArticle';
  tags: string[];
  section?: string;
  finance: boolean;
  image: string; // absolute URL of the share card
  cover?: { src: string; alt: string; width: number; height: number };
  draft?: boolean;
}

interface ArticleLayoutProps {
  eyebrow: string;
  title: string;
  description: string;
  path: string;
  readingMinutes?: number;
  back: { href: string; label: string };
  article?: ArticleDetails; // omitted for evergreen case studies
  // The body: JSX for hand-written pages, or HTML compiled at build time from
  // Markdown (content/writing/*.mdx). Exactly one of the two.
  children?: ReactNode;
  html?: string;
}

const formatDate = (date: string) =>
  new Date(`${calendarDay(date)}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

// JSON inside <script> must not contain "</script>" or "<!--".
const jsonForScript = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');

function structuredData({ title, description, path, article }: ArticleLayoutProps) {
  const author = { '@id': PERSON_ID, '@type': 'Person', name: HEADLINE.name, url: SITE_URL };
  if (!article) {
    return {
      '@context': 'https://schema.org',
      '@type': 'CreativeWork',
      headline: title,
      description,
      url: `${SITE_URL}${path}`,
      mainEntityOfPage: `${SITE_URL}${path}`,
      author,
      publisher: { '@id': PERSON_ID },
      inLanguage: 'en-US',
    };
  }
  return {
    '@context': 'https://schema.org',
    '@type': article.schemaType,
    '@id': `${article.canonical}#article`,
    headline: title,
    description,
    url: article.canonical,
    mainEntityOfPage: { '@type': 'WebPage', '@id': article.canonical },
    datePublished: article.published,
    dateModified: lastRevision(article.published, article.updated),
    author,
    publisher: { '@id': PERSON_ID },
    isPartOf: { '@id': WEBSITE_ID },
    image: [article.image, ...(article.cover ? [`${SITE_URL}${article.cover.src}`] : [])],
    ...(article.tags.length ? { keywords: article.tags.join(', ') } : {}),
    ...(article.section ? { articleSection: article.section } : {}),
    isAccessibleForFree: true,
    inLanguage: 'en-US',
  };
}

export default function ArticleLayout(props: ArticleLayoutProps) {
  const { eyebrow, title, description, readingMinutes, back, article, children, html } = props;
  const { giscus, newsletterUrl } = INTEGRATIONS;

  return (
    <>
      <SiteNav />
      <main className='relative z-10 max-w-3xl mx-auto px-6 pt-32 pb-20'>
        <script type='application/ld+json' dangerouslySetInnerHTML={{ __html: jsonForScript(structuredData(props)) }} />
        <nav aria-label='Breadcrumb' className='text-sm mb-8'>
          <Link href={back.href} className='text-muted-foreground hover:text-primary transition-colors'>&larr; {back.label}</Link>
        </nav>
        {/* h-entry (microformats2): lets webmention receivers and IndieWeb
            readers parse the title, author, date, and body. */}
        <article className={article ? 'h-entry' : undefined}>
          <header className='mb-10'>
            <p className='text-xs font-mono text-primary mb-3'>
              {eyebrow}
              {article?.draft && (
                <span className='ml-3 px-2 py-0.5 rounded border border-amber-600 text-amber-800 dark:border-amber-400 dark:text-amber-300'>
                  Draft (development only)
                </span>
              )}
            </p>
            <h1 className='p-name text-3xl md:text-5xl font-bold text-foreground tracking-tight leading-tight mb-5 text-balance'>{title}</h1>
            <p className='p-summary text-lg text-muted-foreground leading-relaxed mb-6'>{description}</p>
            <div className='flex items-center gap-3 text-sm text-muted-foreground'>
              <span className='relative w-9 h-9 rounded-full overflow-hidden border border-border shrink-0'>
                <Image src='/images/profile-square.jpg' alt='' fill sizes='36px' className='object-cover' />
              </span>
              <span>
                {article ? (
                  <a href={SITE_URL} className='p-author h-card text-foreground font-medium hover:text-primary transition-colors'>{HEADLINE.name}</a>
                ) : (
                  <span className='text-foreground font-medium'>{HEADLINE.name}</span>
                )}
                {article && (
                  <>
                    {' · '}
                    <a href={article.canonical} className='u-url hover:text-primary transition-colors'>
                      <time className='dt-published' dateTime={article.published}>{formatDate(article.published)}</time>
                    </a>
                    {article.updated && calendarDay(article.updated) !== calendarDay(article.published) && (
                      <>
                        {' · Updated '}
                        <time className='dt-updated' dateTime={article.updated}>{formatDate(article.updated)}</time>
                      </>
                    )}
                  </>
                )}
                {readingMinutes && <>{' · '}{readingMinutes} min read</>}
              </span>
            </div>
            {article?.cover && (
              <Image
                src={article.cover.src}
                alt={article.cover.alt}
                width={article.cover.width}
                height={article.cover.height}
                sizes='(min-width: 768px) 720px, 100vw'
                priority
                className='u-photo mt-8 w-full h-auto rounded-2xl border border-border'
              />
            )}
          </header>
          <div className={article ? 'e-content' : undefined}>
            {html !== undefined ? (
              <div className='prose-article' dangerouslySetInnerHTML={{ __html: html }} />
            ) : (
              <div className='prose-article'>{children}</div>
            )}
            {article?.finance && (
              <p className='mt-10 p-4 rounded-xl border border-border bg-muted/50 text-sm text-muted-foreground'>
                <strong className='text-foreground'>Disclaimer.</strong> {FINANCE_DISCLAIMER}
              </p>
            )}
          </div>
        </article>
        {article && newsletterUrl && <NewsletterCta url={newsletterUrl} />}
        <aside className='mt-16 p-6 rounded-2xl bg-card/40 dark:bg-card border border-border text-sm'>
          <p className='text-foreground font-semibold mb-1'>Shreejit Verma</p>
          <p className='text-muted-foreground mb-4'>
            {HEADLINE.current} in {HEADLINE.location}, building low-latency C++ trading and market risk systems.
          </p>
          <div className='flex flex-wrap gap-4 font-semibold'>
            <Link href='/resume' className='text-primary hover:underline underline-offset-4'>Resume</Link>
            <a href={`mailto:${CONTACT.email}`} className='text-primary hover:underline underline-offset-4'>Email</a>
            <a href={CONTACT.linkedin} target='_blank' rel='me noopener noreferrer' className='text-primary hover:underline underline-offset-4'>LinkedIn</a>
          </div>
        </aside>
        {article && giscus && <Comments config={giscus} />}
      </main>
      <SiteFooter />
    </>
  );
}
