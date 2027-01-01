# soweb

Framework webowy w języku [Sowa](https://github.com/sowalang/sowa). Aplikację pisze w nim głównie agent, a człowiek zatwierdza krótką specyfikację z `src/`.

**Wersje 0.x są próbne.** Na razie są dwie części: logowanie i serwer MCP, przez który AI szuka danych i proponuje zmiany, a zatwierdza je zalogowana osoba. Używa jej jeden program, a funkcje i typy mogą się zmienić w każdej wersji. Co ma być dalej i dlaczego tak, mówi [docs/design.md](docs/design.md).

```sh
sowa add https://github.com/sowalang/soweb
```

Cała działająca aplikacja jest w [soweb-examples/clients](https://github.com/sowalang/soweb-examples/tree/main/clients).

## Logowanie

Biblioteka trzyma konta, sesje i klucze dla AI w PostgreSQL. Aplikacja tworzy tabele przy starcie, a potem woła kilka funkcji:

| Funkcja | Co robi |
|---|---|
| `create_user_tables(db)` | tworzy tabele, jeśli ich nie ma |
| `save_user(email, password, role, token, db)` | zakłada konto albo zmienia hasło i rolę |
| `delete_user(email, db)` | usuwa konto razem z sesjami i kluczem |
| `log_in(form, token, db)` | sprawdza hasło i zaczyna sesję na 30 dni |
| `session_user(key, db)` | mówi, kto wysłał żądanie z tym ciasteczkiem |
| `log_out(key, db)` | kończy sesję |
| `save_ai_key(id, token, db)` i `delete_ai_key(id, db)` | robi osobie klucz dla jej AI albo go usuwa |
| `ai_user(authorization, db)` | mówi, w czyim imieniu działa AI |

`token` to zawsze `random.token()`. Biblioteka nie ma dostępu do losowości, więc dostaje go od aplikacji.

```
match soweb.log_in(form, random.token(), db)
  soweb.Session s     => return Redirect(to: "/", cookies: (req.cookies with session: s.key))
  soweb.WrongLogin    => return BadRequest(body: show(LoginScreen("Zły adres albo hasło.")))
  soweb.TooManyLogins => return BadRequest(body: show(LoginScreen("Spróbuj ponownie za 15 minut.")))
  soweb.UserError     => return InternalServerError(body: show(BrokenScreen))
```

Rola to tekst, a znaczenie nadaje mu aplikacja. W `clients` typ `Approver` to osoba z rolą `Editor`, a funkcja, która zatwierdza zmiany, przyjmuje tylko `Approver`. Kompilator nie pozwoli więc zawołać jej bez sprawdzenia roli.

- **Hasło** ma co najmniej 15 znaków, czyli tyle, ile zaleca [NIST](https://pages.nist.gov/800-63-4/sp800-63b/authenticators), gdy jest jedynym zabezpieczeniem. W bazie jest tylko jego skrót scrypt.
- **Klucz sesji i klucz dla AI** też są w bazie tylko jako skróty. Klucz sesji nie działa jako klucz dla AI i odwrotnie.
- **Po 10 próbach w ciągu 15 minut** logowanie na dany adres jest zablokowane, także z dobrym hasłem.
- **Nieznany adres i złe hasło** dają tę samą odpowiedź po takim samym czasie.
- **W testach** konta podaje `soweb.fake_users`, więc PostgreSQL nie jest potrzebny.

Potrzebna jest Sowa, która ma `password_hash` i `password_matches`.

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

Wszystko, co biblioteka udostępnia, stoi w [src/soweb.sowa](src/soweb.sowa). Kod jest w [impl/](impl/), a testy w [tests/](tests/). Serwer MCP to same czyste funkcje. Logowanie łączy się z bazą, którą dostaje jako `db: Tcp`, przez bibliotekę [postgres](https://github.com/sowalang/postgres).

## Ograniczenia

- **Biblioteka nie pilnuje, czy aplikacja dotrzymuje słowa.** `OnlyProposes` to informacja dla AI. Czy narzędzie naprawdę tylko proponuje, widać w kodzie aplikacji.
- **Tylko MCP 2026-07-28.** Starsze programy, które zaczynają od `initialize`, dostaną błąd z numerem tej wersji. Z samego protokołu są tylko narzędzia, bez zasobów, promptów i powiadomień.
- **Biblioteka nie pilnuje, czy aplikacja pyta o osobę.** Kto wysłał żądanie do `/mcp`, mówi `ai_user`, a aplikacja musi go zawołać przed użyciem narzędzia.
- **Kto zna czyjś adres, może zablokować mu logowanie** na 15 minut, bo próby liczą się dla adresu e-mail. Adresu IP serwer Sowy nie podaje. Osób już zalogowanych to nie dotyczy.
- **Jedna osoba ma jeden klucz dla AI.** Nowy zastępuje poprzedni.
- **Nie ma drugiego składnika ani zmiany hasła przez e-mail.** Nowe hasło ustawia aplikacja przez `save_user`.
- **Agent z dostępem do przeglądarki albo terminala osoby może kliknąć za nią.** Klucz dla AI nie pozwala zatwierdzać, ale sesja w przeglądarce już tak.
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
