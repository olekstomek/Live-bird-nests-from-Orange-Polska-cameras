// Info dialog: a summary of the Orange Polska press office blog posts listed in SOURCES,
// plus a note about this page and its repository.
import { REPO_URL, ISSUES_URL } from './config.js';
import { el } from './dom.js';

export const INFO = {
  pl: {
    intro: 'Kamery pokazują gniazda ptaków drapieżnych i sów, głównie na wieżach stacji bazowych Orange Polska '
      + '(czyli masztach sieci komórkowej), a od 2026 r. także gniazda bielika i rybołowa w lesie. Orange robi to razem z firmą NetWorks! '
      + 'i organizacjami ochrony przyrody, a obraz z kamer trafia do internetu przez sieć Orange.',
    timeline: [
      ['2012', 'Transmisja z gniazda bielików: Lasy Państwowe i Komitet Ochrony Orłów zamontowały kamerę przy gnieździe, '
        + 'a Orange dał łącze, m.in. ponad 500 m światłowodu przez las do najbliższej leśniczówki. '
        + 'Para Orzeł i Reszka wychowała dwa młode, Szpona i Lotka, a w szczycie oglądało je 2,5 tys. osób naraz.'],
      ['2014', 'Z PSE i Lasami Państwowymi Orange uruchomił kamerę na podczerwień przy gnieździe rybołowa na słupie '
        + 'energetycznym w Nadleśnictwie Lipka. Zasilał ją panel fotowoltaiczny z akumulatorem, a obraz szedł przez '
        + 'sieć CDMA. W Polsce żyło wtedy tylko 30 par rybołowów.'],
      ['2021', 'Na wieży stacji bazowej w Rożniątowie (woj. opolskie), 73 m nad ziemią, stanęło pierwsze gniazdo dla '
        + 'sokoła wędrownego. Zbudowali je Orange Polska, NetWorks!, TP Teltech i Stowarzyszenie „Sokół”, a pomysłodawcą gniazd '
        + 'na infrastrukturze telekomunikacyjnej jest Bartosz Gott, prezes Orange Energia i miłośnik ptaków. Sokół wędrowny zniknął z Polski w latach 60. przez '
        + 'pestycydy (DDT) i od 1990 r. jest przywracany: wypuszczono już ok. 1300 młodych ptaków z hodowli.'],
      ['2023', 'Gniazd było już sześć: Konstancin-Jeziorna, Rojewo-Liszkowo, Łódź-Nowosolna, Kwidzyn, '
        + 'Strzelce Ruina i Zielona Góra (tu na kominie w centrum miasta, jeszcze w budowie). Dwa z nich, '
        + 'w Konstancinie-Jeziornie i Strzelcach Ruinie, zasiedliły pustułki, które można było podglądać przez małe kamery podłączone do internetu. Osobna historia to Rościce: tam rybołowy same zbudowały gniazdo na stacji bazowej '
        + 'i ok. 2023 r. wychowały w nim pisklęta.'],
      ['2024', 'W Liszkowie, 65 m nad ziemią, gniazdo po walce z pustułkami zajęła para puszczyków: najwyżej położony '
        + 'znany lęg tego gatunku w Polsce. Pustułki dostały własną budkę niżej na tej samej wieży. Z sześciu jaj '
        + 'wykluło się sześć sów, w gnieździe zostały cztery. Liszkowo 1 i 2 to kamera zewnętrzna i wewnętrzna tego gniazda.'],
      ['2024', 'W Kwidzynie zamieszkały sokoły wędrowne: samica Redzianka i samiec z reintrodukcji, któremu pracownicy '
        + 'Orange i NetWorks nadali imię Fiber. Wychowały trzy samiczki: Antenę, Simkę i Telkę.'],
      ['2024', 'W Rościcach, przed sezonem i w porozumieniu z Komitetem Ochrony Orłów, chwiejne gniazdo rybołowów '
        + 'osadzono na stabilnej platformie i dołożono kamerę. W czerwcu po ich pisklęta, Orange i Mango, '
        + 'trzeba było wspiąć się na 50 m (pierwszy taki przypadek w Polsce) i zaobrączkowano je na dole. Rodzice to Rostka i Maszcik.'],
      ['2025', 'W Barlinku, przy Puszczy Barlineckiej, powstała platforma dla rybołowa na wysokości ponad 60 m. '
        + 'Szybko zajrzał do niej najstarszy znany samiec rybołowa w Polsce: kamera pozwoliła odczytać obrączkę '
        + 'założoną mu w czerwcu 2002 r. Ptak miał wtedy 24 lata i według ornitologów przeleciał w życiu ok. 230 tys. km.'],
      ['2025', 'W Kwidzynie Redzianka zaginęła, a nowa para straciła jaja. Parze podłożono sztuczne jaja, a potem pisklę sokoła '
        + 'z hodowli, które przygarnęła. Pustułki zajmowały gniazda w Strzelcach, Konstancinie, Łodzi i Liszkowie.'],
      ['2026', 'Z inicjatywy Komitetu Ochrony Orłów ruszyły transmisje z leśnych gniazd bielika (Piotrków) i rybołowa. '
        + 'Kamery na drzewach zamontowano zimą, gdy ptaków nie było. Zasilają je panele fotowoltaiczne z akumulatorami '
        + 'ustawione 300–400 m od gniazd, a obraz HD płynie przez LTE/5G Orange.'],
      ['2026', 'W Konstancinie-Jeziornie, 72 m nad ziemią, para sokołów przyjęła trzy pisklęta wyklute z jaj uratowanych '
        + 'z gniazda na kominie w Kawęczynie. W maju dostały obrączki i małe nadajniki (trackery) na grzbietach. '
        + 'Samica w tym czasie zniknęła, więc młode karmił sam ojciec.'],
    ],
    aboutTitle: 'O tej stronie',
    about: [
      'To nieoficjalna strona, niezwiązana z Orange Polska. Pokazuje naraz obraz z kamer, które Orange udostępnia '
        + 'na player.syntion.pl. Strumienie są pobierane bezpośrednio z serwerów Orange, a strona niczego nie nagrywa '
        + 'ani nie przechowuje. Wybór kamer, kolejność, układ i język zapamiętuje tylko Twoja przeglądarka.',
      // A paragraph can also be a list of parts: plain text, or [text, href] for a link
      ['Kod strony jest otwarty i leży w ', ['repozytorium na GitHubie', REPO_URL], '. Masz pomysł na nową funkcję, '
        + 'widzisz błąd albo nie działa któraś kamera? Zgłoś to w ', ['Issues', ISSUES_URL], ' tego repozytorium.'],
    ],
    sourcesTitle: 'Źródła (blog Biura Prasowego Orange)',
  },
  en: {
    intro: 'The cameras show nests of birds of prey and owls, mostly on Orange Polska base station towers '
      + '(mobile network masts), and since 2026 also white-tailed eagle and osprey nests in the forest. Orange does this together with NetWorks! '
      + 'and nature conservation groups, and the camera feeds reach the internet over the Orange network.',
    timeline: [
      ['2012', 'A white-tailed eagle nest stream: the State Forests and the Eagle Conservation Committee (Komitet Ochrony Orłów) '
        + 'put a camera at the nest, and Orange provided the link, including over 500 m of fibre '
        + 'through the forest to the nearest forester’s lodge. The pair, Orzeł and Reszka, raised two young, '
        + 'Szpon and Lotek, watched by up to 2,500 people at once.'],
      ['2014', 'With PSE (the Polish grid operator) and the State Forests, Orange set up an infrared camera at an osprey '
        + 'nest on a power pylon in the Lipka forest district. A solar panel and a battery powered it, and the video '
        + 'went over a CDMA network. Only 30 osprey pairs lived in Poland at the time.'],
      ['2021', 'The first nest for peregrine falcons went up on a base station tower in Rożniątów (Opole region), '
        + '73 m above the ground. It was built by Orange Polska, NetWorks!, TP Teltech and the “Sokół” association; '
        + 'the idea of nests on telecom infrastructure came from Bartosz Gott, head of Orange Energia and a keen birder. Peregrines vanished from Poland '
        + 'in the 1960s because of pesticides (DDT) and have been reintroduced since 1990, with about 1,300 '
        + 'captive-bred young birds released so far.'],
      ['2023', 'There were six nests: Konstancin-Jeziorna, Rojewo-Liszkowo, Łódź-Nowosolna, Kwidzyn, '
        + 'Strzelce Ruina and Zielona Góra (on a chimney in the city centre, still being built). Common kestrels '
        + 'took two of them, in Konstancin-Jeziorna and Strzelce Ruina, watched through small internet-connected cameras. Rościce is a story of its own: ospreys built a nest on the base station there by themselves '
        + 'and raised chicks in it around 2023.'],
      ['2024', 'In Liszkowo, 65 m up, a pair of tawny owls won the nest in a fight with kestrels: the highest known '
        + 'tawny owl nest in Poland. The kestrels got their own box lower on the same tower. Six eggs hatched, '
        + 'four owlets were left in the nest. Liszkowo 1 and 2 are the outside and inside cameras of that nest.'],
      ['2024', 'Peregrines settled in Kwidzyn: the female Redzianka and a reintroduced male whom Orange and NetWorks '
        + 'staff named Fiber. They raised three females: Antena, Simka and Telka.'],
      ['2024', 'In Rościce, before the season and with the Eagle Conservation Committee, the shaky osprey nest was set on '
        + 'a stable platform and a camera was added. In June the chicks, Orange and Mango, had to be fetched from 50 m up '
        + '(a first in Poland) and were ringed on the ground. The parents are Rostka and Maszcik.'],
      ['2025', 'A new osprey platform, more than 60 m high, was built in Barlinek near the Barlinek Forest. '
        + 'Poland’s oldest known male osprey soon visited it: the camera made it possible to read a ring put on him '
        + 'in June 2002. He was 24 years old and, according to ornithologists, had flown about 230,000 km in his life.'],
      ['2025', 'In Kwidzyn Redzianka went missing, and the new pair lost their eggs. The pair got dummy eggs and then '
        + 'a captive-bred peregrine chick, which they adopted. Kestrels held the nests in Strzelce, '
        + 'Konstancin, Łódź and Liszkowo.'],
      ['2026', 'At the initiative of the Eagle Conservation Committee, streams started from forest nests of '
        + 'a white-tailed eagle (Piotrków) and an osprey. The tree cameras were installed in winter, while the birds '
        + 'were away. Solar panels with batteries placed 300–400 m from the nests power them, and the HD video '
        + 'travels over Orange LTE/5G.'],
      ['2026', 'In Konstancin-Jeziorna, 72 m up, a peregrine pair adopted three chicks hatched from eggs rescued from '
        + 'a chimney nest in Kawęczyn. In May they got rings and small trackers on their backs. The female '
        + 'disappeared meanwhile, so the father fed the young on his own.'],
    ],
    aboutTitle: 'About this page',
    about: [
      'This is an unofficial page, not affiliated with Orange Polska. It shows at once the cameras that Orange '
        + 'publishes on player.syntion.pl. The streams come straight from Orange servers, and the page records '
        + 'and stores nothing. Your camera selection, order, layout and language are remembered only by your browser.',
      ['The source code of this page is open, in a ', ['GitHub repository', REPO_URL], '. Have an idea for a new feature, '
        + 'found a bug, or a camera does not work? Report it in the repository’s ', ['Issues', ISSUES_URL], '.'],
    ],
    sourcesTitle: 'Sources (Orange press office blog, in Polish)',
  },
};
export const BLOG = 'https://biuroprasowe.orange.pl/blog/';
export const SOURCES = [
  ['2012-04-18', 'Oglądaj bieliki', 'ogladaj-bieliki'],
  ['2012-07-25', 'Bieliki: ostatnia szansa', 'bieliki-ostatnia-szansa'],
  ['2014-07-29', 'Zajrzyj do gniazda rybołowa', 'zajrzyj-do-gniazda-rybolowa'],
  ['2021-12-03', 'Pierwsze gniazdo dla ptaków na wieży stacji bazowej', 'gniazdo-dla-ptakow-na-wiezy-stacji-bazowej'],
  ['2023-07-21', 'Podglądamy pustułki w gniazdach na stacjach bazowych', 'podgladamy-pustulki-w-gniazdach-na-stacjach-bazowych'],
  ['2024-03-08', 'Puszczyk zadomowił się na stacji bazowej', 'puszczyk-zadomowil-sie-na-stacji-bazowej'],
  ['2024-03-29', 'Sokół zamieszkał na stacji bazowej', 'sokol-zamieszkal-na-stacji-bazowej'],
  ['2024-04-19', 'Mamy rzadki gatunek rybołowa na stacji bazowej', 'mamy-rzadki-gatunek-rybolowa-na-stacji-bazowej'],
  ['2024-05-06', 'Puszczyki w Liszkowie', 'puszczyki-w-liszkowie'],
  ['2024-05-10', 'Nasze sokoły w Kwidzyniu mają młode', 'nasze-sokoly-w-kwidzyniu-maja-mlode'],
  ['2024-06-07', 'Nasze sokoły z Kwidzyna zaobrączkowane', 'nasze-sokoly-z-kwidzyna-zaobraczkowane'],
  ['2024-06-25', 'Młode rybołowy z Rościc zaobrączkowane', 'mlode-rybolowy-z-roscic-zaobraczkowane'],
  ['2025-03-21', 'Witamy ptaki w gniazdach na stacjach bazowych', 'witamy-ptaki-w-gniazdach-na-stacjach-bazowych'],
  ['2025-04-15', 'Najstarszy polski rybołów zamieszkał w naszym gnieździe', 'najstarszy-polski-rybolow-zamieszkal-w-naszym-gniezdzie'],
  ['2025-05-14', 'Udana adopcja pisklaka sokoła wędrownego', 'udana-adopcja-pisklaka-sokola-wedrownego'],
  ['2026-03-20', 'Zaglądajcie do gniazd bielika i rybołowa', 'zagladajcie-do-gniazd-bielika-i-rybolowa'],
  ['2026-05-26', 'Obrączki i szybko do gniazda', 'obraczki-i-szybko-do-gniazda'],
].map(([date, title, slug]) => ({ date, title, url: BLOG + slug + '/' }));

/** Fills the Info dialog body with the texts of the given language. */
export function renderInfo(container, lang) {
  const c = INFO[lang];
  const link = (href, text) => el('a', { href, target: '_blank', rel: 'noopener', textContent: text });
  const paragraph = p => el('p', {}, ...(Array.isArray(p) ? p : [p]).map(part => Array.isArray(part) ? link(part[1], part[0]) : part));
  container.replaceChildren(
    el('p', { textContent: c.intro }),
    el('ul', {}, ...c.timeline.map(([year, text]) => el('li', {}, el('span', { className: 'year', textContent: year }), ` ${text}`))),
    el('h3', { textContent: c.aboutTitle }),
    ...c.about.map(paragraph),
    el('h3', { textContent: c.sourcesTitle }),
    el('ul', {}, ...SOURCES.map(src => el('li', {},
      el('span', { className: 'src-date', textContent: src.date }), ' ', link(src.url, src.title)))),
  );
}
