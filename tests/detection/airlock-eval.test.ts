/**
 * Gate on pii-airlock's labeled corpora (tests/airlock-eval/score.ts). The floors in
 * tests/fixtures/airlock-eval/thresholds.json are the measured level: a change may
 * raise them, never lower them. `bun run eval -v` lists every miss.
 *
 * holdout was written without sight of the rules: fix what it shows in general
 * terms, never by listing its words (as in pii-airlock).
 */
import { describe, it, expect, beforeAll } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CORPORA, DIR, load, rates, score, type CorpusName } from '../airlock-eval/score';
import { applySettings, DEFAULT_SETTINGS } from '../../lib/policy';

interface Floor {
  hidden: number;
  clean: number;
  max_extra_per_1k: number;
  intact: number;
}
const floors = JSON.parse(readFileSync(join(DIR, 'thresholds.json'), 'utf8')) as Record<CorpusName, Floor>;

beforeAll(() => applySettings(DEFAULT_SETTINGS));

describe('pii-airlock corpora', () => {
  for (const name of Object.keys(CORPORA) as CorpusName[]) {
    it(name, async () => {
      const x = rates(await score(load(name)));
      const floor = floors[name];
      expect(x.hidden).toBeGreaterThanOrEqual(floor.hidden);
      expect(x.clean).toBeGreaterThanOrEqual(floor.clean);
      expect(x.extraPer1k).toBeLessThanOrEqual(floor.max_extra_per_1k);
      expect(x.intact).toBeGreaterThanOrEqual(floor.intact);
    });
  }
});
