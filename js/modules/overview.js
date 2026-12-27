/* Executive Overview. Takes figures from overviewService and lays them out. */
Creadix.pages = Creadix.pages || {};

Creadix.pages.overview = function () {
  const { h, ui, utils, store, overviewService, permissions: can } = Creadix;
  const { labels } = Creadix.data;
  const { plural } = utils;
  const business = overviewService.business();
  const operations = overviewService.operations();
  const DEADLINE_LIMIT = 4;
  const PROJECT_LIMIT = 8;

  const taskLink = (task) => h("a", { class: "text-link text-link--wrap", href: Creadix.router.href("tasks/" + task.id) }, task.title);
  const at = (span, node) => h("div", { "data-span": span }, node);
  const sample = () => ui.badge({ label: "Sample data" });
  const section = (title, tag, ...items) =>
    h("section", { class: "overview__section" }, h("div", { class: "overview__head" }, h("h2", null, title), tag), h("div", { class: "grid" }, items));
  const row = ({ title, detail, side }) =>
    h("li", null, h("div", null, h("p", { class: "rows__title" }, title), h("p", { class: "rows__detail" }, detail)), h("div", { class: "rows__side" }, side));
  const list = (items, emptyText) => items.length ? h("ul", { class: "rows" }, items) : h("p", { class: "panel__body rows__detail" }, emptyText);
  const countOf = (status) => operations.projects.filter((project) => project.status === status).length;

  /* Business */
  const nextRenewal = business.renewals[0];
  const twoLines = (main, detail) => h("div", null, h("span", { class: "cell-main" }, main), detail && h("span", { class: "cell-detail" }, detail));

  const contractDates = (contract) => {
    if (!contract || !contract.endDate) return h("span", { class: "cell-detail" }, "End date not set");
    if (utils.daysUntil(contract.endDate) < 0) return `Ended ${utils.formatDate(contract.endDate)}`;
    const upcoming = contract.startDate && utils.daysUntil(contract.startDate) > 0;
    return twoLines(`Ends ${utils.formatDate(contract.endDate)}`, upcoming && `Starts ${utils.formatDate(contract.startDate)}`);
  };
  const retainer = ({ monthlyRetainer, projectValue, billing }) => projectValue ? twoLines(utils.formatRupiah(projectValue), labels.billing.ONE_TIME) : twoLines(utils.formatRupiah(monthlyRetainer),
    billing === "QUARTERLY" ? `${utils.formatRupiah(monthlyRetainer * 3)} ${labels.billing.QUARTERLY}` : labels.billing.MONTHLY);

  const clients = ui.panel({ title: "Active clients", flush: true, body: ui.table({
    flush: true, caption: "Active clients", columns: ["Client", "Services", "Value", "Contract", "Google Drive"],
    rows: business.clients.map((client) => [
      h("a", { class: "text-link text-link--wrap", href: Creadix.router.href("clients/" + client.id) }, client.name),
      client.services.map((service) => service.label).join(", ") || "Not set",
      client.contract ? retainer(client.contract) : "Not set",
      contractDates(client.contract),
      client.driveUrl ? h("a", { class: "text-link", href: client.driveUrl, target: "_blank", rel: "noopener noreferrer", "aria-label": `Open ${client.name} folder in Google Drive` }, "Open folder") : "Not linked"
    ]) }) });

  const healthyCount = business.clients.length - business.toWatch.length;
  const health = ui.panel({ title: "Client health", actions: business.hasSampleHealth && sample(), flush: true, body: h("div", null,
    list(business.toWatch.map((client) =>
      row({ title: client.name, detail: client.health.reason, side: ui.badge(labels.health[client.health.level]) })), "Every active client is healthy."),
    business.toWatch.length > 0 && h("p", { class: "rows__more" }, `${plural(healthyCount, "other client")} healthy`)) });

  const renewals = ui.panel({ title: "Contract renewals", flush: true, body: h("div", null,
    list(business.renewals.map((contract) =>
      row({ title: contract.client, detail: `Ends ${utils.formatDate(contract.endDate)}, in ${plural(contract.daysLeft, "day")}. Follow-up: ${contract.followUp ? contract.followUp.name : "not assigned"}`,
        side: ui.badge(labels.renewal[contract.renewalStatus]) })), `No contracts end in the next ${business.renewalWindow} days.`),
    business.missingEndDate.length > 0 && h("p", { class: "rows__more" }, `End date not set: ${business.missingEndDate.join(", ")}. Reminders start once it is added.`)) });

  /* Operations */
  const criticalOverdue = operations.overdue.filter((task) => task.critical).length;

  const statusSplit = h("div", { class: "split" },
    h("div", { class: "split__bar", "aria-hidden": "true" }, operations.statusCounts.map(({ status, count }) =>
      h("div", { class: `split__part tone-${labels.project[status].tone}`, style: { flex: count }, title: `${labels.project[status].label}: ${count}` }))),
    h("ul", { class: "split__key", "aria-label": "Active projects by status" }, operations.statusCounts.map(({ status, count }) =>
      h("li", null, h("span", { class: `split__dot tone-${labels.project[status].tone}` }), labels.project[status].label, h("b", null, String(count))))));

  const projects = ui.panel({ title: "Project performance", flush: true, body: h("div", null, statusSplit, ui.table({
    flush: true, caption: "Active projects", columns: ["Project", "Progress", "Deadline", "Status"],
    rows: operations.projects.slice(0, PROJECT_LIMIT).map((project) => [
      h("div", { class: "project-name" }, twoLines(h("a", { class: "text-link text-link--wrap", href: Creadix.router.href("projects/" + project.id) }, project.name), project.client)),
      ui.progress(project.progress, project.name + " progress"),
      h("span", { class: "project-date" }, utils.formatDate(project.dueDate)),
      h("div", { class: "badges" }, ui.badge(labels.project[project.status]), project.flags.map((flag) => ui.badge(labels.flag[flag])))
    ]) }),
    operations.projects.length > PROJECT_LIMIT && h("p", { class: "rows__more" }, `${operations.projects.length - PROJECT_LIMIT} more. `, h("a", { class: "text-link", href: Creadix.router.href("projects") }, "See all projects"))) });

  const attention = ui.panel({ title: "Needs attention", flush: true, body: list(operations.attention.map(({ kind, task }) =>
    row({
      title: taskLink(task),
      detail: `${kind === "BLOCKER" ? task.blockedReason + ". " : ""}${task.client}, ${task.assignee}`,
      side: ui.badge(kind === "BLOCKER" ? { label: "Blocked", tone: "warning" } : { label: utils.formatDue(task.dueDate), tone: "danger" })
    })), "No critical delays or blockers.") });

  const busiest = Math.max(1, ...operations.workload.map((person) => person.open));
  const workload = ui.panel({ title: "Team workload", flush: true, body: h("div", { class: "load" },
    h("ul", { "aria-label": "Open tasks per person" }, operations.workload.filter((person) => person.open).map((person) =>
      h("li", { class: "load__row", title: `${person.label}: ${plural(person.open, "open task")}` },
        h("span", null, person.label),
        h("span", { class: "load__track" }, h("span", { class: "load__bar", style: { width: (person.open / busiest) * 100 + "%" } })),
        h("span", { class: "load__value" }, String(person.open))))),
    h("p", { class: "load__foot" }, `Open tasks per person${operations.unassigned ? `, plus ${operations.unassigned} not assigned` : ""}. Task count alone does not measure performance.`)) });

  const approvals = ui.panel({ title: "Pending approvals", flush: true, body: list(operations.approvals.map(({ task, stage, waiting }) =>
    row({ title: taskLink(task), detail: `${task.client}, ${waiting ? "waiting " + plural(waiting, "day") : "sent today"}`, side: ui.badge(labels.approvalStage[stage]) })), "Nothing is waiting for approval.") });

  const more = operations.upcoming.length - DEADLINE_LIMIT;
  const deadlines = ui.panel({ title: "Upcoming deadlines", flush: true, body: h("div", null,
    list(operations.upcoming.slice(0, DEADLINE_LIMIT).map((task) =>
      row({ title: taskLink(task), detail: `${task.client}, ${task.assignee}`, side: utils.formatDue(task.dueDate) })), "Nothing is due in the next 7 days."),
    more > 0 && h("p", { class: "rows__more" }, `${more} more in the next ${operations.deadlineWindow} days`)) });

  const news = ui.panel({ title: "Latest team updates", flush: true, body: list(Creadix.activity.latestProjectNews(6).map((entry) =>
    row({ title: entry.action, detail: h("span", null, `${entry.user}, `, h("a", { class: "text-link text-link--wrap", href: Creadix.router.href("projects/" + entry.projectId) }, entry.project.name)), side: utils.formatDateTime(new Date(entry.at)) })),
    "Reports from Project Managers and the team appear here.") });

  const nextNote = business.retainerNextMonth === business.retainer ? "Same next month"
    : `${utils.formatRupiah(business.retainerNextMonth)} in ${utils.formatMonth(business.nextMonth)}`;

  return [
    ui.pageHead({ title: "Executive Overview", greeting: utils.greeting(store.currentUser().name.split(" ")[0]), intro: utils.formatDate(utils.today()) }),
    operations.hasSamples && can.runsEverything() && ui.notice("Clients, retainers, contract dates and team names are real. Projects, tasks, approvals and health ratings the prototype came with are made-up samples. Clear them from the profile menu when you are ready."),
    h("div", { class: "overview" },
      can.seeBusiness() && section("Business", null,
        at(3, ui.metric({ label: "Active clients", value: String(business.clients.length), note: `${business.onboarding} onboarding, ${business.pastClients} past` })),
        at(3, ui.metric({ label: "Monthly retainer", value: utils.formatRupiah(business.retainer), note: nextNote })),
        at(3, ui.metric({ label: "Contract renewals", value: String(business.renewals.length), note: nextRenewal ? `Next in ${plural(nextRenewal.daysLeft, "day")}` : `None in ${business.renewalWindow} days` })),
        at(3, ui.metric({ label: "Clients to watch", value: String(business.toWatch.length), note: business.hasSampleHealth ? "Includes sample data" : `Out of ${business.clients.length} active` })),
        at(12, clients), at(6, renewals), at(6, health)),
      can.seeOperations() && section("Operations", operations.hasSamples && ui.badge({ label: "Includes sample data" }),
        at(3, ui.metric({ label: "Active projects", value: String(operations.projects.length), note: `${countOf("DELAYED")} delayed, ${countOf("AT_RISK")} at risk` })),
        at(3, ui.metric({ label: "Overdue tasks", value: String(operations.overdue.length), note: `${criticalOverdue} high or urgent` })),
        at(3, ui.metric({ label: "Pending approvals", value: String(operations.approvals.length), note: operations.approvals.length ? `Oldest is ${plural(operations.oldestApproval, "day")}` : "Nothing waiting" })),
        at(3, ui.metric({ label: "Due in 7 days", value: String(operations.upcoming.length), note: "Open tasks" })),
        at(8, projects), at(4, h("div", { class: "stack" }, attention, deadlines)), at(6, workload), at(6, approvals), at(12, news)))
  ];
};
