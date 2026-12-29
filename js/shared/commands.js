/* Every change a person can make, in one list. The dashboard runs a change at
   once for speed and sends it here by name. The server repeats it with its own
   records: check() decides whether the person may do it and keeps only the
   fields that belong to it. Nothing the browser sends is trusted. */
Creadix.commands = (function () {
  const { store, permissions: can, clientService, taskService, projectService, invoiceService, calendarService } = Creadix;
  const { labels, services, taskTemplates, onboardingRequirements } = Creadix.data;

  function refuse(message) { const error = new Error(message); error.refused = true; throw error; }
  const allow = (condition) => { if (!condition) refuse("Your role does not allow this."); };
  const found = (record) => record || refuse("This record no longer exists, or is not yours to see.");
  const client = (id) => found(clientService.get(id));
  const project = (id) => found(projectService.get(id));
  const task = (id) => found(taskService.get(id));
  const open = (item) => { if (item.closed) refuse("This project is closed. Reopen it first."); return item; };
  /* A task that can still be changed */
  const live = (current) => { open(current.project); if (can.isArchived(current)) refuse("This task is in the archive and can no longer be changed."); };
  const ownedBy = (entity, id, key, parentId) => { if (id && found(store.byId(entity, id))[key] !== parentId) refuse("This record belongs somewhere else."); return id || null; };

  /* ---- Field types ---- */
  const text = (max) => (value) => { if (typeof value !== "string") refuse("Unexpected text."); const clean = value.trim(); if (clean.length > max) refuse(`Keep text under ${max} characters.`); return clean || null; };
  const oneOf = (...values) => (value) => values.includes(value) ? value : refuse("Unexpected choice.");
  const codeOf = (group) => oneOf(...Object.keys(labels[group]));
  const date = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value + "T00:00:00Z")) && new Date(value + "T00:00:00Z").toISOString().slice(0, 10) === value ? value : refuse("Unexpected date.");
  const link = (value) => /^https:\/\/\S{3,1990}$/.test(value) ? value : refuse("Links must start with https://");
  const amount = (value) => Number.isInteger(value) && value >= 0 && value < 1e12 ? value : refuse("Unexpected amount.");
  const whole = (min, max) => (value) => Number.isInteger(value) && value >= min && value <= max ? value : refuse("Unexpected number.");
  const yesNo = (value) => typeof value === "boolean" ? value : refuse("Unexpected choice.");
  const person = (...roles) => (value) => { const user = store.byId("users", value); return user && user.status === "ACTIVE" && (!roles.length || roles.includes(user.role)) ? value : refuse("Choose someone from the team."); };
  const list = (allowed) => (value) => Array.isArray(value) && value.length <= 300 && value.every((entry) => allowed.includes(entry)) ? [...new Set(value)] : refuse("Unexpected choice.");
  const service = oneOf(...services.map((entry) => entry.code));

  /* Keeps the named fields, checks each one, and drops everything else */
  function shape(values, fields) {
    if (!values || typeof values !== "object") refuse("Unexpected request.");
    const result = {};
    Object.keys(fields).forEach((key) => {
      if (!Object.prototype.hasOwnProperty.call(values, key)) return;
      const value = values[key];
      result[key] = value === null || value === undefined || value === "" ? null : fields[key](value);
    });
    return result;
  }

  const calendarLinks = (value) => Array.isArray(value) && value.length <= 5 ? value.map((item) => required(shape(item, { label: text(120), url: link }), "label", "url")) : refuse("Unexpected links.");

  /* Choices that must always have a value: an empty one is ignored */
  const keep = (values, ...keys) => { keys.forEach((key) => { if (values[key] === null) delete values[key]; }); return values; };
  const required = (values, ...keys) => { if (keys.some((key) => !values[key])) refuse("Something is missing. Fill in the form again."); return values; };

  const CLIENT = { name: text(120), code: text(12), managerId: person("PROJECT_MANAGER"), contactName: text(120), contactEmail: text(200), contactPhone: text(40), driveUrl: text(2000), notes: text(5000), services: list(services.map((entry) => entry.code)) };
  const CONTRACT = { type: oneOf("RETAINER", "PROJECT"), amount, billing: oneOf("MONTHLY", "QUARTERLY", "ONE_TIME"), contractUrl: link, startDate: date, endDate: date, invoiceDate: date, paymentStatus: codeOf("payment"), renewalStatus: codeOf("renewal"), followUpId: person() };
  const PROJECT = { name: text(160), service, managerId: person("PROJECT_MANAGER"), startDate: date, dueDate: date, driveUrl: link, description: text(5000) };
  const TASK = { title: text(200), assigneeId: person(), dueDate: date, priority: codeOf("priority"), description: text(5000) };

  const month = (value) => invoiceService.months().includes(value) ? value : refuse("Unexpected month.");
  const report = (reportId) => { const record = found(store.byId("invoiceReports", reportId)); client(record.clientId); return record.id; };

  const id = (record) => record.id;
  const same = (...args) => args;

  /* on, method: the function that makes the change. pack: what the browser sends.
     check: what the server passes on. edits: the record that must be unchanged
     since the person opened it. */
  return {
    "client.save": { on: "clientService", method: "saveClient", pack: same, edits: (clientId) => ["clients", clientId],
      check: (clientId, values) => { allow(clientId ? can.editClient(client(clientId)) : can.addClient()); const clean = shape(values, CLIENT); return [clientId || null, { ...clean, services: clean.services || [] }]; } },
    "client.status": { on: "clientService", method: "setStatus", pack: same, edits: (clientId) => ["clients", clientId],
      check: (clientId, status) => { allow(can.editClient(client(clientId))); return [clientId, codeOf("client")(status)]; } },
    "client.requirement": { on: "clientService", method: "setRequirement", pack: same,
      check: (clientId, key, done) => { allow(can.editClient(client(clientId))); return [clientId, oneOf(...onboardingRequirements.map((entry) => entry.key))(key), yesNo(done)]; } },
    "client.contract": { on: "clientService", method: "saveContract", pack: same, edits: (contractId) => ["contracts", contractId],
      check: (contractId, clientId, values) => { allow(can.editContract(client(clientId)) && (contractId || can.editPrice())); return [ownedBy("contracts", contractId, "clientId", clientId), clientId, required(shape(values, CONTRACT), "type", "billing", "renewalStatus")]; } },
    "client.health": { on: "clientService", method: "saveHealth", pack: same,
      check: (clientId, values) => { allow(can.editClient(client(clientId))); return [clientId, required(shape(values, { level: codeOf("health"), reason: text(1000) }), "level")]; } },
    "client.meeting": { on: "clientService", method: "saveMeeting", pack: same, edits: (meetingId) => ["clientMeetings", meetingId],
      check: (meetingId, clientId, values) => { allow(can.editClient(client(clientId))); return [ownedBy("clientMeetings", meetingId, "clientId", clientId), clientId, shape(values, { topic: text(200), date, notes: text(5000), minutesUrl: link })]; } },

    "project.save": { on: "projectService", method: "save", pack: same, edits: (projectId) => ["projects", projectId],
      check: (projectId, values) => {
        if (projectId) {
          const current = project(projectId);
          allow(can.leadsProject(current));
          const { name, service: kind, ...rest } = shape(values, PROJECT);
          return [projectId, current.type === "MONTHLY" ? rest : keep({ name, service: kind, ...rest }, "service")];
        }
        const { clientId } = values || {};
        if (clientId) allow(can.addProject() && can.addProjectFor(client(clientId)));
        return [null, { ...shape(values, PROJECT), clientId: clientId || null }];
      } },
    "project.generate": { on: "projectService", method: "generate", pack: same,
      check: (keys) => { allow(can.addProject()); return [list(projectService.missingMonthly().map((entry) => entry.key).concat(keys.filter((key) => typeof key === "string" && /^[\w-]+\/[A-Z]+$/.test(key))))(keys)]; } },
    "project.remove": { on: "projectService", method: "remove", pack: same, check: (projectId) => { allow(can.closeProject()); return [project(projectId).id]; } },
    "project.milestone": { on: "projectService", method: "saveMilestone", pack: (itemId, item, values) => [itemId, item.id, values], edits: (itemId) => ["milestones", itemId],
      check: (itemId, projectId, values) => { const item = project(projectId); allow(can.leadsProject(item)); return [ownedBy("milestones", itemId, "projectId", projectId), item, shape(values, { title: text(200), date })]; } },
    "project.milestoneDone": { on: "projectService", method: "setMilestone", pack: (itemId, item, done) => [itemId, item.id, done],
      check: (itemId, projectId, done) => { const item = project(projectId); allow(can.leadsProject(item)); return [ownedBy("milestones", itemId, "projectId", projectId), item, yesNo(done)]; } },
    "project.deliverable": { on: "projectService", method: "saveDeliverable", pack: (itemId, item, values) => [itemId, item.id, values], edits: (itemId) => ["deliverables", itemId],
      check: (itemId, projectId, values) => { const item = project(projectId); allow(can.postUpdate(item)); return [ownedBy("deliverables", itemId, "projectId", projectId), item, required(shape(values, { title: text(200), version: whole(1, 99), status: codeOf("deliverable"), url: link }), "version", "status")]; } },
    "project.comment": { on: "projectService", method: "commentDeliverable", pack: (item, value, parentId = null, deliverableId = null) => [item.id, value, parentId, deliverableId],
      check: (projectId, value, parentId, deliverableId) => [project(projectId), text(3000)(value || ""), ownedBy("deliverableComments", parentId, "projectId", projectId), ownedBy("deliverables", deliverableId, "projectId", projectId)] },
    "project.calendar": { on: "calendarService", method: "importRows", pack: (item, rows, assigneeId = null, lead = 7) => [item.id, rows, assigneeId, lead],
      check: (projectId, rows, assigneeId, lead = 7) => {
        const current = open(project(projectId));
        allow(can.leadsProject(current));
        if (!Array.isArray(rows) || rows.length > 100) refuse("Upload one month at a time, with 100 dates or fewer.");
        return [current, rows.map((row) => required(shape(row, { date, title: text(200), description: text(5000), links: calendarLinks }), "date", "title")), assigneeId ? person()(assigneeId) : null, oneOf(...calendarService.LEADS)(lead)];
      } },
    "project.update": { on: "projectService", method: "postUpdate", pack: (item, values) => [item.id, values],
      check: (projectId, values) => { const item = project(projectId); allow(can.postUpdate(item)); return [item, shape(values, { done: text(3000), next: text(3000), help: text(3000) })]; } },
    "project.verify": { on: "projectService", method: "verify", pack: (item) => [item.id], check: (projectId) => { const item = project(projectId); allow(projectService.closure(item).canVerify); return [item]; } },
    "project.close": { on: "projectService", method: "close", pack: (item) => [item.id], check: (projectId) => { const item = project(projectId); allow(projectService.closure(item).canClose); return [item]; } },
    "project.reopen": { on: "projectService", method: "reopen", pack: (item) => [item.id], check: (projectId) => { const item = project(projectId); allow(can.closeProject() && item.closed); return [item]; } },

    "invoice.billing": { on: "invoiceService", method: "saveBilling", pack: same,
      check: (clientId, values) => { const record = client(clientId); allow(can.editBillTo() || can.submitReport(record)); return [clientId, shape(values, { company: text(160), address: text(400), services: text(4000) })]; } },
    "invoice.submit": { on: "invoiceService", method: "submit", pack: same,
      check: (clientId, contractId, value, values) => { allow(can.submitReport(client(clientId))); return [clientId, ownedBy("contracts", contractId, "clientId", clientId), month(value), shape(values, { reportUrl: link, note: text(2000) })]; } },
    "invoice.authorize": { on: "invoiceService", method: "authorize", pack: same, edits: (reportId) => ["invoiceReports", reportId],
      check: (reportId, value) => { allow(can.authorizeInvoice()); return [report(reportId), amount(value)]; } },
    "invoice.sendBack": { on: "invoiceService", method: "sendBack", pack: same, edits: (reportId) => ["invoiceReports", reportId],
      check: (reportId, values) => { allow(can.authorizeInvoice()); return [report(reportId), shape(values, { reason: text(1000) })]; } },
    "invoice.issue": { on: "invoiceService", method: "issue", pack: same,
      check: (value, key, total) => { allow(can.issueInvoice()); return [month(value), text(200)(key), amount(total)]; } },
    "invoice.paid": { on: "invoiceService", method: "markPaid", pack: same, edits: (invoiceId) => ["invoices", invoiceId],
      check: (invoiceId) => { allow(can.issueInvoice()); return [found(store.byId("invoices", invoiceId)).id]; } },
    "invoice.cancel": { on: "invoiceService", method: "cancel", pack: same, edits: (invoiceId) => ["invoices", invoiceId],
      check: (invoiceId, values) => { allow(can.authorizeInvoice()); return [found(store.byId("invoices", invoiceId)).id, shape(values, { reason: text(1000) })]; } },
    "invoice.settings": { on: "invoiceService", method: "saveSettings", pack: same,
      check: (values) => { allow(can.invoiceSettings()); return [shape(values, { companyName: text(160), address: text(400), phone: text(40), email: text(200), bankName: text(80), accountNumber: text(40), accountName: text(160), dueDays: whole(1, 90), terms: text(1000) })]; } },

    "task.save": { on: "taskService", method: "save", pack: same, edits: (taskId) => ["tasks", taskId],
      check: (taskId, projectId, values) => {
        if (!taskId) { allow(can.leadsProject(open(project(projectId)))); return [null, projectId, { priority: "MEDIUM", ...keep(shape(values, { ...TASK, status: oneOf("BACKLOG", "TO_DO") }), "priority") }]; }
        const current = task(taskId);
        live(current);
        if (can.leadsProject(current.project)) return [taskId, current.projectId, keep(shape(values, TASK), "priority")];
        // The design lead may only pass the task on within his team
        allow(can.delegateTask(current));
        const { assigneeId } = shape(values, { assigneeId: person() });
        allow([store.currentUser(), ...can.myTeam()].map(id).includes(assigneeId));
        return [taskId, current.projectId, { title: current.title, dueDate: current.dueDate, assigneeId }];
      } },
    "task.report": { on: "taskService", method: "report", pack: same, edits: (taskId) => ["tasks", taskId],
      check: (taskId, values) => { const current = task(taskId); live(current); allow(can.updateTask(current)); return [taskId, shape(values, { status: codeOf("task"), blockedReason: text(1000), workUrl: link, note: text(3000) })]; } },
    "task.remove": { on: "taskService", method: "remove", pack: same, check: (taskId) => { const current = task(taskId); live(current); allow(can.leadsProject(current.project)); return [taskId]; } },
    "task.step": { on: "taskService", method: "addStep", pack: (item, value) => [item.id, value],
      check: (taskId, value) => { const current = task(taskId); live(current); allow(can.updateTask(current)); return [current, text(300)(value || "")]; } },
    "task.stepDone": { on: "taskService", method: "setStep", pack: (item, stepId, done) => [item.id, stepId, done],
      check: (taskId, stepId, done) => { const current = task(taskId); live(current); allow(can.updateTask(current)); return [current, ownedBy("taskChecklists", stepId, "taskId", taskId), yesNo(done)]; } },
    "task.stepRemove": { on: "taskService", method: "removeStep", pack: (item, stepId) => [item.id, stepId],
      check: (taskId, stepId) => { const current = task(taskId); live(current); allow(can.updateTask(current)); return [current, ownedBy("taskChecklists", stepId, "taskId", taskId)]; } },
    "task.link": { on: "taskService", method: "addLink", pack: (item, values) => [item.id, values],
      check: (taskId, values) => { const current = task(taskId); live(current); allow(can.updateTask(current)); return [current, shape(values, { label: text(120), url: link })]; } },
    "task.comment": { on: "taskService", method: "addComment", pack: (item, value, parentId = null) => [item.id, value, parentId],
      check: (taskId, value, parentId) => { const current = task(taskId); if (can.isArchived(current)) live(current); return [current, text(3000)(value || ""), ownedBy("taskComments", parentId, "taskId", taskId)]; } }
  };
})();
