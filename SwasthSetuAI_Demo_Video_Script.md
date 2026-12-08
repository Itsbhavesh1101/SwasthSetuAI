# SwasthSetuAI — 18–20 Minute Live Website Walkthrough & Technical Video Script

> **Format:** 100% Live Website Demo + Technical Commentary *(Zero PowerPoint slides used — everything happens live in Chrome)*  
> **Target Runtime:** ~18–20 minutes (at natural `130–140` WPM speaking pace + live browser clicks, scrolling, and modal interactions)  
> **Live Website URL:** `http://localhost:3100/login` or `http://127.0.0.1:3100/login`  
> **Seeded Demo Account (`Ashish Sharma, 25M`):** `ashish@gmail.com` / `Ashish1101@.`

---

## Pre-Recording Setup Checklist (Browser Only)

1. Open Google Chrome cleanly at `1920x1080` signed out at `/login` (bookmark bar hidden for a clean screen recording).
2. Keep DevTools (`F12`) closed initially; we will optionally open `Application -> Cookies` briefly right after sign-in to visually prove `HttpOnly` cookie security.
3. Speak steadily—whenever a `[CLICK]` or `[SCROLL]` cue appears, pause ~1.5–2 seconds so viewers can see the live UI update before continuing.

---

## PART 1 · Introduction & Team Context (`00:00 – 01:30`)

**[BROWSER SCREEN: Sitting on the live Sign-In page `/login` — `"SwasthyaSetu · Your private health record · Welcome back"`]**

**SPEAKER:**  
Hello everyone, welcome to the live demonstration of **SwasthSetuAI** — *An AI-Supported Personal Health Hub and Preventive Wellness Platform*, developed as our B.Tech Major Project in Artificial Intelligence and Machine Learning at **Sagar Institute of Research and Technology (SIRT), Bhopal**, affiliated with **Rajiv Gandhi Proudyogiki Vishwavidyalaya (RGPV)**, under the guidance of **Prof. Menali Paul**. My teammates are Bhavesh Barmashe, Harshvardhan Pandey, John Joseph, and Kashish Karan.

Right here on screen is the live SwasthSetuAI web application—not static mockups or slide templates, but a running production **Next.js 16 and FastAPI** full-stack system backed by **PostgreSQL 16**.

Before we sign in, let me emphasize what makes SwasthSetuAI fundamentally different from ordinary health websites. Most healthcare AI projects you see are just standalone symptom chatbots or calorie trackers disconnected from clinical context. SwasthSetuAI is built around a completely different principle: **one unified, patient-owned longitudinal health hub** that connects your past conditions, allergies, medications, lab PDFs, interactive symptom triage, Ayurvedic home care, and daily metabolic fitness into one seamless, privacy-first experience.

---

## PART 2 · The Problem Statement: Why We Built SwasthSetu (`01:30 – 03:45`)

**[BROWSER SCREEN: Still on `/login` — move cursor gently across `"Keep your medical history, documents, and personal health profile"` and `"Your records, your control"`]**

**SPEAKER:**  
Let me tell you the exact real-world story behind why we built this software.

One of my close friends suffered what seemed like a simple, minor fracture in his leg. Like anyone would, he went to an orthopedic doctor, got an X-ray taken, was given medicines and rest, and expected a normal recovery. Weeks went by, and the fracture was still not healing. Frustrated and worried, he began consulting doctor after doctor across multiple clinics—getting **dozens of repeat X-rays** done and spending **lakhs of rupees** on repeated consultations, scans, painkillers, and treatments. Yet the bone kept failing to heal properly because every clinic was treating that leg in isolation.

At last, he consulted a doctor who took a different approach. Instead of looking only at the latest X-ray film, that doctor asked for his **complete medical history**—past blood tests, underlying conditions, medications, everything he had done over the last few years. And hidden inside his medical history, the doctor found out that **he had a thyroid condition**—and *that* underlying thyroid imbalance was directly preventing his bone fracture from healing!

