import { describe, expect, it } from 'vitest';
import sitemap from '@/app/sitemap';
import { PUBLISHED, SIMULATIONS, relatedSimulations, simulationPath, topicPath, updatedOn } from '@/app/lib/simulations/catalog';
import { createLinker } from '@/app/lib/simulations/cross-links';
import { GUIDES, paragraphs, type Guide } from '@/app/lib/simulations/guides';
import { SEARCH, pageHeading } from '@/app/lib/simulations/seo';
import { TOPICS, TOPIC_IDS } from '@/app/lib/simulations/topics';
import { SITE_URL } from '@/app/lib/profile';
import { simulationGraph } from '@/app/lib/structured-data';

const slugs = SIMULATIONS.map((s) => s.slug);
const loadGuides = async (): Promise<Record<string, Guide>> => Object.assign({}, ...(await Promise.all(Object.values(GUIDES).map((load) => load()))));

describe('search titles and descriptions', () => {
  it('cover every simulation once, each with its own words', () => {
    expect(Object.keys(SEARCH).sort()).toEqual([...slugs].sort());
    for (const part of [slugs.map(pageHeading), slugs.map((s) => SEARCH[s][0]), slugs.map((s) => SEARCH[s][1])]) expect(new Set(part).size).toBe(slugs.length);
  });

  it.each(slugs)('%s fits a search result and shares no boilerplate', (slug) => {
    const [title, description] = SEARCH[slug];
    expect(title.length).toBeLessThanOrEqual(62);
    expect(description.length).toBeGreaterThanOrEqual(90);
    expect(description.length).toBeLessThanOrEqual(160);
    expect(description).toMatch(/\.$/);
    expect(title + description).not.toMatch(/[\u2013\u2014]/);
    const ending = description.slice(-40);
    expect(slugs.filter((s) => SEARCH[s][1].endsWith(ending))).toEqual([slug]);
  });
});

describe('topic pages', () => {
  it.each(TOPIC_IDS)('%s asks one question for each of its simulations', (id) => {
    const { choose, description, intro, order } = TOPICS[id];
    expect(choose.map(([, slug]) => slug).sort()).toEqual(SIMULATIONS.filter((s) => s.category === id).map((s) => s.slug).sort());
    for (const [question] of choose) expect(question).toMatch(/\?$/);
    expect(new Set(choose.map(([q]) => q)).size).toBe(choose.length);
    expect(description.length).toBeLessThanOrEqual(160);
    // Enough original text to be worth a visit on its own.
    expect([...intro, order].join(' ').split(/\s+/).length).toBeGreaterThan(110);
  });

  it('state the right number of tools', () => {
    const words = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen', 'Twenty'];
    for (const id of TOPIC_IDS) expect(TOPICS[id].description.split(' ')[0], id).toBe(words[TOPICS[id].choose.length]);
  });
});

describe('links between simulations', () => {
  it('link a subject at its first mention only, and never to its own page', () => {
    const link = createLinker('wacc');
    expect(link('The CAPM and WACC. Then CAPM again, and a DCF.')).toEqual(['The ', { text: 'CAPM', slug: 'beta-capm' }, ' and WACC. Then CAPM again, and a ', { text: 'DCF', slug: 'dcf-valuation' }, '.']);
    expect(link('Another DCF.')).toEqual(['Another DCF.']);
    expect(createLinker('x')('A skewed book of straddles')).toEqual(['A skewed book of straddles']);
    expect(createLinker('x', 1)('A DCF and an LBO buyout').filter((s) => typeof s !== 'string')).toHaveLength(1);
  });

  it.each([
    ['interest-rate-tree', 'A tree replaces an infinity of possible futures with a handful you can draw.'],
    ['roth-vs-traditional', 'To compare fairly, assume that the traditional saver invests the yearly tax saving in an ordinary account.'],
    ['optimal-execution', 'Every sensible schedule lies on one curve, called the efficient frontier.'],
    ['holding-period-yield', 'Portfolio reports chain several of them together into a time-weighted return.'],
    ['retirement-income', 'You withdraw enough each year to cover spending beyond your pension or Social Security.'],
  ])('leave words with another meaning alone in %s', (slug, text) => {
    expect(createLinker(slug)(text)).toEqual([text]);
  });

  it.each(['beta-capm', 'bond-valuation', 'yield-curve-bootstrap', 'minimum-variance-hedge', 'quoted-price-yields'])('lead from the %s guide to futures pricing', async (slug) => {
    const guide = (await loadGuides())[slug];
    const segments = [guide.idea, guide.how, guide.example, guide.practice].flatMap(paragraphs).flatMap(createLinker(slug));
    expect(segments).toContainEqual({ text: expect.stringMatching(/futures/), slug: 'forward-futures-pricing' });
  });

  it('reach every page from several others', async () => {
    const guides = await loadGuides();
    const inbound = new Map(slugs.map((s) => [s, new Set<string>()]));
    for (const entry of SIMULATIONS) {
      const link = createLinker(entry.slug);
      const guide = guides[entry.slug];
      const inText = [guide.idea, guide.how, guide.example, guide.practice].flatMap(paragraphs).flatMap(link).flatMap((s) => (typeof s === 'string' ? [] : [s.slug]));
      expect(inText.length, entry.slug).toBeLessThanOrEqual(7);
      for (const slug of [...inText, ...relatedSimulations(entry).map((r) => r.slug), ...SIMULATIONS.filter((s) => s.category === entry.category && s !== entry).map((s) => s.slug)]) {
        expect(inbound.has(slug), `${entry.slug} links to ${slug}`).toBe(true);
        inbound.get(slug)!.add(entry.slug);
      }
    }
    for (const [slug, from] of inbound) expect(from.size, slug).toBeGreaterThanOrEqual(3);
  });
});

describe('dates and structured data', () => {
  it('give every simulation and topic a real lastmod in the sitemap', () => {
    const entries = new Map(sitemap().map((e) => [e.url, e.lastModified]));
    const expected = [...slugs.map((s) => [simulationPath(s), updatedOn(s)]), ...TOPIC_IDS.map((id) => [topicPath(id), PUBLISHED])];
    for (const [path, date] of expected) {
      const modified = new Date(entries.get(`${SITE_URL}${path}`) ?? NaN);
      expect(modified.getTime(), path).toBe(Date.parse(date));
      expect(modified.getTime(), path).toBeGreaterThanOrEqual(Date.parse(PUBLISHED));
      expect(modified.getTime(), path).toBeLessThanOrEqual(Date.now());
    }
  });

  it('claim no ratings, and place each page under its topic', () => {
    const [app, trail] = simulationGraph(SIMULATIONS[0], 'About')['@graph'] as unknown as [Record<string, unknown>, { itemListElement: { item: string }[] }];
    expect(app).not.toHaveProperty('aggregateRating');
    expect(app.name).toBe('Black-Scholes Calculator');
    expect(trail.itemListElement.map((x) => x.item.replace(SITE_URL, ''))).toEqual(['', '/simulations', '/simulations/topics/options', '/simulations/black-scholes']);
  });
});
