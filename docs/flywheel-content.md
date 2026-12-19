# Flywheel content pipeline

This site is the canonical home of everything Flywheel publishes (POSSE: publish on your own site, syndicate elsewhere).
Flywheel publishes an article by committing `content/writing/<slug>.mdx` (Flywheel decision D5); the build turns that file into a page, a share card, feed entries, and sitemap and agent entries.
This document is the contract for that file, the one-time setup for comments, the newsletter, and webmentions, and the reasoning behind each frontend decision.

## The content contract

An article is one file, `content/writing/<slug>.mdx`, with YAML frontmatter and a Markdown body.

```markdown
---
title: "FRTB Backtesting, Explained for Engineers"
slug: frtb-backtesting
summary: "What the PLA and backtesting tests measure and why desks fail them."
published: 2026-12-19
pillar: finance
tags: [FRTB, Market Risk]
finance: true
draft: false
---

The body starts here. Sections start at `##`.
```

| Field | Required | Rule |
| --- | --- | --- |
| `title` | yes | Text, at most 200 characters. |
| `slug` | yes | Kebab-case (`a-z`, `0-9`, single hyphens) and equal to the file name. |
| `summary` | yes | Text, at most 280 characters; the page description, feed summary, and card subtitle. |
| `published` | yes | `YYYY-MM-DD` (midnight UTC) or an ISO 8601 datetime with an offset, such as `2026-12-19T09:30:00-05:00`. |
| `updated` | no | Same format, not earlier than `published` (a bare date only needs to be on or after the publication day); becomes `dateModified`, `article:modified_time`, the feed's `date_modified`, and the sitemap `lastmod`, and is shown on the page when its day differs from the publication day. With a datetime `published`, a bare date on the publication day keeps the publication time, and a bare date on a later day means local midnight in the publication's offset. |
| `pillar` | yes | One of `open_source`, `cryozen`, `finance`, `ai_engineering`, `journey`, `learning`. |
| `tags` | yes | A list (it may be empty) of distinct strings. |
| `finance` | yes | `true` or `false`. `true` appends "Not investment advice. Views are my own and not those of my employer." to the page and both feeds. |
| `cover` | no | A site path to an image in `public/`, such as `/images/writing/frtb.png`; the file must exist. |
| `cover_alt` | with `cover` | The cover's alt text; required when `cover` is set and refused without it. |
| `canonical` | no | An absolute https URL; defaults to `https://www.shreejitverma.com/writing/<slug>`. Set it only for a piece first published elsewhere. |
| `draft` | yes | `true` or `false`. Drafts are validated in every build but rendered only by `npm run dev`. |

Any other key is an error, so a typo such as `sumary` fails instead of being dropped.
YAML is parsed as YAML 1.2: an unquoted date stays a string and `yes`/`no` are not booleans.

The body is CommonMark plus GFM tables, parsed as Markdown rather than evaluated as MDX.
The build rejects, with the file and line:

