/**
 * Stable placeholders (review item A5): the hash, the key, and a keyed mapping.
 * Fake values only.
 */
import { describe, it, expect } from 'bun:test';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { hmacSha256, sha256 } from '../lib/hmac';
import { BrowserMapping } from '../lib/mapping';
import { dayKey, masterKey, MASTER_KEY, period } from '../lib/token-key';

const hex = (b: Uint8Array) => Buffer.from(b).toString('hex');
const bytes = (s: string) => new TextEncoder().encode(s);

describe('hmacSha256', () => {
  it('RFC 4231 test cases 1 and 6 (a key longer than a block)', () => {
    expect(hex(hmacSha256(new Uint8Array(20).fill(0x0b), bytes('Hi There'))))
      .toBe('b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7');
    expect(hex(hmacSha256(new Uint8Array(131).fill(0xaa), bytes('Test Using Larger Than Block-Size Key - Hash Key First'))))
      .toBe('60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54');
  });

  it('matches node:crypto around every block boundary', () => {
    for (const n of [0, 1, 55, 56, 63, 64, 65, 119, 120, 1000]) {
      const data = randomBytes(n);
      const key = randomBytes(32);
      expect(hex(sha256(data))).toBe(createHash('sha256').update(data).digest('hex'));
      expect(hex(hmacSha256(key, data))).toBe(createHmac('sha256', key).update(data).digest('hex'));
    }
  });
});

describe('token key', () => {
  const memoryArea = () => {
    const items: Record<string, unknown> = {};
    return {
      items,
      get: async (k: string) => (k in items ? { [k]: items[k] } : {}),
      set: async (v: Record<string, unknown>) => { Object.assign(items, v); },
    };
  };

  it('creates the master key once, then reads it back', async () => {
    const area = memoryArea();
    const first = await masterKey(area);
    expect(first.length).toBe(32);
    expect(area.items[MASTER_KEY]).toMatch(/^[0-9a-f]{64}$/);
    expect(hex(await masterKey(area))).toBe(hex(first));
  });

  it('replaces a damaged master key', async () => {
    const area = memoryArea();
    area.items[MASTER_KEY] = 'not a key';
    expect((await masterKey(area)).length).toBe(32);
    expect(area.items[MASTER_KEY]).toMatch(/^[0-9a-f]{64}$/);
  });

  it('the day key changes with the local day only', () => {
    const master = new Uint8Array(32).fill(7);
    const morning = new Date(2026, 11, 15, 8, 0);
    const evening = new Date(2026, 11, 15, 23, 59);
    const next = new Date(2026, 11, 16, 0, 1);
    expect(period(morning)).toBe('2026-12-15');
    expect(hex(dayKey(master, morning))).toBe(hex(dayKey(master, evening)));
    expect(hex(dayKey(master, morning))).not.toBe(hex(dayKey(master, next)));
  });
});

describe('BrowserMapping with a key', () => {
  const key = new Uint8Array(32).fill(1);
  const keyed = () => {
    const m = new BrowserMapping();
    m.setKey(key);
    return m;
  };

  it('a value gets the same token in another tab or after a restart', () => {
    const a = keyed().tokenFor('PERSON', 'Jean Dupont');
    expect(a).toMatch(/^<PERSON_\d{6}>$/);
    expect(keyed().tokenFor('PERSON', 'Jean Dupont')).toBe(a);
    expect(keyed().tokenFor('PERSON', 'JEAN DUPONT')).toBe(a); // one person, one token
  });

  it('the order of first use does not matter, unlike numbered tokens', () => {
    const one = keyed();
    const two = keyed();
    one.tokenFor('EMAIL_ADDRESS', 'a@example.com');
    const b1 = one.tokenFor('EMAIL_ADDRESS', 'b@example.com');
    expect(two.tokenFor('EMAIL_ADDRESS', 'b@example.com')).toBe(b1);
  });

  it('a new value never takes a token already naming another value', () => {
    const taken = keyed().tokenFor('PERSON', 'Jean Dupont');
    const m = keyed();
    m.load([['PERSON', 'Marie Curie', taken]]);
    const fresh = m.tokenFor('PERSON', 'Jean Dupont');
    expect(fresh).not.toBe(taken);
    expect(m.restore(`${taken} and ${fresh}`)).toBe('Marie Curie and Jean Dupont');
  });

  it('another key gives other tokens: placeholders are unlinkable across days', () => {
    const other = new BrowserMapping();
    other.setKey(new Uint8Array(32).fill(2));
    expect(other.tokenFor('PERSON', 'Jean Dupont')).not.toBe(keyed().tokenFor('PERSON', 'Jean Dupont'));
  });

  it('restores its tokens, in both bracket styles', () => {
    const m = keyed();
    const token = m.tokenFor('EMAIL_ADDRESS', 'jane.roe@example.com');
    const square = token.replace('<', '[').replace('>', ']');
    expect(m.restore(`mail ${token} or ${square}`)).toBe('mail jane.roe@example.com or jane.roe@example.com');
  });
});
