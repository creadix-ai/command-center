/* Shows the proposed layout of a Phase 2 module until it is built. */

Creadix.pages.modulePlan = function (item) {
  const { h, ui } = Creadix;
  const plan = Creadix.data.modulePlans[item.id];
  return [
    ui.pageHead(plan),
    ui.notice("Proposed layout only. This module is built in Phase 2, after Founder approval."),
    h("div", { class: "grid" }, plan.regions.map((region) =>
      h("section", { "data-span": region.span },
        h("div", { class: "panel region", "data-size": region.size }, h("h2", null, region.title), h("p", null, region.note)))))
  ];
};
