/* Small pieces used by several modules. */
Creadix.helpers = (function () {
  const { h, ui, storage, store } = Creadix;
  const { labels } = Creadix.data;

  const at = (span, node) => h("div", { "data-span": span }, node);
  const twoLines = (main, detail) => h("div", null, h("span", { class: "cell-main" }, main), detail && h("span", { class: "cell-detail" }, detail));
  const muted = (text) => h("span", { class: "muted" }, text);
  const outside = (href, text, name) => h("a", { class: "text-link", href, target: "_blank", rel: "noopener noreferrer", "aria-label": name || null }, text);
  const small = (label, onClick, name) => ui.button({ label, class: "btn btn--secondary btn--small", onClick, "aria-label": name || null });
  const choices = (group) => Object.entries(labels[group]).map(([value, { label }]) => ({ value, label }));
  const people = (roles) => store.where("users", { status: "ACTIVE" }).filter((user) => !roles || roles.includes(user.role)).map((user) => ({ value: user.id, label: user.name }));
  const emptyPanel = (options) => h("div", { class: "panel panel__body" }, ui.empty(options));

  /* Repaint and confirm. Says so if the browser refuses to store data. */
  function done(message) {
    Creadix.refresh();
    ui.toast(Creadix.config.mode === "shared" || storage.isWorking() ? message : "This browser is blocking storage. Changes last until you close the page.");
  }
  const saver = (action, message) => (values) => {
    const result = action(values);
    if (!result.errors) done(message);
    return result;
  };

  return { at, twoLines, muted, outside, small, choices, people, emptyPanel, done, saver };
})();
