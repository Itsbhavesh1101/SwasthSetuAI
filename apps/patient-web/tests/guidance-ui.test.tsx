import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

import GuidancePage from "../app/guidance/page";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("discloses external processing, previews the question, and renders cited safety copy", async () => {
  const user = userEvent.setup();
  let consentStep = 0;
  const fetchSpy = vi.fn().mockImplementation(async (input) => {
    const url = typeof input === "string" ? input : input.toString();
    if (url.includes("/api/patient/symptom-checker/ayurvedic-upchar")) {
      return Response.json({
        clinical_context: {
          allergies: ["Sesame"],
          conditions: ["Diabetes"],
          medications: [],
          pregnancy_status: null,
        },
        total_count: 659,
        items: [],
      });
    }
    consentStep += 1;
    if (consentStep === 1) {
      return Response.json({
        state: "AUTHENTICATED",
        active: false,
        noticeVersion: "external-ai-v1",
        scope: ["ayurvedic_guidance"],
      });
    }
    if (consentStep === 2) {
      return Response.json({ state: "AUTHENTICATED", active: true });
    }
    if (consentStep === 3) {
      return Response.json({
        outcome: "ANSWERED",
        answer: "Gentle hydration habits may support general wellbeing.",
        citations: [{ title: "WHO", url: "https://who.int/advice" }],
        retrievedAt: "2026-11-03T12:00:00Z",
      });
    }
    return Response.json({ state: "AUTHENTICATED", active: false });
  });
  vi.stubGlobal("fetch", fetchSpy);
  render(<GuidancePage />);

  expect(await screen.findByText(/exact question you type will be sent/i)).toBeVisible();
  expect(screen.getByText(/name, email, history, and documents are not sent/i)).toBeVisible();
  expect(await screen.findByText(/Allergies noted: Sesame/i)).toBeVisible();
  expect(screen.getByText(/Conditions: Diabetes/i)).toBeVisible();
  expect(screen.getByRole("link", { name: /Open Ayurvedic Upchar/i })).toHaveAttribute(
    "href",
    "/guidance/ayurvedic",
  );
  expect(screen.queryByText(/Integrated Doctor Tool/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/bipartite symptom-disease reasoning graphs/i)).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "I agree and continue" }));

  const question = "How can I support hydration?";
  await user.type(await screen.findByLabelText("Your question"), question);
  expect(screen.getAllByText(question)).toHaveLength(2);
  await user.click(screen.getByRole("button", { name: "Get grounded information" }));

  expect(await screen.findByText(/gentle hydration habits/i)).toBeVisible();
  expect(screen.getByText(/not a diagnosis or prescription/i)).toBeVisible();
  expect(screen.getByRole("link", { name: "WHO" })).toHaveAttribute(
    "href",
    "https://who.int/advice",
  );
  expect(screen.getByText(/can interact with health conditions or medicines/i)).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Withdraw permission" }));
  expect(await screen.findByRole("button", { name: "I agree and continue" })).toBeVisible();
  await waitFor(() => expect(consentStep).toBe(4));
});

it("never displays model text for a rejected result", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/patient/symptom-checker/ayurvedic-upchar")) {
        return Response.json({
          clinical_context: {
            allergies: [],
            conditions: [],
            medications: [],
            pregnancy_status: null,
          },
          total_count: 12,
          items: [],
        });
      }
      if (url.includes("/api/guidance/consent")) {
        return Response.json({
          state: "AUTHENTICATED",
          active: true,
          noticeVersion: "external-ai-v1",
          scope: ["ayurvedic_guidance"],
        });
      }
      return Response.json({ outcome: "REJECTED", citations: [] });
    }),
  );
  const user = userEvent.setup();
  render(<GuidancePage />);
  await user.type(await screen.findByLabelText("Your question"), "A general wellness question");
  await user.click(screen.getByRole("button", { name: "Get grounded information" }));
  expect(await screen.findByText(/no remedy or model text has been displayed/i)).toBeVisible();
  expect(screen.queryByText(/raw model output/i)).toBeNull();
});

