#!/usr/bin/env node
// Builds single-file/index.html: the whole page in one file (CSS and JS inlined), generated from
// index.html, css/style.css and the ES modules in js/. No dependencies, Node 18+.
//
//   node tools/build-single-file.mjs          write single-file/index.html
//   node tools/build-single-file.mjs --check  exit 1 if single-file/index.html is out of date (used in CI)
//
// How it works: the modules are concatenated in dependency order into one <script type="module">,
// with their `import ... from './x.js'` statements removed and the `export` keywords dropped.
// That only works if top-level names are unique across modules and imports use no aliases. The script checks
// both, and then parses the joined script with `node --check`, which catches any duplicate declaration the
// quick name check missed (e.g. the second name in `const a = 1, b = 2`).
// The links to the web app manifest and the icons are left out: they are separate files, and only the main page is installable.
// CSP: the inline <script>s and <style> get their sha256 hashes added to the Content-Security-Policy meta tag.

import { readFileSync, writeFileSync, mkdirSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'single-file', 'index.html');
const CSS_LINK = '<link rel="stylesheet" href="css/style.css">';
const HEAD_SCRIPTS = ['js/theme.js', 'js/load-guard.js']; // classic scripts in <head>, each inlined on its own
const headTag = file => `<script src="${file}"></script>`;
// The comment, the <link>s and the iOS app name, up to the next comment
const INSTALL_RE = /^[ \t]*<!-- Installing the page[^\n]*-->\n(?:[ \t]*<(?:link|meta)[^\n]*>\n)+/m;
const ENTRY_RE = /^[ \t]*<!--[^\n]*-->\n([ \t]*)<script type="module" src="(js\/[^"]+)"><\/script>\n/m;
const IMPORT_RE = /^import\s[\s\S]*?\sfrom\s+'(\.\/[^']+)';[ \t]*\n/gm;
const EXPORT_RE = /^export\s+(?=(?:const|let|function|class|async\s+function)\s)/gm;
const IMPORT_ALIAS_RE = /\{[^}]*\bas\b[^}]*\}/;
const HTML_TAG = '<html lang="pl">';
const CSP_RE = /(<meta http-equiv="Content-Security-Policy" content=")([^"]*)(">)/;
const TOP_LEVEL_RE = /^(?:const|let|var|function|class|async\s+function)\s+([\w$]+)/gm;

// CRLF → LF: a Windows checkout with core.autocrlf must give the same output (see also .gitattributes)
const lf = text => text.replace(/\r\n/g, '\n');
const read = p => lf(readFileSync(join(ROOT, p), 'utf8'));
const fail = msg => { console.error(`build-single-file: ${msg}`); process.exit(2); };
const indent = (text, pad) => text.replace(/^(?=.)/gm, pad);

/** Depth-first walk: every module comes after the modules it imports. */
function collect(file, order = [], seen = new Set()) {
  if (seen.has(file)) return order;
  seen.add(file);
  const src = read(file);
  for (const [stmt, spec] of src.matchAll(IMPORT_RE)) {
    // `import { a as b }` would leave `b` undefined once the import is removed
    if (IMPORT_ALIAS_RE.test(stmt)) fail(`${file}: aliased import ("import { a as b }") is not supported`);
    collect(join(dirname(file), spec), order, seen);
  }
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
for (const file of HEAD_SCRIPTS) if (!html.includes(headTag(file))) fail(`index.html: "${headTag(file)}" not found`);
if (!INSTALL_RE.test(html)) fail('index.html: the "Installing the page" comment with the manifest and icon links not found');
const entry = html.match(ENTRY_RE);
if (!entry) fail('index.html: entry <script type="module" src="js/..."> (with a comment line above it) not found');
if (!html.includes(HTML_TAG)) fail(`index.html: "${HTML_TAG}" not found`);
if (!CSP_RE.test(html)) fail('index.html: <meta http-equiv="Content-Security-Policy" content="..."> not found');
const [, pad, entryFile] = entry;

/** Parses the joined modules as one module; a duplicate top-level declaration is a SyntaxError there. */
function checkSyntax(code) {
  const dir = mkdtempSync(join(tmpdir(), 'single-file-'));
  const tmp = join(dir, 'joined.mjs');
  try {
    writeFileSync(tmp, code);
    execFileSync(process.execPath, ['--check', tmp], { stdio: 'pipe' });
  } catch (e) {
    fail(`the joined script does not parse:\n${e.stderr?.toString() || e.message}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const style = `\n${indent(read('css/style.css').trim(), '    ')}\n  `;
const script = `\n${indent(inlineModules(entryFile).trim(), pad + '  ')}\n${pad}`;
checkSyntax(script);
const headScripts = HEAD_SCRIPTS.map(file => ({ file, code: `\n${indent(read(file).trim(), '    ')}\n  ` }));
headScripts.forEach(({ code }) => checkSyntax(code));
// CSP hashes cover the exact text between the tags
const sha = text => `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`;
const addSource = (csp, directive, source) => csp.replace(new RegExp(`(\\b${directive}\\s[^;]*)`), `$1 ${source}`);

html = html
  .replace(HTML_TAG, `${HTML_TAG}\n<!-- GENERATED from index.html, css/ and js/ by tools/build-single-file.mjs. Do not edit by hand. -->`)
  .replace(CSP_RE, (_m, pre, csp, post) =>
    pre + addSource(addSource(csp, 'script-src', [...headScripts.map(s => s.code), script].map(sha).join(' ')), 'style-src', sha(style)) + post)
  .replace(INSTALL_RE, '')
  .replace(CSS_LINK, () => `<style>${style}</style>`)
  .replace(ENTRY_RE, () => `${pad}<script type="module">${script}</script>\n`);
for (const { file, code } of headScripts) html = html.replace(headTag(file), () => `<script>${code}</script>`);

const shown = relative(ROOT, OUT);
if (process.argv.includes('--check')) {
  if (!existsSync(OUT) || lf(readFileSync(OUT, 'utf8')) !== html) {
    console.error(`${shown} is out of date. Run: node tools/build-single-file.mjs`);
    process.exit(1);
  }
  console.log(`${shown} is up to date.`);
} else {
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, html);
  console.log(`Wrote ${shown} (${Buffer.byteLength(html)} bytes).`);
}
