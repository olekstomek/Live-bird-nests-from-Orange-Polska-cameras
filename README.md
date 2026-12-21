# Live bird nests from Orange Polska cameras

**English** · [Polski](#gniazda-ptaków-na-żywo-z-kamer-orange-polska)

An unofficial page that shows all the bird nest cameras published by Orange Polska on [player.syntion.pl](https://player.syntion.pl/) at once. The page is available in Polish and English.

**▶ Open the page: [olekstomek.github.io/Live-bird-nests-from-Orange-Polska-cameras/](https://olekstomek.github.io/Live-bird-nests-from-Orange-Polska-cameras/)** (single-file version: [https://olekstomek.github.io/Live-bird-nests-from-Orange-Polska-cameras/single-file/](https://olekstomek.github.io/Live-bird-nests-from-Orange-Polska-cameras/single-file/))

![The page with the camera grid and the “Cameras” dialog open](docs/screenshot.jpg)

## Features

- A grid of cameras, played straight from HLS (`.m3u8`) with [hls.js](https://github.com/video-dev/hls.js), or in iframe mode through the player.syntion.pl pages.
- A "Cameras" dialog: pick cameras and set their order (arrow buttons or mouse drag and drop).
- Zoom into a single camera, choose the number of columns.
- Streams that are off screen or in a background tab are paused, ended streams are checked rarely, and errors are retried with a growing delay.
- An "Info" dialog with the story of the cameras and its sources (the Orange press office blog).
- Settings are stored only in the browser (`localStorage`, key `multiCamPrefs`).

## Structure

```
index.html                   the page (markup)
css/style.css                styles
js/config.js                 camera list (CAMERAS) and settings; add new cameras here
js/i18n.js                   PL/EN texts and the current language
js/info.js                   Info dialog content and sources
js/tile.js                   camera tile: player, states, retries, start queue
js/selection.js              camera selection and order
js/camera-dialog.js          the "Cameras" dialog
js/dom.js                    small DOM helpers
js/app.js                    entry point: grid, zoom, visibility, language
single-file/index.html       the same page in one file (GENERATED, do not edit)
tools/build-single-file.mjs  generator of the single-file version
```

The code is plain ES modules, with no build step and no npm dependencies. The only library, hls.js, is loaded from jsDelivr with an SRI hash.

## Running locally

ES modules do not load from `file://`, so serve the multi-file version over HTTP:

```sh
python3 -m http.server 8000
# http://localhost:8000/
```

The single-file version, `single-file/index.html`, also works when opened directly as a file.

## GitHub Pages

The page is static, so in the repository settings choose **Settings → Pages → Build and deployment → Deploy from a branch**, branch `main`, folder `/ (root)`. The `.nojekyll` file turns off Jekyll processing. The page is published at [https://olekstomek.github.io/Live-bird-nests-from-Orange-Polska-cameras/](https://olekstomek.github.io/Live-bird-nests-from-Orange-Polska-cameras/), and the single-file version at [/single-file/](https://olekstomek.github.io/Live-bird-nests-from-Orange-Polska-cameras/single-file/).

## Keeping the single-file version in sync

The files in the root folder (`index.html`, `css/`, `js/`) are the source of truth. `single-file/index.html` is generated from them: the CSS goes into a `<style>` tag, and the modules are joined in dependency order into one `<script type="module">` (with the `import` statements and `export` keywords removed).

After every change:

```sh
node tools/build-single-file.mjs          # regenerates single-file/index.html
node tools/build-single-file.mjs --check  # only checks that it is up to date
```

The `.github/workflows/single-file.yml` workflow runs `--check` on every push and pull request, so a stale single-file version shows up as a failed check.

Two rules keep the joining working:

1. Top-level names must be unique across all modules (the generator checks this and stops with an error).
2. Imports only in the form `import { a, b } from './file.js';`, with no `export default` and no `import *`.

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

![Strona z siatką kamer i otwartym oknem „Kamery”](docs/screenshot.jpg)

## Co potrafi

- Siatka z kamerami, odtwarzanymi bezpośrednio z HLS (`.m3u8`) przez [hls.js](https://github.com/video-dev/hls.js) albo w trybie iframe przez strony player.syntion.pl.
- Okno „Kamery”: wybór kamer i ich kolejność (strzałki albo przeciąganie myszą).
- Powiększenie jednej kamery, wybór liczby kolumn.
- Strumienie spoza ekranu i w karcie w tle są wstrzymywane, zakończone transmisje są sprawdzane rzadko, a błędy ponawiane z rosnącym odstępem.
- Okno „Info” z historią kamer i źródłami (blog Biura Prasowego Orange).
- Ustawienia zapisuje tylko przeglądarka (`localStorage`, klucz `multiCamPrefs`).

## Struktura

Opis plików jest w [części angielskiej](#structure). Kod to zwykłe moduły ES, bez kroku budowania i bez zależności z npm. Jedyna biblioteka, hls.js, ładuje się z jsDelivr z sumą kontrolną SRI.

## Uruchomienie lokalnie

Moduły ES nie działają z `file://`, więc wersję wieloplikową trzeba podać przez serwer HTTP:

```sh
python3 -m http.server 8000
# http://localhost:8000/
```

Wersja jednoplikowa `single-file/index.html` działa także po zwykłym otwarciu pliku w przeglądarce.

## GitHub Pages

Strona jest statyczna, więc wystarczy w ustawieniach repozytorium: **Settings → Pages → Build and deployment → Deploy from a branch**, gałąź `main`, folder `/ (root)`. Plik `.nojekyll` wyłącza przetwarzanie przez Jekyll. Strona jest opublikowana pod [https://olekstomek.github.io/Live-bird-nests-from-Orange-Polska-cameras/](https://olekstomek.github.io/Live-bird-nests-from-Orange-Polska-cameras/), a wersja jednoplikowa pod [/single-file/](https://olekstomek.github.io/Live-bird-nests-from-Orange-Polska-cameras/single-file/).

## Wersja jednoplikowa i jak trzymać ją w zgodzie

Źródłem prawdy są pliki w katalogu głównym (`index.html`, `css/`, `js/`). Plik `single-file/index.html` jest z nich generowany: CSS jest wklejany do `<style>`, a moduły są sklejane w kolejności zależności w jeden `<script type="module">` (bez instrukcji `import` i słów `export`).

Po każdej zmianie:

```sh
node tools/build-single-file.mjs          # odświeża single-file/index.html
node tools/build-single-file.mjs --check  # tylko sprawdza, czy jest aktualny
```

Workflow `.github/workflows/single-file.yml` uruchamia `--check` przy każdym pushu i PR, więc nieodświeżona wersja jednoplikowa da czerwony status.

Dwie zasady, żeby sklejanie działało:

1. Nazwy na najwyższym poziomie modułów muszą być unikalne we wszystkich plikach (generator sprawdza to i przerywa z błędem).
2. Importy tylko w postaci `import { a, b } from './plik.js';`, bez `export default` i `import *`.

## Dodanie kamery

Dopisz wpis do `CAMERAS` w `js/config.js` (`name`, `id` strumienia z player.syntion.pl, `page` albo `null`), potem `node tools/build-single-file.mjs`. Nowa kamera pojawi się u użytkowników włączona, na końcu listy.

## Pomysły i problemy

Zgłaszaj w [Issues](../../issues).

## Zastrzeżenie

Strona nie jest związana z Orange Polska. Strumienie są pobierane bezpośrednio z serwerów Orange, a strona niczego nie nagrywa ani nie przechowuje.
