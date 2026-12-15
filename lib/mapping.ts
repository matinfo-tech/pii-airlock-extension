/**
 * BrowserMapping — in-memory reversible PII token store.
 *
 *   - the same (entityType, value) always gives the same token
 *   - with a key (token-key.ts), a token is a keyed hash of the value,
 *     `<PERSON_482913>`: the same in every tab and after a restart, as pii-airlock's
 *     stable tokens. Without one, tokens are numbered `<PERSON_1>` in this mapping.
 *   - restore() replaces all known tokens back to original values
 *
 * Lives in the content script's memory. The only copy kept elsewhere is
 * `storage.session` (RAM, dropped when the browser closes), saved per tab via the
 * background so a page reload restores the answers. Never storage.local/sync.
 * Cleared on explicit panic-clear from the popup.
 */
import { hmacSha256 } from './hmac';

// Models often echo `<PERSON_1>` as `[PERSON_1]`, so both bracket styles are
// accepted on the way back; lookup always uses the canonical `<…>` form.
const TOKEN_RE = /<([A-Z][A-Z0-9_]*_\d+)>|\[([A-Z][A-Z0-9_]*_\d+)\]/g;

/**
 * Lookup key of a value. A person written "John Smith" and "JOHN SMITH" is one
 * person: one token, restored with the first spelling seen. Other types (an
 * email, an ID) keep their exact spelling.
 */
const keyOf = (type: string, value: string) =>
  `${type}||${type === 'PERSON' ? value.toLowerCase() : value}`;

export class BrowserMapping {
  private valueToToken = new Map<string, string>(); // "john@x.com" → "<EMAIL_ADDRESS_1>"
  private tokenToValue = new Map<string, string>(); // "<EMAIL_ADDRESS_1>" → "john@x.com"
  private counters = new Map<string, number>();       // "EMAIL_ADDRESS" → 1
  private key?: Uint8Array;

  /** Fired after the mapping changed (new token, import or clear). */
  onChange?: () => void;

  /** Settles once the key is set, or known to be unavailable: wait for it before minting. */
  ready: Promise<unknown> = Promise.resolve();

  /** Mint stable tokens from now on. Tokens already minted keep their value. */
  setKey(key: Uint8Array): void {
    this.key = key;
  }

  /** Return existing token for (type, value), or mint a new one. */
  tokenFor(entityType: string, value: string): string {
    const key = keyOf(entityType, value);
    const existing = this.valueToToken.get(key);
    if (existing !== undefined) return existing;

    const token = this.key ? this.stableToken(this.key, entityType, key) : this.nextToken(entityType);
    this.valueToToken.set(key, token);
    this.tokenToValue.set(token, value);
    this.onChange?.();
    return token;
  }

  /** `<TYPE_nnnnnn>` from HMAC(key, value); rehashed while it names another value. */
  private stableToken(key: Uint8Array, entityType: string, lookup: string): string {
    for (let attempt = 0; ; attempt++) {
      const digest = hmacSha256(key, new TextEncoder().encode(`${attempt}\0${lookup}`));
      const n = new DataView(digest.buffer).getUint32(0) % 1_000_000;
      const token = `<${entityType}_${String(n).padStart(6, '0')}>`;
      if (!this.tokenToValue.has(token)) return token;
    }
  }

  private nextToken(entityType: string): string {
    const idx = (this.counters.get(entityType) ?? 0) + 1;
    this.counters.set(entityType, idx);
    return `<${entityType}_${idx}>`;
  }

  /** Original value for a known token, else undefined. */
  valueOf(token: string): string | undefined {
    return this.tokenToValue.get(token);
  }

  /** Snapshot as [type, value, token] triples, for persistence. */
  entries(): Array<[string, string, string]> {
    const out: Array<[string, string, string]> = [];
    for (const [key, token] of this.valueToToken) {
      // The key may be lower-cased (PERSON): the value as first written is kept per token.
      out.push([key.slice(0, key.indexOf('||')), this.tokenToValue.get(token)!, token]);
    }
    return out;
  }

  /** Merge a saved snapshot. Tokens minted locally win; counters move past imports. */
  load(entries: Array<[string, string, string]>): void {
    for (const [type, value, token] of entries) {
      const key = keyOf(type, value);
      if (this.valueToToken.has(key) || this.tokenToValue.has(token)) continue;
      this.valueToToken.set(key, token);
      this.tokenToValue.set(token, value);
      const n = Number(/_(\d+)>$/.exec(token)?.[1]);
      if (n > (this.counters.get(type) ?? 0)) this.counters.set(type, n);
    }
  }

  /** Replace every known token in `text` with its original value. */
  restore(text: string): string {
    return text.replace(TOKEN_RE, (match, angle?: string, square?: string) =>
      this.tokenToValue.get(`<${angle ?? square}>`) ?? match);
  }

  /**
   * Scrub `text`: replace all detected spans with tokens.
   * Tokens are assigned in left-to-right text order so numbering is predictable
   * (e.g. first email → EMAIL_ADDRESS_1, second → EMAIL_ADDRESS_2).
   * Replacement is done right-to-left to preserve char offsets.
   */
  scrub(text: string, detections: import('./detection/types').Detection[]): string {
    const sorted = [...detections].sort((a, b) => a.start - b.start);
    // Pre-assign tokens left-to-right so numbers match text order
    for (const d of sorted) this.tokenFor(d.entityType, d.value);
    // Replace right-to-left to keep earlier offsets valid
    let out = text;
    for (const d of [...sorted].reverse()) {
      const token = this.tokenFor(d.entityType, d.value);
      out = out.slice(0, d.start) + token + out.slice(d.end);
    }
    return out;
  }

  get size(): number {
    return this.tokenToValue.size;
  }

  clear(): void {
    this.valueToToken.clear();
    this.tokenToValue.clear();
    this.counters.clear();
    this.onChange?.();
  }
}
