// 404.html: texts in the user's language and the countdown to the main page.
import { NOT_FOUND_REDIRECT_MS, PREFS_KEY } from './config.js';
import { LANGS, browserLang, lang, setLang, tr } from './i18n.js';

const $ = id => document.getElementById(id);

let saved;
try { saved = JSON.parse(localStorage.getItem(PREFS_KEY))?.lang; } catch { /* corrupted or blocked */ }
setLang(LANGS.includes(saved) ? saved : browserLang());

document.documentElement.lang = lang;
document.title = `${tr('nfTitle')} | ${tr('docTitle')}`;
$('title').textContent = tr('nfTitle');
$('reason').textContent = tr('nfReason');
$('home').textContent = tr('nfHome');
$('stay').textContent = tr('nfStay');

const at = performance.now() + NOT_FOUND_REDIRECT_MS;
let timer;
function tick() {
  const ms = at - performance.now();
  // replace(): "Back" must not return here, only to be redirected again
  if (ms <= 0) { location.replace($('home').href); return; }
  $('left').textContent = tr('nfLeft', Math.ceil(ms / 1000));
  timer = setTimeout(tick, Math.ceil(ms % 1000) || 1000);
}
tick();
$('left').hidden = $('stay').hidden = false;

// The link stays out of the history too, for the same reason. With a modifier key it opens a new tab or window as usual.
$('home').addEventListener('click', e => {
  if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  location.replace(e.currentTarget.href);
});

$('stay').addEventListener('click', () => {
  clearTimeout(timer);
  $('left').hidden = $('stay').hidden = true;
  $('home').focus(); // the focused button has just disappeared
});
