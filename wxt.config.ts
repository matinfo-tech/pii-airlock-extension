import { defineConfig } from 'wxt';
import { existsSync } from 'node:fs';
import { copyRuntime, RUNTIME_FILES } from './scripts/fetch-ner-assets';

/**
 * onnxruntime-web references its own .wasm via `new URL(…, import.meta.url)`,
 * which makes Vite emit a 27 MB copy into the package. We always set
 * `wasmPaths` to the single packaged runtime (public/wasm), so drop those.
 */
const dropOrtWasmAssets = {
  name: 'drop-ort-wasm-assets',
  generateBundle(_: unknown, bundle: Record<string, unknown>) {
    for (const name of Object.keys(bundle)) {
      if (/ort-wasm.*\.wasm$/.test(name)) delete bundle[name];
    }
  },
};

// The e2e build bakes in a loopback model host; keep it out of the real output dir.
export default defineConfig({
  outDir: process.env.WXT_NER_HOST ? '.output-e2e' : '.output',
  // The Firefox sources zip ignores .gitignore: keep local test output out of it.
  zip: { excludeSources: ['test-results/**'] },
  vite: () => ({ plugins: [dropOrtWasmAssets] }),
  modules: ['@wxt-dev/module-react'],
  hooks: {
    // The ORT WASM runtime is packaged; build fails if it cannot be provided.
    'build:before': async () => {
      if (!RUNTIME_FILES.every((f) => existsSync(`public/wasm/${f}`))) await copyRuntime();
    },
    'build:manifestGenerated': (_wxt, manifest) => {
      if (manifest.options_ui) manifest.options_ui.open_in_tab = true;
      // Firefox needs a stable add-on id (storage, AMO, fixed moz-extension UUID).
      if (manifest.manifest_version === 2) {
        (manifest as Record<string, unknown>).browser_specific_settings = {
          gecko: {
            id: 'pii-airlock@matinfo.dev',
            // data_collection_permissions needs Firefox 140 (desktop) / 142 (Android).
            strict_min_version: '140.0',
            // Text is processed on-device only; the opt-in model download sends no user data.
            data_collection_permissions: { required: ['none'] },
          },
          gecko_android: { strict_min_version: '142.0' },
        };
      }
      // 'offscreen' is an MV3-only permission (Chrome/Edge). Firefox MV2 hosts
      // the NER model in its persistent background page instead.
      if (manifest.manifest_version === 3) {
        manifest.permissions = [...(manifest.permissions ?? []), 'offscreen', 'scripting'];
        // chrome.offscreen shipped in Chrome 109.
        (manifest as Record<string, unknown>).minimum_chrome_version = '109';
        // ESM service worker → Vite code-splits the dynamic transformers import
        // into a chunk that the Chrome background never loads (it forwards to
        // the offscreen doc). Keeps background.js small + kills the
        // import.meta-in-iife warning. (Firefox MV2 background stays iife and
        // inlines transformers — it genuinely hosts the model there.)
        if (manifest.background) {
          (manifest.background as { type?: string }).type = 'module';
        }
        // Cross-origin isolated extension pages: shared memory, so the names model
        // runs on several threads in the offscreen document (3.7x faster on 4).
        // Every extension page loads only its own files; the model download is a
        // CORS fetch, which these allow. Firefox MV2 has no such keys: one thread.
        const m = manifest as Record<string, unknown>;
        m.cross_origin_embedder_policy = { value: 'require-corp' };
        m.cross_origin_opener_policy = { value: 'same-origin' };
      }
    },
  },
  manifest: {
    name: '__MSG_extName__',
    description: '__MSG_extDesc__',
    default_locale: 'en',
    homepage_url: 'https://github.com/matinfo-tech/pii-airlock-extension',
    // 'wasm-unsafe-eval' lets the packaged ORT runtime compile its .wasm. No
    // 'unsafe-eval', no remote script sources.
    content_security_policy: {
      extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
    },
    permissions: ['storage'],
    host_permissions: [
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
      'https://euria.infomaniak.com/*',
    ],
    action: {
      default_title: 'PII Airlock',
    },
  },
});
