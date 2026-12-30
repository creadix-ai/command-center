/* Invoices: reports, authorization, creating and downloading. Each person sees
   the part that is theirs. */
Creadix.pages = Creadix.pages || {};

Creadix.pages.invoices = (function () {
  const { h, ui, utils, store, permissions: can, invoiceService: service, formDialog, confirmDialog, messageDialog, invoicePage } = Creadix;
  const { labels } = Creadix.data;
  const { twoLines, muted, outside, small, done, saver, emptyPanel } = Creadix.helpers;
  let month = null;

  const act = (result, message) => {
    if (result.errors) messageDialog({ title: "Not done", text: Object.values(result.errors)[0] });
    else done(message);
  };
  const period = (item) => item.start.slice(0, 7) === item.end.slice(0, 7) ? utils.formatMonth(item.start) : `${utils.formatMonth(item.start)} to ${utils.formatMonth(item.end)}`;

  /* ---- Forms ---- */
  function reportForm(item) {
    formDialog({
      title: `Report for ${item.client.name}`, submitLabel: "Submit report",
      intro: item.reportOnly ? `${period(item)}. There is no invoice this month, so this report is kept with the client.` : `${period(item)}. After you submit, it goes to authorization. The invoice can be created after that.`,
      values: item.report || {},
      fields: [
        { name: "reportUrl", label: "Report link in Google Drive", type: "url", required: true, wide: true, placeholder: "https://drive.google.com/" },
        { name: "note", label: "Note", type: "textarea", wide: true, hint: "Anything to know before authorizing." }
      ],
      onSave: saver((values) => service.submit(item.client.id, item.contract.id, item.month, values), "Report submitted")
    });
  }

  /* Finance edits who is billed, the Project Manager's side edits the services */
  function billingForm(item) {
    const billTo = can.editBillTo();
    formDialog({
      title: billTo ? `Billing company for ${item.client.name}` : `Services for ${item.client.name}`, submitLabel: "Save details",
      intro: (billTo ? "Shown on the invoice. Clients with the same billing company are put on one invoice." : "Shown on the invoice under the client's name.") + " A change after authorization asks for a new authorization.",
      values: { company: item.company, address: item.address, services: item.services },
      fields: [
        billTo && { name: "company", label: "Billing company", required: true, wide: true, placeholder: "PT ..." },
        billTo && { name: "address", label: "Billing address", type: "textarea", wide: true },
        !billTo && { name: "services", label: "Services (SOW)", type: "textarea", wide: true, rows: 9, hint: "One per line. End a line with a colon to make it a heading, such as Deliverables:" }
      ].filter(Boolean),
      onSave: saver((values) => service.saveBilling(item.client.id, values), "Details saved")
    });
  }

  function sendBackForm(item) {
    formDialog({
      title: `Send back ${item.client.name}'s report`, submitLabel: "Send back",
      fields: [{ name: "reason", label: "What needs to change", type: "textarea", required: true, wide: true }],
      onSave: saver((values) => service.sendBack(item.report.id, values), "Report sent back")
    });
  }

  function cancelForm(invoice) {
    formDialog({
      title: `Cancel ${invoice.number}`, submitLabel: "Cancel this invoice",
      intro: "The number stays used and is never given to another invoice. The reports go back to authorization, so a corrected invoice can be created.",
      fields: [{ name: "reason", label: "Reason", type: "textarea", required: true, wide: true }],
      onSave: saver((values) => service.cancel(invoice.id, values), "Invoice cancelled")
    });
  }

  function settingsForm() {
    formDialog({
      title: "Invoice settings", submitLabel: "Save settings",
      intro: "Used on every new invoice. Invoices that already exist keep the details they were created with.",
      values: { dueDays: 7, ...service.settings() },
      fields: [
        { name: "companyName", label: "Company", required: true },
        { name: "phone", label: "Phone" },
        { name: "address", label: "Address", type: "textarea", required: true, wide: true },
        { name: "email", label: "Email", type: "email" },
        { name: "dueDays", label: "Days to pay", required: true, inputmode: "numeric" },
        { name: "bankName", label: "Bank", required: true },
        { name: "accountNumber", label: "Account number", required: true, inputmode: "numeric" },
        { name: "accountName", label: "Account holder", required: true, wide: true },
        { name: "terms", label: "Payment rules", type: "textarea", wide: true, hint: "Shown under the bank account, after the due date." }
      ],
      onSave: saver((values) => service.saveSettings({ ...values, dueDays: Number(values.dueDays) || 0 }), "Invoice settings saved")
    });
  }

  function authorize(item) {
    const dialog = h("dialog", { class: "dialog", "aria-label": `Authorize ${item.client.name}` },
      h("div", { class: "dialog__head" }, h("h2", null, `Authorize ${item.client.name}`), ui.iconButton({ label: "Close", iconName: "close", onClick: () => dialog.close() })),
      h("div", { class: "dialog__body" },
        ui.details([["Price from the contract", h("strong", null, utils.formatRupiah(item.amount))], ["Period", period(item)], ["Bill to", item.company], ["Submitted by", `${service.nameOf(item.report.submittedById)}, ${utils.formatDateTime(new Date(item.report.submittedAt))}`],
          ["Report", outside(item.report.reportUrl, "Open report")], ["Note", item.report.note || "None"]]),
        h("h3", { class: "invoice-services__title" }, "Services on the invoice"), h("p", { class: "invoice-services" }, item.services || "None listed")),
      h("div", { class: "dialog__foot" }, h("p", { class: "form__message" }),
        ui.button({ label: "Send back", onClick: () => { dialog.close(); sendBackForm(item); } }),
        ui.button({ label: "Authorize", variant: "success", disabled: !item.company, onClick: () => { dialog.close(); act(service.authorize(item.report.id, item.amount), `${item.client.name} authorized`); } })));
    if (!item.company) dialog.querySelector(".form__message").textContent = "Finance must add the billing company first.";
    dialog.addEventListener("close", () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
  }

  function showInvoice(invoice) {
    const dialog = h("dialog", { class: "dialog dialog--invoice", "aria-label": `Invoice ${invoice.number || "preview"}` },
      h("div", { class: "dialog__head" }, h("h2", null, invoice.number || "Preview, not issued yet"), ui.iconButton({ label: "Close", iconName: "close", onClick: () => dialog.close() })),
      h("div", { class: "dialog__body invoice-desk", tabindex: "0" }, invoicePage.preview(invoice)),
      h("div", { class: "dialog__foot" }, ui.button({ label: "Close", onClick: () => dialog.close() }), invoice.number && ui.button({ label: "Download PDF", variant: "primary", onClick: () => download(invoice) })));
    dialog.addEventListener("close", () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
  }
  const download = (invoice) => invoicePage.download(invoice).catch(() => messageDialog({ title: "Not downloaded", text: "The PDF could not be made. Reload the page and try again." }));

  /* ---- Ready to invoice: green when every report is authorized, red when not ---- */
  function billCard(bill) {
    const create = () => {
      const result = service.issue(bill.month, bill.key, bill.total);
      act(result, "Invoice created");
      if (result.record && Creadix.config.mode !== "shared") showInvoice(service.get(result.record.id));
    };
    return h("article", { class: "panel bill" + (bill.ready ? " bill--ready" : "") },
      h("div", { class: "bill__main" },
        h("h3", null, bill.company),
        h("p", { class: "bill__clients" }, bill.items.map((item) => `${item.client.name}, ${period(item)}`).join("; ")),
        !bill.ready && h("ul", { class: "bill__blockers" }, bill.blockers.map((reason) => h("li", null, reason)))),
      h("div", { class: "bill__side" },
        h("p", { class: "bill__total" }, utils.formatRupiah(bill.total)),
        h("div", { class: "row" },
          small("Preview", () => showInvoice(service.draft(bill)), `Preview the invoice for ${bill.company}`),
          can.issueInvoice() ? ui.button({ label: bill.ready ? "Create invoice" : "Not ready", variant: bill.ready ? "success" : "danger", disabled: !bill.ready, onClick: create, "aria-label": `${bill.ready ? "Create invoice" : "Not ready"}: ${bill.company}` })
            : ui.badge(bill.ready ? { label: "Ready for Finance", tone: "success" } : { label: "Not ready", tone: "danger" }))));
  }

  function reportRow(item) {
    const { report, client } = item;
    const actions = [
      can.submitReport(client) && item.state !== "INVOICED" && (["WAITING_REPORT", "SENT_BACK"].includes(item.state) || (item.state === "SUBMITTED" && !can.authorizeInvoice())) && small(report ? "Change report" : "Submit report", () => reportForm(item), `${report ? "Change" : "Submit"} report for ${client.name}`),
      can.authorizeInvoice() && item.reportOnly && item.state === "SUBMITTED" && small("Send back", () => sendBackForm(item), `Send back ${client.name}`),
      can.authorizeInvoice() && !item.reportOnly && ["SUBMITTED", "CHANGED"].includes(item.state) && ui.button({ label: "Review", variant: "primary", class: "btn btn--primary btn--small", onClick: () => authorize(item), "aria-label": `Review ${client.name}` }),
      can.authorizeInvoice() && item.state === "AUTHORIZED" && small("Send back", () => sendBackForm(item), `Send back ${client.name}`),
      item.state !== "INVOICED" && !item.reportOnly && can.editBillTo() && small("Billing company", () => billingForm(item), `Billing company for ${client.name}`),
      item.state !== "INVOICED" && !item.reportOnly && can.submitReport(client) && small("Services", () => billingForm(item), `Services for ${client.name}`)
    ].filter(Boolean);
    const late = utils.today() > item.reportDue;
    const detail = item.state === "WAITING_REPORT" ? h("span", { class: late ? "text-warning" : "" }, `${late ? "Was due" : "Due"} ${service.REPORT_DAYS[0]} to ${utils.formatDate(item.reportDue)}`) : item.state === "SENT_BACK" ? report.reason : item.state === "AUTHORIZED" ? `By ${service.nameOf(report.decidedById)}, ${utils.formatDate(report.decidedAt.slice(0, 10))}` : item.state === "INVOICED" ? report.invoiceNumber : item.reason;
    return [
      twoLines(client.name, item.reportOnly ? "Paid every 3 months" : item.company || h("span", { class: "text-warning" }, "Billing company missing")),
      item.manager ? item.manager.name : muted("Not assigned"),
      item.reportOnly ? twoLines("No invoice this month", item.invoicedIn ? `Invoiced in ${utils.formatMonth(item.invoicedIn + "-01")}` : period(item)) : twoLines(utils.formatRupiah(item.amount), period(item)),
      report ? outside(report.reportUrl, "Open report", `Open ${client.name}'s report`) : muted("None"),
      twoLines(ui.badge(item.reportOnly && item.state === "SUBMITTED" ? { label: "Received", tone: "success" } : labels.invoiceReport[item.state]), detail),
      actions.length ? h("div", { class: "row" }, actions) : ""
    ];
  }

  /* Not before the server has confirmed the number */
  const confirmed = (invoice) => Creadix.config.mode !== "shared" || typeof invoice.rev === "number";

  function invoiceRow(invoice) {
    if (!confirmed(invoice)) return [twoLines("Saving...", utils.formatDate(invoice.date)), invoice.company, utils.formatRupiah(invoice.total), muted("Saving..."), ""];
    return [
      twoLines(invoice.number, utils.formatDate(invoice.date)),
      twoLines(invoice.company, invoice.lines.map((line) => line.client).join(", ")),
      twoLines(utils.formatRupiah(invoice.total), `Due ${utils.formatDate(invoice.dueDate)}`),
      twoLines(ui.badge(labels.invoice[invoice.shown]), invoice.status === "CANCELLED" ? invoice.cancelReason : invoice.paidDate ? `On ${utils.formatDate(invoice.paidDate)}` : `By ${invoice.issuedBy}`),
      h("div", { class: "row" },
        small("Preview", () => showInvoice(invoice), `Preview ${invoice.number}`),
        small("Download PDF", () => download(invoice), `Download ${invoice.number}`),
        can.issueInvoice() && invoice.status === "ISSUED" && small("Mark paid", () => confirmPaid(invoice), `Mark ${invoice.number} as paid`),
        can.authorizeInvoice() && invoice.status === "ISSUED" && small("Cancel", () => cancelForm(invoice), `Cancel ${invoice.number}`))
    ];
  }
  const confirmPaid = (invoice) => confirmDialog({ title: `Mark ${invoice.number} as paid?`, text: `${invoice.company} paid ${utils.formatRupiah(invoice.total)}. This cannot be undone here.`, confirmLabel: "Mark as paid", onConfirm: () => act(service.markPaid(invoice.id), "Invoice marked as paid") });

  function invoicesPage() {
    const months = service.months();
    if (!months.includes(month)) month = can.seeInvoices() ? service.oldestOpenMonth() : service.oldestMissingReport();
    const items = service.reports(month);
    const bills = can.seeInvoices() ? service.openBills() : [];
    const invoices = can.seeInvoices() ? service.list() : [];
    const section = (title, note, ...body) => h("section", { class: "invoice-section" }, h("h2", null, title), note && h("p", { class: "invoice-section__note" }, note), body);
    const reports = section("Reports", `Project Managers submit one report for each client between the ${service.REPORT_DAYS[0]}th and ${service.REPORT_DAYS[1]}nd of the month. Submit report is always open.`, items.length
      ? ui.table({ caption: "Reports for " + service.label(month), className: "invoice-reports", columns: ["Client", "Project Manager", "Price", "Report", "Status", "Actions"], rows: items.map(reportRow) })
      : emptyPanel({ title: "No reports this month", text: "Clients appear here once they have an active contract." }));
    const ready = can.seeInvoices() && section("Ready to invoice", can.issueInvoice() ? "Green means the reports are authorized and you can create the invoice. Red means something is still missing." : "Finance creates the invoice once it is green.", bills.length
      ? h("div", { class: "bills" }, bills.map(billCard)) : emptyPanel({ title: "No invoices waiting", text: utils.today() < "2027-01-01" ? "Invoices for January 2027 appear here from 1 Jan 2027." : "Everything so far has been invoiced." }));
    const issued = can.seeInvoices() && section("Invoices", null, invoices.length
      ? ui.table({ caption: "Invoices", className: "invoice-list", columns: ["Number", "Bill to", "Total", "Status", "Actions"], rows: invoices.map(invoiceRow) })
      : emptyPanel({ title: "No invoices yet", text: "Created invoices are listed here with their number, due date and PDF." }));
    return [
      ui.pageHead({ title: "Invoices", intro: can.seeInvoices() ? "Report, authorization, then invoice." : "Submit each client's report here. The invoice follows after authorization.",
        actions: h("div", { class: "row invoice-head" },
          ui.field({ label: "Month", value: month, options: months.map((value) => ({ value, label: service.label(value) })), onChange: (event) => { month = event.target.value; Creadix.refresh(); } }),
          can.invoiceSettings() && ui.button({ label: "Invoice settings", onClick: settingsForm })) }),
      can.invoiceSettings() && !service.settingsComplete() && ui.notice("Add the bank account in Invoice settings. Invoices cannot be created before that."),
      can.issueInvoice() ? [ready, reports, issued] : [reports, ready, issued]
    ].flat();
  }
  invoicesPage.resetFilters = () => { month = null; };
  return invoicesPage;
})();
