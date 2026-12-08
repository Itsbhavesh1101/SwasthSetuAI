export type SymptomSummary = {
  id: number;
  name: string;
  initial: string;
  parts: string[];
  departments: string[];
  aliases: string[];
  intro: string;
  cause: string;
  examine: string;
};

export type BodyPartCount = {
  part: string;
  count: number;
};

export type ClinicalContextSnapshot = {
  allergies: string[];
  conditions: string[];
  medications: string[];
  pregnancy_status: string | null;
};

export type SavedAssessmentSummary = {
  assessment_id: string;
  sex: string;
  age: number;
  selected_symptoms: string[];
  top_disease_name: string | null;
  urgency: string;
  created_at: string;
};

export type BootstrapPayload = {
  sex: string;
  age: number;
  clinical_context: ClinicalContextSnapshot;
  parts: BodyPartCount[];
  disease_count: number;
  symptom_count: number;
  edge_count: number;
  recent_assessments: SavedAssessmentSummary[];
  ai_consent_active: boolean;
  ai_configured: boolean;
  notice_version: string;
  scope: string[];
};

export type RedFlagAlert = {
  severity: "routine" | "prompt" | "urgent" | "critical";
  headline: string;
  explanation: string;
  recommended_action: string;
  triggered_terms: string[];
};

export type DiseaseMatch = {
  id: number;
  name: string;
  matched: number;
  total_symptoms: number;
  score: number;
  departments: string[];
  parts: string[];
  intro: string;
  symptoms_preview: string[];
  matched_symptoms: string[];
  urgency: "routine" | "prompt" | "urgent" | "critical";
  ayurvedic_note: string;
};

export type RelatedSymptom = {
  name: string;
  count: number;
};

export type SymptomAnalysisResponse = {
  assessment_id: string | null;
  sex: string;
  age: number;
  selected_symptoms: string[];
  resolved_aliases: string[][];
  unknown_symptoms: string[];
  red_flag: RedFlagAlert | null;
  diseases: DiseaseMatch[];
  related_symptoms: RelatedSymptom[];
  clinical_context: ClinicalContextSnapshot;
  source: string;
};

export type DiseaseFull = {
  id: number;
  name: string;
  initial: string;
  parts: string[];
  departments: string[];
  sex_scope: string;
  age_scope: string;
  urgency: string;
  intro: string;
  cause: string;
  symptom_summary: string;
  diagnose: string;
  cure: string;
  prevent: string;
  complication: string;
  ayurvedic_note: string;
  symptom_list: string[];
};

export type ExplainNode = {
  id: string;
  label: string;
  group: "symptom" | "disease";
  is_target: boolean;
  is_matched: boolean;
};

export type ExplainEdge = {
  source: string;
  target: string;
  weight: number;
};

export type ExplainGraph = {
  nodes: ExplainNode[];
  edges: ExplainEdge[];
};

export type DiseaseContextPayload = {
  disease: DiseaseFull;
  explain: ExplainGraph;
  symptoms: SymptomSummary[];
};

export type AyurvedicFacetCount = {
  label: string;
  count: number;
};

export type AyurvedicUpcharCard = {
  guide_id: string;
  title: string;
  sanskrit_name: string;
  dosha_focus: string;
  category: string;
  target_themes: string[];
  summary: string;
  upchar_steps: string[];
  ahara_diet: string[];
  vihara_lifestyle: string[];
  caution_flags: string[];
  prompt_suggestion: string;
  source_type?: string;
  safety_tier?: string;
  source_name?: string;
  classical_reference?: string;
};

export type AyurvedicUpcharListResponse = {
  clinical_context: ClinicalContextSnapshot;
  items: AyurvedicUpcharCard[];
  total_count?: number;
  limit?: number;
  offset?: number;
  has_more?: boolean;
  categories?: AyurvedicFacetCount[];
  source_types?: AyurvedicFacetCount[];
};

export type SymptomPrivacyConsentState = {
  active: boolean;
  notice_version: string;
  scope: string[];
};

export type BodyHotspot = {
  part: string;
  parts: string[];
  x: number;
  y: number;
  w: number;
  h: number;
};

