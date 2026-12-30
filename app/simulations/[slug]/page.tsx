import { Fragment } from 'react';
import type { Metadata } from 'next';
import Link from '@/app/components/PageLink';
import { notFound } from 'next/navigation';
import { ArrowDown, ArrowRight, ExternalLink } from 'lucide-react';
import SiteNav from '@/app/components/SiteNav';
import SiteFooter from '@/app/components/SiteFooter';
import { AuthorPanel, panel } from '@/app/open-source/shared';
import { CATEGORIES, SIMULATIONS, SIMULATIONS_PATH, findSimulation, relatedSimulations, simulationPath, topicPath, updatedOn } from '@/app/lib/simulations/catalog';
import { GUIDES, fillGuide } from '@/app/lib/simulations/guides';
import { loadDefinition } from '@/app/lib/simulations/registry';
import { pageHeading, searchDescription, searchTitle } from '@/app/lib/simulations/seo';
import { TOPICS } from '@/app/lib/simulations/topics';
import { HEADLINE } from '@/app/lib/profile';
import { socialMetadata } from '@/app/lib/seo';
import { simulationGraph } from '@/app/lib/structured-data';
import { GUIDE_ID, GuideArticle } from '../components/GuideArticle';
import { RunnerLoader } from '../components/RunnerLoader';
import { ShareTools } from '../components/ShareTools';
import { SimulationCard } from '../components/SimulationCard';
import { REGION_LABELS } from '../components/regions';

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => SIMULATIONS.map(({ slug }) => ({ slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const entry = findSimulation((await params).slug);
  if (!entry) return {};
  const path = simulationPath(entry.slug);
  const title = searchTitle(entry.slug);
  const description = searchDescription(entry.slug);
  return {
    title,
    description,
    keywords: [entry.title, ...entry.keywords, 'calculator', 'simulator'],
    ...socialMetadata({ path, title: `${title} | Shreejit Verma`, description, image: { url: `${path}/opengraph-image`, width: 1200, height: 630, alt: `${entry.title}, an interactive simulation by Shreejit Verma` } }),
  };
}

const list = 'list-disc list-outside ml-4 space-y-2.5 text-sm leading-relaxed';

export default async function SimulationPage({ params }: Props) {
  const entry = findSimulation((await params).slug);
  const definition = entry && (await loadDefinition(entry.slug));
  if (!entry || !definition) notFound();
  const topic = TOPICS[entry.category];
  const heading = pageHeading(entry.slug);
  const updated = updatedOn(entry.slug);
  const related = relatedSimulations(entry);
  const more = SIMULATIONS.filter((s) => s.category === entry.category && s.slug !== entry.slug && !related.includes(s));
  const guide = fillGuide((await GUIDES[entry.module]())[entry.slug], definition, entry.region === 'in' ? 'INR' : 'USD');

  return (
    <>
      <SiteNav />
      <main className='relative z-10 mx-auto max-w-7xl px-4 pb-20 pt-28 sm:px-6'>
        <script type='application/ld+json' dangerouslySetInnerHTML={{ __html: JSON.stringify(simulationGraph(entry, definition.about, definition.sources)) }} />
        <nav aria-label='Breadcrumb' className='mb-6 text-sm'>
          <ol className='flex flex-wrap items-center gap-2 text-muted-foreground'>
            <li><Link href='/' className='transition-colors hover:text-primary'>Home</Link></li>
            <li aria-hidden='true'>/</li>
            <li><Link href={SIMULATIONS_PATH} className='transition-colors hover:text-primary'>Simulations</Link></li>
            <li aria-hidden='true'>/</li>
            <li><Link href={topicPath(entry.category)} className='transition-colors hover:text-primary'>{CATEGORIES[entry.category].title}</Link></li>
            <li aria-hidden='true'>/</li>
            <li aria-current='page' className='text-foreground'>{entry.title}</li>
          </ol>
        </nav>

        <header className='mb-8 max-w-4xl'>
          {entry.region !== 'global' && <p className='mb-2 font-mono text-xs text-primary'>{REGION_LABELS[entry.region]} rules</p>}
          <h1 className='mb-3 text-3xl font-bold leading-tight tracking-tight text-foreground md:text-5xl'>{heading}</h1>
          <p className='leading-relaxed text-muted-foreground md:text-lg'>{definition.about}</p>
          <p className='mt-3 text-sm text-muted-foreground'>
            By <Link href='/' rel='author' className='text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-primary hover:decoration-primary'>{HEADLINE.name}</Link>, quantitative developer. Updated <time dateTime={updated}>{new Date(`${updated}T00:00:00Z`).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' })}</time>.
          </p>
          <a href={`#${GUIDE_ID}`} className='no-print mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary underline-offset-4 hover:underline'>Read the guide <ArrowDown className='h-4 w-4' aria-hidden='true' /></a>
        </header>

        <RunnerLoader module={entry.module} slug={entry.slug} title={entry.title} region={entry.region} />

        <GuideArticle guide={guide} title={entry.title} slug={entry.slug} />

        <div className='mt-14 grid gap-6 lg:grid-cols-2'>
          <section aria-labelledby='reading' className={`${panel} p-6`}>
            <h2 id='reading' className='mb-4 text-xl font-bold text-foreground'>How to read it</h2>
            <ul className={list}>{definition.insights.map((text) => <li key={text}>{text}</li>)}</ul>
          </section>
          <section aria-labelledby='formulas' className={`${panel} p-6`}>
            <h2 id='formulas' className='mb-4 text-xl font-bold text-foreground'>Formulas</h2>
            <dl className='space-y-4'>
              {definition.formulas.map((f) => (
                <div key={f.name}>
                  <dt className='text-sm font-medium text-foreground'>{f.name}</dt>
                  <dd className='mt-1 overflow-x-auto rounded-lg border border-border bg-muted px-3 py-2 font-mono text-sm text-foreground [font-variant-ligatures:none]' tabIndex={0}>{f.expr}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section aria-labelledby='limits' className={`${panel} p-6 ${definition.sources ? '' : 'lg:col-span-2'}`}>
            <h2 id='limits' className='mb-4 text-xl font-bold text-foreground'>Assumptions and limits</h2>
            <ul className={list}>
              {definition.assumptions.map((text) => <li key={text}>{text}</li>)}
              <li>For learning and analysis. It is not investment, tax, or legal advice.</li>
            </ul>
          </section>
          {definition.sources && (
            <section aria-labelledby='sources' className={`${panel} p-6`}>
              <h2 id='sources' className='mb-4 text-xl font-bold text-foreground'>Sources</h2>
              <ul className='space-y-2.5 text-sm'>
                {definition.sources.map((s) => (
                  <li key={s.url}><a href={s.url} target='_blank' rel='noopener noreferrer' className='inline-flex items-start gap-1.5 text-primary underline-offset-4 hover:underline'>{s.label} <ExternalLink className='mt-1 h-3 w-3 shrink-0' aria-hidden='true' /></a></li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <section aria-labelledby='next' className='no-print mb-14 mt-14'>
          <div className='mb-5 flex flex-wrap items-baseline justify-between gap-3'>
            <h2 id='next' className='text-2xl font-bold text-foreground'>Try next</h2>
            <Link href={SIMULATIONS_PATH} className='inline-flex items-center gap-1.5 text-sm font-semibold text-primary underline-offset-4 hover:underline'>All {SIMULATIONS.length} simulations <ArrowRight className='h-4 w-4' aria-hidden='true' /></Link>
          </div>
          <ul className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
            {related.map((other) => <li key={other.slug}><SimulationCard entry={other} heading='h3' /></li>)}
          </ul>
          {more.length > 0 && (
            <p className='mt-6 text-sm leading-loose text-muted-foreground'>
              More <Link href={topicPath(entry.category)} className='font-semibold text-foreground underline decoration-border underline-offset-4 hover:text-primary'>{topic.heading}</Link>:{' '}
              {more.map((other, i) => <Fragment key={other.slug}>{i > 0 && ', '}<Link href={simulationPath(other.slug)} className='text-primary underline decoration-border underline-offset-4 hover:decoration-primary'>{other.title}</Link></Fragment>)}.
            </p>
          )}
        </section>

        <div className='mb-14'><ShareTools slug={entry.slug} title={heading} updated={updated} /></div>

        <AuthorPanel closing='These simulations are the working models behind that kind of job, built so you can take them apart.' />
      </main>
      <SiteFooter />
    </>
  );
}
