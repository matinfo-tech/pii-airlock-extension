/**
 * Leak regressions in a real browser. Every assertion is on what the fake
 * backend RECEIVED, never on the DOM.
 */
import { test, expect, type Harness } from './fixtures';

const EMAIL = 'jane.roe@example.com';
const AUTO = { mode: 'auto', overrides: {} };

async function type(h: Harness, text: string) {
  await h.page.click('#prompt-textarea');
  await h.page.keyboard.type(text);
}
const none = (h: Harness) => h.page.waitForTimeout(2500).then(() => h.sent);
function noRaw(sent: string[]) {
  for (const body of sent) expect(body).not.toContain(EMAIL);
}

test('default (auto): Enter is intercepted before ProseMirror, a token is sent, never the email', async ({ h }) => {
  await type(h, `mail me at ${EMAIL} please`);
  await h.page.keyboard.press('Enter');
  await expect.poll(() => h.sent.length, { timeout: 8000 }).toBe(1);
  noRaw(h.sent);
  expect(h.sent[0]).toMatch(/<EMAIL_ADDRESS_\d+>/);
});

test('review mode: Esc cancels, nothing is sent', async ({ h }) => {
  await h.setSettings({ mode: 'review' });
  await type(h, `mail ${EMAIL}`);
  await h.page.keyboard.press('Enter');
  await h.page.waitForTimeout(1000);
  await h.page.keyboard.press('Escape');
  noRaw(await none(h));
  expect(h.sent.length).toBe(0);
});

test('mode off: the guard steps aside and the page sends as usual', async ({ h }) => {
  await h.setSettings({ mode: 'off' });
  await type(h, `mail ${EMAIL}`);
  await h.page.keyboard.press('Enter');
  await expect.poll(() => h.sent.length, { timeout: 8000 }).toBe(1);
  expect(h.sent[0]).toContain(EMAIL);
});

test('auto-scrub: Enter sends a token, never the email', async ({ h }) => {
  await h.setSettings(AUTO);
  await type(h, `mail me at ${EMAIL} please`);
  await h.page.keyboard.press('Enter');
  await expect.poll(() => h.sent.length, { timeout: 8000 }).toBe(1);
  noRaw(h.sent);
  expect(h.sent[0]).toMatch(/<EMAIL_ADDRESS_\d+>/);
});

for (const combo of ['Control+Enter', 'Meta+Enter']) {
  test(`A2: ${combo} is intercepted`, async ({ h }) => {
    await h.setSettings(AUTO);
    await type(h, `mail ${EMAIL}`);
    await h.page.keyboard.press(combo);
    await expect.poll(() => h.sent.length, { timeout: 8000 }).toBe(1);
    noRaw(h.sent);
  });
}

test('send button click is intercepted', async ({ h }) => {
  await h.setSettings(AUTO);
  await type(h, `mail ${EMAIL}`);
  await h.page.click('#send');
  await expect.poll(() => h.sent.length, { timeout: 8000 }).toBe(1);
  noRaw(h.sent);
});

test('A4: composer remount does not open a gap', async ({ h }) => {
  await h.setSettings(AUTO);
  await h.page.evaluate(() => (window as unknown as { __remount(): void }).__remount());
  // Immediately — no waiting for any observer debounce.
  await type(h, `mail ${EMAIL}`);
  await h.page.keyboard.press('Enter');
  await expect.poll(() => h.sent.length, { timeout: 8000 }).toBe(1);
  noRaw(h.sent);
});

test('A3: edit-message box is guarded', async ({ h }) => {
  await h.page.fill('#edit', `contact ${EMAIL}`);
  await h.page.focus('#edit');
  await h.page.keyboard.press('Enter');
  await expect.poll(() => h.sent.length, { timeout: 8000 }).toBe(1);
  noRaw(h.sent);
  expect(h.sent[0]).toMatch(/<EMAIL_ADDRESS_\d+>/);
});

test('A1: the Save button of an edit box sends a token, never the email', async ({ h }) => {
  await h.page.fill('#edit2', `contact ${EMAIL}`);
  await h.page.click('#edit-save');
  await expect.poll(() => h.sent.length, { timeout: 8000 }).toBe(1);
  noRaw(h.sent);
  expect(h.sent[0]).toMatch(/<EMAIL_ADDRESS_\d+>/);
});

test('A8: triple Enter sends once', async ({ h }) => {
  await h.setSettings(AUTO);
  await type(h, `mail ${EMAIL}`);
  await h.page.keyboard.press('Enter');
  await h.page.keyboard.press('Enter');
  await h.page.keyboard.press('Enter');
  await h.page.waitForTimeout(3000);
  expect(h.sent.length).toBe(1);
  noRaw(h.sent);
});

test('a name replaced in one message is replaced in the next, also on its own', async ({ h }) => {
  await h.setSettings(AUTO);
  await type(h, 'Please call Jean Dupont tomorrow.');
  await h.page.keyboard.press('Enter');
  await expect.poll(() => h.sent.length, { timeout: 8000 }).toBe(1);
  await h.page.waitForTimeout(800); // composer cleared, mapping saved

  await type(h, 'Did Dupont answer? Tell jean dupont thanks.');
  await h.page.keyboard.press('Enter');
  await expect.poll(() => h.sent.length, { timeout: 8000 }).toBe(2);
  for (const body of h.sent) expect(body.toLowerCase()).not.toContain('dupont');
  const first = /<PERSON_\d+>/.exec(h.sent[0]!)![0];
  expect(h.sent[1]).toContain(first); // "jean dupont": the same person, the same token
});

test('clean text still sends', async ({ h }) => {
  await type(h, 'hello there');
  await h.page.keyboard.press('Enter');
  await expect.poll(() => h.sent.length, { timeout: 5000 }).toBe(1);
  expect(h.sent[0]).toContain('hello there');
});

test('Shift+Enter is a newline, not a send', async ({ h }) => {
  await type(h, 'line one');
  await h.page.keyboard.press('Shift+Enter');
  await h.page.keyboard.type('line two');
  await h.page.waitForTimeout(1000);
  expect(h.sent.length).toBe(0);
});
