#!/usr/bin/env node
// Builds single-file/index.html: the whole page in one file (CSS and JS inlined), generated from
// index.html, css/style.css and the ES modules in js/. No dependencies, Node 18+.
//
//   node tools/build-single-file.mjs          write single-file/index.html
//   node tools/build-single-file.mjs --check  exit 1 if single-file/index.html is out of date (used in CI)
//
// How it works: the modules are concatenated in dependency order into one <script type="module">,
// with their `import ... from './x.js'` statements removed and the `export` keywords dropped.
// That only works if top-level names are unique across modules, so the script checks for that.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'single-file', 'index.html');
const CSS_LINK = '<link rel="stylesheet" href="css/style.css">';
const ENTRY_RE = /^[ \t]*<!--[^\n]*-->\n([ \t]*)<script type="module" src="(js\/[^"]+)"><\/script>\n/m;
const IMPORT_RE = /^import\s[\s\S]*?\sfrom\s+'(\.\/[^']+)';[ \t]*\n/gm;
const EXPORT_RE = /^export\s+(?=(?:const|let|function|class|async\s+function)\s)/gm;
const TOP_LEVEL_RE = /^(?:const|let|var|function|class|async\s+function)\s+([\w$]+)/gm;

const read = p => readFileSync(join(ROOT, p), 'utf8');
const fail = msg => { console.error(`build-single-file: ${msg}`); process.exit(2); };
const indent = (text, pad) => text.replace(/^(?=.)/gm, pad);

/** Depth-first walk: every module comes after the modules it imports. */
function collect(file, order = [], seen = new Set()) {
  if (seen.has(file)) return order;
  seen.add(file);
  const src = read(file);
  for (const [, spec] of src.matchAll(IMPORT_RE)) collect(join(dirname(file), spec), order, seen);
  order.push({ file, src });
  return order;
}

function inlineModules(entry) {
  const names = new Map();
  return collect(entry).map(({ file, src }) => {
    let code = src.replace(IMPORT_RE, '').replace(EXPORT_RE, '');
    if (/^\s*(import|export)\b/m.test(code)) fail(`${file}: unsupported import/export form (use single named imports from './x.js')`);
    for (const [, name] of code.matchAll(TOP_LEVEL_RE)) {
      if (names.has(name)) fail(`top-level name "${name}" is declared in both ${names.get(name)} and ${file}`);
      names.set(name, file);
    }
    return `// ---- ${file} ----\n${code.trim()}\n`;
  }).join('\n');
}

let html = read('index.html');
if (!html.includes(CSS_LINK)) fail(`index.html: "${CSS_LINK}" not found`);
const entry = html.match(ENTRY_RE);
if (!entry) fail('index.html: entry <script type="module" src="js/..."> (with a comment line above it) not found');
const [, pad, entryFile] = entry;

html = html
  .replace('<html lang="pl">', '<html lang="pl">\n<!-- GENERATED from index.html, css/ and js/ by tools/build-single-file.mjs. Do not edit by hand. -->')
  .replace(CSS_LINK, () => `<style>\n${indent(read('css/style.css').trim(), '    ')}\n  </style>`)
  .replace(ENTRY_RE, () => `${pad}<script type="module">\n${indent(inlineModules(entryFile).trim(), pad + '  ')}\n${pad}</script>\n`);

const shown = relative(ROOT, OUT);
if (process.argv.includes('--check')) {
  if (!existsSync(OUT) || readFileSync(OUT, 'utf8') !== html) {
    console.error(`${shown} is out of date. Run: node tools/build-single-file.mjs`);
    process.exit(1);
  }
  console.log(`${shown} is up to date.`);
} else {
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, html);
  console.log(`Wrote ${shown} (${Buffer.byteLength(html)} bytes).`);
}
