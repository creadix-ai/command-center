/* Display names and colour tone for every stored code. */
Creadix.data.labels = {
  projectType: { MONTHLY: { label: "Monthly" }, ONE_TIME: { label: "One-time" } },
  priority: {
    URGENT: { label: "Urgent", tone: "danger" },
    HIGH: { label: "High", tone: "warning" },
    MEDIUM: { label: "Medium", tone: "neutral" },
    LOW: { label: "Low", tone: "neutral" }
  },
  deliverable: {
    WIP: { label: "Work in progress", tone: "info" },
    REV: { label: "Under review", tone: "warning" },
    APP: { label: "Approved", tone: "success" },
    FIN: { label: "Final", tone: "success" }
  },
  client: {
    ACTIVE: { label: "Active", tone: "success" },
    ONBOARDING: { label: "Onboarding", tone: "info" },
    ON_HOLD: { label: "On hold", tone: "warning" },
    PAST_CLIENT: { label: "Past client", tone: "neutral" }
  },
  payment: {
    NOT_INVOICED: { label: "Not invoiced", tone: "neutral" },
    INVOICED: { label: "Invoiced", tone: "info" },
    PAID: { label: "Paid", tone: "success" },
    OVERDUE: { label: "Overdue", tone: "danger" }
  },
  invoiceReport: {
    WAITING_REPORT: { label: "Waiting for report", tone: "neutral" },
    SUBMITTED: { label: "To authorize", tone: "info" },
    SENT_BACK: { label: "Sent back", tone: "warning" },
    AUTHORIZED: { label: "Authorized", tone: "success" },
    CHANGED: { label: "Authorize again", tone: "warning" },
    INVOICED: { label: "Invoiced", tone: "success" }
  },
  invoice: {
    ISSUED: { label: "Waiting for payment", tone: "info" },
    OVERDUE: { label: "Overdue", tone: "danger" },
    PAID: { label: "Paid", tone: "success" },
    CANCELLED: { label: "Cancelled", tone: "neutral" }
  },
  contractState: {
    CURRENT: { label: "Running", tone: "success" },
    FUTURE: { label: "Not started", tone: "info" },
    ENDED: { label: "Ended", tone: "neutral" }
  },
  task: {
    BACKLOG: { label: "Backlog", tone: "neutral" },
    TO_DO: { label: "To do", tone: "neutral" },
    IN_PROGRESS: { label: "In progress", tone: "info" },
    INTERNAL_REVIEW: { label: "Internal review", tone: "info" },
    CLIENT_APPROVAL: { label: "Client approval", tone: "info" },
    REVISION: { label: "Revision", tone: "warning" },
    BLOCKED: { label: "Blocked", tone: "warning" },
    COMPLETED: { label: "Completed", tone: "success" }
  },
  project: {
    NOT_STARTED: { label: "Not started", tone: "neutral" },
    IN_PROGRESS: { label: "In progress", tone: "info" },
    AT_RISK: { label: "At risk", tone: "warning" },
    DELAYED: { label: "Delayed", tone: "danger" },
    COMPLETED: { label: "Completed", tone: "success" }
  },
  flag: {
    BLOCKER: { label: "Blocker reported", tone: "warning" },
    READY_TO_CLOSE: { label: "Ready to close", tone: "success" }
  },
  health: {
    HEALTHY: { label: "Healthy", tone: "success" },
    NEEDS_ATTENTION: { label: "Needs attention", tone: "warning" },
    AT_RISK: { label: "At risk", tone: "danger" }
  },
  approvalStage: {
    PM_REVIEW: { label: "Project Manager review", tone: "neutral" },
    OPS_QC: { label: "Operations check", tone: "neutral" },
    CLIENT: { label: "Client approval", tone: "info" }
  },
  billing: { MONTHLY: "Paid monthly", QUARTERLY: "every 3 months", ONE_TIME: "One-time project" },
  renewal: {
    UPCOMING: { label: "Upcoming", tone: "neutral" },
    IN_DISCUSSION: { label: "In discussion", tone: "info" },
    PROPOSAL_SENT: { label: "Proposal sent", tone: "info" },
    RENEWED: { label: "Renewed", tone: "success" },
    NOT_RENEWED: { label: "Not renewed", tone: "danger" }
  }
};
