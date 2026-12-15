/**
 * Personal data written to slip past the patterns: `jean.dupont[at]acme[dot]ch`, an
 * IBAN with zero-width spaces, a card in fullwidth digits, `jean%40acme.ch`,
 * `sarah&#64;example.org`, `j e a n @ a c m e . c h`, a name in Cyrillic look-alikes
 * or with decomposed accents, a base64-encoded e-mail. A person (and a model) reads
 * them; a regex does not.
 *
 * Port of pii-airlock's `obfuscation.py` (and `nfc.py`): build a cleaned copy of the
 * text that remembers where each character came from, run the usual detection on the
 * pieces that changed, and map what it finds back onto the original text, so the
 * original characters are what gets replaced. Two differences: look-alike letters are
 * folded only in words that also hold Latin letters (Russian text is not rewritten),
 * and decomposed accents are composed here rather than in a separate pass.
 */
import type { Detection } from './types';

/** The usual detection, on a piece of clean text. */
export type AnalyzeClean = (text: string) => Promise<Detection[]>;

/** Latin look-alikes from Cyrillic and Greek: NFKC leaves them as they are. */
const CONFUSABLES: Record<string, string> = {
  а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', ј: 'j', ѕ: 's', һ: 'h',
  ԁ: 'd', ԛ: 'q', ԝ: 'w', ӏ: 'l', А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O',
  Р: 'P', С: 'C', Т: 'T', У: 'Y', Х: 'X', І: 'I', Ј: 'J', Ѕ: 'S', α: 'a', ο: 'o', ρ: 'p',
  ν: 'v', τ: 't', ι: 'i', κ: 'k', Α: 'A', Β: 'B', Ε: 'E', Ζ: 'Z', Η: 'H', Ι: 'I', Κ: 'K',
  Μ: 'M', Ν: 'N', Ο: 'O', Ρ: 'P', Τ: 'T', Υ: 'Y', Χ: 'X',
};
const CONFUSABLE_RE = new RegExp(`[${Object.keys(CONFUSABLES).join('')}]`);

/** Escapes that stand for one character: %40, &#64; &#x40; &commat; @ \x40. */
const ESCAPE = /(?:%[0-9A-Fa-f]{2})+|&#\d{1,7};|&#[xX][0-9A-Fa-f]{1,6};|&[A-Za-z]{2,8};|\\u[0-9A-Fa-f]{4}|\\x[0-9A-Fa-f]{2}/g;
const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', commat: '@', period: '.',
  lowbar: '_', hyphen: '-', dash: '-', plus: '+', num: '#',
};
/** Single characters separated by single spaces: "j e a n @ a c m e . c h". */
const SPACED = /(?<!\S)(?:\S ){4,}\S(?!\S)/g;
/**
 * A card or an account number with dots between its digit groups (4111.1111.1111.1111,
 * FR76.3000.6000...): read as spaces. 13 digits at least, so neither an IP address nor
 * a version number is touched.
 */
const DOTTED = /(?<![\w.])(?:[A-Z]{2}\d{2}|\d{2,4})(?:\.[A-Z0-9]{2,4}){3,}(?![\w.])/g;

// An e-mail written with words or brackets for "@" and ".", or broken by spaces.
const AT = String.raw`(?:\s*[\[({<]\s*at\s*[\])}>]\s*|\s+at\s+|\s*@\s*)`;
const DOT = String.raw`(?:\s*[\[({<]\s*dot\s*[\])}>]\s*|\s+dot\s+|\.)`;
const LABEL = '[A-Za-z0-9](?:[A-Za-z0-9_%+-]*[A-Za-z0-9])?';
const EMAIL = new RegExp(
  // "me at jean dot ..." is not one: no second "at" after it.
  String.raw`(?<![\w.@-])${LABEL}(?:${DOT}${LABEL})*${AT}${LABEL}(?:${DOT}${LABEL})*${DOT}[A-Za-z]{2,24}(?![\w@-])(?!${AT}${LABEL})`,
  'gi',
);
// Starts only where a run starts: otherwise a long run without "@" is re-scanned
// from each of its positions (quadratic on a pasted blob).
const PLAIN_EMAIL = /(?<![\w.%+-])[\w.%+-]+@[\w-]+(?:\.[\w-]+)+/g;
const WORD_AT = /\s+at\s+/i;
const SPELLED_DOT = /\bdot\b/i;

