/**
 * Renders the store promo tiles and the GitHub social preview with Playwright, from the logo
 * master. Run: bun run store:assets
 * Output: store-assets/promo/*.png and store-assets/github/social-preview-1280x640.png, both
 * uploaded by hand (store dashboards; the repo's Settings → General → Social preview).
 */
import { chromium } from '@playwright/test';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const icon = `data:image/png;base64,${readFileSync('assets/logo.png').toString('base64')}`;

interface Layout {
  path: string;
  width: number;
  height: number;
  icon: number;
  gap: number;
  pad: number;
  title: number;
  text: number;
  textTop: number;
  note: number;
  noteTop: number;
  /** Optional teal line between the text and the note: text, font size, top margin. */
  kicker?: [string, number, number];
}

const LAYOUTS: Layout[] = [
  { path: 'store-assets/promo/promo-small-440x280.png', width: 440, height: 280,
    icon: 96, gap: 22, pad: 28, title: 38, text: 19, textTop: 8, note: 14, noteTop: 12 },
  { path: 'store-assets/promo/promo-marquee-1400x560.png', width: 1400, height: 560,
    icon: 200, gap: 40, pad: 80, title: 76, text: 34, textTop: 14, note: 24, noteTop: 22 },
  { path: 'store-assets/github/social-preview-1280x640.png', width: 1280, height: 640,
    icon: 240, gap: 48, pad: 96, title: 84, text: 36, textTop: 16, note: 24, noteTop: 10,
    kicker: ['Browser extension for Chrome, Firefox and Edge', 26, 24] },
];

function html(l: Layout): string {
  const kicker = l.kicker
    ? `<div style="font-size:${l.kicker[1]}px;margin-top:${l.kicker[2]}px;color:#5eead4">${l.kicker[0]}</div>\n`
    : '';
  return `<!doctype html><html><body style="margin:0;width:${l.width}px;height:${l.height}px;
background:#0f172a;color:#fff;font-family:-apple-system,'Segoe UI',Roboto,sans-serif;display:flex;align-items:center;justify-content:center">
<div style="display:flex;align-items:center;gap:${l.gap}px;padding:0 ${l.pad}px">
<img src="${icon}" style="width:${l.icon}px;height:${l.icon}px">
<div>
<div style="font-size:${l.title}px;font-weight:700;letter-spacing:-0.02em">PII Airlock</div>
<div style="font-size:${l.text}px;line-height:1.3;margin-top:${l.textTop}px;color:#cbd5e1">Personal data replaced before<br>your AI chat message is sent.</div>
${kicker}<div style="font-size:${l.note}px;margin-top:${l.noteTop}px;color:#94a3b8">On-device. No account. No server.</div>
</div></div></body></html>`;
}

const b = await chromium.launch();
for (const l of LAYOUTS) {
  mkdirSync(dirname(l.path), { recursive: true });
  const p = await b.newPage({ viewport: { width: l.width, height: l.height } });
  await p.setContent(html(l));
  await p.screenshot({ path: l.path });
  await p.close();
}
await b.close();
console.log('promo done');
