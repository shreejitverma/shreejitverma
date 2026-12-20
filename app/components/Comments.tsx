'use client';

import { useEffect, useRef, useState } from 'react';
import { useTheme } from 'next-themes';
import type { GiscusConfig } from '@/app/lib/integrations';

// giscus comments (GitHub Discussions), one discussion per article path.
//
// - Server HTML is a static heading and an empty container: nothing here
//   depends on the theme or on window during render, so hydration always
//   matches the server.
// - The giscus script is injected only when the container comes within
//   LOAD_MARGIN of the viewport, so readers who never reach the end never
//   download it, and it never competes with the article for bandwidth.
// - Theme: the iframe starts in the site's resolved theme, then follows the
//   toggle through giscus's postMessage API. The first message from the
//   iframe means it is ready; the current theme is resent once then, which
//   covers a toggle that happened while the iframe was still loading.

export const GISCUS_ORIGIN = 'https://giscus.app';
const LOAD_MARGIN = '600px 0px';

export const giscusTheme = (resolvedTheme: string | undefined) => (resolvedTheme === 'light' ? 'light' : 'transparent_dark');

function sendTheme(container: HTMLElement | null, theme: string) {
  const frame = container?.querySelector<HTMLIFrameElement>('iframe.giscus-frame');
  frame?.contentWindow?.postMessage({ giscus: { setConfig: { theme } } }, GISCUS_ORIGIN);
}

export default function Comments({ config }: { config: GiscusConfig }) {
  const container = useRef<HTMLDivElement>(null);
  const [nearViewport, setNearViewport] = useState(false);
  const { resolvedTheme } = useTheme();
  const theme = giscusTheme(resolvedTheme);
  const latestTheme = useRef(theme);

  useEffect(() => {
    latestTheme.current = theme;
    sendTheme(container.current, theme);
  }, [theme]);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setNearViewport(true);
          observer.disconnect();
        }
      },
      { rootMargin: LOAD_MARGIN },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const element = container.current;
    // resolvedTheme is undefined until next-themes has read the stored choice.
    if (!nearViewport || !resolvedTheme || !element || element.querySelector('script')) return;
    const script = document.createElement('script');
    script.src = `${GISCUS_ORIGIN}/client.js`;
    script.async = true;
    script.crossOrigin = 'anonymous';
    const attributes: Record<string, string> = {
      'data-repo': config.repo,
      'data-repo-id': config.repoId,
      'data-category': config.category,
      'data-category-id': config.categoryId,
      'data-mapping': 'pathname',
      'data-strict': '1',
      'data-reactions-enabled': '1',
      'data-emit-metadata': '0',
      'data-input-position': 'top',
      'data-theme': latestTheme.current,
      'data-lang': 'en',
      'data-loading': 'lazy',
    };
    for (const [name, value] of Object.entries(attributes)) script.setAttribute(name, value);
    element.appendChild(script);
  }, [nearViewport, resolvedTheme, config]);

  useEffect(() => {
    let ready = false;
    const onMessage = (event: MessageEvent) => {
      if (ready || event.origin !== GISCUS_ORIGIN || typeof event.data !== 'object' || !event.data?.giscus) return;
      ready = true;
      sendTheme(container.current, latestTheme.current);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  return (
    <section aria-labelledby='comments-heading' className='mt-16'>
      <h2 id='comments-heading' className='text-xl font-bold text-foreground mb-2'>Comments</h2>
      <p className='text-sm text-muted-foreground mb-6'>
        Comments are GitHub Discussions, through{' '}
        <a href='https://giscus.app' className='text-primary underline underline-offset-4'>giscus</a>; sign in with GitHub to join in.
      </p>
      {/* giscus mounts its iframe inside the element with class "giscus". */}
      <div ref={container} className='giscus min-h-48' />
    </section>
  );
}
