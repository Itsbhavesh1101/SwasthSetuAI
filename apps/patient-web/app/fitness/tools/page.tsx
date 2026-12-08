import type { Metadata } from "next";

import { FitnessToolsView } from "../../../components/fitness/fitness-tools";

export const metadata: Metadata = { title: "Targets & Caffeine · Fitness Tracker" };

export default function FitnessToolsPage() {
  return <FitnessToolsView />;
}
