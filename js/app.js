// Entry point: preferences, the grid of tiles, zoom, visibility, language and the Info dialog.
import { CAMERAS, RETRY_MIN_MS, PREFS_KEY, SUMMARY_ANNOUNCE_MS } from './config.js';
import { I18N, LANGS, lang, setLang, browserLang, tr } from './i18n.js';
import { CameraTile, tileHooks, queueStart, idleMsg, hlsMissing } from './tile.js';
import { camById, sel, setSel, loadSelection } from './selection.js';
import { $dlg, $camsBtn, dialogHooks, renderCamList } from './camera-dialog.js';
import { renderInfo } from './info.js';
import { closeOnBackdrop } from './dom.js';
import { setScreenAwake } from './wake-lock.js';

const $grid = document.getElementById('grid');
const $summary = document.getElementById('summary');
const $cols = document.getElementById('cols');
const $mode = document.getElementById('mode');
const $bg = document.getElementById('bg');
const $playBtn = document.getElementById('playBtn');

// Preferences: a corrupted or blocked localStorage must not break the page
let prefs = {};
try { prefs = JSON.parse(localStorage.getItem(PREFS_KEY)) || {}; } catch { prefs = {}; }
const hasOption = (select, v) => [...select.options].some(o => o.value === v);
$cols.value = hasOption($cols, prefs.cols) ? prefs.cols : 'auto';
$mode.value = hasOption($mode, prefs.mode) ? prefs.mode : 'hls';
$bg.value = hasOption($bg, prefs.bg) ? prefs.bg : 'pause';
// Only an explicit choice of language is saved (see browserLang in i18n.js)
let userLang = LANGS.includes(prefs.lang) ? prefs.lang : null;
setLang(userLang || browserLang());
// On unless switched off in the camera dialog. Off = the selection lasts for this visit only
const $remember = document.getElementById('remember');
$remember.checked = prefs.remember !== false;
setSel(loadSelection($remember.checked ? prefs : {}));

const savePrefs = () => {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({
      cols: $cols.value, mode: $mode.value, bg: $bg.value, theme: pageTheme.choice, lang: userLang ?? undefined,
      ...($remember.checked ? { order: sel.order, off: [...sel.off] } : { remember: false }),
    }));
  } catch { /* not saved */ }
};

// ---------------------------------------------------------------------------
// A tile exists for every camera, but only the selected ones are in the grid and handled (the tiles array, in grid order)
// Fallback for browsers without navigator.userActivation
let interacted = false;
const applyBgAudio = () => tiles.forEach(t => t.applyBgAudio());
for (const type of ['pointerdown', 'keydown']) {
  addEventListener(type, () => { interacted = true; applyBgAudio(); }, { once: true, capture: true });
}
let userPaused = false;   // "Pause"; not saved, a freshly opened page always plays
let focused = null;   // the zoomed tile (set before the tiles are created: relabel() reads it)
Object.assign(tileHooks, {
  iframeMode: () => $mode.value === 'iframe',
  pausedByUser: () => userPaused,
  playInBackground: () => $bg.value === 'play',
  canUnmute: () => navigator.userActivation?.hasBeenActive ?? interacted,
  isFocused: tile => focused === tile,
  toggleFocus: tile => toggleFocus(tile),
  onNetworkBack: () => tiles.filter(t => t.netDown).forEach(t => t.onNetworkBack()),
  onStateChange: () => updateSummary(),
});
const tileById = new Map(CAMERAS.map(c => [c.id, new CameraTile(c)]));
let tiles = [];

const $summaryLive = document.getElementById('summaryLive');
let lastSummary = '', summaryTimer = null;
function updateSummary() {
  const live = tiles.filter(t => t.el.dataset.state === 'live').length;
  const iframes = tiles.filter(t => t.el.dataset.state === 'unknown').length;
  // Keep the screen on while anything plays (an iframe player counts: we can't see inside it)
  setScreenAwake(live + iframes > 0);
  const text = tr('summary', live, tiles.length, camById.size) + (iframes ? tr('summaryIframe', iframes) : '');
  if (text === lastSummary) return;
  $summary.textContent = lastSummary = text;
  // The live region is updated only once the count has been stable for a while, so a screen reader
  // reads "live: 16 / 19" once instead of "1 / 19", "2 / 19", … at start-up
  clearTimeout(summaryTimer);
  summaryTimer = setTimeout(() => { $summaryLive.textContent = lastSummary; }, SUMMARY_ANNOUNCE_MS);
}

