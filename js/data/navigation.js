/* Single source for the sidebar, quick find and router (brief 13.5).
   status: "ready"     built
           "core"      Phase 2 module, shows its proposed layout for now
           "planned"   future module, COMING SOON
           "reference" internal page, kept out of the sidebar */
Creadix.data.navigation = [
  { title: "Overview", items: [
    { id: "overview", label: "Executive Overview", icon: "overview", status: "ready" }
  ] },
  { title: "Business", items: [
    { id: "clients", label: "Clients", icon: "clients", status: "ready" },
    { id: "contracts", label: "Contracts", icon: "contracts", status: "ready", purpose: "Contract terms, renewal dates and renewal progress for every client." },
    { id: "invoices", label: "Invoices", icon: "invoices", status: "ready" }
  ] },
  { title: "Operations", items: [
    { id: "projects", label: "Projects", icon: "projects", status: "ready" },
    { id: "tasks", label: "Tasks", icon: "tasks", status: "ready" },
    { id: "approvals", label: "Approvals", icon: "approvals", status: "planned", purpose: "Project Manager review, Operations quality control and client approval, with evidence links and version history." }
  ] },
  { title: "Resources", items: [
    { id: "team", label: "Team", icon: "team", status: "core" },
    { id: "calendar", label: "Calendar", icon: "calendar", status: "planned", purpose: "Deadlines, meetings and milestones by month, week and day." }
  ] },
  { title: "Insights", items: [
    { id: "reports", label: "Reports", icon: "reporting", status: "planned", purpose: "Monthly client reports and executive summaries, ready to download as PDF." }
  ] },
  { title: "Administration", items: [
    { id: "settings", label: "Settings", icon: "operations", status: "planned", purpose: "Templates, statuses, roles and permissions. Founder access only." }
  ] },
  { title: "Reference", hidden: true, items: [
    { id: "design-system", label: "Design system", icon: "design", status: "reference" }
  ] }
];
