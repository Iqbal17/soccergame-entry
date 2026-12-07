// Sunset Strikers — the hand-in program (Node 22 standard library only).
// Copies game/ and screenshots/ from this repository into the output
// directory and writes dossier.json there with the platform's own
// buildDossier. Run with: node main.ts
// The output directory comes from MAKEFUN_OUTPUT_DIR, default '/output'.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const REPO_ROOT = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
};

// Start from a clean slate: a stale file from an earlier run must never
// leak into this hand-in, and the same input must produce byte-identical
// output (the copies are byte-for-byte, the dossier is canonical JSON).
mkdirSync(OUT_DIR, { recursive: true });
for (const name of ['game', 'screenshots', 'dossier.json']) {
  rmSync(join(OUT_DIR, name), { recursive: true, force: true });
}

cpSync(join(REPO_ROOT, 'game'), join(OUT_DIR, 'game'), { recursive: true });
if (existsSync(join(REPO_ROOT, 'screenshots'))) {
  cpSync(join(REPO_ROOT, 'screenshots'), join(OUT_DIR, 'screenshots'), { recursive: true });
}

writeFileSync(join(OUT_DIR, 'dossier.json'), buildDossier(OUT_DIR, CAPS));
console.log(`wrote ${join(OUT_DIR, 'dossier.json')}`);