Think about how devastating—and how common—that gap is. It wasn't a shortage of doctors or machines. The failure happened because **medical history, diagnostic lab reports, X-ray PDFs, allergies, and current conditions sit scattered across paper folders, old lab portals, and WhatsApp chats**, so neither the patient nor a new doctor can see the complete timeline at the moment it matters.

Beyond fragmented records, Indian patients face three other daily barriers:
- **Zero Context Across Apps:** Existing symptom checkers and home-remedy sites ignore whether a patient has GERD, drug allergies, or pregnancy before giving suggestions, while fitness apps ignore clinical limits completely.
- **The Hinglish & Hindi Gap:** Real patients search symptoms like *bukhar*, *khansi*, or *chakkar*—not technical ICD or DOID ontology terms.
- **Privacy & Safety Risks:** Generic chatbots send personal details to external AI servers without consent, and unscreened remedy blogs expose heavy-metal toxicity risks.

We built **SwasthSetu** precisely for these situations—to give every patient one secure, organized place that tracks **every medical condition, every document, every allergy, and your complete chronological medical history**, and connects all of it safely into daily preventive guidance.

---

## PART 3 · Signing In & Architecture Proof + Dashboard & Tour (`03:45 – 06:15`)

**[ACTION: Type `ashish@gmail.com` and `Ashish1101@.` -> Click `Sign in` -> Land on `/dashboard`]**

**SPEAKER:**  
Let us sign in live as **Ashish Sharma**, a 25-year-old male patient profile we seeded with a complete **two-year longitudinal dataset spanning November 2024 through November 2026**.

**[OPTIONAL LIVE TECH PROOF: Press `F12` -> Open `Application -> Cookies -> http://localhost:3100` (or `http://127.0.0.1:3100`) and `Local Storage` briefly -> Close DevTools]**

Notice something technical right here before we even look at the UI: if I inspect browser storage, **`localStorage` holds zero authentication tokens**. Our Next.js 16 server acts as a **Same-Origin Backend-for-Frontend (BFF) security proxy**. When Ashish logged in, our Next.js server sent credentials over loopback to FastAPI, verified his **Argon2id salted password digest**, generated a **32-byte CSPRNG bearer token** (whose **SHA-256 hash** lives in PostgreSQL), and sealed the cookie strictly as **`HttpOnly` and `SameSite=Strict`**. Every mutating API call also passes through `validateMutationOrigin()` to fail closed against CSRF attacks (`403 ORIGIN_REJECTED`).

