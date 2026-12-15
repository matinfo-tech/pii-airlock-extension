/**
 * Engine integration tests.
 *
 * Tests the full analyze() pipeline: regex detection + policy decision.
 * NLP layer is skipped (skipNlp: true) so tests run deterministically
 * without depending on compromise.js internals.
 */

import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { analyze, mergeOverlaps } from '../../lib/detection/engine';
import type { Detection } from '../../lib/detection/types';
import { setLists } from '../../lib/lists';
import { BrowserMapping } from '../../lib/mapping';
import { applySettings, DEFAULT_SETTINGS, mustScrub } from '../../lib/policy';

// Reset policy before each test
beforeEach(() => applySettings(DEFAULT_SETTINGS));

// ── allow path ───────────────────────────────────────────────────────────────

describe('analyze: clean text', () => {
  it('returns allow for plain text', async () => {
    const r = await analyze('What is the capital of France?', { skipNlp: true });
    expect(r.decision).toBe('allow');
    expect(r.detections).toHaveLength(0);
    expect(r.topTier).toBeNull();
  });

  it('returns allow for empty string', async () => {
    const r = await analyze('', { skipNlp: true });
    expect(r.decision).toBe('allow');
  });
});

// ── high-risk: strict mode (default) ─────────────────────────────────────────

describe('analyze: high-risk PII (auto mode)', () => {
  it('auto-scrubs email', async () => {
    const r = await analyze('my email is alice@example.com', { skipNlp: true });
    expect(r.decision).toBe('auto_scrub');
    expect(r.topTier).toBe('high');
    expect(r.detections.some((d) => d.entityType === 'EMAIL_ADDRESS')).toBe(true);
  });

  it('auto-scrubs phone number', async () => {
    const r = await analyze('call me at (555) 867-5309', { skipNlp: true });
    expect(r.decision).toBe('auto_scrub');
    expect(r.topTier).toBe('high');
  });

  it('auto-scrubs valid credit card', async () => {
    const r = await analyze('charge 4111 1111 1111 1111', { skipNlp: true });
    expect(r.decision).toBe('auto_scrub');
    expect(r.topTier).toBe('high');
  });

  it('auto-scrubs SSN', async () => {
    const r = await analyze('my ssn: 123-45-6789', { skipNlp: true });
    expect(r.decision).toBe('auto_scrub');
  });

  it('auto-scrubs secret key', async () => {
    const r = await analyze('Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig', { skipNlp: true });
    expect(r.decision).toBe('auto_scrub');
    expect(r.detections.some((d) => d.entityType === 'SECRET_KEY')).toBe(true);
  });

  it('auto-scrubs IP address', async () => {
    const r = await analyze('connect to 8.8.8.8', { skipNlp: true });
    expect(r.decision).toBe('auto_scrub');
    expect(r.topTier).toBe('high');
  });
});

// ── high-risk: permissive mode ────────────────────────────────────────────────

describe('analyze: high-risk PII (permissive)', () => {
  beforeEach(() => applySettings({ mode: 'permissive' }));

  it('auto_scrubs email instead of blocking', async () => {
    const r = await analyze('my email is alice@example.com', { skipNlp: true });
    expect(r.decision).toBe('auto_scrub');
    expect(r.topTier).toBe('high');
  });
});

// ── mixed tiers ───────────────────────────────────────────────────────────────

describe('analyze: most restrictive decision wins', () => {
  it('email + DOB → auto_scrub (email wins)', async () => {
    const r = await analyze('email alice@x.com born DOB: 01/15/1985', { skipNlp: true });
    expect(r.decision).toBe('auto_scrub');
  });
});

// ── Luhn rejection ────────────────────────────────────────────────────────────

describe('analyze: Luhn rejection', () => {
  it('does not flag invalid card number', async () => {
    // Last digit wrong — Luhn check fails
    const r = await analyze('card 4111 1111 1111 1112', { skipNlp: true });
    expect(r.detections.some((d) => d.entityType === 'CREDIT_CARD')).toBe(false);
  });
});

