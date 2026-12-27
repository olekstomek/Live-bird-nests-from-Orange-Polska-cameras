# Live bird nests from Orange Polska cameras

**English** · [Polski](#gniazda-ptaków-na-żywo-z-kamer-orange-polska)

An unofficial page that shows all the bird nest cameras published by Orange Polska on [player.syntion.pl](https://player.syntion.pl/) at once. The page is available in Polish and English.

**▶ Open the page: [olekstomek.github.io/Live-bird-nests-from-Orange-Polska-cameras/](https://olekstomek.github.io/Live-bird-nests-from-Orange-Polska-cameras/)** (single-file version: [https://olekstomek.github.io/Live-bird-nests-from-Orange-Polska-cameras/single-file/](https://olekstomek.github.io/Live-bird-nests-from-Orange-Polska-cameras/single-file/))

![The page with the grid of live cameras](docs/screenshot-en.jpg)

## Features

- A grid of cameras, played straight from HLS (`.m3u8`) with [hls.js](https://github.com/video-dev/hls.js), or in iframe mode through the player.syntion.pl pages.
- A "Cameras" dialog: pick cameras and set their order (arrow buttons or mouse drag and drop). *Remember for the next visit* (on by default) saves them in the browser; switched off, every visit starts with all the cameras in the default order. Cameras that are not streaming are marked *off air*: each time the dialog opens, the page checks the playlist of every camera (one small request each, also during *Pause*).
- The counter at the top: how many cameras are live / how many are selected (how many there are in total).
- Zoom into a single camera, choose the number of columns.
- Streams that are off screen are paused, ended streams are checked rarely, and errors are retried with a growing delay (10 s up to 2 min), or at once when the network is back: when the browser reports it, or when the first camera gets any answer from the server again (even a 404 from a camera that is off).
- When a part of the page does not load (e.g. jsDelivr does not answer), a warning appears with a *Reload now* button, and the page reloads by itself after 10 seconds. If that does not help, the next waits are longer, up to 2 minutes.
- *Pause* / *Play*: stops every stream and its download without reloading the page (the last frame stays), then resumes from the current live moment. In iframe mode the players are removed and loaded again.
- *Background tab*: by default the streams pause when the tab is in the background or the window is minimised; *keep playing* leaves them on (Chrome needs one click on the page first, see the tooltip). On phones and tablets (iPad too) the streams stay muted, so the browser may still pause them.
- The screen stays on while a stream plays (Screen Wake Lock API, as YouTube or Twitch do), and may turn off again 30 s after the last one stops. It does not stop a manual lock or a system policy. On iPhone and iPad, a page added to the Home Screen needs iOS 18.4 or newer for this. In iframe mode the page can't see whether a stream inside has ended, so the screen stays on for as long as the page is visible.
- Dark, light and automatic theme (the round icon button next to the language button). *Automatic* is the default and follows the system, also when it switches while the page is open. The camera tiles stay dark in both themes, as their texts lie over the video.
- Can be installed as an app (PWA) with its own icon and window: in Chrome or Edge *Install* in the address bar or the menu, on iPhone and iPad *Share → Add to Home Screen*. It still needs the network: there is no service worker, as live streams have nothing to show offline. Only the main page is installable, not the single-file version.
- An "Info" dialog with the story of the cameras and its sources (the Orange press office blog).
- Settings are stored only in the browser (`localStorage`, key `multiCamPrefs`).

![The “Cameras” dialog: which cameras are shown and in what order](docs/cameras-dialog-en.jpg)

![The page in the light theme](docs/screenshot-light-en.jpg)

## Structure

```
index.html                   the page (markup)
css/style.css                styles
manifest.webmanifest         web app manifest (name, icons, colors), makes the page installable;
                             never change its id: installed apps would no longer match the page
icons/                       app icons; the PNGs are rendered from icon.svg (maskable and apple-touch: without rounded corners)
js/config.js                 camera list (CAMERAS) and settings; add new cameras here
js/i18n.js                   PL/EN texts and the current language
js/info.js                   Info dialog content and sources
js/tile.js                   camera tile: player, states, retries, start queue
js/camera-status.js          checks whether a camera is on air
js/selection.js              camera selection and order
js/camera-dialog.js          the "Cameras" dialog
js/dom.js                    small DOM helpers
js/wake-lock.js              keeps the screen on while a stream plays
js/load-guard.js             warns and reloads when the page did not load completely; a classic script in <head>
js/theme.js                  color theme; a classic script in <head>, so the page doesn't flash
js/app.js                    entry point: grid, zoom, visibility, language
single-file/index.html       the same page in one file (GENERATED, do not edit)
tools/build-single-file.mjs  generator of the single-file version
tools/serve.mjs              tiny static HTTP server for local testing
tools/check-streams.mjs      daily check of the real streams and of the source camera list
tests/page.spec.mjs          browser tests (Playwright) of both versions
tests/check-streams.spec.mjs tests of the daily check, with a fake network
```

The page is plain ES modules, with no build step and no npm dependencies. The only library, hls.js, is loaded from jsDelivr with an SRI hash. A Content-Security-Policy meta tag allows only jsDelivr, Orange's CDN and player.syntion.pl. `package.json` holds development tools only (Playwright for the tests).

## Running locally

ES modules do not load from `file://`, so serve the multi-file version over HTTP:

```sh
node tools/serve.mjs     # or: python3 -m http.server 8000
# http://localhost:8000/
```

The single-file version, `single-file/index.html`, also works when opened directly as a file.

## GitHub Pages

The page is static, so in the repository settings choose **Settings → Pages → Build and deployment → Deploy from a branch**, branch `main`, folder `/ (root)`. The `.nojekyll` file turns off Jekyll processing. The page is published at [https://olekstomek.github.io/Live-bird-nests-from-Orange-Polska-cameras/](https://olekstomek.github.io/Live-bird-nests-from-Orange-Polska-cameras/), and the single-file version at [/single-file/](https://olekstomek.github.io/Live-bird-nests-from-Orange-Polska-cameras/single-file/).

## Keeping the single-file version in sync

The files in the root folder (`index.html`, `css/`, `js/`) are the source of truth. `single-file/index.html` is generated from them: the CSS goes into a `<style>` tag, and the modules are joined in dependency order into one `<script type="module">` (with the `import` statements and `export` keywords removed). `js/theme.js` and `js/load-guard.js`, classic scripts, are inlined on their own in `<head>`. The links to the manifest and the icons are left out.

After every change:

```sh
node tools/build-single-file.mjs          # regenerates single-file/index.html
node tools/build-single-file.mjs --check  # only checks that it is up to date
```

Two rules keep the joining working (the generator checks both and stops with an error):

1. Top-level names must be unique across all modules. On top of a quick name check, the generator parses the joined script with `node --check`, so any duplicate declaration is caught.
2. Imports only in the form `import { a, b } from './file.js';`, with no `as` aliases, no `export default` and no `import *`.

The generator also adds the SHA-256 hashes of the inlined `<script>`s and `<style>` to the CSP of the single-file version.

## Tests and CI

```sh
npm ci
npx playwright install chromium
npm test
```

The browser tests open both versions of the page in Chromium, with the Orange CDN and player.syntion.pl mocked, so they don't depend on which cameras are on air. They check that the page loads with no JavaScript errors and no CSP violations, the retry after a missing stream and its countdown, the restart when the network is back, the camera dialog and saved preferences, the language switch, the color theme, zoom, iframe mode and whether Chrome finds the page installable.

The `.github/workflows/ci.yml` workflow runs on every pull request and on pushes to `main`: one job checks that the single-file version is up to date (`--check`), the other runs the browser tests.

## Daily check of the streams

The `.github/workflows/streams.yml` workflow runs once a day (and on demand: **Actions → Camera streams → Run workflow**) and asks the real servers two things:

- Does the `.m3u8` address of every camera still respond with a playlist? Each one is tried up to 3 times.
- Does the camera list on [player.syntion.pl](https://player.syntion.pl/) hold a stream that is missing from `js/config.js`?

The run fails when an address stops responding, a new camera appears or the source list can't be read. GitHub then notifies the person who last changed its schedule, and the run summary has a table with all the cameras. These are only warnings: an ended broadcast (the address still works), a frozen stream (its playlist has not been updated for over 15 minutes), a camera no longer on the source list, and a camera listed in `KNOWN_OFFLINE` in `tools/check-streams.mjs`. Add a camera there when it is off for longer, so that the check doesn't fail every day because of it.

The same check runs locally with `node tools/check-streams.mjs`. In a public repository GitHub turns scheduled workflows off after 60 days without any activity in the repository; they can be turned on again in the **Actions** tab.

## Adding a camera

Add an entry to `CAMERAS` in `js/config.js` (`name`, the stream `id` from player.syntion.pl, and `page` or `null`), then run `node tools/build-single-file.mjs`. Users will see the new camera enabled, at the end of the list.

## Ideas and issues

Please report them in [Issues](../../issues).

## Disclaimer

This page is not affiliated with Orange Polska. The streams come straight from Orange servers, and the page records and stores nothing.

---

# Gniazda ptaków na żywo z kamer Orange Polska

[English](#live-bird-nests-from-orange-polska-cameras) · **Polski**

Nieoficjalna strona, która pokazuje naraz obraz ze wszystkich kamer przy gniazdach ptaków udostępnianych przez Orange Polska na [player.syntion.pl](https://player.syntion.pl/). Strona jest po polsku i po angielsku.

**▶ Otwórz stronę: [olekstomek.github.io/Live-bird-nests-from-Orange-Polska-cameras/](https://olekstomek.github.io/Live-bird-nests-from-Orange-Polska-cameras/)** (wersja jednoplikowa: [https://olekstomek.github.io/Live-bird-nests-from-Orange-Polska-cameras/single-file/](https://olekstomek.github.io/Live-bird-nests-from-Orange-Polska-cameras/single-file/))

![Strona z siatką kamer na żywo](docs/screenshot-pl.jpg)

## Co potrafi

- Siatka z kamerami, odtwarzanymi bezpośrednio z HLS (`.m3u8`) przez [hls.js](https://github.com/video-dev/hls.js) albo w trybie iframe przez strony player.syntion.pl.
- Okno „Kamery”: wybór kamer i ich kolejność (strzałki albo przeciąganie myszą). *Zapamiętaj wybór na następną wizytę* (domyślnie włączone) zapisuje je w przeglądarce; po wyłączeniu każda wizyta zaczyna się od wszystkich kamer w domyślnej kolejności. Kamery, które nie nadają, mają znacznik *nie nadaje*: przy każdym otwarciu okna strona sprawdza playlistę każdej kamery (po jednym małym zapytaniu, także podczas *Pauzy*).
- Licznik u góry: ile kamer nadaje na żywo / ile jest wybranych (ile jest wszystkich).
- Powiększenie jednej kamery, wybór liczby kolumn.
- Strumienie spoza ekranu są wstrzymywane, zakończone transmisje są sprawdzane rzadko, a błędy ponawiane z rosnącym odstępem (od 10 s do 2 min) albo od razu po powrocie sieci: gdy zgłosi go przeglądarka albo gdy pierwsza kamera znów dostanie jakąkolwiek odpowiedź serwera (nawet 404 od kamery, która nie nadaje).
- Gdy część strony się nie załaduje (np. jsDelivr nie odpowiada), pojawia się ostrzeżenie z przyciskiem *Odśwież teraz*, a strona sama odświeża się po 10 sekundach. Jeśli to nie pomoże, kolejne odliczania są dłuższe, do 2 minut.
- *Pauza* / *Wznów*: zatrzymuje wszystkie strumienie i ich pobieranie bez przeładowania strony (zostaje ostatnia klatka), a potem wznawia od bieżącego momentu na żywo. W trybie iframe odtwarzacze są usuwane i ładowane od nowa.
- *W tle karty*: domyślnie strumienie stają, gdy karta jest w tle albo okno jest zminimalizowane; *graj dalej* zostawia je włączone (Chrome potrzebuje najpierw jednego kliknięcia na stronie, patrz podpowiedź). Na telefonach i tabletach (także iPad) strumienie zostają wyciszone, więc przeglądarka może je i tak wstrzymać.
- Ekran nie gaśnie, dopóki gra jakiś strumień (Screen Wake Lock API, jak na YouTube czy Twitchu), i może zgasnąć 30 s po zatrzymaniu ostatniego. Nie blokuje to ręcznego zablokowania ekranu ani zasad systemu. Na iPhonie i iPadzie strona dodana do ekranu początkowego wymaga do tego iOS 18.4 lub nowszego. W trybie iframe strona nie widzi, czy transmisja w środku się skończyła, więc ekran nie gaśnie, dopóki strona jest widoczna.
- Motyw ciemny, jasny i automatyczny (przycisk z okrągłą ikoną obok przycisku języka). *Automatyczny* jest domyślny i działa jak w systemie, także gdy system przełączy się przy otwartej stronie. Kafelki kamer są ciemne w obu motywach, bo ich napisy leżą na obrazie.
- Można ją zainstalować jak aplikację (PWA), z własną ikoną i oknem: w Chrome lub Edge *Zainstaluj* w pasku adresu albo w menu, na iPhonie i iPadzie *Udostępnij → Do ekranu początkowego*. Nadal potrzebuje sieci: nie ma service workera, bo transmisje na żywo nie mają czego pokazać offline. Instalować można tylko stronę główną, nie wersję jednoplikową.
- Okno „Info” z historią kamer i źródłami (blog Biura Prasowego Orange).
- Ustawienia zapisuje tylko przeglądarka (`localStorage`, klucz `multiCamPrefs`).

![Okno „Kamery”: które kamery są widoczne i w jakiej kolejności](docs/cameras-dialog-pl.jpg)

![Strona w jasnym motywie](docs/screenshot-light-pl.jpg)

## Struktura

Opis plików jest w [części angielskiej](#structure). Strona to zwykłe moduły ES, bez kroku budowania i bez zależności z npm. Jedyna biblioteka, hls.js, ładuje się z jsDelivr z sumą kontrolną SRI. Nagłówek Content-Security-Policy (w tagu meta) pozwala tylko na jsDelivr, CDN Orange i player.syntion.pl. `package.json` zawiera wyłącznie narzędzia deweloperskie (Playwright do testów).

## Uruchomienie lokalnie

Moduły ES nie działają z `file://`, więc wersję wieloplikową trzeba podać przez serwer HTTP:

```sh
node tools/serve.mjs     # albo: python3 -m http.server 8000
# http://localhost:8000/
```

Wersja jednoplikowa `single-file/index.html` działa także po zwykłym otwarciu pliku w przeglądarce.

## GitHub Pages

Strona jest statyczna, więc wystarczy w ustawieniach repozytorium: **Settings → Pages → Build and deployment → Deploy from a branch**, gałąź `main`, folder `/ (root)`. Plik `.nojekyll` wyłącza przetwarzanie przez Jekyll. Strona jest opublikowana pod [https://olekstomek.github.io/Live-bird-nests-from-Orange-Polska-cameras/](https://olekstomek.github.io/Live-bird-nests-from-Orange-Polska-cameras/), a wersja jednoplikowa pod [/single-file/](https://olekstomek.github.io/Live-bird-nests-from-Orange-Polska-cameras/single-file/).

## Wersja jednoplikowa i jak trzymać ją w zgodzie

Źródłem prawdy są pliki w katalogu głównym (`index.html`, `css/`, `js/`). Plik `single-file/index.html` jest z nich generowany: CSS jest wklejany do `<style>`, a moduły są sklejane w kolejności zależności w jeden `<script type="module">` (bez instrukcji `import` i słów `export`). `js/theme.js` i `js/load-guard.js` to zwykłe skrypty, wklejane osobno w `<head>`. Linki do manifestu i ikon są pomijane.

Po każdej zmianie:

```sh
node tools/build-single-file.mjs          # odświeża single-file/index.html
node tools/build-single-file.mjs --check  # tylko sprawdza, czy jest aktualny
```

Dwie zasady, żeby sklejanie działało (generator sprawdza obie i przerywa z błędem):

1. Nazwy na najwyższym poziomie modułów muszą być unikalne we wszystkich plikach. Oprócz szybkiego sprawdzenia nazw generator parsuje sklejony skrypt przez `node --check`, więc wyłapie każdą podwójną deklarację.
2. Importy tylko w postaci `import { a, b } from './plik.js';`, bez aliasów `as`, bez `export default` i `import *`.

Generator dopisuje też do CSP wersji jednoplikowej skróty SHA-256 wklejonych `<script>` i `<style>`.

## Testy i CI

```sh
npm ci
npx playwright install chromium
npm test
```

Testy w przeglądarce otwierają obie wersje strony w Chromium, z podstawionym CDN Orange i player.syntion.pl, więc nie zależą od tego, które kamery akurat nadają. Sprawdzają, że strona ładuje się bez błędów JavaScript i bez naruszeń CSP, ponawianie po brakującym strumieniu i odliczanie do niego, ponowny start po powrocie sieci, okno „Kamery” i zapamiętane ustawienia, przełączanie języka, motyw, powiększenie, tryb iframe i to, czy Chrome uznaje stronę za możliwą do zainstalowania.

Workflow `.github/workflows/ci.yml` działa przy każdym PR i pushu do `main`: jedno zadanie sprawdza, czy wersja jednoplikowa jest aktualna (`--check`), drugie uruchamia testy w przeglądarce.

## Codzienne sprawdzanie strumieni

Workflow `.github/workflows/streams.yml` działa raz dziennie (i na żądanie: **Actions → Camera streams → Run workflow**) i pyta prawdziwe serwery o dwie rzeczy:

- Czy adres `.m3u8` każdej kamery nadal odpowiada playlistą? Każdy jest sprawdzany do 3 razy.
- Czy na liście kamer na [player.syntion.pl](https://player.syntion.pl/) jest strumień, którego nie ma w `js/config.js`?

Uruchomienie kończy się błędem, gdy adres przestanie odpowiadać, pojawi się nowa kamera albo nie da się odczytać listy źródłowej. GitHub powiadamia wtedy osobę, która ostatnio zmieniła harmonogram, a podsumowanie uruchomienia zawiera tabelę wszystkich kamer. Tylko ostrzeżeniem są: zakończona transmisja (adres nadal działa), zamrożony strumień (playlista nieaktualizowana od ponad 15 minut), kamera, która zniknęła z listy źródłowej, i kamera wpisana do `KNOWN_OFFLINE` w `tools/check-streams.mjs`. Warto dopisać tam kamerę wyłączoną na dłużej, żeby sprawdzenie nie kończyło się przez nią błędem każdego dnia.

To samo sprawdzenie lokalnie: `node tools/check-streams.mjs`. W publicznym repozytorium GitHub wyłącza workflow uruchamiane według harmonogramu po 60 dniach bez żadnej aktywności w repozytorium; można je włączyć ponownie w zakładce **Actions**.

## Dodanie kamery

Dopisz wpis do `CAMERAS` w `js/config.js` (`name`, `id` strumienia z player.syntion.pl, `page` albo `null`), potem `node tools/build-single-file.mjs`. Nowa kamera pojawi się u użytkowników włączona, na końcu listy.

## Pomysły i problemy

Zgłaszaj w [Issues](../../issues).

## Zastrzeżenie

Strona nie jest związana z Orange Polska. Strumienie są pobierane bezpośrednio z serwerów Orange, a strona niczego nie nagrywa ani nie przechowuje.
