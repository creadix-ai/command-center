/* Contracts: value, dates, renewal and payment of every contract in one list. */
Creadix.pages = Creadix.pages || {};

Creadix.pages.contracts = (function () {
  const { h, ui, utils, router, permissions: can, contractService: service } = Creadix;
  const { labels } = Creadix.data;
  const { at, twoLines, muted, small, choices, people, emptyPanel } = Creadix.helpers;
  const { contractForm, contractValue, contractEnd } = Creadix.pages.clients;
  const { plural } = utils;
  const filters = { text: "", state: "", manager: "", renewal: "", payment: "", end: "" };

  function metrics() {
    const sum = service.summary();
    const month = utils.formatDate(sum.nextMonth).split(" ").slice(1).join(" ");
    return h("div", { class: "grid contracts-metrics" },
      at(3, ui.metric({ label: "Running contracts", value: String(sum.running), note: `${sum.upcoming} starting later` })),
      at(3, ui.metric({ label: "Monthly retainer", value: utils.formatRupiah(sum.retainer), note: sum.retainer === sum.retainerNextMonth ? "Same next month" : `${utils.formatRupiah(sum.retainerNextMonth)} in ${month}` })),
      at(3, ui.metric({ label: `Ending within ${sum.window} days`, value: String(sum.ending), note: sum.nextEnding ? `Next: ${sum.nextEnding.client.name}` : "None" })),
      at(3, ui.metric({ label: "Payment not set", value: String(sum.noPayment), note: "Of running contracts" })));
  }

  function contractsPage() {
    const count = h("p", { class: "result-count", role: "status" });
    const results = h("div");
    const total = service.list().length;
    const seesAll = Creadix.store.currentUser().role !== "PROJECT_MANAGER";
    const managers = people(["PROJECT_MANAGER"]);

    function paint() {
      const contracts = service.list(filters);
      count.textContent = Object.values(filters).some(Boolean) ? `${contracts.length} of ${plural(total, "contract")}` : plural(total, "contract");
      results.replaceChildren(contracts.length ? ui.table({
        caption: "Contracts", className: "table-wrap--trim contracts-table", columns: ["Client", "Project Manager", "Value", "Ends", "Renewal", "Payment", "Status", "Change"],
        rows: contracts.map((contract) => [
          twoLines(h("a", { class: "text-link text-link--wrap", href: router.href(`clients/${contract.client.id}/contracts`) }, contract.client.name), contract.projectValue ? "Project" : "Retainer"),
          contract.manager ? contract.manager.name : muted("Not assigned"),
          contractValue(contract), contractEnd(contract),
          ui.badge(labels.renewal[contract.renewalStatus]),
          contract.paymentStatus ? ui.badge(labels.payment[contract.paymentStatus]) : muted("Not set"),
          contract.state === "FUTURE" ? twoLines(ui.badge(labels.contractState.FUTURE), `From ${utils.formatDate(contract.startDate)}`) : ui.badge(labels.contractState[contract.state]),
          can.editContract(contract.client) ? small("Edit", () => contractForm(contract.client, contract), `Edit ${contract.client.name}'s contract`) : ""
        ])
      }) : emptyPanel(total ? {
        title: "No contracts match", text: "Change the search or clear the filters.",
        action: ui.button({ label: "Clear filters", onClick: () => { Object.keys(filters).forEach((key) => { filters[key] = ""; }); Creadix.refresh(); } })
      } : { title: "No contracts yet", text: "Open a client and choose Contracts to add the first one." }));
    }
    const filter = (key, label, options) =>
      ui.field({ label, value: filters[key], options: [{ value: "", label: "All" }, ...options], onChange: (event) => { filters[key] = event.target.value; paint(); } });

    paint();
    return [
      ui.pageHead({ title: "Contracts", intro: "Value, dates, renewal and payment. To add a contract, open the client and choose Contracts." }),
      metrics(),
      h("div", { class: seesAll ? "filters filters--six" : "filters", role: "search", "aria-label": "Filter contracts" },
        ui.field({ label: "Search", type: "search", value: filters.text, placeholder: "Client or code", onInput: (event) => { filters.text = event.target.value; paint(); } }),
        filter("state", "Status", choices("contractState")),
        seesAll && filter("manager", "Project Manager", managers),
        filter("renewal", "Renewal", choices("renewal")),
        filter("payment", "Payment", [...choices("payment"), { value: "none", label: "Not set" }]),
        filter("end", "Ends", [{ value: "30", label: "Within 30 days" }, { value: "60", label: "Within 60 days" }, { value: "100", label: "Within 100 days" }])),
      count, results
    ];
  }
  contractsPage.resetFilters = () => Object.keys(filters).forEach((key) => { filters[key] = ""; });
  return contractsPage;
})();
