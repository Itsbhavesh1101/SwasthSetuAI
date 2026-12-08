import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AyurvedicUpcharWorkspace } from "../components/guidance/ayurvedic-upchar-panel";
import { SymptomPredictor } from "../components/guidance/symptom-predictor";

vi.mock("next/navigation", () => ({
  usePathname: () => "/guidance/disease-prediction",
}));

const BOOTSTRAP_OK = {
  sex: "female",
  age: 29,
  clinical_context: {
    allergies: ["Peanut"],
    conditions: ["Diabetes"],
    medications: [],
    pregnancy_status: null,
  },
  parts: [
    { part: "Head", count: 5 },
    { part: "Chest", count: 3 },
  ],
  disease_count: 42,
  symptom_count: 80,
  edge_count: 260,
  recent_assessments: [],
  ai_consent_active: false,
  ai_configured: true,
  notice_version: "external-ai-v1",
  scope: ["symptom_prediction"],
};

describe("Doctor SymptomPredictor and Ayurvedic Upchar", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("requires sign-in when bootstrap returns 401", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response(JSON.stringify({ error: "Sign in" }), { status: 401 })),
    );

    render(<SymptomPredictor />);

    expect(
      await screen.findByRole(
        "heading",
        { name: /Sign in to use Doctor Symptom Prediction/i },
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Sign in/i })).toHaveAttribute("href", "/login");
  });

  it("renders body map, triggers red-flag safety alert, refines symptoms, and opens bipartite explain modal", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (input) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url.includes("/api/patient/symptom-checker/bootstrap")) {
          return new Response(JSON.stringify(BOOTSTRAP_OK), { status: 200 });
        }
        if (url.includes("/api/patient/symptom-checker/symptoms?part=")) {
          return new Response(
            JSON.stringify([
              {
                id: 1,
                name: "Chest pain",
                initial: "C",
                parts: ["Chest"],
                departments: ["Cardiology"],
                aliases: ["Seene mein dard"],
                intro: "Pain or tightness across the chest.",
                cause: "",
                examine: "",
              },
              {
                id: 2,
                name: "Headache",
                initial: "H",
                parts: ["Head"],
                departments: ["Neurology"],
                aliases: ["Sir dard"],
                intro: "Aching pain around the temples or forehead.",
                cause: "",
                examine: "",
              },
            ]),
            { status: 200 },
          );
        }
        if (url.includes("/api/patient/symptom-checker/analyze")) {
          return new Response(
            JSON.stringify({
              assessment_id: "assess-1",
              sex: "female",
              age: 29,
              selected_symptoms: ["Chest pain"],
              resolved_aliases: [],
              unknown_symptoms: [],
              red_flag: {
                severity: "urgent",
                headline: "Urgent evaluation recommended for chest symptoms",
                explanation: "Chest discomfort requires prompt clinical assessment.",
                recommended_action: "Go to emergency care or call 112/108 right away.",
                triggered_terms: ["Chest pain"],
              },
              diseases: [
                {
                  id: 11,
                  name: "Acute Gastritis / GERD",
                  matched: 1,
                  total_symptoms: 4,
                  score: 0.42,
                  departments: ["Gastroenterology"],
                  parts: ["Chest", "Abdomen"],
                  intro: "Acid reflux or gastric irritation mimicking chest tightness.",
                  symptoms_preview: ["Chest pain", "Heartburn"],
                  matched_symptoms: ["Chest pain"],
                  urgency: "prompt",
                  ayurvedic_note: "Sip lukewarm coriander water; avoid spicy fried food.",
                },
              ],
              related_symptoms: [{ name: "Heartburn", count: 1 }],
              clinical_context: BOOTSTRAP_OK.clinical_context,
              source: "doctor-knowledge-graph",
            }),
            { status: 200 },
          );
        }
        if (url.includes("/api/patient/symptom-checker/diseases/11/context")) {
          return new Response(
            JSON.stringify({
              disease: {
                id: 11,
                name: "Acute Gastritis / GERD",
                initial: "A",
                parts: ["Chest", "Abdomen"],
                departments: ["Gastroenterology"],
                sex_scope: "all",
                age_scope: "all",
                urgency: "prompt",
                intro: "Gastric lining irritation.",
                cause: "Acidity or infection.",
                symptom_summary: "Heartburn, chest tightness",
                diagnose: "Clinical evaluation and ECG rule-out if chest discomfort persists.",
                cure: "Targeted acid suppression.",
                prevent: "Light meals and head elevation.",
                complication: "Ulcer irritation.",
                ayurvedic_note: "Warm coriander infusion.",
                symptom_list: ["Chest pain", "Heartburn"],
              },
              explain: {
                nodes: [
                  {
                    id: "sym:Chest pain",
                    label: "Chest pain",
                    group: "symptom",
                    is_target: false,
                    is_matched: true,
                  },
                  {
                    id: "dis:11",
                    label: "Acute Gastritis / GERD",
                    group: "disease",
                    is_target: true,
                    is_matched: true,
                  },
                ],
                edges: [{ source: "sym:Chest pain", target: "dis:11", weight: 1 }],
              },
              symptoms: [],
            }),
            { status: 200 },
          );
        }
        throw new Error(`Unexpected URL: ${url}`);
      }),
    );

    render(<SymptomPredictor />);

    expect(
      await screen.findByRole("heading", { name: /Doctor Symptom Self-Check/i }),
    ).toBeInTheDocument();

    const chestBtn = await screen.findByRole("button", { name: /Chest pain/i });
    await user.click(chestBtn);

    await user.click(screen.getByRole("button", { name: /Analyze Symptoms & Rank Conditions/i }));

    expect(
      await screen.findByText(/Urgent evaluation recommended for chest symptoms/i),
    ).toBeInTheDocument();
    expect(screen.getByText("Matched 1/4")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Inspect Reasoning & Encyclopedia/i }));

    const modal = await screen.findByRole("dialog", { name: "Acute Gastritis / GERD" });
    expect(modal).toBeInTheDocument();
    expect(
      screen.getByRole("img", {
        name: /Symptom-disease bipartite reasoning graph for Acute Gastritis \/ GERD/i,
      }),
    ).toBeInTheDocument();
  });

  it("displays Ayurvedic Upchar guides with SwasthyaSetu cautions and prefills Gemini Q&A", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (input) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url.includes("/api/patient/symptom-checker/ayurvedic-upchar")) {
          return new Response(
            JSON.stringify({
              clinical_context: {
                allergies: ["Honey"],
                conditions: ["Diabetes"],
                medications: [],
                pregnancy_status: null,
              },
              items: [
                {
                  guide_id: "kadha-respiratory",
                  title: "Tulsi-Ginger-Kali Mirch Kadha",
                  sanskrit_name: "Kasa & Pratishyaya Upchar",
                  dosha_focus: "Kapha-Vata pacifying",
                  category: "Respiratory & Throat",
                  target_themes: ["cough", "cold", "sore throat"],
                  summary: "Warm herbal decoction to soothe mild throat irritation.",
                  upchar_steps: ["Boil 5 tulsi leaves with grated ginger."],
                  ahara_diet: ["Prefer warm khichdi and moong dal soup."],
                  vihara_lifestyle: ["Steam inhalation before sleep."],
                  caution_flags: [
                    "Allergy notice (Honey): skip honey garnish.",
                    "Metabolic condition noted (Diabetes): keep kadha unsweetened.",
                  ],
                  prompt_suggestion:
                    "What safe warm herbal home care helps mild dry cough alongside diabetes?",
                },
              ],
            }),
            { status: 200 },
          );
        }
        if (url.includes("/api/guidance/consent")) {
          return new Response(
            JSON.stringify({
              state: "AUTHENTICATED",
              active: true,
              noticeVersion: "external-ai-v1",
              scope: ["ayurvedic_guidance"],
            }),
            { status: 200 },
          );
        }
        throw new Error(`Unexpected URL: ${url}`);
      }),
    );

    render(<AyurvedicUpcharWorkspace showLibraryByDefault />);

    expect(await screen.findByText("Tulsi-Ginger-Kali Mirch Kadha")).toBeInTheDocument();
    expect(screen.getByText(/Allergy notice \(Honey\)/i)).toBeInTheDocument();
    expect(screen.queryByText(/Boil 5 tulsi leaves with grated ginger/i)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Ask Gemini with safety grounding/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Filter Ayurvedic Upchar by topic")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /View solution/i }));
    const solutionDialog = screen.getByRole("dialog", { name: "Tulsi-Ginger-Kali Mirch Kadha" });
    expect(solutionDialog).toBeInTheDocument();
    expect(screen.getByText(/Boil 5 tulsi leaves with grated ginger/i)).toBeInTheDocument();
    expect(screen.getByText(/Prefer warm khichdi and moong dal soup/i)).toBeInTheDocument();
    expect(screen.getByText(/Steam inhalation before sleep/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Close Ayurvedic solution" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /View solution/i }));
    await user.click(screen.getByRole("button", { name: /Ask Gemini with safety grounding/i }));

    const textarea = await screen.findByLabelText(/Your question/i);
    await waitFor(() => {
      expect(textarea).toHaveValue(
        "What safe warm herbal home care helps mild dry cough alongside diabetes?",
      );
    });
  });

  it("hides duplicate sex toggle and collapses region pills and A-Z index by default", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (input) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url.includes("/api/patient/symptom-checker/bootstrap")) {
          return new Response(
            JSON.stringify({
              ...BOOTSTRAP_OK,
              parts: [
                { part: "General & Systemic", count: 14 },
                { part: "Head", count: 5 },
                { part: "Chest", count: 3 },
              ],
            }),
            { status: 200 },
          );
        }
        if (url.includes("/api/patient/symptom-checker/symptoms/by-part")) {
          return new Response(JSON.stringify([]), { status: 200 });
        }
        throw new Error(`Unexpected URL: ${url}`);
      }),
    );

    render(<SymptomPredictor />);

    expect(
      await screen.findByRole("heading", { name: /^Doctor Symptom Self-Check$/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("Tap where it hurts")).toBeInTheDocument();
    expect(screen.getByText(/Covers 42 conditions · 80 symptoms/i)).toBeInTheDocument();
    expect(screen.queryByText(/clinical links/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Body map anatomy model" })).not.toBeInTheDocument();

    expect(screen.getByRole("button", { name: "General & Systemic (14)" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Head (5)" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Chest (3)" })).not.toBeInTheDocument();

    const regionsToggle = screen.getByRole("button", { name: "All regions (3)" });
    await user.click(regionsToggle);
    expect(screen.getByRole("button", { name: "Head (5)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Chest (3)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hide extra regions" })).toBeInTheDocument();

    expect(screen.queryByLabelText("Filter region symptoms by letter")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "A–Z jump" }));
    expect(screen.getByLabelText("Filter region symptoms by letter")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "F" })).toBeInTheDocument();
  });

  it("supports paginated server search, source filters, and load more for large Upchar catalogs", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (input) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url.includes("/api/guidance/consent")) {
          return new Response(
            JSON.stringify({
              state: "AUTHENTICATED",
              active: true,
              noticeVersion: "external-ai-v1",
              scope: ["ayurvedic_guidance"],
            }),
            { status: 200 },
          );
        }
        if (
          url.includes("/api/patient/symptom-checker/ayurvedic-upchar") &&
          url.includes("offset=1")
        ) {
          return new Response(
            JSON.stringify({
              clinical_context: {
                allergies: [],
                conditions: [],
                medications: [],
                pregnancy_status: null,
              },
              total_count: 2,
              limit: 24,
              offset: 1,
              has_more: false,
              categories: [
                { label: "Digestive Health", count: 1 },
                { label: "Respiratory & Sinus", count: 1 },
              ],
              source_types: [
                { label: "curated", count: 1 },
                { label: "classical_formulation", count: 1 },
              ],
              items: [
                {
                  guide_id: "bkk-triphala-churna",
                  title: "Triphala Churna (Churna)",
                  sanskrit_name: "Triphala Churna",
                  dosha_focus: "Classical Churna reference",
                  category: "Digestive Health",
                  target_themes: ["constipation"],
                  summary: "Classical digestive powder formulation.",
                  upchar_steps: ["Confirm dose with physician."],
                  ahara_diet: ["Warm water"],
                  vihara_lifestyle: ["Balanced dinner"],
                  caution_flags: [],
                  prompt_suggestion: "Ask about Triphala",
                  source_type: "classical_formulation",
                  safety_tier: "classical_reference_consult",
                  source_name: "Amidha Bhaishajya Kalpana Kosha (CC-BY-4.0)",
                  classical_reference: "Bhavaprakasha",
                },
              ],
            }),
            { status: 200 },
          );
        }
        if (url.includes("/api/patient/symptom-checker/ayurvedic-upchar")) {
          return new Response(
            JSON.stringify({
              clinical_context: {
                allergies: [],
                conditions: [],
                medications: [],
                pregnancy_status: null,
              },
              total_count: 2,
              limit: 24,
              offset: 0,
              has_more: true,
              categories: [
                { label: "Digestive Health", count: 1 },
                { label: "Respiratory & Sinus", count: 1 },
              ],
              source_types: [
                { label: "curated", count: 1 },
                { label: "classical_formulation", count: 1 },
              ],
              items: [
                {
                  guide_id: "pratishyaya-cold-sinus",
                  title: "Seasonal Cold & Sinus",
                  sanskrit_name: "Pratishyaya Upchar",
                  dosha_focus: "Kapha-Vata balancing",
                  category: "Respiratory & Sinus",
                  target_themes: ["cold"],
                  summary: "Warm steam and herbal infusion.",
                  upchar_steps: ["Inhale steam."],
                  ahara_diet: ["Warm soup"],
                  vihara_lifestyle: ["Rest well"],
                  caution_flags: [],
                  prompt_suggestion: "Ask about cold care",
                  source_type: "curated",
                  safety_tier: "household_diet_lifestyle",
                  source_name: "SwasthyaSetu Curated",
                  classical_reference: "Classical Swasthavritta",
                },
              ],
            }),
            { status: 200 },
          );
        }
        throw new Error(`Unexpected URL: ${url}`);
      }),
    );

    render(<AyurvedicUpcharWorkspace showLibraryByDefault />);

    expect(await screen.findByText("Showing 1 of 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Home Care (1)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Formulations (1)" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Load more guides/i }));

    expect(await screen.findByText("Triphala Churna (Churna)")).toBeInTheDocument();
    expect(screen.getByText("Showing 2 of 2")).toBeInTheDocument();
    expect(screen.getByText("Doctor review before dosing")).toBeInTheDocument();
    expect(screen.getByText(/Ref: Bhavaprakasha/i)).toBeInTheDocument();
  });

  it("supports Dosha filtering and hiding guides flagged for the patient profile", async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.fn().mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/guidance/consent")) {
        return new Response(
          JSON.stringify({
            state: "AUTHENTICATED",
            active: true,
            noticeVersion: "external-ai-v1",
            scope: ["ayurvedic_guidance"],
          }),
          { status: 200 },
        );
      }
      if (url.includes("dosha=Pitta")) {
        return new Response(
          JSON.stringify({
            clinical_context: {
              allergies: ["Sesame"],
              conditions: ["Hypertension"],
              medications: [],
              pregnancy_status: null,
            },
            total_count: 1,
            limit: 24,
            offset: 0,
            has_more: false,
            categories: [{ label: "Digestive Health", count: 1 }],
            source_types: [{ label: "curated", count: 1 }],
            items: [
              {
                guide_id: "amlapitta-acidity-reflux",
                title: "Acidity, Heartburn & Gastric Heat",
                sanskrit_name: "Amlapitta Upchar",
                dosha_focus: "Pitta-cooling",
                category: "Digestive Health",
                target_themes: ["acidity"],
                summary: "Cooling Pitta soothing herbs.",
                upchar_steps: ["Sip coriander fennel water."],
                ahara_diet: ["Light cooling vegetables"],
                vihara_lifestyle: ["Rest upright after dinner"],
                caution_flags: [],
                prompt_suggestion: "Ask about Pitta cooling.",
                source_type: "curated",
                safety_tier: "household_diet_lifestyle",
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes("/api/patient/symptom-checker/ayurvedic-upchar")) {
        return new Response(
          JSON.stringify({
            clinical_context: {
              allergies: ["Sesame"],
              conditions: ["Hypertension"],
              medications: [],
              pregnancy_status: null,
            },
            total_count: 2,
            limit: 24,
            offset: 0,
            has_more: false,
            categories: [{ label: "Respiratory & Throat", count: 1 }],
            source_types: [{ label: "curated", count: 2 }],
            items: [
              {
                guide_id: "flagged-licorice",
                title: "Sesame Oil & Salt Gargle",
                sanskrit_name: "Gandusha",
                dosha_focus: "Vata-Kapha",
                category: "Respiratory & Throat",
                target_themes: ["throat"],
                summary: "Warm oil rinse.",
                upchar_steps: ["Swish warm oil."],
                ahara_diet: ["Warm water"],
                vihara_lifestyle: ["Rest voice"],
                caution_flags: [
                  "Allergy check: recorded 'Sesame' sensitivity — skip this ingredient.",
                ],
                prompt_suggestion: "Ask about safe gargles",
                source_type: "curated",
                safety_tier: "household_diet_lifestyle",
              },
              {
                guide_id: "clean-hydration",
                title: "Cooling Coriander Water",
                sanskrit_name: "Pitta Calm",
                dosha_focus: "Pitta-cooling",
                category: "Digestive Health",
                target_themes: ["acidity"],
                summary: "Cooling morning drink.",
                upchar_steps: ["Soak coriander seeds."],
                ahara_diet: ["Cooling meals"],
                vihara_lifestyle: ["Early dinner"],
                caution_flags: [],
                prompt_suggestion: "Ask about coriander water",
                source_type: "curated",
                safety_tier: "household_diet_lifestyle",
              },
            ],
          }),
          { status: 200 },
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.stubGlobal("fetch", fetchSpy);

    render(<AyurvedicUpcharWorkspace showLibraryByDefault />);

    expect(await screen.findByText("Sesame Oil & Salt Gargle")).toBeInTheDocument();
    expect(screen.getByText("Cooling Coriander Water")).toBeInTheDocument();

    const hideBtn = screen.getByRole("button", { name: /Hide guides flagged for my profile/i });
    await user.click(hideBtn);
    expect(hideBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByText("Sesame Oil & Salt Gargle")).not.toBeInTheDocument();
    expect(screen.getByText("Cooling Coriander Water")).toBeInTheDocument();
    expect(screen.getByText("Showing 1 of 2 · 1 flagged hidden")).toBeInTheDocument();

    const doshaSelect = screen.getByLabelText("Filter Ayurvedic Upchar by Dosha");
    await user.selectOptions(doshaSelect, "Pitta");
    expect(await screen.findByText("Acidity, Heartburn & Gastric Heat")).toBeInTheDocument();
    expect(fetchSpy.mock.calls.some(([callUrl]) => String(callUrl).includes("dosha=Pitta"))).toBe(
      true,
    );
  });

  it("pre-fills selected symptom and note when navigated with initial query props", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (input) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url.includes("/api/patient/symptom-checker/bootstrap")) {
          return new Response(JSON.stringify(BOOTSTRAP_OK), { status: 200 });
        }
        if (url.includes("/api/patient/symptom-checker/symptoms/by-part")) {
          return new Response(JSON.stringify([]), { status: 200 });
        }
        if (url.includes("/api/patient/symptom-checker/symptoms?q=")) {
          return new Response(JSON.stringify([]), { status: 200 });
        }
        throw new Error(`Unexpected URL: ${url}`);
      }),
    );

    render(<SymptomPredictor initialQuery="sar dard" initialSymptom="Headache" />);

    expect(await screen.findByText("Selected symptoms (1)")).toBeInTheDocument();
    expect(screen.getByText("Headache")).toBeInTheDocument();
    expect(screen.getByLabelText("Describe symptoms in plain words")).toHaveValue("sar dard");
  });
});
