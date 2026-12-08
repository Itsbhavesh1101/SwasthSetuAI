import type { Metadata } from "next";

import { SymptomPredictor } from "../../../components/guidance/symptom-predictor";
import { PageHeader } from "../../../components/ui-primitives";

export const metadata: Metadata = {
  title: "Disease prediction by symptoms",
};

export default async function DiseasePredictionPage({
  searchParams,
}: Readonly<{
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}>) {
  const resolved = searchParams ? await searchParams : {};
  const initialQuery = typeof resolved.q === "string" ? resolved.q.slice(0, 120) : "";
  const initialSymptom = typeof resolved.symptom === "string" ? resolved.symptom.slice(0, 120) : "";

  return (
    <div className="page-stack">
      <PageHeader
        description="Tap where it hurts on the body map or search symptoms in English, Hindi, or Hinglish to see how your symptoms match each condition and get urgent guidance."
        eyebrow="Home guidance · Section 1"
        title="Disease prediction by symptoms"
      />
      <SymptomPredictor initialQuery={initialQuery} initialSymptom={initialSymptom} />
    </div>
  );
}
