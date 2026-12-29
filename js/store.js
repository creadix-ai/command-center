/* Data access. The rest of the app reads records only through this file, so
   Google Sheets can replace the sample data later without changing any screen.
   Changes are kept apart from the supplied data: for each entity, one patch per
   changed record and a list of new records. */
Creadix.store = (function () {
  const { utils, storage } = Creadix;
  const cache = {};
  const indexes = {}; // entity -> field -> value -> records, built when first needed

  /* dueInDays: 3 becomes dueDate: "2026-12-29" */
  function resolve(record) {
    const result = {};
    Object.entries(record).forEach(([key, value]) => {
      if (key.endsWith("InDays")) result[key.replace("InDays", "Date")] = utils.addDays(utils.today(), value);
      else if (key === "createdHoursAgo") result.createdAt = new Date(Date.now() - value * 3600000);
      else if (key === "monthOffset") Object.assign(result, utils.monthlyProject(record.service, value));
      else result[key] = value;
    });
    return result;
  }

  const PREFIX = { clients: "CLI", clientServices: "CSV", contracts: "CON", clientHealth: "CHR", clientMeetings: "MTG", activityLogs: "LOG",
    projects: "PRJ", tasks: "TSK", approvals: "APR", milestones: "MLS", deliverables: "DLV", projectUpdates: "UPD",
    notifications: "NTF", taskChecklists: "CHK", taskComments: "CMT", taskLinks: "LNK",
    billingDetails: "BIL", invoiceReports: "RPT", invoices: "INV", invoiceSettings: "SET",
    deliverableComments: "DCM", taskArchives: "ARC", calendarItems: "CAL" };
  /* Where changes are kept: Local Storage in the prototype, memory in the
     shared version, where the server holds the real records */
  let records = storage;
  const changesTo = (entity) => records.get("records." + entity, { patches: {}, created: [] });

  function build(entity) {
    const { patches, created } = changesTo(entity);
    const supplied = storage.get("samplesCleared", false) ? Creadix.data[entity].filter((record) => !record.sample) : Creadix.data[entity];
    return supplied.map(resolve).concat(created)
      .map((record) => ({ ...record, ...patches[record.id] }))
      .filter((record) => !record.removed);
  }

  function save(entity, changes) {
    const saved = records.set("records." + entity, changes);
    delete cache[entity];
    delete indexes[entity];
    return saved;
  }

  /* In the shared version people create records at the same moment, so numbers
     could clash. Each action gets a random seed, used here and on the server. */
  let seed = null;
  let seeded = {};
  const setIdSeed = (value) => { seed = value; seeded = {}; };

  function nextId(entity) {
    if (seed) {
      seeded[entity] = (seeded[entity] || 0) + 1;
      return `${PREFIX[entity]}-${seed}${seeded[entity]}`;
    }
    const ids = Creadix.data[entity].concat(changesTo(entity).created).map((record) => Number(record.id.split("-")[1]));
    return `${PREFIX[entity]}-${String(Math.max(0, ...ids) + 1).padStart(3, "0")}`;
  }

  function create(entity, values) {
    const changes = changesTo(entity);
    const record = { ...values, id: nextId(entity) };
    save(entity, { ...changes, created: [...changes.created, record] });
    return record;
  }

  function update(entity, id, values) {
    const changes = changesTo(entity);
    save(entity, { ...changes, patches: { ...changes.patches, [id]: { ...changes.patches[id], ...values } } });
    return byId(entity, id);
  }

  /* Hidden, not erased, so nothing is lost */
  const remove = (entity, id) => update(entity, id, { removed: true });
  const reload = () => [cache, indexes].forEach((store) => Object.keys(store).forEach((entity) => delete store[entity]));

  const all = (entity) => cache[entity] || (cache[entity] = build(entity));

  function lookup(entity, key, value) {
    const byKey = indexes[entity] || (indexes[entity] = {});
    if (!byKey[key]) {
      byKey[key] = new Map();
      all(entity).forEach((record) => { const group = byKey[key].get(record[key]); if (group) group.push(record); else byKey[key].set(record[key], [record]); });
    }
    return byKey[key].get(value) || [];
  }
  const byId = (entity, id) => lookup(entity, "id", id)[0] || null;
  const where = (entity, match) => {
    const [[key, value], ...rest] = Object.entries(match);
    return lookup(entity, key, value).filter((record) => rest.every(([other, wanted]) => record[other] === wanted));
  };

  /* Set by sign-in in the shared version. In the prototype, people can switch. */
  let signedIn = null;
  const signInAs = (id) => { signedIn = id; };
  const currentUser = () => byId("users", signedIn || storage.get("currentUserId", Creadix.data.workspace.currentUserId));
  const hasChosenUser = () => storage.get("currentUserId", null) !== null;
  const setCurrentUser = (id) => storage.set("currentUserId", id);

  function clearSamples() {
    storage.set("samplesCleared", true);
    reload();
  }
  const hasSamples = () => ["projects", "tasks", "clientHealth"].some((entity) => all(entity).some((record) => record.sample));

  /* Shared version: replace everything with the records the server sent */
  function useServerRecords(data) {
    const memory = new Map();
    records = { get: (key, fallback) => memory.has(key) ? memory.get(key) : fallback, set: (key, value) => { memory.set(key, value); return true; } };
    Object.assign(Creadix.data, data);
    reload();
  }
  const takeChanges = () => Object.keys(PREFIX).concat("users").map((entity) => ({ entity, ...changesTo(entity) }))
    .filter((change) => change.created.length || Object.keys(change.patches).length);

  return { all, byId, where, currentUser, hasChosenUser, setCurrentUser, clearSamples, hasSamples, create, update, remove, reload,
    setIdSeed, signInAs, useServerRecords, takeChanges };
})();
