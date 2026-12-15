declare const chrome: {
  storage: { sync: { set(v: unknown): Promise<void> }; session: { clear(): Promise<void> } };
};
import { test as base, chromium, type BrowserContext, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const EXT = resolve('.output-e2e/chrome-mv3');

interface Cfg {
  site: string;
  page: string;
  /** Selector that exists once the fixture editor is mounted. */
  ready: string;
  /** Served scripts: URL path → built file. */
  scripts: Record<string, string>;
}

const PAGE = `<!doctype html><html><body>
<div id="log"></div>
<div id="editor"></div>
<textarea id="edit" placeholder="edit message"></textarea>
<button id="send" data-testid="send-button" aria-label="Send prompt">Send</button>
<div id="edit-box"><textarea id="edit2" placeholder="edit an earlier message"></textarea><div><button id="edit-cancel">Cancel</button><button id="edit-save">Save</button></div></div>
<script src="/pm-app.js"></script>
</body></html>`;

const LEXICAL_PAGE = `<!doctype html><html><body>
<div id="log"></div>
<div id="lexical-root" contenteditable="true" role="textbox" data-lexical-editor="true" aria-label="Ask anything…"></div>
<script src="/lexical-app.js"></script>
</body></html>`;

const CHATGPT: Cfg = {
  site: 'https://chatgpt.com',
  page: PAGE,
  ready: '#prompt-textarea',
  scripts: { '/pm-app.js': 'e2e/.dist/pm-app.js' },
};
const PERPLEXITY: Cfg = {
  site: 'https://www.perplexity.ai',
  page: LEXICAL_PAGE,
  ready: '#lexical-root',
  scripts: { '/lexical-app.js': 'e2e/.dist/lexical-app.js' },
};

export interface Harness {
  context: BrowserContext;
  page: Page;
  /** Raw bodies the fake backend received. */
  sent: string[];
  /** Write extension settings (as the options page would). */
  setSettings(s: Record<string, unknown>): Promise<void>;
  /** What a browser restart does to the extension: session storage dropped, page reloaded. */
  restartSession(): Promise<void>;
}

async function run(cfg: Cfg, use: (h: Harness) => Promise<void>) {
  const SITE = cfg.site;
  {
    const dir = mkdtempSync(join(tmpdir(), 'pii-e2e-'));
    const context = await chromium.launchPersistentContext(dir, {
      headless: false,
      args: [
        '--headless=new',
        `--disable-extensions-except=${EXT}`,
        `--load-extension=${EXT}`,
      ],
    });
    const sent: string[] = [];
    await context.route(`${SITE}/**`, async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/send') {
        sent.push(route.request().postData() ?? '');
        return route.fulfill({ status: 200, body: 'ok' });
      }
      const script = cfg.scripts[url.pathname];
      if (script) {
        return route.fulfill({ contentType: 'text/javascript', body: readFileSync(script, 'utf8') });
      }
      return route.fulfill({ contentType: 'text/html', body: cfg.page });
    });
    const page = await context.newPage();
    await page.goto(`${SITE}/`);
    await page.waitForSelector(cfg.ready);
    // content script runs at document_idle; give interceptor time to attach
    await page.waitForTimeout(1500);
    const worker = async () => context.serviceWorkers()[0] ?? context.waitForEvent('serviceworker');
    const setSettings = async (s: Record<string, unknown>) => {
      await (await worker()).evaluate((v) => chrome.storage.sync.set(v), s);
      await page.waitForTimeout(300);
    };
    const restartSession = async () => {
      await (await worker()).evaluate(() => chrome.storage.session.clear());
      await page.reload();
      await page.waitForSelector(cfg.ready);
      await page.waitForTimeout(1500);
    };
    await use({ context, page, sent, setSettings, restartSession });
    await context.close();
  }
}

export const test = base.extend<{ h: Harness; lx: Harness }>({
  h: async ({}, use) => run(CHATGPT, use),
  lx: async ({}, use) => run(PERPLEXITY, use),
});
export { expect } from '@playwright/test';