// ── span integrity ────────────────────────────────────────────────────────────

describe('analyze: detection span integrity', () => {
  it('all detection start/end slices match .value', async () => {
    const text = 'email alice@x.com, phone (555) 123-4567, ssn 123-45-6789';
    const r = await analyze(text, { skipNlp: true });
    for (const d of r.detections) {
      expect(text.slice(d.start, d.end)).toBe(d.value);
    }
  });

  it('no two detections overlap', async () => {
    const text = 'email alice@x.com phone (555) 123-4567';
    const r = await analyze(text, { skipNlp: true });
    const sorted = [...r.detections].sort((a, b) => a.start - b.start);
    for (let i = 1; i < sorted.length; i++) {
      expect(sorted[i].start).toBeGreaterThanOrEqual(sorted[i - 1].end);
    }
  });
});

// ── per-entity override ───────────────────────────────────────────────────────

describe('analyze: per-entity overrides applied', () => {
  it('override email to allow skips it', async () => {
    applySettings({ overrides: { EMAIL_ADDRESS: 'allow' } });
    const r = await analyze('email alice@x.com', { skipNlp: true });
    // Only EMAIL found and it's overridden to allow → overall allow
    expect(r.decision).toBe('allow');
  });
});

// ── overlapping spans are merged (A3 of the review) ──────────────────────────

describe('mergeOverlaps', () => {
  const d = (entityType: string, start: number, end: number, score: number): Detection =>
    ({ entityType, start, end, score, value: '', source: 'regex' });
  const text = 'Please write to Jean Dupont about the contract.';

  it('a deny entry inside a name covers the whole name, with the best-scored type', () => {
    const out = mergeOverlaps(text, [d('PERSON', 16, 27, 0.7), d('CLIENT', 21, 27, 1)]);
    expect(out).toEqual([{ entityType: 'CLIENT', start: 16, end: 27, score: 1, value: 'Jean Dupont', source: 'regex' }]);
  });

  it('a chain of overlaps is one group; spans that only touch stay apart', () => {
    const out = mergeOverlaps('abcdefghij', [d('A', 0, 3, 0.5), d('B', 2, 5, 0.6), d('C', 4, 6, 0.4), d('D', 6, 8, 0.9)]);
    expect(out.map((x) => [x.entityType, x.start, x.end, x.value])).toEqual([['B', 0, 6, 'abcdef'], ['D', 6, 8, 'gh']]);
  });

  it('on a score tie the longer span names the group', () => {
    const out = mergeOverlaps(text, [d('ORG', 16, 20, 0.8), d('PERSON', 16, 27, 0.8)]);
    expect(out.map((x) => x.entityType)).toEqual(['PERSON']);
  });

  it('a type the policy replaces outranks a better-scored type it only flags (fail closed)', () => {
    const found = [d('PERSON', 16, 27, 0.75), d('ORG', 21, 27, 0.9)];
    expect(mergeOverlaps(text, found).map((x) => x.entityType)).toEqual(['ORG']);
    const out = mergeOverlaps(text, found, (entityType) => mustScrub({ entityType } as Detection));
    expect(out.map((x) => [x.entityType, x.start, x.end])).toEqual([['PERSON', 16, 27]]);
  });
});

describe('analyze: a deny entry inside a detected name', () => {
  afterEach(() => setLists(undefined));

  it('leaves no part of the name in clear', async () => {
    setLists({ allow: [], deny: [{ value: 'Dupont', type: 'CLIENT' }] });
    const text = 'Please write to Jean Dupont about the contract.';
    const r = await analyze(text, { skipNer: true });
    const scrubbed = new BrowserMapping().scrub(text, r.detections.filter(mustScrub));
    expect(scrubbed).toBe('Please write to <CLIENT_1> about the contract.');
  });
});
