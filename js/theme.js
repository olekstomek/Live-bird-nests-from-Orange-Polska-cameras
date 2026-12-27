// Color theme: dark, light, or auto (follows the system). A classic script in <head>, not a module: modules run
// after the page is parsed, and a page that starts dark and then turns light (or the other way round) flashes.
// It sets <html data-theme="dark|light">, which picks the palette in css/style.css.
// app.js handles the button and saves the choice; it uses window.pageTheme from here.
(() => {
  const THEMES = ['auto', 'light', 'dark'];
  const systemLight = matchMedia('(prefers-color-scheme: light)');
  // <meta name="theme-color">: the bar of the browser or of the installed app. Same as --bg in css/style.css,
  // which has not loaded yet when this runs.
  const BAR_COLORS = { dark: '#111315', light: '#f1f3f5' };
  let choice = 'auto';
  const apply = () => {
    const theme = choice !== 'auto' ? choice : systemLight.matches ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content = BAR_COLORS[theme];
  };
  window.pageTheme = {
    get choice() { return choice; },
    set choice(value) { choice = THEMES.includes(value) ? value : 'auto'; apply(); },
    /** What a click on the button switches to. From "auto" it is the opposite of the system theme, so the click is visible. */
    get next() {
      const order = systemLight.matches ? ['auto', 'dark', 'light'] : ['auto', 'light', 'dark'];
      return order[(order.indexOf(choice) + 1) % order.length];
    },
  };
  systemLight.addEventListener('change', apply);
  let saved;
  // The key is PREFS_KEY from config.js, which a classic script can't import
  try { saved = JSON.parse(localStorage.getItem('multiCamPrefs'))?.theme; } catch { /* corrupted or blocked: auto */ }
  window.pageTheme.choice = saved;
})();
