import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ExternalLink, GitFork, Mail, Star } from 'lucide-react';
import { CONTACT, HEADLINE } from '@/app/lib/profile';
import { formatCount } from '@/app/lib/github';
import { repoUrl, type KbPath, type LearningArchive, type RepoStats } from '@/app/lib/open-source';

export const panel = 'rounded-2xl bg-card/40 dark:bg-card border border-border';

// Role-by-role reading routes.
export function PathList({ paths }: { paths: KbPath[] }) {
  return (
    <dl className='grid md:grid-cols-2 gap-4'>
      {paths.map((path) => (
        <div key={path.role} className={`${panel} p-5`}>
          <dt className='font-semibold text-foreground mb-1.5'>{path.role}</dt>
          <dd className='text-sm leading-relaxed'>{path.route}</dd>
        </div>
      ))}
    </dl>
  );
}

// Who writes and maintains the knowledge bases, with the hiring links. The
// repositories are the long-form evidence behind the resume, so every page
// about them ends by connecting the two.
export function AuthorPanel() {
  return (
    <aside className={`${panel} p-6 md:p-8 flex flex-col sm:flex-row gap-6 items-start`} aria-label='About the author'>
      <span className='relative w-20 h-20 rounded-full overflow-hidden border border-border shrink-0'>
        <Image src='/images/profile-square.jpg' alt='' fill sizes='80px' className='object-cover' />
      </span>
      <div className='text-sm leading-relaxed'>
        <p className='text-xs font-mono text-primary mb-1'>Written and maintained by</p>
        <p className='text-lg font-bold text-foreground'>{HEADLINE.name}</p>
        <p className='mb-3'>
          {HEADLINE.current} in {HEADLINE.location}. I build low-latency C++ trading and market risk systems: FRTB
          engines at Barclays, automated market making at BNP Paribas, and an FPGA market maker for my MS thesis.
          These repositories are the notes behind that work, shared so others can go further, faster.
        </p>
        <div className='flex flex-wrap gap-x-5 gap-y-2 font-semibold'>
          <Link href='/resume' className='inline-flex items-center gap-1.5 text-primary hover:underline underline-offset-4'>
            Resume <ArrowRight className='w-3.5 h-3.5' aria-hidden='true' />
          </Link>
          <Link href='/#experience' className='text-primary hover:underline underline-offset-4'>Experience</Link>
          <a href={CONTACT.linkedin} target='_blank' rel='noopener noreferrer' className='text-primary hover:underline underline-offset-4'>LinkedIn</a>
          <a href={`mailto:${CONTACT.email}`} className='inline-flex items-center gap-1.5 text-primary hover:underline underline-offset-4'>
            <Mail className='w-3.5 h-3.5' aria-hidden='true' /> Email
          </a>
        </div>
      </div>
    </aside>
  );
}

// Earlier study repositories, listed apart from the knowledge bases and after
// the author panel, so nothing on the page presents them as authored
// curricula. Each card names where its material comes from.
export function LearningArchives({ archives, stats }: { archives: LearningArchive[]; stats: Record<string, RepoStats> }) {
  return (
    <section aria-labelledby='learning-archives' className='mt-20'>
      <h2 id='learning-archives' className='text-2xl font-bold text-foreground mb-3'>Learning archives</h2>
      <p className='max-w-3xl leading-relaxed mb-6'>
        Earlier repositories of my own study work, kept public as a record of how I learned data science and SQL.
        They are not curated or maintained like the knowledge bases above, and most of their material belongs to
        the courses and authors they come from.
      </p>
      <ul className='grid md:grid-cols-2 gap-4'>
        {archives.map((archive) => {
          const repo = stats[archive.repoName];
          return (
            <li key={archive.repoName} className={`${panel} p-5 flex flex-col`}>
              <div className='flex items-baseline justify-between gap-3 mb-2'>
                <h3 className='font-semibold text-foreground'>
                  <a href={repoUrl(archive)} target='_blank' rel='noopener noreferrer' className='inline-flex items-center gap-1.5 hover:text-primary transition-colors'>
                    {archive.name} <ExternalLink className='w-3.5 h-3.5' aria-hidden='true' />
                  </a>
                </h3>
                <span className='text-xs font-mono text-muted-foreground shrink-0'>{archive.years}</span>
              </div>
              <p className='text-sm leading-relaxed mb-3'>{archive.description}</p>
              <ul className='flex flex-wrap gap-1.5 mb-3' aria-label={`${archive.name} topics`}>
                {archive.covers.map((topic) => (
                  <li key={topic} className='text-xs px-2 py-0.5 rounded border border-border'>{topic}</li>
                ))}
              </ul>
              {repo && (
                <p className='mt-auto inline-flex gap-4 text-xs font-mono text-muted-foreground'>
                  <span className='inline-flex items-center gap-1'><Star className='w-3.5 h-3.5' aria-hidden='true' /> {formatCount(repo.stars)}</span>
                  <span className='inline-flex items-center gap-1'><GitFork className='w-3.5 h-3.5' aria-hidden='true' /> {formatCount(repo.forks)}</span>
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
