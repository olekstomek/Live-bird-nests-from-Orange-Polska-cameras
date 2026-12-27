// Warns when the page did not load completely (e.g. jsDelivr, where hls.js comes from, does not answer), and reloads
// it after a countdown or on a click. A classic script in <head>, before anything it watches: a script that hangs also
// holds back the app's modules, so app.js can't do this. app.js calls window.pageLoad.ok() once the page works.
(() => {
  const LOAD_TIMEOUT_MS = 10_000;     // no sign of life from app.js for this long = something hangs
  const RELOAD_MIN_MS = 10_000;       // countdown to the reload; doubled after each automatic reload in a row
  const RELOAD_MAX_MS = 120_000;
  const COUNT_KEY = 'multiCamReloads'; // automatic reloads in a row (sessionStorage: this tab only)
  // Own texts: i18n.js is a module and may not have loaded
  const TEXTS = {
    pl: {
      msg: 'Nie wszystkie elementy strony się załadowały.',
      left: s => `Automatyczne odświeżenie za ${s} s.`,
      offline: 'Brak sieci. Strona odświeży się, gdy sieć wróci.',
      now: 'Odśwież teraz',
    },
    en: {
      msg: 'Some parts of the page did not load.',
      left: s => `Reloading automatically in ${s} s.`,
      offline: 'No network. The page will reload when it is back.',
      now: 'Reload now',
    },
  };
  let started = false;      // app.js runs, so <html lang> is the language in use
  let styleFailed = false;  // the app can't make up for a missing stylesheet
  let box = null, tickTimer = null;

  const getCount = () => { try { return Number(sessionStorage.getItem(COUNT_KEY)) || 0; } catch { return 0; } };
  const setCount = n => { try { if (n) sessionStorage.setItem(COUNT_KEY, n); else sessionStorage.removeItem(COUNT_KEY); } catch { /* blocked */ } };

  // Same rule as in app.js and i18n.js: the saved choice, else the browser's first language that we have, else English
  function pageLang() {
    if (started) return document.documentElement.lang;
    let saved;
    try { saved = JSON.parse(localStorage.getItem('multiCamPrefs'))?.lang; } catch { /* corrupted or blocked */ }
    return [saved, ...(navigator.languages ?? [])].map(l => String(l).slice(0, 2).toLowerCase()).find(l => l in TEXTS) || 'en';
  }

  function warn() {
    if (box || !document.body) return;
    clearTimeout(loadTimer);
    const add = (tag, parent) => parent.appendChild(document.createElement(tag));
    box = document.createElement('div');
    box.className = 'load-warning';
    const msg = add('strong', box), left = add('span', box), button = add('button', box);
    msg.setAttribute('role', 'alert'); // without the countdown, which would be read out every second
    button.type = 'button';
    button.addEventListener('click', () => location.reload());
    document.body.append(box);

    const count = getCount();
    const at = performance.now() + Math.min(RELOAD_MIN_MS * 2 ** count, RELOAD_MAX_MS);
    const tick = () => {
      const t = TEXTS[pageLang()], ms = at - performance.now();
      if (msg.textContent !== t.msg) msg.textContent = t.msg;
      box.lang = pageLang();
      button.textContent = t.now;
      // Offline, a reload would replace the page with the browser's error page: wait for the network
      const offline = navigator.onLine === false;
      // An open dialog covers the warning, and a reload would close it: wait until it is closed
      if (ms <= 0 && !offline && !document.querySelector('dialog[open]')) {
        setCount(count + 1);
        location.reload();
        return;
      }
      left.textContent = offline ? t.offline : t.left(Math.max(0, Math.ceil(ms / 1000)));
      tickTimer = setTimeout(tick, ms > 0 ? Math.ceil(ms % 1000) || 1000 : 1000);
    };
    tick();
  }

  window.pageLoad = {
    /** app.js: the page is running and can play the cameras. */
    ok() {
      started = true;
      if (styleFailed) return;
      clearTimeout(loadTimer);
      clearTimeout(tickTimer);
      box?.remove();
      box = null;
      setCount(0);
    },
    /** app.js: the page is running, but can't play the cameras without hls.js. */
    failed() { started = true; warn(); },
  };

  const loadTimer = setTimeout(warn, LOAD_TIMEOUT_MS);
  // A file that failed (not just hangs): no need to wait. Load errors don't bubble, hence the capture phase.
  // hls.js is left to app.js, which knows whether the page can do without it (iframe mode, native HLS).
  addEventListener('error', e => {
    const el = e.target;
    // Only our own files: a stylesheet or module added by a browser extension must not reload a working page
    if (!(el.href || el.src || '').startsWith(new URL('.', location.href).href)) return;
    if (el.tagName === 'LINK' && el.rel === 'stylesheet') styleFailed = true;
    else if (!(el.tagName === 'SCRIPT' && el.type === 'module')) return;
    if (document.body) warn(); else addEventListener('DOMContentLoaded', warn);
  }, true);
})();