const onScreen = t => {
  const r = t.el.getBoundingClientRect();
  return r.bottom > -200 && r.top < innerHeight + 200 && r.height > 0;
};
// A background tab pauses everything, unless "Background tab: keep playing" is picked
const pausedByTab = () => document.hidden && $bg.value === 'pause';
const pausedByPage = () => userPaused || pausedByTab();
const shouldBeVisible = t => !pausedByPage() && (focused ? t === focused : onScreen(t));

function startAll() {
  tiles.forEach(t => { t.stop(); t.visible = shouldBeVisible(t); t.retryMs = RETRY_MIN_MS; });
  tiles.forEach(t => {
    if (t.visible) queueStart(t);
    else t.start(); // "paused" state right away; starts once the tile comes on screen
  });
}

function renderPlayBtn() {
  // The label says what a click does, so no aria-pressed (it would contradict the label)
  $playBtn.dataset.act = userPaused ? 'play' : 'pause';
  $playBtn.textContent = tr(userPaused ? 'playAll' : 'pauseAll');
  $playBtn.title = tr(userPaused ? 'playAllTitle' : 'pauseAllTitle');
}
/** "Pause" / "Play": players stay in place with their last frame, and resume at the live edge. */
function setUserPaused(on) {
  userPaused = on;
  renderPlayBtn();
  tiles.forEach(t => {
    if (on) t.cancelRetry();
    t.setVisible(shouldBeVisible(t));
    t.refreshIdleMsg(); // e.g. "off screen" → "paused"
  });
}

// restore = false: called from the camera dialog, where the page behind is inert, so don't scroll it or move focus
function toggleFocus(tile, restore = true) {
  const prev = focused;
  if (prev) { prev.el.classList.remove('focused'); prev.focusBtn.setAttribute('aria-pressed', 'false'); }
  focused = prev === tile ? null : tile;
  document.body.classList.toggle('focus', !!focused);
  if (focused) {
    focused.el.classList.add('focused');
    focused.focusBtn.setAttribute('aria-pressed', 'true');
    focused.relabel();
    if (restore) focused.focusBtn.focus({ preventScroll: true });
  }
  if (prev && !focused) {
    prev.relabel();
    if (restore) {
      prev.el.scrollIntoView({ block: 'nearest' });
      prev.focusBtn.focus({ preventScroll: true });
    }
  }
  // Intentional: leaving zoom starts every tile, including the ones off screen (unless "Pause" is on)
  tiles.forEach(t => t.setVisible(!userPaused && (!focused || t === focused)));
}
const $infoDlg = document.getElementById('infoDialog');
// Escape with a dialog open closes only the dialog, not zoom
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && focused && !$dlg.open && !$infoDlg.open) toggleFocus(focused);
});

// Only download what is visible
const io = new IntersectionObserver(entries => {
  if (focused) return;
  entries.forEach(en => {
    const t = tiles.find(x => x.el === en.target);
    if (!t) return; // tile was just disabled in the camera dialog
    t.setVisible(en.isIntersecting && !pausedByPage());
  });
}, { rootMargin: '200px' });
document.addEventListener('visibilitychange', () => tiles.forEach(tile => {
  tile.setVisible(shouldBeVisible(tile));
  tile.refreshIdleMsg(); // e.g. "background tab" → "off screen"
  if (!document.hidden) tile.onTabVisible();
}));
// Fires when the device gets a network connection back. An outage further away (e.g. the router stays on but loses
// its uplink) goes unnoticed here; then the first tile to get an answer wakes the others (tileHooks.onNetworkBack).
addEventListener('online', () => tiles.forEach(t => t.onNetworkBack()));

// ---------------------------------------------------------------------------
// Camera selection and order (the dialog itself is in camera-dialog.js)
const $empty = document.getElementById('empty');
const $camCount = document.getElementById('camCount');

/** Syncs the grid with sel: stops disabled cameras, adds new ones, only moves the rest. */
function applySelection() {
  const next = sel.order.filter(id => !sel.off.has(id)).map(id => tileById.get(id));
  const nextSet = new Set(next), prevSet = new Set(tiles);
  if (focused && !nextSet.has(focused)) toggleFocus(focused, false);
  for (const t of tiles) {
    if (nextSet.has(t)) continue;
    io.unobserve(t.el);
    t.stop();
    t.visible = false;
    t.el.remove();
  }
  tiles = next;
  // moveBefore() (Chrome 133+) moves an element without resetting it, so iframes don't reload; insertBefore() otherwise
  next.forEach((t, i) => {
    const ref = $grid.children[i] || null;
    if (ref === t.el) return;
    if (t.el.parentNode === $grid && $grid.moveBefore) $grid.moveBefore(t.el, ref);
    else $grid.insertBefore(t.el, ref);
  });
  for (const t of next) {
    if (prevSet.has(t)) continue;
    t.retryMs = RETRY_MIN_MS;
    t.setState('idle', idleMsg);
    io.observe(t.el); // the observer starts the tile once it is on screen
  }
  $empty.hidden = next.length > 0;
  updateCounts();
  updateSummary();
  savePrefs();
}
dialogHooks.applySelection = applySelection;

