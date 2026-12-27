// One tile = one camera: the player (hls.js, native HLS or iframe), its state, timers and retries.
// Also the start queue that spreads stream starts over time.
import { STREAM_BASE, PAGE_BASE, HLS_CONFIG, RETRY_MIN_MS, RETRY_MAX_MS, RETRY_JITTER, START_STAGGER_MS,
  STALL_MIN_MS, ENDED_CHECK_MS, BG_VOLUME, LIVE_CATCH_UP_S } from './config.js';
import { tr, camName } from './i18n.js';
import { checkStream } from './camera-status.js';

// hls.js is loaded as a classic <script> (with SRI) before the modules, so it is a global here
const Hls = globalThis.Hls;
const hlsLoaded = typeof Hls !== 'undefined';
const hlsSupported = hlsLoaded && Hls.isSupported();
const nativeHls = document.createElement('video').canPlayType('application/vnd.apple.mpegurl') !== '';
/** hls.js did not load, and the browser can't play HLS by itself: only iframe mode works. */
export const hlsMissing = !hlsLoaded && !nativeHls;

/**
 * Can "Background tab: keep playing" unmute the videos at an inaudible volume?
 * - iOS / iPadOS: video.volume cannot be set from JS (it stays 1), so unmuting would play the sound at full volume.
 * - Phones and tablets: an unmuted video takes the audio focus and pauses music in other apps.
 * There the videos stay muted, and the browser may pause them in a background tab.
 */
const volumeSettable = (() => { const v = document.createElement('video'); v.volume = 0.5; return v.volume === 0.5; })();
const mobile = navigator.userAgentData?.mobile ?? /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent);
export const bgUnmuteSupported = volumeSettable && !mobile;

/**
 * Links from the tiles back to the page; app.js fills them in.
 * Keeps this module free of the grid, zoom and settings code.
 */
export const tileHooks = {
  iframeMode: () => false,        // "iframe" picked in the Mode select
  playInBackground: () => false,  // "keep playing" picked in the Background tab select
  pausedByUser: () => false,      // "Pause" is on
  canUnmute: () => false,         // the user has interacted with the page, so unmuted playback is allowed
  isFocused: _tile => false,      // the tile is the zoomed one
  toggleFocus: _tile => {},
  onNetworkBack: () => {},        // a tile that had lost the network got an answer from the server again
  onStateChange: () => {},        // e.g. refresh the "live: x / y" summary
};

// Tile messages are passed as functions, so a language switch can render them again
export const idleMsg = () => tr(tileHooks.pausedByUser() ? 'idleUser'
  : document.hidden && !tileHooks.playInBackground() ? 'idleBg' : 'idleOff');
const pausedMsg = () => tr('pausedByBrowser');
const clock = at => new Date(at).toLocaleTimeString(tr('locale'), { hour: '2-digit', minute: '2-digit' });

// Start queue: one start every START_STAGGER_MS so 19 streams don't open at the same moment.
// A real queue (not a precomputed "next slot" time): a tile stopped while waiting leaves no gap behind.
const startQueue = [];
let pumpTimer = null;
export function queueStart(tile) {
  if (!tile.queued) { tile.queued = true; startQueue.push(tile); }
  tile.setState('loading', () => tr('queued'));
  pump();
}
function dequeue(tile) {
  if (!tile.queued) return;
  tile.queued = false;
  startQueue.splice(startQueue.indexOf(tile), 1);
}
function pump() {
  if (pumpTimer || !startQueue.length) return;
  const t = startQueue.shift();
  t.queued = false;
  t.start();
  pumpTimer = setTimeout(() => { pumpTimer = null; pump(); }, START_STAGGER_MS);
}

