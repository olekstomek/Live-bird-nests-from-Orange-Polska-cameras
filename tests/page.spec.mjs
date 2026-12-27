// Browser tests of the page. Every test runs on both versions: the ES modules (index.html) and the generated
// single file (single-file/index.html), so a broken join or a wrong CSP hash in the generator fails here.
//
// The Orange CDN and player.syntion.pl are mocked: the tests don't depend on which cameras are on air today.
// Only hls.js itself is loaded from jsDelivr, exactly as the page does it (with its SRI hash).
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { CAMERAS, PREFS_KEY } from '../js/config.js';

const PAGES = { modules: '/', 'single-file': '/single-file/' };
const ENDED_PLAYLIST = '#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:6\n#EXT-X-MEDIA-SEQUENCE:0\n'
  + '#EXTINF:6.0,\nseg0.ts\n#EXT-X-ENDLIST\n';

/** Collects page errors, console errors and CSP violations; the test checks them at the end. */
async function watchProblems(page) {
  const problems = [];
  page.on('pageerror', e => problems.push(`pageerror: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation',
      e => console.error(`CSP violation: ${e.violatedDirective} ${e.blockedURI}`));
  });
  return problems;
}

/** Stream mock: every playlist has ended (ENDLIST), unless `status` gives an HTTP error for a stream id. */
async function mockStreams(page, status = {}) {
  await page.route(/^https:\/\/[^/]+\.cache\.orange\.pl\//, route => {
    const id = route.request().url().match(/streams\/([^/.]+)\.m3u8/)?.[1];
    if (id && status[id]) return route.fulfill({ status: status[id], body: 'Not found' });
    return route.fulfill({
      status: 200,
      headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/vnd.apple.mpegurl' },
      body: ENDED_PLAYLIST,
    });
  });
  await page.route('https://player.syntion.pl/**', route => route.fulfill({
    status: 200, contentType: 'text/html', body: '<!DOCTYPE html><title>player stub</title><p>player</p>',
  }));
}

/** Live stream mock: a playlist without ENDLIST whose segments are one tiny real H.264/AAC segment. */
const SEGMENT = readFileSync(new URL('./fixtures/segment.ts', import.meta.url));
const livePlaylist = n => '#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:2\n#EXT-X-MEDIA-SEQUENCE:0\n'
  + Array.from({ length: n }, (_, i) => `#EXTINF:2.0,\nseg${i}.ts\n`).join('');
async function mockLiveStreams(page, segments = 5) {
  const playlist = livePlaylist(segments);
  await page.route(/^https:\/\/[^/]+\.cache\.orange\.pl\//, route => {
    const isTs = route.request().url().endsWith('.ts');
    return route.fulfill({
      status: 200,
      headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': isTs ? 'video/mp2t' : 'application/vnd.apple.mpegurl' },
      body: isTs ? SEGMENT : playlist,
    });
  });
}

/** Pretends the tab went to the background (or came back), as far as the page can tell. */
const setTabHidden = (page, hidden) => page.evaluate(h => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
  document.dispatchEvent(new Event('visibilitychange'));
}, hidden);

const tiles = page => page.locator('#grid > .tile');

/** Wake Lock stub: counts requests; like a real browser, it releases the lock when the tab is hidden. */
const stubWakeLock = page => page.addInitScript(() => {
  const log = window.wakeLog = { requests: 0, active: 0 };
  const sentinel = () => {
    const s = new EventTarget();
    s.released = false;
    s.release = async () => {
      if (s.released) return;
      s.released = true; log.active--;
      s.dispatchEvent(new Event('release'));
    };
    document.addEventListener('visibilitychange', () => { if (document.hidden) s.release(); });
    return s;
  };
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: {
    request: async type => { if (type !== 'screen') throw new TypeError(type); log.requests++; log.active++; return sentinel(); },
  } });
});
const wakeLog = page => page.evaluate(() => ({ ...window.wakeLog }));

