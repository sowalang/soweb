// Część soweb, która działa w przeglądarce, na stronie z `soweb.browser_screen`. Formularz GET i link z `?`
// nie wczytują strony: nowy ekran liczą `change` i `show` z aplikacji (ten plik robi `sowa build --target js`),
// a gdy `change` odpowie AskServer, to samo pytanie idzie do serwera.
// Bez tego pliku wszystko też działa, tylko każda zmiana wczytuje stronę od nowa.
const SCREEN = "[data-screen]";
const root = document.querySelector(SCREEN);
const app = await import(root.dataset.app);
const change = find(root.dataset.name, "change");
const show = find(`${root.dataset.name}_view`, "show");
// Ostatni ekran z serwera. Własnego stanu przeglądarka nie ma: reszta jest w polach formularza.
let screen = JSON.parse(root.dataset.screen);
let asking;
// Adres po pisaniu zmienia się z opóźnieniem, bo Safari zgłasza błąd, gdy zmian jest dużo naraz.
let saving;
let typed;
root.dataset.live = "";

// Funkcja z pliku `crm.client_list` to w module `crm.client_list.change`, a z pliku wprost w src/ samo `change`.
function find(file, name) {
  const path = file.includes(".") ? `${file}.${name}` : name;
  const found = path.split(".").reduce((part, key) => part?.[key], app);
  if (!found) throw new Error(`soweb: no ${path} in ${root.dataset.app}, add it to: sowa build --target js --only`);
  return found;
}

async function go(query, { typing, push } = {}) {
  asking?.abort();
  const start = performance.now();
  const url = query ? `?${query}` : location.pathname;
  let html = local(query);
  const server = html === null;
  if (server) {
    asking = new AbortController();
    const { signal } = asking;
    const busy = setTimeout(() => root.setAttribute("aria-busy", "true"), 150);
    signal.addEventListener("abort", () => clearTimeout(busy));
    try {
      const answer = await fetch(url, { signal });
      if (!answer.ok) throw new Error(answer.statusText);
      const page = new DOMParser().parseFromString(await answer.text(), "text/html").querySelector(SCREEN);
      screen = JSON.parse(page.dataset.screen);
      html = page.innerHTML;
    } catch (e) {
      // Nowsze pytanie przerwało to. Przy prawdziwym błędzie pokaże go zwykłe wczytanie strony.
      if (!signal.aborted) location.assign(url);
      return;
    }
    // Następna litera mogła przyjść, gdy odpowiedź już była, ale jeszcze się czytała.
    if (signal.aborted) return;
    clearTimeout(busy);
    root.removeAttribute("aria-busy");
  } else {
    root.removeAttribute("aria-busy");
  }
  patch(html, typing);
  clearTimeout(saving);
  if (push) {
    if (typed) history.replaceState(null, "", typed);
    history.pushState(null, "", url);
  }
  typed = push === false ? url : null;
  if (typed) saving = setTimeout(() => history.replaceState(null, "", url), 300);
  root.dispatchEvent(new CustomEvent("soweb", { detail: { server, ms: performance.now() - start } }));
}

// Ekran policzony na miejscu albo null, gdy trzeba pytać serwer. Po błędzie programu też odpowiada serwer.
function local(query) {
  try {
    const next = change(screen, query);
    return next === "AskServer" ? null : show(next);
  } catch (e) {
    console.error(e);
    return null;
  }
}

// Tak samo zapisany tekst wysyła zwykły formularz: nowa linia to w nim \r\n.
const fields = (form, button) =>
  new URLSearchParams([...new FormData(form, button)].map(([name, value]) => [name, value.replace(/\r\n?|\n/g, "\r\n")])).toString();

// Czy formularz jest pytaniem o ten sam ekran. getAttribute, bo pole `name="action"` zasłania form.action.
function asks(form, button) {
  if (!form || !root.contains(form)) return false;
  const value = (name) => button?.getAttribute(`form${name}`) ?? form.getAttribute(name) ?? "";
  return !/^(post|dialog)$/i.test(value("method")) && !value("target") && samePage(new URL(value("action"), location.href));
}
const samePage = (url) => url.origin === location.origin && url.pathname === location.pathname;

document.addEventListener("input", (e) => {
  if (e.isComposing || !asks(e.target.form)) return;
  active = e.target.value && isCombo(e.target) ? 0 : -1;
  open(e.target, true);
  go(fields(e.target.form), { typing: e.target, push: false });
});
document.addEventListener("submit", (e) => {
  if (e.defaultPrevented || !asks(e.target, e.submitter)) return;
  e.preventDefault();
  active = -1;
  open(document.activeElement, false);
  go(fields(e.target, e.submitter), { push: true });
});
document.addEventListener("click", (e) => {
  const link = e.target.closest('a[href^="?"]');
  if (!link || !root.contains(link) || link.target || link.hasAttribute("download")) return;
  if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  go(link.search.slice(1), { push: true });
});
addEventListener("popstate", () => go(location.search.slice(1)));

// ---------- nowa treść strony ----------

const FIELDS = "input, textarea, option";
const isCheck = (x) => x.type === "radio" || x.type === "checkbox";
const initial = (x) => (x.localName === "option" ? x.defaultSelected : isCheck(x) ? x.defaultChecked : x.defaultValue);