/** One tile = one camera. Owns its player, state, timers and retry counter. */
export class CameraTile {
  constructor(cam) {
    this.cam = cam;
    this.streamUrl = cam.id ? STREAM_BASE + cam.id + '.m3u8' : null;
    this.pageUrl = cam.page ? PAGE_BASE + cam.page + '.html' : null;
    this.hls = null;
    this.media = null;
    this.gen = 0;                // bumped on every stop(): stale events and timers can tell they are outdated
    this.retryMs = RETRY_MIN_MS;
    this.retryTimer = this.countdownTimer = this.stallTimer = this.endedTimer = null;
    this.queued = false;         // waiting in startQueue
    this.answered = false;       // the server has answered this attempt, with anything: a playlist, but also a 404
    this.netDown = false;        // the last request or attempt got no answer at all: our network rather than this camera
    this.stallMs = STALL_MIN_MS;
    this.visible = false;
    this.manifestReady = false;
    this.mediaRecovered = false;
    this.catchUp = false;        // just resumed: jump to the live edge once the playlist is fresh

    // DOM without innerHTML
    const el = this.el = document.createElement('section');
    el.className = 'tile';
    const bar = document.createElement('div'); bar.className = 'bar';
    const dot = document.createElement('span'); dot.className = 'dot'; dot.setAttribute('aria-hidden', 'true');
    const name = this.$name = document.createElement('span'); name.className = 'name';
    const actions = document.createElement('span'); actions.className = 'actions';
    const btn = this.focusBtn = document.createElement('button');
    btn.type = 'button'; btn.textContent = '⤢';
    btn.setAttribute('aria-pressed', 'false');
    btn.addEventListener('click', () => tileHooks.toggleFocus(this));
    actions.append(btn);
    if (this.pageUrl) {
      const a = this.$src = document.createElement('a');
      a.href = this.pageUrl; a.target = '_blank'; a.rel = 'noopener';
      actions.append(a);
    }
    bar.append(dot, name, actions);
    this.$msg = document.createElement('div'); this.$msg.className = 'msg';
    el.append(bar, this.$msg);
    this.msgFn = null;
    this.relabel();
    // Double-click on the picture toggles zoom; not on buttons and links (otherwise click+click+dblclick = 3 toggles)
    el.addEventListener('dblclick', e => { if (!e.target.closest('.actions')) tileHooks.toggleFocus(this); });
  }

  /** All texts of the tile, in the current language (also called on a language switch). */
  relabel() {
    const n = camName(this.cam);
    this.el.setAttribute('aria-label', n);
    this.$name.textContent = n;
    this.focusBtn.title = tr('zoomTitle');
    this.focusBtn.setAttribute('aria-label', tileHooks.isFocused(this) ? tr('unzoom', n) : tr('zoom', n));
    if (this.$src) {
      this.$src.textContent = tr('source'); this.$src.title = tr('sourceTitle');
      this.$src.setAttribute('aria-label', tr('sourceAria', n));
    }
    if (this.media?.tagName === 'IFRAME') this.media.title = tr('player', n);
    if (this.media?.tagName === 'VIDEO') this.media.setAttribute('aria-label', tr('liveView', n));
    this.$msg.textContent = this.msgFn ? this.msgFn() : '';
  }

  usesIframe() { return tileHooks.iframeMode() && !!this.pageUrl; }

  /** msg: a function returning the text (re-run on a language switch), or nothing */
  setState(state, msg = null) {
    this.el.dataset.state = state;
    this.msgFn = msg;
    this.$msg.textContent = msg ? msg() : '';
    tileHooks.onStateChange();
  }

  start() {
    this.stop();
    if (!this.visible) return this.setState('idle', idleMsg);
    if (this.usesIframe()) return this.startIframe();
    if (!this.streamUrl) return this.setState('error', () => tr('noUrl'));
    this.startVideo();
  }

  startIframe() {
    const f = document.createElement('iframe');
    f.src = this.pageUrl;
    f.title = tr('player', camName(this.cam));
    f.allow = 'autoplay; fullscreen';
    f.allowFullscreen = true;
    f.referrerPolicy = 'no-referrer';
    f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation');
    f.loading = 'lazy';
    this.media = f;
    this.el.prepend(f);
    this.setState('unknown'); // player state is unknown inside an iframe
  }

