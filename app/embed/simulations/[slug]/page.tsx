import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ExternalLink } from 'lucide-react';
import { SIMULATIONS, findSimulation, simulationPath } from '@/app/lib/simulations/catalog';
import { socialMetadata } from '@/app/lib/seo';
import { pageHeading } from '@/app/lib/simulations/seo';
import { SITE_URL } from '@/app/lib/profile';
import { RunnerLoader } from '@/app/simulations/components/RunnerLoader';

// One simulation on its own, for an <iframe> on another site. The code to
// paste comes from ShareTools on the full page (docs/simulations.md).

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => SIMULATIONS.map(({ slug }) => ({ slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const entry = findSimulation((await params).slug);
  if (!entry) return {};
  const path = simulationPath(entry.slug);
  const title = pageHeading(entry.slug);
  return {
    title,
    description: entry.summary,
    ...socialMetadata({ path, title: `${title} | Shreejit Verma`, description: entry.summary, image: { url: `${path}/opengraph-image`, width: 1200, height: 630, alt: `${entry.title}, an interactive simulation by Shreejit Verma` } }),
    // The full page is the one to index, and an embed has no Markdown version.
    alternates: { canonical: `${SITE_URL}${path}` },
    robots: { index: false, follow: true },
  };
}

// The theme belongs to the embedding page (?theme=light), so it is read from
// the URL and never stored. next-themes sets its own theme once React starts;
// the observer runs before the next paint, so the frame never flashes.
const THEME_SCRIPT = `(() => {
  const root = document.documentElement;
  const light = new URLSearchParams(location.search).get('theme') === 'light';
  const [theme, other] = light ? ['light', 'dark'] : ['dark', 'light'];
  const apply = () => {
    if (root.classList.contains(theme) && !root.classList.contains(other)) return;
    root.classList.replace(other, theme) || root.classList.add(theme);
    root.style.colorScheme = theme;
  };
  apply();
  new MutationObserver(apply).observe(root, { attributeFilter: ['class'] });
})();`;

const link = 'underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

export default async function EmbeddedSimulationPage({ params }: Props) {
  const entry = findSimulation((await params).slug);
  if (!entry) notFound();
  const href = simulationPath(entry.slug);

  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      {/* The scroll padding keeps a focused control clear of the bar below. */}
      <div className='relative z-10 flex min-h-dvh flex-col [html:has(&)]:scroll-pb-16'>
        <main className='mx-auto w-full max-w-7xl flex-1 px-3 py-4 sm:px-5'>
          <h1 className='sr-only'>{pageHeading(entry.slug)}</h1>
          <RunnerLoader module={entry.module} slug={entry.slug} title={entry.title} region={entry.region} embed />
        </main>
        <footer className='sticky bottom-0 z-30 border-t border-border bg-background text-xs'>
          <div className='mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2.5 sm:px-5'>
            <a href={href} target='_blank' rel='noopener' className={`text-muted-foreground hover:text-foreground ${link}`}>{pageHeading(entry.slug)} by Shreejit Verma</a>
            <a href={href} target='_blank' rel='noopener' className={`inline-flex items-center gap-1.5 font-semibold text-primary ${link}`}>Open the full version <ExternalLink className='h-3 w-3' aria-hidden='true' /></a>
          </div>
        </footer>
      </div>
    </>
  );
}
