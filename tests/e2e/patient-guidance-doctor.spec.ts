import { expect, test } from "@playwright/test";

import { registerPatient } from "./support/patient-account";

test("integrates Doctor symptom disease prediction and Ayurvedic Upchar under Home Guidance", async ({
  page,
}) => {
  test.slow();
  await registerPatient(page, "Doctor Guidance Patient");

  // 1. Sidebar exposes both sections directly under Home guidance
  const nav = page.getByRole("navigation", { name: "Patient navigation" });
  await expect(nav.getByRole("link", { name: "Home guidance" })).toBeVisible();
  const diseaseLink = nav.getByRole("link", { name: /Disease prediction/i });
  const ayurvedicLink = nav.getByRole("link", { name: /Ayurvedic upchar/i });
  await expect(diseaseLink).toBeVisible();
  await expect(ayurvedicLink).toBeVisible();

  // 2. Navigate to Section 1: Disease prediction by symptoms (/guidance/disease-prediction)
  await diseaseLink.click();
  await expect(page).toHaveURL(/\/guidance\/disease-prediction$/);
  await expect(page.getByRole("heading", { name: "Disease prediction by symptoms" })).toBeVisible();
  await expect(page.getByRole("img", { name: /anatomical body map/i })).toBeVisible();

  // Pick a body zone ("Chest") to load anatomical symptoms, verify A-Z / in-region filter works cleanly
  await page.getByRole("button", { name: "Inspect Chest symptoms" }).click();
  await expect(page.getByRole("heading", { name: "Chest symptoms" })).toBeVisible();
  await page.getByLabel("Filter symptoms in Chest").fill("cough");
  await expect(page.getByRole("button", { name: /Cough/i }).first()).toBeVisible();
  await page.getByLabel("Filter symptoms in Chest").fill("");

  const searchInput = page.getByLabel("Search symptoms");
  await searchInput.fill("bukhar");
  await page.getByRole("button", { name: /Fever/i }).first().click();

  await searchInput.fill("pain behind eyes");
  await page
    .getByRole("button", { name: /Pain behind eyes/i })
    .first()
    .click();

  await searchInput.fill("headache");
  await page
    .getByRole("button", { name: /Headache/i })
    .first()
    .click();
  await searchInput.fill("");

  await page.getByRole("button", { name: /Analyze Symptoms & Rank Conditions/i }).click();

  await expect(page.getByRole("heading", { name: /Top matching conditions/i })).toBeVisible();
  await expect(page.getByText("Dengue-Pattern Viral Febrile Illness").first()).toBeVisible();

  // 3. Open Disease Encyclopedia & Bipartite Reasoning Graph Modal
  await page
    .getByRole("button", { name: /Inspect Reasoning & Encyclopedia/i })
    .first()
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("img", { name: /bipartite reasoning graph/i })).toBeVisible();
  await page.getByRole("button", { name: "Close condition details" }).click();
  await expect(dialog).toHaveCount(0);

  // Save Check to Health History
  await page.getByRole("button", { name: "Save Check to Health History" }).click();
  await expect(page.getByRole("link", { name: /Saved to Medical History/i })).toBeVisible();

  // 4. Verify emergency red-flag escalation when Chest pain is selected
  await searchInput.fill("chest pain");
  await page
    .getByRole("button", { name: /Chest pain/i })
    .first()
    .click();
  await searchInput.fill("");
  await page.getByRole("button", { name: /Analyze Symptoms & Rank Conditions/i }).click();
  await expect(page.getByRole("link", { name: "Open Urgent Help" })).toBeVisible();

  // 5. Switch to Section 2: Ayurvedic Upchar (/guidance/ayurvedic)
  await ayurvedicLink.click();
  await expect(page).toHaveURL(/\/guidance\/ayurvedic$/);
  await expect(page.getByRole("heading", { name: "Ayurvedic Upchar & Home Care" })).toBeVisible();
  await expect(page.getByText(/Seasonal Cold, Nasal Congestion & Sore Throat/i)).toBeVisible();

  await page
    .getByRole("button", { name: /Ask Gemini with safety grounding/i })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: /Choose whether to use Google Gemini/i }),
  ).toBeVisible();
});
