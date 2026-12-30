import type { Metadata } from 'next';
import Link from '@/app/components/PageLink';
import { notFound } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import SiteNav from '@/app/components/SiteNav';
import SiteFooter from '@/app/components/SiteFooter';
import { AuthorPanel, panel } from '@/app/open-source/shared';
import { CATEGORIES, SIMULATIONS_PATH, findSimulation, simulationPath, topicPath } from '@/app/lib/simulations/catalog';
import { pageHeading } from '@/app/lib/simulations/seo';
import { TOPICS, TOPIC_IDS, findTopic } from '@/app/lib/simulations/topics';
import { socialMetadata } from '@/app/lib/seo';
import { topicGraph } from '@/app/lib/structured-data';

type Props = { params: Promise<{ topic: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => TOPIC_IDS.map((id) => ({ topic: CATEGORIES[id].slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = findTopic((await params).topic);
  if (!id) return {};
  const { title, description, heading } = TOPICS[id];
  return {
    title,
    description,
    ...socialMetadata({ path: topicPath(id), title: `${title} | Shreejit Verma`, description, image: { url: `${SIMULATIONS_PATH}/opengraph-image`, width: 1200, height: 630, alt: `${heading} by Shreejit Verma` } }),
  };
}

export default async function TopicPage({ params }: Props) {
  const id = findTopic((await params).topic);
  if (!id) notFound();
  const topic = TOPICS[id];

  return (
    <>
      <SiteNav />
      <main className='relative z-10 mx-auto max-w-7xl px-4 pb-20 pt-28 sm:px-6'>
        <script type='application/ld+json' dangerouslySetInnerHTML={{ __html: JSON.stringify(topicGraph(id)) }} />
        <nav aria-label='Breadcrumb' className='mb-6 text-sm'>
          <ol className='flex flex-wrap items-center gap-2 text-muted-foreground'>
            <li><Link href='/' className='transition-colors hover:text-primary'>Home</Link></li>
            <li aria-hidden='true'>/</li>
            <li><Link href={SIMULATIONS_PATH} className='transition-colors hover:text-primary'>Simulations</Link></li>
            <li aria-hidden='true'>/</li>
            <li aria-current='page' className='text-foreground'>{CATEGORIES[id].title}</li>
          </ol>
        </nav>

        <header className='mb-12 max-w-3xl'>
          <h1 className='mb-5 text-3xl font-bold leading-tight tracking-tight text-foreground md:text-5xl'>{topic.heading}</h1>
          <div className='space-y-4 leading-relaxed text-muted-foreground md:text-lg'>{topic.intro.map((text) => <p key={text} className='text-pretty'>{text}</p>)}</div>
        </header>

        <section aria-labelledby='choose' className='mb-14'>
          <h2 id='choose' className='mb-5 text-2xl font-bold text-foreground'>Which one do you need?</h2>
          <ul className='grid gap-4 md:grid-cols-2'>
            {topic.choose.map(([question, slug]) => {
              const entry = findSimulation(slug)!;
              return (
                <li key={slug} className={`${panel} group relative flex flex-col p-5 transition-colors hover:border-primary/50`}>
                  <p className='text-sm text-muted-foreground'>{question}</p>
                  <h3 className='mt-2 font-semibold text-foreground'>
                    <Link href={simulationPath(slug)} className='outline-none transition-colors after:absolute after:inset-0 after:rounded-2xl group-hover:text-primary focus-visible:after:outline-2 focus-visible:after:outline-primary'>{pageHeading(slug)}</Link>
                  </h3>
                  <p className='mt-1 text-sm leading-relaxed text-muted-foreground'>{entry.summary}.</p>
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-labelledby='order' className={`${panel} mb-14 p-6 md:p-8`}>
          <h2 id='order' className='mb-3 text-xl font-bold text-foreground'>A good order to learn them</h2>
          <p className='max-w-3xl leading-relaxed text-muted-foreground'>{topic.order}</p>
        </section>

        <section aria-labelledby='others' className='mb-14'>
          <div className='mb-4 flex flex-wrap items-baseline justify-between gap-3'>
            <h2 id='others' className='text-xl font-bold text-foreground'>Other topics</h2>
            <Link href={SIMULATIONS_PATH} className='inline-flex items-center gap-1.5 text-sm font-semibold text-primary underline-offset-4 hover:underline'>All simulations <ArrowRight className='h-4 w-4' aria-hidden='true' /></Link>
          </div>
          <ul className='flex flex-wrap gap-2'>
            {TOPIC_IDS.filter((other) => other !== id).map((other) => (
              <li key={other}><Link href={topicPath(other)} className='inline-block rounded border border-border bg-card px-3 py-1.5 text-sm text-foreground transition-colors hover:border-primary/50 hover:text-primary'>{TOPICS[other].heading}</Link></li>
            ))}
          </ul>
        </section>

        <AuthorPanel closing='These simulations are the working models behind that kind of job, built so you can take them apart.' />
      </main>
      <SiteFooter />
    </>
  );
}
