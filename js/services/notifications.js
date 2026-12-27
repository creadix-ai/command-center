/* Notification centre (brief 9.2 and 9.3), for the person now using the app.
   Sent notifications are stored. Reminders are worked out from current dates. */
Creadix.notifications = (function () {
  const { store, storage, utils, clientService, projectStatus, permissions } = Creadix;
  const KEEP_DAYS = 30;
  const key = () => "notificationsRead." + store.currentUser().id;
  const readIds = () => storage.get(key(), []);
  const morning = (iso) => new Date(iso + "T01:00:00Z"); // 08:00 WIB

  /* The latest contract reminder that is due: 60, 30 or 7 days before the end */
  const contracts = () => !permissions.seeBusiness() ? [] : clientService.list({ status: "ACTIVE" }).flatMap((client) => {
    const contract = client.contract;
    if (!contract || !contract.endDate || clientService.isResolved(contract) || utils.daysUntil(contract.endDate) < 0) return [];
    const due = clientService.reminders(contract).filter((reminder) => utils.daysUntil(reminder.date) <= 0).pop();
    return due ? [{ id: `${contract.id}-${contract.endDate}-${due.days}`, category: "Contract renewal", createdAt: morning(due.date), path: `clients/${client.id}/contracts`,
      text: `${client.name}'s contract ends on ${utils.formatDate(contract.endDate)}.` }] : [];
  });

  /* Deadlines go to the assignee, overdue tasks to the assignee, Project Manager
     and Founders, blockers to the Project Manager and Operations */
  function tasks() {
    const me = store.currentUser();
    return store.all("tasks").filter(projectStatus.isOpen).flatMap((task) => {
      const project = store.byId("projects", task.projectId);
      if (!project || project.closed) return [];
      const path = "tasks/" + task.id;
      const days = utils.daysUntil(task.dueDate);
      const own = task.assigneeId === me.id;
      const manager = project.managerId === me.id;
      const notes = [];
      if (own && days >= 0 && days <= 3) {
        const step = days <= 1 ? 1 : 3;
        notes.push({ id: `${task.id}-${task.dueDate}-due${step}`, category: "Deadline", createdAt: morning(utils.addDays(task.dueDate, -step)), text: `${task.title} is due ${days === 0 ? "today" : days === 1 ? "tomorrow" : "on " + utils.formatDate(task.dueDate)}.` });
      }
      if (days < 0 && (own || manager || me.role === "FOUNDER")) notes.push({ id: `${task.id}-${task.dueDate}-late`, category: "Overdue task", createdAt: morning(utils.addDays(task.dueDate, 1)), text: `${task.title} is ${utils.formatDue(task.dueDate)}.` });
      if (task.status === "BLOCKED" && !own && (manager || me.role === "OPERATIONAL_MANAGER")) notes.push({ id: `${task.id}-${task.blockedAt || "blocked"}`, category: "Blocker", createdAt: task.blockedAt ? new Date(task.blockedAt) : morning(utils.today()), text: `${task.title} is blocked. ${task.blockedReason}.` });
      return notes.map((note) => ({ ...note, path }));
    });
  }

  const sent = () => store.where("notifications", { userId: store.currentUser().id }).map((note) => ({ ...note, createdAt: new Date(note.createdAt) }));

  const list = () => [...contracts(), ...tasks(), ...sent()]
    .filter((note) => note.createdAt <= new Date() && Date.now() - note.createdAt < KEEP_DAYS * 86400000)
    .map((note) => ({ ...note, read: readIds().includes(note.id) }))
    .sort((a, b) => b.createdAt - a.createdAt);
  const unread = () => list().filter((note) => !note.read).length;
  const markRead = (id) => storage.set(key(), [...new Set([...readIds(), id])]);
  const markAllRead = () => storage.set(key(), [...new Set([...readIds(), ...list().map((note) => note.id)])]);

  return { list, unread, markRead, markAllRead };
})();
