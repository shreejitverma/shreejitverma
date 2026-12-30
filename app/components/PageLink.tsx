'use client';

import NextLink from 'next/link';
import { useState, type ComponentProps } from 'react';

// Drop-in for next/link that prefetches on intent (hover, keyboard focus, or
// touch) instead of for every link on screen. By default Next.js fetches each
// visible link's page, which came to 13 to 31 server requests per page view;
// under heavy traffic those, not the page itself, are most of the load.
export default function PageLink({ onMouseEnter, onFocus, onTouchStart, ...props }: Omit<ComponentProps<typeof NextLink>, 'prefetch'>) {
  const [wanted, setWanted] = useState(false);
  return (
    <NextLink
      {...props}
      prefetch={wanted ? null : false}
      onMouseEnter={(event) => { setWanted(true); onMouseEnter?.(event); }}
      onFocus={(event) => { setWanted(true); onFocus?.(event); }}
      onTouchStart={(event) => { setWanted(true); onTouchStart?.(event); }}
    />
  );
}
