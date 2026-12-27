/* Calculated project status (brief 6.3). No screen sets a status directly. */
Creadix.projectStatus = (function () {
  const { store, utils } = Creadix;
  const NOT_STARTED = ["BACKLOG", "TO_DO"];
  const CRITICAL = ["URGENT", "HIGH"]; // confirmed by the Founder, 26 Dec 2026

  const isOpen = (task) => task.status !== "COMPLETED";
  const isOverdue = (task) => isOpen(task) && utils.daysUntil(task.dueDate) < 0;
  const isCritical = (task) => CRITICAL.includes(task.priority);

  /* Returns { status, flags, progress }. A delay and a blocker always both show. */
  function evaluate(project, tasks = store.where("tasks", { projectId: project.id })) {
    const done = tasks.filter((task) => !isOpen(task)).length;
    const progress = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
    if (project.closed) return { status: "COMPLETED", flags: [], progress };

    const blocked = tasks.some((task) => task.status === "BLOCKED");
    const delayed = tasks.some((task) => isOverdue(task) && isCritical(task));
    const allDone = tasks.length > 0 && done === tasks.length;
    const started = tasks.some((task) => !NOT_STARTED.includes(task.status));

    const status = delayed ? "DELAYED" : blocked ? "AT_RISK" : started ? "IN_PROGRESS" : "NOT_STARTED";
    const flags = [];
    if (blocked) flags.push("BLOCKER");
    if (allDone) flags.push("READY_TO_CLOSE");
    return { status, flags, progress };
  }

  return { evaluate, isOpen, isOverdue, isCritical };
})();
