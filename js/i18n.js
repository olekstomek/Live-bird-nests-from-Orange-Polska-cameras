// User-facing texts (PL/EN) and the current language.
// Plain strings, or functions for texts with parameters.

export const LANGS = ['pl', 'en'];
export const I18N = {
  pl: {
    locale: 'pl-PL',
    langSwitch: 'Przełącz na polski',
    docTitle: 'Gniazda ptaków na żywo z kamer Orange Polska',
    titlePre: 'Gniazda ptaków na żywo z kamer ', titlePost: '',
    info: 'Info', infoTitle: 'Skąd te kamery?', close: 'Zamknij',
    reflink: 'Serwery VPS mikr.us',
    reflinkTitle: 'Link polecający (reflink) do mikr.us, polskiego hostingu VPS. Otwiera się w nowej karcie.',
    cols: 'Kolumny', auto: 'auto', mode: 'Tryb',
    modeTitle: 'hls: lekki, jeden odtwarzacz na stronę. iframe: strony player.syntion.pl jak w starej wersji',
    modeHls: 'bezpośredni (hls.js)', modeIframe: 'iframe (player.syntion.pl)',
    bg: 'W tle karty', bgPause: 'wstrzymaj', bgPlay: 'graj dalej',
    bgTitle: 'Co robią strumienie, gdy karta jest w tle albo okno jest zminimalizowane. Granie w tle zużywa transfer jak na widocznej stronie i działa po pierwszym kliknięciu na stronie. Na telefonach i tabletach (także iPad) strumienie zostają wyciszone, więc przeglądarka może je wstrzymać.',
    reload: 'Odśwież wszystkie',
    pauseAll: 'Pauza', playAll: 'Wznów',
    pauseAllTitle: 'Zatrzymaj wszystkie strumienie i ich pobieranie, bez przeładowania strony',
    playAllTitle: 'Wznów wszystkie strumienie od bieżącego momentu na żywo',
    empty: 'Nie wybrano żadnej kamery. Wybierz je przyciskiem „Kamery” u góry.',
    camsBtn: (n, all) => `Kamery (${n}/${all})`,
    camCount: (n, all) => `wybrane: ${n} z ${all}`,
    dlgTitle: 'Wybór i kolejność kamer',
    dlgHint: 'Transmitowane są tylko zaznaczone kamery, w tej kolejności: w siatce od lewej do prawej, potem kolejny wiersz. '
      + 'Nowo zaznaczona kamera trafia na koniec. Kolejność zmienisz strzałkami albo przeciągając wiersz myszą. '
      + 'Zmiany działają od razu.',
    remember: 'Zapamiętaj wybór na następną wizytę',
    rememberTitle: 'Zapisuje wybór i kolejność kamer w tej przeglądarce. Bez tego następna wizyta zacznie się od wszystkich kamer w domyślnej kolejności.',
    all: 'Zaznacz wszystkie', none: 'Odznacz wszystkie', reset: 'Domyślne',
    resetTitle: 'Wszystkie kamery w kolejności z konfiguracji', done: 'Gotowe',
    onTitle: 'Wybrane (w kolejności w siatce)', offTitle: 'Niewybrane (zaznacz, żeby dodać na koniec)',
    noneSel: 'Brak. Zaznacz kamery poniżej.',
    dragTitle: 'Przeciągnij, żeby zmienić kolejność', up: 'Wyżej', down: 'Niżej',
    upAria: n => `Przesuń wyżej: ${n}`, downAria: n => `Przesuń niżej: ${n}`,
    pos: (n, p, c) => `${n}: pozycja ${p} z ${c}`,
    selected: pos => `Wybrana. ${pos}`,
    unselected: (n, c, all) => `${n}: odznaczona. Wybrane: ${c} z ${all}`,
    allMsg: all => `Zaznaczono wszystkie: ${all}`, noneMsg: 'Odznaczono wszystkie',
    resetConfirm: 'Przywrócić wszystkie kamery w domyślnej kolejności? Obecna kolejność zostanie utracona.',
    resetMsg: 'Przywrócono domyślne: wszystkie kamery w kolejności z konfiguracji',
    summary: (live, n, all) => `na żywo: ${live} / ${n} (wszystkich ${all})`,
    summaryIframe: n => `, w iframe (stan nieznany): ${n}`,
    zoomTitle: 'Powiększ / wróć', zoom: n => `Powiększ: ${n}`, unzoom: n => `Wróć do siatki: ${n}`,
    source: 'źródło', sourceTitle: 'Otwórz źródło', sourceAria: n => `Źródło: ${n} (nowa karta)`,
    player: n => `Odtwarzacz: ${n}`, liveView: n => `Podgląd na żywo: ${n}`,
    idleUser: 'Wstrzymane', idleBg: 'Wstrzymane (karta w tle)', idleOff: 'Wstrzymane (poza ekranem)', pausedByBrowser: 'Wstrzymane przez przeglądarkę',
    queued: 'Czekam w kolejce…', connecting: 'Łączenie…', buffering: 'Buforowanie…', resuming: 'Wznawianie…',
    noSignal: 'Brak sygnału', noSignalCode: code => `Brak sygnału (${code})`, playError: d => `Błąd odtwarzania (${d})`,
    noData: 'Brak nowych danych', noUrl: 'Brak adresu strumienia w konfiguracji.',
    noHls: 'Przeglądarka nie obsługuje HLS.',
    noHlsLib: 'Nie udało się wczytać biblioteki hls.js (CDN zablokowany lub niedostępny).',
    retry: (why, s) => `${why}. Ponowię za ${s} s.`,
    ended: time => `Transmisja zakończona. Sprawdzę ponownie ok. ${time}.`,
  },
  en: {
    locale: 'en-GB',
    langSwitch: 'Switch to English',
    docTitle: 'Live bird nests from Orange Polska cameras',
    titlePre: 'Live bird nests from ', titlePost: ' cameras',
    info: 'Info', infoTitle: 'Where do these cameras come from?', close: 'Close',
    reflink: 'mikr.us VPS servers',
    reflinkTitle: 'Referral link (reflink) to mikr.us, a Polish VPS host. Opens in a new tab.',
    cols: 'Columns', auto: 'auto', mode: 'Mode',
    modeTitle: 'hls: lightweight, one player for the page. iframe: player.syntion.pl pages, as in the old version',
    modeHls: 'direct (hls.js)', modeIframe: 'iframe (player.syntion.pl)',
    bg: 'Background tab', bgPause: 'pause', bgPlay: 'keep playing',
    bgTitle: 'What the streams do while the tab is in the background or the window is minimised. Playing in the background uses as much data as a visible page and works after the first click on the page. On phones and tablets (iPad too) the streams stay muted, so the browser may pause them.',
    reload: 'Reload all',
    pauseAll: 'Pause', playAll: 'Play',
    pauseAllTitle: 'Stop all streams and their downloads, without reloading the page',
    playAllTitle: 'Resume all streams from the current live moment',
    empty: 'No camera selected. Pick some with the “Cameras” button at the top.',
    camsBtn: (n, all) => `Cameras (${n}/${all})`,
    camCount: (n, all) => `selected: ${n} of ${all}`,
    dlgTitle: 'Camera selection and order',
    dlgHint: 'Only the selected cameras are streamed, in this order: left to right in the grid, then the next row. '
      + 'A newly selected camera goes to the end. Change the order with the arrows or by dragging a row with the mouse. '
      + 'Changes apply at once.',
    remember: 'Remember for the next visit',
    rememberTitle: 'Saves the camera selection and order in this browser. Without it, the next visit starts with all cameras in the default order.',
    all: 'Select all', none: 'Deselect all', reset: 'Default',
    resetTitle: 'All cameras in the configured order', done: 'Done',
    onTitle: 'Selected (in grid order)', offTitle: 'Not selected (tick to add at the end)',
    noneSel: 'None. Tick cameras below.',
    dragTitle: 'Drag to change the order', up: 'Up', down: 'Down',
    upAria: n => `Move up: ${n}`, downAria: n => `Move down: ${n}`,
    pos: (n, p, c) => `${n}: position ${p} of ${c}`,
    selected: pos => `Selected. ${pos}`,
    unselected: (n, c, all) => `${n}: deselected. Selected: ${c} of ${all}`,
    allMsg: all => `All selected: ${all}`, noneMsg: 'All deselected',
    resetConfirm: 'Restore all cameras in the default order? The current order will be lost.',
    resetMsg: 'Defaults restored: all cameras in the configured order',
    summary: (live, n, all) => `live: ${live} / ${n} (${all} in total)`,
    summaryIframe: n => `, in iframe (state unknown): ${n}`,
    zoomTitle: 'Zoom in / back', zoom: n => `Zoom in: ${n}`, unzoom: n => `Back to grid: ${n}`,
    source: 'source', sourceTitle: 'Open the source', sourceAria: n => `Source: ${n} (new tab)`,
    player: n => `Player: ${n}`, liveView: n => `Live view: ${n}`,
    idleUser: 'Paused', idleBg: 'Paused (tab in background)', idleOff: 'Paused (off screen)', pausedByBrowser: 'Paused by the browser',
    queued: 'Waiting in queue…', connecting: 'Connecting…', buffering: 'Buffering…', resuming: 'Resuming…',
    noSignal: 'No signal', noSignalCode: code => `No signal (${code})`, playError: d => `Playback error (${d})`,
    noData: 'No new data', noUrl: 'No stream address in the configuration.',
    noHls: 'This browser does not support HLS.',
    noHlsLib: 'Could not load the hls.js library (CDN blocked or unavailable).',
    retry: (why, s) => `${why}. Retrying in ${s} s.`,
    ended: time => `Stream ended. Will check again around ${time}.`,
  },
};

// Language: an explicit choice (saved) wins; otherwise the first of the browser's languages that we have, else English.
// The browser-derived language is not saved, so a later change of browser settings still applies.
export const browserLang = () => (navigator.languages?.length ? navigator.languages : [navigator.language || ''])
  .map(l => String(l).slice(0, 2).toLowerCase()).find(l => LANGS.includes(l)) || 'en';

/** Current language. An ES module live binding: importers always see the current value. */
export let lang = 'en';
export function setLang(value) { lang = value; }

export const tr = (key, ...args) => { const v = I18N[lang][key] ?? I18N.pl[key]; return typeof v === 'function' ? v(...args) : v; };
export const camName = cam => (lang === 'en' && cam.en) || cam.name;
