/* Project Management: the list, and one workspace per project. */
Creadix.pages = Creadix.pages || {};

Creadix.pages.projects = (function () {
  const { h, ui, utils, store, router, formDialog, confirmDialog, projectService: service, taskService, projectStatus, activity, permissions: can } = Creadix;
  const { labels, services: catalogue, projectFolders, taskTemplates } = Creadix.data;
  const { at, twoLines, muted, outside, small, choices, people, emptyPanel, done, saver } = Creadix.helpers;
  const { plural } = utils;
  const filters = { text: "", client: "", type: "", status: "", manager: "", due: "" };

  const { taskForm, reportForm, delegateForm } = Creadix.taskForms;
  const statusBadges = (project) => h("div", { class: "badges" }, ui.badge(labels.project[project.status]), project.flags.map((flag) => ui.badge(labels.flag[flag])));
  const nobody = { value: "", label: "Not assigned" };
  const version = (number) => "V" + String(number).padStart(2, "0");

  /* ---- Forms ---- */

  function projectForm(project) {
    const monthly = project && project.type === "MONTHLY";
    const clients = store.all("clients").filter((client) => ["ACTIVE", "ONBOARDING"].includes(client.status) && can.addProjectFor(client));
    formDialog({
      title: project ? "Edit project" : "New one-time project", submitLabel: project ? "Save changes" : "Create project",
      intro: project ? null : "Monthly projects are generated from the list page.",
      values: project || { startDate: utils.today() },
      fields: [
        !project && { name: "clientId", label: "Client", required: true, options: [{ value: "", label: "Choose a client" }, ...clients.map((client) => ({ value: client.id, label: client.name }))] },
        !monthly && { name: "name", label: "Project name", required: true },
        !monthly && { name: "service", label: "Service", options: catalogue.map(({ code, name }) => ({ value: code, label: name })) },
        { name: "managerId", label: "Project Manager", options: [{ value: "", label: project ? "Not assigned" : "The client's Project Manager" }, ...people(["PROJECT_MANAGER"])] },
        { name: "startDate", label: "Start date", type: "date", required: true },
        { name: "dueDate", label: "Deadline", type: "date", required: true },
        { name: "driveUrl", label: "Google Drive folder link", type: "url", wide: true },
        { name: "description", label: "Description", type: "textarea", wide: true }
      ].filter(Boolean),
      onSave: (values) => {
        const result = service.save(project ? project.id : null, values);
        if (result.errors) return result;
        if (!project) router.go("projects/" + result.record.id);
        done(project ? "Changes saved" : "Project created");
        return result;
      }
    });
  }

  function generateForm() {
    const month = service.generationMonth();
    const missing = service.missingMonthly();
    formDialog({
      title: `Generate ${month.label} projects`, submitLabel: "Generate projects",
      intro: "Each project gets its standard tasks. People from last month's matching tasks are reused, and you can change everything afterwards.",
      values: { keys: missing.map((entry) => entry.key) },
      fields: [{ name: "keys", label: "Projects to create", type: "checks", options: missing.map((entry) => ({ value: entry.key, label: `${entry.client.name}: ${service.serviceName(entry.service)}, ${taskTemplates[entry.service].length} tasks` })) }],
      onSave: ({ keys }) => { const count = service.generate(keys); done(count ? `${plural(count, "project")} generated` : "No projects chosen"); }
    });
  }

  function updateForm(project) {
    formDialog({
      title: "Post project update", submitLabel: "Post update",
      intro: "A short report for the Founders and Operations. It appears here and on the Executive Overview.",
      fields: [
        { name: "done", label: "What has moved forward?", type: "textarea", required: true, wide: true },
        { name: "next", label: "What is next?", type: "textarea", wide: true },
        { name: "help", label: "What do you need help with?", type: "textarea", wide: true }
      ],
      onSave: saver((values) => service.postUpdate(project, values), "Update posted")
    });
  }

  function milestoneForm(project, milestone) {
    formDialog({
      title: milestone ? "Edit milestone" : "Add milestone", submitLabel: milestone ? "Save changes" : "Add milestone", values: milestone || {},
      fields: [{ name: "title", label: "Milestone", required: true }, { name: "date", label: "Date", type: "date", required: true }],
      onSave: saver((values) => service.saveMilestone(milestone ? milestone.id : null, project, values), "Milestone saved")
    });
  }

  function deliverableForm(project, item) {
    const versions = Array.from({ length: 20 }, (_, index) => ({ value: index + 1, label: version(index + 1) }));
    formDialog({
      title: item ? "Edit deliverable" : "Add deliverable", submitLabel: item ? "Save changes" : "Add deliverable", values: item || { version: 1, status: "WIP" },
      fields: [
        { name: "title", label: "Deliverable", required: true, wide: true },
        { name: "version", label: "Version", options: versions, hint: "Every substantial revision gets a new version." },
        { name: "status", label: "Status", options: choices("deliverable") },
        { name: "url", label: "Google Drive link", type: "url", wide: true }
      ],
      onSave: saver((values) => service.saveDeliverable(item ? item.id : null, project, { ...values, version: Number(values.version) }), "Deliverable saved")
    });
  }

  /* ---- List ---- */

  function monthlyPanel() {
    const month = service.generationMonth();
    const missing = service.missingMonthly();
    if (!missing.length || !can.addProject()) return null;
    return h("div", { class: "prompt" },
      h("p", null, h("strong", null, `${plural(missing.length, "monthly project")} to generate for ${month.label}. `), "Based on active clients, their services and contract dates."),
      ui.button({ label: "Review and generate", onClick: generateForm }));
  }

  function listPage() {
    const count = h("p", { class: "result-count", role: "status" });
    const results = h("div");

    function paint() {
      const projects = service.list(filters);
      const total = store.all("projects").filter(can.seeProject).length;
      count.textContent = Object.values(filters).some(Boolean) ? `${projects.length} of ${plural(total, "project")}` : plural(total, "project");
      results.replaceChildren(projects.length ? ui.table({
        caption: "Projects", className: "table-wrap--trim", columns: ["Project", "Type", "Project Manager", "Progress", "Deadline", "Status"],
        rows: projects.map((project) => [
          twoLines(h("a", { class: "text-link text-link--wrap", href: router.href("projects/" + project.id) }, project.name), project.client.name + (project.sample ? ", sample" : "")),
          labels.projectType[project.type].label,
          project.manager ? project.manager.name : muted("Not assigned"),
          ui.progress(project.progress, project.name + " progress"),
          twoLines(h("span", { class: "nowrap" }, utils.formatDate(project.dueDate)), project.closed ? null : plural(project.openTasks.length, "open task")),
          statusBadges(project)
        ])
      }) : total ? emptyPanel({ title: "No projects match", text: "Change the search or clear the filters.",
        action: ui.button({ label: "Clear filters", onClick: () => { Object.keys(filters).forEach((key) => { filters[key] = ""; }); Creadix.refresh(); } }) })
        : emptyPanel({ title: "No projects yet", text: "Generate this month's projects or create a one-time project." }));
    }
    const filter = (key, label, options) => ui.field({ label, value: filters[key], options: [{ value: "", label: "All" }, ...options], onChange: (event) => { filters[key] = event.target.value; paint(); } });

    paint();
    return [
      ui.pageHead({ title: "Projects", intro: "Monthly work and one-time projects, with status worked out from the tasks.", actions: can.addProject() && ui.button({ label: "New project", variant: "primary", onClick: () => projectForm() }) }),
      monthlyPanel(),
      h("div", { class: "filters filters--six", role: "search", "aria-label": "Filter projects" },
        ui.field({ label: "Search", type: "search", value: filters.text, placeholder: "Project or client", onInput: (event) => { filters.text = event.target.value; paint(); } }),
        filter("client", "Client", store.all("clients").filter((client) => service.list({ client: client.id }).length).map((client) => ({ value: client.id, label: client.name })).sort((a, b) => a.label.localeCompare(b.label))),
        filter("status", "Status", [...choices("project"), ...choices("flag")]),
        filter("manager", "Project Manager", [...people(["PROJECT_MANAGER"]), { value: "none", label: "Not assigned" }]),
        filter("type", "Type", choices("projectType")),
        filter("due", "Deadline", [{ value: "7", label: "Within 7 days" }, { value: "30", label: "Within 30 days" }, { value: "past", label: "Past deadline" }])),
      count, results
    ].filter(Boolean);
  }

  /* ---- Workspace tabs ---- */

  function closurePanel(project) {
    const state = service.closure(project);
    const nameOf = (id) => (store.byId("users", id) || { name: "" }).name;
    const step = (ok, title, detail) => h("li", { class: "stage" + (ok ? " stage--done" : "") }, twoLines(title, detail));
    return ui.panel({ title: "Closing the project", body: h("div", null,
      h("ol", { class: "stages" },
        step(state.tasksDone, "All tasks completed", state.tasksDone ? "Done" : project.tasks.length ? `${plural(project.openTasks.length, "task")} still open` : "No tasks yet"),
        step(state.verified || state.closed, "Project Manager checks the deliverables", project.verifiedDate ? `${nameOf(project.verifiedById)}, ${utils.formatDate(project.verifiedDate)}` : "Waiting"),
        step(state.closed, "Operations confirms closure", state.closed ? [nameOf(project.closedById), utils.formatDate(project.closedDate)].filter(Boolean).join(", ") : "Waiting")),
      h("div", { class: "row stages__actions" },
        state.canVerify && ui.button({ label: "Deliverables checked", variant: "primary", onClick: () => { service.verify(project); done("Sent to Operations for closure"); } }),
        state.canClose && ui.button({ label: "Confirm closure", variant: "primary", onClick: () => { service.close(project); done("Project completed"); } }),
        state.closed && can.closeProject() && ui.button({ label: "Reopen project", onClick: () => { service.reopen(project); done("Project reopened"); } }))) });
  }

  /* Every Google Drive link of the project: its folders, the work and the deliverables */
  const workLinks = (project) => {
    const links = [...project.visibleTasks.flatMap((task) => taskService.links(task.id).map((link) => ({ url: link.url, text: link.label === "Submitted work" ? task.title : `${task.title}: ${link.label}` }))),
      ...service.deliverablesFor(project.id).filter((item) => item.url).map((item) => ({ url: item.url, text: `Deliverable: ${item.title}` }))];
    return links.filter((link, index) => links.findIndex((other) => other.url === link.url && other.text === link.text) === index);
  };
  function driveLinks(project) {
    const clientUrl = can.seeClient(project.client) && project.client.driveUrl;
    const work = workLinks(project);
    const links = [project.driveUrl && { url: project.driveUrl, text: "Project folder" }, clientUrl && { url: clientUrl, text: "Client folder" }, ...work.slice(0, 6)].filter(Boolean);
    const add = !project.driveUrl && can.leadsProject(project) && small("Add project folder", () => projectForm(project));
    if (!links.length && !add) return null;
    return h("div", { class: "drive-links" }, links.map((link) => h("div", null, outside(link.url, link.text))),
      work.length > 6 && h("a", { class: "text-link", href: router.href(`projects/${project.id}/files`) }, `See all ${work.length} links`), add && h("div", null, add));
  }

  function overviewTab(project) {
    const updates = service.updatesFor(project.id).slice(0, 4);
    const milestones = service.milestonesFor(project.id);
    const lead = can.leadsProject(project);
    const issues = [...project.blockers.map((task) => ({ task, badge: { label: "Blocked", tone: "warning" }, detail: task.blockedReason })),
      ...project.overdueTasks.filter((task) => task.status !== "BLOCKED").map((task) => ({ task, badge: { label: utils.formatDue(task.dueDate), tone: "danger" }, detail: labels.task[task.status].label }))];
    return h("div", { class: "grid" },
      at(6, ui.panel({ title: "Project details", actions: lead && small("Edit", () => projectForm(project), "Edit project details"), body: ui.details([
        ["Client", can.seeClient(project.client) ? h("a", { class: "text-link text-link--wrap", href: router.href("clients/" + project.clientId) }, project.client.name) : project.client.name],
        ["Project Manager", project.manager && project.manager.name],
        ["Team", project.team.map((person) => person.name).join(", ")],
        ["Service", service.serviceName(project.service)],
        ["Progress", ui.progress(project.progress, "Project progress")],
        ["Start date", utils.formatDate(project.startDate)],
        ["Deadline", twoLines(utils.formatDate(project.dueDate), !project.closed && utils.daysUntil(project.dueDate) < 0 && utils.formatDue(project.dueDate))],
        ["Google Drive", driveLinks(project)],
        ["Description", project.description]
      ]) })),
      at(6, ui.panel({ title: "Blockers and overdue tasks", flush: true, body: issues.length
        ? h("ul", { class: "rows" }, issues.map(({ task, badge, detail }) => h("li", null, h("div", null, h("p", { class: "rows__title" }, task.title), h("p", { class: "rows__detail" }, `${detail}. ${task.assignee}`)), h("div", { class: "rows__side" }, ui.badge(badge)))))
        : h("div", { class: "panel__body" }, ui.empty({ title: "Nothing is stuck", text: "Blocked and overdue tasks show here." })) })),
      at(6, ui.panel({ title: "Project updates", actions: can.postUpdate(project) && small("Post update", () => updateForm(project)), flush: true, body: updates.length
        ? h("ul", { class: "rows" }, updates.map((update) => h("li", null, h("div", { class: "update" },
          h("p", { class: "rows__detail" }, `${update.user}, ${utils.formatDateTime(new Date(update.at))}`), h("p", null, update.done),
          update.next && h("p", null, h("strong", null, "Next: "), update.next), update.help && h("p", { class: "update__help" }, h("strong", null, "Needs help: "), update.help)))))
        : h("div", { class: "panel__body" }, ui.empty({ title: "No updates yet", text: "The Project Manager and team post short reports here." })) })),
      at(6, ui.panel({ title: "Milestones", actions: lead && small("Add milestone", () => milestoneForm(project)), body: milestones.length
        ? h("ul", null, milestones.map((item) => h("li", { class: "milestone" },
          h("label", { class: "check" }, h("input", { type: "checkbox", checked: item.done, disabled: !lead, onChange: (event) => { service.setMilestone(item.id, project, event.target.checked); done(event.target.checked ? "Milestone reached" : "Milestone reopened"); } }), twoLines(item.title, utils.formatDate(item.date))),
          lead && small("Edit", () => milestoneForm(project, item), "Edit " + item.title))))
        : ui.empty({ title: "No milestones yet", text: "Add key dates, such as concept approval or launch." }) })),
      at(12, closurePanel(project)));
  }

  function archivePanel(project) {
    const tasks = project.visibleTasks.filter(can.isArchived);
    if (!tasks.length) return null;
    const files = new Map(tasks.map((task) => taskService.archiveOf(task.id)).map((entry) => [entry.fileUrl, entry.fileName]));
    return h("div", { class: "prompt" }, h("p", null, h("strong", null, `${plural(tasks.length, "completed task")} archived. `), tasks.length === 1 ? "It still counts in the progress." : "They still count in the progress."), h("div", { class: "row" }, [...files].map(([url, name]) => outside(url, "Open the archive", "Open " + name))));
  }

  function tasksTab(project) {
    const lead = can.leadsProject(project);
    const shown = project.visibleTasks.filter((task) => !can.isArchived(task));
    return h("div", null,
      h("div", { class: "tab-head" }, h("h2", null, "Tasks"), lead && !project.closed && h("div", { class: "row" }, ui.button({ label: "Upload content calendar", onClick: () => Creadix.calendarImport(project) }), ui.button({ label: "Add task", variant: "primary", onClick: () => taskForm(null, project.id) }))),
      archivePanel(project),
      shown.length ? ui.table({
        caption: "Tasks", columns: ["Task", "Assigned to", "Deadline", "Priority", "Status", "Actions"],
        rows: shown.map((task) => [
          twoLines(h("a", { class: "text-link text-link--wrap", href: router.href("tasks/" + task.id) }, task.title), task.blockedReason || (task.workUrl && outside(task.workUrl, "Open work", "Open work for " + task.title))),
          task.assigneeId ? task.assignee : muted("Not assigned"),
          projectStatus.isOverdue(task) ? h("span", { class: "rows__late" }, utils.formatDue(task.dueDate)) : projectStatus.isOpen(task) ? utils.formatDue(task.dueDate) : utils.formatDate(task.dueDate),
          ui.badge(labels.priority[task.priority]), ui.badge(labels.task[task.status]),
          project.closed ? "" : h("div", { class: "row row--tight" }, can.updateTask(task) && small("Report", () => reportForm(task), "Report progress on " + task.title), can.delegateTask(task) && small("Assign", () => delegateForm(task), "Assign " + task.title), lead && small("Edit", () => taskForm(task), "Edit " + task.title))
        ])
      }) : project.visibleTasks.length ? null : emptyPanel({ title: "No tasks yet", text: "Add the first task to start tracking progress." }));
  }

  function timelineTab(project) {
    return ui.panel({ title: "Timeline", body: h("ol", { class: "timeline" }, service.timeline(project).map((item) =>
      h("li", { class: `timeline__item timeline__item--${item.kind}${item.done ? " is-done" : ""}${item.late ? " is-late" : ""}` },
        h("span", { class: "timeline__date" }, utils.formatDate(item.date)),
        twoLines(item.title, [item.kind === "milestone" && "Milestone", item.detail, item.done ? "Done" : item.late ? "Late" : null].filter(Boolean).join(", "))))) });
  }

  function deliverablesTab(project) {
    const items = service.deliverablesFor(project.id);
    const canEdit = can.postUpdate(project);
    return h("div", null,
      h("div", { class: "tab-head" }, h("h2", null, "Deliverables"), canEdit && ui.button({ label: "Add deliverable", variant: "primary", onClick: () => deliverableForm(project) })),
      items.length ? ui.table({ caption: "Deliverables", columns: ["Deliverable", "Version", "Status", "File", "Change"],
        rows: items.map((item) => [item.title, version(item.version), ui.badge(labels.deliverable[item.status]), item.url ? outside(item.url, "Open file", "Open " + item.title) : muted("Not linked"), canEdit ? small("Edit", () => deliverableForm(project, item), "Edit " + item.title) : ""]) })
        : emptyPanel({ title: "No deliverables yet", text: "List what the client receives, with its version and Google Drive link." }),
      h("div", { class: "comments-below" }, Creadix.commentThread({ comments: service.deliverableComments(project.id), handles: taskService.handles,
        about: items.length ? { label: "About", options: [{ value: "", label: "All deliverables" }, ...items.map((item) => ({ value: item.id, label: item.title }))] } : null,
        onSend: (text, parentId, deliverableId) => service.commentDeliverable(project, text, parentId, deliverableId || null) })));
  }

  function approvalsTab(project) {
    const approvals = service.approvalsFor(project.id);
    return h("div", null, ui.notice("Shows what is waiting. Approving, rejecting and history come with the Approvals module."),
      approvals.length ? ui.table({ caption: "Pending approvals", columns: ["Task", "Waiting for", "Since"],
        rows: approvals.map((item) => [item.task.title, ui.badge(labels.approvalStage[item.stage]), item.waiting ? plural(item.waiting, "day") + " ago" : "Today"]) })
        : emptyPanel({ title: "Nothing is waiting", text: "Tasks sent to Internal review or Client approval appear here." }));
  }

  function filesTab(project) {
    const url = project.driveUrl || (can.seeClient(project.client) && project.client.driveUrl);
    const links = workLinks(project);
    return h("div", { class: "grid" },
      at(6, ui.panel({ title: "Project folder", body: url
        ? ui.empty({ title: project.driveUrl ? "Folder linked" : "Using the client's folder", text: project.driveUrl ? "Opens in Google Drive with your own access." : "This project has no folder of its own yet.", action: h("a", { class: "btn btn--secondary", href: url, target: "_blank", rel: "noopener noreferrer" }, "Open in Google Drive") })
        : ui.empty({ title: "No folder linked", text: "Add the Google Drive link in the project details." }) })),
      at(6, ui.panel({ title: "Work and deliverables", body: links.length
        ? h("ul", { class: "folders" }, links.map((link) => h("li", null, outside(link.url, link.text))))
        : ui.empty({ title: "No work links yet", text: "Links from tasks and deliverables are collected here." }) })),
      project.type === "ONE_TIME" && at(6, ui.panel({ title: "Standard project folders", body: h("div", null, h("p", { class: "muted" }, "The structure to set up in Google Drive."),
        h("ul", { class: "folders" }, h("li", null, h("strong", null, project.name.replace(/\s+/g, "_"))), projectFolders.map((folder) => h("li", { class: "folders__sub" }, folder)))) })));
  }

  const historyTab = (project) => Creadix.historyPanel(activity.forProject(project.id), { empty: { title: "No activity yet", text: "Every change to this project and its tasks is recorded here, also what is removed." } });

  const TABS = [["overview", "Overview", overviewTab], ["tasks", "Tasks", tasksTab], ["timeline", "Timeline", timelineTab], ["deliverables", "Deliverables", deliverablesTab],
    ["approvals", "Approvals", approvalsTab], ["files", "Files", filesTab], ["history", "History", historyTab]];

  function projectPage(id, tab) {
    const back = h("a", { class: "back-link", href: router.href("projects") }, "All projects");
    const project = service.get(id);
    if (!project) return [back, ui.pageHead({ title: "Project not found" }), emptyPanel({ title: "This project is not in the list", text: "It may have been removed, created in another browser, or belong to someone else." })];
    const [key, , view] = TABS.find(([name]) => name === tab) || TABS[0];
    const removeProject = () => confirmDialog({ title: "Remove this project?", text: `${project.name} and its ${plural(project.tasks.length, "task")} disappear from every list. The removal stays in the client's history. Use this only for projects made by mistake.`, confirmLabel: "Remove project",
      onConfirm: () => { service.remove(project.id); router.go("projects"); ui.toast("Project removed"); } });
    return [
      back,
      ui.pageHead({ title: project.name, intro: h("span", { class: "badges" }, ui.badge(labels.project[project.status]), project.flags.map((flag) => ui.badge(labels.flag[flag])), project.sample && ui.badge({ label: "Sample data" })),
        actions: h("div", { class: "row" }, can.closeProject() && ui.button({ label: "Remove", onClick: removeProject }), can.postUpdate(project) && ui.button({ label: "Post update", variant: "primary", onClick: () => updateForm(project) })) }),
      ui.tabs(project.name, TABS.map(([name, label]) => ({ label, href: router.href(`projects/${project.id}${name === "overview" ? "" : "/" + name}`), current: name === key }))),
      view(project)
    ];
  }

  const page = (item, recordId, tab) => recordId ? projectPage(recordId, tab) : listPage();
  page.resetFilters = () => Object.keys(filters).forEach((key) => { filters[key] = ""; });
  return page;
})();
