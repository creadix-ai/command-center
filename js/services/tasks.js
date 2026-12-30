/* Task Management rules (brief 6.4), also used by Project Management. */
Creadix.taskService = (function () {
  const { store, utils, activity, permissions, projectStatus } = Creadix;
  const { labels } = Creadix.data;
  const IN_REVIEW = { INTERNAL_REVIEW: "PM_REVIEW", CLIENT_APPROVAL: "CLIENT" };
  const has = (errors) => Object.keys(errors).length > 0;
  const nameOf = (id) => (store.byId("users", id) || { name: "Not assigned" }).name;

  function forProject(projectId) {
    return store.where("tasks", { projectId })
      .map((task) => ({ ...task, assignee: nameOf(task.assigneeId) }))
      .sort((a, b) => projectStatus.isOpen(b) - projectStatus.isOpen(a) || a.dueDate.localeCompare(b.dueDate));
  }

  /* Only the project lead can mark work as completed (brief 6.4) */
  const DEADLINES = {
    late: (days) => days < 0, today: (days) => days === 0, 7: (days) => days >= 0 && days <= 7, 14: (days) => days >= 0 && days <= 14, 30: (days) => days >= 0 && days <= 30
  };

  function describe(task) {
    const project = store.byId("projects", task.projectId);
    return { ...task, project, client: store.byId("clients", project.clientId), assignee: nameOf(task.assigneeId),
      archived: permissions.isArchived(task), open: projectStatus.isOpen(task), overdue: projectStatus.isOverdue(task) };
  }

  const get = (id) => { const task = store.byId("tasks", id); return task && permissions.seeTask(task) ? describe(task) : null; };

  /* assignee "me" also covers people whose work I direct when set to "team" */
  /* The calendar's own title, on the first line of a content task's description */
  const contentOf = (task) => ((task.description || "").match(/^Content: (.*)/) || ["", ""])[1];

  function list({ text = "", client = "", project = "", assignee = "", priority = "", status = "", due = "" } = {}) {
    const query = text.trim().toLowerCase();
    const me = store.currentUser().id;
    const wanted = assignee === "me" ? [me] : assignee === "team" ? [me, ...permissions.myTeam().map((user) => user.id)] : null;
    return store.all("tasks").filter((task) => permissions.seeTask(task) && !permissions.isArchived(task)).map(describe)
      .filter((task) => !query || `${task.title} ${contentOf(task)} ${task.project.name} ${task.client.name}`.toLowerCase().includes(query))
      .filter((task) => !client || task.project.clientId === client)
      .filter((task) => !project || task.projectId === project)
      .filter((task) => !assignee || (wanted ? wanted.includes(task.assigneeId) : assignee === "none" ? !task.assigneeId : task.assigneeId === assignee))
      .filter((task) => !priority || task.priority === priority)
      .filter((task) => !status || (status === "OPEN" ? task.open : task.status === status))
      .filter((task) => !due || (task.open && DEADLINES[due](utils.daysUntil(task.dueDate))))
      .sort((a, b) => b.open - a.open || a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title));
  }

  const statusesFor = (project, task) => Object.keys(labels.task)
    .filter((status) => status !== "COMPLETED" || permissions.leadsProject(project) || task.status === "COMPLETED");

  function log(task, action) {
    const project = store.byId("projects", task.projectId);
    activity.add({ action, entity: "tasks", recordId: task.id, clientId: project.clientId, projectId: project.id });
  }

  /* Entering review opens an approval request, leaving it closes the request */
  function syncApproval(task, status) {
    store.where("approvals", { taskId: task.id, status: "PENDING" }).forEach((approval) => store.update("approvals", approval.id, { status: "CLOSED" }));
    const project = store.byId("projects", task.projectId);
    if (status === "INTERNAL_REVIEW") Creadix.notify({ userId: project.managerId, category: "Approval", text: `${task.title} is ready for your review.`, path: "tasks/" + task.id });
    if (status === "REVISION") Creadix.notify({ userId: task.assigneeId, category: "Revision", text: `${task.title} needs changes.`, path: "tasks/" + task.id });
    if (status === "COMPLETED") Creadix.notify({ userId: task.assigneeId, category: "Approval", text: `${task.title} was checked and completed.`, path: "tasks/" + task.id });
    if (IN_REVIEW[status]) store.create("approvals", { taskId: task.id, stage: IN_REVIEW[status], status: "PENDING", requestedDate: utils.today() });
  }

  /* Remembers when a task was completed, for the archive 30 days later */
  const archiveOf = (taskId) => store.where("taskArchives", { taskId })[0] || null;
  function trackCompletion(task, status) {
    const entry = archiveOf(task.id);
    if (entry) store.remove("taskArchives", entry.id);
    if (status === "COMPLETED") { const project = store.byId("projects", task.projectId); store.create("taskArchives", { taskId: task.id, clientId: project.clientId, projectId: project.id, completedAt: new Date().toISOString() }); }
  }

  /* New open work means the Project Manager must check the project again */
  function clearVerification(projectId) {
    const project = store.byId("projects", projectId);
    if (project.verifiedDate && !project.closed) store.update("projects", projectId, { verifiedDate: null, verifiedById: null });
  }

  /* The report a team member sends: status, blocker, link to the work, note */
  function report(id, { status, blockedReason, workUrl, note }) {
    const task = store.byId("tasks", id);
    const project = store.byId("projects", task.projectId);
    const errors = {};
    if (!statusesFor(project, task).includes(status)) errors.status = "Only the Project Manager can complete a task. Send it to Internal review.";
    if (status === "BLOCKED" && !blockedReason) errors.blockedReason = "Say what is stopping the work, so someone can help.";
    if (workUrl && !/^https:\/\//.test(workUrl)) errors.workUrl = "Paste a link that starts with https://";
    if (has(errors)) return { errors };
    const record = store.update("tasks", id, { status, workUrl, blockedReason: status === "BLOCKED" ? blockedReason : null,
      blockedAt: status !== "BLOCKED" ? null : task.status === "BLOCKED" ? task.blockedAt || null : new Date().toISOString() });
    if (workUrl && workUrl !== task.workUrl) store.create("taskLinks", { taskId: id, label: "Submitted work", url: workUrl, userId: store.currentUser().id });
    if (status !== task.status) {
      syncApproval(task, status);
      trackCompletion(task, status);
      if (status !== "COMPLETED") clearVerification(project.id);
    }
    const parts = [status !== task.status ? `${task.title}: ${labels.task[task.status].label} to ${labels.task[status].label}` : `${task.title}: update`];
    if (status === "BLOCKED") parts.push(blockedReason);
    if (workUrl && workUrl !== task.workUrl) parts.push("Work link added");
    if (note) parts.push(note);
    log(task, parts.map((part) => part.replace(/\.$/, "")).join(". ") + ".");
    return { record };
  }

  const tellAssignee = (task) => Creadix.notify({ userId: task.assigneeId, category: "Assignment", text: `${task.title} was assigned to you, due ${utils.formatDate(task.dueDate)}.`, path: "tasks/" + task.id });

  function save(id, projectId, values) {
    const errors = {};
    if (!id && !projectId) errors.projectId = "Choose a project.";
    if (!values.title) errors.title = "Enter the task name.";
    if (!values.dueDate) errors.dueDate = "Choose a deadline.";
    if (has(errors)) return { errors };
    if (!id) {
      const record = store.create("tasks", { ...values, projectId, status: values.status || "TO_DO" });
      clearVerification(projectId);
      log(record, `Added task: ${record.title}, for ${nameOf(record.assigneeId)}.`);
      tellAssignee(record);
      return { record };
    }
    const before = store.byId("tasks", id);
    const record = store.update("tasks", id, values);
    const moved = (before.assigneeId || null) !== (record.assigneeId || null);
    if (moved) tellAssignee(record);
    log(record, moved ? `${record.title}: moved from ${nameOf(before.assigneeId)} to ${nameOf(record.assigneeId)}.`
      : before.dueDate !== record.dueDate ? `${record.title}: deadline moved from ${utils.formatDate(before.dueDate)} to ${utils.formatDate(record.dueDate)}.` : `Changed task details: ${record.title}.`);
    return { record };
  }

  /* Hidden, not erased */
  function remove(id) {
    const task = store.byId("tasks", id);
    log(task, `Removed task: ${task.title}. It was ${labels.task[task.status].label}, for ${nameOf(task.assigneeId)}, due ${utils.formatDate(task.dueDate)}.`);
    store.where("approvals", { taskId: id }).forEach((approval) => store.remove("approvals", approval.id));
    store.remove("tasks", id);
  }

  /* ---- Checklist and links ---- */

  const checklist = (taskId) => store.where("taskChecklists", { taskId });
  function addStep(task, text) {
    if (!text) return { errors: { text: "Write the step." } };
    const record = store.create("taskChecklists", { taskId: task.id, text, done: false });
    log(task, `${task.title}: added checklist step "${text}".`);
    return { record };
  }
  function setStep(task, id, done) {
    const step = store.update("taskChecklists", id, { done });
    log(task, `${task.title}: ${done ? "finished" : "reopened"} "${step.text}".`);
  }
  function removeStep(task, id) {
    log(task, `${task.title}: removed checklist step "${store.byId("taskChecklists", id).text}".`);
    store.remove("taskChecklists", id);
  }

  const links = (taskId) => store.where("taskLinks", { taskId });
  function addLink(task, { label, url }) {
    if (!/^https:\/\/\S+$/.test(url || "")) return { errors: { url: "Paste a link that starts with https://" } };
    const record = store.create("taskLinks", { taskId: task.id, label: label || "Google Drive link", url, userId: store.currentUser().id });
    log(task, `${task.title}: added a link, ${record.label}.`);
    return { record };
  }

  /* ---- Comments, replies and @mentions ---- */

  const handles = (user) => [user.name.split(" ")[0], user.nickname].filter(Boolean);
  function mentionsIn(text) {
    const names = [...text.matchAll(/@(\p{L}+)/gu)].map((match) => match[1].toLowerCase());
    return store.where("users", { status: "ACTIVE" }).filter((user) => handles(user).some((name) => names.includes(name.toLowerCase()))).map((user) => user.id);
  }

  function comments(taskId) {
    const all = store.where("taskComments", { taskId }).map((comment) => ({ ...comment, user: nameOf(comment.userId) }));
    return all.filter((comment) => !comment.parentId).map((comment) => ({ ...comment, replies: all.filter((reply) => reply.parentId === comment.id) }));
  }

  function addComment(task, text, parentId = null) {
    const body = (text || "").trim();
    if (!body) return { errors: { text: "Write a comment first." } };
    const author = store.currentUser();
    const mentions = mentionsIn(body);
    const record = store.create("taskComments", { taskId: task.id, parentId, userId: author.id, text: body, mentions, at: new Date().toISOString() });
    log(task, `${task.title}: ${parentId ? "replied to a comment" : "commented"}.`);
    const told = new Set(mentions);
    const tell = (userId, category, message) => Creadix.notify({ userId, category, text: message, path: "tasks/" + task.id });
    mentions.forEach((userId) => tell(userId, "Mention", `${author.name} mentioned you on ${task.title}.`));
    const parentAuthor = parentId && store.byId("taskComments", parentId).userId;
    [[parentAuthor, "replied to you"], [task.assigneeId, "commented"]].forEach(([userId, verb]) => {
      if (!userId || told.has(userId)) return;
      told.add(userId);
      tell(userId, "Comment", `${author.name} ${verb} on ${task.title}.`);
    });
    return { record };
  }

  return { archiveOf, mentionsIn, get, list, forProject, statusesFor, report, save, remove, checklist, addStep, setStep, removeStep, links, addLink, handles, comments, addComment };
})();
