/**
 * Detection engine — combines Layer 1 (regex) + Layer 2 (NLP),
 * merges overlapping spans, and returns a unified result.
 *
 * Key invariant: if this throws, the caller (intercept.ts) must
 * treat the result as "block" in strict mode — never silent pass-through.
 */

import type { Detection, DetectionResult } from './types';
import { detectRegex } from './regex';
import { detectNlp } from './nlp';
import { detectNerRemote } from './ner-client';
import { detectLanguage } from './lang';
import { propagate } from './propagate';
import { findDisguised } from './disguise';
import { findColumns, settledByColumns } from './tables';
import { compareRank, type Replaced } from './rank';
import { getDecision, mustScrub, tierOf } from '../policy';
import { denyHits, dropAllowed } from '../lists';

// ---------------------------------------------------------------------------
// Overlap deduplication
// ---------------------------------------------------------------------------

/**
 * One detection per group of overlapping spans, covering the whole group, in
 * reading order.
 *
 * Keeping only one of two overlapping spans left the rest of the other in clear:
 * a deny entry inside a name gave "Jean <CLIENT_1>". The type and score are those
 * of the best-ranked span (see rank.ts: a replaced type first, then the score),
 * the longer one on a tie. pii-airlock's `engine.py` `_dedupe_overlaps` has the
 * same rule without `replaced`: it has no flag-only types by default.
 */
export function mergeOverlaps(text: string, detections: Detection[], replaced?: Replaced): Detection[] {
  const merged: Detection[] = [];
  let group: Detection[] = [];
  let groupEnd = 0;
  const flush = () => {
    const best = group.reduce((a, b) => {
      const c = compareRank(b, a, replaced);
      return c > 0 || (c === 0 && b.end - b.start > a.end - a.start) ? b : a;
    });
    const start = group[0]!.start;
    merged.push({ ...best, start, end: groupEnd, value: text.slice(start, groupEnd) });
    group = [];
  };
  for (const d of [...detections].sort((a, b) => a.start - b.start)) {
    if (group.length && d.start >= groupEnd) flush();
    if (!group.length) groupEnd = d.end;
    group.push(d);
    groupEnd = Math.max(groupEnd, d.end);
  }
  if (group.length) flush();
  return merged;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Run the full detection pipeline on `text`.
 * Always returns a result — never throws to the caller.
 * On unexpected error returns a safe "block" result.
 */
export async function analyze(
  text: string,
  options: {
    skipNlp?: boolean;
    skipNer?: boolean;
    /** (entity, value) pairs replaced in earlier messages: found again here. */
    known?: Iterable<readonly [string, string]>;
  } = {},
): Promise<DetectionResult> {
  try {
    const lang = detectLanguage(text);

    // Layer 1: regex (sync) — locale-aware phone patterns require lang
    const regexHits = detectRegex(text, lang);

    // Layers 2 + 3 run concurrently; both fail-open to [].
    // Layer 2: compromise (instant, lexicon-based fallback).
    // Layer 3: transformer NER (heavy, multilingual, catches novel surnames +
    // non-English given names). Higher NER scores win the overlap dedupe.
    const [nlpHits, ner] = await Promise.all([
      options.skipNlp ? Promise.resolve([]) : detectNlp(text, lang),
      options.skipNer
        ? Promise.resolve({ detections: [] as Detection[], timedOut: false })
        : detectNerRemote(text, lang),
    ]);

    const replaced: Replaced = (entityType) => mustScrub({ entityType } as Detection);
    // Personal data disguised to slip past the patterns ("[at]", zero-width spaces,
    // look-alike letters, escapes, base64): the same layers, on a cleaned copy.
    const disguised = await findDisguised(
      text,
      async (clean) => [
        ...denyHits(clean),
        ...detectRegex(clean, lang),
        ...(options.skipNlp ? [] : await detectNlp(clean, lang)),
      ],
      (d) => replaced(d.entityType),
    );
    // A column title types the cells below it ("Petit" under "Nom"), and is itself no
    // name: the taggers' guesses there give way to what the table says.
    const columns = findColumns(text);
    const guessed = [...nlpHits, ...ner.detections].filter(
      (d) => !settledByColumns(columns, text, d.start, d.end),
    );
    const cells: Detection[] = columns.names.map(([start, end]) => ({
      entityType: 'PERSON', start, end, score: 0.9, value: text.slice(start, end), source: 'regex',
    }));
    const found = dropAllowed(
      mergeOverlaps(text, [...denyHits(text), ...regexHits, ...guessed, ...cells, ...disguised], replaced),
    );
    // Other mentions of what was found, and of values replaced in earlier messages.
    const more = propagate(text, found, options.known, replaced);
    const all = more.length ? dropAllowed(mergeOverlaps(text, [...found, ...more], replaced)) : found;
    const topTier = all.length > 0
      ? (all.map((d) => tierOf(d.entityType)).sort((a, b) =>
          tierRank(a) - tierRank(b),
        )[0] ?? null)
      : null;

    const decision = getDecision(all);

    return { detections: all, topTier, decision, ...(ner.timedOut ? { nerTimedOut: true } : {}) };
  } catch (err) {
    console.error('[pii-airlock] detection engine error:', err);
    // Fail-closed: treat as block so PII is never silently passed through
    return {
      detections: [],
      topTier: 'high',
      decision: 'block',
      error: true,
    };
  }
}

function tierRank(tier: 'high' | 'medium' | 'low' | null): number {
  if (tier === 'high') return 0;
  if (tier === 'medium') return 1;
  if (tier === 'low') return 2;
  return 3;
}
