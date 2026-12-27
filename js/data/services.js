/* Service codes (brief 5.13) and their Google Drive folders (brief 5.5) */
Creadix.data.services = [
  { code: "BSD", name: "Brand Strategy & Design", folder: "01_Brand_Strategy_&_Design" },
  { code: "DMS", name: "Digital Marketing Strategy", folder: "02_Digital_Marketing_Strategy" },
  { code: "SMM", name: "Social Media Management", folder: "03_Social_Media_Management" },
  { code: "CP", name: "Content Production", folder: "04_Content_Production" },
  { code: "SEO", name: "SEO", folder: "05_SEO" },
  { code: "SEM", name: "SEM and Performance Ads", folder: "06_SEM_&_Performance_Ads" },
  { code: "WEB", name: "Website Development", folder: "07_Website_Development" },
  { code: "ECOM", name: "E-Commerce", folder: "08_E-Commerce" },
  { code: "EVT", name: "Events & Activations", folder: "09_Events_&_Activations" }
];

Creadix.data.alwaysFolders = ["00_Client_Administration", "10_Reporting_&_Analytics", "11_Client_Delivery"];

/* The seven onboarding requirements (brief 6.2). needs names the record that
   must exist before the requirement can be ticked. */
Creadix.data.onboardingRequirements = [
  { key: "signedContract", label: "Signed contract or SOW" },
  { key: "clientBrief", label: "Completed client brief" },
  { key: "paymentTerms", label: "Payment terms and quotation recorded", needs: "contract" },
  { key: "contactDetails", label: "Client contact details recorded", needs: "contact" },
  { key: "services", label: "Services and deliverables confirmed", needs: "services" },
  { key: "team", label: "Project Manager and team confirmed", needs: "manager" },
  { key: "driveAccess", label: "Google Drive folder and access checked", needs: "drive" }
];

/* Changes made in the app are recorded here (brief 8.2). */
Creadix.data.activityLogs = [];
