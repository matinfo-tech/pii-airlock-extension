/** Runtime message types shared by content script, background and popup. */
export const MSG = {
  /** content → background: add `count` to the lifetime scrub counter. */
  SCRUBBED: 'PII_SCRUBBED',
  /** content → background: protection state of this page ('on' | 'warn' | 'off'). */
  HEALTH: 'PII_HEALTH',
  /** popup → content: report protection status of this tab. */
  STATUS: 'PII_STATUS',
  /** options → hosts: model installed/removed; drop cached NER state. */
  NER_RESET: 'pii-airlock:ner:reset',
  /** popup → content: wipe in-memory token mapping. */
  PANIC_CLEAR: 'PANIC_CLEAR',
  /** content → background: load this tab's saved token mapping. */
  MAP_LOAD: 'PII_MAP_LOAD',
  /** content → background: save this tab's token mapping (storage.session). */
  MAP_SAVE: 'PII_MAP_SAVE',
  /** content → background: today's key for stable tokens (token-key.ts). */
  TOKEN_KEY: 'PII_TOKEN_KEY',
  /** content → background: is the names model installed? Answered from the cache, without loading it. */
  NER_STATUS: 'pii-airlock:ner:status',
  /** names model's page → background: unused for NER_IDLE_MS, close me. */
  NER_IDLE: 'pii-airlock:ner:idle',
} as const;
