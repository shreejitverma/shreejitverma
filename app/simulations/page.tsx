import type { Metadata } from 'next';
import Link from 'next/link';
import SiteNav from '@/app/components/SiteNav';
import SiteFooter from '@/app/components/SiteFooter';
import { AuthorPanel, panel } from '@/app/open-source/shared';
import { SIMULATIONS, SIMULATIONS_PATH, TRACKS, findSimulation, simulationPath } from '@/app/lib/simulations/catalog';
import { socialMetadata } from '@/app/lib/seo';
import { simulationsGraph } from '@/app/lib/structured-data';
import { Explorer } from './components/Explorer';

const title = `${SIMULATIONS.length} Interactive Finance Simulations: Options, Rates, LBO, DCF, Risk`;
const description =
  `${SIMULATIONS.length} free interactive simulations for financial engineers, investment bankers, traders, and students: Black-Scholes, swaps, CDS, LBO, DCF, merger models, VaR and expected shortfall, market making, mortgages, US taxes, and statistics.`;

export const metadata: Metadata = {
  title,
  description,
  ...socialMetadata({ path: SIMULATIONS_PATH, title: `${title} | Shreejit Verma`, description, image: { url: `${SIMULATIONS_PATH}/opengraph-image`, width: 1200, height: 630, alt: `${SIMULATIONS.length} interactive finance simulations by Shreejit Verma` } }),
};

export default function Simulations() {
  return (
    <>
      <SiteNav />
      <main className='relative z-10 mx-auto max-w-7xl px-4 pb-20 pt-32 sm:px-6'>
        <script type='application/ld+json' dangerouslySetInnerHTML={{ __html: JSON.stringify(simulationsGraph(title, description)) }} />
        <nav aria-label='Breadcrumb' className='mb-8 text-sm'><Link href='/' className='text-muted-foreground transition-colors hover:text-primary'>&larr; Home</Link></nav>
        <header className='mb-10 max-w-4xl'>
          <h1 className='mb-5 text-4xl font-bold leading-tight tracking-tight text-foreground md:text-6xl'>Finance Simulations</h1>
          <p className='text-lg leading-relaxed text-muted-foreground md:text-xl'>
            {SIMULATIONS.length} working models, from a T-bill yield to an LBO, a volatility smile, and a market maker. Change any
            number and the answer, charts, and tables update at once. Then ask what matters most, or solve for the input you need.
          </p>
          <p className='mt-4 text-sm leading-relaxed text-muted-foreground'>
            Everything runs in your browser and nothing you type is uploaded. Results are tested against SciPy, IRS tables,
            and published examples.
          </p>
        </header>

        <section aria-labelledby='tracks' className='mb-12'>
          <h2 id='tracks' className='mb-4 text-xl font-bold text-foreground'>Start with a role</h2>
          <ul className='grid gap-4 md:grid-cols-2 xl:grid-cols-4'>
            {TRACKS.map((track) => (
              <li key={track.title} className={`${panel} p-4`}>
                <h3 className='font-semibold text-foreground'>{track.title}</h3>
                <p className='mb-3 mt-0.5 text-xs text-muted-foreground'>{track.who}</p>
                <ol className='flex flex-wrap gap-1.5'>
                  {track.slugs.map((slug) => (
                    <li key={slug}><Link href={simulationPath(slug)} prefetch={false} className='inline-block rounded border border-border bg-card px-2 py-1 text-xs text-foreground transition-colors hover:border-primary/50 hover:text-primary'>{findSimulation(slug)!.title}</Link></li>
                  ))}
                </ol>
              </li>
            ))}
          </ul>
        </section>

        <Explorer />

        <p className='my-14 max-w-3xl text-sm leading-relaxed text-muted-foreground'>
          The starting list of topics was inspired by the{' '}
          <a href='https://simulations.aswinibajajclasses.com/' target='_blank' rel='noopener noreferrer' className='text-primary underline underline-offset-2'>Aswini Bajaj Classes simulations</a>.
          The models, code, and text here were written independently, and the set extends into investment banking,
          derivatives, credit, and trading. For learning and analysis, not advice.
        </p>
        <AuthorPanel closing='These simulations are the working models behind that kind of job, built so you can take them apart.' />
      </main>
      <SiteFooter />
    </>
  );
}
