// Search for Agents: the profile search (searchProfile) served as Markdown at
// /.well-known/search, the response format Cloudflare's Search for Agents
// defines (https://developers.cloudflare.com/ai-search/how-to/search-for-agents/).
// The JSON twin for programmatic clients is /api/search.

import { SITE_URL } from '../profile';
import { AGENT_PATHS, AGENT_SEARCH } from './constants';
import { boundQuery, type SearchHit } from './knowledge';

// The URL template advertised to agents; `{query}` is replaced by the agent.
export const AGENT_SEARCH_ENDPOINT = `${SITE_URL}${AGENT_PATHS.agentSearch}?q={query}`;

// The `agent:*` fields, in the order the spec lists them. Used for the
// <meta> tags in every page head and the front matter of every Markdown page.
export const AGENT_SEARCH_FIELDS: readonly [name: string, value: string][] = [
  ['instructions', AGENT_SEARCH.instructions],
  ['endpoint', AGENT_SEARCH_ENDPOINT],
  ['method', AGENT_SEARCH.method],
  ['documentation', AGENT_SEARCH.documentation],
];

// A query echoed into a heading must stay on one line and must not open
// Markdown syntax of its own.
function headingText(query: string): string {
  return boundQuery(query).replace(/\s+/g, ' ').replace(/[\\`*_[\]<>#]/g, '\\$&');
}

export function searchResultsMarkdown(query: string, hits: SearchHit[]): string {
  const heading = `# Search results for: ${headingText(query)}`;
  if (hits.length === 0) {
    return `${heading}\n\nNo results. Try fewer or different keywords, or start from ${SITE_URL}${AGENT_PATHS.llms} for an index of every page.\n`;
  }
  const intro = `${hits.length} result${hits.length === 1 ? '' : 's'} from ${SITE_URL}, most relevant first. ` +
    'The score is relative relevance within this response (higher is better).';
  const sections = hits.map((hit, i) => `## ${i + 1}. [${hit.title}](${hit.url}) (score: ${hit.score.toFixed(2)})\n\nKind: ${hit.kind}\n\n${hit.snippet}`);
  return `${heading}\n\n${intro}\n\n${sections.join('\n\n---\n\n')}\n`;
}

export function searchUsageMarkdown(): string {
  return `# Search\n\nThe query parameter \`q\` is required (1-200 characters), for example ${SITE_URL}${AGENT_PATHS.agentSearch}?q=market%20making\n\n${AGENT_SEARCH.instructions}\n`;
}