- raw HTML and JSX (`<div>`, `<Chart />`, `<Chart data={[1, 2]} />`), MDX comments (`{/* note */}`), and MDX `import`/`export` lines;
- `#` level-1 headings (the title is the page's only `h1`);
- links or images with a scheme other than `http`, `https`, or `mailto`, and protocol-relative URLs;
- images without alt text, site images (`/images/...`) that do not exist in `public/` or are not readable images, malformed `%` escapes in image paths, and relative image paths;
- an empty body.

Other GFM syntax (strikethrough, task lists, footnotes, bare-URL autolinks) is not enabled and renders as literal text.
Changing that means changing `app/lib/content/markdown.ts` and Flywheel's renderers together.

A bad file fails the build with every problem listed at once:

```text
content: 2 problems in content/writing:

  content/writing/frtb-backtesting.mdx: summary must be at most 280 characters
  content/writing/frtb-backtesting.mdx:23: every image needs alt text: ![what the image shows](/path.png)
```

### Commands

```bash
npm run content          # compile content/writing into app/lib/content/articles.generated.ts (drafts excluded)
npm run content:watch    # recompile on every change, drafts included; run beside `npm run dev`
npm run dev              # compiles with drafts first (predev), then starts Next.js
npm run build            # compiles without drafts first (prebuild); a content error fails the build
npm test                 # unit tests (Vitest): frontmatter, Markdown rules, loader, feeds, integrations
```

`npm run typecheck` compiles the content first too, because the app imports the generated module.
The generated file is git-ignored; never edit it.

## What a published article gets

- A page at `/writing/<slug>`, prerendered, in the same layout as the hand-written articles.
- A 1200x630 share card at `/writing/<slug>/opengraph-image`, prerendered.
- `Article` JSON-LD, a canonical link, Open Graph `article` tags, and a Twitter `summary_large_image` card.
- Entries in `/writing`, the home page (newest three), `sitemap.xml`, `/feed.xml` (RSS 2.0), `/feed.json` (JSON Feed 1.1), `llms.txt`, the search API, and the MCP tools.
- A Markdown twin at `/writing/<slug>.md` for agents.
- microformats2 `h-entry` markup, the newsletter call to action, and giscus comments, when configured.

## Frontend architecture decisions

Each decision states what was chosen, why, what was rejected, and the failure it prevents.

### 1. Compile Markdown at build time into a generated module

- Decision: `scripts/build-content.ts` (run by npm before `dev`, `build`, and `typecheck`) validates every file, renders each body to HTML, and writes plain data to `app/lib/content/articles.generated.ts`, which app code imports like any module.
- Rationale: the site runs on Cloudflare Workers, where there is no project filesystem at request time.
  Several request-time surfaces (the ISR home page, `llms.txt`, the search API, the MCP server, the sitemap) list articles, so the article index must be bundled data, not files read on demand.
  Compiling once also means a request never pays for Markdown parsing.
- Rejected: reading `content/` with `fs` in server components (works under `next start`, fails on the Worker for every request-time route that lists articles); runtime MDX (`next-mdx-remote` and similar), which ships a compiler and evaluates code per request; `@next/mdx`, which compiles each file as a module but gives no single typed index of frontmatter for the feeds and the sitemap, and treats the body as executable MDX.
- Failure prevented: an article that renders in local development but 500s, or silently disappears from `llms.txt` and the search API, in production.

### 2. Markdown, not executable MDX

- Decision: the `.mdx` extension is Flywheel's contract, but the body is parsed as CommonMark plus GFM tables, and raw HTML or JSX fails the build.
- Rationale: a body that can contain JSX or HTML can contain a script, a style that breaks the layout, or markup that the feeds and Flywheel's other renderers cannot reproduce.
  Plain Markdown renders the same on the site, in feed readers, and on every syndication target.
- Rejected: full MDX evaluation (code execution from content, and a body no other platform can render); passing raw HTML through (`allowDangerousHtml`), which turns every article into an injection surface.
- Failure prevented: an AI-assisted or pasted draft injecting markup or script into the canonical page and every feed.

### 3. Invalid content fails the build

- Decision: every problem in every file, drafts included, is reported with its path and line, and the build exits non-zero.
- Rationale: Flywheel opens a pull request by default, so CI (`npm run typecheck` compiles the content) rejects a bad article before it can merge.
- Rejected: skipping invalid files with a warning, which publishes a site that is silently missing an article the owner approved.
- Failure prevented: a broken or missing article discovered by a reader instead of by CI.

### 4. Static generation for every article route

- Decision: `app/writing/[slug]/page.tsx` and its `opengraph-image.tsx` export `generateStaticParams` and `dynamicParams = false`.
  Hand-written articles stay static siblings (`app/writing/<slug>/page.tsx`), which Next.js matches before the dynamic segment, and the compiler refuses an MDX slug that collides with one.
- Rationale: every article and card is produced at build time, an unknown slug is a 404 rather than a request-time render, and the share card can read the profile photo from disk, which the Worker cannot do.
- Rejected: on-demand rendering with caching (first visitor pays the render, and the card route would fail on the Worker); moving the hand-written articles into MDX (they use JSX the contract does not allow, and rewriting them is out of scope).
- Failure prevented: a share card that 500s on the Worker, and an MDX file silently shadowed by a hand-written page with the same slug.

### 5. One article index for both kinds

- Decision: `app/lib/writing.ts` merges the hand-written list and the compiled MDX list into `ARTICLES`, newest first by instant (a bare date is midnight UTC).
- Rationale: the index page, the home page, the sitemap, the feeds, `llms.txt`, and the agent tools already read one list; extending it keeps them consistent by construction.
- Rejected: separate lists per kind, which every consumer would have to remember to merge.
- Failure prevented: an article present in the feed but missing from the sitemap or the search API.

### 6. Server components by default; comments are the only client component

- Decision: the article layout, newsletter call to action, disclaimer, and feeds are server components with no client JavaScript.
  `app/components/Comments.tsx` is the only client component, because it must observe the viewport, inject a third-party script, and react to the theme toggle.
- Rationale: an article page should cost readers no JavaScript beyond what the site already ships; the boundary sits exactly where browser APIs are needed.
- Rejected: a client-side article layout (hydration cost for static text); rendering the giscus iframe from the server (its theme and lazy loading depend on browser state).
- Failure prevented: article text that crawlers and no-JavaScript readers cannot see, and a heavier page for every reader.

### 7. giscus loads lazily and only when configured

- Decision: the section renders only when all four `GISCUS_*` variables are set, and the giscus script is injected only when the comments container comes within 600px of the viewport.
- Rationale: most readers never reach the comments, so they should never download the widget; and a half-configured widget is worse than none.
- Rejected: loading giscus on page load (third-party script competing with the article for bandwidth); `@giscus/react` (a dependency for the same script injection, without control over when it loads).
- Failure prevented: slower article pages, and a visible "giscus is not installed" error box on production pages.

### 8. Theme sync without a hydration mismatch

- Decision: `Comments` renders the same static markup on the server and on the client's first render; the theme is read only inside effects.
  The script starts with the theme resolved at injection time, later toggles are sent with giscus's `postMessage` `setConfig` API, and the first message from the iframe triggers one resend, covering a toggle made while the iframe was loading.
- Rationale: `next-themes` only knows the reader's theme in the browser; anything rendered from it during hydration differs from the server HTML.
- Rejected: rendering `data-theme` during render (hydration mismatch warning, and the wrong theme for readers whose stored choice differs from the default); reloading the iframe on toggle (loses the reader's scroll position and any comment they were typing).
- Failure prevented: React hydration errors, and a dark widget on a light page (or the reverse) after a toggle.

### 9. Integration settings are build-time constants, validated by the build

- Decision: `GISCUS_*`, `NEWSLETTER_URL`, and `WEBMENTION_ENDPOINT` are read in `next.config.ts`, validated (`app/lib/integrations.ts`), and inlined through its `env` key.
- Rationale: the article pages are prerendered at build, but the home page is ISR and re-renders on the Worker; inlining guarantees both see the same values.
  The values are public anyway (they appear in the page), so inlining exposes nothing.
- Rejected: `NEXT_PUBLIC_*` variables read in client code (moves configuration into the client bundle for no benefit, and server-rendered pages would still need their own copy); reading the Worker's runtime variables (prerendered pages and request-time pages could disagree).
- Failure prevented: a half-configured integration shipping silently, and pages that disagree about whether comments or the newsletter exist.

### 10. Feeds are static, deterministic, and self-contained

- Decision: `/feed.xml` (RSS 2.0 with `content:encoded`) and `/feed.json` (JSON Feed 1.1) are force-static routes built from `ARTICLES` by pure functions in `app/lib/content/feed.ts`.
  Every relative URL in the content becomes absolute (an in-page `#fragment` link points at the article's page), `]]>` inside content is split across CDATA sections, `lastBuildDate` is the newest publication or revision (never the build time), and finance pieces get the disclaimer appended.
- Rationale: feed readers resolve relative URLs inconsistently, and a feed that changes on every deploy makes readers re-download it for nothing.
- Rejected: Atom, which the site served at `/feed.xml` before; RSS 2.0 is the format Flywheel's syndication targets and most importers expect, and the URL is unchanged, so existing subscribers keep working.
- Failure prevented: broken images and links in feed readers, a malformed feed from one unlucky string, and a syndicated finance piece without its disclaimer.
- Limitation: hand-written TSX articles appear in the feeds with their summary and a link, because Next.js does not allow rendering React components to an HTML string inside the app; moving one to `content/writing` gives it a full-content entry.

### 11. Discovery links live in the root layout

- Decision: the RSS and JSON Feed autodiscovery links, `rel="me"` links, and the optional `rel="webmention"` link are written directly into `<head>` in `app/layout.tsx`.
- Rationale: Next.js replaces a parent's `metadata.alternates` wholesale when a page sets its own canonical, which every page here does.
- Rejected: `metadata.alternates.types` (dropped by every page that sets `alternates`).
- Failure prevented: feed autodiscovery silently missing from every page that has a canonical link.

### 12. Per-article SEO and share cards

- Decision: `generateMetadata` sets the canonical (from `canonical`), Open Graph `article` tags (published and modified time, tags, section), and a Twitter large-image card pointing at the article's own generated card; the layout emits `Article` JSON-LD (`TechArticle` for the hand-written engineering pieces) with the same canonical URL.
- Rationale: a share on LinkedIn, X, or Slack should preview the article, not the resume, and search engines should see one consistent canonical URL across `<link>`, `og:url`, JSON-LD, and the feeds.
- Rejected: using the cover image as the share card (inconsistent sizes and no title on the card); one site-wide card (every share looks identical).
- Failure prevented: link previews that show the home page card, and conflicting canonical signals that split ranking.

### 13. IndieWeb basics

- Decision: `rel="me"` links to GitHub, LinkedIn, Google Scholar, and X in `<head>` (and on the footer and author links); `h-entry` microformats on articles (`p-name`, `p-summary`, `p-author h-card`, `u-url`, `dt-published`, `dt-updated`, `e-content`); a `rel="webmention"` link when `WEBMENTION_ENDPOINT` is set.
- Rationale: these let webmention.io receive replies and mentions from other sites and let IndieAuth verify the domain through the GitHub profile, feeding Flywheel's unified inbox.
- Rejected: a self-hosted webmention receiver (state and spam handling the static site does not need).
- Failure prevented: mentions of an article on other sites never reaching the owner.

### 14. Accessibility is enforced at build and in tests

- Decision: alt text is mandatory, the title is the only `h1`, tables are wrapped in a focusable, labelled scroll region, and code blocks are focusable so keyboard users can scroll them.
  The end-to-end suite runs axe on every article in both themes.
- Rationale: an article is written once and read for years; a missing alt text or a keyboard trap is cheaper to stop at the build than to find later.
- Rejected: relying on review alone.
- Failure prevented: an article that fails WCAG 2 AA, or a table that widens the page on a phone.

## Owner setup (one time)

Every integration is off until its variables are set, and the site builds without any of them.
The variables are read when the site is built, so after setting them, redeploy (push to `main` or run the Deploy workflow).
They are GitHub Actions repository variables, not secrets: Settings, Secrets and variables, Actions, Variables tab.
`.github/workflows/deploy.yml` passes them to the build.

### Comments (giscus)

1. Use a public repository for the discussions; this site's repository (`shreejitverma/shreejitverma`) works.
2. In that repository, open Settings, General, Features, and enable Discussions.
3. In the Discussions tab, create a category named `Comments` with the Announcement format, so only maintainers and giscus can open new discussions.
4. Install the giscus GitHub app on that repository: <https://github.com/apps/giscus>.
5. Open <https://giscus.app>, enter the repository, choose "Discussion title contains page pathname" and the `Comments` category, and copy `data-repo-id` and `data-category-id` from the generated snippet.
6. Set the variables `GISCUS_REPO` (for example `shreejitverma/shreejitverma`), `GISCUS_REPO_ID`, `GISCUS_CATEGORY` (`Comments`), and `GISCUS_CATEGORY_ID`, then redeploy.

Setting only some of the four fails the build with a message naming the missing ones.

### Newsletter (Ghost, decision D6)

1. In Ghost Admin, enable member signups (Settings, Membership).
2. Set `NEWSLETTER_URL` to the signup URL, for example `https://<your-ghost-site>/#/portal/signup`, then redeploy.

The call to action appears under every article and as a link on `/writing`; it is hidden while the variable is unset.

### Webmentions (webmention.io)

1. Sign in at <https://webmention.io> with `www.shreejitverma.com`.
   It authenticates through the `rel="me"` link to GitHub, so the GitHub profile's website field must point at `https://www.shreejitverma.com`.
2. Set `WEBMENTION_ENDPOINT` to the endpoint it shows, `https://webmention.io/www.shreejitverma.com/webmention`, then redeploy.

### Local preview with integrations

Put the same variables in a git-ignored `.env.local` to preview them under `npm run dev` or `npm run build`.

## Testing

- Unit tests (`npm test`, files in `tests/unit/`): the frontmatter schema, Markdown rules and rendering, the loader (ordering, drafts, slug collisions, error lines), both feed builders, and integration settings.
- End-to-end (`npm run test:e2e`): `e2e/writing.spec.ts` covers the index, the MDX article (layout, JSON-LD, social cards, share card size, h-entry, newsletter, axe), drafts, feed content, `rel="me"`, webmention, and the giscus lazy load and theme sync against a stubbed giscus; `e2e/crawl.spec.ts` validates both feeds and the sitemap dates.
- The suite builds with `e2e/e2e.env`, which compiles the fixture articles in `e2e/fixtures/content/writing/` (one published, one draft) and sets placeholder integration values.
  Production builds never read that file, so the fixtures never go live.
