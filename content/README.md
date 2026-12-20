# Content

`writing/<slug>.mdx` holds the site's Markdown articles, published by Flywheel or written by hand.
The frontmatter contract, the body rules, and the commands are in [docs/flywheel-content.md](../docs/flywheel-content.md).
The build validates every file and fails with the file and line of each problem; drafts (`draft: true`) render only under `npm run dev`.
