/* Fictional content for the design system page only. */
Creadix.data.designSamples = {
  colors: [
    { name: "Logo blue", token: "--brand-primary" },
    { name: "Logo red", token: "--brand-accent" },
    { name: "Charcoal", token: "--brand-sidebar" },
    { name: "Light grey", token: "--canvas" },
    { name: "White", token: "--surface" },
    { name: "Pale blue", token: "--brand-tint" },
    { name: "Muted text", token: "--ink-muted" },
    { name: "Line", token: "--line" }
  ],
  type: [
    { name: "Greeting", token: "--text-xl", font: "--font-script", weight: 400, sample: "Good morning, team" },
    { name: "Page title", token: "--text-2xl", font: "--font-heading", weight: 650, sample: "Client work, on time" },
    { name: "Large figure", token: "--text-xl", font: "--font-heading", weight: 600, sample: "Rp24.500.000" },
    { name: "Section title", token: "--text-lg", font: "--font-heading", weight: 650, sample: "Projects due this week" },
    { name: "Body", token: "--text-md", weight: 400, sample: "The first draft is ready for review on Thursday." },
    { name: "Table and label", token: "--text-sm", weight: 500, sample: "Social media, content production" },
    { name: "Badge", token: "--text-xs", weight: 600, sample: "In review" }
  ],
  statuses: [
    { label: "Not started", tone: "neutral" },
    { label: "In progress", tone: "info" },
    { label: "On track", tone: "success" },
    { label: "At risk", tone: "warning" },
    { label: "Overdue", tone: "danger" }
  ],
  metrics: [
    { label: "Live projects", value: "12", note: "9 on track" },
    { label: "Due this week", value: "18", note: "5 due tomorrow" },
    { label: "In review", value: "6", note: "Oldest is 2 days" },
    { label: "Overdue", value: "3", note: "Across 2 clients" }
  ],
  table: {
    caption: "Sample projects",
    columns: ["Project", "Client", "Owner", "Progress", "Status"],
    rows: [
      { project: "Launch campaign", client: "Client A", owner: "Member 1", initials: "M1", progress: 72, status: { label: "On track", tone: "success" } },
      { project: "Website refresh", client: "Client B", owner: "Member 2", initials: "M2", progress: 45, status: { label: "At risk", tone: "warning" } },
      { project: "Monthly content", client: "Client C", owner: "Member 3", initials: "M3", progress: 20, status: { label: "In progress", tone: "info" } }
    ]
  }
};
