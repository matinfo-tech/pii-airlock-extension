/**
 * Other mentions of a value already found (review item A2): a name detected once
 * is replaced everywhere, with the casing rules of lib/detection/propagate.ts.
 * Fake names only.
 */
import { describe, it, expect, beforeEach } from 'bun:test';
import { analyze } from '../../lib/detection/engine';
import { propagate } from '../../lib/detection/propagate';
import type { Detection } from '../../lib/detection/types';
import { BrowserMapping } from '../../lib/mapping';
import { applySettings, DEFAULT_SETTINGS, mustScrub } from '../../lib/policy';

beforeEach(() => applySettings(DEFAULT_SETTINGS));

const person = (text: string, value: string, score = 0.75): Detection => {
  const start = text.indexOf(value);
  return { entityType: 'PERSON', start, end: start + value.length, score, value, source: 'nlp' };
};
const values = (found: Detection[]) => found.map((d) => d.value);

async function scrub(text: string, mapping = new BrowserMapping()): Promise<string> {
  const known = mapping.entries().map(([t, v]) => [t, v] as const);
  const r = await analyze(text, { skipNer: true, known });
  return mapping.scrub(text, r.detections.filter(mustScrub));
}

describe('propagate', () => {
  it('finds the full name in any case, and its later words in Title case or capitals', () => {
    const text = 'Jean Dupont wrote. jean dupont, Dupont and DUPONT agree; dupont does not count.';
    expect(values(propagate(text, [person(text, 'Jean Dupont')]))).toEqual(['jean dupont', 'Dupont', 'DUPONT']);
  });

  it('never matches a later word in lower case (a mistaken name must not blank out a common word)', () => {
    const text = 'Claude Code is installed. The code is in claude/code.ts.';
    expect(values(propagate(text, [person(text, 'Claude Code')]))).toEqual([]);
  });

  it('matches the first word as written only', () => {
    const text = 'Max Keller called. The max value is 10. Max agreed.';
    expect(values(propagate(text, [person(text, 'Max Keller')]))).toEqual(['Max']);
  });

  it('skips particles, titles and words shorter than three letters', () => {
    const text = 'Anne de La Fontaine wrote. La Fontaine and De agree.';
    expect(values(propagate(text, [person(text, 'Anne de La Fontaine')]))).toEqual(['Fontaine']);
  });

  it('a replaced type outranks a flagged one on the same word, whatever the scores', () => {
    const text = 'Jean Dupont wrote. Dupont agrees.';
    const org = (score: number): Detection => ({ entityType: 'ORG', start: 19, end: 25, score, value: 'Dupont', source: 'nlp' });
    const replaced = (entityType: string) => entityType === 'PERSON';
    for (const score of [0.65, 0.9]) {
      const found = propagate(text, [person(text, 'Jean Dupont'), org(score)], [], replaced);
      expect(found.map((d) => [d.entityType, d.start, d.end])).toEqual([['PERSON', 19, 25]]);
    }
  });

  it('without a policy, the higher score wins', () => {
    const text = 'Jean Dupont wrote. Dupont agrees.';
    const org: Detection = { entityType: 'ORG', start: 19, end: 25, score: 0.9, value: 'Dupont', source: 'nlp' };
    expect(propagate(text, [person(text, 'Jean Dupont'), org]).filter((d) => d.start === 19)).toEqual([]);
  });

  it('finds values from earlier messages (known)', () => {
    expect(values(propagate('Did Dupont answer?', [], [['PERSON', 'Jean Dupont']]))).toEqual(['Dupont']);
  });

  it('reads a name first typed in lower case or capitals in Title case', () => {
    const text = 'Did Dupont answer? DUPONT signed, not dupontel.';
    expect(values(propagate(text, [], [['PERSON', 'jean dupont']]))).toEqual(['Dupont', 'DUPONT']);
    expect(values(propagate(text, [], [['PERSON', 'DUPONT']]))).toEqual(['Dupont', 'DUPONT']);
  });

  it('finds a full name in capitals that the regex case folding misses (dotless ı)', () => {
    const text = 'Işık Yılmaz joined. Contact: IŞIK YILMAZ, room 4.';
    expect(values(propagate(text, [person(text, 'Işık Yılmaz')]))).toContain('IŞIK YILMAZ');
  });

  it('a later word in lower case only as a whole path segment', () => {
    const text = "Jean Dupont's notes: /home/dupont/notes.md, C:\\Users\\dupont and ~/dupont. dupont is not.";
    const found = propagate(text, [person(text, "Jean Dupont's")]);
    expect(values(found)).toEqual(['dupont', 'dupont', 'dupont']);
    expect(found.every((d) => '/\\'.includes(text[d.start - 1]!))).toBe(true);
  });

  it('not a file name or a word inside a segment', () => {
    const text = 'Jean Dupont: see /srv/dupont.txt and /srv/dupontel/.';
    expect(values(propagate(text, [person(text, 'Jean Dupont')]))).toEqual([]);
  });

  it('a very long value is found again without exhausting the stack', () => {
    const v = 'k'.repeat(300_000);
    const text = `${v} and ${v}`;
    const found = propagate(text, [{ entityType: 'SECRET_KEY', start: 0, end: v.length, score: 0.9, value: v, source: 'regex' }]);
    expect(found.map((d) => d.start)).toEqual([v.length + 5]);
  });

  it('many distinct values, each found again', () => {
    const emails = Array.from({ length: 3000 }, (_, i) => `user${i}+x@example.com`);
    const text = emails.join(' ') + '\n' + emails.join(', ');
    const found: Detection[] = [];
    let pos = 0;
    for (const value of emails) {
      const start = text.indexOf(value, pos);
      found.push({ entityType: 'EMAIL_ADDRESS', start, end: start + value.length, score: 0.9, value, source: 'regex' });
      pos = start + value.length;
    }
    const more = propagate(text, found);
    expect(more.length).toBe(3000);
    expect(more.every((d) => d.start > text.indexOf('\n'))).toBe(true);
  });
});

describe('analyze + mapping: a name is replaced everywhere', () => {
  it('replaces every mention, and the full name in any case gets the same token', async () => {
    expect(await scrub('Jean Dupont called today. Dupont wants a refund. Tell jean dupont we agree.'))
      .toBe('<PERSON_1> called today. <PERSON_2> wants a refund. Tell <PERSON_1> we agree.');
  });

  it('finds a name from an earlier message, even where this one reads it as an organisation', async () => {
    const mapping = new BrowserMapping();
    await scrub('Please call Jean Dupont tomorrow.', mapping);
    expect(await scrub('Did Dupont answer?', mapping)).not.toContain('Dupont');
  });
});
