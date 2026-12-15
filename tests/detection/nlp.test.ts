/**
 * NLP layer tests.
 *
 * Tests the compromise.js wrapper. These run the actual NLP, so they may be
 * noisier than pure regex tests — false positives are possible. The critical
 * things to verify are correctness of the span logic and the all-occurrences fix.
 */

import { describe, it, expect } from 'bun:test';
import { detectNlp } from '../../lib/detection/nlp';

// ── Language guard ────────────────────────────────────────────────────────────

describe('detectNlp: language guard', () => {
  it('detects names in Latin-script non-English text (fr)', async () => {
    // Regression: French names were silently skipped, leaking PII.
    // compromise tags proper nouns by capitalisation, so it works cross-language.
    const r = await detectNlp('Mathieu Meylan va à la plage', 'fr');
    expect(r.some((d) => d.value.includes('Mathieu'))).toBe(true);
  });

  it('rejects lowercase common-word mis-tags as noise', async () => {
    // The French verb "va" must NOT be returned as a place.
    const r = await detectNlp('Mathieu Meylan va à la plage', 'fr');
    expect(r.some((d) => d.value === 'va')).toBe(false);
  });

  it('returns [] for non-Latin scripts (compromise cannot tokenise)', async () => {
    const r = await detectNlp('Иван Петров', 'ru');
    expect(r).toHaveLength(0);
  });

  it('runs for English', async () => {
    // compromise reliably tags "Microsoft" as an ORG
    const r = await detectNlp('I work at Microsoft.', 'en');
    expect(r.some((d) => d.entityType === 'ORG')).toBe(true);
  });
});

// ── Span correctness ──────────────────────────────────────────────────────────

describe('detectNlp: span integrity', () => {
  it('start/end slice equals value for every detection', async () => {
    const text = 'John Smith works at Google in London.';
    const detections = await detectNlp(text, 'en');
    for (const d of detections) {
      expect(text.slice(d.start, d.end)).toBe(d.value);
    }
  });
});

// ── All-occurrences fix ───────────────────────────────────────────────────────

describe('detectNlp: all occurrences detected', () => {
  it('finds both occurrences of the same name', async () => {
    // "Microsoft" appears twice — both should be detected
    const text = 'Microsoft was founded by Bill Gates. Microsoft is headquartered in Redmond.';
    const detections = await detectNlp(text, 'en');
    const orgs = detections.filter((d) => d.entityType === 'ORG' && d.value === 'Microsoft');
    // Must find 2 spans, not just 1
    expect(orgs.length).toBeGreaterThanOrEqual(2);
    // Both spans must point to correct positions
    const positions = orgs.map((d) => d.start);
    expect(positions).toContain(text.indexOf('Microsoft'));
    expect(positions).toContain(text.lastIndexOf('Microsoft'));
  });

  it('each occurrence span slices correctly', async () => {
    const text = 'Alice met Alice at the conference.';
    const detections = await detectNlp(text, 'en');
    for (const d of detections) {
      expect(text.slice(d.start, d.end)).toBe(d.value);
    }
  });
});

// ── Product names (B1 of the review) ─────────────────────────────────────────

describe('detectNlp: product names are not people', () => {
  const people = async (text: string) =>
    (await detectNlp(text, 'en')).filter((d) => d.entityType === 'PERSON').map((d) => d.value);

  it.each([
    'I use Claude Code daily.',
    'Ask Claude Sonnet about it.',
    'Claude Opus is good.',
    'Built with Hugo Templates.',
    'We played Mario Kart.',
  ])('%s', async (text) => {
    expect(await people(text)).toEqual([]);
  });

  it.each([
    ['Jean Claude Dupont called.', 'Jean Claude Dupont'],
    ['Frédéric Mistral wrote.', 'Frédéric Mistral'],
    ['Claude Martin called.', 'Claude Martin'],
    ['Max Weber wrote.', 'Max Weber'],
  ])('a name with a word some products use stays a person: %s', async (text, name) => {
    expect(await people(text)).toContain(name);
  });
});

// ── Source tag ────────────────────────────────────────────────────────────────

describe('detectNlp: source tag', () => {
  it('all detections have source=nlp', async () => {
    const text = 'Alice works at Google.';
    const detections = await detectNlp(text, 'en');
    for (const d of detections) {
      expect(d.source).toBe('nlp');
    }
  });
});

// ── Names inside file names and code ─────────────────────────────────────────

describe('detectNlp: names inside file names and code', () => {
  const people = async (text: string) =>
    (await detectNlp(text, 'en')).filter((d) => d.entityType === 'PERSON').map((d) => d.value);

  it('finds a first name and surname joined by underscores in a file name', async () => {
    const found = await people('Attached: Maria_Rossi.docx, CV_Jean_Dupont_2024.pdf and Release_Notes_2024.pdf.');
    expect(found).toEqual(expect.arrayContaining(['Maria_Rossi', 'Jean_Dupont']));
    expect(found.some((v) => v.includes('Release'))).toBe(false);
  });

  it('leaves constants and snake_case alone', async () => {
    const found = await people('Call MARK_AS_READ or mark_as_read, not Paul_dupont_x.');
    expect(found.some((v) => /MARK|mark|_dupont/.test(v))).toBe(false);
  });

  it('keeps the name inside code that compromise tags as one person', async () => {
    const found = await people('owner = User(name="Tomas Novak", email="t.novak@example.org")');
    expect(found).toContain('Tomas Novak');
    expect(found.every((v) => /^[\p{L}\s'’.-]+$/u.test(v))).toBe(true);
  });

  it('a config line is no person', async () => {
    const found = await people('# .env.example\nDATABASE_URL=ecto://${DB_USER}:${DB_PASS}@db:5432/acme_dev\nPORT=4000');
    expect(found).toEqual([]);
  });
});
