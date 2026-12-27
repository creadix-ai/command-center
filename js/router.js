/* Hash router. #/clients opens a module, #/clients/CLI-005/contracts a record
   and one of its tabs. Works on GitHub Pages without server rules. */
Creadix.router = (function () {
  const DEFAULT_ID = "overview";
  const listeners = [];

  const items = () => Creadix.data.navigation.flatMap((group) => group.items);
  const find = (id) => items().find((item) => item.id === id) || null;
  const href = (path) => "#/" + path;

  /* The route is kept here as well as in the address, because some previews
     do not allow the address to change. */
  let address = location.hash;

  function current() {
    const [id, recordId = null, tab = null] = address.replace(/^#\/?/, "").split("/");
    const item = find(id);
    return item ? { item, recordId, tab } : { item: find(DEFAULT_ID), recordId: null, tab: null };
  }

  const key = (route) => [route.item.id, route.recordId, route.tab].join("/");
  function onChange(listener) { listeners.push(listener); }

  function open(next) {
    const previous = current();
    address = next;
    const route = current();
    if (key(route) !== key(previous)) listeners.forEach((listener) => listener(route, previous));
  }

  function go(path) {
    const next = href(path);
    try { history.pushState(null, "", next); } catch (error) { /* address stays the same */ }
    open(next);
  }

  function start() {
    const follow = () => { if (!location.hash || location.hash.startsWith("#/")) open(location.hash); };
    window.addEventListener("popstate", follow);
    window.addEventListener("hashchange", follow);
    // Links inside the app. Clicks that open a new tab are left to the browser.
    document.addEventListener("click", (event) => {
      const link = event.target.closest('a[href^="#/"]');
      if (!link || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      go(link.getAttribute("href").slice(2));
    });
  }

  return { items, href, current, go, onChange, start };
})();
