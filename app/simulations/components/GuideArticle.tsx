import type { ReactNode } from 'react';
import { paragraphs, type Guide } from '@/app/lib/simulations/guides';
import { panel } from '@/app/open-source/shared';

export const GUIDE_ID = 'guide';

const Prose = ({ text }: { text: string }) => paragraphs(text).map((x) => <p key={x} className='text-pretty'>{x}</p>);

function Part({ title, aside, children }: { title: string; aside?: boolean; children: ReactNode }) {
  return (
    <section className={aside ? `rounded-xl border border-border bg-muted/40 p-5 md:p-6 lg:sticky lg:top-24` : ''}>
      <h3 className='mb-3 text-lg font-semibold text-foreground'>{title}</h3>
      <div className={`space-y-4 leading-relaxed text-muted-foreground ${aside ? 'text-sm' : 'max-w-[68ch]'}`}>{children}</div>
    </section>
  );
}

// The written explanation under a simulation. On wide screens the example sits
// beside the theory it illustrates; the source order is the reading order.
export function GuideArticle({ guide, title }: { guide: Guide; title: string }) {
  return (
    <article id={GUIDE_ID} aria-labelledby='guide-title' className={`${panel} mt-14 scroll-mt-24 p-6 md:p-10`}>
      <h2 id='guide-title' className='mb-8 text-2xl font-bold tracking-tight text-foreground md:text-3xl'>Understanding {title}</h2>
      <div className='grid items-start gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)]'>
        <div className='space-y-10'>
          <Part title='The idea'><Prose text={guide.idea} /></Part>
          <Part title='How it works'><Prose text={guide.how} /></Part>
        </div>
        <Part title='A worked example' aside>
          <Prose text={guide.example} />
          <p className='border-t border-border pt-3 text-xs'>Figures come from the simulation above, at its starting inputs.</p>
        </Part>
        <Part title='Where it is used'><Prose text={guide.practice} /></Part>
        <Part title='Common mistakes' aside>
          <ul className='ml-4 list-outside list-disc space-y-2.5'>{guide.mistakes.map((x) => <li key={x} className='text-pretty'>{x}</li>)}</ul>
        </Part>
      </div>
    </article>
  );
}
