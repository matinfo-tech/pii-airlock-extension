/**
 * Disguised personal data (review item A4), lib/detection/disguise.ts. Fake values only.
 * The replaced span is always the original text, so the disguise goes with it.
 */
import { describe, it, expect, beforeEach } from 'bun:test';
import { analyze } from '../../lib/detection/engine';
import { cleanView } from '../../lib/detection/disguise';
import { detectLanguage } from '../../lib/detection/lang';
import { applySettings, DEFAULT_SETTINGS, mustScrub } from '../../lib/policy';

beforeEach(() => applySettings(DEFAULT_SETTINGS));

/** The replaced spans of `text`, as the original characters. */
async function replaced(text: string): Promise<string[]> {
  const r = await analyze(text, { skipNer: true });
  return r.detections.filter(mustScrub).map((d) => text.slice(d.start, d.end));
}

describe('a disguised value is replaced with its disguise', () => {
  it.each([
    ['zero-width spaces', 'write to jean.dupont​@acme-corp.ch', 'jean.dupont​@acme-corp.ch'],
    ['[at] and [dot]', 'write to marie.curchod [at] acme-corp [dot] ch today', 'marie.curchod [at] acme-corp [dot] ch'],
    ['at and dot as words', 'reach jean dot dupont at acme dot ch soon', 'jean dot dupont at acme dot ch'],
    ['a URL escape', 'mailto:jean.dupont%40acme-corp.ch', 'jean.dupont%40acme-corp.ch'],
    ['an HTML entity', 'contact sarah&#64;example.org now', 'sarah&#64;example.org'],
    ['a JSON escape', '{"to": "jean.dupont\\u0040acme-corp.ch"}', 'jean.dupont\\u0040acme-corp.ch'],
    ['fullwidth letters', 'mail ｊｅａｎ＠ａｃｍｅ．ｃｈ please', 'ｊｅａｎ＠ａｃｍｅ．ｃｈ'],
    ['Cyrillic look-alikes', 'mail jеаn.duроnt@acme-corp.ch please', 'jеаn.duроnt@acme-corp.ch'],
    ['spaced letters', 'mail j e a n @ a c m e . c h please', 'j e a n @ a c m e . c h'],
    ['a line break', 'mail jean.dupont@\nacme-corp.ch please', 'jean.dupont@\nacme-corp.ch'],
  ])('e-mail: %s', async (_, text, value) => {
    expect(await replaced(text)).toContain(value);
  });

  it.each([
    ['dots', 'card 4111.1111.1111.1111 expires', '4111.1111.1111.1111'],
    ['fullwidth digits', 'card ４１１１ １１１１ １１１１ １１１１ expires', '４１１１ １１１１ １１１１ １１１１'],
  ])('card: %s', async (_, text, value) => {
    expect(await replaced(text)).toContain(value);
  });

  it.each([
    ['zero-width spaces', 'iban CH93​0076​2011​6238​5295​7 ok'],
    ['lower case', 'iban ch93 0076 2011 6238 5295 7 ok'],
    ['dashes', 'iban DE89-3704-0044-0532-0130-00 ok'],
  ])('IBAN: %s', async (_, text) => {
    const value = text.slice(5, -3);
    expect(await replaced(text)).toContain(value);
  });

  it('a phone number with dots', async () => {
    expect(await replaced('call 079.555.12.34 tonight')).toContain('079.555.12.34');
  });

  it.each([
    ['decomposed accents', 'Envoie le contrat à Hélène Lefèvre demain.', 'Hélène Lefèvre'],
    ['zero-width spaces', 'Please call Je​an Du​pont tomorrow.', 'Je​an Du​pont'],
    ['Cyrillic look-alikes', 'Please call Јеаn Duроnt tomorrow.', 'Јеаn Duроnt'],
    ['a URL escape', 'q=Jean%20Dupont&lang=fr', 'Jean%20Dupont'],
  ])('name: %s', async (_, text, value) => {
    expect(await replaced(text)).toContain(value);
  });

  it('an e-mail in base64', async () => {
    const run = btoa(JSON.stringify({ user: 'sarah@example.org', id: 7 }));
    expect(await replaced(`token ${run} end`)).toContain(run);
  });
});

describe('ordinary text is left alone', () => {
  it.each([
    'the docs at docs.example.com explain it',
    'meet me at the station at noon',
    'server 192.168.100.200 and version 1.12.3.4',
    'dated 01.02.2024 and 03.11.2024',
    'commit a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0 and hash de89370400440532013000',
    'path /var/lib/data%20dir and 100% sure',
    'Нет, это не так.',
  ])('%s', async (text) => {
    expect(await replaced(text)).toEqual([]);
  });

  it('Russian text is not folded into Latin letters', () => {
    expect(cleanView('Нет, это не так.').text).toBe('Нет, это не так.');
    expect(cleanView('Duроnt').text).toBe('Dupont');
  });
});

describe('language detection', () => {
  it('franc\'s "jav" on short Latin text is not read as Japanese', () => {
    expect(detectLanguage('q=Jean Dupont&lang=fr')).not.toBe('ja');
  });
});
