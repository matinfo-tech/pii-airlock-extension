/**
 * Copy pii-airlock's labeled evaluation corpora into tests/fixtures/airlock-eval/,
 * so both projects are measured on the same fake data and do not drift apart.
 *
 *   bun scripts/sync-airlock-eval.ts [path to a pii-airlock checkout]   (default ../pii-airlock)
 *
 * The copies are committed (CI has no pii-airlock checkout); SOURCE records the
 * commit they came from. Then run `bun run eval` and adjust thresholds.json.
 */
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const CORPORA = [
  'corpus.jsonl',
  'dev_content.jsonl',
  'dev_content_holdout.jsonl',
  'obfuscated.jsonl',
  'code_snippets.jsonl',
  'shell_commands.jsonl',
];

const repo = resolve(process.argv[2] ?? '../pii-airlock');
const from = join(repo, 'tests/eval');
const to = resolve('tests/fixtures/airlock-eval');
if (!existsSync(from)) {
  console.error(`no ${from}: pass the path of a pii-airlock checkout`);
  process.exit(1);
}

mkdirSync(to, { recursive: true });
for (const name of CORPORA) copyFileSync(join(from, name), join(to, name));
const git = Bun.spawnSync(['git', '-C', repo, 'rev-parse', 'HEAD']);
const commit = git.success ? git.stdout.toString().trim() : 'unknown';
writeFileSync(join(to, 'SOURCE'), `matinfo-tech/pii-airlock tests/eval at ${commit}\n`);
console.log(`copied ${CORPORA.length} corpora from ${commit.slice(0, 12)}`);
