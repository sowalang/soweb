# Kierunek soweb

Stan na 2027-01-01: jest serwer MCP, ekran w przeglądarce (`browser_screen`) i jedna aplikacja, [clients](https://github.com/sowalang/soweb-examples/tree/main/clients). Reszta tego opisu to plan.

## Cel

Framework webowy, w którym aplikację pisze głównie agent, a człowiek zatwierdza to, co widać w `src/`. Docelowo ma unieść duży system.

## Decyzja

| Co | W czym |
|---|---|
| aplikacja: ekrany, akcje, warunki | Sowa |
| to, co dostaje przeglądarka | HTML z serwera, a później także JavaScript wygenerowany z Sowy |
| stały plik frameworka, który podmienia fragmenty strony | zwykły JavaScript, bez bundlera |
| gotowe biblioteki i stare widżety | JavaScript, TypeScript albo Svelte, z typami z Sowy |

Aplikacja składa się z trzech rodzajów funkcji, a sygnatura mówi, gdzie działają:

- `show(screen) -> Html` jest czysta. Działa na serwerze, a później też w przeglądarce.
- `change(screen, query) -> Answer` jest czysta. Działa w przeglądarce.
- `perform(action, db) -> …` ma uprawnienia, więc działa tylko na serwerze.

`Action` to zwykły typ z wariantami, który wymienia wszystko, co da się zmienić. Z jednej definicji mają powstać formularz, API i narzędzia dla modeli, z tymi samymi warunkami.

## soweb daje funkcje, a aplikacja decyduje

soweb to zestaw funkcji, z których aplikacja składa swój program. Nie narzuca tabel, ról ani zasad, bo każda aplikacja ma inne, a duży system ma je już od dawna.

| Należy do soweb | Należy do aplikacji |
|---|---|
| funkcje, które przydadzą się każdej aplikacji, np. czytanie prośby w protokole MCP | tabele, kolumny i zapytania SQL |
| to, co ustala standard, np. kody błędów MCP | role i to, co komu wolno |
| sprawdzenie danych, które aplikacja poda | liczby: długość hasła, czas sesji, limit prób |
| | teksty dla człowieka, adresy stron i odpowiedzi HTTP |

Przy nowej funkcji w soweb trzeba sprawdzić:

- **Dane dostaje w parametrach i zwraca wynik.** Nie czyta bazy i niczego w niej nie zapisuje, więc nie ma `Tcp`.
- **Nie ma w niej nazwy tabeli, roli ani limitu.** Gdy limit jest potrzebny, podaje go aplikacja.
- **Nie powtarza tego, co umie już Sowa**, np. `password_hash`, `password_matches` i `random.token()`.

Przykład to logowanie. Aplikacja ma własną tabelę osób, sama zapisuje sesję w bazie i sama mówi, kto może zatwierdzać. Hasło sprawdza przez `password_matches`, a klucz sesji robi przez `random.token()`.

## Pliki nazywają się tak samo w każdej aplikacji

Układ jest wzięty z Rails: kto zna jedną aplikację, znajdzie się w każdej, a agent nie wymyśla go od nowa. Listę plików ma [README](../README.md#gdzie-co-leży).

Katalog to dział, np. `billing/` albo `crm/`, a rodzaj pliku jest w jego nazwie: `billing/invoice_store`, a nie `stores/invoice`. W Sowie katalog w `src/` staje się częścią każdej nazwy w kodzie, a nazwa pliku nie. `billing.find_invoice` mówi więc czytającemu coś ważnego, a końcówka `_store` niczego nie wydłuża. Pliki jednej rzeczy stoją obok siebie.

soweb tego układu nie wymaga i nie sprawdza. Ważniejsza granica, czyli kto ma dostęp do bazy, i tak jest w sygnaturach.

Odrzucone:

- **Katalogi `models/`, `views/` i `controllers/` jak w Rails:** w kodzie byłoby wszędzie `models.Invoice` i `models.NoInvoice`, a do przeczytania jednej funkcji trzeba chodzić po trzech katalogach. Przy działach byłoby to jeszcze dłuższe: `billing.models.Invoice`.
- **Katalog na każdą rzecz, np. `src/invoice/`:** nazwa katalogu zajmuje nazwę zmiennej `invoice`, a duża aplikacja miałaby setki katalogów. W dziale zmienna jest wolna, ale zostaje długie `billing.invoice.find`.
- **Liczba mnoga w kontrolerach, jak `invoices_controller` w Rails:** trzeba pamiętać, która nazwa jest w której liczbie, a pliki faktury przestają stać obok siebie.
- **Sprawdzanie układu przez soweb:** biblioteka nie czyta plików, a mała aplikacja w jednym pliku też jest w porządku.

## Ekran: HTML i JavaScript

**Stan:** `show` i `change` działają w przeglądarce ([jak użyć](../README.md#ekran-w-przeglądarce)). Jeszcze nie ma: wysyłania JavaScriptu tylko dla ekranu z `change`, `show` z parametrem `person`, podmiany samych wstawionych wartości i ostrzeżenia w `sowa review`. Skrypt porównuje na razie nowy HTML ze starym.

Nikt nie pisze osobno HTML-a i JavaScriptu. Ekran to dane i czyste funkcje, a resztę robi kompilator:

```
fn show(screen: Screen, person: Person) -> Html      // bez uprawnień: serwer i przeglądarka
fn change(screen: Screen, query: String) -> Answer   // bez uprawnień: przeglądarka
fn perform(action: Action, db: Tcp) -> …             // ma bazę: tylko serwer
```

- **O miejscu decyduje sygnatura.** Nie ma oznaczeń w rodzaju „use client”. Funkcja z `db` nie może trafić do przeglądarki, bo przeglądarka nie ma czego jej podać.
- **Pierwsza odpowiedź to gotowy HTML.** Strona działa bez JavaScriptu, a linki i formularze są zwykłe.
- **JavaScript powstaje tylko dla ekranu, który ma `change`.** Pozostałe go nie dostają.
- **Zdarzeniem jest zwykły formularz albo link** ([niżej](#zdarzenie-to-formularz-albo-link)). W `html"…"` nie ma nowej składni.
- **Zmienia się tylko to, co trzeba.** Kompilator już dziś dzieli `html"…"` na stały tekst i wstawione wartości, więc wie, które miejsce strony podmienić. Nie trzeba porównywać całej strony z poprzednią.
- **AI składa ekran z danych.** Podaje wartość typu `Screen`, a nie HTML, więc nie wstawi własnego skryptu.
- **Gdy ekran ma `change`, całe `Screen` i `Person` trafiają do przeglądarki**, także pole, którego `show` nie pokazuje. Dlatego `sowa review` ma ostrzegać: „to pole zacznie trafiać do przeglądarki”.

### Zdarzenie to formularz albo link

```
type Answer = Screen | AskServer

fn change(screen: Screen, query: String) -> Answer
```

Gdy ktoś pisze w polu formularza, który prowadzi pod ten sam adres, albo klika link z `?`, przeglądarka woła `change`. `query` to ten sam tekst, który dostałby serwer, np. `q=kow`, i czyta się go tak samo: `query as SearchForm`.

- **`screen` to zawsze ekran, który przysłał serwer**, a nie wynik poprzedniego `change`. Przeglądarka nie ma więc własnego stanu, a skasowanie litery w wyszukiwarce przywraca wiersze.
- **`AskServer` znaczy „nie mam wszystkich danych”**, np. gdy serwer przysłał tylko pierwszych 100 klientów. Wtedy to samo pytanie idzie do serwera.
- **Wynik ma być taki sam, jak z serwera.** `change` tylko odpowiada szybciej, więc da się to sprawdzić testem.
- **Adres zmienia się razem z ekranem.** Działa przycisk „wstecz”, odświeżenie i link wysłany komuś innemu.
- **Skrótów klawiszowych i przeciągania to nie obejmuje.** Gdy będą potrzebne, można dołożyć zdarzenia w atrybucie.

### Kolejność prac

1. Płynne przejścia między stronami, w samym CSS. Wczytywanie strony, zanim ktoś kliknie, wymaga zmiany w Sowie (niżej).
2. ~~JavaScript z czystych funkcji, a na nim filtrowanie listy bez pytania serwera.~~ Zrobione: `sowa build --target js` i `browser_screen`.
3. Formularz, API i narzędzia dla AI z jednego typu `Action`.
4. Zmiany na żywo: serwer wysyła fragment strony, gdy dane zmieni ktoś inny.

### Co umieją przeglądarki

Od której wersji, stan na 2027-01-01:

| Co | Chrome | Safari | Firefox |
|---|---|---|---|
| [przejścia między stronami](https://github.com/mdn/browser-compat-data/blob/main/css/at-rules/view-transition.json) (`@view-transition`) | 126 | 18.2 | 162 |
| [przycisk, który otwiera okno bez JavaScriptu](https://github.com/mdn/browser-compat-data/blob/main/html/elements/button.json) (`commandfor`) | 135 | 26.2 | 144 |
| [wczytywanie przed kliknięciem](https://github.com/mdn/browser-compat-data/blob/main/html/elements/script.json) (`speculationrules`) | 109 | 27.3 | tylko wersja testowa |
| [podmiana fragmentu bez JavaScriptu](https://github.com/mdn/browser-compat-data/blob/main/html/elements/template.json) (`<template for>`) | 150 | nie | nie |

Przeglądarka, która czegoś nie umie, pokazuje zwykłą stronę.

### Otwarte pytania

- **Jak włączyć wczytywanie przed kliknięciem?** Reguły podaje się w znaczniku `<script>` albo w nagłówku odpowiedzi. `clients` zabrania `<script` na stronie i ma tak zostać, a własnych nagłówków program w Sowie nie ustawia. Mógłby je wysyłać sam serwer.
- **Skąd aplikacja ma brać `soweb.js`?** Dziś kopiuje go sama i może zostać ze starą wersją. Serwer Sowy mógłby podawać pliki biblioteki wprost, ale to zmiana w języku.
- **Jak wysyłać zmiany na żywo?** Serwer Sowy nie ma jeszcze połączeń, które zostają otwarte.

### Porównanie z LiveView i podobnymi

Tamte narzędzia działają już dziś, a soweb jest tu planem. Sam pomysł nie jest nowy: najbliżej jest Hologram.

| | Gdzie jest stan ekranu | Co robi kliknięcie | Skąd wiadomo, gdzie działa kod |
|---|---|---|---|
| [Phoenix LiveView](https://github.com/phoenixframework/phoenix_live_view) (Elixir) | na serwerze, osobny proces dla każdej otwartej strony | idzie do serwera stałym połączeniem | na serwerze, a JavaScript pisze się osobno |
| [Hologram](https://github.com/bartblast/hologram) (Elixir) | w przeglądarce | akcja działa w przeglądarce, a polecenie na serwerze | z rodzaju funkcji: `action` albo `command` |
| [Lustre](https://github.com/lustre-labs/lustre) (Gleam) | w przeglądarce albo na serwerze | zależy od wybranego trybu | wybiera się tryb komponentu |
| soweb | w przeglądarce | `change` działa w przeglądarce, a `perform` na serwerze | z uprawnień w sygnaturze |

Co ma wyróżniać soweb: uprawnienia i warunki w typach oraz człowiek, który zatwierdza to, co widać w `src/`.

Erlang, na którym stoją LiveView i Hologram, ma dziś dwie przewagi: używa wszystkich rdzeni, a długie liczenie nie wstrzymuje innych zapytań. Serwer Sowy działa na jednym rdzeniu. Pomiary i plan są w [rationale-2027.md](https://github.com/sowalang/sowa/blob/main/docs/rationale-2027.md#lekkie-procesy-z-elixira-i-serwer-który-czeka-2027-01-01) Sowy.

### Odrzucone przy ekranie

- **Stan każdej otwartej strony w pamięci serwera, jak w LiveView:** każde kliknięcie czeka wtedy na sieć, a po zerwaniu połączenia ginie to, czego nie ma w adresie, w formularzu ani w bazie.
- **Nazwa zdarzenia w atrybucie** (`<input name="text" sends="SearchTyped">`): nowy atrybut do nauczenia, a bez JavaScriptu i tak potrzebny jest formularz.
- **Funkcja w atrybucie, jak w Elmie i Reakcie** (`oninput="{text => SearchTyped(text: text)}"`): najtrudniej to przeczytać, a `Html` przestaje być zwykłym tekstem.
- **Skrypt soweb wpisany w treść strony:** nie trzeba by go kopiować, ale szedłby z każdą stroną od nowa, a JavaScript w tekście Sowy trudno czytać i poprawiać.
- **Opis samych atrybutów zamiast `browser_screen`:** każda aplikacja powtarzałaby `data-screen` i resztę znaczników, a literówka psułaby stronę bez żadnego komunikatu.
- **Stałe adresy skryptów** (`/app.js` i `/soweb.js`): aplikacja, która trzyma pliki gdzie indziej albo ma wersję w nazwie pliku, nie mogłaby użyć `browser_screen`. Adresy podaje więc aplikacja.
- **TypeScript jako wynik kompilacji:** typy sprawdziła już Sowa. Pliki `.d.ts` mają sens tylko dla starych widżetów.

## AI proponuje, człowiek zatwierdza

Akcję można zapisać i pokazać przed wykonaniem. Aplikacja zamienia prośbę od AI na wartość, która oznacza tylko szukanie albo propozycję, a robi to czysta funkcja, czyli bez dostępu do bazy. Propozycja leży w bazie jako `Action`, a po zatwierdzeniu wykonuje ją ta sama funkcja `perform`, co formularz ze strony.

Nagłówki żądania sprawdza biblioteka, bo MCP każe porównać je z treścią, a treść i tak czyta ona. Dostaje je jako dane, więc dalej nie ma żadnych uprawnień.

Odrzucone:

- **AI wykonuje akcję od razu, a o zgodę pyta jej program:** wtedy o tym, czy człowiek coś zobaczy, decyduje ustawienie tego programu, a nie aplikacja.
- **Starsze MCP z `initialize` i sesją:** wersja 2026-07-28 nie ma sesji, więc każda prośba to zwykłe żądanie `POST` i serwer niczego nie pamięta. Claude Code 2.1.358 już jej używa.
- **Propozycja jako gotowy SQL albo opis słowami:** człowiek zatwierdzałby coś innego, niż program potem wykona.
- **Lista dozwolonych stron w `McpServer`:** Claude Code nie podaje `Origin`, a strony, która używa MCP prosto z przeglądarki, żadna aplikacja jeszcze nie ma. Dlatego każde żądanie z `Origin` jest odrzucane.
- **Nagłówki jako nowy parametr `read_mcp`:** MCP działa też bez HTTP, przez wejście i wyjście programu, a tam nagłówków nie ma.
- **Gotowa odpowiedź HTTP z biblioteki:** typ `Response` należy do aplikacji, a z jej `match` widać, jaki kod dostanie AI.

## Odrzucone

- **Logowanie z gotowymi tabelami w soweb** ([soweb#2](https://github.com/sowalang/soweb/pull/2)): biblioteka tworzyła `soweb_users` i trzy inne tabele, a długość hasła, czas sesji i limit prób miała wpisane na stałe. Aplikacja, która ma już swoją tabelę osób, nie mogłaby tego użyć. Osobna biblioteka z takimi tabelami odpada z tego samego powodu.
- **Turbo, Stimulus i Svelte jako podstawa:** zachowanie strony jest wtedy w plikach, których `sowa check` i `sowa review` nie widzą. Zostają tylko dla starych widżetów.
- **Całość w WebAssembly:** HTML i JavaScript wystarczają, a program jest mniejszy. Mały ekran próbny w JavaScripcie ma po kompresji 8 KB, a najprostszy program w WASM 220 KB przed kompresją. WASM zostaje dla ciężkich obliczeń.
- **TypeScript jako język aplikacji:** jego typy znikają po kompilacji, więc dane z formularza i z bazy trzeba sprawdzać osobno. Przydaje się na styku z gotowymi bibliotekami.
- **Nazwa `sowa-web`:** w kodzie `sowa-web.show(x)` znaczyłoby „`sowa` minus `web.show(x)`”. `soweb` jest wszędzie takie samo: framework, repozytorium i przedrostek w kodzie. Samo `web` kłóciłoby się z parametrem `web: Server`.

## Następne kroki

1. Logowanie w `clients`, na jego własnych tabelach, żeby było wiadomo, kto zatwierdza. Do soweb trafi z niego tylko to, co [przyda się każdej aplikacji](#soweb-daje-funkcje-a-aplikacja-decyduje).
2. Formularz i narzędzia dla AI z jednego typu. Dziś opisuje się je osobno.
