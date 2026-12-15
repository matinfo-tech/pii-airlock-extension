import {
  NER_DETECT_OFFSCREEN,
  isNerDetectRequest,
  type NerDetectResponse,
} from '../lib/detection/ner-messages';
import { MSG } from '../lib/messages';
import { t } from '../lib/i18n';
import { dayKey, masterKey } from '../lib/token-key';
import { isInstalled } from '../lib/ner-model';

/**
 * Minimal typing for the MV3 offscreen APIs (not in webextension-polyfill).
 * Present on Chrome/Edge; absent on Firefox MV2.
 */
interface OffscreenApi {
  offscreen?: {
    createDocument(opts: { url: string; reasons: string[]; justification: string }): Promise<void>;
    closeDocument(): Promise<void>;
  };
  runtime: {
    getContexts(filter: { contextTypes: string[]; documentUrls: string[] }): Promise<unknown[]>;
  };
}
const chromeApi = (globalThis as { chrome?: OffscreenApi }).chrome;
const hasOffscreen = !!chromeApi?.offscreen;

// runtime.getURL is typed against generated public paths; our model/wasm dirs
// are copied from public/ at build time, so cast through the loose path type.
const url = (p: string) => browser.runtime.getURL(p as never);

let offscreenReady: Promise<void> | null = null;
/** The model's page being closed: a request waits for it, then opens a new one. */
let closing: Promise<void> | null = null;
/** Model requests this background is relaying: the page is not closed under them. */
let inflight = 0;

/** Create the offscreen document once (idempotent across service-worker restarts). */
async function ensureOffscreen(): Promise<void> {
  if (!offscreenReady) {
    offscreenReady = (async () => {
      const docUrl = url('offscreen.html');
      const existing = await chromeApi!.runtime.getContexts({
        contextTypes: ['OFFSCREEN_DOCUMENT'],
        documentUrls: [docUrl],
      });
      if (existing.length === 0) {
        await chromeApi!.offscreen!.createDocument({
          url: docUrl,
          reasons: ['WORKERS'],
          justification: 'Run the local PII NER model, on worker threads, off the page.',
        });
      }
    })().catch((e) => {
      offscreenReady = null; // allow retry on next request
      throw e;
    });
  }
  return offscreenReady;
}

async function detectViaOffscreen(text: string, lang: string): Promise<NerDetectResponse> {
  await ensureOffscreen();
  const res = (await browser.runtime.sendMessage({
    type: NER_DETECT_OFFSCREEN,
    text,
    lang,
  })) as NerDetectResponse | undefined;
  return { detections: res?.detections ?? [], installed: res?.installed === true };
}

/**
 * Firefox MV2 has no offscreen API, but its persistent background page can host
 * the same extension page in a hidden iframe. One code path (offscreen.html)
 * for both browsers keeps transformers OUT of the background bundle.
 */
function ensureFrame(): Promise<void> {
  if (!frameReady) {
    frameReady = new Promise<void>((resolve, reject) => {
      const f = document.createElement('iframe');
      frame = f;
      f.style.display = 'none';
      f.src = url('offscreen.html');
      f.onload = () => resolve();
      f.onerror = () => { frameReady = null; reject(new Error('ner frame failed')); };
      document.body.appendChild(f);
    });
  }
  return frameReady;
}
let frameReady: Promise<void> | null = null;
let frame: HTMLIFrameElement | null = null;

async function detect(text: string, lang: string): Promise<NerDetectResponse> {
  inflight++;
  try {
    if (closing) await closing;
    if (hasOffscreen) return await detectViaOffscreen(text, lang);
    await ensureFrame();
    const res = (await browser.runtime.sendMessage({
      type: NER_DETECT_OFFSCREEN,
      text,
      lang,
    })) as NerDetectResponse | undefined;
    return { detections: res?.detections ?? [], installed: res?.installed === true };
  } finally {
    inflight--;
  }
}

/**
 * Close the model's page (it asked: unused for NER_IDLE_MS), unless a request is on
 * its way to it. Closing the page is what frees the model's memory.
 */
function closeModelPage(): void {
  if (inflight > 0 || closing) return;
  if (hasOffscreen) {
    offscreenReady = null;
    closing = chromeApi!.offscreen!.closeDocument().catch(() => {});
  } else {
    frame?.remove();
    frame = null;
    frameReady = null;
    closing = Promise.resolve();
  }
  void closing.finally(() => { closing = null; });
}

