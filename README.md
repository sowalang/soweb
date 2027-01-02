# soweb

Framework webowy w języku [Sowa](https://github.com/sowalang/sowa). Aplikację pisze w nim głównie agent, a człowiek zatwierdza krótką specyfikację z `src/`.

**Wersje 0.x są próbne.** Na razie są trzy części: formularz, który wypełnia człowiek albo AI, także [z plikami](#formularz-z-plikami), serwer MCP, przez który AI szuka danych i proponuje zmiany, oraz ekran, który zmienia się w przeglądarce bez wczytywania strony. Funkcje i typy mogą się zmienić w każdej wersji. Co ma być dalej i dlaczego tak, mówi [docs/design.md](docs/design.md).

```sh
sowa add https://github.com/sowalang/soweb
```

Cała działająca aplikacja jest w [soweb-examples/clients](https://github.com/sowalang/soweb-examples/tree/main/clients). Używa jeszcze soweb 0.2.0, czyli bez `Form`.

**soweb daje funkcje, a aplikacja decyduje.** Tabele, role, zasady haseł i teksty na stronach należą do aplikacji, a soweb ich nie narzuca. Dokładny podział jest w [docs/design.md](docs/design.md#soweb-daje-funkcje-a-aplikacja-decyduje).

## Gdzie co leży

W każdej aplikacji na soweb pliki nazywają się tak samo, więc od razu wiadomo, który otworzyć. Katalog to dział firmy, a rodzaj pliku stoi w jego nazwie. Dzięki temu wszystko o fakturze leży obok siebie:

```
src/
  routes.sowa                adresy
  billing/
    invoice.sowa             typy i zasady
    invoice_store.sowa       zapis i odczyt z bazy
    invoice_controller.sowa  co robi każdy adres
    invoice_view.sowa        HTML
  crm/
    client.sowa
    client_store.sowa
```

Nazwa w kodzie to ścieżka do pliku, więc zawsze widać, który otworzyć:

| W kodzie | Gdzie to jest |
| --- | --- |
| `billing.invoice_store.find(id, db)` | funkcja `find` w `src/billing/invoice_store.sowa` |
| `billing.Invoice` | typ `Invoice` w `src/billing/invoice.sowa`; typ, który nazywa się jak plik, go nie powtarza |
| `billing.invoice.NoInvoice` | inny typ z tego samego pliku |
| `find(id, db)` | funkcja z tego samego pliku albo z pliku wprost w `src/` |

| Plik | Co w nim jest | W Rails |
| --- | --- | --- |
| `invoice` | typy, warunki i obliczenia, bez uprawnień | `app/models/invoice.rb` |
| `invoice_store` | zapis i odczyt z bazy; funkcje mają `db: Tcp` | `app/models/invoice.rb` |
| `invoice_controller` | co robi każdy adres: z żądania robi odpowiedź | `app/controllers/invoices_controller.rb` |
| `invoice_actions` | co da się zmienić, tak samo dla człowieka i AI: [formularze](#formularz-dla-człowieka-i-ai) i ich odczyt | |
| `invoice_view` | HTML, bez uprawnień | `app/views/invoices/` |
| `invoice_pdf` | dokument PDF, bez uprawnień | |
| `invoice_form`, `invoice_form_view` | [ekran w przeglądarce](#ekran-w-przeglądarce): `change` i `show` | |
| `routes` | `handle` z listą wszystkich adresów, a gdy jest ich więcej, także [typ `Route`](docs/design.md#adresy) | `config/routes.rb` |
| `web` | `Request`, `Response` i wspólne strony błędów | `ApplicationController` |
| `store` | tabele i błędy bazy | `db/schema.rb` |
| `layout_view` | wspólna ramka strony | `app/views/layouts/` |
| `main`, `command` | start programu i polecenia z terminala | `bin/`, `lib/tasks/` |
| `impl/public/` | pliki dla przeglądarki | `public/` |

- **Nazwy są w liczbie pojedynczej,** także kontrolerów.
- **Funkcja kontrolera zaczyna się od metody HTTP:** `get_invoices`, `get_invoice`, `post_login`.
- **Funkcja nie powtarza nazwy pliku:** `billing.invoice_store.find`, a nie `billing.invoice_store.find_invoice`.
- **Kod w `impl/` i testy w `tests/` mają tę samą nazwę co plik w `src/`.**
- **Plik powstaje dopiero, gdy jest potrzebny.** Produkt bez własnych stron nie ma `product_view` ani `product_controller`.
- **Wprost w `src/` leży to, co wspólne:** `routes`, `web`, `store`, `layout_view`, `main`. Tych nazw używa się wszędzie bez przedrostka.
- **Duży dział może mieć podkatalog:** funkcja `total` z `src/billing/reports/sales.sowa` to `billing.reports.sales.total`.
- **Mała aplikacja nie potrzebuje działów.** Wtedy te same pliki leżą wprost w `src/`.

Te nazwy działają w Sowie nowszej niż 0.3.2 ([PR](https://github.com/sowalang/sowa/pull/185)).

Ten układ to umowa, której soweb nie sprawdza. Czy plik trzyma się swojej roli, widać w sygnaturach: funkcja z `_view` nie ma `db`, więc nie sięgnie do bazy. Cała aplikacja w tym układzie to [invoice_form](https://github.com/sowalang/soweb-examples/tree/main/invoice_form). Dlaczego tak, mówi [docs/design.md](docs/design.md#pliki-nazywają-się-tak-samo-w-każdej-aplikacji).

## Błędy w jednym miejscu

Faktury może nie być, a baza może nie działać. Kontroler tego nie obsługuje: `try` oddaje błąd dalej, a strony błędów robi jeden `match` w `routes`.

```
// impl/billing/invoice_controller.impl.sowa
fn get_invoice(id: String, db: Tcp) -> Response | billing.invoice.NoInvoice | StoreError
  invoice = try billing.invoice_store.find(id, db)
  return Ok(body: billing.invoice_view.invoice_page(invoice))

// impl/routes.impl.sowa
fn handle(req: Request, db: Tcp) -> Response
  match answer(req, db)
    Response r                => return r
    billing.invoice.NoInvoice => return NotFound(body: message_page("Nie ma takiej faktury"))
    StoreError                => return Unavailable(body: message_page("Baza danych nie działa. Spróbuj za chwilę."))

fn answer(req: Request, db: Tcp) -> Response | billing.invoice.NoInvoice | StoreError
  match req.method, split(req.path, "/")
    Get, ["", "invoices", id] => return billing.invoice_controller.get_invoice(id, db)
    _, _                      => return NotFound(body: message_page("Nie ma takiej strony"))
```

- **Nie da się zapomnieć o błędzie.** Gdy kontroler zacznie oddawać nowy, a `routes` go nie obsłuży, program się nie skompiluje.
- **Sygnatura mówi, co może się nie udać,** więc widać to w `src/` bez czytania kodu.
- **Błąd, po którym człowiek zostaje na stronie, obsługuje kontroler,** np. źle wypełniony formularz.

## Formularz dla człowieka i AI

Jeden opis daje pola na stronie, narzędzie dla AI i sprawdzanie tego, co przyszło:

```
fn client_form(cities: List<soweb.Option>) -> soweb.Form
  city = soweb.Choice(groups: [soweb.Group(label: "", options: cities)])
  return soweb.Form(name: "add_client", title: "Dodaj klienta", about: "Proponuje nowego klienta.", fields: [
    soweb.Field(name: "name", label: "Nazwa", hint: "Pełna nazwa firmy", kind: soweb.Line(max: 200), required: true),
    soweb.Field(name: "city", label: "Miasto", hint: "", kind: city, required: true),
    soweb.Field(name: "since", label: "Klient od", hint: "", kind: soweb.Day, required: false),
  ])
```

`label` czyta człowiek, a `hint` AI. Gdy `hint` jest pusty, AI dostaje `label`.

| `kind` | Na stronie | W typie aplikacji |
| --- | --- | --- |
| `Line(max)`, `Paragraphs(max)` | jedna linia albo większe pole na tekst | `String` |
| `Email` | adres e-mail | `String` |
| `Number(min)` | liczba całkowita | `Int` |
| `Amount(min)` | kwota: `1200,50`, `1 200,50` albo `1200.50` | `Money` |
| `Day` | data | `Date` |
| `YesNo` | jedno pole do zaznaczenia, np. zgoda | `Bool` |
| `Choice(groups)` | lista, z której wybiera się jedną opcję | `String` |
| `Choices(groups)` | kilka opcji do zaznaczenia | `List<String>` |
| `Attachment(endings, max_kb)` | [jeden plik](#formularz-z-plikami) | nie ma go w typie, jest w `upload.files` |
| `Id` | pole ukryte | `Int` |

**Na stronie** `form_fields` wstawia pola, a znacznik `<form>`, przycisk i adres pisze aplikacja:

```
html"
  <form method="post" action="/clients">
    {soweb.form_fields(client_form(cities), data, messages)}
    <button>Dodaj</button>
  </form>
  "
```

`data` to wartości początkowe: `""`, część adresu po `?`, formularz, który wrócił z błędem, albo JSON od AI.

**Odczyt** jest jeden dla człowieka i dla AI. Aplikacja ma własny typ z polami, a `read_form` oddaje JSON, który na pewno do niego pasuje:

```
type ClientFields
  name: String
  city: String
  since: Date | NoValue

match soweb.read_form(client_form(cities), req.body)
  soweb.WrongFields w => …                    // `w.problems` mówi, które pole i co jest źle
  String fields       => add(fields as ClientFields)
```

- **Puste pole** to w wyniku `null`, czyli `NoValue`. Spacje z początku i z końca znikają. Niezaznaczone `YesNo` to `false`, a `Choices` bez wyboru to `[]`.
- **Wymagane `YesNo` musi być zaznaczone,** jak zgoda w zgłoszeniu. Gdy „nie” też jest dobrą odpowiedzią, ustaw `required: false`.
- **Kwota `1,200` to błąd,** bo nie wiadomo, czy to tysiąc dwieście, czy jeden i dwie dziesiąte.
- **Pole, którego nie ma w formularzu, to błąd,** więc AI dowie się o literówce.
- **`Id` jest na stronie ukryte.** Pokaż obok, czego dotyczy, np. nazwę klienta, którego ktoś usuwa.
- **`name` formularza może stać w adresie,** np. `/actions/add_client`. Dozwolone są litery bez polskich znaków, cyfry, `_` i `-`.
- **Grupa bez opcji jest na liście wyszarzona.** W jej nazwie napisz dlaczego. AI jej nie widzi.
- **Dla CSS:** każde pole leży w `<div data-field='nazwa'>`, a komunikat ma klasę `error`.

**Teksty błędów** są gotowe po polsku i po angielsku w `problem_text`. Aplikacja podaje je do `form_fields` jako `Message`, a AI przez `tool_refusal`. Gdy któreś zdanie ma być inne, aplikacja pisze tylko to jedno:

```
fn text(wrong: soweb.FieldProblem) -> String
  match wrong.field, wrong.problem
    "consent", soweb.Missing => return "Bez tej zgody nie możemy przyjąć zgłoszenia."
    _, _                     => return soweb.problem_text(wrong.problem, soweb.Polish)
```

Gdy AI wypełni formularz, aplikacja zapisuje jego nazwę i dane. Propozycja to wtedy ten sam formularz, otwarty z tymi danymi: człowiek może je poprawić, zanim go wyśle.

## Formularz z plikami

Pole na plik to `Attachment` z końcówkami nazw i największą wielkością. Lista `[]` przepuszcza każdą końcówkę:

```
soweb.Field(name: "cv", label: "CV", hint: "", kind: soweb.Attachment(endings: [".pdf", ".docx"], max_kb: 900), required: true)
```

Przeglądarka wysyła taki formularz inaczej niż zwykły, więc `<form>` potrzebuje `enctype`. `read_upload` rozkłada treść na pola i pliki, a `read_form_with_files` sprawdza jedno i drugie:

```
html"
  <form method="post" action="/apply" enctype="multipart/form-data">
    {soweb.form_fields(apply_form(), data, messages)}
    <button>Aplikuj</button>
  </form>
  "

type Request
  method: Method
  path: String
  body: Bytes
  headers: Headers

type Headers
  content_type: String | NoField

match soweb.read_upload(req.body, req.headers.content_type)
  soweb.NotUpload     => return UnsupportedMediaType(body: message_page("To nie jest formularz z plikiem"))
  soweb.BrokenUpload  => return BadRequest(body: message_page("Plik nie doszedł w całości"))
  soweb.Upload upload =>
    match soweb.read_form_with_files(apply_form(), upload)
      soweb.WrongFields w => return BadRequest(body: apply_page(upload.data, w.problems))
      String fields       => return add(fields as ApplyFields, upload.files)
```

- **`body: Bytes` daje programowi treść bajt w bajt.** Ze zwykłym `body: String` serwer odrzuca plik, który nie jest tekstem. Zwykły formularz czyta się wtedy przez `to_text(req.body)`.
- **`upload.data` to pola bez plików,** a `upload.files` to lista plików. Każdy ma nazwę pola `field` oraz `file` z nazwą i treścią.
- **Końcówka nie mówi, co jest w środku.** Wpisuje ją nadawca, więc `cv.pdf` nie musi być dokumentem PDF.
- **Po błędzie plik trzeba wybrać jeszcze raz.** Przeglądarka nie pozwala wypełnić tego pola za człowieka.
- **AI nie dostaje pola na plik.** Gdy zaproponuje formularz, plik dodaje człowiek.
- **Kilka plików naraz** wybiera się w zwykłym `<input type="file" name="photos" multiple>`, którego nie ma w `Form`. Pola czyta wtedy `read_form(apply_form(), upload.data)`, a pliki sprawdza aplikacja.
- **Nazwę pliku podaje przeglądarka.** Można ją pokazać na stronie, ale nie zapisuj pod nią pliku, bo ktoś może wpisać `../`.
- **Całe żądanie może mieć do 1 MB.** Większe serwer odrzuca kodem 413.

`body: Bytes` i `UnsupportedMediaType` działają od Sowy 0.3.5.

## Adres w tej samej aplikacji

Po zalogowaniu człowiek wraca na stronę, o którą prosił. Jej adres przychodzi z przeglądarki, więc ktoś mógłby podstawić tam obcą stronę. `soweb.LocalPath` przyjmuje tylko adres w tej samej aplikacji:

```
type Response = Ok(body: Html) | Redirect(to: soweb.LocalPath, cookies: Cookies)

next = form.next as soweb.LocalPath or "/"
return Redirect(to: next, cookies: req.cookies with session: key)
```

Sam warunek `starts_with(value, "/")` nie wystarcza: `//inna.pl` i `/\inna.pl` też zaczynają się od `/`, a przeglądarka otworzy je jako inną stronę. Ten sam typ nadaje się do adresu, który trafia do `href`.

## Serwer MCP

Narzędzie to formularz i informacja, co robi:

```
fn ai_server() -> soweb.McpServer
  search = soweb.Field(name: "search", label: "Szukaj", hint: "Część nazwy", kind: soweb.Line(max: 100), required: false)
  find = soweb.Form(name: "find_clients", title: "Znajdź klientów", about: "Szuka klientów.", fields: [search])
  return soweb.McpServer(name: "clients", version: "1.0.0", instructions: "Zmiany zatwierdza człowiek.", tools: [
    soweb.Tool(form: find, effect: soweb.OnlyReads),
    soweb.Tool(form: client_form(cities()), effect: soweb.OnlyProposes),
  ])
```

W swoim `Request` podaje nagłówki, które każe sprawdzić MCP:

```
type Request
  method: Method
  path: String
  body: String
  headers: soweb.McpHeaders
```

a żądanie `POST /mcp` oddaje bibliotece. Na inne metody odpowiada `MethodNotAllowed(allow: [Post])`, czyli 405:

```
match soweb.read_mcp_post(req.body, req.headers, ai_server())
  soweb.McpReply r  => return Ok(body: r)
  soweb.ToolCall c  => return use_tool(c, db)
  soweb.FromWebPage => return Forbidden(body: "Ten adres jest dla programów AI, a nie dla stron.")
  soweb.McpError e  =>
    if soweb.unknown_method(e)
      return NotFound(body: e)
    return BadRequest(body: e)
```

- `McpReply`: biblioteka odpowiedziała sama, bo AI pytało o serwer albo o listę narzędzi.
- `ToolCall`: AI chce użyć narzędzia. Biblioteka sprawdziła tylko jego nazwę, a pola z `arguments` czyta aplikacja przez `read_form`. Odpowiada przez `tool_result`, `tool_refusal` albo `tool_failure`.
- `FromWebPage`: żądanie wysłała strona w przeglądarce. Serwer Sowy sam odrzuca strony spod innego adresu, a biblioteka także tę, która udaje, że jej adres to Twój komputer.
- `McpError`: prośba była spoza protokołu albo nagłówki mówią co innego niż treść.

Gdy aplikacja potrzebuje też innych nagłówków, ma własny typ `Headers` i przekazuje z niego cztery pola: `soweb.McpHeaders(origin: req.headers.origin, …)`. Sama treść bez HTTP, np. z wejścia programu, idzie przez `read_mcp`.

Potrzebna jest Sowa z [nagłówkami w `Request`](https://github.com/sowalang/sowa/blob/main/docs/design.md#nagłówki-i-ciasteczka).

## Ekran w przeglądarce

Lista może się filtrować po każdej literze, a zakładki przełączać od razu, bez czekania na serwer i bez pisania JavaScriptu. Aplikacja ma w `src/` dwie funkcje bez uprawnień:

```
// src/crm/client_list.sowa
type Answer = ClientList | AskServer

fn change(list: ClientList, query: String) -> Answer
```

```
// src/crm/client_list_view.sowa
fn show(list: crm.ClientList) -> Html
```

`change` dostaje ostatni ekran z serwera i pola formularza, zapisane tak jak w adresie, np. `q=kow`. Oddaje nowy ekran albo `AskServer`, gdy przeglądarka nie ma wszystkich danych. Wtedy to samo pytanie idzie do serwera.

Ekran wstawia na stronę jedna funkcja:

```
html"
  <!doctype html>
  <title>Klienci</title>
  {soweb.browser_screen("crm.client_list", to_json(list), crm.client_list_view.show(list), soweb.Scripts(app: "/app.js", soweb: "/soweb.js"))}
  "
```

Pierwszy parametr to nazwa pliku z `change`, taka jak w kodzie. Funkcji `show` skrypt szuka w pliku z końcówką `_view`. Takich ekranów aplikacja może mieć wiele, każdy w swoim dziale. Dla pliku wprost w `src/` nazwa to po prostu `client_list`.

`Scripts` to adresy dwóch plików, których potrzebuje przeglądarka: funkcji aplikacji i części soweb. Gdzie leżą i jak się nazywają, decyduje aplikacja. Najprościej trzymać je w katalogu `static` serwera. Jest wbudowany w program, więc pliki kopiuje się przed ostatnim budowaniem. W miejsce `0.0.0` wpisz wersję soweb z `sowa.toml`:

```sh
sowa build --target js --only crm.client_list.change,crm.client_list_view.show
cp .sowa/app.js impl/public/app.js
cp .sowa/libs/soweb-0.0.0/impl/browser/soweb.js impl/public/soweb.js
sowa build
```

Obie kopie wpisz do `.gitignore`, bo powstają przy budowaniu. Przy kilku ekranach wypisz po `--only` funkcje wszystkich. Dla ekranu wprost w `src/` wystarczy `change,show`.

- **Zdarzeniem jest zwykły formularz GET pod ten sam adres albo link z `?`,** np. `<a href="?tab=paid">`. Bez JavaScriptu działają tak samo, tylko wczytują stronę. Formularz POST zawsze idzie do serwera.
- **Ważne elementy mają `id`.** Po nim skrypt poznaje, że to ten sam element, także gdy zmienił miejsce.
- **Fokus** trafia na element z `autofocus`, gdy ten właśnie się pojawił.
- **Lista podpowiedzi** to pole z `role="combobox"` i `aria-controls`, a w liście elementy z `role="option"` i `id`. Strzałki, Enter i Escape działają wtedy same. Zakładki z `role="tab"` przełączają strzałki, a `data-next="id"` przy polu mówi, dokąd prowadzi Enter.
- **Dla CSS:** element z ekranem, czyli `[data-screen]`, ma `data-live`, gdy skrypt działa, i `aria-busy`, gdy czeka na serwer dłużej niż 0,15 s.

Potrzebna jest Sowa z [`--target js`](https://github.com/sowalang/sowa/blob/main/docs/browser.md#same-funkcje-jako-javascript).

Wszystko, co biblioteka udostępnia, stoi w [src/soweb.sowa](src/soweb.sowa). Kod jest w [impl/](impl/), a testy w [tests/](tests/). Biblioteka ma same czyste funkcje: nie czyta plików, nie łączy się z siecią ani z bazą. Wyjątkiem jest [impl/browser/soweb.js](impl/browser/soweb.js), czyli zwykły JavaScript: uprawnienia Sowy go nie ograniczają. Pyta tylko serwer, z którego przyszła strona.

## Ograniczenia formularza

- **Limity powtarzają się w dwóch miejscach:** w `Form` i w typie aplikacji. Gdy typ jest ostrzejszy, `as` przerwie program. Napisz test, który odczyta pełny formularz z najdłuższym tekstem.
- **Pola nie mogą zależeć od siebie,** np. lista miast od wybranego kraju.
- **Kwota nie ma waluty ani górnej granicy.** Walutę daj w osobnym polu, a granicę sprawdź w aplikacji.
- **Przeglądarka nie dopilnuje, żeby w `Choices` zaznaczyć choć jedną opcję.** Gdy pole jest wymagane, sprawdza to dopiero serwer w `read_form`.

## Ograniczenia ekranu w przeglądarce

- **Całe dane ekranu, tu `ClientList`, widać w źródle strony,** także pole, którego `show` nie pokazuje. Nie wkładaj tam niczego, czego ta osoba nie ma zobaczyć.
- **Biblioteka nie sprawdza, czy `change` daje to samo, co serwer.** Porównaj je testem w aplikacji.
- **Jeden ekran na stronie,** a `show` ma jeden parametr.
- **Literówki w nazwie ekranu Sowa nie znajdzie.** Strona działa wtedy jak bez JavaScriptu, a `soweb.js` pisze w konsoli przeglądarki, której funkcji brakuje.
- **`soweb.js` sprawdzony jest tylko w Chromium.** Testy w [tests/](tests/) go nie uruchamiają.
- **Po zmianie wersji soweb trzeba skopiować `soweb.js` jeszcze raz.** Sowa tego nie przypomni.

## Ograniczenia serwera MCP

- **Biblioteka nie pilnuje, czy aplikacja dotrzymuje słowa.** `OnlyProposes` to informacja dla AI. Czy narzędzie naprawdę tylko proponuje, widać w kodzie aplikacji.
- **Tylko MCP 2026-07-28.** Starsze programy, które zaczynają od `initialize`, dostaną błąd z numerem tej wersji. Z samego protokołu są tylko narzędzia, bez zasobów, promptów i powiadomień.
- **Kto pyta, sprawdza aplikacja,** np. po kluczu z nagłówka `authorization`, zanim zawoła `read_mcp_post`. Bez tego narzędzi może użyć każdy, kto zna adres.
- **Listę narzędzi AI może pamiętać 5 minut,** ale tylko dla tej samej osoby. Opcje w `Choice` mogą więc być chwilę nieaktualne, a `read_form` sprawdza je od nowa.
- **Strony w przeglądarce nie mają dostępu**, także te z pola `cors`. Aplikacja, która chce jakąś wpuścić, sama sprawdza `origin` i przekazuje `NoField`.

## Zmiany w bibliotece

```sh
sowa check
sowa test
sowa review --base main
```

Wynik tych poleceń wklej do opisu PR. Resztę opisu, czyli co ma przejrzeć człowiek, tłumaczy [Opis PR w Sowie](https://github.com/sowalang/sowa/blob/main/docs/pull-requests.md).

Wersja to tag `vX.Y.Z`. Wydanego tagu się nie przesuwa: programy mają w `sowa.toml` hash plików i odrzucą inną treść. Poprawka to zawsze nowa wersja.

## Licencja

[MIT](LICENSE)
