import type { Metadata } from "next";

import { MealPlannerView } from "../../../components/fitness/meal-planner";

export const metadata: Metadata = { title: "Meal Plans & Groceries · Fitness Tracker" };

export default function FitnessMealPlansPage() {
  return <MealPlannerView />;
}
