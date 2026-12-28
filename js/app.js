/* Starts the app: mounts the shell and connects routes to pages. */
(function () {
  const { h, router, shell, sidebar, topbar, pages } = Creadix;
  const main = document.getElementById("main");
  const workspace = document.getElementById("workspace");
  const scrim = document.getElementById("scrim");

  const READY = { overview: pages.overview, clients: pages.clients, contracts: pages.contracts, invoices: pages.invoices, projects: pages.projects, tasks: pages.tasks };
  const viewFor = (item) => item.status === "ready" ? READY[item.id]
    : { core: pages.modulePlan, planned: pages.comingSoon, reference: pages.designSystem }[item.status];

  const notIncluded = (item) => [Creadix.ui.pageHead({ title: item.label }), Creadix.helpers.emptyPanel({ title: "Not part of your view", text: `${Creadix.store.currentUser().name}'s role does not include this page.` })];

  function show({ item, recordId, tab }) {
    const view = Creadix.permissions.seePage(item.id) ? viewFor(item)(item, recordId, tab) : notIncluded(item);
    main.replaceChildren(h("div", { class: "page" }, view));
    sidebar.setCurrent(item.id);
    const heading = main.querySelector("h1").textContent;
    document.title = `${recordId ? heading : item.label} | Creadix Command Center`;
  }

  /* Repaint after a change, without moving the reader */
  Creadix.refresh = () => { show(router.current()); topbar.refresh(); };

  /* Repaint because of other people's changes: keeps the keyboard focus too */
  function repaintQuietly() {
    const active = document.activeElement;
    const find = active && main.contains(active) ? { tag: active.tagName, text: active.getAttribute("aria-label") || active.getAttribute("href") || active.textContent } : null;
    const top = window.scrollY;
    Creadix.refresh();
    window.scrollTo(0, top);
    if (!find) return;
    const same = [...main.querySelectorAll(find.tag)].find((node) => (node.getAttribute("aria-label") || node.getAttribute("href") || node.textContent) === find.text);
    if (same) same.focus({ preventScroll: true });
  }

  /* After switching person or resetting: the menu and header change too */
  Creadix.repaintShell = () => { sidebar.repaint(); topbar.mount(document.getElementById("topbar")); };

  function start() {
    sidebar.mount(document.getElementById("sidebar"));
    topbar.mount(document.getElementById("topbar"));

    let wasOpen = false;
    shell.onChange(({ drawerOpen }) => {
      scrim.hidden = !drawerOpen;
      workspace.inert = drawerOpen;
      document.querySelector(".topbar__menu").setAttribute("aria-expanded", String(drawerOpen));
      document.body.style.overflow = drawerOpen ? "hidden" : "";
      if (drawerOpen && !wasOpen) document.querySelector(".side-close").focus();
      if (!drawerOpen && wasOpen) document.querySelector(".topbar__menu").focus();
      wasOpen = drawerOpen;
    });
    scrim.addEventListener("click", () => shell.setDrawer(false));
    document.addEventListener("keydown", (event) => { if (event.key === "Escape") shell.setDrawer(false); });
    document.querySelector(".skip-link").addEventListener("click", (event) => { event.preventDefault(); main.focus(); });

    router.onChange((route, previous) => {
      shell.setDrawer(false);
      document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close()); // the browser Back button
      show(route);
      const onlyTab = route.recordId && route.item.id === previous.item.id && route.recordId === previous.recordId;
      if (onlyTab) return main.querySelector('.tabs [aria-current="page"]')?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
      main.querySelector("h1").focus({ preventScroll: true });
    });

    router.start();
    shell.start();
    show(router.current());
  }

  requestAnimationFrame(() => requestAnimationFrame(() => { document.documentElement.dataset.ready = ""; }));

  if (Creadix.config.mode === "shared") {
    let started = false;
    main.append(h("p", { class: "loading", role: "status" }, "Loading your dashboard…"));
    Creadix.connection.start({
      records: () => {
        Creadix.signIn.close();
        if (!started) { started = true; start(); return; }
        Creadix.repaintShell();
        repaintQuietly();
      },
      refused: (message) => Creadix.messageDialog({ title: "Not saved", text: message }),
      signedOut: (message) => Creadix.signIn.open(message)
    });
    return;
  }

  start();
  Creadix.entry.start((path) => {
    Object.values(pages).forEach((page) => page.resetFilters && page.resetFilters());
    Creadix.repaintShell();
    router.go(path);
    Creadix.refresh();
    window.scrollTo(0, 0);
    main.querySelector("h1").focus({ preventScroll: true });
  });
})();