for (const [version, url] of Object.entries(PAGES)) {
  test.describe(version, () => {
    test('loads without errors or CSP violations, with every camera', async ({ page }) => {
      const problems = await watchProblems(page);
      await mockStreams(page);
      await page.goto(url);
      await expect(tiles(page)).toHaveCount(CAMERAS.length);
      await expect(page).toHaveTitle('Live bird nests from Orange Polska cameras');
      await expect(page.locator('#camsBtn')).toHaveText(`Cameras (${CAMERAS.length}/${CAMERAS.length})`);
      // hls.js loaded and played the (mocked) playlists: the first tile ends up "ended"
      await expect(tiles(page).first()).toHaveAttribute('data-state', 'ended');
      await expect(tiles(page).first().locator('.msg')).toContainText('Stream ended');
      expect(problems).toEqual([]);
    });

    test('the page behind an open dialog does not scroll', async ({ page }) => {
      await mockStreams(page);
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(url);
      const scrollY = () => page.evaluate(() => scrollY);
      const wheelAt = async (x, y) => {
        await page.mouse.move(x, y);
        for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 600); await page.waitForTimeout(100); }
      };
      // Without a dialog the wheel does scroll the page, so the checks below mean something
      await wheelAt(60, 600);
      expect(await scrollY()).toBeGreaterThan(0);
      await page.evaluate(() => scrollTo(0, 0));
      for (const [button, dialog] of [['#camsBtn', '#camDialog'], ['#infoBtn', '#infoDialog']]) {
        await page.locator(button).click();
        await expect(page.locator(dialog)).toBeVisible();
        await wheelAt(60, 600);  // the backdrop
        await wheelAt(640, 400); // the list or text, past its end
        expect(await scrollY()).toBe(0);
        await page.keyboard.press('Escape');
      }
    });

    test('a page that hangs on hls.js warns, reloads by itself, waits longer each time and then recovers', async ({ page }) => {
      const problems = await watchProblems(page);
      await mockStreams(page);
      let hang = true, loads = 0;
      page.on('request', r => { if (r.isNavigationRequest() && r.frame() === page.mainFrame()) loads++; });
      await page.route('https://cdn.jsdelivr.net/**', route => (hang ? undefined : route.continue()));
      await page.clock.install();
      await page.goto(url, { waitUntil: 'commit' });
      const box = page.locator('.load-warning');
      await expect(page.locator('#camDialog')).toBeAttached(); // parsed up to the hls.js script
      await page.clock.runFor(9_000);
      await expect(box).toHaveCount(0);
      await page.clock.runFor(1_500);
      await expect(box).toContainText('Some parts of the page did not load.');
      await expect(box).toContainText(/Reloading automatically in (10|9) s\./);
      expect(loads).toBe(1);
      await page.clock.runFor(10_000);
      await expect.poll(() => loads).toBe(2);
      // Still no answer: the next countdown is twice as long
      await expect(page.locator('#camDialog')).toBeAttached();
      await expect(box).toHaveCount(0);
      await page.clock.runFor(10_500);
      await expect(box).toContainText(/in (20|19) s\./);
      // By hand, and this time everything loads
      hang = false;
      await box.getByRole('button', { name: 'Reload now' }).click();
      await expect(tiles(page)).toHaveCount(CAMERAS.length);
      await page.clock.runFor(15_000);
      await expect(box).toHaveCount(0);
      expect(loads).toBe(3);
      expect(await page.evaluate(() => sessionStorage.getItem('multiCamReloads'))).toBeNull();
      expect(problems).toEqual([]);
    });

    test('the load warning goes away when hls.js arrives late', async ({ page }) => {
      await mockStreams(page);
      let release;
      const late = new Promise(resolve => { release = resolve; });
      await page.route('https://cdn.jsdelivr.net/**', async route => { await late; await route.continue(); });
      await page.clock.install();
      await page.goto(url, { waitUntil: 'commit' });
      await expect(page.locator('#camDialog')).toBeAttached();
      await page.clock.runFor(10_500);
      await expect(page.locator('.load-warning')).toBeVisible();
      release();
      await expect(tiles(page)).toHaveCount(CAMERAS.length);
      await expect(page.locator('.load-warning')).toHaveCount(0);
    });

    test('hls.js blocked: warning at once, no reload while offline, none needed in iframe mode', async ({ page, context }) => {
      await mockStreams(page);
      let loads = 0;
      page.on('request', r => { if (r.isNavigationRequest() && r.frame() === page.mainFrame()) loads++; });
      await page.route('https://cdn.jsdelivr.net/**', route => route.abort());
      // A browser without native HLS (recent Chrome has it, and then plays without hls.js)
      await page.addInitScript(() => { HTMLMediaElement.prototype.canPlayType = () => ''; });
      await page.clock.install();
      await page.goto(url);
      const box = page.locator('.load-warning');
      await expect(box).toBeVisible();
      await page.locator('#langBtn').click();
      await page.clock.runFor(1_000);
      await expect(box).toContainText('Nie wszystkie elementy strony się załadowały.');
      await context.setOffline(true);
      await page.clock.runFor(15_000);
      await expect(box).toContainText('Brak sieci.');
      expect(loads).toBe(1);
      await context.setOffline(false);
      await page.locator('#mode').selectOption('iframe');
      await expect(box).toHaveCount(0);
      await page.clock.runFor(15_000);
      expect(loads).toBe(1);
    });

    test('the automatic reload waits until an open dialog is closed', async ({ page }) => {
      await mockStreams(page);
      let loads = 0;
      page.on('request', r => { if (r.isNavigationRequest() && r.frame() === page.mainFrame()) loads++; });
      await page.route('https://cdn.jsdelivr.net/**', route => route.abort());
      await page.addInitScript(() => { HTMLMediaElement.prototype.canPlayType = () => ''; });
      await page.clock.install();
      await page.goto(url);
      await expect(page.locator('.load-warning')).toBeVisible();
      await page.locator('#camsBtn').click();
      await page.clock.runFor(15_000);
      await expect(page.locator('#camDialog')).toBeVisible();
      await expect(page.locator('.load-warning')).toContainText('in 0 s.');
      expect(loads).toBe(1);
      await page.keyboard.press('Escape');
      await expect(page.locator('#camDialog')).toBeHidden();
      await page.clock.runFor(1_500);
      await expect.poll(() => loads).toBe(2);
    });

    test('a failed stylesheet from elsewhere (e.g. a browser extension) does not warn', async ({ page }) => {
      await mockStreams(page);
      await page.goto(url);
      await expect(tiles(page)).toHaveCount(CAMERAS.length);
      await page.evaluate(() => new Promise(resolve => {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = 'https://example.invalid/extension.css';
        link.addEventListener('error', resolve); // runs after load-guard.js, which listens in the capture phase
        document.head.append(link);
      }));
      await expect(page.locator('.load-warning')).toHaveCount(0);
    });

    test('tile buttons are finger-sized on a touch screen', async ({ browser, baseURL }) => {
      const context = await browser.newContext({ baseURL, viewport: { width: 412, height: 839 }, hasTouch: true, isMobile: true });
      const page = await context.newPage();
      await mockStreams(page);
      await page.goto(url);
      const controls = tiles(page).first().locator('.actions > *');
      await expect(controls).toHaveCount(2);
      for (const control of await controls.all()) {
        const { width, height } = await control.boundingBox();
        expect(Math.min(width, height)).toBeGreaterThanOrEqual(36);
      }
      await context.close();
    });

    test('a missing stream retries with backoff and jitter', async ({ page }) => {
      await mockStreams(page, { [CAMERAS[0].id]: 404 });
      await page.goto(url);
      const first = tiles(page).first();
      await expect(first).toHaveAttribute('data-state', 'error');
      const msg = await first.locator('.msg').textContent();
      const [, code, seconds] = msg.match(/No signal \((\d+)\)\. Retrying in (\d+) s\./) || [];
      expect(code).toBe('404');
      // RETRY_MIN_MS = 10 s ± 20%; the countdown may have ticked once or twice before the message was read
      expect(Number(seconds)).toBeGreaterThanOrEqual(6);
      expect(Number(seconds)).toBeLessThanOrEqual(12);
    });

    test('the retry message counts down, also when the system clock changes, and "Pause" stops it', async ({ page }) => {
      await mockStreams(page, { [CAMERAS[0].id]: 404 });
      await page.goto(url);
      const first = tiles(page).first();
      await expect(first).toHaveAttribute('data-state', 'error');
      // Every text the message shows from now on
      await first.locator('.msg').evaluate(el => {
        window.seen = [el.textContent];
        new MutationObserver(() => window.seen.push(el.textContent)).observe(el, { childList: true });
        // The system clock is set back by a minute
        const now = Date.now;
        Date.now = () => now() - 60_000;
      });
      await expect.poll(() => page.evaluate(() => window.seen.length)).toBeGreaterThanOrEqual(4);
      const texts = await page.evaluate(() => window.seen.slice(0, 4));
      const seconds = texts.map(t => Number(t.match(/^No signal \(404\)\. Retrying in (\d+) s\.$/)?.[1]));
      expect(seconds).toEqual([0, 1, 2, 3].map(i => seconds[0] - i));

      await page.locator('#playBtn').click();
      await expect(first).toHaveAttribute('data-state', 'idle');
      const count = await page.evaluate(() => window.seen.length);
      await page.waitForTimeout(1500);
      expect(await page.evaluate(() => window.seen.length)).toBe(count);
    });

    test('back online, a camera waiting for its retry starts at once, but not during "Pause"', async ({ page, context }) => {
      await mockStreams(page, Object.fromEntries(CAMERAS.map(c => [c.id, 503])));
      await page.goto(url);
      const first = tiles(page).first(), btn = page.locator('#playBtn');
      const reconnect = async () => { await context.setOffline(true); await context.setOffline(false); };
      await expect(first).toHaveAttribute('data-state', 'error');
      await page.unrouteAll();
      await mockLiveStreams(page);

      await btn.click();
      await expect(first).toHaveAttribute('data-state', 'idle');
      await reconnect();
      await page.waitForTimeout(1000);
      await expect(page.locator('#grid > .tile[data-state="idle"]')).toHaveCount(CAMERAS.length);

      // Failing again, then the network is back: live well before the 8 s of the shortest retry
      await page.unrouteAll();
      await mockStreams(page, Object.fromEntries(CAMERAS.map(c => [c.id, 503])));
      await btn.click();
      await expect(first).toHaveAttribute('data-state', 'error');
      await page.unrouteAll();
      await mockLiveStreams(page);
      await reconnect();
      await expect(first).toHaveAttribute('data-state', 'live', { timeout: 4000 });
    });

    test('back online, a camera stuck on a dead connection starts again, a playing one is left alone', async ({ page, context }) => {
      const stuckId = CAMERAS[1].id;
      let hang = true;
      await mockLiveStreams(page);
      // Never answered, like a request sent just before the network went down
      await page.route(new RegExp(stuckId), route => (hang ? undefined : route.fallback()));
      await page.goto(url);
      const playing = tiles(page).nth(0), stuck = tiles(page).nth(1);
      await expect(playing).toHaveAttribute('data-state', 'live');
      await expect(stuck).toHaveAttribute('data-state', 'loading');
      await page.waitForTimeout(1000);   // past the start queue: its request is hanging
      await playing.locator('video').evaluate(v => { window.playingVideo = v; });
      hang = false;
      await context.setOffline(true);
      await context.setOffline(false);
      await expect(stuck).toHaveAttribute('data-state', 'live', { timeout: 4000 });
      expect(await playing.locator('video').evaluate(v => v === window.playingVideo)).toBe(true);
    });

    // The router lost its uplink: requests fail, but the browser sees no "offline" / "online".
    // Two cameras: the first retries 8-12 s after the start, the second 15-19 s (its first failure takes 7 s).
    const [camA, camB] = CAMERAS;
    const mockTwoCameras = async (page, answerA, isDown) => {
      const requests = { [camA.id]: 0, [camB.id]: 0 };
      await page.addInitScript(([key, off]) => localStorage.setItem(key, JSON.stringify({ off })),
        [PREFS_KEY, CAMERAS.slice(2).map(c => c.id)]);
      await mockLiveStreams(page);
      await page.route(/\.m3u8$/, async route => {
        const id = [camA.id, camB.id].find(i => route.request().url().includes(i));
        const n = ++requests[id];
        if (isDown(id)) {
          if (id === camB.id && n === 1) await new Promise(r => { setTimeout(r, 7000); });
          return route.abort('connectionfailed');
        }
        if (id === camB.id || answerA === 'live') return route.fallback();
        return route.fulfill({
          status: answerA === 404 ? 404 : 200, headers: { 'Access-Control-Allow-Origin': '*' }, body: ENDED_PLAYLIST,
        });
      });
      return requests;
    };

    for (const [answerA, stateA] of [['live', 'live'], [404, 'error'], ['ended', 'ended']]) {
      test(`after an outage the first camera to get an answer (${answerA}) wakes the others`, async ({ page }) => {
        let down = true;
        const requests = await mockTwoCameras(page, answerA, () => down);
        await page.goto(url);
        const a = tiles(page).nth(0), b = tiles(page).nth(1);
        await expect(a).toHaveAttribute('data-state', 'error');
        // The network comes back once both have failed; A is the first to try again
        await expect(b).toHaveAttribute('data-state', 'error', { timeout: 10_000 });
        const before = requests[camA.id];
        down = false;
        await expect.poll(() => requests[camA.id], { timeout: 6000, intervals: [100] }).toBeGreaterThan(before);
        await expect(b).toHaveAttribute('data-state', 'live', { timeout: 2500 });   // its own retry is 3 s away or more
        await expect(a).toHaveAttribute('data-state', stateA);
      });
    }

    test('a camera that played through a short outage wakes the others', async ({ page }) => {
      let down = true, drop = 0;   // drop: how many playlist refreshes of A get no answer
      await mockTwoCameras(page, 'live', () => false);
      await page.route(/\.m3u8$/, route => {
        const isA = route.request().url().includes(camA.id);
        return (isA ? drop > 0 && drop-- : down) ? route.abort('connectionfailed') : route.fallback();
      });
      await page.goto(url);
      const a = tiles(page).nth(0), b = tiles(page).nth(1);
      await expect(b).toHaveAttribute('data-state', 'error');
      await expect(a).toHaveAttribute('data-state', 'live');
      await a.locator('video').evaluate(v => { window.playingVideo = v; });
      down = false;
      drop = 1;
      await expect(b).toHaveAttribute('data-state', 'live', { timeout: 5000 });   // its own retry comes 8 s after its error
      expect(drop).toBe(0);
      // A was never restarted
      expect(await a.locator('video').evaluate(v => v === window.playingVideo)).toBe(true);
    });

    test('a camera that is off (404) does not wake the others over and over', async ({ page }) => {
      const requests = await mockTwoCameras(page, 404, id => id === camB.id);
      await page.goto(url);
      const b = tiles(page).nth(1);
      await expect(b).toHaveAttribute('data-state', 'error', { timeout: 10_000 });
      await expect.poll(() => requests[camA.id], { timeout: 6000, intervals: [100] }).toBeGreaterThan(1);
      await page.waitForTimeout(1500);
      await expect(b).toHaveAttribute('data-state', 'error');
      expect(requests[camB.id]).toBe(1);
    });

    test('the summary reaches screen readers once it settles', async ({ page }) => {
      await mockStreams(page);
      await page.goto(url);
      await expect(page.locator('#summary')).toHaveText(`live: 0 / ${CAMERAS.length} (${CAMERAS.length} in total)`);
      await expect(page.locator('#summaryLive')).toHaveText(`live: 0 / ${CAMERAS.length} (${CAMERAS.length} in total)`, { timeout: 5000 });
    });

    test('camera selection and order are remembered', async ({ page }) => {
      const problems = await watchProblems(page);
      await mockStreams(page);
      await page.goto(url);
      await page.locator('#camsBtn').click();
      const dialog = page.locator('#camDialog');
      await expect(dialog).toBeVisible();
      // Untick the first camera, move the (new) first one down
      await dialog.getByRole('checkbox', { name: CAMERAS[0].name }).uncheck();
      await dialog.getByRole('button', { name: `Move down: ${CAMERAS[1].name}` }).click();
      await dialog.getByRole('button', { name: 'Done' }).click();
      await expect(dialog).toBeHidden();
      await expect(tiles(page)).toHaveCount(CAMERAS.length - 1);
      await expect(tiles(page).nth(0)).toHaveAttribute('aria-label', CAMERAS[2].name);
      await expect(tiles(page).nth(1)).toHaveAttribute('aria-label', CAMERAS[1].name);

      await page.reload();
      await expect(tiles(page)).toHaveCount(CAMERAS.length - 1);
      await expect(tiles(page).nth(0)).toHaveAttribute('aria-label', CAMERAS[2].name);

      // "Default" asks first, then restores every camera in the configured order
      page.once('dialog', d => d.accept());
      await page.locator('#camsBtn').click();
      await dialog.getByRole('button', { name: 'Default' }).click();
      await dialog.getByRole('button', { name: 'Done' }).click();
      await expect(tiles(page)).toHaveCount(CAMERAS.length);
      await expect(tiles(page).nth(0)).toHaveAttribute('aria-label', CAMERAS[0].name);
      expect(problems).toEqual([]);
    });

    test('the camera dialog marks the cameras that are not streaming, also those not selected', async ({ page }) => {
      const problems = await watchProblems(page);
      const [ended, missing, unreachable] = CAMERAS;
      let endedIsBack = false;
      await page.addInitScript(([key, off]) => localStorage.setItem(key, JSON.stringify({ off })),
        [PREFS_KEY, CAMERAS.slice(1).map(c => c.id)]);
      await mockLiveStreams(page);
      await page.route(/\.m3u8$/, route => {
        const reqUrl = route.request().url();
        const headers = { 'Access-Control-Allow-Origin': '*' };
        if (reqUrl.includes(ended.id) && !endedIsBack) return route.fulfill({ status: 200, headers, body: ENDED_PLAYLIST });
        if (reqUrl.includes(missing.id)) return route.fulfill({ status: 404, headers, body: 'Not found' });
        if (reqUrl.includes(unreachable.id)) return route.abort('connectionfailed');
        return route.fallback();
      });
      await page.goto(url);
      const row = cam => page.locator(`#camList li[data-id="${cam.id}"]`);
      const badges = page.locator('#camList .status:visible');
      await page.locator('#camsBtn').click();
      // Only these two: no answer at all (the third camera) says nothing about the camera
      await expect(badges).toHaveText(['off air', 'off air']);
      await expect(row(ended).locator('.status')).toHaveAttribute('title', 'Stream ended');
      await expect(row(missing).locator('.status')).toHaveAttribute('title', 'No signal (404)');
      await expect(row(missing).getByRole('checkbox')).toHaveAccessibleName(`${missing.name} off air`);
      // The results came in without moving the focus, and stay when the list is rendered again
      await expect(row(ended).getByRole('checkbox')).toBeFocused();
      await row(missing).getByRole('checkbox').check();
      await expect(badges).toHaveCount(2);

      // Checked again each time the dialog opens
      await page.keyboard.press('Escape');
      endedIsBack = true;
      await page.locator('#camsBtn').click();
      await expect(badges).toHaveCount(1);
      await expect(row(missing).locator('.status')).toBeVisible();
      // The two deliberate failures are logged by the browser itself; nothing else may be
      expect(problems.filter(p => !/Failed to load resource/.test(p))).toEqual([]);
    });

    test('opening the camera dialog again does not wait for a check that got no answer yet', async ({ page }) => {
      let networkIsBack = false;
      const held = [];
      await mockStreams(page); // every stream has ended
      await page.goto(url);
      await expect(tiles(page).first()).toHaveAttribute('data-state', 'ended');
      await page.route(/\.m3u8$/, route => (networkIsBack ? route.fallback() : void held.push(route)));
      await page.locator('#camsBtn').click();
      await expect.poll(() => held.length).toBeGreaterThanOrEqual(CAMERAS.length);
      await page.keyboard.press('Escape');

      networkIsBack = true;
      const badges = page.locator('#camList .status:visible');
      await page.locator('#camsBtn').click();
      await expect(badges).toHaveCount(CAMERAS.length);
      // The first check ends without an answer only now: it must not remove the newer results
      const failed = [];
      page.on('requestfailed', r => failed.push(r.url()));
      await Promise.all(held.map(route => route.abort('connectionfailed')));
      await expect.poll(() => failed.length).toBe(held.length);
      await page.evaluate(() => new Promise(done => setTimeout(done)));
      await expect(badges).toHaveCount(CAMERAS.length);
    });

    test('the "off air" badge fits next to the arrow buttons on a 320 px phone', async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width: 320, height: 800 }, hasTouch: true, isMobile: true });
      const page = await context.newPage();
      await mockStreams(page);
      await page.goto(url);
      await page.locator('#camsBtn').click();
      const badge = page.locator('#camList .status:visible').first();
      await expect(badge).toHaveText('off air');
      const [b, up] = [await badge.boundingBox(), await page.locator('#camList [data-act="up"]').first().boundingBox()];
      expect(b.x + b.width).toBeLessThanOrEqual(up.x);
      await context.close();
    });

    test('"Remember for the next visit" switched off keeps the selection for this visit only', async ({ page }) => {
      await mockStreams(page);
      await page.goto(url);
      const dialog = page.locator('#camDialog');
      const remember = dialog.getByRole('checkbox', { name: 'Remember for the next visit' });
      const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('multiCamPrefs')));
      await page.locator('#camsBtn').click();
      await expect(remember).toBeChecked();
      await dialog.getByRole('checkbox', { name: CAMERAS[0].name }).uncheck();
      expect((await saved()).off).toEqual([CAMERAS[0].id]);

      // Switching it off also forgets what was saved, but changes nothing on the page
      await remember.uncheck();
      await dialog.getByRole('checkbox', { name: CAMERAS[1].name }).uncheck();
      await dialog.getByRole('button', { name: 'Done' }).click();
      await expect(tiles(page)).toHaveCount(CAMERAS.length - 2);
      await expect(page.locator('#summary')).toHaveText(`live: 0 / ${CAMERAS.length - 2} (${CAMERAS.length} in total)`);
      await page.locator('#cols').selectOption('3');   // the other settings are still saved
      expect(await saved()).toMatchObject({ remember: false, cols: '3' });
      expect(await saved()).not.toHaveProperty('order');
      expect(await saved()).not.toHaveProperty('off');

      await page.reload();
      await expect(tiles(page)).toHaveCount(CAMERAS.length);
      await expect(page.locator('#cols')).toHaveValue('3');

      // Switched on again, it saves the selection as it is now
      await page.locator('#camsBtn').click();
      await expect(remember).not.toBeChecked();
      await dialog.getByRole('checkbox', { name: CAMERAS[2].name }).uncheck();
      await remember.check();
      await page.reload();
      await expect(tiles(page)).toHaveCount(CAMERAS.length - 1);
      await page.locator('#camsBtn').click();
      await expect(remember).toBeChecked();
    });

    test('"Remember for the next visit" is described, and switching it off is followed by other open tabs', async ({ page, context }) => {
      const other = await context.newPage();
      for (const p of [page, other]) {
        await mockStreams(p);
        await p.goto(url);
      }
      await page.locator('#camsBtn').click();
      await expect(page.locator('#rememberHint')).toBeVisible();
      await expect(page.locator('#remember')).toHaveAccessibleDescription(/^Without it, a reload or the next visit brings back all cameras/);

      const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('multiCamPrefs')));
      await page.locator('#remember').uncheck();
      await expect(other.locator('#remember')).not.toBeChecked();
      await other.locator('#cols').selectOption('3');   // a save in the other tab doesn't bring the selection back
      expect(await saved()).toMatchObject({ remember: false, cols: '3' });
      expect(await saved()).not.toHaveProperty('order');

      await page.locator('#remember').check();
      await expect(other.locator('#remember')).toBeChecked();
    });

    test('a corrupted localStorage does not break the page', async ({ page }) => {
      await mockStreams(page);
      await page.addInitScript(() => localStorage.setItem('multiCamPrefs', '{not json'));
      await page.goto(url);
      await expect(tiles(page)).toHaveCount(CAMERAS.length);
    });

    test('language switch is applied and remembered', async ({ page }) => {
      await mockStreams(page);
      await page.goto(url);
      await page.locator('#langBtn').click();
      await expect(page).toHaveTitle('Gniazda ptaków na żywo z kamer Orange Polska');
      await expect(page.locator('html')).toHaveAttribute('lang', 'pl');
      await page.reload();
      await expect(page.locator('#reload')).toHaveText('Odśwież wszystkie');
      await expect(page.locator('#langBtn')).toHaveText('EN');
    });

    test('the theme follows the system until light or dark is picked, and the choice is remembered', async ({ page }) => {
      const problems = await watchProblems(page);
      await mockStreams(page);
      await page.emulateMedia({ colorScheme: 'dark' });
      await page.goto(url);
      const html = page.locator('html'), btn = page.locator('#themeBtn');
      const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      const DARK = 'rgb(17, 19, 21)', LIGHT = 'rgb(241, 243, 245)';
      await expect(btn).toHaveAccessibleName(/^Theme: automatic/);
      expect(await background()).toBe(DARK);
      await page.emulateMedia({ colorScheme: 'light' });   // the system switches while the page is open
      await expect(html).toHaveAttribute('data-theme', 'light');
      expect(await background()).toBe(LIGHT);

      await btn.click();   // the first click is always visible: from automatic to the opposite of the system theme
      await expect(btn).toHaveAccessibleName('Theme: dark. Click to change to: light');
      await expect(btn.locator('svg:visible')).toHaveClass('dark');
      expect(await background()).toBe(DARK);
      await page.reload();
      await expect(btn).toHaveAccessibleName(/^Theme: dark/);
      await expect(html).toHaveAttribute('data-theme', 'dark');

      await btn.click();
      await expect(btn).toHaveAccessibleName(/^Theme: light/);
      await expect(html).toHaveAttribute('data-theme', 'light');
      await btn.click();   // back to automatic
      await page.reload();
      await expect(btn).toHaveAccessibleName('Theme: automatic (as in the system). Click to change to: dark');
      await page.emulateMedia({ colorScheme: 'dark' });   // the next theme changes with the system
      await expect(btn).toHaveAccessibleName('Theme: automatic (as in the system). Click to change to: light');
      expect(problems).toEqual([]);
    });

    test('the saved theme is applied before the page is drawn', async ({ page }) => {
      await mockStreams(page);
      await page.emulateMedia({ colorScheme: 'dark' });
      await page.addInitScript(key => {
        localStorage.setItem(key, JSON.stringify({ theme: 'light' }));
        // The theme at the moment <body> appears; the app itself (a module) runs only after the whole page is parsed
        new MutationObserver((_, observer) => {
          if (!document.body) return;
          window.themeAtBody = document.documentElement.dataset.theme;
          observer.disconnect();
        }).observe(document, { childList: true, subtree: true });
      }, PREFS_KEY);
      await page.goto(url);
      expect(await page.evaluate(() => window.themeAtBody)).toBe('light');
    });

    test('the theme picked in one tab is followed by the others', async ({ page, context }) => {
      const other = await context.newPage();
      for (const p of [page, other]) {
        await mockStreams(p);
        await p.emulateMedia({ colorScheme: 'dark' });
        await p.goto(url);
      }
      await page.locator('#themeBtn').click();
      await expect(other.locator('html')).toHaveAttribute('data-theme', 'light');
      await other.locator('#cols').selectOption('3');   // a save in the other tab doesn't undo it
      await page.reload();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    });

    test('the color of the browser bar follows the theme', async ({ page }) => {
      await page.emulateMedia({ colorScheme: 'dark' });
      await mockStreams(page);
      await page.goto(url);
      // The bar is the page background: theme.js repeats the colors of css/style.css, and they must stay the same
      const colors = () => page.evaluate(() => {
        const probe = document.createElement('i');
        probe.style.color = document.querySelector('meta[name="theme-color"]').content;
        document.body.append(probe);
        const bar = getComputedStyle(probe).color;
        probe.remove();
        return { bar, background: getComputedStyle(document.body).backgroundColor };
      });
      const dark = 'rgb(17, 19, 21)', light = 'rgb(241, 243, 245)';
      expect(await colors()).toEqual({ bar: dark, background: dark });
      await page.locator('#themeBtn').click();   // from automatic (dark) to light
      expect(await colors()).toEqual({ bar: light, background: light });
    });

    test('in the light theme the tiles stay dark, with light texts', async ({ page }) => {
      await mockStreams(page);
      await page.emulateMedia({ colorScheme: 'light' });
      await page.goto(url);
      const colors = await tiles(page).first().evaluate(t =>
        [getComputedStyle(t).backgroundColor, getComputedStyle(t.querySelector('.name')).color]);
      expect(colors).toEqual(['rgb(27, 30, 33)', 'rgb(232, 234, 237)']);
    });

    test('leaving zoom starts only the tiles on screen', async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await mockLiveStreams(page);
      const asked = new Set(); // stream ids whose playlist was requested
      page.on('request', r => { const id = r.url().match(/streams\/([^/.]+)\.m3u8/)?.[1]; if (id) asked.add(id); });
      await page.goto(url);
      const first = tiles(page).first(), second = tiles(page).nth(1), last = tiles(page).last();
      await expect(second).toHaveAttribute('data-state', 'live');
      await first.locator('.actions button').click();
      await expect(second).toHaveAttribute('data-state', 'idle');
      await page.keyboard.press('Escape');
      await expect(first).toHaveAttribute('data-state', 'live');
      await expect(second).toHaveAttribute('data-state', 'live');
      await page.waitForTimeout(CAMERAS.length * 250); // the start queue would have reached the last tile by now
      await expect(last).toHaveAttribute('data-state', 'idle');
      expect(asked.has(CAMERAS.at(-1).id)).toBe(false);
      // Zoomed in further down: the page returns to that tile, and the ones at the top stay paused
      await last.scrollIntoViewIfNeeded();
      await expect(last).toHaveAttribute('data-state', 'live');
      await last.locator('.actions button').click();
      await page.keyboard.press('Escape');
      await expect(last).toBeInViewport();
      await expect(tiles(page).nth(CAMERAS.length - 2)).toHaveAttribute('data-state', 'live');
      await expect(first).toHaveAttribute('data-state', 'idle');
    });

    test('zoom in and back with Escape', async ({ page }) => {
      await mockStreams(page);
      await page.goto(url);
      const first = tiles(page).first();
      await first.hover();
      await first.getByRole('button', { name: `Zoom in: ${CAMERAS[0].name}` }).click();
      await expect(page.locator('body')).toHaveClass(/focus/);
      await expect(tiles(page).nth(1)).toBeHidden();
      await page.keyboard.press('Escape');
      await expect(page.locator('body')).not.toHaveClass(/focus/);
      await expect(tiles(page).nth(1)).toBeVisible();
    });

    test('iframe mode embeds player.syntion.pl where a page exists', async ({ page }) => {
      const problems = await watchProblems(page);
      await mockStreams(page);
      await page.goto(url);
      await page.locator('#mode').selectOption('iframe');
      const withPage = CAMERAS.findIndex(c => c.page), withoutPage = CAMERAS.findIndex(c => !c.page);
      await expect(tiles(page).nth(withPage).locator('iframe'))
        .toHaveAttribute('src', `https://player.syntion.pl/${CAMERAS[withPage].page}.html`);
      // A camera without a page stays on hls.js (here: the mocked playlist has ended)
      await tiles(page).nth(withoutPage).scrollIntoViewIfNeeded();
      await expect(tiles(page).nth(withoutPage)).toHaveAttribute('data-state', 'ended');
      await expect(tiles(page).nth(withoutPage).locator('iframe')).toHaveCount(0);
      await expect(page.locator('#summary')).toContainText('in iframe');
      expect(problems).toEqual([]);
    });

    test('"Pause" stops every stream and its downloads, "Play" resumes the same players', async ({ page }) => {
      const problems = await watchProblems(page);
      await stubWakeLock(page);
      await mockLiveStreams(page);
      let requests = 0;
      page.on('request', r => { if (r.url().includes('.cache.orange.pl/')) requests++; });
      await page.goto(url);
      const first = tiles(page).first(), video = first.locator('video'), btn = page.locator('#playBtn');
      const live = page.locator('#grid > .tile[data-state="live"]');
      const idle = page.locator('#grid > .tile[data-state="idle"]');
      await expect(first).toHaveAttribute('data-state', 'live');
      await expect(btn).toHaveText('Pause');
      await video.evaluate(v => { window.firstVideo = v; });

      const box = await btn.boundingBox();
      await btn.click();   // some tiles are still waiting in the start queue: they must not start either
      await expect(btn).toHaveText('Play');
      await expect(idle).toHaveCount(CAMERAS.length);
      expect((await btn.boundingBox()).width).toBe(box.width);   // the header doesn't re-wrap
      // Also the tiles off screen say "Paused", not "Paused (off screen)"
      await expect(idle.locator('.msg')).toHaveText(CAMERAS.map(() => 'Paused'));
      expect(await video.evaluate(v => v.paused)).toBe(true);
      await page.waitForTimeout(500);   // requests already on their way
      const before = requests;

      // Nothing but the button starts them: scrolling, zoom in and out, a tab switch
      await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
      await page.evaluate(() => scrollTo(0, 0));
      await first.locator('.bar button').click();
      await page.keyboard.press('Escape');
      await setTabHidden(page, true);
      await setTabHidden(page, false);
      await page.waitForTimeout(3000);
      await expect(idle).toHaveCount(CAMERAS.length);
      expect(requests).toBe(before);
      expect(await video.evaluate(v => v.paused)).toBe(true);

      await btn.click();
      await expect(btn).toHaveText('Pause');
      await expect(first).toHaveAttribute('data-state', 'live');
      await expect.poll(() => live.count()).toBeGreaterThan(1);
      expect(await video.evaluate(v => v === window.firstVideo && !v.paused)).toBe(true);
      expect(problems).toEqual([]);
    });

    test('"Play" jumps to the live edge instead of playing the past', async ({ page }) => {
      let segments = 5;   // grows during the pause, like a live playlist
      await page.route(/^https:\/\/[^/]+\.cache\.orange\.pl\//, route => {
        const isTs = route.request().url().endsWith('.ts');
        return route.fulfill({
          status: 200,
          headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': isTs ? 'video/mp2t' : 'application/vnd.apple.mpegurl' },
          body: isTs ? SEGMENT : livePlaylist(segments),
        });
      });
      await page.goto(url);
      const first = tiles(page).first(), btn = page.locator('#playBtn');
      await expect(first).toHaveAttribute('data-state', 'live');
      await btn.click();
      segments = 30;
      // The mock repeats one segment, so a real seek can't be buffered: only record where the page wants to go
      await first.locator('video').evaluate(v => {
        window.seeks = [];
        Object.defineProperty(v, 'currentTime', { configurable: true, get: () => 5, set: t => window.seeks.push(t) });
      });
      await btn.click();
      await expect.poll(() => page.evaluate(() => Math.max(0, ...window.seeks))).toBeGreaterThan(40);
    });

    test('"Pause" cancels retries, "Reload all" plays again', async ({ page }) => {
      await mockStreams(page, { [CAMERAS[0].id]: 404 });
      await page.goto(url);
      const first = tiles(page).first(), btn = page.locator('#playBtn');
      await expect(first).toHaveAttribute('data-state', 'error');
      await btn.click();
      await expect(first).toHaveAttribute('data-state', 'idle');
      await btn.click();   // tried again at once, not after the 10 s delay
      await expect(first).toHaveAttribute('data-state', 'error', { timeout: 5000 });
      await btn.click();
      await expect(btn).toHaveText('Play');
      await page.locator('#reload').click();
      await expect(btn).toHaveText('Pause');
      await expect(first).toHaveAttribute('data-state', 'error');
    });

    test('a decoder error during "Pause" does not start the stream again', async ({ page }) => {
      // Keep the hls.js instances the page creates, to raise the error from inside
      await page.addInitScript(() => {
        window.players = [];
        let lib;
        Object.defineProperty(window, 'Hls', { configurable: true, get: () => lib, set: v => {
          lib = new Proxy(v, { construct(target, args) { const h = new target(...args); window.players.push(h); return h; } });
        } });
      });
      await mockLiveStreams(page);
      let requests = 0;
      page.on('request', r => { if (r.url().includes('.cache.orange.pl/')) requests++; });
      await page.goto(url);
      const first = tiles(page).first(), btn = page.locator('#playBtn');
      await expect(first).toHaveAttribute('data-state', 'live');
      await btn.click();
      await page.waitForTimeout(500);   // requests already on their way
      const before = requests;
      await first.locator('video').evaluate(v => {
        const h = window.players.find(p => p.media === v);
        h.trigger(window.Hls.Events.ERROR, { type: 'mediaError', details: 'bufferAppendError', fatal: true, error: new Error('test') });
      });
      await page.waitForTimeout(2000);
      await expect(first).toHaveAttribute('data-state', 'idle');
      await expect(first.locator('.msg')).toHaveText('Paused');
      expect(await page.evaluate(() => [...document.querySelectorAll('#grid video')].every(v => v.paused))).toBe(true);
      expect(requests).toBe(before);
      await btn.click();
      await expect(first).toHaveAttribute('data-state', 'live');
    });

    test('the "Play" triangle is visible in high contrast mode', async ({ page }) => {
      await page.emulateMedia({ forcedColors: 'active' });
      await mockStreams(page);
      await page.goto(url);
      await page.locator('#playBtn').click();
      const [icon, button] = await page.locator('#playBtn').evaluate(b =>
        [getComputedStyle(b, '::before').backgroundColor, getComputedStyle(b).backgroundColor]);
      expect(icon).not.toBe(button);
      expect(icon).not.toBe('rgba(0, 0, 0, 0)');
    });

    test('"Pause" removes the iframe players, "Play" loads them again', async ({ page }) => {
      await mockStreams(page);
      await page.goto(url);
      await page.locator('#mode').selectOption('iframe');
      await expect(tiles(page).first().locator('iframe')).toHaveCount(1);
      await page.locator('#playBtn').click();
      await expect(page.locator('#grid iframe')).toHaveCount(0);
      await page.locator('#playBtn').click();
      await expect(tiles(page).first().locator('iframe')).toHaveCount(1);
    });

    test('a background tab pauses the streams by default', async ({ page }) => {
      await mockLiveStreams(page);
      await page.goto(url);
      const first = tiles(page).first();
      await expect(first).toHaveAttribute('data-state', 'live');
      await expect(page.locator('#bg')).toHaveValue('pause');
      await setTabHidden(page, true);
      await expect(first).toHaveAttribute('data-state', 'idle');
      await expect(first.locator('.msg')).toHaveText('Paused (tab in background)');
      await setTabHidden(page, false);
      await expect(first).not.toHaveAttribute('data-state', 'idle');
    });

    test('"keep playing" leaves the streams on in a background tab, unmuted but inaudible', async ({ page }) => {
      const problems = await watchProblems(page);
      await mockLiveStreams(page);
      await page.goto(url);
      const first = tiles(page).first(), video = first.locator('video');
      await expect(first).toHaveAttribute('data-state', 'live');
      // Picking the option is the click that allows unmuting (Chrome pauses muted videos in a background tab)
      await page.locator('#bg').selectOption('play');
      await expect.poll(() => video.evaluate(v => [v.muted, v.volume])).toEqual([false, 0.0001]);
      await setTabHidden(page, true);
      await page.waitForTimeout(500);
      await expect(first).toHaveAttribute('data-state', 'live');
      expect(await video.evaluate(v => v.paused)).toBe(false);

      // Remembered; after a reload the video stays muted until the first click on the page
      await setTabHidden(page, false);
      await page.reload();
      await expect(page.locator('#bg')).toHaveValue('play');
      await expect(first).toHaveAttribute('data-state', 'live');
      expect(await video.evaluate(v => v.muted)).toBe(true);
      await page.locator('h1').click();
      await expect.poll(() => video.evaluate(v => v.muted)).toBe(false);
      // Back to "pause": muted again
      await page.locator('#bg').selectOption('pause');
      expect(await video.evaluate(v => [v.muted, v.volume])).toEqual([true, 1]);
      expect(problems).toEqual([]);
    });

    test('"keep playing" never unmutes where the volume cannot be set (iOS) or on mobile', async ({ page }) => {
      await page.addInitScript(() => {
        // iOS: the volume setter is ignored and the volume stays 1
        Object.defineProperty(HTMLMediaElement.prototype, 'volume', { configurable: true, get: () => 1, set: () => {} });
      });
      await mockLiveStreams(page);
      await page.goto(url);
      const first = tiles(page).first(), video = first.locator('video');
      await expect(first).toHaveAttribute('data-state', 'live');
      await page.locator('#bg').selectOption('play');
      await page.locator('h1').click();
      expect(await video.evaluate(v => v.muted)).toBe(true);

      // A phone or tablet with a working volume setter: still muted (audio focus)
      const mobile = await page.context().newPage();
      await mobile.addInitScript(() => {
        Object.defineProperty(Navigator.prototype, 'userAgentData', { configurable: true, get: () => ({ mobile: true }) });
      });
      await mockLiveStreams(mobile);
      await mobile.goto(url);  // "play" is remembered in localStorage
      const mFirst = tiles(mobile).first();
      await expect(mobile.locator('#bg')).toHaveValue('play');
      await expect(mFirst).toHaveAttribute('data-state', 'live');
      await mobile.locator('h1').click();
      expect(await mFirst.locator('video').evaluate(v => [v.muted, v.volume])).toEqual([true, 1]);
    });

    test('a video paused by the browser says so and plays again back in the tab', async ({ page }) => {
      await mockLiveStreams(page);
      await page.goto(url);
      await page.locator('#bg').selectOption('play');
      const first = tiles(page).first(), video = first.locator('video');
      await expect(first).toHaveAttribute('data-state', 'live');
      await setTabHidden(page, true);
      await video.evaluate(v => v.pause());   // what Chrome does to a muted video in a background tab
      await expect(first).toHaveAttribute('data-state', 'idle');
      await expect(first.locator('.msg')).toHaveText('Paused by the browser');
      await setTabHidden(page, false);
      await expect(first).toHaveAttribute('data-state', 'live');
      expect(await video.evaluate(v => v.paused)).toBe(false);
    });

    test('back in the tab, a stream far behind the live edge jumps to it', async ({ page }) => {
      await mockLiveStreams(page, 30);   // 60 s live window
      await page.goto(url);
      await page.locator('#bg').selectOption('play');
      const first = tiles(page).first(), video = first.locator('video');
      await expect(first).toHaveAttribute('data-state', 'live');
      expect(await video.evaluate(v => v.currentTime)).toBeGreaterThan(40);
      await setTabHidden(page, true);
      // The mock repeats one segment, so a real seek back can't be buffered: pretend the video is at 2 s instead
      // and see what the page does synchronously, in the visibilitychange handler (before hls.js can act)
      const seeks = await video.evaluate(v => {
        const seeks = [];
        Object.defineProperty(v, 'currentTime', { configurable: true, get: () => 2, set: t => seeks.push(t) });
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
        document.dispatchEvent(new Event('visibilitychange'));
        delete v.currentTime;
        return seeks;
      });
      expect(seeks).toHaveLength(1);
      expect(seeks[0]).toBeGreaterThan(40);
    });

    test('the screen is kept on while a stream plays, and again after a background tab', async ({ page }) => {
      const problems = await watchProblems(page);
      await stubWakeLock(page);
      await mockLiveStreams(page);
      await page.goto(url);
      await expect(tiles(page).first()).toHaveAttribute('data-state', 'live');
      await expect.poll(() => wakeLog(page)).toEqual({ requests: 1, active: 1 });
      await setTabHidden(page, true);   // the browser releases the lock
      await expect.poll(() => wakeLog(page)).toEqual({ requests: 1, active: 0 });
      await setTabHidden(page, false);
      await expect.poll(() => wakeLog(page)).toEqual({ requests: 2, active: 1 });
      expect(problems).toEqual([]);
    });

    test('the wake lock is released 30 s after the last stream stops, not at once', async ({ page }) => {
      const problems = await watchProblems(page);
      await stubWakeLock(page);
      let ended = false;   // switched on below: every playlist gets ENDLIST, so every tile ends
      const playlist = livePlaylist(5);
      await page.route(/^https:\/\/[^/]+\.cache\.orange\.pl\//, route => {
        const isTs = route.request().url().endsWith('.ts');
        return route.fulfill({
          status: 200,
          headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': isTs ? 'video/mp2t' : 'application/vnd.apple.mpegurl' },
          body: isTs ? SEGMENT : playlist + (ended ? '#EXT-X-ENDLIST\n' : ''),
        });
      });
      await page.goto(url);
      await expect(tiles(page).first()).toHaveAttribute('data-state', 'live');
      await expect.poll(() => wakeLog(page)).toEqual({ requests: 1, active: 1 });
      await page.clock.install();
      ended = true;
      const liveCount = () => page.evaluate(() =>
        [...document.querySelectorAll('#grid > .tile')].filter(t => t.dataset.state === 'live').length);
      await expect.poll(async () => { await page.clock.runFor(2_000); return liveCount(); }).toBe(0);
      // Nothing plays, but the lock is kept for a while (a short rebuffer must not turn the screen off)
      expect(await wakeLog(page)).toEqual({ requests: 1, active: 1 });
      await page.clock.runFor(31_000);
      await expect.poll(() => wakeLog(page)).toEqual({ requests: 1, active: 0 });
      expect(problems).toEqual([]);
    });

    test('a lock the browser released before it was handed over is not kept', async ({ page }) => {
      const problems = await watchProblems(page);
      await stubWakeLock(page);
      // The first request resolves with a lock that is already released (the tab was hidden while it waited)
      await page.addInitScript(() => {
        const request = navigator.wakeLock.request;
        let first = true;
        navigator.wakeLock.request = async type => {
          const s = await request(type);
          if (first) { first = false; await s.release(); }
          return s;
        };
      });
      await mockLiveStreams(page);
      await page.goto(url);
      await expect(tiles(page).first()).toHaveAttribute('data-state', 'live');
      await expect.poll(() => wakeLog(page).then(l => l.requests)).toBeGreaterThanOrEqual(1);
      // The page asks again (on the next tile change, or at the latest when the tab is back in front);
      // had it kept the dead lock, it would never ask again
      await setTabHidden(page, true);
      await setTabHidden(page, false);
      await expect.poll(() => wakeLog(page).then(l => l.active)).toBe(1);
      expect((await wakeLog(page)).requests).toBeGreaterThanOrEqual(2);
      expect(problems).toEqual([]);
    });

    test('no wake lock when nothing plays, and no error without the API', async ({ page }) => {
      const problems = await watchProblems(page);
      await stubWakeLock(page);
      await mockStreams(page);   // every stream has ended
      await page.goto(url);
      await expect(tiles(page).first()).toHaveAttribute('data-state', 'ended');
      expect(await wakeLog(page)).toEqual({ requests: 0, active: 0 });
      // A browser without navigator.wakeLock
      const page2 = await page.context().newPage();
      const problems2 = await watchProblems(page2);
      await page2.addInitScript(() => { delete Navigator.prototype.wakeLock; });
      await mockLiveStreams(page2);
      await page2.goto(url);
      await expect(tiles(page2).first()).toHaveAttribute('data-state', 'live');
      expect(await page2.evaluate(() => 'wakeLock' in navigator)).toBe(false);
      expect([...problems, ...problems2]).toEqual([]);
    });
  });
}

