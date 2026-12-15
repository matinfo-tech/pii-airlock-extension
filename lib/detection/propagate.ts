/**
 * Other mentions of values already found: a name is often detected once and
 * missed elsewhere ("Dupont" after "Jean Dupont", "jean dupont" typed in lower
 * case). Same idea as pii-airlock's `engine.py` `_propagate`, with one change:
 *
 *   - A person's full multi-word name matches in any case.
 *   - Its other words match on their own, but only as written, in Title case or in
 *     capitals: never lower case. pii-airlock matches them in any case; here a name
 *     detected by mistake ("Claude Code") would otherwise replace every "code".
 *   - Its first word, and any other value, match as written only: a span that takes
 *     in the word before a name ("Ask Dupont") must not blank out every "Ask".
 *   - A name spelled all in lower case or all in capitals is read in Title case first.
 *
 * `known` adds (entity, value) pairs from earlier messages (the tab's mapping), so a
 * name replaced yesterday is found again today. Pure, no browser API.
 */
import { compareRank, type Replaced } from './rank';
import type { Detection } from './types';

/** Shorter values are too common to look for elsewhere. */
const MIN_TERM = 3;
/** Particles and titles: never a name part on their own. */
const NAME_STOPWORDS = new Set([
  'de', 'du', 'des', 'la', 'le', 'les', 'van', 'von', 'der', 'den', 'di', 'da', 'del',
  'dos', 'mr', 'mrs', 'ms', 'dr', 'mme', 'mlle', 'm', 'herr', 'frau', 'prof',
]);

type Term = Pick<Detection, 'entityType' | 'score' | 'source'>;

const escapeRe = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const titleCase = (w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();

/** One whole-word pass over `text` for every term, longest first. */
function* matches(text: string, terms: Map<string, Term>, anyCase: boolean) {
  if (terms.size === 0) return;
  const alt = [...terms.keys()].sort((a, b) => b.length - a.length).map(escapeRe).join('|');
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${alt})(?![\\p{L}\\p{N}])`, anyCase ? 'giu' : 'gu');
  for (const m of text.matchAll(re)) {
    const word = m[0];
    // The regex folds case its own way (Turkish İ/ı); fall back to it on a miss.
    const term = anyCase
      ? terms.get(word.toLowerCase())
        ?? [...terms].find(([k]) => new RegExp(`^${escapeRe(k)}$`, 'iu').test(word))?.[1]
      : terms.get(word);
    if (term) yield { start: m.index!, end: m.index! + word.length, word, term };
  }
}

/**
 * New detections for other mentions of `detections` and `known` values in `text`.
 * `replaced` ranks a replaced type above a flagged one (rank.ts), so a known person
 * outranks compromise reading the same word as an organisation.
 */
export function propagate(
  text: string,
  detections: Detection[],
  known: Iterable<readonly [string, string]> = [],
  replaced?: Replaced,
): Detection[] {
  const exact = new Map<string, Term>(); // spelling -> term
  const folded = new Map<string, Term>(); // full names, lower case -> term

  // One spelling, several sources: the best-ranked term names it.
  const put = (map: Map<string, Term>, key: string, term: Term) => {
    const cur = map.get(key);
    if (!cur || compareRank(term, cur, replaced) > 0) map.set(key, term);
  };
  const add = (entityType: string, raw: string, score: number, source: Detection['source']) => {
    const value = raw.trim();
    if (value.length < MIN_TERM) return;
    const term = { entityType, score, source };
    if (entityType !== 'PERSON') {
      put(exact, value, term);
      return;
    }
    const words = value.split(/\s+/);
    if (words.length > 1) put(folded, value.toLowerCase(), term);
    else put(exact, value, term);
    // All lower case or all capitals ("jean dupont" typed in a chat) says nothing
    // about which words are names: read them in Title case.
    const flat = value === value.toLowerCase() || value === value.toUpperCase();
    words.map((w) => (flat ? titleCase(w) : w)).forEach((w, i) => {
      if (w.length < MIN_TERM || !/^\p{Lu}/u.test(w)) return;
      if (NAME_STOPWORDS.has(w.replace(/\.$/, '').toLowerCase())) return;
      for (const s of i === 0 ? [w] : [w, titleCase(w), w.toUpperCase()]) put(exact, s, term);
    });
  };

  for (const d of detections) add(d.entityType, d.value, d.score, d.source);
  for (const [entityType, value] of known) add(entityType, value, 0.85, 'regex');

  const out: Detection[] = [];
  for (const anyCase of [true, false]) {
    for (const { start, end, word, term } of matches(text, anyCase ? folded : exact, anyCase)) {
      // Already explained by a detection ranked at least as high: nothing new. A lower
      // one (compromise's ORG "Dupont" for a known person) is outranked when merged.
      if (detections.some((d) => d.start <= start && end <= d.end && compareRank(d, term, replaced) >= 0)) continue;
      if (out.some((o) => o.start === start && o.end === end)) continue;
      out.push({ ...term, start, end, value: word });
    }
  }
  return out;
}
