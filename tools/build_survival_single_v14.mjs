// Build the standalone single-file The Last Campfire for ann to open and
// play offline: inline every src/*.js module (dependencies first, main.js
// last) into one <script type="module">, stripping the import/export
// lines. No namespace shim is used — the bundle is one scope — and the
// guard below fails loudly if the game code ever drifts from that:
// every name a module imports must be defined once in the bundle, no
// name may be defined twice, and no import may survive the strip.
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';

const ROOT = '/tmp/campfire-v14';
const SRC = `${ROOT}/game/src`;
const HTML = `${ROOT}/game/index.html`;
const OUT = '/home/hatch/workspace/goals/make-fun-bounty-batch-submissions/files/survival-game.html';

const ORDER = [
  'config.js', 'random.js', 'audio.js', 'input.js', 'creatures.js',
  'player.js', 'crafting.js', 'world.js', 'sprites.js', 'render.js', 'shots.js', 'main.js',
];

const sources = {};
for (const f of ORDER) sources[f] = readFileSync(`${SRC}/${f}`, 'utf8');

// ---- Guard 1: no namespace imports (there is no shim to fill them). ----
for (const [file, code] of Object.entries(sources)) {
  if (/import\s+\*\s+as\s+/.test(code)) {
    throw new Error(`GUARD: ${file} uses 'import * as' — the single-file build has no namespace shim`);
  }
  if (/import\s*\(/.test(code)) throw new Error(`GUARD: ${file} uses a dynamic import`);
}

// ---- Guard 2: every imported name is exported by exactly one module. ----
const exportedBy = new Map(); // name -> file
const importRe = /import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g;
const exportDeclRe = /^export\s+(?:function|const|let|class)\s+([A-Za-z_$][\w$]*)/gm;
const exportListRe = /^export\s*\{([^}]*)\};?/gm;
for (const [file, code] of Object.entries(sources)) {
  for (const m of code.matchAll(exportDeclRe)) {
    if (exportedBy.has(m[1])) throw new Error(`GUARD: ${m[1]} exported by both ${exportedBy.get(m[1])} and ${file}`);
    exportedBy.set(m[1], file);
  }
  for (const m of code.matchAll(exportListRe)) {
    for (const name of m[1].split(',').map((s) => s.trim().split(/\s+as\s+/)[0].trim()).filter(Boolean)) {
      if (exportedBy.has(name)) throw new Error(`GUARD: ${name} exported by both ${exportedBy.get(name)} and ${file}`);
      exportedBy.set(name, file);
    }
  }
}
const imported = new Map(); // name -> [files]
for (const [file, code] of Object.entries(sources)) {
  for (const m of code.matchAll(importRe)) {
    for (const name of m[1].split(',').map((s) => s.trim().split(/\s+as\s+/)[0].trim()).filter(Boolean)) {
      if (!imported.has(name)) imported.set(name, []);
      imported.get(name).push(file);
      if (!exportedBy.has(name)) {
        throw new Error(`GUARD: ${file} imports '${name}' but no module exports it`);
      }
    }
  }
}

// ---- Guard 3: no top-level name defined twice across the bundle. ----
const defined = new Map(); // name -> file
const declRe = /^(?:export\s+)?(?:function|const|let|class)\s+([A-Za-z_$][\w$]*)/gm;
for (const [file, code] of Object.entries(sources)) {
  for (const m of code.matchAll(declRe)) {
    if (defined.has(m[1])) {
      throw new Error(`GUARD: top-level '${m[1]}' defined in both ${defined.get(m[1])} and ${file} — single-file scope would collide`);
    }
    defined.set(m[1], file);
  }
}

// ---- Guard 4: every import's source file is one of the bundled modules. ----
for (const [file, code] of Object.entries(sources)) {
  for (const m of code.matchAll(importRe)) {
    const src = m[2];
    if (!src.startsWith('./') || !ORDER.includes(src.slice(2))) {
      throw new Error(`GUARD: ${file} imports '${src}', which is not a bundled module`);
    }
  }
}

function strip(code) {
  return code
    // Whole import statements, single- or multi-line.
    .replace(/^\s*import\s*\{[^}]*\}\s*from\s*['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^\s*import\s+[^;]*;\s*$/gm, '')
    // Re-export lists.
    .replace(/^\s*export\s*\{[^}]*\};?\s*$/gm, '')
    // `export ` prefixes on declarations.
    .replace(/^export\s+/gm, '');
}

const parts = ORDER.map((f) => `// ---- ${f} ----\n` + strip(sources[f]));
let bundle = parts.join('\n\n');

if (/from\s+['"]\.\//.test(bundle)) throw new Error('GUARD: a relative import survived the strip');
if (/^\s*import\s/m.test(bundle)) throw new Error('GUARD: an import statement survived the strip');
if (/\bexport\s+(function|const|let|class|\{)/.test(bundle)) throw new Error('GUARD: an export survived the strip');

// ---- Inline the sprite/map assets as data URIs, so the standalone file
// plays offline. Every 'assets/...' path in the bundle becomes its data URI.
function collectAssets(dir, rel) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = `${dir}/${name}`;
    const r = rel === '' ? name : `${rel}/${name}`;
    if (statSync(full).isDirectory()) out.push(...collectAssets(full, r));
    else out.push(r);
  }
  return out;
}
const assetFiles = collectAssets(`${ROOT}/game/assets`, '');
let inlined = 0;
for (const rel of assetFiles) {
  const path = `assets/${rel}`;
  if (!bundle.includes(`'${path}'`)) continue;
  const ext = rel.split('.').pop().toLowerCase();
  const mime = ext === 'png' ? 'image/png' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : null;
  if (!mime) continue;
  const b64 = readFileSync(`${ROOT}/game/assets/${rel}`).toString('base64');
  bundle = bundle.split(`'${path}'`).join(`'data:${mime};base64,${b64}'`);
  inlined += 1;
}
console.log(`inlined ${inlined} asset files as data URIs`);

let html = readFileSync(HTML, 'utf8');
html = html.replace(
  '<script type="module" src="./src/main.js"></script>',
  `<script type="module">\n${bundle}\n</script>`,
);
if (html.includes('./src/main.js')) throw new Error('GUARD: module script tag was not replaced');
if (/src=["']https?:/.test(html)) throw new Error('GUARD: external reference in single file');

mkdirSync(OUT.split('/').slice(0, -1).join('/'), { recursive: true });
writeFileSync(OUT, html);
console.log(`single-file build OK: ${OUT} (${html.length} bytes, ${ORDER.length} modules, ${imported.size} imported names all resolved, ${defined.size} top-level names, no collisions)`);
