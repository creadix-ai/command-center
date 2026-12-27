/* Talks to the private server. A change shows at once, is sent in the
   background, and is then replaced by what the server saved. */
Creadix.connection = (function () {
  const { store, commands } = Creadix;
  const REFRESH = 45000;
  const RETRY = [2000, 5000, 10000];
  const KEY = "creadix.session";
  const queue = [];
  const listeners = [];
  let token = null;
  let version = null;
  let userId = null;
  let sending = false;
  let waiting = null; // records that arrived while someone was typing
  let status = "saved";
  let handlers = { records: () => {}, refused: () => {}, signedOut: () => {} };

  const setStatus = (next) => { if (next !== status) { status = next; listeners.forEach((listener) => listener(status)); } };
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const seed = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[byte % 32]).join("");
  const remember = (value) => { token = value; try { if (value) localStorage.setItem(KEY, value); else localStorage.removeItem(KEY); } catch (error) { /* this tab only */ } };
  const recall = () => { try { return localStorage.getItem(KEY); } catch (error) { return null; } };

  /* text/plain keeps this a simple request, which Apps Script can answer */
  async function call(body) {
    const response = await fetch(Creadix.config.apiUrl, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body), redirect: "follow", credentials: "omit", referrerPolicy: "no-referrer" });
    if (!response.ok) throw new Error("connection");
    const answer = await response.json();
    if (!answer.ok) { const error = new Error(answer.message); error.code = answer.code; throw error; }
    return answer;
  }

  /* Never repaint under someone who is typing or has a form open */
  function busyTyping() {
    if (document.querySelector("dialog[open]")) return true;
    return [...document.querySelectorAll("#main textarea, #main input[type=search]")].some((field) => field === document.activeElement || (field.tagName === "TEXTAREA" && field.value.trim()));
  }

  function accept(answer) {
    if (queue.length) return; // newer changes of our own are still on their way
    if (busyTyping()) { waiting = answer; return; }
    waiting = null;
    version = answer.version;
    userId = answer.userId;
    store.signInAs(userId);
    store.useServerRecords(answer.records);
    handlers.records();
  }

  async function login(credential) {
    const answer = await call({ action: "login", credential });
    if (userId && answer.userId !== userId) queue.length = 0; // never send one person's changes as another
    remember(answer.token);
    if (queue.length) { send(); return; }
    accept(answer);
  }

  async function refresh() {
    if (!token || queue.length || document.hidden) return;
    if (waiting) return accept(waiting);
    try {
      const answer = await call({ action: "sync", token, version });
      if (!answer.same) accept(answer);
      if (!queue.length) setStatus("saved");
    } catch (error) {
      if (error.code === "session") return expire();
      if (!error.code) setStatus("offline");
    }
  }

  function expire() { remember(null); handlers.signedOut("Your session has ended. Sign in again to continue."); }

  async function send() {
    if (sending) return;
    sending = true;
    let last = null;
    while (queue.length) {
      const entry = queue[0];
      setStatus("saving");
      let error = null;
      for (let attempt = 0; attempt <= RETRY.length; attempt += 1) {
        error = null;
        try { last = await call({ action: "command", token, ...entry }); break; } catch (problem) { error = problem; }
        if (error.code && !["busy", "failed"].includes(error.code)) break;
        if (attempt < RETRY.length) await pause(RETRY[attempt]);
      }
      if (error && error.code === "session") { sending = false; setStatus("unsaved"); return expire(); }
      if (error && (!error.code || ["busy", "failed"].includes(error.code))) { sending = false; setStatus("unsaved"); return; }
      queue.shift();
      if (error) {
        // Refused: drop later changes that may build on it, and show the real records
        queue.length = 0;
        last = null;
        handlers.refused(error.message, error.code);
        version = null;
      }
    }
    sending = false;
    setStatus("saved");
    if (last) accept(last); else await refresh();
  }

  /* From now on every change in commands.js is also sent to the server */
  function wrapServices() {
    Object.entries(commands).forEach(([name, { on, method, pack, edits }]) => {
      const service = Creadix[on];
      const change = service[method];
      service[method] = (...args) => {
        const sent = pack(...args);
        const target = edits && edits(...sent);
        const record = target && target[1] && store.byId(target[0], target[1]);
        const entry = { name, args: sent, seed: seed(), seen: record && typeof record.rev === "number" ? record.rev : undefined };
        store.setIdSeed(entry.seed);
        const result = change(...args);
        store.setIdSeed(null);
        if (!result || !result.errors) { queue.push(entry); send(); }
        return result;
      };
    });
  }

  async function start(callbacks) {
    handlers = callbacks;
    wrapServices();
    setInterval(refresh, REFRESH);
    setInterval(() => { if (waiting && !queue.length && !busyTyping()) accept(waiting); }, 2000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", () => { if (queue.length) send(); else refresh(); });
    window.addEventListener("beforeunload", (event) => { if (queue.length) event.preventDefault(); });
    token = recall();
    if (!token) return handlers.signedOut("");
    try { accept(await call({ action: "sync", token })); } catch (error) {
      if (error.code === "session") return expire();
      handlers.signedOut(error.code ? error.message : "The server could not be reached. Check your connection and reload the page.");
    }
  }

  return {
    start, login, refresh, retry: send,
    signOut: () => { remember(null); queue.length = 0; location.reload(); },
    status: () => status, unsent: () => queue.length,
    onStatus: (listener) => listeners.push(listener)
  };
})();
