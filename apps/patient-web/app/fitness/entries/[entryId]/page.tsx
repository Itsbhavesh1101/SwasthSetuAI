import type { Metadata } from "next";

import { FitnessEntryDetail } from "../../../../components/fitness/entry-detail";

export const metadata: Metadata = { title: "Entry Details · Fitness Tracker" };

export default async function FitnessEntryDetailPage({
  params,
}: {
  params: Promise<{ entryId: string }>;
}) {
  const { entryId } = await params;
  return <FitnessEntryDetail entryId={entryId} />;
}