/** A base64 run long enough to hide an e-mail or an IBAN. */
const BASE64 = /(?<![\w+/-])[A-Za-z0-9+/_-]{16,}={0,2}(?![\w+/=-])/g;
/** Characters of clean text read around each change. */
const WINDOW = 80;

/**
 * A phone number with dots between its digit groups ("079.555.12.34", "+41.79.555.12.34"):
 * read as spaces. It starts with a national 0 or a +, so an IP address is not one, and
 * holds 9 digits at least, so a date ("01.02.2024") is not one.
 */
const DOTTED_PHONE = /(?<![\w.])(?:\+\d{1,3}|0\d{1,3})(?:\.\d{2,4}){2,}(?![\w.])/g;
const undotPhone = (number: string) =>
  (number.match(/\d/g)?.length ?? 0) >= 9 ? number.replaceAll('.', ' ') : number;

type Span = [number, number];

/** A rewritten copy of a text, with each UTF-16 unit's span in the original. */
class View {
  readonly units: string[] = [];
  readonly spans: Span[] = [];
  private joined?: string;

  add(chars: string, start: number, end: number): void {
    for (let k = 0; k < chars.length; k++) {
      this.units.push(chars[k]!);
      this.spans.push([start, end]);
    }
    this.joined = undefined;
  }

  get text(): string {
    return (this.joined ??= this.units.join(''));
  }

  original(start: number, end: number): Span {
    return [this.spans[start]![0], this.spans[end - 1]![1]];
  }

  /** A new view with every match of `re` replaced; the replacement spans the match. */
  rewrite(re: RegExp, replace: (m: RegExpMatchArray) => string): View {
    const out = new View();
    let pos = 0;
    for (const m of this.text.matchAll(re)) {
      const start = m.index!;
      const end = start + m[0].length;
      for (let i = pos; i < start; i++) out.add(this.units[i]!, ...this.spans[i]!);
      if (end > start) out.add(replace(m), ...this.original(start, end));
      pos = end;
    }
    for (let i = pos; i < this.units.length; i++) out.add(this.units[i]!, ...this.spans[i]!);
    return out;
  }
}

