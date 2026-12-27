/* Local Storage wrapper. Every key is prefixed, and failures (private mode,
   blocked storage) fall back to memory so the app keeps working. */
Creadix.storage = (function () {
  const PREFIX = "creadix.v1.";
  const memory = new Map();

  let working = true;

  function get(key, fallback) {
    if (!working && memory.has(key)) return memory.get(key);
    try {
      const raw = localStorage.getItem(PREFIX + key);
      if (raw !== null) return JSON.parse(raw);
    } catch (error) { /* use memory below */ }
    return memory.has(key) ? memory.get(key) : fallback;
  }

  function set(key, value) {
    memory.set(key, value);
    try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); working = true; }
    catch (error) { working = false; }
    return working;
  }

  function clear() {
    memory.clear();
    try {
      Object.keys(localStorage)
        .filter((key) => key.startsWith(PREFIX))
        .forEach((key) => localStorage.removeItem(key));
    } catch (error) { /* nothing stored */ }
  }

  return { get, set, clear, isWorking: () => working };
})();
