# Kierunek soweb

Stan na 2027-01-01: jest logowanie, serwer MCP i jedna aplikacja, [clients](https://github.com/sowalang/soweb-examples/tree/main/clients). Reszta tego opisu to plan.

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

- `show(screen, person) -> Html` jest czysta, a `person` mówi, jakie przyciski pokazać. Działa na serwerze, a później też w przeglądarce.
- `change(screen, event) -> Screen` jest czysta. Działa w przeglądarce.
- `perform(action, db) -> …` ma uprawnienia, więc działa tylko na serwerze.

`Action` to zwykły typ z wariantami, który wymienia wszystko, co da się zmienić. Z jednej definicji mają powstać formularz, API i narzędzia dla modeli, z tymi samymi warunkami.

## AI proponuje, człowiek zatwierdza

Akcję można zapisać i pokazać przed wykonaniem. Aplikacja zamienia prośbę od AI na wartość, która oznacza tylko szukanie albo propozycję, a robi to czysta funkcja, czyli bez dostępu do bazy. Propozycja leży w bazie jako `Action`, a po zatwierdzeniu wykonuje ją ta sama funkcja `perform`, co formularz ze strony.

Nagłówki żądania sprawdza biblioteka, bo MCP każe porównać je z treścią, a treść i tak czyta ona. Dostaje je jako dane, więc ta część nie ma żadnych uprawnień.

Odrzucone:

- **AI wykonuje akcję od razu, a o zgodę pyta jej program:** wtedy o tym, czy człowiek coś zobaczy, decyduje ustawienie tego programu, a nie aplikacja.
- **Starsze MCP z `initialize` i sesją:** wersja 2026-07-28 nie ma sesji, więc każda prośba to zwykłe żądanie `POST` i serwer niczego nie pamięta. Claude Code 2.1.358 już jej używa.
- **Propozycja jako gotowy SQL albo opis słowami:** człowiek zatwierdzałby coś innego, niż program potem wykona.
- **Lista dozwolonych stron w `McpServer`:** Claude Code nie podaje `Origin`, a strony, która używa MCP prosto z przeglądarki, żadna aplikacja jeszcze nie ma. Dlatego każde żądanie z `Origin` jest odrzucane.
- **Nagłówki jako nowy parametr `read_mcp`:** MCP działa też bez HTTP, przez wejście i wyjście programu, a tam nagłówków nie ma.
- **Gotowa odpowiedź HTTP z biblioteki:** typ `Response` należy do aplikacji, a z jej `match` widać, jaki kod dostanie AI.

## Logowanie i role

Konto, sesja i klucz dla AI należą do biblioteki, bo w każdej aplikacji są takie same i łatwo w nich o błąd. Role należą do aplikacji: biblioteka zapisuje tylko tekst, a aplikacja czyta go jako własny typ. Nieznana rola w bazie to wtedy błąd danych, a nie czyjś dostęp.

Kto może coś zrobić, mówi typ parametru. `approve(id, by: Approver, db)` nie da się zawołać z osobą, której roli nikt nie sprawdził, a w bazie zostaje, kto zatwierdził i kiedy.

Każda osoba ma własny klucz dla AI. Dzięki temu propozycja mówi, w czyim imieniu powstała, a usunięcie konta odcina też jego AI. Klucz nie daje prawa do zatwierdzania, także wtedy, gdy ma je ta osoba.

Odrzucone:

- **Sesja zapisana w samym ciasteczku i podpisana:** wylogowanie, zmiana hasła i usunięcie konta nie działałyby od razu, a serwer potrzebowałby jeszcze jednego sekretu.
- **Jeden klucz dla AI na całą aplikację:** nie wiadomo, kto stoi za propozycją, a odebranie dostępu jednej osobie odcina wszystkie.
- **Klucz sesji użyty też jako klucz dla AI:** AI mogłoby wtedy zatwierdzać własne propozycje.
- **Role jako typ w bibliotece:** każda aplikacja ma inne.
- **Biblioteka sama losuje klucze:** biblioteki w Sowie nie dostają `Random`, więc token podaje aplikacja. W testach jest dzięki temu stały.
- **Limit prób dla adresu IP:** serwer Sowy go nie podaje.

## Odrzucone

- **Turbo, Stimulus i Svelte jako podstawa:** zachowanie strony jest wtedy w plikach, których `sowa check` i `sowa review` nie widzą. Zostają tylko dla starych widżetów.
- **Całość w WebAssembly:** HTML i JavaScript wystarczają, a program jest mniejszy. Mały ekran próbny w JavaScripcie ma po kompresji 8 KB, a najprostszy program w WASM 220 KB przed kompresją. WASM zostaje dla ciężkich obliczeń.
- **TypeScript jako język aplikacji:** jego typy znikają po kompilacji, więc dane z formularza i z bazy trzeba sprawdzać osobno. Przydaje się na styku z gotowymi bibliotekami.
- **Nazwa `sowa-web`:** w kodzie `sowa-web.show(x)` znaczyłoby „`sowa` minus `web.show(x)`”. `soweb` jest wszędzie takie samo: framework, repozytorium i przedrostek w kodzie. Samo `web` kłóciłoby się z parametrem `web: Server`.

## Następne kroki

1. Filtrowanie listy w przeglądarce bez pytania serwera.
2. Formularz i narzędzia dla AI z jednego typu. Dziś opisuje się je osobno.

Pierwszy zależy od zmian w samym języku. Ich lista jest w [rationale-2027.md](https://github.com/sowalang/sowa/blob/main/docs/rationale-2027.md) Sowy.
