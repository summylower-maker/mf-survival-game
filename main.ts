// The Last Campfire — the entry program (Node 22, standard library only).
// It copies this repository's game/ and screenshots/ beside it to /output
// and writes /output/dossier.json with the vendored make.fun library, so
// the gate can check the game and the judge can read its dossier.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The gate's own caps for a game entry: the dossier text cap, at most 4
// screenshots of 256 KiB, at most 993 files and 48 MiB under game/, and no
// path under game/ over 1000 bytes. buildDossier refuses at the first one
// it meets; the report below lists every one, so a local run shows them all.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function listTree(dir: string, rel: string): { path: string; bytes: number; isDir: boolean }[] {
  const found: { path: string; bytes: number; isDir: boolean }[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push({ path, bytes: 0, isDir: true });
      found.push(...listTree(full, path));
    } else if (entry.isFile()) {
      found.push({ path, bytes: lstatSync(full).size, isDir: false });
    } else {
      found.push({ path, bytes: -1, isDir: false });
    }
  }
  return found;
}

function refusalReport(): string[] {
  const lines: string[] = [];
  const gameTree = listTree(join(out, 'game'), '');
  const files = gameTree.filter((e) => !e.isDir);
  const bad = files.filter((e) => e.bytes < 0);
  for (const e of bad) lines.push(`game/${e.path} is a symbolic link or special file (game/ holds plain files and directories only)`);
  if (gameTree.length > 993) lines.push(`game/ has ${gameTree.length} files and directories (max 993)`);
  const total = files.reduce((sum, f) => sum + Math.max(0, f.bytes), 0);
  if (total > 50331648) lines.push(`game/'s files come to ${total} bytes (max 50331648)`);
  for (const e of gameTree) {
    if (Buffer.byteLength(e.path) > 1000) lines.push(`game/${e.path} is a path of ${Buffer.byteLength(e.path)} bytes (max 1000)`);
  }
  const index = files.find((f) => f.path === 'index.html');
  if (!index) lines.push('game/index.html is missing (the page a browser opens, at game/\'s root)');
  else if (index.bytes > 1048576) lines.push(`game/index.html is ${index.bytes} bytes (max 1048576)`);
  const shots = readdirSync(join(out, 'screenshots'), { withFileTypes: true })
    .filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort();
  if (shots.length === 0) lines.push('screenshots/ holds no image (the first by name is the cover)');
  if (shots.length > 4) lines.push(`screenshots/ has ${shots.length} files (max 4): ${shots.join(', ')}`);
  for (const name of shots) {
    const bytes = lstatSync(join(out, 'screenshots', name)).size;
    if (bytes > 262144) lines.push(`screenshots/${name} is ${bytes} bytes (max 262144)`);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) lines.push(`screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
  }
  return lines;
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`dossier written: ${join(out, 'dossier.json')}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  const found = refusalReport();
  if (found.length === 0) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
  } else {
    console.error(`main.ts: no dossier.json written: buildDossier refuses this entry (${found.length} reason${found.length === 1 ? '' : 's'}):`);
    for (const line of found) console.error(`  ${line}`);
    console.error(`(buildDossier stopped at the first it met: ${err.message})`);
  }
  process.exitCode = 1;
}
