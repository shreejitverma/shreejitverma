import { openSourceCard } from '../open-source/og-card';
import { CATEGORIES, SIMULATIONS, type CatalogEntry } from '@/app/lib/simulations/catalog';

// Share cards for the simulations, in the site's card style.
export const hubCard = () => openSourceCard({
  eyebrow: 'Interactive finance tools · free',
  title: `${SIMULATIONS.length} Finance Simulations`,
  subtitle: 'Options, rates, credit, investment banking, risk, and statistics, live in the browser',
  stats: [{ value: String(SIMULATIONS.length), label: 'simulations' }, { value: String(Object.keys(CATEGORIES).length), label: 'topics' }, { value: '0', label: 'sign-ups' }],
});

export const simulationCard = (entry: CatalogEntry) => openSourceCard({
  eyebrow: `Interactive simulation · ${CATEGORIES[entry.category].title}`,
  title: entry.title,
  subtitle: entry.summary,
  stats: [{ value: 'Live', label: 'results as you type' }, { value: 'What-if', label: 'and goal seek' }, { value: 'Free', label: 'no sign-up' }],
  titleSize: entry.title.length > 26 ? 60 : 76,
});
