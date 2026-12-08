import type { Metadata } from "next";

import { AyurvedicUpcharWorkspace } from "../../../components/guidance/ayurvedic-upchar-panel";
import { PageHeader } from "../../../components/ui-primitives";

export const metadata: Metadata = {
  title: "Ayurvedic Upchar & Home Care",
};

export default async function AyurvedicUpcharPage({
  searchParams,
}: Readonly<{
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}>) {
  const resolved = searchParams ? await searchParams : {};
  const rawTheme =
    typeof resolved.theme === "string"
      ? resolved.theme
      : typeof resolved.q === "string"
        ? resolved.q
        : "";
  const initialTheme = rawTheme.slice(0, 120);

  return (
    <div className="page-stack">
      <PageHeader
        description="Classical Ayurvedic home-care rituals automatically checked against your recorded allergies, conditions, and pregnancy status, plus grounded Gemini Q&A."
        eyebrow="Home guidance · Section 2"
        title="Ayurvedic Upchar & Home Care"
      />
      <AyurvedicUpcharWorkspace initialTheme={initialTheme} showLibraryByDefault />
    </div>
  );
}
