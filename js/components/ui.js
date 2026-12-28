/* Reusable components. Each takes plain data and returns an element. */
Creadix.ui = (function () {
  const { h, icon } = Creadix;
  let fieldCount = 0;

  const button = ({ label, variant = "secondary", iconName, ...props }) =>
    h("button", { type: "button", class: `btn btn--${variant}`, ...props }, iconName && icon(iconName), label);

  const linkButton = ({ label, href, variant = "secondary" }) =>
    h("a", { class: `btn btn--${variant}`, href }, label);

  const iconButton = ({ label, iconName, ...props }) =>
    h("button", { type: "button", class: "icon-btn", "aria-label": label, title: label, ...props }, icon(iconName));

  const badge = ({ label, tone = "neutral" }) => h("span", { class: `badge badge--${tone}` }, label);

  const avatar = (initials) => h("span", { class: "avatar", "aria-hidden": "true" }, initials);

  const metric = ({ label, value, note }) =>
    h("div", { class: "panel metric" },
      h("p", { class: "metric__label" }, label),
      h("p", { class: "metric__value" }, value),
      h("p", { class: "metric__note" }, note));

  const progress = (value, label) =>
    h("div", { class: "progress" },
      h("div", { class: "progress__track", role: "progressbar", "aria-label": label, "aria-valuenow": value, "aria-valuemin": 0, "aria-valuemax": 100 },
        h("div", { class: "progress__bar", style: { width: value + "%" } })),
      h("span", null, value + "%"));

  /* flush: the body brings its own padding, as lists and tables do */
  const panel = ({ title, actions, body, flush = false }) =>
    h("section", { class: "panel panel--fill" },
      h("div", { class: "panel__head" }, h("h3", null, title), actions),
      flush ? body : h("div", { class: "panel__body" }, body));

  /* rows: arrays of strings or elements, in column order */
  const table = ({ caption, columns, rows, flush = false, className = "" }) =>
    h("div", { class: `panel table-wrap${flush ? " panel--flush" : ""} ${className}`.trim() },
      h("table", { class: "table" },
        h("caption", { class: "visually-hidden" }, caption),
        h("thead", null, h("tr", null, columns.map((column) => h("th", { scope: "col" }, column)))),
        h("tbody", null, rows.map((cells) =>
          h("tr", null, cells.map((cell, index) => h("td", { "data-label": columns[index] }, cell)))))));

  /* options: strings, or { value, label }. type "textarea" gives a larger box. */
  function field({ label, hint, error, options, type = "text", value = "", required, ...props }) {
    const id = "field-" + (++fieldCount);
    const note = error || hint;
    const shared = { id, class: "field__control", "aria-invalid": error ? "true" : null, "aria-describedby": note ? id + "-note" : null, "aria-required": required ? "true" : null, ...props };
    let control;
    if (options) {
      control = h("select", shared, options.map((option) => {
        const entry = typeof option === "string" ? { value: option, label: option } : option;
        return h("option", { value: entry.value, selected: entry.value === value }, entry.label);
      }));
    } else if (type === "textarea") control = h("textarea", { rows: 3, ...shared, class: "field__control field__control--area" }, value || "");
    else control = h("input", { type, value, ...shared });
    return h("div", { class: "field" },
      h("label", { class: "field__label", for: id }, label, required && h("span", { class: "field__required" }, " (required)")),
      control,
      note && h("p", { class: "field__hint" + (error ? " field__hint--error" : ""), id: id + "-note" }, note));
  }

  const checks = ({ label, name, options, values = [] }) =>
    h("fieldset", { class: "checks" }, h("legend", { class: "field__label" }, label),
      h("div", { class: "checks__list" }, options.map((option) =>
        h("label", { class: "check" }, h("input", { type: "checkbox", name, value: option.value, checked: values.includes(option.value) }), option.label))));

  /* Label and value pairs. Missing values say so. */
  const details = (pairs) =>
    h("dl", { class: "details" }, pairs.map(([label, value]) =>
      h("div", null, h("dt", null, label), h("dd", null, value || h("span", { class: "muted" }, "Not set")))));

  /* items: { label, href, current } */
  const tabs = (label, items) =>
    h("nav", { class: "tabs", "aria-label": label }, items.map((item) =>
      h("a", { class: "tabs__link", href: item.href, "aria-current": item.current ? "page" : null }, item.label)));

  const empty = ({ title, text, action }) =>
    h("div", { class: "empty" }, h("h3", null, title), h("p", null, text), action);

  const notice = (text) => h("div", { class: "notice" }, icon("info"), h("p", null, text));

  const pageHead = ({ title, intro, greeting, actions }) =>
    h("div", { class: "page__head" },
      h("div", null, greeting && h("p", { class: "greeting" }, greeting), h("h1", { tabindex: "-1" }, title), intro && h("p", { class: "page__intro" }, intro)),
      actions);

  function toast(message) {
    const node = h("div", { class: "toast" }, message);
    document.getElementById("toasts").replaceChildren(node); // only the latest
    setTimeout(() => node.remove(), 4000);
  }

  return { button, linkButton, iconButton, badge, avatar, metric, progress, panel, table, field, checks, details, tabs, empty, notice, pageHead, toast };
})();
