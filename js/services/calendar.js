/* Content calendar: one task for each content date. Uploading the calendar again
   updates what it created before and never makes the same content twice. */
Creadix.calendarService = (function () {
  const { store, utils, activity } = Creadix;
  const same = (text) => (text || "").trim().toLowerCase().replace(/\s+/g, " ");

  /* What each row means for this project: NEW, SAME, MOVED (date), RENAMED or REMOVED
     (someone removed its task earlier). rows: { date, title } */
  function compare(projectId, rows) {
    const known = store.where("calendarItems", { projectId }).slice();
    const result = rows.map((row) => ({ ...row, state: "NEW", item: null }));
    const match = (state, test) => result.forEach((row) => {
      if (row.item) return;
      const candidates = known.filter((item) => test(item, row));
      if (candidates.length !== 1 && state !== "SAME") return; // unclear: treat as new
      if (!candidates.length) return;
      row.item = candidates[0];
      row.state = store.byId("tasks", row.item.taskId) ? state : "REMOVED";
      known.splice(known.indexOf(row.item), 1);
    });
    // Only rows that are not matched yet, so four "Reels, KOL" can be told apart
    const once = (row, key) => result.filter((other) => !other.item && same(other[key]) === same(row[key])).length === 1;
    match("SAME", (item, row) => item.date === row.date && same(item.title) === same(row.title));
    match("MOVED", (item, row) => once(row, "title") && same(item.title) === same(row.title));
    match("RENAMED", (item, row) => once(row, "date") && item.date === row.date);
    const gone = known.filter((item) => store.byId("tasks", item.taskId));
    return { rows: result, gone };
  }

  const doneAlready = (taskId) => (store.byId("tasks", taskId) || {}).status === "COMPLETED";

  function importRows(project, rows, assigneeId) {
    if (!rows.length) return { errors: { rows: "Choose at least one content date." } };
    const count = { added: 0, changed: 0 };
    compare(project.id, rows).rows.forEach((row) => {
      if (row.state === "SAME") return;
      if (row.state === "MOVED" || row.state === "RENAMED") {
        if (doneAlready(row.item.taskId)) return;
        store.update("tasks", row.item.taskId, row.state === "MOVED" ? { dueDate: row.date } : { title: row.title, description: row.description });
        store.update("calendarItems", row.item.id, { date: row.date, title: row.title });
        count.changed += 1;
        return;
      }
      const task = store.create("tasks", { projectId: project.id, title: row.title, description: row.description, assigneeId, dueDate: row.date, priority: "MEDIUM", status: "TO_DO" });
      if (row.item) store.update("calendarItems", row.item.id, { taskId: task.id, date: row.date, title: row.title });
      else store.create("calendarItems", { projectId: project.id, taskId: task.id, date: row.date, title: row.title });
      count.added += 1;
    });
    if (!count.added && !count.changed) return { errors: { rows: "These content dates are already in the tasks." } };
    if (count.added && project.verifiedDate) store.update("projects", project.id, { verifiedDate: null, verifiedById: null });
    const summary = [count.added && `${utils.plural(count.added, "task")} added`, count.changed && `${utils.plural(count.changed, "task")} changed`].filter(Boolean).join(", ");
    activity.add({ action: `Uploaded the content calendar: ${summary}.`, entity: "projects", recordId: project.id, clientId: project.clientId, projectId: project.id });
    // One message instead of one for every task
    if (assigneeId && count.added) Creadix.notify({ userId: assigneeId, category: "Assignment", text: `${utils.plural(count.added, "content task")} from the content calendar ${count.added === 1 ? "was" : "were"} assigned to you, ${project.name}.`, path: "tasks" });
    return { count, summary };
  }

  return { compare, importRows };
})();