function unescape(s: string): string {
  if (s.startsWith('%')) {
    try {
      return decodeURIComponent(s);
    } catch {
      return s;
    }
  }
  if (s.startsWith('\\')) return String.fromCharCode(parseInt(s.slice(2), 16));
  if (s.startsWith('&#')) {
    const code = s[2] === 'x' || s[2] === 'X' ? parseInt(s.slice(3, -1), 16) : parseInt(s.slice(2, -1), 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : s;
  }
  return ENTITIES[s.slice(1, -1)] ?? s;
}

const undot = (number: string) =>
  (number.match(/\d/g)?.length ?? 0) >= 13 ? number.replaceAll('.', ' ') : number;

/** Marks the characters of words that mix Latin letters and look-alikes ("Duроnt"). */
function mixedWords(text: string): Uint8Array | null {
  if (!CONFUSABLE_RE.test(text)) return null;
  const mask = new Uint8Array(text.length);
  for (const m of text.matchAll(/\S+/g)) {
    if (/[A-Za-z]/.test(m[0]) && CONFUSABLE_RE.test(m[0])) mask.fill(1, m.index!, m.index! + m[0].length);
  }
  return mask;
}

/** Drop invisible characters, compose accents, fold look-alikes, decode escapes. */
export function cleanView(text: string): View {
  const view = new View();
  const mixed = mixedWords(text);
  const inMixed = (i: number) => mixed?.[i] === 1;
  // One group = a character and the combining marks after it ("e" + "́").
  for (const m of text.matchAll(/[^\p{M}]\p{M}*|\p{M}+/gu)) {
    const group = m[0];
    const start = m.index!;
    if (/^\p{Cf}$/u.test(group)) continue; // zero-width space, joiner, BOM...
    let folded = group.normalize('NFKC');
    if (inMixed(start)) folded = [...folded].map((c) => CONFUSABLES[c] ?? c).join('');
    if (folded === group) {
      for (let k = 0; k < group.length; k++) view.add(group[k]!, start + k, start + k + 1);
    } else {
      view.add(folded, start, start + group.length);
    }
  }
  return view
    .rewrite(ESCAPE, (m) => unescape(m[0]))
    .rewrite(DOTTED, (m) => undot(m[0]))
    .rewrite(DOTTED_PHONE, (m) => undotPhone(m[0]))
    .rewrite(SPACED, (m) => m[0].replaceAll(' ', ''));
}

function emailText(s: string): string {
  // "the docs at docs.example.com" is prose; "jean at acme dot ch" is not.
  if (WORD_AT.test(s) && !s.includes('@') && !SPELLED_DOT.test(s)) return s;
  return s
    .replace(new RegExp(AT, 'i'), '@')
    .replace(new RegExp(DOT, 'gi'), '.')
    .replaceAll(' ', '');
}

/** Merged windows of clean text around each changed position. */
function windows(changed: number[], size: number): Span[] {
  const out: Span[] = [];
  for (const i of changed) {
    const start = Math.max(i - WINDOW, 0);
    const end = Math.min(i + WINDOW, size);
    const last = out[out.length - 1];
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else out.push([start, end]);
  }
  return out;
}

function decodeBase64(run: string): string | null {
  try {
    const std = run.replaceAll('-', '+').replaceAll('_', '/').replace(/=+$/, '');
    const bytes = Uint8Array.from(atob(std + '='.repeat((4 - (std.length % 4)) % 4)), (c) => c.charCodeAt(0));
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    const printable = [...text].filter((c) => /[\P{C}\n\t]/u.test(c)).length;
    return text.length >= 6 && printable >= 0.95 * [...text].length ? text : null;
  } catch {
    return null;
  }
}

/**
 * Detections for personal data disguised in `text`, as spans of `text`.
 * `analyze` is the usual detection on a clean piece of text; `replaced` picks, in a
 * decoded base64 run, the findings worth replacing the run for.
 */
export async function findDisguised(
  text: string,
  analyze: AnalyzeClean,
  replaced: (d: Detection) => boolean,
): Promise<Detection[]> {
  const found: Detection[] = [];
  const push = (entityType: string, [start, end]: Span, score: number) =>
    found.push({ entityType, start, end, score, value: text.slice(start, end), source: 'regex' });

  const view = cleanView(text);
  const emails = view.rewrite(EMAIL, (m) => emailText(m[0]));
  for (const m of emails.text.matchAll(PLAIN_EMAIL)) {
    const span = emails.original(m.index!, m.index! + m[0].length);
    // Only disguised ones: plain ones are found anyway.
    if (text.slice(...span) !== m[0]) push('EMAIL_ADDRESS', span, 1);
  }

  const clean = view.text;
  if (clean !== text) {
    const changed: number[] = [];
    view.spans.forEach(([s, e], i) => {
      const dropped = i > 0 && view.spans[i - 1]![1] !== s; // an invisible character before it
      if (e - s !== 1 || text[s] !== view.units[i] || dropped) changed.push(i);
    });
    const marks = new Set(changed);
    for (const [ws, we] of windows(changed, clean.length)) {
      for (const d of await analyze(clean.slice(ws, we))) {
        let touches = false;
        for (let i = ws + d.start; i < ws + d.end && !touches; i++) touches = marks.has(i);
        if (!touches) continue; // nothing disguised in it: the plain pass already decided
        push(d.entityType, view.original(ws + d.start, ws + d.end), d.score);
      }
    }
  }

  for (const m of text.matchAll(BASE64)) {
    const decoded = decodeBase64(m[0]);
    if (!decoded) continue;
    const hits = (await analyze(decoded)).filter(replaced);
    if (hits.length) push(hits[0]!.entityType, [m.index!, m.index! + m[0].length], Math.max(...hits.map((h) => h.score)));
  }
  return found;
}
