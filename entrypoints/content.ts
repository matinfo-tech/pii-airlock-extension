import { resolveAdapter } from '../lib/adapters';
import { SendGuard } from '../lib/intercept';
import { applySettings, currentSettings, isActive } from '../lib/policy';
import { setLists, type Lists } from '../lib/lists';
import { setNerModelOn, setNerTransport, warmNer } from '../lib/detection/ner-client';
import { NER_DETECT, type NerDetectResponse } from '../lib/detection/ner-messages';
import { MSG } from '../lib/messages';
import { BrowserMapping } from '../lib/mapping';
import { startRestore } from '../lib/restore';
import { shield } from '../lib/ui/components';

/** Chat apps that live inside another site's iframe: the only subframes we run in. */
const FRAMED_HOSTS = new Set(['euria.infomaniak.com']);

export default defineContentScript({
  matches: [
    'https://chatgpt.com/*',
    'https://chat.openai.com/*',
    'https://claude.ai/*',
    'https://gemini.google.com/*',
    'https://copilot.microsoft.com/*',
    'https://copilot.cloud.microsoft/*',
    'https://m365.cloud.microsoft/*',
    'https://*.perplexity.ai/*',
    'https://poe.com/*',
    'https://*.mistral.ai/*',
    // Infomaniak Euria: the app is an iframe inside ksuite.infomaniak.com/<id>/euria
    // (and also opens top-level). Hence allFrames below.
    'https://euria.infomaniak.com/*',
  ],
  // Needed for Euria only (framed by kSuite). Other hosts bail out in subframes
  // below, so same-origin iframes on chatgpt.com etc. never get a second guard.
  allFrames: true,
  main(ctx) {
    if (window !== window.top && !FRAMED_HOSTS.has(location.hostname)) return;
    // This script is "orphaned" when the extension is reloaded/updated/removed:
    // its extension APIs die but its page UI and listeners would stay, showing
    // "Protected" on a field nothing protects (a replacement script is injected
    // by the background, or the popup asks for a reload). Retire it: remove the
    // UI, the send listeners and the restorer, and stop all timers.
    let retired = false;
    let stopRestore: (() => void) | undefined;
    const retire = () => {
      if (retired) return;
      retired = true;
      stopRestore?.();
      guard.destroy();
      // In a framed chat (Euria inside kSuite) nothing replaces this script: the
      // background re-injects into top-level tabs only (finding frames would need
      // the webNavigation permission). Say so on the field; a click reloads just
      // this frame, which gets a fresh script. Top-level tabs get a replacement.
      shield.setProtection(window !== window.top ? 'stale' : null);
    };
    ctx.onInvalidated(retire);
    // Fallback where WXT's invalidation signal is missed: runtime.id disappears.
    ctx.setInterval(() => { if (!browser.runtime?.id) retire(); }, 2000);

    // Route Layer 3 NER to the background (→ offscreen on Chrome, direct on
    // Firefox). Fail-open: any messaging error yields [] so L1+L2 still run.
    setNerTransport(async (text, lang) => {
      try {
        const res = (await browser.runtime.sendMessage({
          type: NER_DETECT,
          text,
          lang,
        })) as NerDetectResponse | undefined;
        // Every reply says whether the model is installed: from then on a send waits for it.
        if (res) setNerModelOn(res.installed === true);
        return res?.detections ?? [];
      } catch {
        return [];
      }
    });

    // Whether the names model is installed, known before it is loaded: a send made
    // while it starts then waits for it ("Checking…") instead of going without it.
    const askNerStatus = () => {
      browser.runtime.sendMessage({ type: MSG.NER_STATUS }).then(
        (res) => { if (res) setNerModelOn((res as { installed?: boolean }).installed === true); },
        () => {},
      );
    };
    askNerStatus();

    // Warm the names model when the user starts composing (not on page load),
    // so the first send does not hit a cold model. No-op if not installed.
    let lastWarm = 0;
    document.addEventListener('focusin', (e) => {
      const t = e.target as HTMLElement | null;
      if (!t || !(t.isContentEditable || t.tagName === 'TEXTAREA')) return;
      if (Date.now() - lastWarm < 60_000) return;
      lastWarm = Date.now();
      askNerStatus();
      warmNer();
    }, true);

    // Settings: mode + overrides + per-site switch in sync; pause + lists in
    // local (lists hold the user's own sensitive values: never sync them).
    const host = location.hostname;
    const loadSettings = async () => {
      const sync = await browser.storage.sync.get({ mode: 'auto', overrides: {}, sitesOff: [], confirmAfterSend: true });
      const local = await browser.storage.local.get({ pausedUntil: 0, lists: undefined });
      applySettings({
        mode: sync.mode as string,
        overrides: sync.overrides as Record<string, never>,
        siteOff: (sync.sitesOff as string[]).includes(host),
        confirmAfterSend: sync.confirmAfterSend !== false,
        pausedUntil: local.pausedUntil as number,
      });
      setLists(local.lists as Partial<Lists> | undefined);
    };
    const loadingSettings = loadSettings();

    const adapter = resolveAdapter();

    // Persistent scrub counter for the popup. storage.local (not sync: no point
    // syncing a counter) and updated in the background to avoid get+set races
    // between tabs.
    // Token store shared by the send guard (mints) and the restorer (reads).
    // Persisted per tab through the background so reloads keep numbering.
    const mapping = new BrowserMapping();
    // Today's key for stable tokens; a send waits for it. Without an answer (no
    // background), tokens are numbered in this tab, as before.
    const fetchKey = () => {
      const asked = browser.runtime
        .sendMessage({ type: MSG.TOKEN_KEY })
        .then((res: { key?: number[] } | undefined) => {
          if (res?.key?.length === 32) mapping.setKey(new Uint8Array(res.key));
        })
        .catch(() => {});
      mapping.ready = Promise.race([asked, new Promise((r) => setTimeout(r, 2000))]);
    };
    fetchKey();
    let saveTimer: ReturnType<typeof setTimeout> | undefined;
    mapping.onChange = () => {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        browser.runtime.sendMessage({ type: MSG.MAP_SAVE, entries: mapping.entries() }).catch(() => {});
      }, 300);
    };
    const restoring = browser.runtime
      .sendMessage({ type: MSG.MAP_LOAD })
      .then((res: { entries?: Array<[string, string, string]> } | undefined) => {
        const saved = mapping.onChange;
        mapping.onChange = undefined; // loading is not a change worth saving
        mapping.load(res?.entries ?? []);
        mapping.onChange = saved;
      })
      .catch(() => {});
    void restoring.then(() => {
      if (retired) return;
      if (document.body) stopRestore = startRestore(mapping);
      else document.addEventListener('DOMContentLoaded', () => { if (!retired) stopRestore = startRestore(mapping); }, { once: true });
    });

    const guard = new SendGuard(adapter, {
      mapping,
      onScrub: (count) => {
        browser.runtime.sendMessage({ type: MSG.SCRUBBED, count }).catch(() => {});
      },
      onListChange: (lists) => {
        void browser.storage.local.set({ lists });
      },
    });
    // Stateless: listeners live on `document`, so SPA remounts cannot open a gap.
    guard.install();

    // Focusing the chat box shows the full "Protected" label again for a moment.
    document.addEventListener('focusin', (e) => {
      if (retired) return;
      const c = adapter.findComposer();
      if (c && e.target instanceof Node && c.contains(e.target)) shield.reveal();
    }, true);

    // Health: does this page actually have a composer we can protect? A broken
    // selector otherwise fails silently while the popup claims "Active".
    // "Protected" is shown where the user types: a status tab on the composer's
    // top border (on, or paused = NOT protected). The toolbar icon only changes
    // for warn = enabled but no composer found, the one case with no field to mark.
    let lastState: string | null = null;
    let settled = false; // false during the SPA mount grace period
    const reportState = () => {
      if (retired) return;
      if (adapter.isChatPage?.() === false) {
        // Matched host but not a chat page (e.g. M365 home): stay inert, no warn icon.
        // The guard checks the gate per event; this clears what it showed in /chat.
        guard.leaveChat();
        shield.setProtection(null);
        const idle = isActive() ? 'on' : 'off';
        if (idle === lastState) return;
        lastState = idle;
        browser.runtime.sendMessage({ type: MSG.HEALTH, state: idle }).catch(() => {});
        return;
      }
      const found = adapter.findComposer() !== null;
      const s = currentSettings();
      const paused = s.mode !== 'off' && !s.siteOff && Date.now() < s.pausedUntil;
      shield.setProtection(!found ? null : isActive() ? 'on' : paused ? 'paused' : null);
      if (!found && !settled && isActive()) return; // may still be mounting
      const state = !isActive() ? 'off' : found ? 'on' : 'warn';
      if (state === lastState) return;
      lastState = state;
      browser.runtime.sendMessage({ type: MSG.HEALTH, state }).catch(() => {});
    };
    // Grace period for the SPA to mount; then a cheap periodic check
    // (a querySelector every few seconds, no MutationObserver churn). The
    // periodic tick also catches a timed pause expiring.
    setTimeout(() => void loadingSettings.then(reportState), 1500);
    setTimeout(() => { settled = true; reportState(); }, 4000);
    ctx.setInterval(reportState, 5000);

    // Tab icon is per-tab state in the background and can be lost (browser reset
    // on navigation, worker restart). Re-send on every return to the tab and on
    // SPA route changes (ChatGPT "new chat" never reloads the page). Forces a
    // fresh report by dropping the dedupe.
    const resync = () => {
      if (retired) return;
      if (document.visibilityState === 'hidden') return;
      lastState = null;
      void loadingSettings.then(() => void loadSettings().then(reportState));
    };
    document.addEventListener('visibilitychange', resync);
    window.addEventListener('focus', resync);
    window.addEventListener('pageshow', resync);
    let lastHref = location.href;
    ctx.setInterval(() => {
      if (location.href === lastHref) return;
      lastHref = location.href;
      settled = false; // new route: composer may be remounting
      setTimeout(() => { settled = true; resync(); if (!retired) shield.reveal(); }, 1500);
    }, 1000);

    // Propagate changes from the popup / options page in real time.
    browser.storage.onChanged.addListener((changes, area) => {
      if (area === 'sync' && (changes.mode || changes.overrides || changes.sitesOff || changes.confirmAfterSend)) void loadSettings().then(reportState);
      if (area === 'local' && (changes.pausedUntil || changes.lists)) void loadSettings().then(reportState);
    });

    browser.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      const type = (msg as { type?: string }).type;
      if (type === MSG.PANIC_CLEAR) {
        guard.clearMapping();
        setLists(undefined);
        fetchKey(); // the popup deleted the master key first: a new one from now on
      } else if (type === MSG.STATUS) {
        const cur = currentSettings();
        sendResponse({
          site: adapter.name,
          host,
          composerFound: adapter.findComposer() !== null,
          chatPage: adapter.isChatPage?.() !== false,
          mode: cur.mode,
          siteOff: cur.siteOff,
          pausedUntil: cur.pausedUntil,
        });
      }
    });
  },
});
