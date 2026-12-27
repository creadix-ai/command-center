/* Jump to any page client, project or task by name. Opens from the header or with Ctrl K / Cmd K.
   Team members join when their module is built. */
Creadix.quickFind = (function () {
  const { h, icon, ui, router, store, permissions: can } = Creadix;
  let dialog, input, list, results = [], active = 0;

  const search = (text) => {
    const query = text.trim().toLowerCase();
    const pages = router.items().filter((item) => can.seePage(item.id)).map((item) => ({ label: item.label, icon: item.icon, path: item.id, note: item.status === "planned" ? "Coming soon" : "" }));
    const clients = store.all("clients").filter(can.seeClient).map((client) => ({ label: client.name, icon: "clients", path: "clients/" + client.id, note: "Client", extra: client.code }));
    const projects = store.all("projects").filter(can.seeProject).map((project) => ({ label: project.name, icon: "projects", path: "projects/" + project.id, note: store.byId("clients", project.clientId).name }));
    const tasks = store.all("tasks").filter(can.seeTask).map((task) => ({ label: task.title, icon: "tasks", path: "tasks/" + task.id, note: store.byId("projects", task.projectId).name }));
    return (query ? [...pages, ...clients, ...projects, ...tasks] : pages).filter((item) => `${item.label} ${item.extra || ""}`.toLowerCase().includes(query)).slice(0, 30);
  };

  function choose(item) {
    if (!item) return;
    dialog.close();
    router.go(item.path);
  }

  function paint() {
    list.replaceChildren(...results.map((item, index) =>
      h("li", { class: "quick-find__item", role: "option", id: "qf-" + index, "aria-selected": String(index === active), onClick: () => choose(item) },
        icon(item.icon), h("span", null, item.label), item.note && h("span", null, item.note))));
    dialog.querySelector(".quick-find__none").hidden = results.length > 0;
    if (results.length) {
      input.setAttribute("aria-activedescendant", "qf-" + active);
      list.children[active].scrollIntoView({ block: "nearest" });
    } else input.removeAttribute("aria-activedescendant");
  }

  function update() { results = search(input.value); active = 0; paint(); }

  function onKey(event) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && results.length) {
      event.preventDefault();
      active = (active + step + results.length) % results.length;
      paint();
    } else if (event.key === "Enter") { event.preventDefault(); choose(results[active]); }
  }

  function build() {
    input = h("input", { class: "quick-find__input", type: "text", role: "combobox", "aria-expanded": "true", "aria-controls": "qf-list",
      "aria-autocomplete": "list", "aria-label": "Find a page, client, project or task", placeholder: "Find a page, client, project or task", autocomplete: "off", onInput: update, onKeydown: onKey });
    list = h("ul", { class: "quick-find__list", id: "qf-list", role: "listbox", "aria-label": "Results" });
    dialog = h("dialog", { class: "quick-find", "aria-label": "Find a page, client, project or task" },
      h("div", { class: "quick-find__top" }, icon("search"), input,
        ui.iconButton({ label: "Close search", iconName: "close", onClick: () => dialog.close() })),
      list,
      h("p", { class: "quick-find__none", hidden: true }, "Nothing matches. Try a client name or a module, such as Projects."));
    dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
    document.body.append(dialog);
  }

  function open() {
    if (!dialog) build();
    if (dialog.open) return;
    Creadix.shell.setDrawer(false);
    input.value = "";
    dialog.showModal();
    update();
    input.focus();
  }

  document.addEventListener("keydown", (event) => {
    if (document.querySelector(".entry") || !store.all("users").length) return; // nobody has entered yet
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); open(); }
  });

  return { open };
})();