  startVideo() {
    const gen = this.gen;
    const live = () => gen === this.gen;
    const v = document.createElement('video');
    Object.assign(v, { muted: true, autoplay: true, playsInline: true, controls: false });
    this.applyBgAudio(v);
    v.setAttribute('aria-label', tr('liveView', camName(this.cam)));
    v.addEventListener('playing', () => {
      if (!live() || !this.visible) return; // late event: we have just paused it
      this.gotAnswer(); // native HLS: the only sign of an answer
      this.disarmStall();
      this.retryMs = RETRY_MIN_MS;
      this.setState('live');
    });
    // Paused by the browser, not by us (setVisible() clears this.visible before it pauses, stop() bumps gen):
    // e.g. Chrome pauses a muted video in a background tab. Back in the tab, onTabVisible() plays it again.
    v.addEventListener('pause', () => {
      if (!live() || !this.visible || v.ended) return;
      this.disarmStall();
      this.setState('idle', pausedMsg);
    });
    v.addEventListener('waiting', () => {
      if (!live() || !this.visible) return;
      this.setState('loading', () => tr('buffering'));
      this.armStall();
    });
    this.media = v;
    this.el.prepend(v);
    this.setState('loading', () => tr('connecting'));
    this.armStall();

    if (hlsSupported) {
      const hls = this.hls = new Hls(HLS_CONFIG);
      // fail() destroys the hls.js instance, so defer it out of the current hls.js event callback
      const later = fn => queueMicrotask(() => { if (live() && this.hls === hls) fn(); });

      // A playlist with #EXT-X-ENDLIST (live=false) = stream has ended. Checked already on the manifest,
      // before hls.js starts fetching segments.
      hls.on(Hls.Events.MANIFEST_LOADED, (_e, data) => {
        this.gotAnswer(); // also for an ended stream
        const details = data.levels?.[0]?.details;
        if (details && !details.live) { hls.stopLoad(); later(() => this.markEnded()); }
      });
      hls.on(Hls.Events.MANIFEST_PARSED, () => { this.manifestReady = true; });
      hls.on(Hls.Events.LEVEL_LOADED, (_e, data) => {
        this.gotAnswer(); // each playlist refresh: a tile that played through a short outage wakes the others too
        if (!data.details.live) { hls.stopLoad(); return later(() => this.markEnded()); }
        // Watchdog scaled to segment duration (Konstancin 1 has ~62 s segments)
        const ms = Math.max(STALL_MIN_MS, data.details.targetduration * 3000);
        if (ms !== this.stallMs) { this.stallMs = ms; if (this.stallTimer) { this.disarmStall(); this.armStall(); } }
      });
      hls.on(Hls.Events.LEVEL_UPDATED, (_e, data) => {
        if (!this.catchUp) return;
        this.catchUp = false;
        const edge = hls.liveSyncPosition;
        if (Number.isFinite(edge) && edge - v.currentTime > Math.max(LIVE_CATCH_UP_S, data.details.targetduration)) v.currentTime = edge;
      });
      hls.on(Hls.Events.ERROR, (_e, data) => {
        if (data.response?.code) this.gotAnswer(); // an HTTP error: this camera is off, but the network works
        // No answer. Noted already here and not only in fail(): a short outage may pass while we play from the buffer
        else if (data.type === Hls.ErrorTypes.NETWORK_ERROR) this.netDown = true;
        if (!data.fatal) return;
        // Paused: recoverMediaError() would download and play again behind the "paused" message. "Play" starts afresh.
        if (!this.visible) return later(() => { this.stop(); this.setState('idle', idleMsg); });
        // Decoder/buffer error: hls.js recommends trying recoverMediaError() first (once per instance)
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !this.mediaRecovered) {
          this.mediaRecovered = true;
          hls.recoverMediaError();
          return;
        }
        // Network error on the manifest = camera offline (e.g. 404) or missing CORS headers for this origin
        const code = data.response?.code || data.details;
        const why = data.type === Hls.ErrorTypes.NETWORK_ERROR
          ? () => tr('noSignalCode', code)
          : () => tr('playError', data.details);
        const noAnswer = data.type === Hls.ErrorTypes.NETWORK_ERROR && !data.response?.code;
        later(() => this.fail(why, noAnswer));
      });
      hls.loadSource(this.streamUrl);
      hls.attachMedia(v);
    } else if (nativeHls) {
      v.src = this.streamUrl; // Safari / iOS without MSE: native HLS
      v.addEventListener('error', () => { if (live()) this.fail(() => tr('noSignal'), !this.answered); });
      v.addEventListener('ended', () => { if (live()) this.markEnded(); });
    } else {
      this.disarmStall();
      this.setState('error', () => tr(hlsLoaded ? 'noHls' : 'noHlsLib'));
      return;
    }
    v.play().catch(() => { /* autoplay kicks in once data is loaded */ });
  }

  armStall() {
    if (this.stallTimer) return;
    const gen = this.gen;
    this.stallTimer = setTimeout(() => {
      this.stallTimer = null;
      if (gen === this.gen) this.fail(() => tr('noData'), !this.answered);
    }, this.stallMs);
  }
  disarmStall() { clearTimeout(this.stallTimer); this.stallTimer = null; }

  /**
   * The server answered. If this tile had lost the network, it is back: wake the others that lost it too. Any answer
   * will do, so a camera that is off (404, ended) wakes them as well as one that is live. Once per outage: the
   * flags are cleared here and in onNetworkBack().
   */
  gotAnswer() {
    this.answered = true;
    if (!this.netDown) return;
    this.netDown = false;
    this.retryMs = RETRY_MIN_MS;
    tileHooks.onNetworkBack();
  }

  /** reason: a function returning the text; netDown: no answer from the server (see the constructor) */
  fail(reason, netDown = false) {
    this.stop();
    this.netDown = netDown;
    // ±20% jitter: after a network outage the tiles don't all come back in the same second
    const delay = Math.round(this.retryMs * (1 - RETRY_JITTER + Math.random() * 2 * RETRY_JITTER));
    const at = performance.now() + delay; // not Date.now(): like setTimeout, it ignores changes of the system clock
    this.setState('error', () => tr('retry', reason(), Math.max(0, Math.ceil((at - performance.now()) / 1000))));
    this.countDown(at);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      clearTimeout(this.countdownTimer);
      // Through the start queue, like any other start; an invisible tile just goes idle
      if (this.visible) queueStart(this); else this.start();
    }, delay);
    this.retryMs = Math.min(this.retryMs * 2, RETRY_MAX_MS); // backoff: 10 → 20 → 40 → … → 120 s
  }

  /**
   * Render the message again each time the seconds left until `at` (performance.now() time) change. Counted from
   * the clock, not by decrementing, so it stays right when the browser throttles the timers of a background tab.
   */
  countDown(at) {
    const left = at - performance.now();
    if (left <= 0) return;
    this.countdownTimer = setTimeout(() => {
      this.$msg.textContent = this.msgFn();
      this.countDown(at);
    }, Math.ceil(left % 1000) || 1000); // rounded up: setTimeout drops the fraction and would fire just before the change
  }

  /** ENDLIST: instead of restarting hls.js every 2 min, fetch just the playlist every 10 min. */
  markEnded() {
    this.stop();
    const at = Date.now() + ENDED_CHECK_MS;
    this.setState('ended', () => tr('ended', clock(at)));
    const gen = this.gen;
    this.endedTimer = setTimeout(async () => {
      this.endedTimer = null;
      const resumed = await checkStream(this.cam.id) === 'live'; // an error or no answer: still treated as ended
      if (gen !== this.gen) return;  // a reload happened in the meantime
      if (resumed) this.start(); else this.markEnded();
    }, ENDED_CHECK_MS);
  }

  stop() {
    this.gen++;
    dequeue(this);
    clearTimeout(this.retryTimer); clearTimeout(this.countdownTimer); clearTimeout(this.endedTimer);
    this.retryTimer = this.countdownTimer = this.endedTimer = null;
    this.disarmStall();
    this.manifestReady = this.answered = false;
    this.mediaRecovered = this.catchUp = false;
    if (this.hls) { this.hls.destroy(); this.hls = null; }
    if (this.media) {
      if (this.media.tagName === 'VIDEO') { this.media.removeAttribute('src'); this.media.load(); }
      this.media.remove();
      this.media = null;
    }
  }

  /**
   * "Background tab: keep playing". Chrome pauses a muted video as soon as the tab is hidden, and pauses a live
   * (MSE) stream again right after play() (checked on Chrome 158). An unmuted video at a volume nobody can hear
   * keeps playing. Unmuting needs a click or key press on the page first (autoplay policy), so until then the
   * video stays muted and the browser may pause it in the background. Never on iOS and mobile (bgUnmuteSupported).
   */
  applyBgAudio(v = this.media) {
    if (v?.tagName !== 'VIDEO') return;
    const on = bgUnmuteSupported && tileHooks.playInBackground() && tileHooks.canUnmute();
    v.volume = on ? BG_VOLUME : 1;
    v.muted = !on;
  }

  /**
   * Back from a background tab: jump to the live edge if we fell behind (hls.js only), and play again if the
   * browser paused us (also native HLS).
   */
  onTabVisible() {
    const v = this.media;
    if (!this.visible || v?.tagName !== 'VIDEO') return;
    if (this.hls) {
      if (!this.manifestReady) return;
      const edge = this.hls.liveSyncPosition;
      if (Number.isFinite(edge) && edge - v.currentTime > LIVE_CATCH_UP_S) v.currentTime = edge;
    }
    if (v.paused) v.play().catch(() => {});
  }

  /** The idle text depends on why we are paused: render it again after a tab switch or "Pause" (not "paused by the browser"). */
  refreshIdleMsg() { if (this.el.dataset.state === 'idle' && this.msgFn === idleMsg) this.setState('idle', idleMsg); }

  /**
   * "Pause" (or back online while not visible): forget a pending retry, so that the tile later starts at once
   * instead of waiting it out.
   */
  cancelRetry() {
    this.netDown = false;
    if (!this.retryTimer) return;
    this.stop();
    this.retryMs = RETRY_MIN_MS;
    this.setState('idle', idleMsg);
  }

  /**
   * The network is back (the browser says so, or another tile got an answer): don't wait out the backoff
   * (up to 2 min), start again now, through the start queue.
   * Also a tile still connecting or buffering: its requests may hang on the dead connection until the watchdog fires.
   * A playing tile is left alone, and so is an iframe (we can't see inside it).
   */
  onNetworkBack() {
    this.netDown = false;
    this.retryMs = RETRY_MIN_MS;
    if (!this.visible) return this.cancelRetry(); // paused, off screen or background tab: starts once visible again
    const stuck = this.media && this.el.dataset.state === 'loading';
    if (!this.retryTimer && !stuck) return;
    this.stop();
    queueStart(this);
  }

  isBusy() { return !!(this.media || this.queued || this.retryTimer || this.endedTimer); }

  /** Tile off screen, "Pause", or tab in background with "Background tab: pause": stop downloading and decoding. */
  setVisible(visible) {
    if (this.visible === visible) return;
    this.visible = visible;

    if (this.usesIframe()) {
      if (visible) { if (!this.isBusy()) queueStart(this); }
      // Background tab: the browser throttles iframes itself, and removing them would force reloading all of them on return
      else if (this.media && !document.hidden) { this.stop(); this.setState('idle', idleMsg); }
      return;
    }

    if (visible) {
      if (this.hls && this.manifestReady) {
        // After a pause the video still has a few seconds of old picture buffered (maxBufferLength) and would play the past
        // first. The live edge is known only after the playlist is reloaded (LEVEL_UPDATED), so we jump to it there.
        this.catchUp = true;
        this.hls.startLoad(-1);
        this.setState('loading', () => tr('resuming'));
        this.armStall();
        this.media?.play().catch(() => {});
      } else if (!this.isBusy()) {
        queueStart(this);
      }
    } else if (this.hls && this.manifestReady) {
      // Manifest is loaded: pausing the download is enough, on resume we jump to the live edge (catchUp)
      this.hls.stopLoad();
      this.media?.pause();
      this.disarmStall();
      this.setState('idle', idleMsg);
    } else if (this.media || this.queued) {
      // Manifest not loaded yet (or native HLS): stopLoad() would abort it for good, so tear everything down
      this.stop();
      this.setState('idle', idleMsg);
    }
    // In the error and "ended" states the timers keep running; start() checks visibility itself.
  }
}
