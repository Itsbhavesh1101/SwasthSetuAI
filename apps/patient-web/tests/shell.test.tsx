import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DashboardOverview } from "../components/dashboard-overview";
import { HistoryList } from "../components/history-list";
import { PatientShell } from "../components/patient-shell";

let pathname = "/dashboard";
const pushSpy = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push: pushSpy }),
}));

describe("patient shell", () => {
  beforeEach(() => {
    pathname = "/dashboard";
    pushSpy.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("provides landmarks, navigation, skip target, and persistent urgent help", async () => {
    render(
      <PatientShell>
        <h1>Test page</h1>
      </PatientShell>,
    );
    await act(async () => {});

    expect(screen.getByRole("banner")).toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: "Patient workspace" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Patient navigation" })).toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveAttribute("id", "main-content");
    expect(screen.getByRole("contentinfo")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Skip to main content" })).toHaveAttribute(
      "href",
      "#main-content",
    );
    expect(screen.getByRole("link", { name: "Urgent help" })).toHaveAttribute(
      "href",
      "/urgent-help",
    );
    expect(screen.getByText("Private health space")).toBeVisible();
  });

  it("exposes only the working patient product in primary navigation", async () => {
    render(
      <PatientShell>
        <h1>Test page</h1>
      </PatientShell>,
    );
    await act(async () => {});

    const navigation = screen.getByRole("navigation", { name: "Patient navigation" });
    expect(navigation).toHaveTextContent("Dashboard");
    expect(navigation).toHaveTextContent("Profile");
    expect(navigation).toHaveTextContent("Fitness Tracker");
    expect(navigation).toHaveTextContent("History");
    expect(navigation).toHaveTextContent("Timeline");
    expect(navigation).toHaveTextContent("Documents");
    expect(navigation).toHaveTextContent("Health journey");
    expect(navigation).toHaveTextContent("Home guidance");
    expect(screen.getByRole("link", { name: /Disease prediction/i })).toHaveAttribute(
      "href",
      "/guidance/disease-prediction",
    );
    expect(screen.getByRole("link", { name: /Ayurvedic upchar/i })).toHaveAttribute(
      "href",
      "/guidance/ayurvedic",
    );
    expect(navigation).toHaveTextContent("Daily Care");
    expect(navigation).toHaveTextContent("Medical Records");
    expect(navigation).toHaveTextContent("Account");
    const navText = navigation.textContent ?? "";
    expect(navText.indexOf("Medical Records")).toBeLessThan(navText.indexOf("Daily Care"));
    expect(navText.indexOf("Daily Care")).toBeLessThan(navText.indexOf("Account"));
    expect(screen.queryByRole("link", { name: /^Home$/i })).not.toBeInTheDocument();
    expect(navigation).not.toHaveTextContent("Sign in");
    expect(navigation).not.toHaveTextContent("Results");
    expect(navigation).not.toHaveTextContent("MannSetu");
  });

  it.each(["/", "/login", "/register"])(
    "keeps the patient product menu off the authentication route %s",
    (route) => {
      pathname = route;
      render(
        <PatientShell>
          <h1>Authentication</h1>
        </PatientShell>,
      );

      expect(
        screen.queryByRole("navigation", { name: "Patient navigation" }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("complementary", { name: "Patient workspace" }),
      ).not.toBeInTheDocument();
      expect(screen.getByRole("main")).toHaveClass("auth-main");
      expect(screen.getByRole("link", { name: "SwasthyaSetu patient home" })).toHaveAttribute(
        "href",
        "/",
      );
    },
  );

  it("ignores synthetic keydown events without a key string (e.g. browser autofill)", async () => {
    render(
      <PatientShell>
        <h1>Test page</h1>
      </PatientShell>,
    );
    await act(async () => {});

    expect(() => {
      window.dispatchEvent(new Event("keydown"));
    }).not.toThrow();
  });

  it("shares a single account fetch across pages and avoids One moment flashes when switching tabs", async () => {
    let meFetches = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (input) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url === "/api/account/me") {
          meFetches += 1;
          return Response.json({
            state: "AUTHENTICATED",
            displayName: "Asha Rao",
            profileComplete: true,
          });
        }
        if (url === "/api/patient/history") {
          return Response.json({
            state: "AUTHENTICATED",
            items: [
              {
                factId: "f1",
                factType: "PROBLEM",
                label: "Seasonal rhinitis",
                verificationState: "PATIENT_CONFIRMED",
                recordedAt: "2026-11-29T10:00:00Z",
              },
            ],
          });
        }
        if (url === "/api/patient/documents") {
          return Response.json({ state: "AUTHENTICATED", items: [] });
        }
        return Response.json({ state: "AUTHENTICATED", items: [] });
      }),
    );

    const view = render(
      <PatientShell>
        <DashboardOverview />
      </PatientShell>,
    );

    expect(
      await screen.findByRole("heading", { name: /Welcome back, Asha Rao/i }),
    ).toBeInTheDocument();
    expect(meFetches).toBe(1);
    expect(screen.getByRole("main").firstElementChild).toHaveClass("plate-page-enter");

    // Switch to History tab then back to Dashboard inside the same persistent PatientShell
    pathname = "/history";
    view.rerender(
      <PatientShell>
        <HistoryList />
      </PatientShell>,
    );
    expect(await screen.findByText("Seasonal rhinitis")).toBeInTheDocument();
    expect(screen.queryByText("One moment")).not.toBeInTheDocument();
    expect(meFetches).toBe(1);

    pathname = "/dashboard";
    view.rerender(
      <PatientShell>
        <DashboardOverview />
      </PatientShell>,
    );
    expect(screen.queryByText("One moment")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Welcome back, Asha Rao/i })).toBeInTheDocument();
    expect(meFetches).toBe(1);
    await act(async () => {});
  });

  it("auto-launches the first-login guided tour across website features and replays from header", async () => {
    const user = userEvent.setup();
    let postTourCount = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (input, init) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url === "/api/account/me") {
          return Response.json({
            state: "AUTHENTICATED",
            displayName: "Asha Rao",
            patientId: "2f0bb868-b00b-41c6-9335-f9c8b96ce7b2",
            profileComplete: true,
          });
        }
        if (url === "/api/account/tour" && init?.method === "POST") {
          postTourCount += 1;
          return Response.json({ seen: true, authenticated: true });
        }
        if (url === "/api/account/tour") {
          return Response.json({ seen: false, authenticated: true });
        }
        return Response.json({ state: "AUTHENTICATED", items: [] });
      }),
    );

    render(
      <PatientShell>
        <DashboardOverview />
      </PatientShell>,
    );

    const tour = await screen.findByRole("region", { name: "SwasthyaSetu guided tour" });
    expect(within(tour).getByText("Tour 1 / 10")).toBeVisible();
    expect(
      within(tour).getByRole("heading", { name: /Welcome to SwasthyaSetu · Your Health Space/i }),
    ).toBeVisible();

    await user.click(within(tour).getByRole("button", { name: /Next: History/i }));
    expect(pushSpy).toHaveBeenCalledWith("/history");
    expect(within(tour).getByText("Tour 2 / 10")).toBeVisible();
    expect(
      within(tour).getByRole("heading", { name: /Medical History · Structured Health Record/i }),
    ).toBeVisible();

    const nav = screen.getByRole("navigation", { name: "Patient navigation" });
    expect(within(nav).getByRole("link", { name: "History" })).toHaveAttribute(
      "data-tour-spotlight",
      "true",
    );

    await user.click(within(tour).getByRole("button", { name: /Jump to step 10: Profile/i }));
    expect(pushSpy).toHaveBeenCalledWith("/profile");
    expect(within(tour).getByText("Tour 10 / 10")).toBeVisible();

    await user.click(within(tour).getByRole("button", { name: /Finish tour/i }));
    expect(postTourCount).toBe(1);
    expect(
      screen.queryByRole("region", { name: "SwasthyaSetu guided tour" }),
    ).not.toBeInTheDocument();

    // Replay anytime from header Site tour launcher
    await user.click(screen.getByRole("button", { name: /Start interactive website tour/i }));
    const replayed = await screen.findByRole("region", { name: "SwasthyaSetu guided tour" });
    expect(within(replayed).getByText("Tour 1 / 10")).toBeVisible();
  });
});