for (const file of ['css/style.css', 'js/config.js']) {
  test(`a missing ${file} shows the load warning`, async ({ page }) => {
    await mockStreams(page);
    await page.route(`**/${file}`, route => route.fulfill({ status: 404, body: 'Not found' }));
    await page.goto('/');
    await expect(page.locator('.load-warning')).toContainText('Some parts of the page did not load.');
  });
}

test('the page can be installed as an app', async ({ playwright, baseURL, launchOptions }) => {
  // The headless shell, Playwright's default, finds every page installable: only the full Chromium really checks
  const browser = await playwright.chromium.launch({ ...launchOptions, channel: 'chromium' });
  const page = await browser.newPage({ baseURL });
  const problems = await watchProblems(page);
  await mockStreams(page);
  await page.goto('/');
  const cdp = await page.context().newCDPSession(page);
  // Chrome's own checks, with the manifest loaded under the page's CSP
  const { errors, data } = await cdp.send('Page.getAppManifest');
  expect(errors).toEqual([]);
  // Test contexts are incognito, where Chrome never installs apps: that error, and only that one, also shows the check ran
  await expect.poll(async () => (await cdp.send('Page.getInstallabilityErrors')).installabilityErrors.map(e => e.errorId))
    .toEqual(['in-incognito']);
  // Every icon exists and is as big as the manifest says. The favicon and the iOS icon, linked in <head>, are checked too
  const sizeOf = src => page.evaluate(async src => {
    const img = new Image();
    img.src = src;
    await img.decode();
    return `${img.naturalWidth}x${img.naturalHeight}`;
  }, src);
  for (const icon of JSON.parse(data).icons) {
    const size = await sizeOf(icon.src);
    if (icon.sizes !== 'any') expect(size, icon.src).toBe(icon.sizes);
  }
  await sizeOf(await page.locator('link[rel="icon"]').getAttribute('href'));
  expect(await sizeOf(await page.locator('link[rel="apple-touch-icon"]').getAttribute('href'))).toBe('180x180');
  expect(problems).toEqual([]);
  await browser.close();
});

test('the single-file version refers to no other files of the page', async ({ page }) => {
  await mockStreams(page);
  await page.goto('/single-file/');
  await expect(page.locator('link')).toHaveCount(0);
});
