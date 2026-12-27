/* Decides how the sidebar behaves. Writes two attributes that CSS reads. */
Creadix.shell = (function () {
  const root = document.documentElement;
  const desktop = window.matchMedia("(min-width: 1100px)");
  const tablet = window.matchMedia("(min-width: 700px)");
  const listeners = [];
  let drawerOpen = false;

  const layout = () => (desktop.matches ? "desktop" : tablet.matches ? "tablet" : "mobile");
  const collapsed = () => Creadix.storage.get("sidebarCollapsed", false);

  function sidebar() {
    if (layout() === "desktop") return collapsed() ? "rail" : "full";
    if (drawerOpen) return "full";
    return layout() === "tablet" ? "rail" : "hidden";
  }

  function apply() {
    root.dataset.layout = layout();
    root.dataset.sidebar = sidebar();
    const state = { layout: layout(), sidebar: sidebar(), drawerOpen };
    listeners.forEach((listener) => listener(state));
  }

  function setDrawer(open) {
    const next = open && layout() !== "desktop";
    if (next === drawerOpen) return;
    drawerOpen = next;
    apply();
  }

  function toggleCollapsed() {
    Creadix.storage.set("sidebarCollapsed", !collapsed());
    apply();
  }

  function onBreakpoint() { drawerOpen = false; apply(); }

  function start() {
    desktop.addEventListener("change", onBreakpoint);
    tablet.addEventListener("change", onBreakpoint);
    apply();
  }

  return { start, apply, setDrawer, toggleCollapsed, onChange: (l) => listeners.push(l), isDrawerOpen: () => drawerOpen };
})();
