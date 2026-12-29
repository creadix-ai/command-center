/* Client Management: the list, and one page per client. */
Creadix.pages = Creadix.pages || {};

Creadix.pages.clients = (function () {
  const { h, ui, utils, store, router, permissions: can, formDialog, clientService: service, activity } = Creadix;
  const { labels, services: catalogue } = Creadix.data;
  const { plural } = utils;
  const filters = { text: "", status: "", manager: "", service: "", end: "" };

  const { at, twoLines, muted, outside, small, choices, people, done, saver } = Creadix.helpers;
  const managers = () => people(["PROJECT_MANAGER"]);

  const contractValue = (contract) => {
    if (!contract) return muted("Not set");
    if (contract.projectValue) return twoLines(utils.formatRupiah(contract.projectValue), labels.billing.ONE_TIME);
    return twoLines(utils.formatRupiah(contract.monthlyRetainer),
      contract.billing === "QUARTERLY" ? `${utils.formatRupiah(contract.monthlyRetainer * 3)} ${labels.billing.QUARTERLY}` : labels.billing.MONTHLY);
  };
  const contractEnd = (contract) => {
    if (!contract || !contract.endDate) return muted("Not set");
    const days = utils.daysUntil(contract.endDate);
    return twoLines(h("span", { class: "nowrap" }, utils.formatDate(contract.endDate)), days < 0 ? "Ended" : days === 0 ? "Ends today" : `In ${plural(days, "day")}`);
  };

  /* ---- Forms ---- */

  function clientForm(client) {
    formDialog({
      title: client ? `Edit ${client.name}` : "Add client",
      intro: client ? null : "New clients start in Onboarding. They become active once all seven requirements are complete.",
      submitLabel: client ? "Save changes" : "Add client",
      values: client ? { ...client, services: client.services.map((entry) => entry.service) } : {},
      fields: [
        { name: "name", label: "Client name", required: true },
        { name: "code", label: "Client code", required: true, hint: "Used in folder and file names, such as SOUTH." },
        { name: "managerId", label: "Project Manager", options: [{ value: "", label: "Not assigned" }, ...managers()] },
        { name: "contactName", label: "Contact person" },
        { name: "contactEmail", label: "Contact email", type: "email" },
        { name: "contactPhone", label: "Contact phone", type: "tel" },
        { name: "services", label: "Services", type: "checks", options: catalogue.map(({ code, name }) => ({ value: code, label: name })) },
        { name: "driveUrl", label: "Google Drive folder link", type: "url", wide: true },
        { name: "notes", label: "Internal notes", type: "textarea", wide: true }
      ],
      onSave: (values) => {
        const result = service.saveClient(client ? client.id : null, values);
        if (result.errors) return result;
        if (!client) router.go("clients/" + result.record.id);
        done(client ? "Changes saved" : "Client added");
        return result;
      }
    });
  }

  function statusForm(client) {
    const options = service.nextStatuses(client.status).map((value) => ({ value, label: labels.client[value].label }));
    formDialog({
      title: "Change status",
      intro: `${client.name} is ${labels.client[client.status].label.toLowerCase()} now. Moving to past clients keeps every record.`,
      submitLabel: "Change status", values: { status: options[0].value },
      fields: [{ name: "status", label: "New status", options, wide: true }],
      onSave: saver(({ status }) => service.setStatus(client.id, status), "Status changed")
    });
  }

  function contractForm(client, contract, preset = {}) {
    const price = can.editPrice();
    const terms = contract && { type: contract.projectValue ? "PROJECT" : "RETAINER", amount: contract.projectValue || contract.monthlyRetainer, billing: contract.billing };
    formDialog({
      intro: price ? null : `The price is ${utils.formatRupiah(terms.amount)}. Only a Founder can change it.`,
      title: contract ? "Edit contract" : "Add contract",
      submitLabel: contract ? "Save changes" : "Add contract",
      values: contract ? { ...contract, type: contract.projectValue ? "PROJECT" : "RETAINER", amount: contract.projectValue || contract.monthlyRetainer }
        : { type: "RETAINER", billing: "MONTHLY", renewalStatus: "UPCOMING", followUpId: client.managerId, ...preset },
      fields: [
        price && { name: "type", label: "Contract type", options: [{ value: "RETAINER", label: "Monthly retainer" }, { value: "PROJECT", label: "One-time project" }] },
        price && { name: "amount", label: "Amount", type: "money", required: true, hint: "Per month for a retainer, in total for a project." },
        price && { name: "billing", label: "Retainer is paid", options: [{ value: "MONTHLY", label: "Every month" }, { value: "QUARTERLY", label: "Every 3 months" }] },
        { name: "contractUrl", label: "Contract or SOW link", type: "url" },
        { name: "startDate", label: "Start date", type: "date" },
        { name: "endDate", label: "End date", type: "date", hint: "Reminders come 60, 30 and 7 days before." },
        { name: "invoiceDate", label: "Latest invoice date", type: "date" },
        { name: "paymentStatus", label: "Payment status", options: [{ value: "", label: "Not set" }, ...choices("payment")] },
        { name: "renewalStatus", label: "Renewal status", options: choices("renewal") },
        { name: "followUpId", label: "Renewal follow-up", options: [{ value: "", label: "Not assigned" }, ...people(["OPERATIONAL_MANAGER", "PROJECT_MANAGER", "FOUNDER"])] }
      ].filter(Boolean),
      onSave: saver((values) => service.saveContract(contract ? contract.id : null, client.id, price ? values : { ...values, ...terms }), contract ? "Contract saved" : "Contract added")
    });
  }

  function healthForm(client) {
    const real = client.health && !client.health.sample ? client.health : { level: client.health ? client.health.level : "HEALTHY" };
    formDialog({
      title: "Update client health", submitLabel: "Save health", values: real,
      intro: "Consider payment, delivery, open issues, client feedback, approvals and contract renewal.",
      fields: [
        { name: "level", label: "Health", options: choices("health"), wide: true },
        { name: "reason", label: "Reason", type: "textarea", required: true, wide: true }
      ],
      onSave: saver((values) => service.saveHealth(client.id, values), "Client health saved")
    });
  }

  function meetingForm(client, meeting) {
    formDialog({
      title: meeting ? "Edit meeting" : "Add meeting", submitLabel: meeting ? "Save changes" : "Add meeting", values: meeting || { date: utils.today() },
      fields: [
        { name: "topic", label: "Topic", required: true },
        { name: "date", label: "Date", type: "date", required: true },
        { name: "notes", label: "Key decisions", type: "textarea", wide: true },
        { name: "minutesUrl", label: "Link to the minutes", type: "url", wide: true }
      ],
      onSave: saver((values) => service.saveMeeting(meeting ? meeting.id : null, client.id, values), meeting ? "Meeting saved" : "Meeting added")
    });
  }

  /* ---- List ---- */

  function listPage() {
    const count = h("p", { class: "result-count", role: "status" });
    const results = h("div");

    function paint() {
      const clients = service.list(filters);
      const total = store.all("clients").filter(can.seeClient).length;
      const filtered = Object.values(filters).some(Boolean);
      count.textContent = filtered ? `${clients.length} of ${plural(total, "client")}` : plural(total, "client");
      results.replaceChildren(clients.length ? ui.table({
        caption: "Clients", className: "table-wrap--trim", columns: ["Client", "Services", "Project Manager", "Value", "Contract end", "Health", "Status"],
        rows: clients.map((client) => [
          twoLines(h("a", { class: "text-link text-link--wrap", href: router.href("clients/" + client.id) }, client.name), client.code),
          client.services.map((entry) => entry.label).join(", ") || muted("Not set"),
          client.manager ? client.manager.name : muted("Not assigned"),
          contractValue(client.contract), contractEnd(client.contract),
          client.health ? twoLines(ui.badge(labels.health[client.health.level]), client.health.sample && "Sample") : muted("Not rated"),
          ui.badge(labels.client[client.status])
        ])
      }) : h("div", { class: "panel panel__body" }, ui.empty({
        title: "No clients match", text: "Change the search or clear the filters.",
        action: ui.button({ label: "Clear filters", onClick: () => { Object.keys(filters).forEach((key) => { filters[key] = ""; }); Creadix.refresh(); } })
      })));
    }

    const filter = (key, label, options) =>
      ui.field({ label, value: filters[key], options: [{ value: "", label: "All" }, ...options], onChange: (event) => { filters[key] = event.target.value; paint(); } });

    paint();
    return [
      ui.pageHead({ title: "Clients", intro: "Every client, who looks after them and where the contract stands.", actions: can.addClient() && ui.button({ label: "Add client", variant: "primary", onClick: () => clientForm() }) }),
      h("div", { class: "filters", role: "search", "aria-label": "Filter clients" },
        ui.field({ label: "Search", type: "search", value: filters.text, placeholder: "Name, code or contact", onInput: (event) => { filters.text = event.target.value; paint(); } }),
        filter("status", "Status", choices("client")),
        filter("manager", "Project Manager", [...managers(), { value: "none", label: "Not assigned" }]),
        filter("service", "Service", catalogue.map(({ code, name }) => ({ value: code, label: name }))),
        filter("end", "Contract end", [{ value: "30", label: "Within 30 days" }, { value: "60", label: "Within 60 days" }, { value: "100", label: "Within 100 days" }, { value: "ended", label: "Already ended" }, { value: "none", label: "Not set" }])),
      count, results
    ];
  }

  /* ---- One client ---- */

  const sampleNote = (records) => records.some((record) => record.sample) && ui.notice("Projects and tasks marked Sample are made up.");

  function onboardingPanel(client) {
    const progress = service.onboarding(client);
    const HINTS = { contract: "Add a contract first", contact: "Add a contact person with an email or phone first", services: "Choose at least one service first", manager: "Assign a Project Manager first", drive: "Add the Google Drive link first" };
    return ui.panel({
      title: "Onboarding", actions: h("span", { class: "muted" }, `${progress.done} of ${progress.total} complete`), body: h("div", null,
        h("ul", { class: "steps" }, progress.items.map((item) => h("li", null,
          h("label", { class: "check" },
            h("input", { type: "checkbox", checked: item.done, disabled: !item.available || !can.editClient(client), "data-step": item.key, onChange: (event) => {
              service.setRequirement(client.id, item.key, event.target.checked);
              done(event.target.checked ? "Step completed" : "Step reopened");
              document.querySelector(`[data-step="${item.key}"]`)?.focus();
            } }),
            h("span", null, item.label, !item.available && h("span", { class: "cell-detail" }, HINTS[item.needs])))))),
        h("div", { class: "steps__foot" },
          ui.button({ label: "Activate client", variant: "primary", disabled: !progress.complete || !can.editClient(client), onClick: () => { const result = service.setStatus(client.id, "ACTIVE"); done(result.errors ? result.errors.status : `${client.name} is now active`); } }),
          !progress.complete && h("p", { class: "muted" }, "Available when all seven are complete.")))
    });
  }

  function overviewTab(client) {
    const work = service.work(client.id);
    const { contract, health } = client;
    const log = activity.forClient(client.id).slice(0, 6);
    return h("div", { class: "grid" },
      client.status === "ONBOARDING" && at(12, onboardingPanel(client)),
      can.seeOperations() && at(3, ui.metric({ label: "Active projects", value: String(work.activeProjects.length), note: work.projects.some((project) => project.sample) ? "Includes samples" : "Now" })),
      can.seeOperations() && at(3, ui.metric({ label: "Open tasks", value: String(work.openTasks), note: work.projects.some((project) => project.sample) ? "Includes samples" : "Now" })),
      can.seeOperations() && at(3, ui.metric({ label: "Overdue tasks", value: String(work.overdueTasks), note: work.projects.some((project) => project.sample) ? "Includes samples" : "Now" })),
      can.seeOperations() && at(3, ui.metric({ label: "Pending approvals", value: String(work.pendingApprovals), note: work.projects.some((project) => project.sample) ? "Includes samples" : "Now" })),
      at(6, ui.panel({ title: "Client information", actions: can.editClient(client) && small("Edit", () => clientForm(client), "Edit client information"), body: ui.details([
        ["Client code", client.code],
        ["Project Manager", client.manager && client.manager.name],
        ["Services", client.services.map((entry) => entry.label).join(", ")],
        ["Contact person", client.contactName],
        ["Email", client.contactEmail && h("a", { class: "text-link text-link--wrap", href: "mailto:" + client.contactEmail }, client.contactEmail)],
        ["Phone", client.contactPhone],
        ["Internal notes", client.notes]
      ]) })),
      at(6, ui.panel({ title: "Contract summary", actions: can.editContract(client) && (contract ? small("Edit", () => contractForm(client, contract), "Edit contract") : can.editPrice() && small("Add contract", () => contractForm(client))),
        body: contract ? contractDetails(contract) : ui.empty({ title: "No contract yet", text: "Add the value and dates to start renewal reminders." }) })),
      at(6, ui.panel({ title: "Client health", actions: can.editClient(client) && small("Update", () => healthForm(client), "Update client health"), body: health
        ? h("div", { class: "health" }, h("div", { class: "row" }, ui.badge(labels.health[health.level]), health.sample && ui.badge({ label: "Sample data" })), h("p", null, health.reason))
        : ui.empty({ title: "Not rated yet", text: "Set the health and the reason behind it." }) })),
      at(6, ui.panel({ title: "Recent changes", flush: true, body: log.length
        ? h("ul", { class: "rows" }, log.map((entry) => h("li", null, h("div", null, h("p", { class: "rows__title" }, entry.action), h("p", { class: "rows__detail" }, `${entry.user}, ${utils.formatDateTime(new Date(entry.at))}`)))))
        : h("div", { class: "panel__body" }, ui.empty({ title: "No changes yet", text: "Edits to this client are recorded here with the name and time." })) })));
  }

  const contractDetails = (contract) => {
    const followUp = store.byId("users", contract.followUpId) || store.byId("users", (store.byId("clients", contract.clientId) || {}).managerId);
    const next = service.reminders(contract).find((reminder) => utils.daysUntil(reminder.date) >= 0);
    return ui.details([
      [contract.projectValue ? "Project value" : "Monthly retainer", contractValue(contract)],
      ["Start date", contract.startDate && utils.formatDate(contract.startDate)],
      ["End date", contract.endDate && contractEnd(contract)],
      ["Payment", contract.paymentStatus && ui.badge(labels.payment[contract.paymentStatus])],
      ["Latest invoice", contract.invoiceDate && utils.formatDate(contract.invoiceDate)],
      ["Renewal", ui.badge(labels.renewal[contract.renewalStatus])],
      ["Follow-up", followUp && followUp.name],
      contract.endDate && !service.isResolved(contract) && next && ["Next reminder", `${utils.formatDate(next.date)}, ${next.days} days before the end`],
      ["Contract or SOW", contract.contractUrl && outside(contract.contractUrl, "Open contract")]
    ].filter(Boolean));
  };

  function projectsTab(client) {
    const { projects } = service.work(client.id);
    return h("div", null, sampleNote(projects), projects.length ? ui.table({
      caption: "Projects", columns: ["Project", "Progress", "Deadline", "Status"],
      rows: projects.map((project) => [twoLines(h("a", { class: "text-link text-link--wrap", href: router.href("projects/" + project.id) }, project.name), project.sample && "Sample"), ui.progress(project.progress, project.name + " progress"), utils.formatDate(project.dueDate),
        h("div", { class: "badges" }, ui.badge(labels.project[project.status]), project.flags.map((flag) => ui.badge(labels.flag[flag])))])
    }) : h("div", { class: "panel panel__body" }, ui.empty({ title: "No projects", text: "Projects for this client will be listed here." })));
  }

  function tasksTab(client) {
    const tasks = service.work(client.id).tasks.filter((task) => !can.isArchived(task));
    return h("div", null, sampleNote(tasks), tasks.length ? ui.table({
      caption: "Tasks", columns: ["Task", "Project", "Assignee", "Deadline", "Status"],
      rows: tasks.map((task) => [twoLines(h("a", { class: "text-link text-link--wrap", href: router.href("tasks/" + task.id) }, task.title), task.sample && "Sample"), task.project, task.assignee, task.status === "COMPLETED" ? utils.formatDate(task.dueDate) : utils.formatDue(task.dueDate), ui.badge(labels.task[task.status])])
    }) : h("div", { class: "panel panel__body" }, ui.empty({ title: "No tasks", text: "Tasks from this client's projects will be listed here." })));
  }

  function contractsTab(client) {
    const contracts = service.contractsFor(client.id);
    const latest = contracts[0];
    const preset = latest && latest.endDate ? { startDate: utils.addDays(latest.endDate, 1), amount: latest.monthlyRetainer || null, billing: latest.billing === "QUARTERLY" ? "QUARTERLY" : "MONTHLY" } : {};
    return h("div", null,
      h("div", { class: "tab-head" }, h("h2", null, "Contracts"), can.editPrice() && ui.button({ label: "Add contract", variant: "primary", onClick: () => contractForm(client, null, preset) })),
      contracts.length ? h("div", { class: "grid" }, contracts.map((contract) => {
        const state = service.contractState(contract);
        const name = contract.endDate ? `${contract.projectValue ? "Project" : "Retainer"} to ${utils.formatDate(contract.endDate)}` : `${contract.projectValue ? "Project" : "Retainer"}, no end date`;
        return at(6, ui.panel({ title: name, actions: h("div", { class: "row" }, ui.badge(labels.contractState[state]), can.editContract(client) && small("Edit", () => contractForm(client, contract), "Edit " + name)), body: contractDetails(contract) }));
      })) : h("div", { class: "panel panel__body" }, ui.empty({ title: "No contract yet", text: "Add the value and dates to start renewal reminders." })));
  }

  function meetingsTab(client) {
    const meetings = service.meetingsFor(client.id);
    return h("div", null,
      h("div", { class: "tab-head" }, h("h2", null, "Meetings and minutes"), can.editClient(client) && ui.button({ label: "Add meeting", variant: "primary", onClick: () => meetingForm(client) })),
      meetings.length ? ui.table({
        caption: "Meetings", columns: ["Topic", "Date", "Key decisions", "Minutes file name", "Minutes", "Change"],
        rows: meetings.map((meeting) => [meeting.topic, utils.formatDate(meeting.date), h("span", { class: "pre" }, meeting.notes || muted("None")), h("span", { class: "break" }, service.minutesName(meeting)),
          meeting.minutesUrl ? outside(meeting.minutesUrl, "Open minutes", `Open minutes for ${meeting.topic}`) : muted("Not linked"), can.editClient(client) ? small("Edit", () => meetingForm(client, meeting), "Edit " + meeting.topic) : ""])
      }) : h("div", { class: "panel panel__body" }, ui.empty({ title: "No meetings yet", text: "Record the date, topic and decisions, and link the minutes in Google Drive." })));
  }

  const reportsTab = () => h("div", { class: "panel panel__body" }, ui.empty({ title: "Reports are coming soon", text: "Monthly reports for this client will appear here once the Reports module is built." }));

  function driveTab(client) {
    const { root, folders } = service.driveFolders(client);
    return h("div", { class: "grid" },
      at(6, ui.panel({ title: "Client folder", body: client.driveUrl
        ? ui.empty({ title: "Folder linked", text: "Opens in Google Drive with your own access.", action: h("a", { class: "btn btn--secondary", href: client.driveUrl, target: "_blank", rel: "noopener noreferrer" }, "Open in Google Drive") })
        : ui.empty({ title: "No folder linked", text: "Paste the client's Google Drive link.", action: can.editClient(client) && ui.button({ label: "Add link", onClick: () => clientForm(client) }) }) })),
      at(6, ui.panel({ title: "Standard folders for this client", body: h("div", null,
        h("p", { class: "muted" }, "Based on the services above. This is the structure to set up. The app does not check Google Drive yet."),
        h("ul", { class: "folders" }, h("li", null, h("strong", null, root)), folders.map((folder) => h("li", { class: "folders__sub" }, folder)))) })));
  }

  const historyTab = (client) => Creadix.historyPanel(activity.forClient(client.id), { empty: { title: "No changes yet", text: "Every change to this client and its projects is recorded here, also what is removed." } });

  const TABS = [
    ["overview", "Overview", overviewTab], ["projects", "Projects", projectsTab], ["tasks", "Tasks", tasksTab], ["contracts", "Contracts", contractsTab],
    ["meetings", "Meetings", meetingsTab], ["reports", "Reports", reportsTab], ["drive", "Google Drive", driveTab], ["history", "History", historyTab]
  ];

  /* Finance works with contracts and payments only */
  const tabsFor = () => can.seeOperations() ? TABS : TABS.filter(([name]) => ["overview", "contracts", "history"].includes(name));

  function clientPage(id, tab) {
    const back = h("a", { class: "back-link", href: router.href("clients") }, "All clients");
    const client = service.get(id);
    if (!client) return [back, ui.pageHead({ title: "Client not found" }), h("div", { class: "panel panel__body" }, ui.empty({ title: "This client is not in the list", text: "The link may be old, the client may have been added in another browser, or someone else looks after them." }))];
    const [key, , view] = tabsFor().find(([name]) => name === tab) || TABS[0];
    return [
      back,
      ui.pageHead({ title: client.name, intro: ui.badge(labels.client[client.status]), actions: can.editClient(client) && h("div", { class: "row" },
        ui.button({ label: "Change status", onClick: () => statusForm(client) }), ui.button({ label: "Edit client", variant: "primary", onClick: () => clientForm(client) })) }),
      ui.tabs(client.name, tabsFor().map(([name, label]) => ({ label, href: router.href(`clients/${client.id}${name === "overview" ? "" : "/" + name}`), current: name === key }))),
      view(client)
    ];
  }

  const page = (item, recordId, tab) => recordId ? clientPage(recordId, tab) : listPage();
  page.resetFilters = () => Object.keys(filters).forEach((key) => { filters[key] = ""; });
  Object.assign(page, { contractForm, contractValue, contractEnd }); // also used by the Contracts page
  return page;
})();