**[ACTION: Close DevTools -> Cursor over the `Record overview 32 saved items` ring on Dashboard, the Quick Search bar, and Today's Fitness summary cards]**

Now look at the **Dashboard (`/dashboard`)**. It is designed to be calm, readable, and clear:
- On the top right is the **Health Plate Summary Ring** showing **32 saved items** across Conditions, Medications, Allergies, Procedures/Tests, and Documents.
- Right below *"Welcome back, Ashish Sharma"*, there is a unified guidance search bar linking directly into **Disease prediction** and **Ayurvedic Upchar**.
- Further down, under *Today's energy, meals & wellness*, the Dashboard pulls live numbers directly from his **Fitness Tracker**: **`1,545 / 2,690 kcal`**, **`2,500 / 3,000 ml` hydration**, **`42 min · 11,240 steps · 7.8 h sleep`**, and **`2689.84 TDEE`** with **`123 / 175 mg` caffeine**.

**[ACTION: Click `Dark` then `Light` in bottom-left theme toggle -> Click `Site tour` button in top bar -> Step through 2 screens of tour (`Next`) -> Close tour (`X`)]**

Down on the bottom left, the interface supports full **Light, Dark, and System** theme modes built with **Tailwind CSS v4** and **React 19.3**. And at the top right, clicking **Site tour** triggers our interactive **10-step spotlight walkthrough**, teaching first-time users how each section connects—while at the top bar, the red **`Urgent help`** pill remains reachable from every single page.

---

## PART 4 · Profile, Metabolic Baseline & DPDP Account Control (`06:15 – 07:45`)

**[ACTION: Click `Profile` in the left navigation sidebar -> Scroll down cleanly through Personal details to Danger Zone]**

**SPEAKER:**  
Let us click **Profile (`/profile`)**. Here Ashish maintains his verified demographic baseline: Date of Birth (`18 April 2001`), Administrative Sex (`Male`), Height (`177.5 cm / 5 ft 10 in`), Weight (`74.6 kg`), auto-computed **BMI (`23.7` — Balanced range)**, Mobile number, Blood Group (`O+`), and privacy-masked Aadhaar (`.... .... 4821`).

**[ACTION: Click `Edit details` briefly to reveal feet/inches conversion & fields -> Click `Cancel`]**

If Ashish updates his height in feet and inches or changes his weight, optimistic concurrency guards prevent stale overwrites and immediately recalculate the green box right below: **SwasthyaSetu Fitness & Metabolic Baseline**—computing **`BMR 1,735 kcal`** via the Mifflin-St Jeor equation, **`TDEE 2,689 kcal`**, and his **EFSA reference caffeine ceiling**.

And look at the **Danger Zone (`Delete account`)** at the bottom: aligning with India's **DPDP Act 2023 Right to Erasure**, clicking Delete requires explicit confirmation and password re-verification before running an atomic cascade deletion of the account, medical history, document files, intakes, symptom checks, and fitness logs.

---

## PART 5 · Complete Medical History, Supersession Timeline & Document Vault (`07:45 – 11:15`)

**[ACTION: Click `History` in the left navigation sidebar]**

**SPEAKER:**  
Now we arrive at the core module built directly for the friend's fracture scenario we discussed earlier: **Medical History (`/history`)**.

Instead of leaving notes unorganized, SwasthSetu tracks **six structured clinical categories**: **Conditions, Medicines, Allergies, Procedures, Tests & Investigations, and Observations**—currently storing **29 longitudinal entries** for Ashish from November 2024 to November 2026.

**[ACTION: Click category filter tabs `Allergies 2`, `Conditions 5`, `Tests & Observations 13`, and `Procedures 3` slowly as speaking -> Return to `All 29`]**

Watch how specific this medical tracking is:
- Under **Allergies (`2`)**, Ashish has recorded active allergies to **`Sulfonamide Antibiotics (Co-trimoxazole)`** and **`House Dust Mites & Urban Particulate Dust`**, complete with severity and reaction notes.
- Under **Conditions (`5`)** and **Procedures (`3`)**, we see his **`Grade-I Right Ankle Inversion Sprain`**, his **`Right Ankle AP & Lateral Digital X-Ray + Elastic Splint`**, **`Vitamin D3 Deficiency`**, **`Mild Episodic Acid Reflux (GERD)`**, and **`Seasonal Allergic Rhinitis`**.
- Under **Tests & Observations (`13`)**, we even track his **`Annual Thyroid (TSH), Vitamin B12, Iron & Lipid Re-Check`** (`TSH 2.15 uIU/mL`), serial **Vitamin D3 follow-ups** rising from `15.8` to `42.0 ng/mL`, and **Clinic Blood Pressure** readings improving from `126/82` to `114/72 mmHg`.

**[ACTION: Click `+ Add entry` briefly -> Show the 6 structured category options in the drawer -> Close drawer -> Toggle `Include updated history` checkbox on History page]**

Any time a patient visits a new clinic, clicking **`+ Add entry`** lets them add new records cleanly across all six types. Even more important is data integrity: if I check **`Include updated history`**, look closely at what our database preserves. When Ashish had **`Borderline Elevated Triglycerides`** in Nov 2024 and resolved it through diet and running by Nov 2025 (**`Borderline Lipids — Resolved with Diet & Running`**), SwasthSetu never overwrites or deletes historical truth. It creates an append-only replacement linked via a PostgreSQL self-foreign key (`superseded_by_fact_id`). And in our domain layer, records marked **`CLINICIAN_CONFIRMED`** by a clinician carry a strict trust-hierarchy lock so lower-trust edits can never erase confirmed diagnoses.

**[ACTION: Click `Timeline` in the left sidebar -> Click `Health journey 4` and `All 25` -> Click `Include Fitness & Wellness logs`]**

Next, click **Timeline (`/timeline`)**. Remember why my friend's fracture went unresolved? Doctors couldn't see his X-ray alongside his older thyroid lab in one unified chronology. Here in Timeline, SwasthSetu deterministically merges all six history categories, completed pre-visit **Health Journeys (`/health-journey`)**, and—if toggled on—even **daily Fitness & Wellness vitals** into one strict time-ordered feed from 2024 to 2026. A specialist sees the complete medical story in seconds.

**[ACTION: Click `Documents` in the left sidebar -> Point cursor to the 4 uploaded PDFs -> Click `Download` on `Mar_2025_Right_Ankle_XRay_Report.pdf` briefly (or hover) to verify]**

Right below Timeline is **Documents (`/documents`)**—Ashish's private clinical report vault supporting **PDF, JPEG, and PNG files up to 10 MiB**. Here sit his four uploaded reports, including **`Mar_2025_Right_Ankle_XRay_Report.pdf`** and **`Nov_2026_Annual_Preventive_Summary.pdf`**. On the backend, our document vault never blindly trusts browser filenames or MIME headers; it validates **exact binary magic bytes** (`%PDF-`, PNG `89 50 4E 47`, JPEG `FF D8 FF`), computes a **SHA-256 blob digest**, and verifies strict self-ownership before streaming downloads.

---

## PART 6 · Bilingual Disease Prediction, 19-Region Body Map & Triage (`11:15 – 14:00`)

**[ACTION: Expand `Home guidance` -> Click `Disease prediction` (`/guidance/disease-prediction`)]**

**SPEAKER:**  
Keeping medical history organized is half the bridge; the second half is making **Daily Care intelligently aware of that history**. Let us open **Disease Prediction by Symptoms**.

Look immediately at the banner at the very top: **`SWASTHYASETU RECORD CONTEXT APPLIED`**. Without Ashish re-entering anything, SwasthSetu automatically reads his **PostgreSQL clinical profile**: `Sulfonamide Antibiotics`, `House Dust Mites`, active `GERD`, `Vitamin D Deficiency`, `Seasonal Allergic Rhinitis`, and `Medicines tracked: 1`.

**[ACTION: Switch Body Map `Front` -> `Back`, click `Chest` or `Head`, then type `bukhar` or `sar dard` into the symptom search box briefly -> Clear or add symptoms `Fever`, `Cough`, `Headache`, and `Chest pain`]**

Patients can identify symptoms in two intuitive ways:
1. By tapping any of **19 anatomical regions** on our **Front/Back male or female SVG Body Map**—backed by **14,285 anatomical symptom links**.
2. Or by typing naturally in **English, Hindi, or Hinglish**—notice if I type **`bukhar`** or **`khansi`**, our normalizer runs Unicode NFC folding, longest-first alias lookup, and PostgreSQL `ILIKE` search across **8,654 clinical symptoms** to suggest exact matches.

**[ACTION: Click `Analyze Symptoms & Rank Conditions` -> Wait ~1s for results -> Scroll through the red SAFETY TRIAGE box, co-symptom chips & #1/#2 condition cards -> Click `Inspect Reasoning & Encyclopedia` on `#1 Asthma` -> Close modal]**

Watch what happens when I select **Fever, Cough, Headache, and Chest pain** and click **`Analyze Symptoms & Rank Conditions`**.

Two layers trigger simultaneously:
First, our **deterministic Red-Flag Triage engine** evaluates emergency combinations—immediately displaying the bright red **`SAFETY TRIAGE · CRITICAL PRIORITY`** alert advising urgent evaluation (`112` / Emergency Help) *before* any educational guidance cards appear.

Second, beneath triage, our **Biomedical Knowledge Graph**—built by ingesting **HSDN (`symptoms-DO.tsv`)**, **Disease Ontology (DOID)**, and **Human Phenotype Ontology (HPO)** across **11,787 medical conditions** and **257,285 weighted associations**—ranks conditions using coverage overlap and ontology tier boosting:
`score = (m / N_d) + 0.1 * m + tier_boost` (`+0.65` Tier 1 Curated, `+0.35` Tier 2 HSDN-DOID).

Look at the interactive **`+` co-symptom refinement chips** (`+Dyspnea`, `+Pneumonia`, `+Sinusitis`) to narrow results dynamically, and notice clicking **`Inspect Reasoning & Encyclopedia`** reveals exact symptom-to-disease bipartite weights and links directly into Ayurvedic supportive tips—plus any assessment can be saved and reloaded anytime from **`Recent symptom checks`** below.

---

## PART 7 · Home Guidance Gemini Q&A, 672 Ayurvedic Guides & Fitness Tracker (`14:00 – 17:15`)

**[ACTION: Click `Overview` tab inside Home guidance (`/guidance`) -> Click a Starter Idea chip (`Soothing tea for dry cough`) -> Point to `"TEXT THAT WILL BE SENT"` & `Withdraw permission`]**

**SPEAKER:**  
Let us click back to **Home Guidance Overview (`/guidance`)**. Here patients get a unified symptom/remedy Quick Search plus **Ask a general wellness question**, optionally powered by **Google Gemini Search Grounding**.

Notice the strict **privacy-by-design guardrail**: Gemini grounding is **disabled by default** in production and gated behind explicit `EXTERNAL_AI_PROCESSING` actor consent (`Withdraw permission` sits one click away). Better yet, the UI shows an explicit green preview box titled **`TEXT THAT WILL BE SENT`**. Zero patient name, zero DOB, zero medical records, and zero allergies leave our server—strictly the clean question travels out, grounded exclusively to **allowlisted public authorities (WHO, CCRAS, and the Ministry of AYUSH)** with copy and print-note buttons.

**[ACTION: Click `2. Ayurvedic upchar` tab (`/guidance/ayurveda`) -> Toggle `Hide guides flagged for my profile` -> Open `View solution` on one card briefly -> Close]**

Next, click **Ayurvedic Upchar (`/guidance/ayurveda`)**. This library curates **672 safe protocols** across four tiers: `Medicinal Herbs (342)`, `Conditions (189)`, `Formulations (116)`, and `Home Care (25)` (sourced cleanly under CC-BY-4.0 from Amidha AYUSH + SwasthyaSetu routines). During ingestion, our **compile-time toxicology filter** strips heavy-metal *Rasashastra* preparations (`Parada`, `Bhasma`) and Schedule-E1 toxins so unsafe compounds never reach the database. At runtime, SwasthSetu computes a **set intersection** against Ashish's allergies and GERD history, highlighting red Caution notices and letting him toggle **`Hide guides flagged for my profile`** instantly.

**[ACTION: Click `Fitness Tracker` in the left navigation sidebar -> Show Daily Logbook metrics -> Click `Targets & Caffeine` briefly -> Click `Meal Plans & Groceries` -> Toggle `Grocery List`]**

Finally, let us visit **Fitness Tracker (`/fitness`)**, populated with **4,448 logged entries spanning 731 days** for Ashish. Look how tightly wellness connects to clinical context:
- His **Daily Calorie Balance** tracks `1,545 / 2,690 kcal` against his **1,735 BMR (Mifflin-St Jeor)** and **38 g IOM fiber target**, alongside `7.8 h` sleep, `11,240 steps`, `Targets & Caffeine` calibrated to **EFSA safety bounds** (`<= 3.0 mg/kg`, `200 mg` pregnancy cap, `bedtime - 6h` cutoff), and **`Scan Meal`** (`<= 5 MiB` magic-byte verified upload).
- Click over to **Meal Plans & Groceries** (`Meal Plans & Groceries` tab): notice the banner at top: **`Allergies from History automatically filtered`**. Reactive ingredients matching recorded allergies are dropped *before* generating 5-day plans (*Moong Chilla with Mint Curd*, *Tofu Quinoa Bowl*), which then compile automatically into an interactive **36-item Grocery Checklist**.

---

## PART 8 · Full Technology Stack, Testing Benchmarks, Future Scope & Conclusion (`17:15 – 19:30`)

**[ACTION: Return cleanly to `Dashboard` (`/dashboard`) or keep Timeline/Overview crisp onscreen while summarizing engineering stack & closing]**

**SPEAKER:**  
Before concluding, let us quickly summarize the **full-stack architecture, engineering safeguards, automated verification, and future roadmap** powering everything you just saw live:

- **Frontend Monorepo (`apps/*`):** Built with **Next.js 16.4.6**, **React 19.3**, **TypeScript 5.9**, and **Tailwind CSS v4** in a `pnpm` workspace (`patient-web`, `clinician-web`, `admin-web`, and shared `@swasthyasetu/ui`), paired with an offline-safe PWA service worker (`public/sw.js`) that never caches `/api/*` or vault files.
- **Backend & Database Architecture:** Powered by **FastAPI**, **Python 3.12+**, **Pydantic v2**, **SQLAlchemy 2 Async + psycopg**, and **PostgreSQL 16.12** across **32 normalized tables**, **15 Alembic migrations**, and **53+ REST endpoints** under OpenTelemetry correlation tracing and sliding-window rate limits (`120` credential / `60` mutation requests per minute). Internally, **13 core bounded context modules** communicate solely via a **Sealed CapabilityRegistry**, while 9 synthetic demo adapters (ABDM, FHIR, MannSetu) sit safely isolated behind `FeatureFlagService`. Meanwhile, our offline **`ml/` research workspace (`P18/P19`)** stays 100% isolated from live clinical endpoints.
- **Deployment & Automated Testing Proof:** Packaged in multi-stage **non-root (`UID 10001`) Docker containers** (`backend.Dockerfile`, `patient-web.Dockerfile`, `compose.share.yaml`) and verified end-to-end across all suites: **2,496 backend Pytest passes** (`125` PG-env skips and `4` demo-launcher boundary checks), **13/13** targeted KG & Fitness tests, **346/346** `patient-web` plus **46/46** clinician/admin Vitest tests, **140/140** `ml/` unit tests, **0 Ruff lint errors**, and clean **Playwright Chromium E2E**.

Looking ahead to **Phase II**, we plan six focused enhancements directly expanding this foundation:
1. **Refined MannSetu Behavioral Wellness:** Consent-gated emotional check-ins, sleep/stress correlation, verified crisis helpline backstops, and clinician handoff.
2. **Body-Type Diet & Exercise Planner (`Bulk / Cut / Fit`):** Letting Fitness Tracker tailor macros, allergy-safe meals, and joint/cardio-safe weekly exercise routines to a chosen physique and live BMI.
3. **Unified Home Vitals Hub (`SpO2`, Heart Rate, BP):** Adding home blood oxygen, heart rate, blood pressure, temperature, and glucose telemetry directly on the Dashboard and integrating alerts into Home Guidance and disease triage.
4. **Location-Aware Weather, AQI & Atmospheric Forecast:** Surfacing live temperature, humidity, barometric air pressure, UV, and `AQI / PM2.5` for preventive sinusitis, allergy, migraine, and hydration advisories.
5. **Streamlined Medical Records UX & PDF OCR Review:** One-tap history templates, human-reviewed OCR extraction from uploaded PDFs, active/resolved clarity, and one-click doctor-visit PDF summaries.
6. **Live ABDM / FHIR R4 & Indic Voice Intake:** Connecting NHA HIE-CM live ABHA exchange alongside regional/Hindi voice intake and encrypted KMS cloud vault storage.

To end where we began: **my friend's months of pain, dozens of X-rays, and lakhs spent on an unhealing leg fracture happened only because nobody could connect one past thyroid report to the injury in front of them.** With **SwasthSetuAI**, every medical condition, clinical PDF, allergy, X-ray, lab test, and daily health habit stays connected under the patient's own control—so care is always informed, transparent, and preventive.

Thank you for watching—I welcome your questions!
