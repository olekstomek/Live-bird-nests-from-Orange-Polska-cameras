# Gniazda ptaków na żywo z kamer Orange Polska

Nieoficjalna strona, która pokazuje naraz obraz ze wszystkich kamer przy gniazdach ptaków udostępnianych przez Orange Polska na [player.syntion.pl](https://player.syntion.pl/). Strona jest po polsku i po angielsku.

*English: an unofficial page that shows all Orange Polska bird nest cameras at once, in Polish and English. Ideas and bug reports are welcome in [Issues](../../issues).*

## Co potrafi

- Siatka z kamerami, odtwarzanymi bezpośrednio z HLS (`.m3u8`) przez [hls.js](https://github.com/video-dev/hls.js) albo w trybie iframe przez strony player.syntion.pl.
- Okno „Kamery”: wybór kamer i ich kolejność (strzałki albo przeciąganie myszą).
- Powiększenie jednej kamery, wybór liczby kolumn.
- Strumienie spoza ekranu i w karcie w tle są wstrzymywane, zakończone transmisje są sprawdzane rzadko, a błędy ponawiane z rosnącym odstępem.
- Okno „Info” z historią kamer i źródłami (blog Biura Prasowego Orange).
- Ustawienia zapisuje tylko przeglądarka (`localStorage`, klucz `multiCamPrefs`).

## Struktura

```
index.html               strona (znaczniki)
css/style.css            style
js/config.js             lista kamer (CAMERAS) i ustawienia; tu dodaje się nowe kamery
js/i18n.js               teksty PL/EN i bieżący język
js/info.js               treść okna Info i źródła
js/tile.js               kafelek kamery: odtwarzacz, stany, ponawianie, kolejka startów
js/selection.js          wybór i kolejność kamer
js/camera-dialog.js      okno „Kamery”
js/dom.js                drobne pomocnicze funkcje DOM
js/app.js                punkt wejścia: siatka, powiększenie, widoczność, język
single-file/index.html   ta sama strona w jednym pliku (WYGENEROWANA, nie edytować)
tools/build-single-file.mjs  generator wersji jednoplikowej
```

Kod to zwykłe moduły ES, bez kroku budowania i bez zależności z npm. Jedyna biblioteka, hls.js, ładuje się z jsDelivr z sumą kontrolną SRI.

## Uruchomienie lokalnie

Moduły ES nie działają z `file://`, więc wersję wieloplikową trzeba podać przez serwer HTTP:

```sh
python3 -m http.server 8000
# http://localhost:8000/
```

Wersja jednoplikowa `single-file/index.html` działa także po zwykłym otwarciu pliku w przeglądarce.

## GitHub Pages

Strona jest statyczna, więc wystarczy w ustawieniach repozytorium: **Settings → Pages → Build and deployment → Deploy from a branch**, gałąź `master`, folder `/ (root)`. Plik `.nojekyll` wyłącza przetwarzanie przez Jekyll. Wersja jednoplikowa będzie wtedy pod `/single-file/`.

Uwaga: przy repozytorium prywatnym GitHub Pages wymaga płatnego planu; dla publicznego jest za darmo.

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
