/**
 * Scores the extension on pii-airlock's labeled corpora (tests/fixtures/airlock-eval,
 * copied by scripts/sync-airlock-eval.ts). Same measures as pii-airlock's
 * `run_eval.py` for developer content, on what the extension would REPLACE with its
 * default policy (names model off: it is optional):
 *
 *   hidden   labeled values fully covered by replaced spans (of any type): no leak
 *   clean    texts without a value to replace where nothing is replaced
 *   extra    replaced spans that hit no labeled value, per 1,000 words
 *   intact   `keep` tokens (paths, flags, identifiers) that no replacement touches
 *
 * Places and organisations are only flagged by the extension, never replaced: their
 * labels are left out of `hidden` and a replacement on one is not `extra`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { analyze } from '../../lib/detection/engine';
import { mustScrub } from '../../lib/policy';

export const DIR = join(import.meta.dir, '../fixtures/airlock-eval');

export const CORPORA = {
  corpus: 'corpus.jsonl',
  dev: 'dev_content.jsonl',
  holdout: 'dev_content_holdout.jsonl',
  obfuscated: 'obfuscated.jsonl',
  code: 'code_snippets.jsonl',
  shell: 'shell_commands.jsonl',
} as const;
export type CorpusName = keyof typeof CORPORA;

interface Case {
  id: string;
  text: string;
  pii: Array<[string, string]>;
  keep?: string[];
}

/** pii-airlock's type names → the extension's. */
const TYPE = (t: string) => ({ SECRET: 'SECRET_KEY', ORGANIZATION: 'ORG' })[t] ?? t;
/** Flagged, never replaced, by design (policy.ts NOTIFY_ONLY). */
const FLAG_ONLY = new Set(['LOCATION', 'ORG']);

export interface Report {
  cases: number;
  gold: number;
  hidden: number;
  cleanCases: number;
  clean: number;
  words: number;
  extra: number;
  keep: number;
  intact: number;
  /** Labeled values left in clear, by type: "TYPE  id  value". */
  misses: string[];
  /** Replacements that hit no labeled value: "id  value". */
  extras: string[];
  missesByType: Record<string, number>;
}

export const rates = (r: Report) => ({
  hidden: r.gold ? r.hidden / r.gold : 1,
  clean: r.cleanCases ? r.clean / r.cleanCases : 1,
  extraPer1k: r.words ? (r.extra / r.words) * 1000 : 0,
  intact: r.keep ? r.intact / r.keep : 1,
});

export function load(name: CorpusName): Case[] {
  return readFileSync(join(DIR, CORPORA[name]), 'utf8')
    .split('\n')
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l) as Case);
}

type Span = [number, number];
const overlaps = (a: Span, b: Span) => a[0] < b[1] && b[0] < a[1];

/** Every occurrence of `value` in `text`. */
function occurrences(text: string, value: string): Span[] {
  const out: Span[] = [];
  for (let i = text.indexOf(value); i >= 0 && value; i = text.indexOf(value, i + 1)) out.push([i, i + value.length]);
  return out;
}

/** True if `spans` together cover every character of `span`. */
function covered([start, end]: Span, spans: Span[]): boolean {
  let pos = start;
  for (const [s, e] of [...spans].sort((a, b) => a[0] - b[0])) {
    if (s > pos) break;
    if (e > pos) pos = e;
    if (pos >= end) return true;
  }
  return pos >= end;
}

export async function score(cases: Case[]): Promise<Report> {
  const r: Report = {
    cases: cases.length, gold: 0, hidden: 0, cleanCases: 0, clean: 0, words: 0,
    extra: 0, keep: 0, intact: 0, misses: [], extras: [], missesByType: {},
  };
  for (const c of cases) {
    const found = (await analyze(c.text, { skipNer: true })).detections;
    const replaced: Span[] = found.filter(mustScrub).map((d) => [d.start, d.end]);
    const labels = c.pii.map(([t, v]) => ({ type: TYPE(t), spans: occurrences(c.text, v), value: v }));
    const all = labels.flatMap((l) => l.spans);
    const toHide = labels.filter((l) => !FLAG_ONLY.has(l.type));

    r.words += c.text.split(/\s+/).filter(Boolean).length;
    if (toHide.length === 0) {
      r.cleanCases++;
      if (replaced.length === 0) r.clean++;
    }
    for (const l of toHide) {
      for (const span of l.spans) {
        r.gold++;
        if (covered(span, replaced)) r.hidden++;
        else {
          r.misses.push(`${l.type.padEnd(14)} ${c.id}  ${l.value}`);
          r.missesByType[l.type] = (r.missesByType[l.type] ?? 0) + 1;
        }
      }
    }
    for (const span of replaced) {
      if (all.some((g) => overlaps(span, g))) continue;
      r.extra++;
      r.extras.push(`${c.id}  ${c.text.slice(span[0], span[1])}`);
    }
    for (const token of c.keep ?? []) {
      for (const span of occurrences(c.text, token)) {
        if (all.some((g) => overlaps(span, g))) continue; // part of a value: may go
        r.keep++;
        if (!replaced.some((s) => overlaps(span, s))) r.intact++;
      }
    }
  }
  return r;
}

export function format(name: string, r: Report, verbose = false): string {
  const x = rates(r);
  const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
  const lines = [
    `${name.padEnd(10)} ${String(r.cases).padStart(3)} cases  hidden ${pct(x.hidden)} (${r.hidden}/${r.gold})` +
      `  clean ${pct(x.clean)} (${r.clean}/${r.cleanCases})  extra ${x.extraPer1k.toFixed(1)}/1k words` +
      `  intact ${pct(x.intact)} (${r.intact}/${r.keep})`,
  ];
  const byType = Object.entries(r.missesByType).sort((a, b) => b[1] - a[1]);
  if (byType.length) lines.push(`           missed: ${byType.map(([t, n]) => `${t} ${n}`).join(', ')}`);
  if (verbose) {
    if (r.misses.length) lines.push('  misses:', ...r.misses.map((m) => `    ${m}`));
    if (r.extras.length) lines.push('  extra:', ...r.extras.map((e) => `    ${e}`));
  }
  return lines.join('\n');
}
