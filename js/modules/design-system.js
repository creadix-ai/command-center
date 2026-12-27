Creadix.pages.designSystem = function () {
  const { h, ui } = Creadix;
  const data = Creadix.data.designSamples;
  const token = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  const section = (title, text, ...content) =>
    h("section", { class: "ds__section" }, h("h2", null, title), h("p", null, text), ...content);
  const grid = (span, nodes) => h("div", { class: "grid" }, nodes.map((node) => h("div", { "data-span": span }, node)));

  const swatch = ({ name, token: key }) =>
    h("div", null,
      h("div", { class: "swatch__chip", style: { background: `var(${key})` } }),
      h("p", { class: "swatch__name" }, name),
      h("p", { class: "swatch__value" }, token(key)));

  const logoSample = (theme) => {
    const { full, symbol } = Creadix.data.workspace.logos[theme];
    return h("div", { class: `logo-sample logo-sample--${theme}` },
      h("img", { src: full, alt: `Creadix logo for ${theme} backgrounds`, height: 104 }),
      h("img", { src: symbol, alt: "", height: 40 }));
  };

  const typeRow = ({ name, token: key, font = "--font", weight, sample }) =>
    h("div", { class: "type-row" },
      h("p", { class: "type-row__meta" }, `${name}, ${parseFloat(token(key)) * 16}px`),
      h("p", { style: { "font-family": `var(${font})`, "font-size": `var(${key})`, "font-weight": weight, "line-height": 1.3 } }, sample));

  const tableRow = (row) => [
    row.project, row.client,
    h("span", { class: "row", style: { gap: "var(--s2)", "flex-wrap": "nowrap" } }, ui.avatar(row.initials), row.owner),
    ui.progress(row.progress, row.project + " progress"),
    ui.badge(row.status)
  ];

  return [
    ui.pageHead({ title: "Design system", intro: "The parts every module will be built from. All content on this page is fictional." }),
    h("div", { class: "ds" },
      section("Logo", "White on charcoal, colour on light backgrounds. The symbol stands alone where space is tight.",
        h("div", { class: "logo-samples" }, logoSample("dark"), logoSample("light"))),
      section("Colour", "Blue and red come from the logo. Red is a small accent only, so it is never mistaken for a warning.",
        h("div", { class: "swatches" }, data.colors.map(swatch))),
      section("Type", "Inter Tight for headings, Plus Jakarta Sans for everything else. Nothing You Could Do is only for short, large greetings.",
        h("div", { class: "panel panel__body" }, data.type.map(typeRow))),
      section("Buttons", "One primary action per view. Everything else is secondary or quiet.",
        h("div", { class: "row" },
          ui.button({ label: "Add client", variant: "primary" }),
          ui.button({ label: "Edit", variant: "secondary" }),
          ui.button({ label: "Cancel", variant: "quiet" }),
          ui.button({ label: "Delete project", variant: "danger" }),
          ui.button({ label: "Unavailable", variant: "primary", disabled: true }))),
      section("Status", "Colour always comes with a word, so status never depends on colour alone.",
        h("div", { class: "row" }, data.statuses.map(ui.badge))),
      section("Metrics", "Four across on desktop, two across on tablet and mobile.", grid(3, data.metrics.map(ui.metric))),
      section("Table", "On narrow screens each row becomes a stacked record, so there is no sideways scrolling.",
        ui.table({ caption: data.table.caption, columns: data.table.columns, rows: data.table.rows.map(tableRow) })),
      section("Form fields", "Labels stay visible. Errors say how to fix the problem.",
        h("div", { class: "panel panel__body" }, grid(6, [
          ui.field({ label: "Project name", placeholder: "Launch campaign" }),
          ui.field({ label: "Status", options: data.statuses.map((status) => status.label) }),
          ui.field({ label: "Client", hint: "Start typing to find a client." }),
          ui.field({ label: "Deadline", value: "31/02/2027", error: "February has 28 days in 2027. Choose an earlier date." })
        ]))),
      section("Panel and empty state", "Panels group related content. Empty states say what to do next.",
        ui.panel({
          title: "Tasks due today",
          body: ui.empty({ title: "Nothing due today", text: "Tasks appear here on the day they are due." })
        })))
  ];
};
