/* Master task templates for monthly projects (brief 9.1). Confirmed by
   the Founder on 26 Dec 2026. Monthly copies never change these.
   day = deadline in the month, role = who gets it when last month has no match:
   PROJECT_MANAGER is the client's own, CREATIVE is the design lead */
Creadix.data.taskTemplates = {
  SMM: [
    { title: "Content calendar", role: "PROJECT_MANAGER", day: 3, priority: "HIGH" },
    { title: "Captions and copy", role: "PROJECT_MANAGER", day: 7, priority: "MEDIUM" },
    { title: "Feed and carousel designs", role: "CREATIVE", day: 12, priority: "HIGH" },
    { title: "Reels and video editing", role: "CREATIVE", day: 16, priority: "MEDIUM" },
    { title: "Story designs", role: "CREATIVE", day: 18, priority: "MEDIUM" },
    { title: "Scheduling and publishing", role: "PROJECT_MANAGER", day: 20, priority: "MEDIUM" },
    { title: "Monthly results summary", role: "PROJECT_MANAGER", day: 31, priority: "HIGH" }
  ],
  SEM: [
    { title: "Ads plan and budget", role: "PROJECT_MANAGER", day: 3, priority: "HIGH" },
    { title: "Ad creatives", role: "CREATIVE", day: 8, priority: "HIGH" },
    { title: "Campaign setup and launch", role: "PROJECT_MANAGER", day: 10, priority: "HIGH" },
    { title: "Mid-month optimisation", role: "PROJECT_MANAGER", day: 20, priority: "MEDIUM" },
    { title: "Ads results summary", role: "PROJECT_MANAGER", day: 31, priority: "MEDIUM" }
  ]
};

/* Folders for a one-time project (brief 5.9) */
Creadix.data.projectFolders = ["01_Brief", "02_Research_&_References", "03_Working_Files", "04_Internal_Review", "05_Client_Approval", "06_Final_Delivery"];
