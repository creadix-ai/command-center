/* Task Management: list, board, and one page per task. */
Creadix.pages = Creadix.pages || {};

Creadix.pages.tasks = (function () {
  const { h, ui, utils, store, storage, router, formDialog, confirmDialog, taskService: service, activity, permissions: can } = Creadix;
  const { labels } = Creadix.data;
  const { taskForm, reportForm, delegateForm } = Creadix.taskForms;
  const { at, twoLines, muted, outside, small, choices, people, emptyPanel, done, saver } = Creadix.helpers;
  const { plural } = utils;
  const EMPTY = { text: "", client: "", project: "", assignee: "", priority: "", status: "", due: "" };
  const DONE_ON_BOARD = 5;
  const EDGE = 80; // px from the side where dragging scrolls the board
  let filters = null;
  let boardScroll = 0;

  /* People start with their own work, managers with everything they can see */
  function startFilters() {
    const { role } = store.currentUser();
    return { ...EMPTY, status: "", assignee: role === "FREELANCER" ? "me" : role === "CREATIVE" ? "team" : "" };
  }
  const taskHref = (task) => router.href("tasks/" + task.id);
  const due = (task) => h("span", { class: task.overdue ? "rows__late nowrap" : "nowrap" }, task.open ? utils.formatDue(task.dueDate) : utils.formatDate(task.dueDate));
  const actions = (task) => h("div", { class: "row row--tight" },
    can.updateTask(task) && small("Report", () => reportForm(task), "Report progress on " + task.title),
    can.delegateTask(task) && small("Assign", () => delegateForm(task), "Assign " + task.title),
    can.leadsProject(task.project) && small("Edit", () => taskForm(task), "Edit " + task.title));

  /* ---- List and board ---- */

  const listView = (tasks) => ui.table({
    caption: "Tasks", className: "table-wrap--trim", columns: ["Task", "Client and project", "Assigned to", "Deadline", "Priority", "Status", "Actions"],
    rows: tasks.map((task) => [
      twoLines(h("a", { class: "text-link text-link--wrap", href: taskHref(task) }, task.title), task.blockedReason || (task.sample && "Sample")),
      twoLines(task.client.name, task.project.name),
      task.assigneeId ? task.assignee : muted("Not assigned"),
      due(task), ui.badge(labels.priority[task.priority]), ui.badge(labels.task[task.status]),
      task.project.closed ? "" : actions(task)
    ])
  });

  /* Dropping a card reports the new status. Blocked asks for the reason first. */
  function drop(id, status) {
    const task = service.get(id);
    if (!task || task.status === status) return;
    if (!service.statusesFor(task.project, task).includes(status)) return ui.toast("Only the Project Manager can complete a task. Move it to Internal review.");
    if (status === "BLOCKED") return reportForm(task, status);
    service.report(id, { status, workUrl: task.workUrl });
    done(`${task.title} moved to ${labels.task[status].label}`);
  }

  function card(task) {
    const movable = can.updateTask(task) && !task.project.closed;
    const steps = service.checklist(task.id);
    const facts = [steps.length && `${steps.filter((step) => step.done).length} of ${plural(steps.length, "step")}`, service.comments(task.id).length && plural(service.comments(task.id).length, "comment")].filter(Boolean).join(", ");
    return h("li", { class: "card" + (movable ? " card--movable" : ""), draggable: movable ? "true" : null, "data-task": task.id,
      onDragstart: (event) => { event.dataTransfer.setData("text/plain", task.id); event.dataTransfer.effectAllowed = "move"; event.currentTarget.classList.add("is-dragging"); },
      onDragend: (event) => event.currentTarget.classList.remove("is-dragging") },
      h("a", { class: "text-link text-link--wrap card__title", href: taskHref(task), draggable: "false" }, task.title),
      h("p", { class: "cell-detail" }, task.client.name),
      task.blockedReason && h("p", { class: "card__blocked" }, task.blockedReason),
      facts && h("p", { class: "cell-detail" }, facts),
      h("div", { class: "card__foot" }, due(task), ["URGENT", "HIGH"].includes(task.priority) && ui.badge(labels.priority[task.priority])),
      h("div", { class: "card__foot" }, h("span", { class: "cell-detail" }, task.assignee), movable && small("Move", () => reportForm(task), "Move " + task.title)));
  }

  function boardView(tasks) {
    const board = h("div", { class: "board", tabindex: "0", role: "region", "aria-label": "Task board, scrolls sideways" }, Object.entries(labels.task).map(([status, { label }]) => {
      const inColumn = tasks.filter((task) => task.status === status);
      const latest = status === "COMPLETED" ? [...inColumn].sort((a, b) => b.dueDate.localeCompare(a.dueDate)).slice(0, DONE_ON_BOARD) : inColumn;
      const column = h("section", { class: "column", "data-status": status, "aria-label": label },
        h("h2", { class: "column__title" }, label, h("span", { class: "column__count" }, String(inColumn.length))),
        h("ul", { class: "column__cards" }, latest.map(card)),
        inColumn.length > latest.length && h("p", { class: "cell-detail column__more" }, `${inColumn.length - latest.length} more in the list view`));
      column.addEventListener("dragover", (event) => { event.preventDefault(); column.classList.add("is-target"); });
      column.addEventListener("dragleave", (event) => { if (!column.contains(event.relatedTarget)) column.classList.remove("is-target"); });
      column.addEventListener("drop", (event) => { event.preventDefault(); column.classList.remove("is-target"); drop(event.dataTransfer.getData("text/plain"), status); });
      return column;
    }));
    // Keep the position after a change, and scroll when a card is dragged to the side
    board.addEventListener("scroll", () => { boardScroll = board.scrollLeft; });
    board.addEventListener("dragover", (event) => {
      const { left, right } = board.getBoundingClientRect();
      if (event.clientX > right - EDGE) board.scrollLeft += 14;
      else if (event.clientX < left + EDGE) board.scrollLeft -= 14;
    });
    const keep = boardScroll;
    requestAnimationFrame(() => { board.scrollLeft = keep; });
    return board;
  }

  function listPage() {
    filters = filters || startFilters();
    const view = storage.get("taskView", "list");
    const visible = service.list();
    const count = h("p", { class: "result-count", role: "status" });
    const results = h("div");

    function paint() {
      const tasks = service.list(filters);
      count.textContent = Object.values(filters).some(Boolean) ? `${tasks.length} of ${plural(visible.length, "task")}` : plural(visible.length, "task");
      if (view === "board") { // also without tasks, so the board can always be opened
        results.replaceChildren(boardView(tasks));
        if (!tasks.length) results.prepend(h("p", { class: "muted board__note" }, visible.length ? "No tasks match these filters." : "No tasks yet. Tasks assigned to you appear here."));
        return;
      }
      results.replaceChildren(tasks.length ? listView(tasks) : visible.length
        ? emptyPanel({ title: "No tasks match", text: "Change the search or clear the filters.", action: ui.button({ label: "Clear filters", onClick: () => { filters = { ...EMPTY }; Creadix.refresh(); } }) })
        : emptyPanel({ title: "No tasks yet", text: "Tasks assigned to you appear here." }));
    }
    const unique = (items) => [...new Map(items.map((item) => [item.id, item])).values()].map((item) => ({ value: item.id, label: item.name })).sort((a, b) => a.label.localeCompare(b.label));
    const filter = (key, label, options) => ui.field({ label, value: filters[key], options: [{ value: "", label: "All" }, ...options], onChange: (event) => { filters[key] = event.target.value; paint(); } });
    const viewButton = (name, label) => h("button", { type: "button", class: "toggle__option", "aria-pressed": String(view === name), onClick: () => { storage.set("taskView", name); Creadix.refresh(); document.querySelector('.toggle [aria-pressed="true"]').focus(); } }, label);
    const canAdd = store.all("projects").some((project) => !project.closed && can.leadsProject(project)) && can.addProject();

    paint();
    return [
      ui.pageHead({ title: "Tasks", intro: "Who is doing what, and when it is due.", actions: h("div", { class: "row" },
        h("div", { class: "toggle", role: "group", "aria-label": "View" }, viewButton("list", "List"), viewButton("board", "Board")),
        canAdd && ui.button({ label: "Add task", variant: "primary", onClick: () => taskForm() })) }),
      h("div", { class: "filters filters--seven", role: "search", "aria-label": "Filter tasks" },
        ui.field({ label: "Search", type: "search", value: filters.text, placeholder: "Name or client", onInput: (event) => { filters.text = event.target.value; paint(); } }),
        filter("assignee", "Assigned to", [{ value: "me", label: "Me" }, can.myTeam().length > 0 && { value: "team", label: "Me and my team" },
          ...people().filter((person) => person.value !== store.currentUser().id && visible.some((task) => task.assigneeId === person.value)), { value: "none", label: "Not assigned" }].filter(Boolean)),
        filter("status", "Status", [{ value: "OPEN", label: "All open" }, ...choices("task")]),
        filter("due", "Deadline", [{ value: "late", label: "Overdue" }, { value: "today", label: "Today" }, { value: "7", label: "Within 7 days" }, { value: "14", label: "Within 14 days" }, { value: "30", label: "Within 30 days" }]),
        filter("priority", "Priority", choices("priority")),
        filter("client", "Client", unique(visible.map((task) => task.client))),
        filter("project", "Project", [...new Map(visible.map((task) => [task.projectId, task])).values()].map((task) => ({ value: task.projectId, label: `${task.client.name}: ${task.project.name}` })).sort((a, b) => a.label.localeCompare(b.label)))),
      count, results
    ];
  }

  /* ---- One task ---- */

  function checklistPanel(task) {
    const steps = service.checklist(task.id);
    const editable = can.updateTask(task) && !task.project.closed;
    const add = () => formDialog({ title: "Add checklist step", submitLabel: "Add step", fields: [{ name: "text", label: "Step", required: true, wide: true }], onSave: saver(({ text }) => service.addStep(task, text), "Step added") });
    return ui.panel({ title: steps.length ? `Checklist, ${steps.filter((step) => step.done).length} of ${steps.length}` : "Checklist", actions: editable && small("Add step", add), body: steps.length
      ? h("ul", null, steps.map((step) => h("li", { class: "milestone" },
        h("label", { class: "check" }, h("input", { type: "checkbox", checked: step.done, disabled: !editable, "data-check": step.id, onChange: (event) => { service.setStep(task, step.id, event.target.checked); done(event.target.checked ? "Step done" : "Step reopened"); document.querySelector(`[data-check="${step.id}"]`)?.focus(); } }), h("span", { class: step.done ? "is-struck" : "" }, step.text)),
        editable && small("Remove", () => { service.removeStep(task, step.id); done("Step removed"); }, "Remove step " + step.text))))
      : ui.empty({ title: "No steps yet", text: "Split the task into smaller steps." }) });
  }

  const commentsPanel = (task) => Creadix.commentThread({ comments: service.comments(task.id), handles: service.handles, onSend: task.archived ? null : (text, parentId) => service.addComment(task, text, parentId) });

  function linksPanel(task) {
    const links = service.links(task.id);
    const add = () => formDialog({ title: "Add Google Drive link", submitLabel: "Add link", fields: [{ name: "label", label: "What is it?", wide: true }, { name: "url", label: "Link", type: "url", required: true, wide: true }], onSave: saver((values) => service.addLink(task, values), "Link added") });
    return ui.panel({ title: "Google Drive links", actions: can.updateTask(task) && small("Add link", add), body: links.length
      ? h("ul", null, links.map((link) => h("li", { class: "link-row" }, outside(link.url, link.label), h("span", { class: "cell-detail" }, (store.byId("users", link.userId) || {}).name))))
      : ui.empty({ title: "No links yet", text: "Submit work by adding its Google Drive link." }) });
  }

  function historyPanel(task) {
    const entries = activity.forTask(task.id);
    return ui.panel({ title: "Activity history", flush: true, body: entries.length
      ? h("ul", { class: "rows" }, entries.map((entry) => h("li", null, h("div", null, h("p", { class: "rows__detail rows__detail--dark" }, entry.action), h("p", { class: "rows__detail" }, `${entry.user}, ${utils.formatDateTime(new Date(entry.at))}`)))))
      : h("div", { class: "panel__body" }, ui.empty({ title: "No activity yet", text: "Changes to this task are recorded here." })) });
  }

  function taskPage(id) {
    const back = h("a", { class: "back-link", href: router.href("tasks") }, "All tasks");
    const task = service.get(id);
    if (!task) return [back, ui.pageHead({ title: "Task not found" }), emptyPanel({ title: "This task is not in your list", text: "It may have been removed, created in another browser, or belong to someone else." })];
    const lead = can.leadsProject(task.project);
    const open = !task.project.closed && !task.archived;
    const archive = task.status === "COMPLETED" && service.archiveOf(task.id);
    const removeTask = () => confirmDialog({ title: "Remove this task?", text: `${task.title} disappears from every list. The removal stays in the project history. Use this only for tasks made by mistake.`, confirmLabel: "Remove task", onConfirm: () => { service.remove(task.id); router.go("tasks"); ui.toast("Task removed"); } });
    return [
      back,
      ui.pageHead({ title: task.title, intro: h("span", { class: "badges" }, ui.badge(labels.task[task.status]), task.overdue && ui.badge({ label: utils.formatDue(task.dueDate), tone: "danger" }), task.sample && ui.badge({ label: "Sample data" })),
        actions: open && h("div", { class: "row" }, lead && ui.button({ label: "Remove", onClick: removeTask }), can.delegateTask(task) && ui.button({ label: "Assign", onClick: () => delegateForm(task) }), lead && ui.button({ label: "Edit", onClick: () => taskForm(task) }),
          can.updateTask(task) && ui.button({ label: "Report progress", variant: "primary", onClick: () => reportForm(task) })) }),
      h("div", { class: "grid" },
        at(8, h("div", { class: "stack stack--loose" },
          task.archived && ui.notice(`Archived in Google Drive on ${utils.formatDateTime(new Date(archive.archivedAt))}. This task can no longer be changed.`),
          task.blockedReason && h("div", { class: "blocked-note" }, h("strong", null, "Blocked: "), task.blockedReason),
          ui.panel({ title: "Description", body: task.description ? h("p", { class: "pre" }, task.description) : h("p", { class: "muted" }, "No description yet.") }),
          checklistPanel(task), commentsPanel(task))),
        at(4, h("div", { class: "stack stack--loose" },
          ui.panel({ title: "Details", body: ui.details([
            ["Assigned to", task.assigneeId && task.assignee],
            ["Deadline", utils.formatDate(task.dueDate)],
            archive && (task.archived ? ["Archive", outside(archive.fileUrl, "Open in Google Drive")] : ["Moves to archive", utils.formatDate(new Date(Date.parse(archive.completedAt) + (30 * 24 + 7) * 3600000).toISOString().slice(0, 10))]),
            ["Priority", ui.badge(labels.priority[task.priority])],
            ["Client", can.seeClient(task.client) ? h("a", { class: "text-link text-link--wrap", href: router.href("clients/" + task.client.id) }, task.client.name) : task.client.name],
            ["Project", can.seeProject(task.project) ? h("a", { class: "text-link text-link--wrap", href: router.href("projects/" + task.projectId) }, task.project.name) : task.project.name],
            ["Project Manager", (store.byId("users", task.project.managerId) || {}).name]
          ].filter(Boolean)) }),
          linksPanel(task), historyPanel(task))))
    ];
  }

  const page = (item, recordId) => recordId ? taskPage(recordId) : listPage();
  page.resetFilters = () => { filters = null; boardScroll = 0; };
  return page;
})();
