import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";

import DashboardPage from "../app/dashboard/page";
import FitnessPage from "../app/fitness/page";
import FitnessToolsPage from "../app/fitness/tools/page";
import {
  buildCaffeineClearanceCurve,
  calculateCaffeineIntake,
  compareCaffeineReference,
} from "../lib/fitness/caffeine";
import type { FitnessDayOverview } from "../lib/fitness/contracts";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  usePathname: () => "/fitness",
}));

function buildSampleOverview(overrides: Partial<FitnessDayOverview> = {}): FitnessDayOverview {
  return {
    local_date: "2026-11-29",
    today: "2026-11-29",
    profile: {
      goal_choice: "maintain_health",
      diet_preference: "balanced",
      intensity_choice: "balanced",
      target_weight_kg: 62,
      activity_multiplier: 1.55,
      water_goal_ml: 2000,
      step_goal: 10000,
      glucose_unit: "mg/dL",
      measurement_system: "metric",
      caffeine_sensitivity: "normal",
      bedtime_hour: 23,
      custom_calorie_goal: null,
    },
    metabolic: {
      weight_kg: 65,
      height_cm: 170,
      age_years: 30,
      administrative_sex: "male",
      pregnancy_status: null,
      bmi: 22.5,
      bmr: 1568,
      tdee: 2430,
      activity_multiplier: 1.55,
      goals: {
        calories: 2000,
        protein: 125,
        carbs: 225,
        fat: 67,
        fiber: 28,
      },
      caffeine_limit: {
        limit_mg: 195,
        general_max_mg: 400,
        cutoff_hour: 17,
        bedtime_hour: 23,
        has_caution_context: false,
        caution_conditions: [],
        reasons: ["EFSA 3 mg/kg body-weight rule"],
      },
    },
    totals: {
      calories: 650,
      protein_grams: 28,
      carbs_grams: 80,
      fat_grams: 20,
      fiber_grams: 12,
    },
    wellness: {
      sleep_hours: 7.5,
      sleep_quality: 4,
      stress_level: 2,
      steps: 4200,
      step_goal: 10000,
      water_ml: 1250,
      water_goal_ml: 2000,
      exercise_minutes: 30,
      caffeine_mg: 95,
    },
    entries: [
      {
        entry_id: "entry-1",
        patient_id: "patient-1",
        local_date: "2026-11-29",
        measured_at: "2026-11-29T08:00:00Z",
        entry_type: "food",
        title: "Poha & Masala Chai",
        meal_type: "breakfast",
        notes: null,
        photo_id: null,
        calories: 650,
        protein_grams: 28,
        carbs_grams: 80,
        fat_grams: 20,
        fiber_grams: 12,
        exercise_type: null,
        exercise_duration_minutes: null,
        water_ml: null,
        sleep_hours: null,
        sleep_quality: null,
        stress_level: null,
        steps: null,
        glucose_value: null,
        glucose_reading_type: null,
        insulin_units: null,
        insulin_type: null,
        medication_name: null,
        medication_dosage: null,
        weight_kg: null,
        bp_systolic: null,
        bp_diastolic: null,
        a1c_value: null,
        metadata: {},
        created_at: "2026-11-29T08:00:00Z",
      },
    ],
    logged_dates: ["2026-11-29"],
    clinical_context: {
      allergies: ["Peanuts"],
      conditions: [],
      medications: [],
    },
    ai_consent_active: false,
    ai_configured: false,
    notice_version: "external-ai-v1",
    scope: ["fitness_ai"],
    ...overrides,
  };
}

beforeEach(() => {
  vi.unstubAllGlobals();
  push.mockReset();
});

it("computes caffeine intake with integer hundredths accuracy and 5h half-life clearance", () => {
  expect(
    calculateCaffeineIntake({
      mgPerServing: "95",
      servings: "1.5",
      otherOccasionMg: "22.5",
      otherTodayMg: "45",
    }),
  ).toEqual({
    status: "ready",
    occasionMg: 165,
    todayMg: 210,
  });

  expect(
    calculateCaffeineIntake({
      mgPerServing: "",
      servings: "1",
      otherOccasionMg: "",
      otherTodayMg: "",
    }),
  ).toEqual({ status: "empty" });

  expect(
    calculateCaffeineIntake({
      mgPerServing: "abc",
      servings: "1",
      otherOccasionMg: "",
      otherTodayMg: "",
    }),
  ).toEqual({ status: "invalid", fields: ["mgPerServing"] });

  expect(compareCaffeineReference(195, 200)).toBe("below");
  expect(compareCaffeineReference(200, 200)).toBe("at");
  expect(compareCaffeineReference(250, 200)).toBe("above");

  const curve = buildCaffeineClearanceCurve(200, 8, 5);
  expect(curve[0]).toEqual({ hour: 8, label: "08:00", remainingMg: 200 });
  expect(curve.at(-1)?.remainingMg).toBeLessThan(200);
});

it("renders the Fitness Tracker logbook with calories and clinical context", async () => {
  const sample = buildSampleOverview();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(sample)));
  render(<FitnessPage />);

  expect(await screen.findByRole("heading", { name: "Fitness & Nutrition Logbook" })).toBeVisible();
  expect(screen.getByText("650")).toBeVisible();
  expect(screen.getByText(/\/ 2,000 kcal/)).toBeVisible();
  expect(screen.getByText(/Peanuts/)).toBeVisible();
  expect(screen.getByText("Poha & Masala Chai")).toBeVisible();
});

it("shows the sign-in guard on 401 for Fitness Tracker", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json({ state: "ANONYMOUS" }, { status: 401 })),
  );
  render(<FitnessPage />);
  expect(await screen.findByText(/Sign in to track your fitness and nutrition/i)).toBeVisible();
});

it("renders Targets & Caffeine tools and populates drink preset caffeine values", async () => {
  const user = userEvent.setup();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(buildSampleOverview())));
  render(<FitnessToolsPage />);

  expect(
    await screen.findByRole("heading", { name: "Metabolic Targets & Caffeine Calculator" }),
  ).toBeVisible();
  expect(screen.getByText("1568 kcal")).toBeVisible();
  expect(screen.getByText("2430 kcal")).toBeVisible();

  await user.click(screen.getByRole("button", { name: /Cold Brew/i }));
  expect(screen.getByDisplayValue("185")).toBeVisible();
});

it("shows live Fitness Tracker snapshot on the SwasthyaSetu patient dashboard", async () => {
  const sample = buildSampleOverview();
  vi.stubGlobal(
    "fetch",
    vi.fn((input: string | URL | Request) => {
      const url =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes("/api/account/me")) {
        return Promise.resolve(
          Response.json({
            state: "AUTHENTICATED",
            displayName: "Asha",
            patientId: "patient-1",
            profileComplete: true,
          }),
        );
      }
      if (url.includes("/api/patient/fitness/overview")) {
        return Promise.resolve(Response.json(sample));
      }
      return Promise.resolve(Response.json({ state: "AUTHENTICATED", items: [] }));
    }),
  );

  render(<DashboardPage />);
  expect(await screen.findByText("650 kcal today")).toBeVisible();
  expect(screen.getByRole("link", { name: /^Open Fitness Tracker$/i })).toHaveAttribute(
    "href",
    "/fitness",
  );
});
