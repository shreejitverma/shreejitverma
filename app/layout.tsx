import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { clsx } from 'clsx';
import { CONTACT, SITE_URL } from '@/app/lib/profile';
import { SITE_NAME, TWITTER_HANDLE } from '@/app/lib/seo';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const jetbrainsMono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains-mono' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'Shreejit Verma | Senior Quantitative Developer & Quantitative Researcher | Low-Latency C++',
    template: '%s | Shreejit Verma',
  },
  description: 'Shreejit Verma - Senior Quantitative Developer at Barclays (FRTB market risk), Quantitative Researcher, and Quantitative Trading Engineer in New York. Low-latency C++ trading and risk systems: FRTB/Basel IV market risk engines, automated market making at BNP Paribas, FPGA and kernel-bypass market making, statistical arbitrage, and ML-driven alpha research.',
  keywords: [
    'Shreejit Verma',
    'Quantitative Developer', 'Senior Quantitative Developer', 'Quantitative Researcher', 'Quantitative Trading Engineer',
    'Quant Developer', 'Quant Researcher', 'Low Latency C++', 'C++20', 'High Frequency Trading', 'HFT',
    'Market Making', 'Automated Market Making', 'Market Microstructure', 'Limit Order Book',
    'FPGA Trading', 'Kernel Bypass', 'DPDK', 'Lock-Free Data Structures',
    'Statistical Arbitrage', 'Merger Arbitrage', 'Alpha Research', 'Execution Algorithms',
    'FRTB', 'Basel IV', 'Market Risk', 'Expected Shortfall', 'P&L Attribution',
    'Stochastic Calculus', 'Derivatives Pricing', 'Portfolio Optimization', 'kdb+/q', 'Python', 'New York',
  ],
  authors: [{ name: 'Shreejit Verma', url: SITE_URL }],
  creator: 'Shreejit Verma',
  publisher: 'Shreejit Verma',
  category: 'technology',
  openGraph: {
    type: 'profile',
    firstName: 'Shreejit',
    lastName: 'Verma',
    username: 'shreejitverma',
    gender: 'male',
    title: 'Shreejit Verma | Senior Quantitative Developer & Quantitative Researcher',
    description: 'Senior Quantitative Developer at Barclays (FRTB market risk), previously C++ automated market making at BNP Paribas. FPGA and kernel-bypass market making, statistical arbitrage, and ML-driven alpha research. New York.',
    siteName: SITE_NAME,
    locale: 'en_US',
    url: SITE_URL,
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Shreejit Verma | Senior Quantitative Developer & Quantitative Researcher',
    description: 'Senior Quantitative Developer at Barclays. Low-latency C++ trading and risk systems, FPGA and kernel-bypass market making, statistical arbitrage.',
    creator: TWITTER_HANDLE,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
};

import BackgroundCanvas from '@/app/components/BackgroundCanvas';
import { ThemeProvider } from '@/app/components/ThemeProvider';
import { AGENT_SEARCH_FIELDS } from '@/app/lib/agent/agent-search';
import { AGENT_PATHS } from '@/app/lib/agent/constants';
import { SITE_PAGES } from '@/app/lib/agent/pages';
import { webMcpScript } from '@/app/lib/agent/webmcp';
import { siteGraph } from '@/app/lib/structured-data';
import { JSON_FEED_PATH, RSS_PATH } from '@/app/lib/content/feed';
import { INTEGRATIONS } from '@/app/lib/integrations';

// IndieWeb identity: rel="me" to the profiles the site already lists, so
// IndieAuth and Mastodon-style verification can confirm the site and the
// profiles belong to the same person (each profile links back to the site).
const REL_ME_PROFILES = [CONTACT.github, CONTACT.linkedin, CONTACT.scholar, CONTACT.x];

const WEBMCP_SCRIPT = webMcpScript(SITE_PAGES.map(({ path, title, summary }) => ({ path, title, summary })));

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang='en' className={clsx(inter.variable, jetbrainsMono.variable, 'scroll-smooth')} suppressHydrationWarning>
      <head>
        <script
          id="json-ld-profile"
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(siteGraph()) }}
        />
        {/* Agent discovery; also sent as Link response headers (next.config.ts). */}
        <link rel='ai-catalog' href={AGENT_PATHS.aiCatalog} type='application/ai-catalog+json' />
        <link rel='api-catalog' href={AGENT_PATHS.apiCatalog} type='application/linkset+json' />
        <link rel='help' href={AGENT_PATHS.llms} type='text/plain' title='llms.txt' />
        {/* Feed autodiscovery. Set here rather than through metadata.alternates,
            which each page replaces wholesale with its own canonical. */}
        <link rel='alternate' href={RSS_PATH} type='application/rss+xml' title='Shreejit Verma - Writing (RSS)' />
        <link rel='alternate' href={JSON_FEED_PATH} type='application/feed+json' title='Shreejit Verma - Writing (JSON Feed)' />
        {REL_ME_PROFILES.map((href) => <link key={href} rel='me' href={href} />)}
        {INTEGRATIONS.webmentionEndpoint && <link rel='webmention' href={INTEGRATIONS.webmentionEndpoint} />}
        {/* Search for Agents (app/lib/agent/agent-search.ts). */}
        {AGENT_SEARCH_FIELDS.map(([name, value]) => <meta key={name} name={`agent:${name}`} content={value} />)}
        <script id='webmcp-tools' dangerouslySetInnerHTML={{ __html: WEBMCP_SCRIPT }} />
      </head>
      <body className={clsx('bg-background text-foreground antialiased selection:bg-primary/30 selection:text-cyan-900 dark:selection:text-cyan-100 font-sans')}>
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}>
          <BackgroundCanvas />
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
