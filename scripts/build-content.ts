// Compiles content/writing/*.mdx into app/lib/content/articles.generated.ts.
//
//   node scripts/build-content.ts            production: drafts excluded
//   node scripts/build-content.ts --drafts   development: drafts included
//   node scripts/build-content.ts --watch    recompile on every change (with --drafts for preview)
//
// npm runs it before `build`, `dev`, and `typecheck` (the pre* scripts in
// package.json). Any invalid file fails the run with one line per problem,
// so a bad article stops the build instead of shipping broken or missing.
//
// SITE_CONTENT_FIXTURES=1 also compiles e2e/fixtures/content/writing, for the
// Playwright suite only (e2e/e2e.env). Production deploys never set it.

import { existsSync, readFileSync, watch, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONTENT_DIR, FIXTURE_DIR, loadArticles, renderModule } from '../app/lib/content/loader.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const output = join(root, 'app/lib/content/articles.generated.ts');
const args = new Set(process.argv.slice(2));
const includeDrafts = args.has('--drafts');
const withFixtures = process.env.SITE_CONTENT_FIXTURES === '1';
const dirs = withFixtures ? [CONTENT_DIR, FIXTURE_DIR] : [CONTENT_DIR];

function compile(): boolean {
  const { articles, errors, skippedDrafts, files } = loadArticles({ root, dirs, includeDrafts });
  if (errors.length > 0) {
    console.error(`\ncontent: ${errors.length} problem${errors.length === 1 ? '' : 's'} in ${dirs.join(' and ')}:\n`);
    for (const error of errors) console.error(`  ${error}`);
    console.error('\nFix the files above; the frontmatter contract is in docs/flywheel-content.md.\n');
    return false;
  }
  const source = renderModule(articles);
  // Rewrite only on change, so `next dev` does not reload for nothing.
  if (!existsSync(output) || readFileSync(output, 'utf8') !== source) writeFileSync(output, source);
  const drafts = includeDrafts ? 'drafts included' : `${skippedDrafts} draft${skippedDrafts === 1 ? '' : 's'} skipped`;
  console.log(`content: ${articles.length} article${articles.length === 1 ? '' : 's'} from ${files} file${files === 1 ? '' : 's'} (${drafts})`);
  if (withFixtures) console.warn('content: SITE_CONTENT_FIXTURES=1 compiled the e2e fixtures; never deploy this build');
  return true;
}

const ok = compile();

if (args.has('--watch')) {
  let timer: NodeJS.Timeout | undefined;
  for (const dir of dirs.map((d) => join(root, d)).filter(existsSync)) {
    watch(dir, () => {
      clearTimeout(timer);
      timer = setTimeout(compile, 100);
    });
  }
  console.log(`content: watching ${dirs.join(', ')}`);
} else if (!ok) {
  process.exit(1);
}