export const BODY_VIEWS: Record<
  "male" | "female",
  {
    front: { src: string; width: number; height: number; zones: BodyHotspot[] };
    back: { src: string; width: number; height: number; zones: BodyHotspot[] };
  }
> = {
  male: {
    front: {
      src: "/assets/body/man_zm.webp",
      width: 250,
      height: 300,
      zones: [
        {
          part: "Head",
          parts: ["Head", "Eyes", "Nose", "Mouth", "Teeth", "Ears", "Brow & Sinus"],
          x: 38.4,
          y: 1.67,
          w: 26.8,
          h: 13.33,
        },
        { part: "Chest", parts: ["Chest"], x: 35.6, y: 17.67, w: 35.2, h: 13.33 },
        { part: "Abdomen", parts: ["Abdomen"], x: 35.6, y: 31, w: 37.2, h: 10 },
        { part: "Upper Limb", parts: ["Upper Limb"], x: 0, y: 18.33, w: 34, h: 30.33 },
        { part: "Lower Limb", parts: ["Lower Limb"], x: 6, y: 51.67, w: 74, h: 48.33 },
        {
          part: "Male Pelvis",
          parts: ["Male Pelvis", "Pelvis"],
          x: 35.6,
          y: 41,
          w: 44.4,
          h: 8,
        },
      ],
    },
    back: {
      src: "/assets/body/man_bm.webp",
      width: 200,
      height: 300,
      zones: [
        { part: "Neck", parts: ["Neck"], x: 28, y: 8, w: 33, h: 5.33 },
        { part: "Back", parts: ["Back"], x: 46.5, y: 13.67, w: 46, h: 8 },
        { part: "Lower Back", parts: ["Lower Back"], x: 45, y: 32.33, w: 46, h: 4 },
        { part: "Pelvis", parts: ["Pelvis", "Male Pelvis"], x: 14, y: 36.33, w: 51.5, h: 4.33 },
        { part: "Hip", parts: ["Hip"], x: 42.5, y: 40.33, w: 42.5, h: 6.67 },
      ],
    },
  },
  female: {
    front: {
      src: "/assets/body/woman_zm.webp",
      width: 250,
      height: 310,
      zones: [
        {
          part: "Head",
          parts: ["Head", "Eyes", "Nose", "Mouth", "Teeth", "Ears", "Brow & Sinus"],
          x: 38.4,
          y: 1.61,
          w: 26.8,
          h: 12.9,
        },
        { part: "Chest", parts: ["Chest"], x: 35.6, y: 17.1, w: 35.2, h: 12.9 },
        { part: "Abdomen", parts: ["Abdomen"], x: 35.6, y: 30, w: 37.2, h: 9.68 },
        { part: "Upper Limb", parts: ["Upper Limb"], x: 0, y: 17.74, w: 34, h: 29.35 },
        { part: "Lower Limb", parts: ["Lower Limb"], x: 6, y: 50.97, w: 74, h: 47.74 },
        {
          part: "Female Pelvis",
          parts: ["Female Pelvis", "Pelvis"],
          x: 35.6,
          y: 39.68,
          w: 44.4,
          h: 7.74,
        },
      ],
    },
    back: {
      src: "/assets/body/woman_bm.webp",
      width: 200,
      height: 310,
      zones: [
        { part: "Neck", parts: ["Neck"], x: 28, y: 9.03, w: 33, h: 5.16 },
        { part: "Back", parts: ["Back"], x: 42.5, y: 14.52, w: 50, h: 7.1 },
        { part: "Lower Back", parts: ["Lower Back"], x: 44, y: 31.61, w: 47, h: 4.84 },
        {
          part: "Pelvis",
          parts: ["Pelvis", "Female Pelvis"],
          x: 14,
          y: 36.45,
          w: 53,
          h: 4.19,
        },
        { part: "Hip", parts: ["Hip"], x: 40, y: 40.65, w: 45, h: 6.77 },
      ],
    },
  },
};

export const HEAD_SUB_ZONES = ["Eyes", "Nose", "Mouth", "Teeth", "Ears", "Brow & Sinus"] as const;
