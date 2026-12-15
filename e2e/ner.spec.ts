/**
 * Phase 3 in a real Chromium: no network before opt-in; after the user clicks
 * "Download", the pinned model is fetched, verified and used to catch a name no
 * list contains. HF is served from .cache/ner-model (bun run fetch:ner --model).
 */
import { test, expect } from './fixtures';
import { startModelServer } from './model-server';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

declare const chrome: { runtime: { getContexts(f: { contextTypes: string[] }): Promise<unknown[]> } };

const MODEL_DIR = '.cache/ner-model';
const NAME = 'Oluwaseun Adeyemi-Okonkwo';
const AUTO = { mode: 'auto', overrides: {} };

async function extensionId(h: { context: import('@playwright/test').BrowserContext }) {
  let [sw] = h.context.serviceWorkers();
  sw ??= await h.context.waitForEvent('serviceworker');
  return new URL(sw.url()).host;
}

test('no request to the model host before opt-in; names fall back to L1+L2', async ({ h }) => {
  const hf: string[] = [];
  h.context.on('request', (r) => { if (/huggingface\.co|hf\.co/.test(r.url())) hf.push(r.url()); });
  await h.setSettings(AUTO);
  await h.page.click('#prompt-textarea');
  await h.page.keyboard.type(`please ask ${NAME} to call back`);
  await h.page.keyboard.press('Enter');
  await h.page.waitForTimeout(3000);
  expect(hf).toEqual([]);
});

test('opt-in: download is verified, then an unlisted name is scrubbed', async ({ h }) => {
  test.skip(!existsSync(join(MODEL_DIR, 'onnx/model_quantized.onnx')), 'run: bun run fetch:ner --model');
  test.setTimeout(180_000);
  const hf: string[] = [];
  const srv = await startModelServer(MODEL_DIR, hf);
  const id = await extensionId(h);
  const opts = await h.context.newPage();
  await opts.goto(`chrome-extension://${id}/options.html`);
  expect(hf).toEqual([]); // opening the page requests nothing
  // Extension pages are cross-origin isolated (the model's threads need it), and the
  // download below still works under it.
  expect(await opts.evaluate(() => crossOriginIsolated)).toBe(true);
  await opts.getByRole('button', { name: /Download model/ }).click();
  await expect(opts.getByText(/Installed/)).toBeVisible({ timeout: 120_000 });
  expect(hf.length).toBe(4);
  srv.close();
  expect(hf.every((u) => /\/resolve\/263e82c06569c8c2ac46238a7ae5107598934234\//.test(u))).toBe(true);

  const popup = await h.context.newPage();
  await popup.goto(`chrome-extension://${id}/popup.html`);
  await expect(popup.getByText('Better name detection enabled')).toBeVisible();
  await popup.close();

  await h.setSettings(AUTO);
  await h.page.bringToFront();
  // A fresh page: the model is installed but not loaded. The very first Enter
  // waits for it ("Checking…") instead of sending with the short budget.
  // fill() then Enter at once: no typing time for the model to load in.
  await h.page.reload();
  await h.page.waitForTimeout(1000); // the content script has asked whether it is installed
  h.sent.length = 0;
  await h.page.fill('#prompt-textarea', `please ask ${NAME} to call back`);
  await h.page.press('#prompt-textarea', 'Enter');
  await expect.poll(() => h.sent.length, { timeout: 60_000 }).toBeGreaterThan(0);
  expect(h.sent.join('')).toMatch(/<PERSON_\d+>/);
  expect(h.sent.join('')).not.toContain('Adeyemi');

  // Unused for a while (3 s in the e2e build), the model's page is closed, which
  // frees the model. The next send opens it again and still waits for it.
  const sw = h.context.serviceWorkers()[0]!;
  const modelPages = () =>
    sw.evaluate(async () => (await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })).length);
  await expect.poll(modelPages, { timeout: 20_000 }).toBe(0);
  h.sent.length = 0;
  await h.page.fill('#prompt-textarea', `and tell ${NAME} the time`);
  await h.page.press('#prompt-textarea', 'Enter');
  await expect.poll(() => h.sent.length, { timeout: 60_000 }).toBeGreaterThan(0);
  expect(h.sent.join('')).toMatch(/<PERSON_\d+>/);
  expect(h.sent.join('')).not.toContain('Adeyemi');
});
