Creadix.topbar = (function () {
  const { h, icon, ui, router, shell } = Creadix;
  let repaintNotifications = () => {};
  const shared = () => Creadix.config.mode === "shared";

  /* Shared version: whether changes have reached the database */
  const STATUS = { saved: "Saved", saving: "Saving…", offline: "Offline", unsaved: "Not saved. Try again" };
  function saveStatus() {
    const { connection } = Creadix;
    const node = h("div", { class: "save-status", role: "status" });
    const paint = (status) => {
      node.dataset.status = status;
      node.replaceChildren(status === "unsaved" ? ui.button({ label: STATUS.unsaved, onClick: () => connection.retry() }) : h("span", null, STATUS[status]));
    };
    paint(connection.status());
    paintStatus = paint;
    return node;
  }
  let paintStatus = null;
  let listening = false;

  function notifications() {
    const { notifications: center, utils } = Creadix;
    const trigger = ui.iconButton({ label: "Notifications", iconName: "bell" });
    const content = h("div", { class: "note-panel" });

    function paint() {
      const unread = center.unread();
      const label = unread ? `Notifications, ${unread} unread` : "Notifications";
      trigger.setAttribute("aria-label", label);
      trigger.title = label;
      trigger.replaceChildren(icon("bell"), ...(unread ? [h("span", { class: "count", "aria-hidden": "true" }, String(unread))] : []));
      content.replaceChildren(
        h("div", { class: "note-panel__head" }, h("h3", null, "Notifications"),
          unread > 0 && ui.button({ label: "Mark all as read", variant: "quiet", onClick: () => { center.markAllRead(); paint(); } }) || ""),
        center.list().length === 0 && h("p", { class: "note__none" }, "Nothing new. Assignments, mentions, deadlines and blockers appear here.") || "",
        h("ul", null, center.list().map((note) =>
          h("li", { class: "note" + (note.read ? "" : " note--unread") },
            h("p", { class: "note__top" }, h("span", null, note.category + (note.read ? "" : ", unread")), h("time", { datetime: note.createdAt.toISOString() }, utils.formatDateTime(note.createdAt))),
            h("p", { class: "note__text" }, h("a", { class: "text-link text-link--wrap", href: router.href(note.path), onClick: () => { center.markRead(note.id); paint(); } }, note.text))))));
    }

    paint();
    repaintNotifications = paint;
    return Creadix.popover({ label: "Notifications", trigger, content });
  }

  function profile() {
    const { utils, store } = Creadix;
    const user = store.currentUser();
    const reset = () => Creadix.confirmDialog({
      title: "Reset the prototype?",
      text: "This removes every client, contract and other change saved in this browser, and brings back the data the prototype came with. It cannot be undone.",
      confirmLabel: "Reset prototype",
      onConfirm: () => { const { id } = store.currentUser(); Creadix.storage.clear(); store.setCurrentUser(id); store.reload(); shell.apply(); Creadix.repaintShell(); Creadix.refresh(); ui.toast("Prototype reset"); }
    });
    const signOut = () => Creadix.connection.unsent()
      ? Creadix.confirmDialog({ title: "Sign out without saving?", text: "Some changes have not reached the database yet. Signing out loses them.", confirmLabel: "Sign out", onConfirm: Creadix.connection.signOut })
      : Creadix.connection.signOut();
    const clearSamples = () => Creadix.confirmDialog({
      title: "Clear the sample data?",
      text: "This removes the made-up projects, tasks, approvals and client health. Your clients, contracts, team and anything you added stay.",
      confirmLabel: "Clear sample data",
      onConfirm: () => { store.clearSamples(); Creadix.repaintShell(); Creadix.refresh(); ui.toast("Sample data cleared"); }
    });
    return Creadix.popover({
      label: "Profile",
      trigger: h("button", { type: "button", class: "profile-btn", "aria-label": `Profile: ${user.name}` },
        ui.avatar(utils.initials(user.name)), h("span", { class: "profile-btn__name" }, h("span", { class: "cell-main" }, user.name), h("span", { class: "cell-detail" }, user.title)), icon("down")),
      content: [
        h("div", { class: "popover__section" }, h("h3", null, user.name), h("p", null, user.title)),
        h("a", { class: "popover__item", href: router.href("design-system") }, icon("design"), "Design system"),
        !shared() && h("button", { type: "button", class: "popover__item", onClick: () => Creadix.entry.open() }, icon("switch"), "Switch person"),
        shared() && h("button", { type: "button", class: "popover__item", onClick: () => signOut() }, icon("switch"), "Sign out"),
        !shared() && store.hasSamples() && Creadix.permissions.runsEverything() && h("button", { type: "button", class: "popover__item", onClick: clearSamples }, icon("close"), "Clear sample data"),
        !shared() && h("button", { type: "button", class: "popover__item", onClick: reset }, icon("reset"), "Reset prototype")
      ]
    });
  }

  function mount(root) {
    if (shared() && !listening) { listening = true; Creadix.connection.onStatus((status) => paintStatus && paintStatus(status)); }
    const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
    const menu = h("button", { type: "button", class: "icon-btn topbar__menu", "aria-label": "Open menu", "aria-controls": "sidebar", onClick: () => shell.setDrawer(true) }, icon("menu"));
    root.replaceChildren(
      menu,
      Creadix.sidebar.logo({ theme: "light", full: false, className: "topbar__logo" }),
      h("button", { type: "button", class: "search-trigger", "aria-label": "Find a page, client, project or task", onClick: () => Creadix.quickFind.open() },
        icon("search"), h("span", null, "Find a page, client, project or task"), h("kbd", null, isMac ? "⌘ K" : "Ctrl K")),
      h("div", { class: "topbar__spacer" }),
      shared() ? saveStatus() : h("button", { type: "button", class: "btn btn--secondary topbar__switch", onClick: () => Creadix.entry.open() }, icon("switch"), "Switch person"),
      notifications(),
      profile());
    menu.setAttribute("aria-expanded", "false");
  }

  return { mount, refresh: () => repaintNotifications() };
})();
