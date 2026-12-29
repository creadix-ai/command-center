/* Activity history. Removals carry a red label and can be shown alone. */
Creadix.historyPanel = function (entries, { title = "Activity history", empty }) {
  const { h, ui, utils, activity } = Creadix;
  if (!entries.length) return Creadix.helpers.emptyPanel(empty);
  const removed = entries.filter(activity.isRemoval);
  const list = h("ul", { class: "rows" });
  const row = (entry) => h("li", null, h("div", null, h("p", { class: "rows__title" }, entry.action), h("p", { class: "rows__detail" }, `${entry.user}, ${utils.formatDateTime(new Date(entry.at))}`)),
    activity.isRemoval(entry) && h("div", { class: "rows__side" }, ui.badge({ label: "Removed", tone: "danger" })));
  const show = (some) => list.replaceChildren(...some.map(row));
  show(entries);
  const only = removed.length > 0 && h("label", { class: "check history__filter" }, h("input", { type: "checkbox", onChange: (event) => show(event.target.checked ? removed : entries) }), `Only removed items (${removed.length})`);
  return ui.panel({ title, actions: only, flush: true, body: list });
};
