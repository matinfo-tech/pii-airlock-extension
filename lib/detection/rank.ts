/**
 * Which of two overlapping findings names the text. Fail closed: a type the policy
 * replaces outranks a type it only flags (places and organisations by default),
 * whatever the scores, so a name is never downgraded to a notice. Then the higher
 * score wins.
 */

/** True for entity types the policy replaces. Injected so this stays policy-free. */
export type Replaced = (entityType: string) => boolean;

interface Ranked {
  entityType: string;
  score: number;
}

/** -1, 0 or 1 as `a` ranks below, level with or above `b`. */
export function compareRank(a: Ranked, b: Ranked, replaced?: Replaced): number {
  const ra = replaced?.(a.entityType) ? 1 : 0;
  const rb = replaced?.(b.entityType) ? 1 : 0;
  if (ra !== rb) return ra > rb ? 1 : -1;
  return Math.sign(a.score - b.score);
}