// Zmienia tylko to, co jest inne, więc fokus, kursor i przewinięcie zostają.
function patch(html, typing) {
  const template = document.createElement("template");
  template.innerHTML = html;
  const focused = document.activeElement;
  const added = [];
  children(root, template.content, { typing, added });
  const lost = focused !== document.body && !focused.isConnected;
  const auto = (parent) => [...parent.querySelectorAll("[autofocus]")].find((x) => x.checkVisibility() && !x.disabled);
  const target = added.map(auto).find(Boolean) ?? (lost || !focused.checkVisibility() ? auto(root) : null);
  target?.focus();
  if (target?.value) target.select?.();
  mark();
}

function children(old, next, how) {
  const ids = new Set([...next.children].map((x) => x.id));
  for (const x of [...old.children]) if (x.id && !ids.has(x.id)) x.remove();
  let here = old.firstChild;
  for (const n of [...next.childNodes]) {
    const same = n.id ? [...old.children].find((x) => x.id === n.id) : here && !here.id && here.nodeName === n.nodeName && here;
    if (!same) {
      old.insertBefore(n, here);
      if (n.nodeType === 1) how.added.push(n);
      continue;
    }
    if (same === here) here = here.nextSibling;
    else old.insertBefore(same, here);
    if (same.nodeType !== 1) {
      if (same.data !== n.data) same.data = n.data;
    } else if (!same.isEqualNode(n) || same.matches(FIELDS) || same.querySelector(FIELDS)) {
      element(same, n, how);
    }
  }
  while (here) {
    const after = here.nextSibling;
    here.remove();
    here = after;
  }
}

function element(old, next, how) {
  const before = initial(old);
  const keep = (name) => name.startsWith("aria-") && old === document.activeElement && isCombo(old);
  for (const { name } of [...old.attributes]) if (!next.hasAttribute(name) && !keep(name)) old.removeAttribute(name);
  for (const { name, value } of next.attributes) if (old.getAttribute(name) !== value && !keep(name)) old.setAttribute(name, value);
  children(old, next, how);
  // Atrybut nie zmienia już pola, którego ktoś dotknął. Tekst w innym formularzu zostaje, dopóki ekran nie każe inaczej.
  if (!old.matches(FIELDS) || (!asks(old.form) && initial(old) === before)) return;
  if (old.localName === "option") old.selected = old.defaultSelected;
  else if (isCheck(old)) old.checked = old.defaultChecked;
  else if (old !== how.typing && old.value !== old.defaultValue) old.value = old.defaultValue;
}

// ---------- klawiatura: listy z podpowiedziami i zakładki ----------

let active = -1;
const isCombo = (x) => x?.role === "combobox";
const options = (combo) => [...document.getElementById(combo.getAttribute("aria-controls")).querySelectorAll("[role=option]")];
const isOpen = (combo) => combo.ariaExpanded === "true";

// Listę, która zasłania resztę strony, otwiera pisanie, kliknięcie albo strzałka.
function open(combo, yes) {
  if (isCombo(combo) && combo.ariaHasPopup) combo.ariaExpanded = String(yes);
}

function mark() {
  const combo = document.activeElement;
  if (!isCombo(combo)) return;
  const all = options(combo);
  active = Math.min(active, all.length - 1);
  all.forEach((x, i) => (x.ariaSelected = String(i === active)));
  if (active < 0) combo.removeAttribute("aria-activedescendant");
  else combo.setAttribute("aria-activedescendant", all[active].id);
  all[active]?.scrollIntoView({ block: "nearest" });
}

document.addEventListener("keydown", (e) => {
  const x = e.target;
  if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
  if (isCombo(x)) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) {
      e.preventDefault();
      const count = options(x).length;
      active = isOpen(x) && count ? (active < 0 && step < 0 ? count - 1 : (active + step + count) % count) : 0;
      open(x, true);
      mark();
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (isOpen(x)) options(x)[active]?.click();
    } else if (e.key === "Escape") {
      e.preventDefault();
      if (x.ariaHasPopup && isOpen(x)) open(x, false);
      else if (x.value) {
        x.value = "";
        x.dispatchEvent(new InputEvent("input", { bubbles: true }));
      }
    }
  } else if (x.role === "tab" && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
    const tabs = [...x.parentElement.querySelectorAll("[role=tab]")];
    const tab = tabs[(tabs.indexOf(x) + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length];
    tab.focus();
    tab.click();
  } else if (e.key === "Enter" && x.dataset.next) {
    e.preventDefault();
    document.getElementById(x.dataset.next)?.focus();
  }
});
// Kliknięcie podpowiedzi nie zabiera fokusu z pola.
document.addEventListener("pointerdown", (e) => {
  if (e.target.closest("[role=option]")) e.preventDefault();
  else open(e.target, true);
});
document.addEventListener("mousedown", (e) => {
  if (e.target.closest("[role=option]")) e.preventDefault();
});
document.addEventListener("focusout", (e) => {
  active = -1;
  open(e.target, false);
});

// Ktoś zdążył coś wpisać, zanim wczytał się ten plik.
const early = [...root.querySelectorAll("input, textarea")].find((x) => asks(x.form) && !isCheck(x) && x.value !== x.defaultValue);
if (early) queueMicrotask(() => early.dispatchEvent(new InputEvent("input", { bubbles: true })));
