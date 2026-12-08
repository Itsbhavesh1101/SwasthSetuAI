export type OnboardingTourStep = {
  id: string;
  href: string;
  navGroup: string;
  shortLabel: string;
  title: string;
  summary: string;
  highlights: readonly string[];
};

export const ONBOARDING_TOUR_STEPS: readonly OnboardingTourStep[] = [
  {
    id: "dashboard",
    href: "/dashboard",
    navGroup: "Overview",
    shortLabel: "Dashboard",
    title: "Welcome to SwasthyaSetu · Your Health Space",
    summary:
      "This is your private health hub. At a glance it summarizes your recorded medical items, daily wellness calories/hydration, quick remedy search, and first-time shortcuts.",
    highlights: [
      "The Health Plate ring shows total saved conditions, medicines, allergies, procedures, and documents.",
      "Ask a quick home-remedy question or jump straight into Disease Prediction or Ayurvedic Upchar.",
      "The Optional next steps checklist automatically collapses once you add your first health record.",
    ],
  },
  {
    id: "history",
    href: "/history",
    navGroup: "Medical Records",
    shortLabel: "History",
    title: "Medical History · Structured Health Record",
    summary:
      "Store conditions, medicines, allergies, procedures, and lab notes in one organized place. Entries you record here automatically personalize safety checks across the entire app.",
    highlights: [
      "Click + Add entry to open the clean modal form without cluttering the page.",
      "Click Correct entry anytime to update an entry while keeping older versions safely in your timeline.",
      "Recorded allergies, conditions, and pregnancy status trigger automatic red Safety Notices in Home Guidance.",
    ],
  },
  {
    id: "documents",
    href: "/documents",
    navGroup: "Medical Records",
    shortLabel: "Documents",
    title: "Health Documents Vault · Reports & Prescriptions",
    summary:
      "Keep PDFs and images of blood reports, imaging scans, and clinic prescriptions inside your private account vault so you never lose a paper report before an appointment.",
    highlights: [
      "Upload lab results, discharge notes, or prescriptions with clear category labels.",
      "Download copies anytime or permanently delete files with confirmation.",
    ],
  },
  {
    id: "encounter",
    href: "/encounter",
    navGroup: "Medical Records",
    shortLabel: "Health journey",
    title: "Health Journey · Guided Pre-Visit Intake",
    summary:
      "Prepare for a doctor visit at your own pace. Answer consent-gated structured intake questions step by step to save a concise health summary draft.",
    highlights: [
      "Explicit consent control lets you grant or pause intake tracking at any step.",
      "Resume drafts smoothly across sessions and review before finalizing.",
    ],
  },
  {
    id: "timeline",
    href: "/timeline",
    navGroup: "Medical Records",
    shortLabel: "Timeline",
    title: "Chronological Timeline · Everything in Order",
    summary:
      "Your Health Timeline merges Medical History updates, uploaded Documents, and daily Fitness milestones into a single chronological feed you can scan quickly before consultations.",
    highlights: [
      "Events stay sorted by clinical date with plain-language status badges.",
      "Corrections preserve prior entries clearly when you inspect historical context.",
    ],
  },
  {
    id: "guidance",
    href: "/guidance",
    navGroup: "Daily Care · Home Guidance",
    shortLabel: "Home guidance",
    title: "Home Guidance Hub · Search & Grounded Q&A",
    summary:
      "Not sure whether you need symptom checks or home remedies? Start with the unified search box at the top, or use source-grounded Gemini wellness Q&A below.",
    highlights: [
      "Type in 'Describe what's bothering you…' to see matching symptoms AND Ayurvedic Upchar remedies together.",
      "Use tap-to-fill starter chips above 'Your question', then Copy answer or Print / Save PDF on generated notes.",
      "Your active allergies and conditions appear at the top so context stays visible.",
    ],
  },
  {
    id: "disease-prediction",
    href: "/guidance/disease-prediction",
    navGroup: "Daily Care · Section 1",
    shortLabel: "Disease prediction",
    title: "Disease Prediction · Interactive Body Map & Triage",
    summary:
      "Tap where it hurts on the anatomical Body Map or search symptoms in English, Hindi, or Hinglish (such as 'bukhar' or 'sar dard') to explore matching conditions and urgency warnings.",
    highlights: [
      "Instant Red-Flag safety alerts highlight urgent or emergency symptoms immediately.",
      "Refine suggestions with co-occurring symptoms and open reasoning graphs to inspect how matches connect.",
      "Save completed self-checks directly into your Medical History.",
    ],
  },
  {
    id: "ayurvedic",
    href: "/guidance/ayurvedic",
    navGroup: "Daily Care · Section 2",
    shortLabel: "Ayurvedic upchar",
    title: "Ayurvedic Upchar & Safety-Screened Home Care",
    summary:
      "Browse hundreds of safety-screened household care routines, classical condition guides, formulations, and single-herb profiles checked automatically against your medical profile.",
    highlights: [
      "Filter by Topics, Dosha balance (Vata, Pitta, Kapha), and source tier tabs (Home Care, Herbs, Conditions).",
      "Turn on 'Hide guides flagged for my profile' to filter out any guides conflicting with your allergies or conditions.",
      "Open 'View solution' for step-by-step diet (Ahara) & lifestyle (Vihara) details or ask Gemini safely.",
    ],
  },
  {
    id: "fitness",
    href: "/fitness",
    navGroup: "Daily Care",
    shortLabel: "Fitness Tracker",
    title: "Fitness & Nutrition Tracker · Daily Wellness",
    summary:
      "Track daily calories, protein/carbs/fat macros, hydration, sleep, and caffeine intake with Indian household presets — synced right back to your Dashboard.",
    highlights: [
      "Log meals or tap 'Snap-to-Track' to analyze everyday plates without manual math.",
      "Track water cups cleanly and use 'Meal Plans & Groceries' plus personalized BMR/TDEE & caffeine limits.",
    ],
  },
  {
    id: "profile",
    href: "/profile",
    navGroup: "Account & Safety",
    shortLabel: "Profile",
    title: "Personal Profile, Theme & Urgent Help",
    summary:
      "Keep your demographics, height, weight, blood group, and preferred language up to date. Switch Light/Dark theme in the sidebar, and know where emergency help sits anytime.",
    highlights: [
      "Click 'Edit details' whenever your health metrics or language preferences change.",
      "The red Urgent help button in the top bar is always one click away if emergency symptoms arise.",
      "Need this walkthrough again later? Click 'Site tour' in the top bar anytime.",
    ],
  },
];
