// Browser tests of the page. Every test runs on both versions: the ES modules (index.html) and the generated
// single file (single-file/index.html), so a broken join or a wrong CSP hash in the generator fails here.
//
// The Orange CDN and player.syntion.pl are mocked: the tests don't depend on which cameras are on air today.
// Only hls.js itself is loaded from jsDelivr, exactly as the page does it (with its SRI hash).
import { test, expect } from '@playwright/test';
import { CAMERAS } from '../js/config.js';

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

const tiles = page => page.locator('#grid > .tile');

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

    test('a missing stream retries with backoff and jitter', async ({ page }) => {
      await mockStreams(page, { [CAMERAS[0].id]: 404 });
      await page.goto(url);
      const first = tiles(page).first();
      await expect(first).toHaveAttribute('data-state', 'error');
      const msg = await first.locator('.msg').textContent();
      const [, code, seconds] = msg.match(/No signal \((\d+)\)\. Retrying in (\d+) s\./) || [];
      expect(code).toBe('404');
      // RETRY_MIN_MS = 10 s ± 20%
      expect(Number(seconds)).toBeGreaterThanOrEqual(8);
      expect(Number(seconds)).toBeLessThanOrEqual(12);
    });

    test('the summary reaches screen readers once it settles', async ({ page }) => {
      await mockStreams(page);
      await page.goto(url);
      await expect(page.locator('#summary')).toHaveText(`live: 0 / ${CAMERAS.length}`);
      await expect(page.locator('#summaryLive')).toHaveText(`live: 0 / ${CAMERAS.length}`, { timeout: 5000 });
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
  });
}
