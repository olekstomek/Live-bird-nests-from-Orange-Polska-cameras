// Tests of tools/check-streams.mjs with a fake fetch: no network and no browser.
import { test, expect } from '@playwright/test';
import { checkAll, parseSourceCameras } from '../tools/check-streams.mjs';

const LIVE = '#EXTM3U\n#EXTINF:6.0,\nseg0.ts\n';
const CAMERAS = [{ name: 'One', id: 'aaa1' }, { name: 'Two', id: 'bbb2' }];
const sourceHtml = (...cams) => cams
  .map(([name, id]) => `{ id: "x", name: "${name}", stream: "https://redir.cache.orange.pl/a/streams/${id}.m3u8" },`).join('\n');
const SOURCE = sourceHtml(['One', 'aaa1'], ['Two', 'bbb2']);

/** `answers`: stream id (or "source") → body, HTTP status or Error; an array gives one answer per attempt. */
function run(answers, options = {}) {
  const all = { source: SOURCE, aaa1: LIVE, bbb2: LIVE, ...answers };
  const fetchFn = async url => {
    const key = url.match(/streams\/(\w+)\.m3u8/)?.[1] ?? 'source';
    const answer = Array.isArray(all[key]) ? all[key].shift() : all[key];
    if (answer instanceof Error) throw answer;
    return typeof answer === 'number' ? new Response('Not found', { status: answer }) : new Response(answer);
  };
  return checkAll({ cameras: CAMERAS, knownOffline: {}, fetchFn, retryDelays: [0, 0], ...options });
}
const levels = rows => rows.map(r => r.level);

test('all cameras live and the source list unchanged: no problems', async () => {
  expect(levels(await run({}))).toEqual(['ok', 'ok', 'ok']);
});

test('a missing stream, a dead network and a page instead of a playlist are errors', async () => {
  for (const [answer, message] of [[404, 'HTTP 404'], [new Error('timeout'), 'timeout'], ['<html>', 'unexpected content']]) {
    const rows = await run({ bbb2: answer });
    expect(rows[1]).toEqual({ level: 'error', name: 'Two', message });
    expect(rows[0].level).toBe('ok');
  }
});

test('a single bad answer is retried', async () => {
  expect(levels(await run({ bbb2: [503, new Error('reset'), LIVE] }))).toEqual(['ok', 'ok', 'ok']);
});

test('an ended broadcast is only a warning', async () => {
  expect((await run({ bbb2: `${LIVE}#EXT-X-ENDLIST\n` }))[1].level).toBe('warning');
});

test('a camera known to be off is a warning, also when it comes back', async () => {
  const options = { knownOffline: { bbb2: 'off' } };
  expect((await run({ bbb2: 404 }, options))[1]).toMatchObject({ level: 'warning', message: 'HTTP 404 (known: off)' });
  expect((await run({}, options))[1]).toMatchObject({ level: 'warning', message: expect.stringContaining('responds again') });
});

test('a new camera on the source page is an error with its name and address', async () => {
  const rows = await run({ source: `${SOURCE}\n${sourceHtml(['Three', 'ccc3'])}` });
  expect(rows[2]).toMatchObject({ level: 'error', name: 'Three', message: expect.stringContaining('/ccc3.m3u8') });
});

test('a camera gone from the source page is a warning; an unreadable list is an error', async () => {
  expect((await run({ source: sourceHtml(['One', 'aaa1']) }))[2]).toMatchObject({ level: 'warning', name: 'Two' });
  expect((await run({ source: '<html>new layout</html>' }))[2].level).toBe('error');
});

test('names are read from the source page, with the id as a fallback', () => {
  expect([...parseSourceCameras(`${sourceHtml(['Duninów 1', 'ddd4'])}\n"/streams/eee5.m3u8"`)])
    .toEqual([['ddd4', 'Duninów 1'], ['eee5', 'eee5']]);
});
