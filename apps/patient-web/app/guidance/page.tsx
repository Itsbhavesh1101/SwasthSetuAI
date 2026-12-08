import type { Metadata } from "next";

import { AyurvedicUpcharWorkspace } from "../../components/guidance/ayurvedic-upchar-panel";
import { PageHeader } from "../../components/ui-primitives";

export const metadata: Metadata = {
  title: "Home guidance: Disease Prediction & Ayurvedic Upchar",
};

export default function GuidancePage() {
  return (
    <div className="page-stack">
      <PageHeader
        description="Check symptoms using the body map and search, or explore personalized Ayurvedic Upchar and grounded wellness guidance."
        eyebrow="SwasthyaSetu · Home guidance"
        title="Home guidance: Symptom Care & Ayurvedic Upchar"
      />
      <AyurvedicUpcharWorkspace showLibraryByDefault={false} />
    </div>
  );
}
