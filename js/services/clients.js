/* Client Management rules (brief 6.2). Every change to a client goes through
   here. Save functions return { errors } or { record }. */
Creadix.clientService = (function () {
  const { store, utils, activity, projectStatus, permissions } = Creadix;
  const { onboardingRequirements, services: catalogue, alwaysFolders, labels } = Creadix.data;
  const REMINDER_DAYS = [60, 30, 7];
  const STATUS_ORDER = ["ACTIVE", "ONBOARDING", "ON_HOLD", "PAST_CLIENT"];
  const NEXT_STATUS = {
    ONBOARDING: ["ACTIVE", "PAST_CLIENT"],
    ACTIVE: ["ON_HOLD", "PAST_CLIENT"],
    ON_HOLD: ["ACTIVE", "PAST_CLIENT"],
    PAST_CLIENT: ["ONBOARDING"]
  };
  const has = (errors) => Object.keys(errors).length > 0;

  /* ---- Contracts ---- */

  function contractState(contract, day = utils.today()) {
    if (contract.startDate && contract.startDate > day) return "FUTURE";
    if (contract.endDate && contract.endDate < day) return "ENDED";
    return "CURRENT";
  }

  /* Newest first. A contract without a start date counts as the oldest. */
  const contractsFor = (clientId) => store.where("contracts", { clientId })
    .sort((a, b) => (b.startDate || "").localeCompare(a.startDate || ""));

  /* The running contract, otherwise the next one to start, otherwise the last one */
  function mainContract(clientId) {
    const contracts = contractsFor(clientId);
    const inState = (state) => contracts.filter((contract) => contractState(contract) === state);
    return inState("CURRENT")[0] || inState("FUTURE").pop() || contracts[0] || null;
  }

  const isResolved = (contract) => ["RENEWED", "NOT_RENEWED"].includes(contract.renewalStatus);
  const reminders = (contract) => contract.endDate
    ? REMINDER_DAYS.map((days) => ({ days, date: utils.addDays(contract.endDate, -days) })) : [];

  /* ---- Onboarding ---- */

  function recordsPresent(client) {
    return {
      contract: contractsFor(client.id).length > 0,
      contact: Boolean(client.contactName && (client.contactEmail || client.contactPhone)),
      services: store.where("clientServices", { clientId: client.id }).length > 0,
      manager: Boolean(client.managerId),
      drive: Boolean(client.driveUrl)
    };
  }

  function onboarding(client) {
    const present = recordsPresent(client);
    const ticked = client.onboarding || {};
    const items = onboardingRequirements.map(({ key, label, needs }) => {
      const available = !needs || present[needs];
      return { key, label, needs, available, done: Boolean(ticked[key]) && available };
    });
    const done = items.filter((item) => item.done).length;
    return { items, done, total: items.length, complete: done === items.length };
  }

  function setRequirement(clientId, key, done) {
    const client = store.byId("clients", clientId);
    store.update("clients", clientId, { onboarding: { ...client.onboarding, [key]: done } });
    const { label } = onboardingRequirements.find((item) => item.key === key);
    activity.add({ action: `${done ? "Completed" : "Reopened"} onboarding step: ${label}`, entity: "clients", recordId: clientId, clientId });
  }

  /* ---- Reading ---- */

  function describe(client) {
    return {
      ...client,
      manager: store.byId("users", client.managerId),
      services: store.where("clientServices", { clientId: client.id }),
      contract: mainContract(client.id),
      health: store.where("clientHealth", { clientId: client.id })[0] || null
    };
  }

  const get = (id) => { const client = store.byId("clients", id); return client && permissions.seeClient(client) ? describe(client) : null; };

  function matchesEnd(client, end) {
    const contract = client.contract;
    if (end === "none") return !contract || !contract.endDate;
    if (!contract || !contract.endDate) return false;
    const days = utils.daysUntil(contract.endDate);
    return end === "ended" ? days < 0 : days >= 0 && days <= Number(end);
  }

  function list({ text = "", status = "", manager = "", service = "", end = "" } = {}) {
    const query = text.trim().toLowerCase();
    return store.all("clients").filter(permissions.seeClient).map(describe)
      .filter((client) => !query || [client.name, client.code, client.contactName].some((value) => (value || "").toLowerCase().includes(query)))
      .filter((client) => !status || client.status === status)
      .filter((client) => !manager || (manager === "none" ? !client.managerId : client.managerId === manager))
      .filter((client) => !service || client.services.some((entry) => entry.service === service))
      .filter((client) => !end || matchesEnd(client, end))
      .sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || a.name.localeCompare(b.name));
  }

  function work(clientId) {
    const projects = store.where("projects", { clientId }).map((project) => ({ ...project, ...projectStatus.evaluate(project) }));
    const ids = projects.map((project) => project.id);
    const tasks = store.all("tasks").filter((task) => ids.includes(task.projectId))
      .map((task) => ({ ...task, project: projects.find((project) => project.id === task.projectId).name, assignee: (store.byId("users", task.assigneeId) || { name: "Not assigned" }).name }))
      .sort((a, b) => projectStatus.isOpen(b) - projectStatus.isOpen(a) || a.dueDate.localeCompare(b.dueDate));
    const taskIds = tasks.map((task) => task.id);
    return {
      projects, tasks,
      activeProjects: projects.filter((project) => !project.closed),
      openTasks: tasks.filter(projectStatus.isOpen).length,
      overdueTasks: tasks.filter(projectStatus.isOverdue).length,
      pendingApprovals: store.where("approvals", { status: "PENDING" }).filter((approval) => taskIds.includes(approval.taskId)).length
    };
  }

  /* Standard Drive folders this client should have (brief 5.5) */
  function driveFolders(client) {
    const codes = client.services.map((entry) => entry.service);
    return {
      root: `${client.code}_${client.name.replace(/\s+/g, "_")}`,
      folders: [...alwaysFolders, ...catalogue.filter((service) => codes.includes(service.code)).map((service) => service.folder)].sort()
    };
  }

  /* ---- Saving ---- */

  const LABELS = { name: "name", code: "code", managerId: "Project Manager", contactName: "contact person", contactEmail: "email", contactPhone: "phone", driveUrl: "Google Drive folder", notes: "notes" };

  function validateClient(id, values) {
    const errors = {};
    const others = store.all("clients").filter((client) => client.id !== id);
    const same = (key) => others.find((client) => client[key].toLowerCase() === (values[key] || "").toLowerCase());
    if (!values.name) errors.name = "Enter the client's name.";
    else if (same("name")) errors.name = `${same("name").name} is already in the client list.`;
    if (!/^[A-Z0-9]{2,12}$/.test(values.code || "")) errors.code = "Use 2 to 12 letters or numbers, without spaces.";
    else if (same("code")) errors.code = `${values.code} is already used by ${same("code").name}.`;
    if (values.contactEmail && !/^\S+@\S+\.\S+$/.test(values.contactEmail)) errors.contactEmail = "Enter a full email address, such as name@company.com.";
    if (values.driveUrl && !/^https:\/\/drive\.google\.com\//.test(values.driveUrl)) errors.driveUrl = "Paste a link that starts with https://drive.google.com/";
    return errors;
  }

  function saveServices(clientId, codes) {
    const existing = store.where("clientServices", { clientId });
    existing.filter((entry) => !codes.includes(entry.service)).forEach((entry) => store.remove("clientServices", entry.id));
    codes.filter((code) => !existing.some((entry) => entry.service === code))
      .forEach((code) => store.create("clientServices", { clientId, service: code, label: catalogue.find((service) => service.code === code).name }));
  }

  function saveClient(id, input) {
    const { services: codes, ...values } = { ...input, code: (input.code || "").toUpperCase() };
    const errors = validateClient(id, values);
    if (has(errors)) return { errors };
    if (!id) {
      const record = store.create("clients", { ...values, status: "ONBOARDING", wasActive: false });
      saveServices(record.id, codes);
      activity.add({ action: "Added the client", entity: "clients", recordId: record.id, clientId: record.id });
      return { record };
    }
    const before = store.byId("clients", id);
    const beforeCodes = store.where("clientServices", { clientId: id }).map((entry) => entry.service);
    const changed = Object.keys(LABELS).filter((key) => (before[key] || null) !== (values[key] || null)).map((key) => LABELS[key]);
    if ([...beforeCodes].sort().join() !== [...codes].sort().join()) changed.push("services");
    if (changed.length) {
      store.update("clients", id, values);
      saveServices(id, codes);
      activity.add({ action: `Changed client details: ${changed.join(", ")}`, entity: "clients", recordId: id, clientId: id });
    }
    return { record: store.byId("clients", id) };
  }

  /* A client cannot become active until all seven requirements are complete */
  function setStatus(id, status) {
    const client = store.byId("clients", id);
    if (!NEXT_STATUS[client.status].includes(status)) return { errors: { status: "Choose a new status." } };
    if (status === "ACTIVE" && !client.wasActive) {
      const progress = onboarding(client);
      if (!progress.complete) return { errors: { status: `Complete onboarding first. ${progress.total - progress.done} of ${progress.total} steps are still open.` } };
    }
    const changes = { status };
    if (status === "ACTIVE") changes.wasActive = true;
    if (status === "ONBOARDING") Object.assign(changes, { wasActive: false, onboarding: {} });
    store.update("clients", id, changes);
    activity.add({ action: `Changed status from ${labels.client[client.status].label} to ${labels.client[status].label}`, entity: "clients", recordId: id, clientId: id });
    return { record: store.byId("clients", id) };
  }

  function validateContract(id, clientId, values) {
    const errors = {};
    if (!values.amount) errors.amount = "Enter an amount in Rupiah.";
    if (values.startDate && values.endDate && values.endDate < values.startDate) errors.endDate = "The end date must be after the start date.";
    if (values.contractUrl && !/^https:\/\//.test(values.contractUrl)) errors.contractUrl = "Paste a link that starts with https://";
    if (!has(errors) && values.type === "RETAINER") {
      const clash = contractsFor(clientId).find((other) => other.id !== id && !other.projectValue
        && (!other.endDate || !values.startDate || other.endDate >= values.startDate)
        && (!values.endDate || !other.startDate || other.startDate <= values.endDate));
      if (clash) errors.startDate = clash.endDate
        ? `This overlaps the contract that ends on ${utils.formatDate(clash.endDate)}. Start after that date.`
        : "Another contract has no end date yet. Add its end date first.";
    }
    return errors;
  }

  function saveContract(id, clientId, input) {
    // Everyone else keeps the price that is there
    if (!permissions.editPrice()) {
      const current = id && store.byId("contracts", id);
      if (!current) return { errors: { amount: "Only a Founder can add a contract, because it sets the price." } };
      input = { ...input, type: current.projectValue ? "PROJECT" : "RETAINER", amount: current.projectValue || current.monthlyRetainer, billing: current.billing };
    }
    const errors = validateContract(id, clientId, input);
    if (has(errors)) return { errors };
    const { type, amount, ...rest } = input;
    const retainer = type === "RETAINER";
    const values = { ...rest, clientId, monthlyRetainer: retainer ? amount : 0, projectValue: retainer ? null : amount,
      billing: retainer ? (rest.billing === "ONE_TIME" ? "MONTHLY" : rest.billing) : "ONE_TIME" };
    const record = id ? store.update("contracts", id, values) : store.create("contracts", values);
    activity.add({ action: id ? "Changed contract information" : "Added a contract", entity: "contracts", recordId: record.id, clientId });
    return { record };
  }

  function saveHealth(clientId, { level, reason }) {
    if (!reason) return { errors: { reason: "Write the reason, so the team knows why." } };
    const current = store.where("clientHealth", { clientId })[0];
    const values = { clientId, level, reason, sample: false };
    const record = current ? store.update("clientHealth", current.id, values) : store.create("clientHealth", values);
    activity.add({ action: `Set client health to ${labels.health[level].label}`, entity: "clientHealth", recordId: record.id, clientId });
    return { record };
  }

  const meetingsFor = (clientId) => store.where("clientMeetings", { clientId }).sort((a, b) => b.date.localeCompare(a.date));

  /* Standard name for the minutes file (brief 5.6): YYYYMMDD_Meeting_Topic */
  const minutesName = ({ date, topic }) => `${date.replace(/-/g, "")}_${topic.replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_|_$/g, "")}`;

  function saveMeeting(id, clientId, values) {
    const errors = {};
    if (!values.topic) errors.topic = "Enter the meeting topic.";
    if (!values.date) errors.date = "Choose the meeting date.";
    if (values.minutesUrl && !/^https:\/\//.test(values.minutesUrl)) errors.minutesUrl = "Paste a link that starts with https://";
    if (has(errors)) return { errors };
    const record = id ? store.update("clientMeetings", id, values) : store.create("clientMeetings", { ...values, clientId });
    activity.add({ action: `${id ? "Changed" : "Added"} meeting: ${values.topic}`, entity: "clientMeetings", recordId: record.id, clientId });
    return { record };
  }

  return {
    get, list, work, driveFolders, onboarding, setRequirement, contractsFor, mainContract, contractState, isResolved, reminders,
    meetingsFor, minutesName, saveClient, setStatus, saveContract, saveHealth, saveMeeting,
    nextStatuses: (status) => NEXT_STATUS[status]
  };
})();
