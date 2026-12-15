/**
 * Report on pii-airlock's corpora (tests/airlock-eval/score.ts).
 *
 *   bun run eval                 # one line per corpus
 *   bun run eval -v              # also every miss and extra replacement
 *   bun run eval -v dev holdout  # only these corpora
 */
import { CORPORA, format, load, score, type CorpusName } from '../tests/airlock-eval/score';

const args = process.argv.slice(2);
const verbose = args.includes('-v');
const picked = args.filter((a) => a in CORPORA) as CorpusName[];
for (const name of picked.length ? picked : (Object.keys(CORPORA) as CorpusName[])) {
  console.log(format(name, await score(load(name)), verbose));
}
