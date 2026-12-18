/**
 * Copy the logo masters from pii-airlock (design/logo.png and design/logo-orange.png, 1024 px)
 * into assets/, so both projects show the same shield. Then run `bun run icons`.
 *
 *   bun scripts/sync-logo.ts [path to a pii-airlock checkout]   (default ../pii-airlock)
 *
 * The copies are committed; SOURCE records the commit they came from.
 */
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const FILES = ['logo.png', 'logo-orange.png'];

const repo = resolve(process.argv[2] ?? '../pii-airlock');
const from = join(repo, 'design');
const to = resolve('assets');
if (!existsSync(join(from, FILES[0]))) {
  console.error(`no ${join(from, FILES[0])}: pass the path of a pii-airlock checkout`);
  process.exit(1);
}

mkdirSync(to, { recursive: true });
for (const name of FILES) copyFileSync(join(from, name), join(to, name));
const git = Bun.spawnSync(['git', '-C', repo, 'rev-parse', 'HEAD']);
const commit = git.success ? git.stdout.toString().trim() : 'unknown';
writeFileSync(join(to, 'SOURCE'), `matinfo-tech/pii-airlock design/ at ${commit}\n`);
console.log(`copied ${FILES.length} logo masters from ${commit.slice(0, 12)}`);