it("fills starter question chips, copies formatted notes, and triggers printable output", async () => {
  const user = userEvent.setup();
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
  const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/patient/symptom-checker/ayurvedic-upchar")) {
        return Response.json({
          clinical_context: {
            allergies: [],
            conditions: [],
            medications: [],
            pregnancy_status: null,
          },
          total_count: 659,
          items: [],
        });
      }
      if (url.includes("/api/guidance/consent")) {
        return Response.json({
          state: "AUTHENTICATED",
          active: true,
          noticeVersion: "external-ai-v1",
          scope: ["ayurvedic_guidance"],
        });
      }
      return Response.json({
        outcome: "ANSWERED",
        answer: "Sipping warm herbal decoctions or plain lukewarm water can soothe a dry throat.",
        citations: [{ title: "AYUSH Guidelines", url: "https://ayush.gov.in/dry-cough" }],
        retrievedAt: "2026-11-30T09:00:00Z",
      });
    }),
  );

  render(<GuidancePage />);

  const coughChip = await screen.findByRole("button", { name: "Soothing tea for dry cough" });
  expect(screen.getByRole("button", { name: "Foods to avoid during acidity" })).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Warm water vs steam for sinus pressure" }),
  ).toBeVisible();
  expect(screen.getByRole("button", { name: "Gentle bloating relief after meals" })).toBeVisible();

  await user.click(coughChip);
  expect(coughChip).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByLabelText("Your question")).toHaveValue("Soothing tea for dry cough");

  await user.click(screen.getByRole("button", { name: "Get grounded information" }));

  expect(await screen.findByText(/soothe a dry throat/i)).toBeVisible();

  await user.click(screen.getByRole("button", { name: "Copy answer" }));
  expect(writeText).toHaveBeenCalledTimes(1);
  const copiedText = writeText.mock.calls[0]?.[0] as string;
  expect(copiedText).toContain("SwasthyaSetu · Grounded Wellness Note");
  expect(copiedText).toContain("Question: Soothing tea for dry cough");
  expect(copiedText).toContain("Sipping warm herbal decoctions");
  expect(copiedText).toContain("AYUSH Guidelines: https://ayush.gov.in/dry-cough");
  expect(copiedText).toContain("not a diagnosis or prescription");
  expect(await screen.findByRole("button", { name: "Copied note" })).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent(/copied for sharing/i);

  await user.click(screen.getByRole("button", { name: "Print / Save PDF" }));
  expect(printSpy).toHaveBeenCalledTimes(1);

  await user.click(screen.getByRole("button", { name: "Foods to avoid during acidity" }));
  expect(screen.getByLabelText("Your question")).toHaveValue("Foods to avoid during acidity");
  expect(screen.queryByRole("button", { name: "Print / Save PDF" })).toBeNull();
});

it("offers unified quick search on Overview linking into Disease Prediction and Ayurvedic Upchar", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/patient/symptom-checker/symptoms")) {
        return Response.json([
          {
            id: 21,
            name: "Heartburn",
            initial: "H",
            parts: ["Stomach & Abdomen"],
            departments: ["Gastroenterology"],
            aliases: ["Acidity"],
            intro: "Burning behind breastbone.",
            cause: "Acid reflux",
            examine: "History",
          },
        ]);
      }
      if (
        url.includes("/api/patient/symptom-checker/ayurvedic-upchar") &&
        url.includes("q=acidity")
      ) {
        return Response.json({
          clinical_context: {
            allergies: [],
            conditions: [],
            medications: [],
            pregnancy_status: null,
          },
          total_count: 1,
          limit: 4,
          offset: 0,
          has_more: false,
          categories: [],
          source_types: [],
          items: [
            {
              guide_id: "amlapitta-acidity-reflux",
              title: "Acidity, Heartburn & Gastric Heat",
              sanskrit_name: "Amlapitta Upchar",
              dosha_focus: "Pitta-cooling",
              category: "Digestive Health",
              target_themes: ["acidity"],
              summary: "Cooling Pitta soothing herbs.",
              upchar_steps: ["Sip coriander water."],
              ahara_diet: ["Lauki"],
              vihara_lifestyle: ["Rest upright"],
              caution_flags: [],
              prompt_suggestion: "Ask about acidity",
            },
          ],
        });
      }
      if (url.includes("/api/patient/symptom-checker/ayurvedic-upchar")) {
        return Response.json({
          clinical_context: {
            allergies: [],
            conditions: [],
            medications: [],
            pregnancy_status: null,
          },
          total_count: 672,
          items: [],
        });
      }
      return Response.json({
        state: "AUTHENTICATED",
        active: false,
        noticeVersion: "external-ai-v1",
        scope: ["ayurvedic_guidance"],
      });
    }),
  );

  const user = userEvent.setup();
  render(<GuidancePage />);

  const quickInput = await screen.findByLabelText("Describe what's bothering you");
  await user.type(quickInput, "acidity");
  await user.click(screen.getByRole("button", { name: "Find guidance" }));

  const symptomLink = await screen.findByRole("link", { name: /Heartburn.*Stomach & Abdomen/i });
  expect(symptomLink).toHaveAttribute("href", "/guidance/disease-prediction?symptom=Heartburn");
  const upcharLink = await screen.findByRole("link", {
    name: /Acidity, Heartburn & Gastric Heat/i,
  });
  expect(upcharLink).toHaveAttribute(
    "href",
    "/guidance/ayurvedic?theme=Acidity%2C%20Heartburn%20%26%20Gastric%20Heat",
  );
  expect(screen.getByRole("link", { name: /Check in predictor/i })).toHaveAttribute(
    "href",
    "/guidance/disease-prediction?q=acidity",
  );
  expect(screen.getByRole("link", { name: /See all remedies/i })).toHaveAttribute(
    "href",
    "/guidance/ayurvedic?theme=acidity",
  );
});
