/* Invoices: Project Managers submit a report, a Founder or Operations authorizes it,
   Finance creates the invoice. The price always comes from the contract. The
   server repeats every step with these same rules. */
Creadix.invoiceService = (function () {
  const { store, utils, activity, permissions: can } = Creadix;
  const FIRST_MONTH = "2027-01"; // invoicing in the dashboard starts here
  const REPORT_DAYS = [20, 22]; // Project Managers submit between these days, but can always do it earlier or later
  const has = (errors) => Object.keys(errors).length > 0;
  const nameOf = (id) => (store.byId("users", id) || { name: "" }).name;

  /* ---- Months, written as 2027-01 ---- */
  const monthOf = (date) => date.slice(0, 7);
  const count = (month) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1;
  const fromCount = (number) => `${Math.floor(number / 12)}-${String((number % 12) + 1).padStart(2, "0")}`;
  const firstDay = (month) => month + "-01";
  const lastDay = (month) => utils.addDays(firstDay(fromCount(count(month) + 1)), -1);
  const thisMonth = () => { const month = monthOf(utils.today()); return month < FIRST_MONTH ? FIRST_MONTH : month; };
  /* From the first month to next month */
  const months = () => Array.from({ length: count(thisMonth()) - count(FIRST_MONTH) + 2 }, (_, index) => fromCount(count(FIRST_MONTH) + index));

  /* What a contract bills at the end of this month, or null. Contracts paid every
     3 months count back from their end date, otherwise on from their start date. */
  function periodFor(contract, month) {
    // Months already on an invoice are never billed twice, also after dates change
    const billed = new Set(store.where("invoiceReports", { contractId: contract.id }).filter((entry) => entry.status === "INVOICED" && monthOf(entry.periodEnd) !== month)
      .flatMap((entry) => { const first = count(monthOf(entry.periodStart)); return Array.from({ length: count(monthOf(entry.periodEnd)) - first + 1 }, (_, index) => fromCount(first + index)); }));
    if (contract.projectValue) return !billed.size && contract.endDate && monthOf(contract.endDate) === month
      ? { start: contract.startDate || firstDay(month), end: contract.endDate, amount: contract.projectValue } : null;
    const covers = (value) => !billed.has(value) && (!contract.startDate || monthOf(contract.startDate) <= value) && (!contract.endDate || monthOf(contract.endDate) >= value);
    if (!covers(month) || !contract.monthlyRetainer) return null;
    if (contract.billing !== "QUARTERLY") return { start: firstDay(month), end: lastDay(month), amount: contract.monthlyRetainer };
    const anchor = contract.endDate ? count(monthOf(contract.endDate)) : contract.startDate ? count(monthOf(contract.startDate)) + 2 : 2;
    if ((((anchor - count(month)) % 3) + 3) % 3 !== 0) return null;
    const covered = [2, 1, 0].map((back) => fromCount(count(month) - back)).filter(covers);
    return { start: firstDay(covered[0]), end: lastDay(month), amount: contract.monthlyRetainer * covered.length };
  }

  /* ---- Billing details and settings ---- */
  const billingFor = (clientId) => store.where("billingDetails", { clientId })[0] || null;
  const settings = () => store.all("invoiceSettings")[0] || null;
  const settingsComplete = () => { const set = settings(); return Boolean(set && set.companyName && set.address && set.bankName && set.accountNumber && set.accountName && set.dueDays); };
  const servicesText = (clientId) => { const billing = billingFor(clientId); return (billing && billing.services) || store.where("clientServices", { clientId }).map((entry) => entry.label).join("\n"); };

  /* ---- One client's work for one period ---- */
  function describe(client, contract, month, period) {
    const report = store.where("invoiceReports", { contractId: contract.id }).find((entry) => monthOf(entry.periodEnd) === month) || null;
    const billing = billingFor(client.id) || {};
    const item = { client, contract, month, ...period, report, company: billing.company || "", address: billing.address || "", services: servicesText(client.id),
      manager: store.byId("users", client.managerId), reportDue: utils.addDays(firstDay(month), REPORT_DAYS[1] - 1) };
    /* What was looked at when authorizing. Any change asks for a new authorization. */
    item.basis = JSON.stringify([item.start, item.end, item.amount, item.company, item.address, item.services]);
    item.state = !report ? "WAITING_REPORT" : report.status === "AUTHORIZED" && report.basis !== item.basis ? "CHANGED" : report.status;
    item.reason = {
      WAITING_REPORT: "Waiting for the report",
      SUBMITTED: "Waiting for authorization",
      SENT_BACK: "Report sent back to the Project Manager",
      CHANGED: "Price or details changed. Authorize again"
    }[item.state] || "";
    return item;
  }

  const items = (month) => store.all("clients").filter((client) => can.seeClient(client) && client.status !== "ONBOARDING")
    .flatMap((client) => store.where("contracts", { clientId: client.id }).map((contract) => ({ client, contract, period: periodFor(contract, month) })))
    .filter((entry) => entry.period).map(({ client, contract, period }) => describe(client, contract, month, period))
    .sort((a, b) => a.client.name.localeCompare(b.client.name));
  /* Clients paid every 3 months also report in the months without an invoice. These
     reports are kept and never authorized: the invoice needs the report of its own month. */
  const reportOnly = (month) => store.all("clients").filter((client) => can.seeClient(client) && client.status !== "ONBOARDING")
    .flatMap((client) => store.where("contracts", { clientId: client.id })
      .filter((contract) => contract.billing === "QUARTERLY" && contract.monthlyRetainer && !contract.projectValue && !periodFor(contract, month)
        && (!contract.startDate || monthOf(contract.startDate) <= month) && (!contract.endDate || monthOf(contract.endDate) >= month))
      .map((contract) => {
        const invoicedIn = [1, 2].map((ahead) => fromCount(count(month) + ahead)).find((later) => periodFor(contract, later)) || null;
        const item = describe(client, contract, month, { start: firstDay(month), end: lastDay(month), amount: 0 });
        return { ...item, reportOnly: true, invoicedIn, reason: item.state === "SUBMITTED" ? "Kept with this client" : item.reason };
      }));
  /* Everything to report on for one month */
  const reports = (month) => [...items(month), ...reportOnly(month)].sort((a, b) => a.client.name.localeCompare(b.client.name));
  const itemOf = (report) => { const client = store.byId("clients", report.clientId); return items(monthOf(report.periodEnd)).find((item) => client && item.report && item.report.id === report.id) || null; };

  /* Clients with the same billing company go on one invoice, as they do today */
  function bills(month) {
    const groups = new Map();
    items(month).filter((item) => item.state !== "INVOICED").forEach((item) => {
      const key = item.company ? item.company.trim().toLowerCase() : item.client.id;
      groups.set(key, [...(groups.get(key) || []), item]);
    });
    return [...groups].map(([key, list]) => {
      const blockers = list.flatMap((item) => [item.state !== "AUTHORIZED" && `${item.client.name}: ${item.reason}`, !item.company && `${item.client.name}: Billing company is missing`]).filter(Boolean);
      if (!settingsComplete()) blockers.push("A Founder must complete the invoice settings");
      return { key, month, items: list, company: list[0].company || list[0].client.name, address: list.map((item) => item.address).find(Boolean) || "",
        total: list.reduce((sum, item) => sum + item.amount, 0), blockers, ready: blockers.length === 0 };
    }).sort((a, b) => Number(b.ready) - Number(a.ready) || a.company.localeCompare(b.company));
  }

  /* Everything not invoiced yet, so an older month is never forgotten */
  const openMonths = () => months().filter((month) => firstDay(month) <= utils.today());
  const openBills = () => openMonths().flatMap(bills).sort((a, b) => Number(b.ready) - Number(a.ready) || a.month.localeCompare(b.month));
  /* Where a Project Manager starts: the oldest month with a report still to send */
  const oldestMissingReport = () => openMonths().find((month) => reports(month).some((item) => ["WAITING_REPORT", "SENT_BACK"].includes(item.state))) || thisMonth();
  const oldestOpenMonth = () => openMonths().find((month) => items(month).some((item) => item.state !== "INVOICED")) || thisMonth();

  /* ---- Steps ---- */
  const approvers = () => store.where("users", { status: "ACTIVE" }).filter(can.isInvoiceApprover);
  const tell = (users, text) => users.forEach((user) => Creadix.notify({ userId: user.id, category: "Invoice", text, path: "invoices" }));
  const log = (clientId, recordId, action) => activity.add({ action, entity: "invoices", recordId, clientId });
  const label = (month) => utils.formatMonth(firstDay(month));

  function submit(clientId, contractId, month, { reportUrl, note }) {
    const item = reports(month).find((entry) => entry.contract.id === contractId && entry.client.id === clientId);
    if (!item) return { errors: { reportUrl: "This contract has nothing to report for that month." } };
    if (item.state === "INVOICED") return { errors: { reportUrl: "This month is already invoiced." } };
    if (!/^https:\/\/\S+$/.test(reportUrl || "")) return { errors: { reportUrl: "Paste a link that starts with https://" } };
    const values = { clientId, contractId, periodStart: item.start, periodEnd: item.end, reportUrl, note: note || null, status: "SUBMITTED",
      submittedById: store.currentUser().id, submittedAt: new Date().toISOString(), basis: null, amount: null, decidedById: null, decidedAt: null, reason: null };
    const record = item.report ? store.update("invoiceReports", item.report.id, values) : store.create("invoiceReports", values);
    log(clientId, record.id, `Submitted the ${label(month)} report${item.reportOnly ? "" : " for invoicing"}.`);
    if (item.reportOnly) { tell(approvers(), `${item.client.name}'s ${label(month)} report was submitted. No invoice this month.`); return { record }; }
    if (!item.company) tell(store.where("users", { role: "FINANCE", status: "ACTIVE" }), `Add the billing company for ${item.client.name}. The invoice needs it.`);
    tell(approvers(), `${item.client.name}'s ${label(month)} report is ready for you to authorize.`);
    return { record };
  }

  /* amount: what the person saw on the screen */
  function authorize(reportId, amount) {
    const report = store.byId("invoiceReports", reportId);
    const item = report && itemOf(report);
    if (!item || !["SUBMITTED", "CHANGED"].includes(item.state)) return { errors: { report: "This report is not waiting for authorization." } };
    if (!item.company) return { errors: { report: "Finance must add the billing company first, so the right name is on the invoice." } };
    if (item.amount !== amount) return { errors: { report: "The price has just changed. Check it again before you authorize." } };
    store.update("invoiceReports", reportId, { status: "AUTHORIZED", basis: item.basis, amount: item.amount, periodStart: item.start, periodEnd: item.end,
      decidedById: store.currentUser().id, decidedAt: new Date().toISOString(), reason: null });
    log(report.clientId, reportId, `Authorized the ${label(item.month)} invoice of ${utils.formatRupiah(item.amount)}.`);
    tell(store.where("users", { role: "FINANCE", status: "ACTIVE" }), `${item.client.name} is authorized for ${label(item.month)}.`);
    return { record: report };
  }

  function sendBack(reportId, { reason }) {
    const report = store.byId("invoiceReports", reportId);
    if (!report || !["SUBMITTED", "AUTHORIZED"].includes(report.status)) return { errors: { reason: "This report can no longer be sent back." } };
    if (!reason) return { errors: { reason: "Say what needs to change." } };
    store.update("invoiceReports", reportId, { status: "SENT_BACK", reason, basis: null, amount: null, decidedById: store.currentUser().id, decidedAt: new Date().toISOString() });
    const client = store.byId("clients", report.clientId);
    log(report.clientId, reportId, `Sent the ${label(monthOf(report.periodEnd))} report back: ${reason}`);
    tell([report.submittedById, client.managerId].filter((id, index, list) => id && list.indexOf(id) === index).map((id) => ({ id })), `${client.name}'s ${label(monthOf(report.periodEnd))} report was sent back: ${reason}`);
    return { record: report };
  }

  /* Numbers run through the year and restart each January. Cancelled ones stay used. */
  function nextNumber(year) {
    const sequence = Math.max(0, ...store.all("invoices").filter((invoice) => invoice.year === year).map((invoice) => invoice.sequence)) + 1;
    return { year, sequence, number: `INV/CRDX/${year}/${String(sequence).padStart(3, "0")}` };
  }

  /* The invoice as it would be issued today */
  function draft(bill) {
    const { companyName, address, phone, email, bankName, accountNumber, accountName, dueDays, terms } = settings() || {};
    const date = utils.today();
    return { date, dueDate: utils.addDays(date, dueDays || 0), periodStart: bill.items.map((item) => item.start).sort()[0], periodEnd: bill.items.map((item) => item.end).sort().pop(),
      company: bill.company, address: bill.address || null, total: bill.total, seller: { companyName, address, phone, email, bankName, accountNumber, accountName, dueDays, terms },
      lines: bill.items.map((item) => ({ clientId: item.client.id, contractId: item.contract.id, reportId: item.report && item.report.id, client: item.client.name, services: item.services, start: item.start, end: item.end, amount: item.amount })) };
  }

  function issue(month, key, total) {
    const bill = bills(month).find((entry) => entry.key === key);
    if (!bill) return { errors: { invoice: "This invoice was already created." } };
    if (firstDay(month) > utils.today()) return { errors: { invoice: `Invoices for ${label(month)} can be created from ${utils.formatDate(firstDay(month))}.` } };
    if (!bill.ready) return { errors: { invoice: bill.blockers[0] + "." } };
    if (bill.total !== total) return { errors: { invoice: "The total has just changed. Check it again." } };
    const values = draft(bill);
    const record = store.create("invoices", { ...values, ...nextNumber(Number(values.date.slice(0, 4))), status: "ISSUED", issuedById: store.currentUser().id, issuedAt: new Date().toISOString() });
    bill.items.forEach((item) => {
      store.update("invoiceReports", item.report.id, { status: "INVOICED", invoiceId: record.id, invoiceNumber: record.number });
      store.update("contracts", item.contract.id, { paymentStatus: "INVOICED", invoiceDate: record.date });
      log(item.client.id, record.id, `Created invoice ${record.number}.`);
    });
    tell(approvers(), `Invoice ${record.number} for ${record.company} was created: ${utils.formatRupiah(record.total)}.`);
    return { record };
  }

  const linesOf = (invoice, change) => invoice.lines.forEach((line) => { if (store.byId("contracts", line.contractId)) store.update("contracts", line.contractId, change); });

  function markPaid(id) {
    const invoice = store.byId("invoices", id);
    if (!invoice || invoice.status !== "ISSUED") return { errors: { invoice: "This invoice is not waiting for payment." } };
    store.update("invoices", id, { status: "PAID", paidDate: utils.today() });
    linesOf(invoice, { paymentStatus: "PAID" });
    invoice.lines.forEach((line) => log(line.clientId, id, `Marked invoice ${invoice.number} as paid.`));
    return { record: invoice };
  }

  /* The number stays used. The reports need a new authorization. */
  function cancel(id, { reason }) {
    const invoice = store.byId("invoices", id);
    if (!invoice || invoice.status !== "ISSUED") return { errors: { reason: "Only an unpaid invoice can be cancelled." } };
    if (!reason) return { errors: { reason: "Say why, so everyone can follow what happened." } };
    store.update("invoices", id, { status: "CANCELLED", cancelReason: reason, cancelledById: store.currentUser().id, cancelledAt: new Date().toISOString() });
    linesOf(invoice, { paymentStatus: "NOT_INVOICED", invoiceDate: null });
    invoice.lines.forEach((line) => {
      if (store.byId("invoiceReports", line.reportId)) store.update("invoiceReports", line.reportId, { status: "SUBMITTED", basis: null, amount: null, decidedById: null, decidedAt: null, invoiceId: null, invoiceNumber: null });
      log(line.clientId, id, `Cancelled invoice ${invoice.number}: ${reason}`);
    });
    tell(store.where("users", { role: "FINANCE", status: "ACTIVE" }), `Invoice ${invoice.number} was cancelled: ${reason}`);
    return { record: invoice };
  }

  /* Finance writes the company and address, the Project Manager's side the services.
     What someone may not change stays as it is. */
  function saveBilling(clientId, { company, address, services }) {
    const billTo = can.editBillTo();
    if (billTo && !company) return { errors: { company: "Enter the company name for the invoice." } };
    const current = billingFor(clientId);
    const values = { clientId, ...(billTo ? { company, address: address || null } : { services: services || null }) };
    const record = current ? store.update("billingDetails", current.id, values) : store.create("billingDetails", values);
    log(clientId, record.id, billTo ? "Changed the billing company." : "Changed the services on the invoice.");
    return { record };
  }

  function saveSettings(values) {
    const errors = {};
    Object.entries({ companyName: "Enter the company name.", address: "Enter the address.", bankName: "Enter the bank.", accountNumber: "Enter the account number.", accountName: "Enter the account holder." })
      .forEach(([key, message]) => { if (!values[key]) errors[key] = message; });
    const dueDays = Number(values.dueDays);
    if (!Number.isInteger(dueDays) || dueDays < 1 || dueDays > 90) errors.dueDays = "Enter 1 to 90 days.";
    if (has(errors)) return { errors };
    const current = settings();
    const clean = { ...values, dueDays };
    const accountChanged = current && current.accountNumber && ["bankName", "accountNumber", "accountName"].some((key) => current[key] !== clean[key]);
    const record = current ? store.update("invoiceSettings", current.id, clean) : store.create("invoiceSettings", clean);
    // A changed account is how invoice fraud starts, so the others hear about it
    if (accountChanged) tell(store.where("users", { status: "ACTIVE" }).filter((user) => ["FOUNDER", "OPERATIONAL_MANAGER", "FINANCE"].includes(user.role)), `${store.currentUser().name} changed the bank account shown on invoices.`);
    return { record };
  }

  /* ---- Issued invoices ---- */
  const statusOf = (invoice) => invoice.status === "ISSUED" && invoice.dueDate < utils.today() ? "OVERDUE" : invoice.status;
  const withStatus = (invoice) => ({ ...invoice, shown: statusOf(invoice), issuedBy: nameOf(invoice.issuedById) });
  const list = () => store.all("invoices").map(withStatus).sort((a, b) => b.year - a.year || b.sequence - a.sequence);
  const get = (id) => { const invoice = store.byId("invoices", id); return invoice ? withStatus(invoice) : null; };

  return { months, thisMonth, label, items, reports, oldestMissingReport, REPORT_DAYS, bills, openBills, oldestOpenMonth, draft, submit, authorize, sendBack, issue, markPaid, cancel, billingFor, servicesText, saveBilling, settings, settingsComplete, saveSettings, list, get, nameOf };
})();
