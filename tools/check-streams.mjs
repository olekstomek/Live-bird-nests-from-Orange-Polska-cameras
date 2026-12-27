#!/usr/bin/env node
// Checks the real servers: does every camera's .m3u8 still respond, and does the source page list a camera we don't have?
// No dependencies. Run daily by .github/workflows/streams.yml; exit code 1 = something needs attention.
//   node tools/check-streams.mjs
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { CAMERAS, PAGE_BASE, STREAM_BASE } from '../js/config.js';

// Cameras known to be off: their failure is only a warning, so the daily check doesn't stay red because of them.
// Remove an entry once the check reports that the camera responds again.
export const KNOWN_OFFLINE = {
  mREgTXpXUInq9kne1763637621493: 'off since at least 2026-12-20',   // Zieleniewo 2
};

const TIMEOUT_MS = 20_000;
const STALE_MS = 15 * 60_000;   // a live playlist is updated with every segment; these can be long (62 s on Konstancin 1)
const RETRY_DELAYS_MS = [5_000, 20_000];   // the CDN redirects to a random edge host, so one bad answer proves little

/** Fetches a text; retries network errors, HTTP errors and texts that `isValid` rejects. */
async function fetchText(url, isValid, { fetchFn, retryDelays }) {
  for (let attempt = 0; ; attempt++) {
    let error;
    try {
      const res = await fetchFn(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      const text = await res.text();
      if (res.ok && isValid(text)) return { text, modified: Date.parse(res.headers.get('last-modified')) };
      error = res.ok ? 'unexpected content' : `HTTP ${res.status}`;
    } catch (e) {
      error = e.cause?.code || e.cause?.message || e.message;
    }
    if (attempt >= retryDelays.length) return { error };
    await new Promise(resolve => setTimeout(resolve, retryDelays[attempt]));
  }
}

/** Streams in the HTML of the source page: id → { name, url }, with the id as the name if none is given there. */
export function parseSourceCameras(html) {
  const found = new Map();
  for (const line of html.split('\n')) {
    for (const [url, id] of line.matchAll(/[^"'\s]*\/([\w-]+)\.m3u8/g)) {
      found.set(id, { name: line.match(/\bname:\s*"([^"]*)"/)?.[1] || id, url });
    }
  }
  return found;
}

/** Returns rows { level: 'ok' | 'warning' | 'error', name, message }. */
export async function checkAll({
  cameras = CAMERAS, knownOffline = KNOWN_OFFLINE, fetchFn = fetch, retryDelays = RETRY_DELAYS_MS,
} = {}) {
  const options = { fetchFn, retryDelays };

  const checkCamera = async ({ name, id }) => {
    const known = knownOffline[id];
    const { text, modified, error } = await fetchText(`${STREAM_BASE}${id}.m3u8`, t => t.trimStart().startsWith('#EXTM3U'),
      known ? { fetchFn, retryDelays: [] } : options);
    if (error) return { level: known ? 'warning' : 'error', name, message: known ? `${error} (known: ${known})` : error };
    if (known) return { level: 'warning', name, message: 'responds again: remove it from KNOWN_OFFLINE' };
    // The address works, only the broadcast is over (e.g. after the nesting season)
    if (text.includes('#EXT-X-ENDLIST')) return { level: 'warning', name, message: 'responds, but the broadcast has ended' };
    // A frozen stream: the server still gives out the last playlist. Without the header the age is NaN: not stale
    const age = Date.now() - modified;
    if (age > STALE_MS) return { level: 'warning', name, message: `responds, but the playlist is ${Math.round(age / 60_000)} min old` };
    return { level: 'ok', name, message: 'live' };
  };

  const checkSource = async () => {
    const name = 'Camera list on player.syntion.pl';
    const { text, error } = await fetchText(PAGE_BASE, t => parseSourceCameras(t).size > 0, options);
    if (error) return [{ level: 'error', name, message: `can't read the list: ${error}` }];
    const source = parseSourceCameras(text);
    const ours = new Set(cameras.map(c => c.id));
    const rows = [
      ...[...source].filter(([id]) => !ours.has(id))
        .map(([, cam]) => ({ level: 'error', name: cam.name, message: `new camera on the source page: ${cam.url}` })),
      ...cameras.filter(c => !source.has(c.id))
        .map(c => ({ level: 'warning', name: c.name, message: 'no longer listed on the source page' })),
    ];
    return rows.length ? rows : [{ level: 'ok', name, message: `${source.size} cameras, same as ours` }];
  };

  const [rows, sourceRows] = await Promise.all([Promise.all(cameras.map(checkCamera)), checkSource()]);
  return [...rows, ...sourceRows];
}

// Names and messages may come from the source page: keep them from breaking the table or adding workflow commands
const cell = s => s.replace(/[\r\n]+/g, ' ').replace(/[\\|<>[\]`]/g, '\\$&');
const command = s => s.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');

async function main() {
  const rows = await checkAll();
  const ICONS = { ok: '✅', warning: '⚠️', error: '❌' };
  for (const { level, name, message } of rows) {
    console.log(`${ICONS[level]} ${name}: ${message}`);
    if (process.env.GITHUB_ACTIONS && level !== 'ok') console.log(`::${level}::${command(`${name}: ${message}`)}`);
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, '| | Camera | Result |\n|---|---|---|\n'
      + rows.map(r => `| ${ICONS[r.level]} | ${cell(r.name)} | ${cell(r.message)} |\n`).join(''));
  }
  const errors = rows.filter(r => r.level === 'error').length;
  console.log(errors ? `\n${errors} problem(s) found` : '\nNo problems found');
  process.exitCode = errors ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
