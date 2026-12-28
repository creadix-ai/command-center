/* Icon set: 20px grid, 1.6 stroke, inherits text colour. */
Creadix.icon = (function () {
  const PATHS = {
    overview: "M3 3h6v8H3zM11 3h6v4h-6zM11 9h6v8h-6zM3 13h6v4H3z",
    clients: "M3 17V6l7-3 7 3v11M2 17h16M8 17v-4h4v4M7 8h1M12 8h1",
    contracts: "M5 2.500h7l3.500 3.500v11.500H5zM12 2.500V6h3.500M7.500 10h5.500M7.500 13.500h5.500",
    invoices: "M4.500 2.500h11v15l-2.700-1.700-2.800 1.700-2.800-1.700-2.700 1.700zM7.500 6.500h5M7.500 10h5",
    projects: "M2.5 5.5a1 1 0 0 1 1-1H8l2 2h6.5a1 1 0 0 1 1 1V15a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1z",
    tasks: "M3 5.5l1.5 1.5L7 4M3 13.500l1.500 1.500L7 12M10 6h7M10 14h7",
    team: "M7.500 9.500a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 16.500c0-2.800 2.400-4.500 5.500-4.500s5.500 1.700 5.500 4.500M13 3.800a3 3 0 0 1 0 5.400M15 12.500c1.900.600 3 2 3 4",
    approvals: "M10 2.500l6.500 2.500v4.500c0 4-2.700 6.800-6.500 8-3.800-1.200-6.500-4-6.500-8V5zM7 10l2.200 2.200L13 8.300",
    calendar: "M3 5h14v12H3zM3 8.500h14M7 2.500V6M13 2.500V6",
    reporting: "M3 3v14h14M7 14v-3M11 14V7M15 14v-5",
    operations: "M3 6h8M15 6h2M3 14h2M9 14h8M13 4v4M7 12v4",
    design: "M10 2.500l7 4-7 4-7-4zM3 10.500l7 4 7-4M3 14l7 4 7-4",
    search: "M9 15A6 6 0 1 0 9 3a6 6 0 0 0 0 12zM13.500 13.500L17 17",
    menu: "M3 5h14M3 10h14M3 15h14",
    close: "M5 5l10 10M15 5L5 15",
    bell: "M5 8a5 5 0 0 1 10 0c0 4.500 2 5.500 2 5.500H3S5 12.500 5 8zM8.500 16.500a1.600 1.600 0 0 0 3 0",
    collapse: "M3 3.500h14v13H3zM8 3.500v13M13.500 8l-2 2 2 2",
    info: "M10 17.500a7.500 7.500 0 1 0 0-15 7.500 7.500 0 0 0 0 15zM10 9v4.500M10 6.300v.200",
    reset: "M4 4v4h4M4.500 8A6.500 6.500 0 1 1 3.500 11.500",
    switch: "M4 7h11l-3-3M16 13H5l3 3",
    down: "M6 8l4 4 4-4"
  };
  const NS = "http://www.w3.org/2000/svg";

  return function icon(name) {
    const svg = document.createElementNS(NS, "svg");
    const attrs = { viewBox: "0 0 20 20", width: 20, height: 20, fill: "none", stroke: "currentColor",
      "stroke-width": 1.6, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" };
    Object.entries(attrs).forEach(([key, value]) => svg.setAttribute(key, value));
    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", PATHS[name] || PATHS.info);
    svg.append(path);
    return svg;
  };
})();
