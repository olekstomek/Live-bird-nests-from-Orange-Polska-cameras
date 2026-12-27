// Configuration: the only place to edit when adding cameras.
// id:   HLS stream (.m3u8) id on redir.cache.orange.pl, taken from player.syntion.pl
// page: player page on player.syntion.pl ("source" link and iframe mode), null if there is none
// en:   optional English name (only where the name holds more than a place name)
// The trailing digits of the stream id are its creation timestamp in ms (e.g. 1777378286246 = 2026-04-28).
// ---------------------------------------------------------------------------
export const STREAM_BASE = 'https://redir.cache.orange.pl/sokoly/streaming/falcons/streams/';
export const PAGE_BASE = 'https://player.syntion.pl/';

export const CAMERAS = [
  { name: 'Strzelce Opolskie 1',   id: 'S7g4XMToFwgBAxJ51689704275500', page: 'strzelce1' },
  { name: 'Strzelce Opolskie 2',   id: 'ZdCM6Dorf6jMkbPZ1689704324434', page: 'strzelce2' },
  { name: 'Konstancin 1',          id: 'CknU8F9pXLVSwTx21689846951349', page: 'konstancin1' },
  { name: 'Konstancin 2',          id: 'KMGC0dKnb5i1rv7Y1689847021663', page: 'konstancin2' },
  { name: 'Łódź Brzezińska 1',     id: 'u04DVMuITrabnTJt1693555193588', page: 'lodz_brzezinska_1' },
  { name: 'Łódź Brzezińska 2',     id: '4hOq2mkFZVoq4oka1693555286845', page: 'lodz_brzezinska_2' },
  { name: 'Rościce (rybołowy)', en: 'Rościce (ospreys)', id: 'XM7gsASOpF6UIwyb1713207593574', page: 'rosice1' },
  { name: 'Kwidzyn Lotnicza 1',    id: 'eFwyEgxgp9wvCpSD1693555443893', page: 'kwidzyn_lotnicza_1' },
  { name: 'Kwidzyn Lotnicza 2',    id: 'tUgMrPazM9Gj5t661693555809505', page: 'kwidzyn_lotnicza_2' },
  { name: 'Liszkowo 1',            id: 'uafgVBcYPrCnJTiI1693555958574', page: 'liszkowo_1' },
  { name: 'Liszkowo 2',            id: 'fnmA1n2rifDjFev31693556107388', page: 'liszkowo_2' },
  { name: 'Zielona Góra 1',        id: 'aRQifaM7jBGwwVhC1709589077879', page: 'zielona_gora_1' },
  { name: 'Zielona Góra 2',        id: '7CSgC0Coag6QXZbl1709589187564', page: 'zielona_gora_2' },
  { name: 'Barlinek',              id: 'n4xhc5I3IRbEW9M01742068206669', page: 'barlinek_1' },
  { name: 'Zieleniewo 1 (rybołowy)', en: 'Zieleniewo 1 (ospreys)', id: 'd4Sfq30WBFOW2Lzq1763636558538', page: 'rybolowy_1' },
  { name: 'Zieleniewo 2 (rybołowy)', en: 'Zieleniewo 2 (ospreys)', id: 'mREgTXpXUInq9kne1763637621493', page: 'rybolowy_2' },
  { name: 'Kolibki 1',             id: 'r3h1hpjQMoockd081777378286246', page: null },
  { name: 'Kolibki 2',             id: 'qsnX7ANwUjnR1Mlz1777378433074', page: null },
  { name: 'Duninów 1',             id: 'DLK8nQj52CUkIyTZ1777378645272', page: null },
  // Kolibki and Duninów have no <name>.html pages of their own; they are only listed on the player.syntion.pl home page
];

// hls.js settings for a "video wall". Each stream is a single 1080p H.264 variant at ~3.3 Mbit/s
// (no lower renditions to pick), so 19 visible tiles are ~60 Mbit/s.
// The only savings are a small buffer and pausing tiles that are not visible.
export const HLS_CONFIG = {
  lowLatencyMode: false,
  maxBufferLength: 8,          // s; default 30
  backBufferLength: 0,
  liveSyncDurationCount: 3,
};
export const RETRY_MIN_MS = 10_000;
export const RETRY_MAX_MS = 120_000;
export const RETRY_JITTER = 0.2;              // retry delay ±20%
export const START_STAGGER_MS = 250;
export const STALL_MIN_MS = 30_000;            // watchdog: this long without progress = stream is stuck (at least 3 × segment duration)
export const ENDED_CHECK_MS = 10 * 60_000;     // an ended stream is rechecked rarely, with a plain fetch of the playlist
export const STATUS_TIMEOUT_MS = 10_000;        // checking whether a camera is on air: no answer for this long = unknown
export const BG_VOLUME = 0.0001;               // "Background tab: keep playing": unmuted at -80 dB, inaudible (see applyBgAudio)
export const LIVE_CATCH_UP_S = 15;             // resumed or back in the tab: this far (s) behind the live edge = jump to the edge
export const SUMMARY_ANNOUNCE_MS = 2000;       // the summary is announced to screen readers after this much quiet
export const NOT_FOUND_REDIRECT_MS = 10_000;    // 404.html: countdown to the main page
export const PREFS_KEY = 'multiCamPrefs';

// Project repository: shown in the Info dialog (ideas and bug reports go to Issues)
export const REPO_URL = 'https://github.com/olekstomek/Live-bird-nests-from-Orange-Polska-cameras';
export const ISSUES_URL = REPO_URL + '/issues';
