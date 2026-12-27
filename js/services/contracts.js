/* The Contracts page: every contract the person may see, in one list.
   Rules for saving stay in services/clients.js. */
Creadix.contractService = (function () {
  const { store, utils, permissions, clientService } = Creadix;
  const STATE_ORDER = ["CURRENT", "FUTURE", "ENDED"];
  const RENEWAL_WINDOW = 60;

  function all() {
    const today = utils.today();
    return store.all("clients").filter(permissions.seeClient).flatMap((client) => clientService.contractsFor(client.id).map((contract) => ({
      ...contract, client,
      manager: store.byId("users", client.managerId),
      state: clientService.contractState(contract, today),
      daysLeft: contract.endDate ? utils.daysUntil(contract.endDate) : null,
      needsRenewal: Boolean(contract.endDate) && !clientService.isResolved(contract)
    })));
  }

  /* Running first, then upcoming, then ended. The nearest end date comes first. */
  const order = (a, b) => STATE_ORDER.indexOf(a.state) - STATE_ORDER.indexOf(b.state)
    || (a.endDate || "9999").localeCompare(b.endDate || "9999") || a.client.name.localeCompare(b.client.name);

  function list({ text = "", state = "", manager = "", renewal = "", payment = "", end = "" } = {}) {
    const query = text.trim().toLowerCase();
    return all()
      .filter((contract) => !query || [contract.client.name, contract.client.code].some((value) => value.toLowerCase().includes(query)))
      .filter((contract) => !state || contract.state === state)
      .filter((contract) => !manager || contract.client.managerId === manager)
      .filter((contract) => !renewal || contract.renewalStatus === renewal)
      .filter((contract) => !payment || (payment === "none" ? !contract.paymentStatus : contract.paymentStatus === payment))
      .filter((contract) => !end || (contract.daysLeft !== null && contract.daysLeft >= 0 && contract.daysLeft <= Number(end)))
      .sort(order);
  }

  function summary() {
    const contracts = all();
    const [year, month] = utils.today().split("-").map(Number);
    const nextMonth = month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, "0")}-01`;
    const retainerOn = (day) => contracts.filter((contract) => clientService.contractState(contract, day) === "CURRENT")
      .reduce((sum, contract) => sum + (contract.monthlyRetainer || 0), 0);
    const ending = contracts.filter((contract) => contract.needsRenewal && contract.daysLeft >= 0 && contract.daysLeft <= RENEWAL_WINDOW);
    return {
      total: contracts.length, window: RENEWAL_WINDOW, nextMonth,
      running: contracts.filter((contract) => contract.state === "CURRENT").length,
      upcoming: contracts.filter((contract) => contract.state === "FUTURE").length,
      retainer: retainerOn(utils.today()), retainerNextMonth: retainerOn(nextMonth),
      ending: ending.length, nextEnding: ending.sort((a, b) => a.daysLeft - b.daysLeft)[0] || null,
      noPayment: contracts.filter((contract) => contract.state === "CURRENT" && !contract.paymentStatus).length
    };
  }

  return { list, summary };
})();
