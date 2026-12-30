'use client';

// Embed code and citations for the bottom of a simulation page. Everything is
// plain text in the server HTML, so the page's Markdown version has it too.

import { useId, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { SITE_URL } from '@/app/lib/profile';
import { useHydrated } from '@/app/components/useHydrated';
import { panel } from '@/app/open-source/shared';

// `updated` is an ISO date: the day the simulation last changed.
interface ShareToolsProps { slug: string; title: string; updated: string }

// SITE_NAME in app/lib/seo.ts, written out because that module would bring the
// whole page list into this bundle. e2e/embed.spec.ts keeps the two equal.
const SITE_NAME = 'Shreejit Verma Portfolio';

const attribute = (text: string) => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
const latex = (text: string) => text.replace(/[&%$#_{}]/g, '\\$&');

// No <a> link here, on purpose: Google treats links inside code handed out for
// other sites as link spam. The credit link is inside the frame.
const embedCode = (slug: string, title: string) =>
  `<iframe src="${SITE_URL}/embed/simulations/${slug}" title="${attribute(title)}" loading="lazy" width="100%" height="900" style="border:0"></iframe>`;

function citations(slug: string, title: string, updated: string) {
  const url = `${SITE_URL}/simulations/${slug}`;
  const date = new Date(`${updated.slice(0, 10)}T00:00:00Z`);
  const month = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' }).format(date);
  const [year, day] = [date.getUTCFullYear(), date.getUTCDate()];
  return {
    apa: `Verma, S. (${year}, ${month} ${day}). ${title} [Interactive simulation]. ${SITE_NAME}. ${url}`,
    bibtex: `@misc{verma${year}-${slug},
  author = {Verma, Shreejit},
  title = {{${latex(title)}}},
  howpublished = {${SITE_NAME}},
  year = {${year}},
  month = ${month.slice(0, 3).toLowerCase()},
  day = {${day}},
  note = {Interactive simulation},
  url = {${url}}
}`,
  };
}

function CopyBox({ label, text }: { label: string; text: string }) {
  const box = useRef<HTMLPreElement>(null);
  const [status, setStatus] = useState<'' | 'Copied' | 'Selected. Press Ctrl+C or Cmd+C to copy.'>('');
  const hydrated = useHydrated();
  const id = useId();

  const copy = async () => {
    let copied = true;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard blocked: select the text, and try the older copy command.
      if (box.current) window.getSelection()?.selectAllChildren(box.current);
      copied = document.execCommand('copy');
    }
    setStatus(copied ? 'Copied' : 'Selected. Press Ctrl+C or Cmd+C to copy.');
    if (copied) setTimeout(() => setStatus(''), 2000);
  };

  return (
    <div>
      <div className='mb-1.5 flex min-h-8 items-center justify-between gap-3'>
        <p id={id} className='text-sm font-medium text-foreground'>{label}</p>
        <div className='flex items-center gap-2.5'>
          <span aria-live='polite' className='text-right text-xs text-muted-foreground'>{status}</span>
          <button type='button' disabled={!hydrated} onClick={copy} aria-label={`Copy ${label}`} className='inline-flex h-8 shrink-0 items-center gap-1.5 rounded border border-border px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary focus-visible:outline-2 focus-visible:outline-primary'>
            {status === 'Copied' ? <Check className='h-3.5 w-3.5 text-good' aria-hidden='true' /> : <Copy className='h-3.5 w-3.5' aria-hidden='true' />} Copy
          </button>
        </div>
      </div>
      <pre ref={box} role='group' aria-labelledby={id} tabIndex={0} className='whitespace-pre-wrap rounded-lg border border-border bg-muted px-3 py-2.5 font-mono text-xs leading-relaxed text-foreground [font-variant-ligatures:none] [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-primary'><code>{text}</code></pre>
    </div>
  );
}

export function ShareTools({ slug, title, updated }: ShareToolsProps) {
  const { apa, bibtex } = citations(slug, title, updated);
  return (
    <div className={`${panel} no-print grid gap-x-10 gap-y-8 p-6 lg:grid-cols-2`}>
      <section aria-labelledby='embed' className='min-w-0'>
        <h2 id='embed' className='mb-2 text-xl font-bold text-foreground'>Embed this simulation</h2>
        <p className='mb-4 text-sm leading-relaxed'>Free to use on a course page, blog, or forum that allows iframes. Paste this HTML where the simulation should appear. On a light page, add <code className='font-mono text-foreground'>?theme=light</code> to the end of the address in it.</p>
        <CopyBox label='HTML code' text={embedCode(slug, title)} />
      </section>
      <section aria-labelledby='cite' className='min-w-0'>
        <h2 id='cite' className='mb-4 text-xl font-bold text-foreground'>Cite this page</h2>
        <div className='space-y-4'>
          <CopyBox label='APA' text={apa} />
          <CopyBox label='BibTeX' text={bibtex} />
        </div>
      </section>
    </div>
  );
}