export default defineBackground(() => {
  /**
   * Tabs already open at install/update have no content script until reload,
   * so they would be unprotected. Inject into matching tabs right away.
   * MV3: scripting.executeScript (needs the `scripting` permission).
   * MV2 (Firefox): tabs.executeScript. Best effort: a failure leaves the popup's
   * "reload this page" hint as the fallback.
   */
  async function injectIntoOpenTabs(): Promise<void> {
    const cs = browser.runtime.getManifest().content_scripts?.[0];
    if (!cs?.js?.length || !cs.matches?.length) return;
    const tabs = await browser.tabs.query({ url: cs.matches });
    const g = globalThis as {
      chrome?: { scripting?: { executeScript(o: { target: { tabId: number }; files: string[] }): Promise<unknown> } };
    };
    await Promise.all(
      tabs.map(async (tb) => {
        if (tb.id === undefined) return;
        try {
          if (g.chrome?.scripting) {
            await g.chrome.scripting.executeScript({ target: { tabId: tb.id }, files: cs.js! });
          } else {
            for (const file of cs.js!) await browser.tabs.executeScript(tb.id, { file });
          }
        } catch { /* discarded/restricted tab: popup hint covers it */ }
      }),
    );
  }

  // Defaults on FRESH INSTALL only, and never over existing values. 'update'
  // (extension or browser) must not reset the user's settings.
  browser.runtime.onInstalled.addListener(async ({ reason }) => {
    if (reason === 'install' || reason === 'update') void injectIntoOpenTabs();
    if (reason !== 'install') return;
    const existing = await browser.storage.sync.get(['mode', 'overrides']);
    await browser.storage.sync.set({
      mode: existing.mode ?? 'auto',
      overrides: existing.overrides ?? {},
    });
  });

  // Counter lives in storage.local and is updated here, in one place, so
  // concurrent tabs can't lose increments (the old get+set ran in each tab).
  let counterQueue: Promise<void> = Promise.resolve();
  const addToCounter = (n: number) => {
    counterQueue = counterQueue.then(async () => {
      const { scrubCount = 0 } = await browser.storage.local.get('scrubCount');
      await browser.storage.local.set({ scrubCount: (scrubCount as number) + n });
    }).catch(() => {});
  };

  browser.runtime.onMessage.addListener((msg, sender) => {
    const m = msg as { type?: string; count?: number; state?: string };
    if (m?.type === MSG.SCRUBBED && typeof m.count === 'number') {
      addToCounter(m.count);
    } else if (m?.type === MSG.HEALTH && sender.tab?.id !== undefined) {
      const tabId = sender.tab.id;
      const state = m.state === 'warn' || m.state === 'off' ? m.state : 'on';
      // Only warn recolours the icon: "protected" is shown on the composer itself.
      const path = Object.fromEntries([16, 32, 48].map((n) => [n, state === 'warn' ? `/icon-state/warn-${n}.png` : `/icon/${n}.png`]));
      void browser.action.setIcon({ tabId, path: path as never }).catch(() => {});
      void browser.action.setTitle({
        tabId,
        title: state === 'warn' ? t('badgeNoComposer') : `${t('appName')}: ${t(state === 'on' ? 'popActive' : 'popOff')}`,
      });
    }
    return false;
  });

  // Token mapping per tab in storage.session (RAM only, gone when the browser
  // closes), so a reload still shows the real values in the answers. Unavailable
  // session storage degrades to the page's own memory.
  const mapKey = (tabId: number) => `map:${tabId}`;
  type SessionArea = {
    get(k: string): Promise<Record<string, unknown>>;
    set(v: Record<string, unknown>): Promise<void>;
    remove(k: string): Promise<void>;
  };
  const session = () => (browser.storage as unknown as { session?: SessionArea }).session;
  browser.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    const m = msg as { type?: string; entries?: unknown };
    const tabId = sender.tab?.id;
    if ((m?.type !== MSG.MAP_LOAD && m?.type !== MSG.MAP_SAVE) || tabId === undefined) return false;
    void (async () => {
      const area = session();
      try {
        if (m.type === MSG.MAP_SAVE) {
          if (Array.isArray(m.entries) && m.entries.length) await area?.set({ [mapKey(tabId)]: m.entries });
          else await area?.remove(mapKey(tabId));
          sendResponse({ ok: true });
        } else {
          const got = await area?.get(mapKey(tabId));
          sendResponse({ entries: got?.[mapKey(tabId)] ?? [] });
        }
      } catch {
        sendResponse({ entries: [] });
      }
    })();
    return true;
  });
  browser.tabs.onRemoved.addListener((tabId) => {
    void session()?.remove(mapKey(tabId)).catch(() => {});
  });

  // Today's key for stable tokens. Only the background reads or creates the master
  // key, one request at a time, so tabs opened together never create two.
  let keyQueue: Promise<unknown> = Promise.resolve();
  browser.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if ((msg as { type?: string })?.type !== MSG.TOKEN_KEY || !sender.tab) return false;
    const next = keyQueue.then(() => masterKey(browser.storage.local));
    keyQueue = next.catch(() => {});
    next.then(
      (master) => sendResponse({ key: [...dayKey(master)] }),
      () => sendResponse({}),
    );
    return true;
  });

  // Whether the names model is installed: the extension's own cache, read here
  // without starting the offscreen document or loading the model.
  browser.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if ((msg as { type?: string })?.type !== MSG.NER_STATUS) return false;
    isInstalled().then(
      (installed) => sendResponse({ installed }),
      () => sendResponse({ installed: false }),
    );
    return true;
  });

  browser.runtime.onMessage.addListener((msg) => {
    if ((msg as { type?: string })?.type === MSG.NER_IDLE) closeModelPage();
    return false;
  });

  // Layer 3 NER dispatch from content scripts. Always fail-open to [].
  browser.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!isNerDetectRequest(msg)) return false;
    void (async () => {
      let res: NerDetectResponse = { detections: [] };
      try {
        res = await detect(msg.text, msg.lang);
      } catch (e) {
        console.warn('[pii-airlock] names model request failed:', e);
      }
      sendResponse(res satisfies NerDetectResponse);
    })();
    return true; // async sendResponse
  });
});
