import { describe, it, expect } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { t, tn, entityLabel } from '../lib/i18n';

const load = (l: string) => JSON.parse(readFileSync(`public/_locales/${l}/messages.json`, 'utf8')) as Record<string, { message: string; placeholders?: object }>;
const en = load('en');

describe('i18n catalogues', () => {
  for (const lang of readdirSync('public/_locales').filter((l) => l !== 'en')) {
    it(`${lang} has exactly the same keys and placeholders as en`, () => {
      const c = load(lang);
      expect(Object.keys(c).sort()).toEqual(Object.keys(en).sort());
      for (const k of Object.keys(en)) {
        expect(Object.keys(c[k]!.placeholders ?? {}).sort()).toEqual(Object.keys(en[k]!.placeholders ?? {}).sort());
        expect(c[k]!.message.trim()).not.toBe('');
      }
    });
  }

  it('the manifest description fits the Chrome Web Store summary (132 characters) in every language', () => {
    for (const lang of readdirSync('public/_locales')) {
      const desc = load(lang).extDesc!.message;
      expect({ lang, length: desc.length, ok: desc.length <= 132 }).toEqual({ lang, length: desc.length, ok: true });
    }
  });

  it('each store listing summary is the manifest description of its language', () => {
    for (const lang of readdirSync('public/_locales')) {
      const file = lang === 'en' ? 'docs/store/LISTING.md' : `docs/store/LISTING.${lang}.md`;
      const section = readFileSync(file, 'utf8').split(/^## Summary.*$/m)[1]!.replace(/<!--[\s\S]*?-->/g, '');
      const summary = section.split('\n').find((line) => line.trim() !== '');
      expect({ lang, summary }).toEqual({ lang, summary: load(lang).extDesc!.message });
    }
  });

  it('every t("key") used in source exists in en', () => {
    const files: string[] = [];
    const walk = (d: string) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = join(d, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(e.name)) files.push(p);
      }
    };
    ['lib', 'entrypoints'].forEach(walk);
    const missing: string[] = [];
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/\bt\(\s*["'`]([A-Za-z_]+)["'`]/g)) {
        if (!en[m[1]!]) missing.push(`${f}: ${m[1]}`);
      }
      for (const m of src.matchAll(/\btn\(\s*["'`]([A-Za-z_]+)["'`]/g)) {
        for (const form of ['one', 'other']) {
          if (!en[`${m[1]}_${form}`]) missing.push(`${f}: ${m[1]}_${form}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it('t() substitutes placeholders in the fallback catalogue', () => {
    expect(t('toastReplaced_other', 3)).toBe('3 items replaced');
    expect(t('popPaused', '10:30')).toBe('Paused until 10:30');
  });

  it('each catalogue names its own language for the plural rules', () => {
    for (const lang of readdirSync('public/_locales')) expect(load(lang).catalogLang!.message).toBe(lang);
  });

  it('tn() picks the plural form of the catalogue language', () => {
    const cases: Record<string, Array<[string, number, string]>> = {
      en: [['popScrubbed', 0, '0 items replaced so far'], ['popScrubbed', 1, '1 item replaced so far'], ['toastReplaced', 2, '2 items replaced']],
      fr: [['popScrubbed', 0, '0 élément remplacé à ce jour'], ['chipReplace', 1, '1 sera remplacé'], ['chipReplace', 3, '3 seront remplacés']],
      de: [['chipReplace', 1, '1 wird ersetzt'], ['chipReplace', 2, '2 werden ersetzt'], ['toastReplaced', 1, '1 Eintrag ersetzt']],
      es: [['chipReplace', 1, '1 se sustituirá'], ['chipReplace', 4, '4 se sustituirán'], ['popScrubbed', 0, '0 elementos sustituidos hasta ahora']],
      it: [['chipReplace', 1, '1 verrà sostituito'], ['chipReplace', 5, '5 verranno sostituiti'], ['toastReplaced', 1, '1 elemento sostituito']],
    };
    const g = globalThis as { browser?: unknown };
    const saved = g.browser;
    try {
      for (const [lang, rows] of Object.entries(cases)) {
        const cat = load(lang) as Record<string, { message: string; placeholders?: Record<string, { content: string }> }>;
        // Same substitution as chrome.i18n.getMessage: $p1$ → subs[0].
        const getMessage = (key: string, subs: string[] = []) => {
          const entry = cat[key];
          if (!entry) return '';
          return Object.entries(entry.placeholders ?? {}).reduce(
            (msg, [name, ph]) => msg.replaceAll(`$${name}$`, subs[Number(ph.content.slice(1)) - 1] ?? ''),
            entry.message,
          );
        };
        g.browser = { i18n: { getMessage } };
        for (const [key, n, want] of rows) expect({ lang, key, n, got: tn(key, n) }).toEqual({ lang, key, n, got: want });
      }
    } finally {
      g.browser = saved;
    }
  });

  it('entityLabel falls back to a readable name for unknown types', () => {
    expect(entityLabel('EMAIL_ADDRESS')).toBe('Email address');
    expect(entityLabel('SOME_NEW_THING')).toBe('Some new thing');
  });
});
