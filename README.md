# soweb

Framework webowy w języku [Sowa](https://github.com/sowalang/sowa). Aplikację pisze w nim głównie agent, a człowiek zatwierdza krótką specyfikację z `src/`.

**Wersje 0.x są próbne.** Na razie są dwie części: serwer MCP, przez który AI szuka danych i proponuje zmiany, a zatwierdza je człowiek, oraz ekran, który zmienia się w przeglądarce bez wczytywania strony. Funkcje i typy mogą się zmienić w każdej wersji. Co ma być dalej i dlaczego tak, mówi [docs/design.md](docs/design.md).

```sh
sowa add https://github.com/sowalang/soweb
```

Cała działająca aplikacja jest w [soweb-examples/clients](https://github.com/sowalang/soweb-examples/tree/main/clients).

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
| `invoice_view` | HTML, bez uprawnień | `app/views/invoices/` |
| `invoice_pdf` | dokument PDF, bez uprawnień | |
| `invoice_form`, `invoice_form_view` | [ekran w przeglądarce](#ekran-w-przeglądarce): `change` i `show` | |
| `routes` | `handle` z listą wszystkich adresów | `config/routes.rb` |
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
- **Ekran w przeglądarce też leży wprost w `src/`,** bo `soweb.js` szuka `change` i `show` bez nazwy działu.
- **Duży dział może mieć podkatalog:** funkcja `total` z `src/billing/reports/sales.sowa` to `billing.reports.sales.total`.
- **Mała aplikacja nie potrzebuje działów.** Wtedy te same pliki leżą wprost w `src/`.

Te nazwy działają w Sowie nowszej niż 0.3.2 ([PR](https://github.com/sowalang/sowa/pull/185)).

Ten układ to umowa, której soweb nie sprawdza. Czy plik trzyma się swojej roli, widać w sygnaturach: funkcja z `_view` nie ma `db`, więc nie sięgnie do bazy. Cała aplikacja w tym układzie to [invoice_form](https://github.com/sowalang/soweb-examples/tree/main/invoice_form). Dlaczego tak, mówi [docs/design.md](docs/design.md#pliki-nazywają-się-tak-samo-w-każdej-aplikacji).

## Serwer MCP

Aplikacja opisuje swoje narzędzia zwykłymi danymi:

```
fn ai_server() -> soweb.McpServer
  search = soweb.TextField(name: "search", description: "Część nazwy")
  id = soweb.IntField(name: "id", description: "Numer z find_clients", min: 1)
  return soweb.McpServer(name: "clients", version: "1.0.0", instructions: "Zmiany zatwierdza człowiek.", tools: [
    soweb.Tool(name: "find_clients", description: "Szuka klientów.", fields: [search], effect: soweb.OnlyReads),
    soweb.Tool(name: "delete_client", description: "Proponuje usunięcie klienta.", fields: [id], effect: soweb.OnlyProposes),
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
- `ToolCall`: AI chce użyć narzędzia. Biblioteka sprawdziła tylko jego nazwę, a pola z `arguments` czyta i sprawdza aplikacja. Odpowiada przez `tool_result`, `tool_refusal` albo `tool_failure`.
- `FromWebPage`: żądanie wysłała strona w przeglądarce. Serwer Sowy sam odrzuca strony spod innego adresu, a biblioteka także tę, która udaje, że jej adres to Twój komputer.
- `McpError`: prośba była spoza protokołu albo nagłówki mówią co innego niż treść.

Gdy aplikacja potrzebuje też innych nagłówków, ma własny typ `Headers` i przekazuje z niego cztery pola: `soweb.McpHeaders(origin: req.headers.origin, …)`. Sama treść bez HTTP, np. z wejścia programu, idzie przez `read_mcp`.

Potrzebna jest Sowa z [nagłówkami w `Request`](https://github.com/sowalang/sowa/blob/main/docs/design.md#nagłówki-i-ciasteczka).

## Ekran w przeglądarce

Lista może się filtrować po każdej literze, a zakładki przełączać od razu, bez czekania na serwer i bez pisania JavaScriptu. Aplikacja ma w `src/` dwie funkcje bez uprawnień:

```
type Answer = Screen | AskServer

fn show(screen: Screen) -> Html
fn change(screen: Screen, query: String) -> Answer
```

`change` dostaje ostatni ekran z serwera i pola formularza, zapisane tak jak w adresie, np. `q=kow`. Oddaje nowy ekran albo `AskServer`, gdy przeglądarka nie ma wszystkich danych. Wtedy to samo pytanie idzie do serwera.

Ekran wstawia na stronę jedna funkcja:

```
html"
  <!doctype html>
  <title>Klienci</title>
  {soweb.browser_screen(to_json(screen), show(screen), soweb.Scripts(app: "/app.js", soweb: "/soweb.js"))}
  "
```

`Scripts` to adresy dwóch plików, których potrzebuje przeglądarka: funkcji aplikacji i części soweb. Gdzie leżą i jak się nazywają, decyduje aplikacja. Najprościej trzymać je w katalogu `static` serwera. Jest wbudowany w program, więc pliki kopiuje się przed ostatnim budowaniem. W miejsce `0.0.0` wpisz wersję soweb z `sowa.toml`:

```sh
sowa build --target js --only change,show
cp .sowa/app.js impl/public/app.js
cp .sowa/libs/soweb-0.0.0/impl/browser/soweb.js impl/public/soweb.js
sowa build
```

Obie kopie wpisz do `.gitignore`, bo powstają przy budowaniu.

- **Zdarzeniem jest zwykły formularz GET pod ten sam adres albo link z `?`,** np. `<a href="?tab=paid">`. Bez JavaScriptu działają tak samo, tylko wczytują stronę. Formularz POST zawsze idzie do serwera.
- **Ważne elementy mają `id`.** Po nim skrypt poznaje, że to ten sam element, także gdy zmienił miejsce.
- **Fokus** trafia na element z `autofocus`, gdy ten właśnie się pojawił.
- **Lista podpowiedzi** to pole z `role="combobox"` i `aria-controls`, a w liście elementy z `role="option"` i `id`. Strzałki, Enter i Escape działają wtedy same. Zakładki z `role="tab"` przełączają strzałki, a `data-next="id"` przy polu mówi, dokąd prowadzi Enter.
- **Dla CSS:** element z ekranem, czyli `[data-screen]`, ma `data-live`, gdy skrypt działa, i `aria-busy`, gdy czeka na serwer dłużej niż 0,15 s.

Potrzebna jest Sowa z [`--target js`](https://github.com/sowalang/sowa/blob/main/docs/browser.md#same-funkcje-jako-javascript).

Wszystko, co biblioteka udostępnia, stoi w [src/soweb.sowa](src/soweb.sowa). Kod jest w [impl/](impl/), a testy w [tests/](tests/). Biblioteka ma same czyste funkcje: nie czyta plików, nie łączy się z siecią ani z bazą. Wyjątkiem jest [impl/browser/soweb.js](impl/browser/soweb.js), czyli zwykły JavaScript: uprawnienia Sowy go nie ograniczają. Pyta tylko serwer, z którego przyszła strona.

## Ograniczenia ekranu w przeglądarce

- **Całe `Screen` widać w źródle strony,** także pole, którego `show` nie pokazuje. Nie wkładaj tam niczego, czego ta osoba nie ma zobaczyć.
- **Biblioteka nie sprawdza, czy `change` daje to samo, co serwer.** Porównaj je testem w aplikacji.
- **Jeden ekran na stronie,** a `show` ma jeden parametr.
- **`soweb.js` sprawdzony jest tylko w Chromium.** Testy w [tests/](tests/) go nie uruchamiają.
- **Po zmianie wersji soweb trzeba skopiować `soweb.js` jeszcze raz.** Sowa tego nie przypomni.

## Ograniczenia serwera MCP

- **Biblioteka nie pilnuje, czy aplikacja dotrzymuje słowa.** `OnlyProposes` to informacja dla AI. Czy narzędzie naprawdę tylko proponuje, widać w kodzie aplikacji.
- **Tylko MCP 2026-07-28.** Starsze programy, które zaczynają od `initialize`, dostaną błąd z numerem tej wersji. Z samego protokołu są tylko narzędzia, bez zasobów, promptów i powiadomień.
- **Serwer tylko na własnym komputerze.** Nie ma jeszcze logowania, więc pod publicznym adresem narzędzi mógłby użyć każdy.
- **Strony w przeglądarce nie mają dostępu**, także te z pola `cors`. Aplikacja, która chce jakąś wpuścić, sama sprawdza `origin` i przekazuje `NoField`.
- **Wszystkie pola narzędzia są wymagane**, a typy pól to tekst i liczba całkowita.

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
