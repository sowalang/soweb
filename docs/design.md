# Kierunek soweb

Stan na 2027-01-02: jest formularz dla człowieka i AI, serwer MCP, ekran w przeglądarce (`browser_screen`) i jedna aplikacja, [clients](https://github.com/sowalang/soweb-examples/tree/main/clients). Reszta tego opisu to plan.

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

`Action` to zwykły typ z wariantami, który wymienia wszystko, co da się zmienić. Każdy wariant ma jeden formularz (`soweb.Form`). Powstają z niego pola na stronie, narzędzie dla AI i sprawdzanie danych ([jak użyć](../README.md#formularz-dla-człowieka-i-ai)). Z formularza na `Action` zamienia go czysta funkcja aplikacji.

## soweb daje funkcje, a aplikacja decyduje

soweb to zestaw funkcji, z których aplikacja składa swój program. Nie narzuca tabel, ról ani zasad, bo każda aplikacja ma inne, a duży system ma je już od dawna.

| Należy do soweb | Należy do aplikacji |
|---|---|
| funkcje, które przydadzą się każdej aplikacji, np. czytanie prośby w protokole MCP | tabele, kolumny i zapytania SQL |
| to, co ustala standard, np. kody błędów MCP | role i to, co komu wolno |
| sprawdzenie danych, które aplikacja poda | liczby: długość hasła, czas sesji, limit prób |
| gotowe teksty błędów formularza, które aplikacja może zmienić | pozostałe teksty dla człowieka, adresy stron i odpowiedzi HTTP |

Przy nowej funkcji w soweb trzeba sprawdzić:

- **Dane dostaje w parametrach i zwraca wynik.** Nie czyta bazy i niczego w niej nie zapisuje, więc nie ma `Tcp`.
- **Nie ma w niej nazwy tabeli, roli ani limitu.** Gdy limit jest potrzebny, podaje go aplikacja.
- **Nie powtarza tego, co umie już Sowa**, np. `password_hash`, `password_matches` i `random.token()`.

Przykład to logowanie. Aplikacja ma własną tabelę osób, sama zapisuje sesję w bazie i sama mówi, kto może zatwierdzać. Hasło sprawdza przez `password_matches`, a klucz sesji robi przez `random.token()`.

## Pliki nazywają się tak samo w każdej aplikacji

Układ jest wzięty z Rails: kto zna jedną aplikację, znajdzie się w każdej, a agent nie wymyśla go od nowa. Listę plików ma [README](../README.md#gdzie-co-leży).

Katalog to dział, np. `billing/` albo `crm/`, a rodzaj pliku jest w jego nazwie: `billing/invoice_store`, a nie `stores/invoice`. W Sowie nazwa w kodzie to ścieżka do pliku. `billing.invoice_store.find` mówi więc od razu, że to zapytanie do bazy i gdzie ono jest. Pliki jednej rzeczy stoją obok siebie.

soweb tego układu nie wymaga i nie sprawdza. Ważniejsza granica, czyli kto ma dostęp do bazy, i tak jest w sygnaturach.

Odrzucone:

- **Katalogi `models/`, `views/` i `controllers/` jak w Rails:** w kodzie byłoby wszędzie `models.Invoice` i `models.invoice.NoInvoice`, a do przeczytania jednej funkcji trzeba chodzić po trzech katalogach. Przy działach byłoby to jeszcze dłuższe: `billing.models.Invoice`.
- **Katalog na każdą rzecz, np. `src/invoice/`:** nazwa katalogu zajmuje nazwę zmiennej `invoice`, a duża aplikacja miałaby setki katalogów. W dziale zmienna jest wolna, ale nazwy są jeszcze dłuższe: `billing.invoice.store.find`.
- **Liczba mnoga w kontrolerach, jak `invoices_controller` w Rails:** trzeba pamiętać, która nazwa jest w której liczbie, a pliki faktury przestają stać obok siebie.
- **Sprawdzanie układu przez soweb:** biblioteka nie czyta plików, a mała aplikacja w jednym pliku też jest w porządku.

## Adresy

Adresy to zwykły typ i dwie czyste funkcje w `routes.sowa`, obok `handle`. Z soweb jest tu tylko `LocalPath`, czyli adres w tej samej aplikacji:

```
type Route = Index | ShowClient(id: ClientId) | SendAction(name: soweb.FormName)

fn route(method: Method, path: String) -> Route | UnknownPath
  example route(Get, "/clients/12") == ShowClient(id: 12)

fn address(target: Route) -> soweb.LocalPath
  property route(Get, address(target)) == target || route(Post, address(target)) == target
```

- **Nowa trasa bez obsługi albo bez adresu to błąd kompilacji,** bo `match` musi objąć wszystkie warianty.
- **Link to `address(ShowClient(id: client.id))`,** więc nie da się w nim zrobić literówki ani pominąć numeru. `property` sprawdza, że każdy adres prowadzi tam, skąd powstał.
- **Strony dla zalogowanych mogą być osobnym typem,** np. `PersonRoute`. W `src/` widać wtedy, co jest otwarte dla każdego.
- **Warunek na tekst w adresie musi mieć `^` i `$`:** `matches(value, "^[a-z-]+$")`. Bez nich `matches` szuka wzorca także w środku tekstu.

Odrzucone:

- **Osobny plik tras z własnym językiem, jak `routes.rb`:** to druga składnia do nauczenia, a kompilator nie wie, czy każda trasa ma obsługę.
- **Skrót na siedem typowych tras, jak `resources :clients`:** w przeglądzie nie widać, które adresy naprawdę istnieją.
- **Osobna funkcja na każdy adres, jak `client_path`:** o nowej trasie bez takiej funkcji nikt by nie przypomniał.

- **`Request`, `Cookies` i `Response` z biblioteki:** każda aplikacja ma w nich co innego, np. własne ciasteczka i własne odpowiedzi. W `LocalPath` nie ma o czym decydować: reguła wynika z tego, jak przeglądarka czyta adres, a łatwo ją napisać z błędem.

Otwarte: adres wpisany w HTML ręcznie (`href="/client/12"`) nie jest sprawdzany.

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
3. ~~Formularz i narzędzie dla AI z jednego opisu.~~ Zrobione: `Form`, `form_fields` i `read_form`. Zwykłego API z tego samego opisu jeszcze nie ma.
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
- **Jedna para `change` i `show` w całej aplikacji, wprost w `src/`** (tak było do 0.4.2): ekran leżał poza swoim działem, a drugiego nie dało się dodać, bo taka nazwa może być tylko jedna. Ekran ma więc nazwę: `browser_screen("crm.client_list", …)`.
- **Szukanie ekranu bez nazwy,** np. pierwszego `change` w pliku: przy dwóch ekranach skrypt nie wiedziałby, który jest na stronie.
- **Stałe adresy skryptów** (`/app.js` i `/soweb.js`): aplikacja, która trzyma pliki gdzie indziej albo ma wersję w nazwie pliku, nie mogłaby użyć `browser_screen`. Adresy podaje więc aplikacja.
- **TypeScript jako wynik kompilacji:** typy sprawdziła już Sowa. Pliki `.d.ts` mają sens tylko dla starych widżetów.

## AI proponuje, człowiek zatwierdza

AI wypełnia ten sam formularz co człowiek, a wysyła go zawsze człowiek. Propozycja to nazwa formularza i jego dane, które czekają w bazie aplikacji. Strona propozycji to ten sam formularz, otwarty z tymi danymi.

- **Nie ma osobnego kodu zatwierdzania.** Dane sprawdza i zapisuje ta sama droga, co przy zwykłym formularzu, także drugi raz, przy wysłaniu. Gdy coś się w tym czasie zmieniło, człowiek widzi zwykły błąd formularza.
- **Człowiek może poprawić propozycję,** zanim ją wyśle, zamiast odrzucać ją i prosić AI jeszcze raz.
- **Prawa są prawami człowieka,** bo to on wysyła formularz.

Nagłówki żądania sprawdza biblioteka, bo MCP każe porównać je z treścią, a treść i tak czyta ona. Dostaje je jako dane, więc dalej nie ma żadnych uprawnień.

Odrzucone:

- **AI wykonuje akcję od razu, a o zgodę pyta jej program:** wtedy o tym, czy człowiek coś zobaczy, decyduje ustawienie tego programu, a nie aplikacja.
- **Starsze MCP z `initialize` i sesją:** wersja 2026-07-28 nie ma sesji, więc każda prośba to zwykłe żądanie `POST` i serwer niczego nie pamięta. Claude Code 2.1.358 już jej używa.
- **Propozycja jako `Action` z osobnym przyciskiem „Zatwierdź”:** tak robi dziś `clients`. Potrzebna jest druga strona z podglądem i osobna obsługa danych, które się zestarzały, a człowiek nie może niczego poprawić.
- **Propozycja jako gotowy SQL albo opis słowami:** człowiek zatwierdzałby coś innego, niż program potem wykona.
- **Lista dozwolonych stron w `McpServer`:** Claude Code nie podaje `Origin`, a strony, która używa MCP prosto z przeglądarki, żadna aplikacja jeszcze nie ma. Dlatego każde żądanie z `Origin` jest odrzucane.
- **Nagłówki jako nowy parametr `read_mcp`:** MCP działa też bez HTTP, przez wejście i wyjście programu, a tam nagłówków nie ma.
- **Gotowa odpowiedź HTTP z biblioteki:** typ `Response` należy do aplikacji, a z jej `match` widać, jaki kod dostanie AI.

## Formularz

`Form` to zwykłe dane, a nie typ Sowy, bo lista do wyboru zależy od osoby i od bazy.

Jedna nazwa łączy formularz, adres i narzędzie AI: `add_client` to `Form.name`, `/actions/add_client` i narzędzie w MCP. Dlatego `FormName` przyjmuje tylko znaki, które mogą stać w adresie.

**Teksty błędów są w soweb, po polsku i po angielsku** (`problem_text`). Najpierw pisała je każda aplikacja, ale wychodziły z tego wszędzie te same zdania. `read_form` dalej mówi tylko, które pole i co jest źle, więc aplikacja może dać własny tekst, np. dla jednego pola. Trzeci język dopiszemy, gdy będzie potrzebny.

Odrzucone:

- **Cały `<form>` z biblioteki:** adres, przycisk i „Anuluj” są w każdej aplikacji inne, więc funkcja miałaby parametr na każdą z tych rzeczy.
- **`<input type="number">` dla kwot:** część przeglądarek nie przyjmuje przecinka, a kółko myszy zmienia wpisaną kwotę. Jest zwykłe pole z klawiaturą liczbową w telefonie.
- **`1,200` jako kwota:** po polsku to 1,20, a po angielsku 1200. Lepiej zapytać człowieka niż zgadnąć.
- **Niezaznaczona wymagana zgoda jako osobny błąd:** to zwykłe `Missing`, a zdanie o zgodzie pisze aplikacja.
- **Wynik `read_form` jako mapa pól:** aplikacja czytałaby każde pole osobno i osobno zamieniała tekst na datę. JSON czyta jedno `as`, od razu do jej typu.
- **Osobne typy pól dla AI** (dawne `TextField` i `IntField`): to samo pole było opisane dwa razy, a o zmianie w jednym miejscu łatwo zapomnieć w drugim.
- **Opcje jako `oneOf` z nazwą każdej z nich w schemacie narzędzia:** `enum` rozumie każdy program AI, a nazwy stoją w opisie pola.

Otwarte: **opis pól z typu Sowy.** Długość tekstu i to, czy pole jest obowiązkowe, zna już typ, np. `String(len(value) <= 200)`, a dziś trzeba je powtórzyć w `Form`. Mógłby je podać kompilator, ale to zmiana w języku.

## Pliki z formularza

Serwer Sowy oddaje programowi treść jako bajty, a na pola i pliki rozkłada ją `read_upload` w soweb. Zna tylko format `multipart/form-data`, więc nie decyduje, jakie pliki wolno przysłać ani gdzie je zapisać.

- **Pola bez plików to JSON dla `read_form`**, więc formularz z plikiem sprawdza się tak samo jak każdy inny.
- **Zepsuta treść to jeden błąd `BrokenUpload`.** Przeglądarka takiej nie wysyła, więc człowiek nie ma czego poprawić, a aplikacji wystarczy kod 400.
- **Rodzaju pliku z nagłówka soweb nie podaje.** Wpisuje go nadawca, więc aplikacja mogłaby mu niesłusznie zaufać.

Odrzucone:

- **Gotowe `req.files` w serwerze Sowy:** format formularza byłby wtedy częścią języka, a każda jego zmiana wymagałaby nowego kompilatora.
- **Pole na plik w narzędziu dla AI:** AI musiałoby przepisać cały plik do wywołania. Dodaje go człowiek, gdy zatwierdza propozycję.
- **Sprawdzanie rodzaju pliku po treści:** soweb musiałby znać każdy format, a i tak nie powiedziałby, czy plik jest bezpieczny. Sprawdza tylko końcówkę i wielkość.
- **Kilka plików w jednym `Attachment`:** doszłyby limity na liczbę i na sumę, a na razie nikt tego nie potrzebuje. Działa to przez własny `<input multiple>`.
- **Plik jako pole w `as`:** zwykły formularz i JSON nie mają plików, więc ten sam typ raz by pasował, a raz nie.

Otwarte: **pliki większe niż 1 MB.** Tyle przyjmuje dziś serwer Sowy w całym żądaniu.

## Odrzucone

- **Logowanie z gotowymi tabelami w soweb** ([soweb#2](https://github.com/sowalang/soweb/pull/2)): biblioteka tworzyła `soweb_users` i trzy inne tabele, a długość hasła, czas sesji i limit prób miała wpisane na stałe. Aplikacja, która ma już swoją tabelę osób, nie mogłaby tego użyć. Osobna biblioteka z takimi tabelami odpada z tego samego powodu.
- **Turbo, Stimulus i Svelte jako podstawa:** zachowanie strony jest wtedy w plikach, których `sowa check` i `sowa review` nie widzą. Zostają tylko dla starych widżetów.
- **Całość w WebAssembly:** HTML i JavaScript wystarczają, a program jest mniejszy. Mały ekran próbny w JavaScripcie ma po kompresji 8 KB, a najprostszy program w WASM 220 KB przed kompresją. WASM zostaje dla ciężkich obliczeń.
- **TypeScript jako język aplikacji:** jego typy znikają po kompilacji, więc dane z formularza i z bazy trzeba sprawdzać osobno. Przydaje się na styku z gotowymi bibliotekami.
- **Nazwa `sowa-web`:** w kodzie `sowa-web.show(x)` znaczyłoby „`sowa` minus `web.show(x)`”. `soweb` jest wszędzie takie samo: framework, repozytorium i przedrostek w kodzie. Samo `web` kłóciłoby się z parametrem `web: Server`.

## Następne kroki

1. Logowanie w `clients`, na jego własnych tabelach, żeby było wiadomo, kto zatwierdza. Do soweb trafi z niego tylko to, co [przyda się każdej aplikacji](#soweb-daje-funkcje-a-aplikacja-decyduje).
2. `clients` na `Form`. Dziś ma osobno formularz, narzędzia i stronę zatwierdzania.
3. Zapytania SQL sprawdzane z tabelami przy `sowa check`. Dziś o literówce w kolumnie program dowiaduje się dopiero od bazy.
