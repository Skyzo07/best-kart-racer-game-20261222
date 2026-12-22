// Sunset Kart GP — entry builder.
// Copies game/ + screenshots/ into the output directory and writes
// dossier.json via the vendored makefun builder. Run with Node >= 22
// (native type stripping):  node main.ts
// Output dir: $MAKEFUN_OUTPUT_DIR or /output.
import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// Fail early with a readable message instead of a half-copied output dir:
// the game page and 3-4 screenshots are the whole entry.
const indexHtml = join(here, 'game', 'index.html');
if (!existsSync(indexHtml)) throw new Error('missing game/index.html next to main.ts');
const shotsDir = join(here, 'screenshots');
const shots = existsSync(shotsDir)
  ? readdirSync(shotsDir).filter((f) => /\.(png|jpe?g)$/i.test(f) && !f.startsWith('.')).sort()
  : [];
if (shots.length < 3 || shots.length > 4) {
  throw new Error(`screenshots/ must hold 3 or 4 images, found ${shots.length}`);
}
for (const shot of shots) {
  const bytes = statSync(join(shotsDir, shot)).size;
  if (bytes > 262144) throw new Error(`screenshots/${shot} is ${bytes} bytes, over the 262144 cap`);
}

mkdirSync(out, { recursive: true });
for (const dir of ['game', 'screenshots']) {
  cpSync(join(here, dir), join(out, dir), { recursive: true });
}

const dossier = buildDossier(out, {
  text_max_bytes: 2 * 1024 * 1024,
  screenshots: { max: 4, max_bytes: 262144 },
});
writeFileSync(join(out, 'dossier.json'), dossier);
console.log(`game/index.html + ${shots.length} screenshots (${shots.join(', ')}) copied to ${out}`);
console.log(`dossier.json written (${dossier.length} bytes)`);
