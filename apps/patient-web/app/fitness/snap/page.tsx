import type { Metadata } from "next";

import { SnapToTrack } from "../../../components/fitness/snap-to-track";

export const metadata: Metadata = { title: "Snap-to-Track · Fitness Tracker" };

export default function FitnessSnapPage() {
  return <SnapToTrack />;
}
