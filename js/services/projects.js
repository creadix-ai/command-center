/* Project Management rules (brief 6.3 and 9.1). Status is never set by hand:
   projectStatus works it out from the tasks. */
Creadix.projectService = (function () {
  const { store, utils, activity, permissions, projectStatus, taskService, clientService } = Creadix;
  const { taskTemplates, labels, services: catalogue } = Creadix.data;
  const ORDER = ["DELAYED", "AT_RISK", "IN_PROGRESS", "NOT_STARTED", "COMPLETED"];
  const GENERATION_DAY = 25;
  const has = (errors) => Object.keys(errors).length > 0;
  const link = (url) => !url || /^https:\/\//.test(url);

  const log = (project, action, entity = "projects", recordId = project.id) =>
    activity.add({ action, entity, recordId, clientId: project.clientId, projectId: project.id });

  /* ---- Reading ---- */

  function describe(project) {
    const tasks = taskService.forProject(project.id);
    const client = store.byId("clients", project.clientId);
    const visible = tasks.filter(permissions.seeTask);
    return {
      ...project, ...projectStatus.evaluate(project, tasks), client, tasks, visibleTasks: visible,
      manager: store.byId("users", project.managerId),
      team: [...new Set(tasks.map((task) => task.assigneeId))].map((id) => store.byId("users", id)).filter(Boolean),
      openTasks: tasks.filter(projectStatus.isOpen),
      overdueTasks: visible.filter(projectStatus.isOverdue),
      blockers: visible.filter((task) => task.status === "BLOCKED")
    };
  }

  const get = (id) => { const project = store.byId("projects", id); return project && permissions.seeProject(project) ? describe(project) : null; };

  function list({ text = "", client = "", type = "", status = "", manager = "", due = "" } = {}) {
    const query = text.trim().toLowerCase();
    return store.all("projects").filter(permissions.seeProject).map(describe)
      .filter((project) => !query || `${project.name} ${project.client.name}`.toLowerCase().includes(query))
      .filter((project) => !client || project.clientId === client)
      .filter((project) => !type || project.type === type)
      .filter((project) => !status || project.status === status || project.flags.includes(status))
      .filter((project) => !manager || (manager === "none" ? !project.managerId : project.managerId === manager))
      .filter((project) => {
        if (!due) return true;
        const days = utils.daysUntil(project.dueDate);
        return !project.closed && (due === "past" ? days < 0 : days >= 0 && days <= Number(due));
      })
      .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || a.dueDate.localeCompare(b.dueDate));
  }

  const milestonesFor = (projectId) => store.where("milestones", { projectId }).sort((a, b) => a.date.localeCompare(b.date));
  const deliverablesFor = (projectId) => store.where("deliverables", { projectId });
  const updatesFor = (projectId) => store.where("projectUpdates", { projectId }).map((update) => ({ ...update, user: store.byId("users", update.userId).name })).reverse();
  function approvalsFor(projectId) {
    const tasks = store.where("tasks", { projectId }).filter(permissions.seeTask);
    return store.where("approvals", { status: "PENDING" }).filter((approval) => tasks.some((task) => task.id === approval.taskId))
      .map((approval) => ({ ...approval, task: tasks.find((task) => task.id === approval.taskId), waiting: -utils.daysUntil(approval.requestedDate) }));
  }

  /* Start, milestones, task deadlines, today and the project deadline, by date */
  function timeline(project) {
    const rank = { start: 0, milestone: 1, task: 2, today: 3, end: 4 };
    return [
      { kind: "start", date: project.startDate, title: "Project starts" },
      ...milestonesFor(project.id).map((item) => ({ kind: "milestone", date: item.date, title: item.title, done: item.done })),
      ...project.visibleTasks.map((task) => ({ kind: "task", date: task.dueDate, title: task.title, detail: task.assignee, done: !projectStatus.isOpen(task), late: projectStatus.isOverdue(task) })),
      { kind: "today", date: utils.today(), title: "Today" },
      { kind: "end", date: project.dueDate, title: "Project deadline" }
    ].sort((a, b) => a.date.localeCompare(b.date) || rank[a.kind] - rank[b.kind]);
  }

  /* ---- Saving ---- */

  function save(id, values) {
    const errors = {};
    const current = id ? store.byId("projects", id) : null;
    const monthly = current && current.type === "MONTHLY";
    if (!monthly) {
      if (!id && !values.clientId) errors.clientId = "Choose a client.";
      if (!values.name) errors.name = "Enter the project name.";
      else if (store.where("projects", { clientId: current ? current.clientId : values.clientId }).some((other) => other.id !== id && other.name.toLowerCase() === values.name.toLowerCase()))
        errors.name = "This client already has a project with that name.";
    }
    if (!values.startDate) errors.startDate = "Choose a start date.";
    if (!values.dueDate) errors.dueDate = "Choose a deadline.";
    else if (values.startDate && values.dueDate < values.startDate) errors.dueDate = "The deadline must be after the start date.";
    if (!link(values.driveUrl)) errors.driveUrl = "Paste a link that starts with https://";
    if (has(errors)) return { errors };
    if (!id) {
      const managerId = values.managerId || store.byId("clients", values.clientId).managerId;
      const record = store.create("projects", { ...values, managerId, type: "ONE_TIME", closed: false });
      log(record, `Created project: ${record.name}.`);
      return { record };
    }
    const record = store.update("projects", id, values);
    log(record, current.dueDate !== record.dueDate ? `Deadline moved from ${utils.formatDate(current.dueDate)} to ${utils.formatDate(record.dueDate)}.` : "Changed project details.");
    return { record };
  }

  /* Hides a project made by mistake, together with its tasks */
  function remove(id) {
    const project = store.byId("projects", id);
    activity.add({ action: `Removed project: ${project.name}, with ${utils.plural(store.where("tasks", { projectId: id }).length, "task")}.`, entity: "projects", recordId: id, clientId: project.clientId });
    store.where("tasks", { projectId: id }).forEach((task) => {
      store.where("approvals", { taskId: task.id }).forEach((approval) => store.remove("approvals", approval.id));
      store.remove("tasks", task.id);
    });
    store.remove("projects", id);
  }

  function saveMilestone(id, project, values) {
    const errors = {};
    if (!values.title) errors.title = "Enter the milestone.";
    if (!values.date) errors.date = "Choose a date.";
    if (has(errors)) return { errors };
    const record = id ? store.update("milestones", id, values) : store.create("milestones", { ...values, projectId: project.id, done: false });
    log(project, `${id ? "Changed" : "Added"} milestone: ${record.title}.`, "milestones", record.id);
    return { record };
  }
  function setMilestone(id, project, done) {
    const record = store.update("milestones", id, { done });
    log(project, `${done ? "Reached" : "Reopened"} milestone: ${record.title}.`, "milestones", id);
  }

  function saveDeliverable(id, project, values) {
    const errors = {};
    if (!values.title) errors.title = "Enter the deliverable.";
    if (!link(values.url)) errors.url = "Paste a link that starts with https://";
    if (has(errors)) return { errors };
    const record = id ? store.update("deliverables", id, values) : store.create("deliverables", { ...values, projectId: project.id });
    log(project, `${id ? "Changed" : "Added"} deliverable: ${record.title}, V${String(record.version).padStart(2, "0")}, ${labels.deliverable[record.status].label}.`, "deliverables", record.id);
    return { record };
  }

  /* Comments on the deliverables of one project. deliverableId is empty for all of them. */
  const deliverableName = (id) => { const item = id && store.byId("deliverables", id); return item ? item.title : "All deliverables"; };
  function deliverableComments(projectId) {
    const all = store.where("deliverableComments", { projectId }).map((comment) => ({ ...comment, topic: deliverableName(comment.deliverableId), user: (store.byId("users", comment.userId) || { name: "" }).name }));
    return all.filter((comment) => !comment.parentId).map((comment) => ({ ...comment, replies: all.filter((reply) => reply.parentId === comment.id) }));
  }
  function commentDeliverable(project, text, parentId = null, deliverableId = null) {
    const body = (text || "").trim();
    if (!body) return { errors: { text: "Write a comment first." } };
    const author = store.currentUser();
    const parent = parentId && store.byId("deliverableComments", parentId);
    const about = parent ? parent.deliverableId : deliverableId || null;
    const mentions = taskService.mentionsIn(body).filter((id) => store.byId("users", id).role !== "FINANCE");
    const record = store.create("deliverableComments", { projectId: project.id, deliverableId: about, parentId, userId: author.id, text: body, mentions, at: new Date().toISOString() });
    log(project, `${deliverableName(about)}: ${parent ? "replied to a comment" : "commented"}.`, "deliverables", about || project.id);
    const told = new Set();
    [...mentions.map((id) => [id, "Mention", "mentioned you"]), [parent && parent.userId, "Comment", "replied to you"], [project.managerId, "Comment", "commented"]].forEach(([userId, category, verb]) => {
      if (!userId || told.has(userId)) return;
      told.add(userId);
      Creadix.notify({ userId, category, text: `${author.name} ${verb} on ${about ? deliverableName(about) : "the deliverables"}, ${project.name}.`, path: `projects/${project.id}/deliverables` });
    });
    return { record };
  }

  function postUpdate(project, values) {
    if (!values.done) return { errors: { done: "Write what has moved forward." } };
    const record = store.create("projectUpdates", { ...values, projectId: project.id, userId: store.currentUser().id, at: new Date().toISOString() });
    log(project, `Update: ${values.done}${values.help ? ` Needs help: ${values.help}` : ""}`, "projectUpdates", record.id);
    return { record };
  }

  /* ---- Closing: tasks done, PM verifies, Operations confirms ---- */

  function closure(project) {
    const tasksDone = project.tasks.length > 0 && project.openTasks.length === 0;
    return { tasksDone, verified: Boolean(project.verifiedDate), closed: project.closed,
      canVerify: tasksDone && !project.verifiedDate && !project.closed && permissions.verifyProject(project),
      canClose: tasksDone && Boolean(project.verifiedDate) && !project.closed && permissions.closeProject() };
  }
  function verify(project) {
    if (!closure(project).canVerify) return;
    store.update("projects", project.id, { verifiedDate: utils.today(), verifiedById: store.currentUser().id });
    log(project, "Checked deliverables and requirements.");
    store.where("users", { role: "OPERATIONAL_MANAGER", status: "ACTIVE" }).forEach((user) =>
      Creadix.notify({ userId: user.id, category: "Project closure", text: `${project.name} is ready for you to close.`, path: "projects/" + project.id }));
  }
  function close(project) {
    if (!closure(project).canClose) return;
    store.update("projects", project.id, { closed: true, closedDate: utils.today(), closedById: store.currentUser().id });
    log(project, "Confirmed closure. Project completed.");
  }
  function reopen(project) {
    store.update("projects", project.id, { closed: false, closedDate: null, closedById: null, verifiedDate: null, verifiedById: null });
    log(project, "Reopened the project.");
  }

  /* ---- Monthly projects (brief 9.1) ---- */

  /* From the 25th, next month. Before that, anything still missing this month. */
  function generationMonth() {
    const offset = Number(utils.today().slice(8)) >= GENERATION_DAY ? 1 : 0;
    return { offset, start: utils.monthStart(offset), label: utils.formatMonth(utils.monthStart(offset)) };
  }

  /* One per active client and monthly service, if the contract covers the month */
  function missingMonthly() {
    const { offset } = generationMonth();
    return clientService.list({ status: "ACTIVE" }).filter(permissions.addProjectFor).flatMap((client) =>
      client.services.filter((entry) => taskTemplates[entry.service]).map((entry) => ({ client, service: entry.service, period: utils.monthlyProject(entry.service, offset) })))
      .filter(({ client, period }) => clientService.contractsFor(client.id).some((contract) => !contract.projectValue
        && (!contract.startDate || contract.startDate <= period.dueDate) && (!contract.endDate || contract.endDate >= period.startDate)))
      .filter(({ client, period }) => !store.where("projects", { clientId: client.id }).some((project) => project.name === period.name))
      .map((entry) => ({ ...entry, key: `${entry.client.id}/${entry.service}` }));
  }

  /* Last month's person for the same task, otherwise the client's Project Manager or the design lead */
  function assigneeFor(template, client, service, startDate) {
    const previous = store.where("projects", { clientId: client.id, service, type: "MONTHLY" })
      .filter((project) => project.startDate < startDate).sort((a, b) => b.startDate.localeCompare(a.startDate))[0];
    const match = previous && store.where("tasks", { projectId: previous.id }).find((task) => task.title === template.title);
    if (match && match.assigneeId) return match.assigneeId;
    if (template.role === "PROJECT_MANAGER") return client.managerId;
    const designLead = store.where("users", { role: "CREATIVE", status: "ACTIVE" })[0];
    return designLead ? designLead.id : null;
  }

  function generate(keys) {
    const chosen = missingMonthly().filter((entry) => keys.includes(entry.key));
    chosen.forEach(({ client, service, period }) => {
      const project = store.create("projects", { ...period, clientId: client.id, service, type: "MONTHLY", managerId: client.managerId, closed: false });
      const lastDay = Number(period.dueDate.slice(8));
      taskTemplates[service].forEach((template) => store.create("tasks", {
        projectId: project.id, title: template.title, priority: template.priority, status: "TO_DO",
        assigneeId: assigneeFor(template, client, service, period.startDate),
        dueDate: utils.addDays(period.startDate, Math.min(template.day, lastDay) - 1)
      }));
      log(project, `Generated ${project.name} with ${taskTemplates[service].length} tasks.`);
    });
    return chosen.length;
  }

  const serviceName = (code) => (catalogue.find((service) => service.code === code) || { name: "Not set" }).name;

  return { get, list, milestonesFor, deliverablesFor, updatesFor, approvalsFor, timeline, save, remove, saveMilestone, setMilestone, saveDeliverable, deliverableComments, commentDeliverable, postUpdate,
    closure, verify, close, reopen, generationMonth, missingMonthly, generate, serviceName };
})();
