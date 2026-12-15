/**
 * The secret behind stable placeholders, as pii-airlock's `token_key.py`.
 *
 * A placeholder is a keyed hash of its value (`<PERSON_482913>`, mapping.ts): the
 * same person gets the same placeholder in every tab and after a browser restart,
 * and a new person never takes an old one's number. Numbered placeholders restarted
 * at `_1` in each tab and after each restart, so in a continued conversation the
 * model saw two people as one, and the answers were shown with the wrong name.
 *
 * The install's random master key stays in the background's `storage.local`. Tabs
 * get only the key of the day, derived from it: placeholders are stable within a
 * day and unlinkable across days, so the chat site cannot follow one person across
 * all your conversations, and without the key a placeholder says nothing of its
 * value. "Clear session data" deletes the master key.
 */
import { hmacSha256 } from './hmac';

export const MASTER_KEY = 'tokenKey';

/** Local calendar day, "2026-12-15": the period a day key covers. */
export function period(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function dayKey(master: Uint8Array, now: Date = new Date()): Uint8Array {
  return hmacSha256(master, new TextEncoder().encode(`pii-airlock tokens ${period(now)}`));
}

const toHex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const fromHex = (s: string) => new Uint8Array(s.match(/../g)!.map((h) => parseInt(h, 16)));

interface LocalArea {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

/** The master key, created on first use. A missing or damaged one is replaced. */
export async function masterKey(area: LocalArea): Promise<Uint8Array> {
  const saved = (await area.get(MASTER_KEY))[MASTER_KEY];
  if (typeof saved === 'string' && /^[0-9a-f]{64}$/.test(saved)) return fromHex(saved);
  const key = crypto.getRandomValues(new Uint8Array(32));
  await area.set({ [MASTER_KEY]: toHex(key) });
  return key;
}
