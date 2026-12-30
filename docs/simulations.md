# Finance simulations

`/simulations` is a catalog of 100 interactive finance models, each with its own page at `/simulations/<slug>`.
This document explains how they are built, how to add one, and what has to be updated every year.

## Structure

| Path | What it holds |
|---|---|
| `app/lib/simulations/catalog.ts` | Titles, summaries, categories, search keywords, and role tracks. No formulas, so it is cheap to import. |
| `app/lib/simulations/seo.ts` | The search title, page heading, and description of each simulation, worded the way people search. |
| `app/lib/simulations/topics.ts` | The text of the topic pages at `/simulations/topics/<slug>`. |
| `app/lib/simulations/cross-links.ts` | Phrases that link one guide to another simulation. |
| `app/lib/simulations/defs/*.ts` | The models: typed inputs, a pure `compute`, presets, formulas, insights, assumptions, and sources. Each file is one code-split chunk. |
| `app/lib/simulations/math/*.ts` | Distributions, linear algebra, time value of money, and option pricing. |
| `app/lib/simulations/guides/*.ts` | The written guide on each page: the idea, how it works, a worked example, where it is used, and common mistakes. Rendered on the server only, so the text is never in the client bundle. |
| `app/lib/simulations/fields.ts` | Input types, and the only parser for form text, share links, API parameters, and MCP arguments. |
| `app/lib/simulations/analysis.ts` | Sensitivity, input ranking, and goal seek. They work on any model because they only call `compute`. |
| `app/lib/simulations/api.ts` | Listing, describing, and running a simulation for the JSON API, MCP, and WebMCP. |
| `app/simulations/` | The pages, the runner, and the chart kit. |

One definition drives every surface, so the page, the API, and the tests cannot disagree on an answer.

## Adding a simulation

1. Add a `define({ ... })` entry to the right file in `defs/`.
   Percent inputs are entered as `5` and divided by 100 in `compute`; results with a `pct` format are decimals.
2. Add its row to `catalog.ts`, and raise the count in `tests/unit/simulations-catalog.test.ts`.
   Add its search title and description to `seo.ts`, its question to its topic in `topics.ts`, and any phrase that should link to it to `cross-links.ts`.
3. Write its guide in the matching file in `guides/`.
   Never type a figure from the model into the worked example: use a token, as described below.
4. Add an accuracy test to `tests/unit/simulations-accuracy.test.ts` with an expected value from outside this codebase: a published example, a reference library, or an identity that must hold.
5. Run `npm test`.
   Every simulation is run on its defaults, its presets, and random inputs, and must give either a clean result or an `InputError` that says what to change.

Guide text takes its figures from the model's default run, so the text and the simulation cannot disagree:

- `{call}` is the result metric with the id `call`, and `{abs.loss}` is a metric without its minus sign.
- `{in.sigma}` is the default of the input `sigma`. For a table input it is the number of rows.
- Units come out as words ("7.89 years", "1.36 times"), so the sentence must not repeat them.
- A token that names nothing fails the tests and the build.
- Words around a figure can still go stale. After changing a default or a formula, reread the worked example.

Rules for `compute`:

- It is pure and deterministic. Random draws take a `seed` input.
- It returns `null` for an undefined result, never `NaN`. It throws `InputError` for inputs that make no sense together.
- Test a perpetuity with `converges(k, g)`, never `k > g`: rates that are equal up to rounding would give a huge meaningless value.
- Call `requireVariation` on a pasted series before dividing by its variance.
- Return `null` for a ratio whose denominator is not above zero, such as debt to a negative EBITDA.
- On a line chart, set `zones` for profit and loss around zero, and `band` to fill a percentile range.
- Compare two computed amounts with `above`, `atLeast`, `minus`, or `near` from `defs/shared.ts` when a tie decides a verdict, a count, or a choice: 1.1 + 2.2 is more than 3.3 in floating point.
- Set `heavy: true` for Monte Carlo models, so the analysis panel waits for a click.

## Data and privacy

No market data is fetched or redistributed.
Models that need return series use a synthetic sample with a fixed seed, labeled as synthetic on the page, or a CSV the visitor pastes.
Pasted data is parsed in the browser. It is never uploaded and never put in a share link.
It may hold at most 8 series, or 6 for the efficient frontier; more is an error, not a silent cut.

Numbers are written with a point for decimals.
Commas are accepted only between thousands, Western (1,250,000) or Indian (12,50,000), in the form, share links, the API, and pasted data.

## Dated rules to review

| What | Where | When |
|---|---|---|
| US tax brackets, standard deduction, capital gains bands | `app/lib/simulations/us-tax.ts` | October or November, after the IRS revenue procedure |
| 401(k), catch-up, section 415(c), section 401(a)(17) compensation, and IRA limits | `app/lib/simulations/us-tax.ts` | November, after the IRS notice |
| Social Security wage base | `app/lib/simulations/us-tax.ts` | October, after the SSA announcement |
| India: TDS rates and limits | `defs/regional.ts` | After the Union Budget in February |
| India: SSY interest rate | `defs/regional.ts` | Every quarter |
| India: EPF interest rate and wage ceiling | `defs/regional.ts` | When EPFO notifies a change |
| US merger review thresholds | `defs/corporate.ts` | When the DOJ and FTC revise the guidelines |
| Rules quoted in the written guides | `guides/*.ts`, mostly `guides/regional.ts` | With every change above: only model figures update themselves |

## API

- `GET /api/simulations?q=<keywords>&category=<id>` lists simulations.
- `GET /api/simulations/<slug>?describe` returns the inputs, units, formulas, and assumptions.
- `GET /api/simulations/<slug>?<input>=<value>` runs it. Anything left out uses its default.

The server caps the inputs named `paths` at 1,000 and `steps` at 260 per request, to stay far inside the Worker's CPU limit.
Delta hedging's `rebalances` (at most 500) is deliberately not capped, because a full run stays far below the Worker's 5 s CPU limit.

## Search engines and AI assistants

- The title before the colon in `seo.ts` is also the page's `<h1>`. Descriptions stay under 160 characters and share no ending, because search engines rewrite or ignore boilerplate.
- When a model, a figure, or a guide changes in a way a reader would notice, add the slug and date to `UPDATED` in `catalog.ts`. It sets the visible date, `dateModified`, and the sitemap's `lastmod`. Never use the build date.
- Do not add ratings or reviews to the structured data unless they are real and shown on the page.
- Topic pages exist to help a reader choose. Do not add pages that differ only in a keyword: search engines treat them as scaled content abuse.

## Embedding and citing

`/embed/simulations/<slug>` is the simulation alone, for an `<iframe>` on another site.
Visitors get the code, and APA and BibTeX citations, from the panel at the bottom of each full page (`app/simulations/components/ShareTools.tsx`).

- `?theme=light` or `?theme=dark` (the default) sets the theme. It is read from the URL and never stored.
- Inputs work as in a share link: `/embed/simulations/black-scholes?sigma=40&theme=light`.
- Copied links and CSV files made in an embed point at the full page, with the same inputs.
- The page is `noindex, follow` with the full page as its canonical URL, and is not in the sitemap or the Markdown routes.
- The copied code must never contain an `<a>` link: Google treats links in distributed widget code as link spam. The credit link is inside the frame.
- Never send `X-Frame-Options` or a `frame-ancestors` policy for `/embed/`. Only `/oauth/authorize` and `/claim` forbid framing.
- Browsers block the clipboard in most frames, so "Copy link" also shows the link, selected.
