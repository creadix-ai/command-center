/* Content calendar: one task for each content date. Uploading the calendar again
   updates what it created before and never makes the same content twice. */
Creadix.calendarService = (function () {
  const { store, utils, activity } = Creadix;
  const newLinks = (taskId, row) => (row.links || []).filter((link) => !store.where("taskLinks", { taskId }).some((known) => known.url === link.url));
  /* Designers finish 7 or 14 days before the content is posted. Decided on 29 Dec 2026 */
  const LEADS = [7, 14], START = 14;

  /* When that day has already passed, the design is due tomorrow, but never after the posting day */
  function designDue(date, lead = LEADS[0]) {
    const due = utils.addDays(date, -lead), tomorrow = utils.addDays(utils.today(), 1);
    return due >= tomorrow ? due : tomorrow < date ? tomorrow : date;
  }
  /* Short names for the designers: "KV Reels 4 Jan 2027", with the posting date. The
     calendar's own title goes into the description. Decided on 30 Dec 2026 */
  const KINDS = [[/\b(reels?|videos?)\b/i, "Reels"], [/\bcarr?ousels?\b/i, "Carousel"], [/\b(story|stories)\b/i, "Story"], [/\b(feeds?|images?|single|photos?|foto|gambar|posts?|static)\b/i, "Image"]];
  function taskName({ date, title }) {
    const [output, ...rest] = title.split(":");
    const known = KINDS.find(([pattern]) => pattern.test(output));
    const kind = known ? known[1] : rest.length && output.length <= 30 ? output.replace(/^KV\b\s*/i, "").trim() : "";
    return ["KV", kind, utils.formatDate(date)].filter(Boolean).join(" ");
  }
  /* Two posts of the same kind on one day become "(2)", "(3)" */
  function freeName(projectId, entry, taskId = null) {
    const name = taskName(entry), used = store.where("tasks", { projectId }).filter((task) => task.id !== taskId).map((task) => task.title);
    let free = name;
    for (let number = 2; used.includes(free); number += 1) free = `${name} (${number})`;
    return free;
  }
  /* A name that a person typed is never replaced */
  const isAutomatic = (task, item) => task.title === item.title || task.title.replace(/ \(\d+\)$/, "") === taskName(item);

  /* The first lines of the description follow the calendar, the rest stays as it was written */
  function describe({ date, title }, due, text) {
    const start = utils.addDays(date, -START);
    const rest = (text || "").replace(/^(?:(?:Content|Posting date|Content date|Start design): [^\n]*(?:\n|$))+/, "");
    return [`Content: ${title}`, `Posting date: ${utils.formatDate(date)}`, start >= utils.today() && start < due && `Start design: ${utils.formatDate(start)}`, rest].filter(Boolean).join("\n");
  }
  const same = (text) => (text || "").trim().toLowerCase().replace(/\s+/g, " ");

  /* What each row means for this project: NEW, SAME, MOVED (date), RENAMED, LINKS (same,
     with new links) or REMOVED (someone removed its task earlier). rows: { date, title } */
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
    result.forEach((row) => { if (row.state === "SAME" && newLinks(row.item.taskId, row).length) row.state = "LINKS"; });
    const gone = known.filter((item) => store.byId("tasks", item.taskId));
    return { rows: result, gone };
  }

  const doneAlready = (taskId) => (store.byId("tasks", taskId) || {}).status === "COMPLETED";

  /* lead: how many days before posting the design must be finished */
  function importRows(project, rows, assigneeId, lead = LEADS[0]) {
    if (!rows.length) return { errors: { rows: "Choose at least one content date." } };
    const count = { added: 0, changed: 0 };
    const addLinks = (taskId, row) => newLinks(taskId, row).forEach(({ label, url }) => store.create("taskLinks", { taskId, label, url, userId: store.currentUser().id }));
    compare(project.id, rows).rows.forEach((row) => {
      if (row.state === "SAME") return;
      const dueDate = designDue(row.date, lead);
      if (["MOVED", "RENAMED", "LINKS"].includes(row.state)) {
        if (doneAlready(row.item.taskId)) return;
        addLinks(row.item.taskId, row);
        count.changed += 1;
        if (row.state === "LINKS") return;
        const task = store.byId("tasks", row.item.taskId), moved = row.state === "MOVED";
        store.update("tasks", task.id, { ...(moved ? { dueDate } : {}), ...(isAutomatic(task, row.item) ? { title: freeName(project.id, row, task.id) } : {}),
          description: describe(row, moved ? dueDate : task.dueDate, moved ? task.description : row.description) });
        store.update("calendarItems", row.item.id, { date: row.date, title: row.title });
        return;
      }
      const task = store.create("tasks", { projectId: project.id, title: freeName(project.id, row), description: describe(row, dueDate, row.description), assigneeId, dueDate, priority: "MEDIUM", status: "TO_DO" });
      addLinks(task.id, row);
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

  /* Tasks added before 30 Dec 2026 still carry the calendar's title. Run once by the server. */
  function renameOld() {
    const old = store.all("calendarItems").map((item) => ({ item, task: store.byId("tasks", item.taskId) })).filter(({ item, task }) => task && task.title === item.title);
    old.forEach(({ item, task }) => store.update("tasks", task.id, { title: freeName(task.projectId, item, task.id), description: describe(item, task.dueDate, task.description) }));
    return old.length;
  }

  return { compare, importRows, designDue, taskName, renameOld, LEADS };
})();
