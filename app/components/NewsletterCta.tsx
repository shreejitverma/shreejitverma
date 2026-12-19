import { Mail, Rss } from 'lucide-react';
import { RSS_PATH } from '@/app/lib/content/feed';

// The one call to action under every article: the owned email list (Ghost,
// Flywheel decision D6), with RSS as the no-account alternative. A server
// component with no client JavaScript; ArticleLayout renders it only when
// NEWSLETTER_URL is configured.
export default function NewsletterCta({ url }: { url: string }) {
  return (
    <section
      aria-labelledby='newsletter-cta-heading'
      className='mt-16 p-6 md:p-8 rounded-2xl border border-primary/30 bg-primary/5 dark:bg-primary/10'
    >
      <h2 id='newsletter-cta-heading' className='text-xl font-bold text-foreground mb-2'>Get the next article by email</h2>
      <p className='text-sm text-muted-foreground leading-relaxed mb-5 max-w-xl'>
        New writing on low-latency systems, quantitative finance, and AI engineering, sent when it is published.
        Unsubscribe at any time.
      </p>
      <div className='flex flex-wrap items-center gap-x-6 gap-y-3'>
        <a
          href={url}
          className='inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 transition-opacity focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
        >
          <Mail className='w-4 h-4' aria-hidden='true' /> Subscribe
        </a>
        <a href={RSS_PATH} className='inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline underline-offset-4'>
          <Rss className='w-4 h-4' aria-hidden='true' /> Or follow by RSS
        </a>
      </div>
    </section>
  );
}
