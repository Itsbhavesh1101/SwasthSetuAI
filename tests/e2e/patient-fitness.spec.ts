import { expect, test } from "@playwright/test";

import { registerPatient } from "./support/patient-account";

test("integrates Fitness Tracker end-to-end across sidebar, dashboard, logbook, snap, meal plans, tools, and timeline", async ({
  page,
}) => {
  test.slow();
  await registerPatient(page, "Fitness Integration Patient");

  // 1. Sidebar & Dashboard expose Fitness Tracker as an integrated module of SwasthyaSetu
  const nav = page.getByRole("navigation", { name: "Patient navigation" });
  await expect(nav.getByRole("link", { name: "Fitness Tracker" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /today's energy, meals & wellness/i }),
  ).toBeVisible();

  // 2. Navigate via sidebar Fitness Tracker button to /fitness
  await nav.getByRole("link", { name: "Fitness Tracker" }).click();
  await expect(page).toHaveURL(/\/fitness$/);
  await expect(page.getByRole("heading", { name: "Fitness & Nutrition Logbook" })).toBeVisible();

  // 3. Log 500 ml hydration via WaterSheet
  await page.getByRole("button", { name: /Hydration tracker/i }).click();
  await expect(page.getByRole("dialog", { name: /Pour water/i })).toBeVisible();
  await page.getByRole("button", { name: /Bottle/i }).click();
  await expect(page.getByRole("button", { name: /Hydration tracker/i })).toContainText("500");

  // 4. Open Log entry modal, auto-estimate a meal, and save
  await page.getByRole("button", { name: "Log entry" }).click();
  await page.getByLabel("Meal or dish name").fill("Vegetable poha");
  await page.getByRole("button", { name: "Estimate" }).click();
  await page.getByRole("button", { name: "Save entry" }).click();
  await expect(page.getByText("Vegetable poha")).toBeVisible();

  // 5. Snap-to-Track (/fitness/snap): analyze quick preset offline & save to logbook
  await page.goto("/fitness/snap");
  await expect(page.getByRole("heading", { name: "Scan & Analyze Meal" })).toBeVisible();
  await page.getByRole("button", { name: "Steamed idli with sambar and chai" }).click();
  await page.getByRole("button", { name: "Estimate nutrition" }).click();
  await page.getByRole("button", { name: "Save meal to Logbook" }).click();
  await expect(page).toHaveURL(/\/fitness$/);

  // 6. Meal Planner & Groceries (/fitness/meal-plans)
  await page.goto("/fitness/meal-plans");
  await expect(page.getByRole("heading", { name: "Meal Plans & Grocery List" })).toBeVisible();
  await page.getByRole("button", { name: "Create meal plan" }).click();
  await expect(page.getByRole("button", { name: /^Day 1$/ })).toBeVisible();
  await page.getByRole("button", { name: /Grocery List/i }).click();

  // 7. Targets & Caffeine Calculator (/fitness/tools)
  await page.goto("/fitness/tools");
  await expect(
    page.getByRole("heading", { name: "Metabolic Targets & Caffeine Calculator" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Cold Brew/i }).click();
  await expect(page.getByLabel("mg per serving")).toHaveValue("185");

  // 8. SwasthyaSetu Profile, Timeline, and Dashboard cross-links
  await page.goto("/profile");
  await expect(page.getByText(/SwasthyaSetu Fitness & Metabolic Baseline/i)).toBeVisible();

  await page.goto("/timeline");
  await page.getByRole("button", { name: /Include Fitness & Wellness logs/i }).click();
  await expect(page.getByText("Vegetable poha")).toBeVisible();

  await page.goto("/dashboard");
  await expect(page.getByText(/kcal today/i)).toBeVisible();
  await expect(page.getByText(/500\s*\/\s*2000 ml/)).toBeVisible();
});
