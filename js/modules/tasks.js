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
      results.replaceChildren(tasks.length ? (view === "board" ? boardView(tasks) : listView(tasks)) : visible.length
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
        filter("due", "Deadline", [{ value: "late", label: "Overdue" }, { value: "today", label: "Today" }, { value: "7", label: "Within 7 days" }, { value: "30", label: "Within 30 days" }]),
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

  /* Names after @ are shown in bold when they match someone */
  function commentText(comment) {
    const names = comment.mentions.map((id) => store.byId("users", id)).filter(Boolean).flatMap(service.handles).map((name) => "@" + name.toLowerCase());
    return h("p", { class: "comment__text" }, comment.text.split(/(@\p{L}+)/u).map((part) => names.includes(part.toLowerCase()) ? h("strong", { class: "mention" }, part) : part));
  }

  function commentBox(task, parentId, onCancel) {
    const box = ui.field({ label: parentId ? "Reply" : "Add a comment", type: "textarea", hint: "Type @ and a first name to notify someone." });
    const area = box.querySelector("textarea");
    const mention = ui.field({ label: "Mention", options: [{ value: "", label: "Choose a person" }, ...store.where("users", { status: "ACTIVE" }).filter((user) => user.id !== store.currentUser().id && user.role !== "FINANCE").map((user) => ({ value: service.handles(user)[0], label: user.name }))],
      onChange: (event) => { if (!event.target.value) return; area.value = `${area.value}${area.value && !/\s$/.test(area.value) ? " " : ""}@${event.target.value} `; event.target.value = ""; area.focus(); } });
    const send = () => {
      const result = service.addComment(task, area.value, parentId);
      if (result.errors) { ui.toast(result.errors.text); return area.focus(); }
      done(parentId ? "Reply sent" : "Comment added");
    };
    return h("div", { class: "comment-box" }, box, h("div", { class: "comment-box__foot" }, mention, h("div", { class: "row" }, onCancel && ui.button({ label: "Cancel", onClick: onCancel }), ui.button({ label: parentId ? "Send reply" : "Send comment", variant: "primary", onClick: send }))));
  }

  function commentsPanel(task) {
    const comments = service.comments(task.id);
    const head = (comment) => h("p", { class: "comment__head" }, h("strong", null, comment.user), h("span", { class: "cell-detail" }, utils.formatDateTime(new Date(comment.at))));
    return ui.panel({ title: comments.length ? `Comments, ${comments.reduce((sum, comment) => sum + 1 + comment.replies.length, 0)}` : "Comments", body: h("div", null,
      h("ul", { class: "comments" }, comments.map((comment) => {
        const slot = h("div");
        const reply = small("Reply", () => { slot.replaceChildren(commentBox(task, comment.id, () => slot.replaceChildren())); slot.querySelector("textarea").focus(); }, "Reply to " + comment.user);
        return h("li", { class: "comment" }, head(comment), commentText(comment),
          comment.replies.length > 0 && h("ul", { class: "comment__replies" }, comment.replies.map((entry) => h("li", null, head(entry), commentText(entry)))), reply, slot);
      })), commentBox(task)) });
  }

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
    const open = !task.project.closed;
    const removeTask = () => confirmDialog({ title: "Remove this task?", text: `${task.title} disappears from every list. Use this only for tasks made by mistake.`, confirmLabel: "Remove task", onConfirm: () => { service.remove(task.id); router.go("tasks"); ui.toast("Task removed"); } });
    return [
      back,
      ui.pageHead({ title: task.title, intro: h("span", { class: "badges" }, ui.badge(labels.task[task.status]), task.overdue && ui.badge({ label: utils.formatDue(task.dueDate), tone: "danger" }), task.sample && ui.badge({ label: "Sample data" })),
        actions: open && h("div", { class: "row" }, lead && ui.button({ label: "Remove", onClick: removeTask }), can.delegateTask(task) && ui.button({ label: "Assign", onClick: () => delegateForm(task) }), lead && ui.button({ label: "Edit", onClick: () => taskForm(task) }),
          can.updateTask(task) && ui.button({ label: "Report progress", variant: "primary", onClick: () => reportForm(task) })) }),
      h("div", { class: "grid" },
        at(8, h("div", { class: "stack stack--loose" },
          task.blockedReason && h("div", { class: "blocked-note" }, h("strong", null, "Blocked: "), task.blockedReason),
          ui.panel({ title: "Description", body: task.description ? h("p", { class: "pre" }, task.description) : h("p", { class: "muted" }, "No description yet.") }),
          checklistPanel(task), commentsPanel(task))),
        at(4, h("div", { class: "stack stack--loose" },
          ui.panel({ title: "Details", body: ui.details([
            ["Assigned to", task.assigneeId && task.assignee],
            ["Deadline", utils.formatDate(task.dueDate)],
            ["Priority", ui.badge(labels.priority[task.priority])],
            ["Client", can.seeClient(task.client) ? h("a", { class: "text-link text-link--wrap", href: router.href("clients/" + task.client.id) }, task.client.name) : task.client.name],
            ["Project", can.seeProject(task.project) ? h("a", { class: "text-link text-link--wrap", href: router.href("projects/" + task.projectId) }, task.project.name) : task.project.name],
            ["Project Manager", (store.byId("users", task.project.managerId) || {}).name]
          ]) }),
          linksPanel(task), historyPanel(task))))
    ];
  }

  const page = (item, recordId) => recordId ? taskPage(recordId) : listPage();
  page.resetFilters = () => { filters = null; boardScroll = 0; };
  return page;
})();
