import { describe, expect, it } from 'vitest';
import { SIMULATIONS } from '@/app/lib/simulations/catalog';
import { GUIDES, fillGuide, paragraphs, type Guide } from '@/app/lib/simulations/guides';
import { loadDefinition } from '@/app/lib/simulations/registry';

const load = async (slug: string) => {
  const entry = SIMULATIONS.find((s) => s.slug === slug)!;
  const definition = (await loadDefinition(slug))!;
  const guide = (await GUIDES[entry.module]())[slug];
  return { definition, guide, filled: fillGuide(guide, definition, entry.region === 'in' ? 'INR' : 'USD') };
};
const allText = (g: Guide) => [g.idea, g.how, g.example, g.practice, ...g.mistakes];
const sentences = (text: string) => text.split(/(?<=[.?!])\s+/).map((x) => x.trim()).filter((x) => x.length > 45);

describe('guides', () => {
  it('cover every simulation and nothing else', async () => {
    const slugs = (await Promise.all(Object.values(GUIDES).map((x) => x()))).flatMap((x) => Object.keys(x));
    expect(slugs.sort()).toEqual(SIMULATIONS.map((s) => s.slug).sort());
  });

  it.each(SIMULATIONS.map((s) => s.slug))('%s: complete, filled in, and not a copy of the rest of the page', async (slug) => {
    const { definition, filled } = await load(slug);
    const text = allText(filled).join(' ');
    expect(text.split(/\s+/).length).toBeGreaterThan(180);
    expect(filled.mistakes.length).toBeGreaterThanOrEqual(3);
    for (const part of allText(filled)) for (const x of paragraphs(part)) expect(x).toMatch(/^\S.*[.?!"]$/);
    // Every token was replaced, by something a reader can use, with one unit.
    expect(text).not.toMatch(/[{}]|NaN|Infinity|undefined/);
    expect(text).not.toMatch(/\b(years|months|times|basis points|days) \1\b|%%|\btimes (times|x)\b/);
    expect(text).not.toMatch(/[\u2013\u2014]|\p{Extended_Pictographic}/u);
    const onPage = new Set([definition.about, ...definition.insights, ...definition.assumptions].flatMap(sentences));
    expect(sentences(text).filter((x) => onPage.has(x))).toEqual([]);
  });

  it('never repeat a sentence from another guide', async () => {
    const seen = new Map<string, string>();
    for (const { slug } of SIMULATIONS) for (const part of allText((await load(slug)).filled)) for (const x of sentences(part)) {
      expect(seen.get(x), `${slug}: ${x}`).toBeUndefined();
      seen.set(x, slug);
    }
  });

  it('take figures from the model, in the units a sentence needs', async () => {
    const { definition, guide } = await load('black-scholes');
    const fill = (example: string) => fillGuide({ ...guide, example }, definition, 'USD').example;
    // Hull's formula at S 100, K 105, 3 months, 25%, 4.2%: SciPy gives 3.3653.
    expect(fill('{call} at {in.sigma}, strike {in.k}')).toBe('$3.37 at 25%, strike $105');
    expect(() => fill('{renamed}')).toThrow('Guide for black-scholes: {renamed} has no value.');
    expect(() => fill('{in.renamed}')).toThrow('{in.renamed}');
    const swap = await load('interest-rate-swap');
    const swapFill = (example: string) => fillGuide({ ...swap.guide, example }, swap.definition, 'USD').example;
    expect(swapFill('{npv}').startsWith('-$')).toBe(true);
    expect(swapFill('{abs.npv}')).toBe(swapFill('{npv}').slice(1));
    const units = async (slug: string, example: string) => { const x = await load(slug); return fillGuide({ ...x.guide, example }, x.definition, 'USD').example; };
    // ln(2) / ln(1.0919) and 18,500 / 10,000 over 7 years.
    expect(await units('cagr', '{double}')).toBe('7.89 years');
    expect(await units('xirr', '{moic}')).toMatch(/^1\.36 times$/);
    expect(await units('elss-tax-saver', '{first}')).toBe('January 5, 2030');
  });
});
