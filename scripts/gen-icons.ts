/**
 * Renders the toolbar icons from the logo masters in assets/ (copies of pii-airlock's
 * design/, see scripts/sync-logo.ts):
 *   public/icon/{16,32,48,96,128}.png         teal shield, the normal icon
 *   public/icon-state/warn-{16,32,48}.png     orange shield: enabled but no chat box found
 * Output is committed, so builds stay reproducible. Needs ImageMagick (`magick`) on PATH.
 *
 *   bun scripts/gen-icons.ts [--out <dir>]   (default public)
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const outArg = process.argv.indexOf('--out');
const out = outArg > 0 ? process.argv[outArg + 1] : 'public';

// The shield fills this share of the square, centred, like the earlier icons.
const FILL = 0.92;

function render(master: string, size: number, path: string): void {
  const inner = Math.round(size * FILL);
  const run = Bun.spawnSync([
    'magick', master, '-filter', 'Lanczos', '-resize', `${inner}x${inner}`,
    '-background', 'none', '-gravity', 'center', '-extent', `${size}x${size}`,
    '-strip', '-define', 'png:color-type=6', path,
  ]);
  if (!run.success) {
    console.error(run.stderr.toString() || 'magick failed: is ImageMagick installed?');
    process.exit(1);
  }
}

mkdirSync(join(out, 'icon'), { recursive: true });
mkdirSync(join(out, 'icon-state'), { recursive: true });
for (const size of [16, 32, 48, 96, 128]) render('assets/logo.png', size, join(out, 'icon', `${size}.png`));
for (const size of [16, 32, 48]) render('assets/logo-orange.png', size, join(out, 'icon-state', `warn-${size}.png`));
console.log(`icons written to ${out}/icon and ${out}/icon-state`);
