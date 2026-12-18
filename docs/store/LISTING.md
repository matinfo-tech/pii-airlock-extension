# Store listing copy (Chrome Web Store + Firefox AMO)

Source of truth for what we paste into the dashboards. Keep it consistent with
README.md and PRIVACY.md. Never claim more than the code does.

Privacy policy URL: https://github.com/matinfo-tech/pii-airlock-extension/blob/main/PRIVACY.md
Support URL: https://github.com/matinfo-tech/pii-airlock-extension/issues
Homepage: https://github.com/matinfo-tech/pii-airlock-extension
Category: Chrome "Productivity" (or "Privacy & Security" if offered) / AMO "Privacy & Security"
License (AMO): MIT

## Name
PII Airlock

## Summary (<= 132 chars for Chrome, <= 250 for AMO)
Replaces personal data in your AI chat messages with placeholders before they are sent. Runs on your device. No account, no server.

## Description
<!-- Chrome rejected a version that listed product names (keyword spam, ref Yellow Argon). Do not list brand names in the store description; they live in README.md and the host-permission justification. -->
PII Airlock replaces personal data in your AI chat messages with placeholders before the message is sent, then shows the chat's answer with your real values put back. Everything runs in your browser. There is no account, no server and no analytics.

What it finds
- Emails, phone numbers, card numbers, IBANs, IP and crypto addresses.
- ID, tax and company numbers from Switzerland, France, Germany, Italy, Spain, the UK and the US, checked against their check digit where they have one.
- Secrets: API keys, tokens, private keys, and passwords in config lines and links.
- Names, also in pasted tables and forms, and in file names.
- Values written to slip past a check: "name [at] example [dot] com", hidden or look-alike characters, spaced-out letters.

How it works
- Type or paste a message. A small chip near the message box shows what will be replaced.
- Press Enter or the send button. Each value becomes a placeholder such as <EMAIL_ADDRESS_482913>. A name found once is replaced everywhere in the message, and the same value keeps the same placeholder for the day, in every tab.
- The chat's answer is shown with your real values put back, on your screen only.
- If the check fails for any reason, the message is not sent. You can edit it or explicitly send it unchecked.

Works on
The most popular AI chat websites. The full list of supported sites is kept up to date on the project page (see the Homepage link). No other site is touched.

Modes
- Auto (default): replaces personal data silently.
- Review: shows what will be replaced before sending.
- Off, off for one site, and a 1 hour pause.
- Allow and deny lists, and per-type settings.

Optional: better name detection
Turn it on in Settings to download an on-device model (about 181 MB, once, from a pinned Hugging Face version, checksum verified). It is multilingual and catches names a list would miss. It checks your text while you pause typing, and a send waits for its answer. It is unloaded from memory after 10 minutes unused. Your text is never part of that download.

Privacy
- The extension never sends your text anywhere. The chat site receives only the message with placeholders.
- The link between placeholders and real values is kept in memory for the tab and cleared when the browser closes. It is never written to disk.
- Permissions: storage, the supported chat sites, and on Chrome and Edge also scripting (to protect chat tabs already open when the extension is installed or updated) and offscreen (to run the optional model outside the page).

Limits
Detection reduces the risk but cannot guarantee that everything is found. File attachments, images, voice input and screenshots are not checked.

Interface languages: English, French, German, Spanish, Italian.

## Chrome: single purpose
Detect personal data in messages typed into supported AI chat sites and replace it with placeholders before the message is sent.

## Chrome: permission justifications
- storage: keeps the user's settings, allow/deny lists, the per-tab placeholder mapping (session storage, RAM only) and a random key that keeps placeholders stable (local storage, no personal data).
- scripting: injects the extension's own packaged content script into already-open tabs of the supported chat sites after install/update, so protection starts without a reload. Never used on other sites, never runs remote code.
- offscreen: hosts the optional on-device names model in an offscreen document, on worker threads, so it never runs in the page or blocks it. The document is closed after 10 minutes unused. Extension pages are cross-origin isolated (COEP/COOP manifest keys) so the model's WebAssembly threads can share memory.
- Host permissions (chatgpt.com, chat.openai.com, claude.ai, gemini.google.com, copilot.microsoft.com, copilot.cloud.microsoft, m365.cloud.microsoft, *.perplexity.ai, poe.com, *.mistral.ai, euria.infomaniak.com): required to read the message box and replace personal data before the site receives it. No other sites, no <all_urls>.
- wasm-unsafe-eval (CSP): lets the packaged ONNX Runtime WebAssembly file compile. No remote code, no unsafe-eval.
- Remote code: none. All code is in the package. The only network request is the opt-in, checksum-verified model download (data file, not code).

## Chrome: data usage form
Collects nothing. Tick: no data sold, no data used outside the single purpose, no data used for creditworthiness. If a category list is mandatory, the extension handles "personal communications" locally only and transmits none of it.

## Firefox: reviewer notes
Build from source (output is byte-identical to the submitted package):
  bun 1.3.14 (pinned in package.json)
  bun install --frozen-lockfile
  bun run zip:firefox
Notes:
- public/wasm/ort-wasm-simd-threaded.{mjs,wasm} are copied unmodified from the pinned onnxruntime-web npm package by scripts/fetch-ner-assets.ts during the build.
- The names model is never packaged. It is an opt-in download from a pinned huggingface.co revision, SHA-256 verified (lib/ner-manifest.ts), stored in the Cache API. User text is never sent anywhere.
- data_collection_permissions is "none": the extension collects and transmits no user data.
- The background page embeds a hidden iframe (offscreen.html) to host the optional model, because MV2 has no offscreen API.
- Expected build warning: [EMPTY_IMPORT_META] from transformers' import.meta.url, neutralised by configureNerEnv.
