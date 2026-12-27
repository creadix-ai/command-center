Creadix.sidebar = (function () {
  const { h, icon, router, shell } = Creadix;

  /* theme = the background it sits on: "dark" uses the white logo, "light" the colour one */
  const logo = ({ theme, full = true, className = "" }) => {
    const { brand, logos, product } = Creadix.data.workspace;
    const image = (kind) => h("img", { class: "logo__" + kind, src: logos[theme][kind], alt: "" });
    return h("a", { class: "logo " + className, href: router.href("overview"), "aria-label": `${brand} ${product}, go to overview` },
      full && image("full"), image("symbol"), h("span", { class: "logo__name" }, "Command", h("br"), "Center"));
  };

  const link = (item) => {
    const planned = item.status === "planned";
    return h("li", null,
      h("a", { class: "nav-link" + (planned ? " nav-link--planned" : ""), href: router.href(item.id), "data-id": item.id,
        "data-name": planned ? item.label + ", coming soon" : item.label },
        icon(item.icon),
        h("span", { class: "nav-link__label" }, item.label),
        planned && h("span", { class: "soon-tag" }, "Coming soon")));
  };

  const group = ({ title, items }) =>
    h("div", { class: "nav-group" }, h("p", { class: "nav-group__title" }, title), h("ul", { "aria-label": title }, items.map(link)));

  /* Only the pages this person's role includes */
  const groups = () => Creadix.data.navigation.filter((entry) => !entry.hidden)
    .map((entry) => ({ ...entry, items: entry.items.filter((item) => Creadix.permissions.seePage(item.id)) }))
    .filter((entry) => entry.items.length).map(group);

  function repaint() {
    document.querySelector(".sidebar__nav").replaceChildren(...groups());
    shell.apply();
  }

  function setCurrent(id) {
    document.querySelectorAll(".sidebar .nav-link[data-id]").forEach((node) => {
      if (node.dataset.id === id) node.setAttribute("aria-current", "page");
      else node.removeAttribute("aria-current");
    });
  }

  function mount(root) {
    const toggleLabel = h("span", { class: "nav-link__label" }, "Collapse sidebar");
    const toggle = h("button", { type: "button", class: "nav-link side-toggle", onClick: shell.toggleCollapsed }, icon("collapse"), toggleLabel);

    root.replaceChildren(
      h("div", { class: "sidebar__brand" }, logo({ theme: "dark" }),
        h("button", { type: "button", class: "side-close", "aria-label": "Close menu", onClick: () => shell.setDrawer(false) }, icon("close"))),
      h("nav", { class: "sidebar__nav", "aria-label": "Modules" }, groups()),
      h("div", { class: "sidebar__foot" }, toggle));

    // Choosing the page you are already on should still close the drawer
    root.addEventListener("click", (event) => { if (event.target.closest("a")) shell.setDrawer(false); });

    // With labels hidden, icons need a name for hover and screen readers
    shell.onChange(({ layout, sidebar }) => {
      const rail = sidebar === "rail";
      root.querySelectorAll(".nav-link[data-name]").forEach((node) => {
        if (rail) { node.title = node.dataset.name; node.setAttribute("aria-label", node.dataset.name); }
        else { node.removeAttribute("title"); node.removeAttribute("aria-label"); }
      });
      toggle.setAttribute("aria-label", rail ? "Expand sidebar" : "Collapse sidebar");
      toggle.title = rail ? "Expand sidebar" : "";
    });
  }

  return { mount, repaint, setCurrent, logo };
})();
