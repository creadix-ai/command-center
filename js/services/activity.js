/* Activity log (brief 8.2): who changed what, on which record, and when. */
Creadix.activity = (function () {
  const { store } = Creadix;
  /* Task entries only for people who can see the task */
  const allowed = (entry) => { const task = entry.entity === "tasks" && store.byId("tasks", entry.recordId); return !task || Creadix.permissions.seeTask(task); };

  const add = ({ action, entity, recordId, clientId, projectId = null }) =>
    store.create("activityLogs", { userId: store.currentUser().id, action, entity, recordId, clientId, projectId, at: new Date().toISOString() });

  const withNames = (entries) => entries.map((entry) => ({ ...entry, user: (store.byId("users", entry.userId) || { name: "Command Center" }).name })).reverse();
  const forClient = (clientId) => withNames(store.where("activityLogs", { clientId }));
  const forProject = (projectId) => withNames(store.where("activityLogs", { projectId }).filter(allowed));
  const forTask = (taskId) => withNames(store.where("activityLogs", { entity: "tasks", recordId: taskId }));
  /* Project and task news for the overview. Skips projects that were removed. */
  const latestProjectNews = (limit) => withNames(store.all("activityLogs").filter((entry) => entry.projectId && store.byId("projects", entry.projectId) && Creadix.permissions.seeProject(store.byId("projects", entry.projectId)) && allowed(entry)))
    .slice(0, limit).map((entry) => ({ ...entry, project: store.byId("projects", entry.projectId) }));

  const isRemoval = (entry) => /^Removed |: removed /.test(entry.action);

  return { isRemoval, add, forClient, forProject, forTask, latestProjectNews };
})();
