/* Figures for the Executive Overview. Returns plain data, no markup. */
Creadix.overviewService = (function () {
  const { store, utils, projectStatus, clientService, permissions } = Creadix;
  const RENEWAL_WINDOW = 60; // days, the first reminder in brief 6.2
  const DEADLINE_WINDOW = 7;
  const SEVERITY = ["DELAYED", "AT_RISK", "IN_PROGRESS", "NOT_STARTED", "COMPLETED"];
  const HEALTH_ORDER = ["AT_RISK", "NEEDS_ATTENTION", "HEALTHY"];
  const byDate = (key) => (a, b) => a[key].localeCompare(b[key]);

  function describe(task) {
    const project = store.byId("projects", task.projectId);
    return {
      ...task,
      project: project.name,
      client: store.byId("clients", project.clientId).name,
      assignee: (store.byId("users", task.assigneeId) || { name: "Not assigned" }).name,
      overdue: projectStatus.isOverdue(task),
      critical: projectStatus.isCritical(task)
    };
  }

  const retainerOn = (contracts, day) =>
    contracts.filter((contract) => clientService.contractState(contract, day) === "CURRENT")
      .reduce((sum, contract) => sum + (contract.monthlyRetainer || 0), 0);

  function business() {
    const clients = clientService.list({ status: "ACTIVE" });
    const contracts = clients.flatMap((client) => clientService.contractsFor(client.id));
    const nextMonth = utils.monthStart(1);
    const count = (status) => clientService.list({ status }).length;
    const renewals = clients
      .filter((client) => client.contract && client.contract.endDate && !clientService.isResolved(client.contract))
      .map((client) => ({ ...client.contract, client: client.name, followUp: store.byId("users", client.contract.followUpId) || client.manager, daysLeft: utils.daysUntil(client.contract.endDate) }))
      .filter((contract) => contract.daysLeft >= 0 && contract.daysLeft <= RENEWAL_WINDOW)
      .sort(byDate("endDate"));
    return {
      clients, renewals, renewalWindow: RENEWAL_WINDOW,
      onboarding: count("ONBOARDING"), pastClients: count("PAST_CLIENT"),
      retainer: retainerOn(contracts, utils.today()),
      nextMonth, retainerNextMonth: retainerOn(contracts, nextMonth),
      toWatch: clients.filter((client) => client.health && client.health.level !== "HEALTHY")
        .sort((x, y) => HEALTH_ORDER.indexOf(x.health.level) - HEALTH_ORDER.indexOf(y.health.level)),
      hasSampleHealth: clients.some((client) => client.health && client.health.sample),
      missingEndDate: clients.filter((client) => !client.contract || !client.contract.endDate).map((client) => client.name)
    };
  }

  function operations() {
    const projects = store.all("projects")
      .filter((project) => !project.closed && permissions.seeProject(project))
      .map((project) => ({ ...project, ...projectStatus.evaluate(project), client: store.byId("clients", project.clientId).name }))
      .sort((a, b) => SEVERITY.indexOf(a.status) - SEVERITY.indexOf(b.status) || a.dueDate.localeCompare(b.dueDate));
    const open = store.all("tasks").filter((task) => projectStatus.isOpen(task) && permissions.seeTask(task)).map(describe).sort(byDate("dueDate"));
    const overdue = open.filter((task) => task.overdue);
    const upcoming = open.filter((task) => { const days = utils.daysUntil(task.dueDate); return days >= 0 && days <= DEADLINE_WINDOW; });
    const approvals = store.where("approvals", { status: "PENDING" })
      .filter((approval) => permissions.seeTask(store.byId("tasks", approval.taskId)))
      .map((approval) => ({ ...approval, task: describe(store.byId("tasks", approval.taskId)), waiting: -utils.daysUntil(approval.requestedDate) }))
      .sort(byDate("requestedDate"));

    return {
      projects,
      statusCounts: SEVERITY.map((status) => ({ status, count: projects.filter((project) => project.status === status).length })).filter((entry) => entry.count),
      overdue, upcoming, deadlineWindow: DEADLINE_WINDOW,
      approvals, oldestApproval: approvals.length ? approvals[0].waiting : 0,
      attention: [
        ...overdue.filter((task) => task.critical).map((task) => ({ kind: "OVERDUE", task })),
        ...open.filter((task) => task.status === "BLOCKED").map((task) => ({ kind: "BLOCKER", task }))
      ],
      unassigned: open.filter((task) => !task.assigneeId).length,
      hasSamples: store.hasSamples(),
      workload: store.where("users", { status: "ACTIVE" })
        .map((user) => ({ label: user.name, open: open.filter((task) => task.assigneeId === user.id).length }))
        .sort((a, b) => b.open - a.open)
    };
  }

  return { business, operations };
})();
