import type { Metadata } from "next";

import { FitnessLogbook } from "../../components/fitness/fitness-logbook";

export const metadata: Metadata = { title: "Fitness Tracker" };

export default function FitnessPage() {
  return <FitnessLogbook />;
}
