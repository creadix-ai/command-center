/* Who sees what and may do what (brief 4.2 and 8.1). In the prototype this only
   shapes the screens: anyone holding the files can read all the data. Real
   protection needs sign-in and checks in the future backend. */
Creadix.permissions = (function () {
  const { store } = Creadix;
  const HIDDEN_PAGES = {
    OPERATIONAL_MANAGER: ["settings"],
    PROJECT_MANAGER: ["settings"],
    CREATIVE: ["clients", "contracts", "invoices", "reports", "settings"],
    FREELANCER: ["clients", "contracts", "invoices", "reports", "settings", "team"],
    FINANCE: ["projects", "tasks", "approvals", "team", "settings"]
  };

  const INVOICE_FOUNDER = "USR-001"; // the Founder who authorizes invoices, together with Operations

  const me = () => store.currentUser();
  const is = (...roles) => roles.includes(me().role);
  const runsEverything = () => is("FOUNDER", "OPERATIONAL_MANAGER");
  const manages = (record) => is("PROJECT_MANAGER") && record.managerId === me().id;
  const projectOf = (task) => store.byId("projects", task.projectId);

  const leadsProject = (project) => runsEverything() || manages(project);
  /* Me, or someone whose work I direct */
  const mine = (userId) => { const user = store.byId("users", userId); return Boolean(user) && (user.id === me().id || user.leadId === me().id); };
  const myTeam = () => store.where("users", { status: "ACTIVE" }).filter((user) => user.leadId === me().id);

  function seeTask(task) {
    const project = projectOf(task);
    if (!project || is("FINANCE")) return false;
    return leadsProject(project) || manages(store.byId("clients", project.clientId)) || mine(task.assigneeId)
      || store.where("taskComments", { taskId: task.id }).some((comment) => comment.mentions.includes(me().id));
  }
  /* Someone mentioned on a deliverable can open its project, as with tasks */
  const mentionedOn = (project) => store.where("deliverableComments", { projectId: project.id }).some((comment) => comment.mentions.includes(me().id));
  const seeProject = (project) => !is("FINANCE")
    && (mentionedOn(project) || leadsProject(project) || manages(store.byId("clients", project.clientId)) || store.where("tasks", { projectId: project.id }).some(seeTask));
  const seeClient = (client) => runsEverything() || is("FINANCE") || manages(client)
    || (is("PROJECT_MANAGER") && store.where("projects", { clientId: client.id }).some(manages));

  /* In Google Drive since 30 days after completion. No longer changed here. */
  const isArchived = (task) => store.where("taskArchives", { taskId: task.id }).some((entry) => entry.archivedAt);

  return {
    isArchived,
    seePage: (id) => !(HIDDEN_PAGES[me().role] || []).includes(id),
    seeBusiness: () => runsEverything() || is("PROJECT_MANAGER", "FINANCE"),
    seeOperations: () => !is("FINANCE"),
    seeClient, seeProject, seeTask, runsEverything, myTeam,

    addClient: () => is("FOUNDER", "OPERATIONAL_MANAGER", "PROJECT_MANAGER"),
    editClient: (client) => runsEverything() || manages(client),
    editContract: (client) => runsEverything() || manages(client) || is("FINANCE"),
    /* Prices come only from the Founders. Decided on 29 Dec 2026 */
    editPrice: () => is("FOUNDER"),
    submitReport: (client) => runsEverything() || manages(client),
    isInvoiceApprover: (user) => user.role === "OPERATIONAL_MANAGER" || user.id === INVOICE_FOUNDER,
    authorizeInvoice: () => is("OPERATIONAL_MANAGER") || me().id === INVOICE_FOUNDER,
    seeInvoices: () => runsEverything() || is("FINANCE"),
    issueInvoice: () => is("FINANCE"),
    invoiceSettings: () => is("FOUNDER"),
    /* Billing company and address: Finance only. Decided on 29 Dec 2026 */
    editBillTo: () => is("FINANCE"),
    addProject: () => is("FOUNDER", "OPERATIONAL_MANAGER", "PROJECT_MANAGER"),
    addProjectFor: (client) => runsEverything() || manages(client),
    leadsProject,
    postUpdate: (project) => leadsProject(project) || store.where("tasks", { projectId: project.id }).some((task) => mine(task.assigneeId)),
    updateTask: (task) => !isArchived(task) && (leadsProject(projectOf(task)) || mine(task.assigneeId)),
    /* The design lead can pass tasks between himself and his team */
    delegateTask: (task) => !isArchived(task) && !leadsProject(projectOf(task)) && myTeam().length > 0 && mine(task.assigneeId),
    verifyProject: (project) => is("FOUNDER") || manages(project),
    closeProject: runsEverything
  };
})();
