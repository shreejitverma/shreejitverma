import { KNOWLEDGE_BASES } from '@/app/lib/open-source';
import { OG_SIZE, openSourceCard } from './og-card';

// Short labels for the hub card, where four numbers share one row.
const HUB_LABELS: Record<string, string> = {
  'the-quant-prep': 'quant syllabus topics',
  'the-distinguished-engineer': 'solved DSA problems',
  'the-data-scientist': 'data science notes written',
  'the-data-engineer': 'data engineering topic notes',
};

export const alt = 'Open-source knowledge bases by Shreejit Verma: The Quant Prep, The Distinguished Engineer, The Data Scientist, and The Data Engineer';
export const size = OG_SIZE;
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return openSourceCard({
    eyebrow: 'Open source · MIT · free for everyone',
    title: 'Four open-source knowledge bases',
    subtitle: 'Quant finance, low-latency C++, system design, agentic AI, data science, and data engineering.',
    titleSize: 54,
    // Each repository's first headline number, with a label that names the repository's subject.
    stats: KNOWLEDGE_BASES.map((kb) => ({ value: kb.stats[0].value, label: HUB_LABELS[kb.slug] ?? kb.stats[0].label })),
  });
}
