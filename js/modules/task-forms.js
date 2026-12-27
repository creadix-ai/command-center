/* Task forms used on project pages and in Task Management. */
Creadix.taskForms = (function () {
  const { ui, store, router, formDialog, taskService, permissions: can } = Creadix;
  const { labels } = Creadix.data;
  const { choices, people, saver, done } = Creadix.helpers;

  /* No task: a new one, inside projectId or a project chosen in the form */
  function taskForm(task, projectId) {
    const projects = store.all("projects").filter((project) => !project.closed && can.leadsProject(project));
    formDialog({
      title: task ? "Edit task" : "Add task", submitLabel: task ? "Save changes" : "Add task", values: task || { priority: "MEDIUM", status: "TO_DO" },
      fields: [
        !task && !projectId && { name: "projectId", label: "Project", required: true, wide: true, options: [{ value: "", label: "Choose a project" },
          ...projects.map((project) => ({ value: project.id, label: `${store.byId("clients", project.clientId).name}: ${project.name}` })).sort((a, b) => a.label.localeCompare(b.label))] },
        { name: "title", label: "Task name", required: true, wide: true },
        { name: "assigneeId", label: "Assigned to", options: [{ value: "", label: "Not assigned" }, ...people(["OPERATIONAL_MANAGER", "PROJECT_MANAGER", "CREATIVE", "FREELANCER", "FOUNDER"])] },
        { name: "dueDate", label: "Deadline", type: "date", required: true },
        { name: "priority", label: "Priority", options: choices("priority") },
        !task && { name: "status", label: "Start in", options: ["BACKLOG", "TO_DO"].map((value) => ({ value, label: labels.task[value].label })) },
        { name: "description", label: "Description", type: "textarea", wide: true }
      ].filter(Boolean),
      onSave: ({ projectId: chosen, ...values }) => {
        const result = taskService.save(task ? task.id : null, task ? task.projectId : projectId || chosen, values);
        if (!result.errors) done(task ? "Task saved" : "Task added");
        return result;
      }
    });
  }

  /* How a team member reports progress. status: a status chosen beforehand, as when a card is dropped */
  function reportForm(task, status) {
    const project = store.byId("projects", task.projectId);
    formDialog({
      title: "Report progress", submitLabel: "Send update", values: { ...task, status: status || task.status, note: "" },
      intro: `${task.title}. ${can.leadsProject(project) ? "Choose Completed once you have checked the work." : "When the work is ready, choose Internal review. The Project Manager then checks and completes it."}`,
      fields: [
        { name: "status", label: "Status", options: taskService.statusesFor(project, task).map((value) => ({ value, label: labels.task[value].label })) },
        { name: "workUrl", label: "Link to the work in Google Drive", type: "url" },
        { name: "blockedReason", label: "What is blocking you?", hint: "Needed only when the status is Blocked.", wide: true },
        { name: "note", label: "Note", type: "textarea", wide: true }
      ],
      onSave: saver((values) => taskService.report(task.id, values), "Update sent")
    });
  }

  /* The design lead passes work to his team */
  function delegateForm(task) {
    const team = [store.currentUser(), ...can.myTeam()].map((user) => ({ value: user.id, label: user.name }));
    formDialog({
      title: "Assign task", submitLabel: "Assign", intro: task.title, values: task,
      fields: [{ name: "assigneeId", label: "Assigned to", options: team, wide: true }],
      onSave: saver(({ assigneeId }) => taskService.save(task.id, task.projectId, { title: task.title, dueDate: task.dueDate, assigneeId }), "Task assigned")
    });
  }

  return { taskForm, reportForm, delegateForm };
})();