function updateCounts() {
  $camsBtn.textContent = tr('camsBtn', tiles.length, camById.size);
  $camCount.textContent = tr('camCount', tiles.length, camById.size);
}

// ---------------------------------------------------------------------------
// Info dialog (texts in info.js)
const $infoBtn = document.getElementById('infoBtn');
const $infoBody = document.getElementById('infoBody');
$infoBtn.addEventListener('click', () => {
  renderInfo($infoBody, lang);
  $infoDlg.showModal();
  $infoBody.scrollTop = 0;
});
$infoDlg.addEventListener('close', () => $infoBtn.focus());
closeOnBackdrop($infoDlg);

// ---------------------------------------------------------------------------
// Media Session: with "Background tab: keep playing" the videos are unmuted, so the browser and the OS may list
// the page in their media controls (Chrome's media hub, Windows media overlay). Name it after the page.
function setMediaSession() {
  if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
  navigator.mediaSession.metadata = new MediaMetadata({ title: tr('docTitle'), artist: 'Orange Polska' });
}

// ---------------------------------------------------------------------------
// Color theme (window.pageTheme comes from theme.js, which has already applied the saved choice)
const { pageTheme } = window;
const $themeBtn = document.getElementById('themeBtn');
function renderThemeBtn() {
  const names = tr('themes');
  $themeBtn.dataset.choice = pageTheme.choice; // picks the icon
  $themeBtn.title = tr('themeBtn', names[pageTheme.choice], names[pageTheme.next]);
  $themeBtn.setAttribute('aria-label', $themeBtn.title);
}
$themeBtn.addEventListener('click', () => {
  pageTheme.choice = pageTheme.next;
  renderThemeBtn();
  savePrefs();
});
// The tooltip names the next theme, which depends on the system one
matchMedia('(prefers-color-scheme: light)').addEventListener('change', renderThemeBtn);

// ---------------------------------------------------------------------------
// Language
const $langBtn = document.getElementById('langBtn');
function applyLang() {
  document.documentElement.lang = lang;
  document.title = tr('docTitle');
  setMediaSession();
  document.querySelectorAll('[data-i18n]').forEach(n => { n.textContent = tr(n.dataset.i18n); });
  document.querySelectorAll('[data-i18n-title]').forEach(n => { n.title = tr(n.dataset.i18nTitle); });
  // The button offers the other language, so its text and title are in that language
  const other = lang === 'pl' ? 'en' : 'pl';
  $langBtn.textContent = other.toUpperCase();
  $langBtn.lang = other;
  $langBtn.title = I18N[other].langSwitch;
  for (const tile of tileById.values()) tile.relabel();
  renderPlayBtn();
  renderThemeBtn();
  updateCounts();
  lastSummary = '';
  updateSummary();
  if ($dlg.open) renderCamList();
  if ($infoDlg.open) renderInfo($infoBody, lang);
}
$langBtn.addEventListener('click', () => {
  userLang = lang === 'pl' ? 'en' : 'pl';
  setLang(userLang);
  applyLang();
  savePrefs();
});

// ---------------------------------------------------------------------------
$cols.addEventListener('change', () => { $grid.dataset.cols = $cols.value; savePrefs(); });
$mode.addEventListener('change', () => { savePrefs(); startAll(); reportLoad(); });
// Changed only while the tab is visible, so it takes effect at the next switch to the background
$bg.addEventListener('change', () => { savePrefs(); applyBgAudio(); });
$remember.addEventListener('change', savePrefs);
// "Remember" or the theme switched in another tab: follow it, otherwise the next save here would silently undo it
addEventListener('storage', e => {
  if (e.key !== PREFS_KEY) return;
  let saved;
  try { saved = JSON.parse(e.newValue); } catch { return; /* keep the current state */ }
  $remember.checked = saved?.remember !== false;
  pageTheme.choice = saved?.theme;
  renderThemeBtn();
});
$playBtn.addEventListener('click', () => setUserPaused(!userPaused));
document.getElementById('reload').addEventListener('click', () => {
  userPaused = false; // reloading means playing again
  renderPlayBtn();
  startAll();
});

// Tells load-guard.js whether the page works, or needs a reload to get hls.js
function reportLoad() {
  if (hlsMissing && $mode.value === 'hls') window.pageLoad.failed(); else window.pageLoad.ok();
}

$grid.dataset.cols = $cols.value;
applyLang();
applySelection();
startAll();
reportLoad();
