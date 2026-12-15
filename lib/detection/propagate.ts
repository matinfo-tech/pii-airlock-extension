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
 *   - Inside a path, its other words also match in lower case, as a whole segment
 *     between slashes: the username in `/home/dupont/`, never `code` in `/src/code.ts`
 *     unless a slash closes it.
 *
 * `known` adds (entity, value) pairs from earlier messages (the tab's mapping), so a
 * name replaced yesterday is found again today. Pure, no browser API.
 */
import { compareRank, type Replaced } from './rank';
import type { Detection } from './types';

/** Shorter values are too common to look for elsewhere. */
const MIN_TERM = 3;
/** Before and after a path segment: `/home/dupont/`, `C:\\Users\\dupont`, `~/dupont.` ending a sentence. */
const SEGMENT_BEFORE = /[/\\]/;
const SEGMENT_AFTER = /[/\\]|[\s"'`:;,)\]]|\.(?=\s|$)|$/y;
/** A name's possessive is no part of it: "Dupont's" is "Dupont". */
const POSSESSIVE = /['’]s$/u;

/** Particles and titles: never a name part on their own. */
const NAME_STOPWORDS = new Set([
  'de', 'du', 'des', 'la', 'le', 'les', 'van', 'von', 'der', 'den', 'di', 'da', 'del',
  'dos', 'mr', 'mrs', 'ms', 'dr', 'mme', 'mlle', 'm', 'herr', 'frau', 'prof',
]);

type Term = Pick<Detection, 'entityType' | 'score' | 'source'>;

const escapeRe = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const titleCase = (w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();

interface Trie extends Map<string, Trie> {
  end?: boolean;
}

/**
 * One regex alternative for many terms, shaped as a trie: a plain `a|b|c` of 20,000
 * values makes the engine try each at every position. A longer term is tried first,
 * the shorter one on backtrack, as the longest-first alternation did.
 */
function trieSource(terms: Iterable<string>): string {
  const root: Trie = new Map();
  for (const term of terms) {
    let node = root;
    for (const ch of term) {
      let next = node.get(ch);
      if (!next) node.set(ch, (next = new Map()));
      node = next;
    }
    node.end = true;
  }
  // A run of single children is a loop, not a call per character: a long value (a key
  // block) must not exhaust the stack. Calls nest only where terms branch.
  const build = (from: Trie): string => {
    let out = '';
    let node = from;
    while (node.size === 1 && !node.end) {
      const [ch, child] = node.entries().next().value!;
      out += escapeRe(ch);
      node = child;
    }
    if (node.size === 0) return out;
    const group = `(?:${[...node].map(([ch, child]) => escapeRe(ch) + build(child)).join('|')})`;
    return out + (node.end ? `${group}?` : group);
  };
  return build(root);
}

/** One whole-word pass over `text` for every term, longest first. */
function* matches(text: string, terms: Map<string, Term>, anyCase: boolean) {
  if (terms.size === 0) return;
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${trieSource(terms.keys())})(?![\\p{L}\\p{N}])`, anyCase ? 'giu' : 'gu');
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
  const segments = new Map<string, Term>(); // name parts, lower case -> term, in paths only

  // One spelling, several sources: the best-ranked term names it.
  const put = (map: Map<string, Term>, key: string, term: Term) => {
    const cur = map.get(key);
    if (!cur || compareRank(term, cur, replaced) > 0) map.set(key, term);
  };
  const add = (entityType: string, raw: string, score: number, source: Detection['source']) => {
    let value = raw.trim();
    if (entityType === 'PERSON') value = value.replace(POSSESSIVE, '');
    if (value.length < MIN_TERM) return;
    const term = { entityType, score, source };
    if (entityType !== 'PERSON') {
      put(exact, value, term);
      return;
    }
    const words = value.split(/\s+/);
    if (words.length > 1) {
      put(folded, value.toLowerCase(), term);
      // The regex's own case folding keeps the dotless ı from I: IŞIK for Işık.
      put(exact, value.toUpperCase(), term);
    } else put(exact, value, term);
    // All lower case or all capitals ("jean dupont" typed in a chat) says nothing
    // about which words are names: read them in Title case.
    const flat = value === value.toLowerCase() || value === value.toUpperCase();
    words.map((w) => (flat ? titleCase(w) : w)).forEach((w, i) => {
      if (w.length < MIN_TERM || !/^\p{Lu}/u.test(w)) return;
      if (NAME_STOPWORDS.has(w.replace(/\.$/, '').toLowerCase())) return;
      for (const s of i === 0 ? [w] : [w, titleCase(w), w.toUpperCase()]) put(exact, s, term);
      if (i > 0) put(segments, w.toLowerCase(), term);
    });
  };

  for (const d of detections) add(d.entityType, d.value, d.score, d.source);
  for (const [entityType, value] of known) add(entityType, value, 0.85, 'regex');

  const covering = coverIndex(detections);
  const out: Detection[] = [];
  const seen = new Set<string>();
  const passes = [
    { terms: folded, anyCase: true, inPath: false },
    { terms: exact, anyCase: false, inPath: false },
    { terms: segments, anyCase: true, inPath: true },
  ];
  for (const { terms, anyCase, inPath } of passes) {
    for (const { start, end, word, term } of matches(text, terms, anyCase)) {
      if (inPath && !wholeSegment(text, start, end)) continue;
      // Already explained by a detection ranked at least as high: nothing new. A lower
      // one (compromise's ORG "Dupont" for a known person) is outranked when merged.
      if (covering(start, end).some((d) => compareRank(d, term, replaced) >= 0)) continue;
      if (seen.has(`${start}:${end}`)) continue;
      seen.add(`${start}:${end}`);
      out.push({ ...term, start, end, value: word });
    }
  }
  return out;
}

/**
 * The detections that contain a span, without a scan of all of them per match: sorted
 * by start, with the largest end so far, so the walk back from the last start at or
 * before the span stops as soon as nothing earlier reaches its end. On the disjoint
 * detections the engine passes, that is one step.
 */
function coverIndex(detections: Detection[]): (start: number, end: number) => Detection[] {
  const sorted = [...detections].sort((a, b) => a.start - b.start);
  const reach: number[] = [];
  sorted.forEach((d, i) => reach.push(Math.max(d.end, i ? reach[i - 1]! : 0)));
  return (start, end) => {
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid]!.start <= start) lo = mid + 1;
      else hi = mid;
    }
    const found: Detection[] = [];
    for (let i = lo - 1; i >= 0 && reach[i]! >= end; i--) {
      if (sorted[i]!.end >= end) found.push(sorted[i]!);
    }
    return found;
  };
}

/** Whether text[start:end] is a whole path segment: a slash before, a slash or the path's end after. */
function wholeSegment(text: string, start: number, end: number): boolean {
  if (!SEGMENT_BEFORE.test(text[start - 1] ?? '')) return false;
  SEGMENT_AFTER.lastIndex = end;
  return SEGMENT_AFTER.test(text);
}
