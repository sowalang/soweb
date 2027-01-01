# soweb

Framework webowy w języku [Sowa](https://github.com/sowalang/sowa). Aplikację pisze w nim głównie agent, a człowiek zatwierdza krótką specyfikację z `src/`.

**Wersje 0.x są próbne.** Na razie jest tylko pierwsza część: serwer MCP, przez który AI szuka danych i proponuje zmiany, a zatwierdza je człowiek. Używa jej jeden program, a funkcje i typy mogą się zmienić w każdej wersji. Co ma być dalej i dlaczego tak, mówi [docs/design.md](docs/design.md).

```sh
sowa add https://github.com/sowalang/soweb
```

Cała działająca aplikacja jest w [soweb-examples/clients](https://github.com/sowalang/soweb-examples/tree/main/clients).

**soweb daje funkcje, a aplikacja decyduje.** Tabele, role, zasady haseł i teksty na stronach należą do aplikacji, a soweb ich nie narzuca. Dokładny podział jest w [docs/design.md](docs/design.md#soweb-daje-funkcje-a-aplikacja-decyduje).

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

Wszystko, co biblioteka udostępnia, stoi w [src/soweb.sowa](src/soweb.sowa). Kod jest w [impl/](impl/), a testy w [tests/](tests/). Biblioteka ma same czyste funkcje: nie czyta plików, nie łączy się z siecią ani z bazą.

## Ograniczenia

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
