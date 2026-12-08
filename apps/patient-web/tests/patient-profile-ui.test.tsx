import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";

import DashboardPage from "../app/dashboard/page";
import ProfilePage from "../app/profile/page";

const patientId = "2f0bb868-b00b-41c6-9335-f9c8b96ce7b2";
const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

beforeEach(() => {
  vi.unstubAllGlobals();
  push.mockReset();
});

it("shows the signed-in patient dashboard and core health-record actions", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      Response.json({
        state: "AUTHENTICATED",
        displayName: "Patient Demo",
        patientId,
        profileComplete: true,
      }),
    ),
  );
  render(<DashboardPage />);
  expect(await screen.findByText(/welcome back, patient demo/i)).toBeVisible();
  expect(screen.getByRole("link", { name: /open profile/i })).toHaveAttribute("href", "/profile");
  expect(screen.getByRole("link", { name: /open history/i })).toHaveAttribute("href", "/history");
  expect(screen.getByRole("link", { name: /open documents/i })).toBeVisible();
  const setup = screen.getByRole("region", { name: /complete your health record/i });
  expect(within(setup).getByRole("link", { name: /review personal details/i })).toHaveAttribute(
    "href",
    "/profile",
  );
  for (const label of ["Add conditions", "Add medicines", "Add allergies", "Add procedures"]) {
    expect(within(setup).getByRole("link", { name: label })).toHaveAttribute("href", "/history");
  }
  expect(within(setup).getByRole("link", { name: /add documents/i })).toHaveAttribute(
    "href",
    "/documents",
  );
  expect(within(setup).getByRole("link", { name: /start guided intake/i })).toHaveAttribute(
    "href",
    "/encounter",
  );
  expect(setup).toHaveTextContent(/optional/i);
  expect(setup).not.toHaveTextContent(/✓|completed|\d+%/i);
});

it("auto-collapses dashboard onboarding shortcuts once the patient has saved records", async () => {
  const user = userEvent.setup();
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/account/me") {
        return Response.json({
          state: "AUTHENTICATED",
          displayName: "Patient Demo",
          patientId,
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
              label: "Migraine",
              verificationState: "PATIENT_CONFIRMED",
            },
          ],
        });
      }
      return Response.json({ state: "AUTHENTICATED", items: [] });
    }),
  );

  render(<DashboardPage />);
  expect(await screen.findByText(/1 entries recorded/i)).toBeVisible();

  const toggle = screen.getByRole("button", { name: /show shortcuts/i });
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByRole("link", { name: /review personal details/i })).not.toBeInTheDocument();

  await user.click(toggle);
  expect(screen.getByRole("link", { name: /review personal details/i })).toBeVisible();
  expect(screen.getByRole("button", { name: /hide shortcuts/i })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
});

it("loads and saves the editable patient profile with an optimistic version", async () => {
  const user = userEvent.setup();
  const fetchSpy = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({
        state: "AUTHENTICATED",
        profile: {
          patientId,
          status: "ACTIVE",
          preferredLanguage: "en",
          displayName: "Patient Demo",
          profileComplete: true,
          demographics: {
            dateOfBirth: "2000-01-02",
            administrativeSex: "female",
            genderIdentity: null,
            pregnancyStatus: null,
            locationContext: null,
            heightCm: 165,
            weightKg: 60,
            bmi: 22,
            mobileNumber: "+919876543210",
            bloodGroup: "B+",
            aadhaarLastFour: "2301",
          },
          updatedAt: "2026-11-03T10:00:00Z",
        },
      }),
    )
    .mockResolvedValueOnce(
      Response.json({
        state: "AUTHENTICATED",
        profile: {
          patientId,
          status: "ACTIVE",
          preferredLanguage: "hi",
          displayName: "Patient Demo",
          profileComplete: true,
          demographics: {
            dateOfBirth: "2000-01-02",
            administrativeSex: "female",
            genderIdentity: null,
            pregnancyStatus: null,
            locationContext: null,
            heightCm: 165,
            weightKg: 60,
            bmi: 22,
            mobileNumber: "+919876543210",
            bloodGroup: "B+",
            aadhaarLastFour: "2301",
          },
          updatedAt: "2026-11-03T10:01:00Z",
        },
      }),
    );
  vi.stubGlobal("fetch", fetchSpy);
  render(<ProfilePage />);

  // Initially locked view shows saved details and "Edit details" button
  expect(await screen.findByRole("heading", { name: "Patient Demo" })).toBeVisible();
  expect(screen.getByText("•••• •••• 2301")).toBeVisible();
  const editButton = screen.getByRole("button", { name: /edit details/i });
  expect(editButton).toBeVisible();

  // Clicking "Edit details" unlocks the form
  await user.click(editButton);

  expect(screen.getByLabelText(/bmi \(calculated\)/i)).toHaveTextContent("22.0");
  expect(screen.getByLabelText(/mobile number/i)).toHaveValue("+919876543210");
  expect(screen.getByLabelText(/blood group/i)).toHaveValue("B+");
  expect(screen.getByLabelText(/replace aadhaar number \(optional\)/i)).toHaveValue("");
  expect(screen.getByText(/current: •••• •••• 2301/i)).toBeVisible();
  expect(
    screen.queryByText(/leave blank to keep your current saved aadhaar reference/i),
  ).not.toBeInTheDocument();
  expect(screen.queryByLabelText(/gender identity/i)).not.toBeInTheDocument();
  expect(screen.queryByLabelText(/city or location/i)).not.toBeInTheDocument();

  await user.selectOptions(screen.getByLabelText(/preferred language/i), "hi");
  await user.click(screen.getByRole("button", { name: /save details/i }));

  expect(await screen.findByText(/profile details have been updated/i)).toBeVisible();
  expect(screen.getByRole("button", { name: /edit details/i })).toBeVisible();

  const submitted = JSON.parse(String(fetchSpy.mock.calls[1]?.[1]?.body)) as Record<
    string,
    unknown
  >;
  expect(submitted).toMatchObject({
    expectedUpdatedAt: "2026-11-03T10:00:00Z",
    preferredLanguage: "hi",
    demographics: {
      mobileNumber: "+919876543210",
      bloodGroup: "B+",
      aadhaarNumber: null,
      genderIdentity: null,
      locationContext: null,
    },
  });
  expect(submitted).not.toHaveProperty("patientId");
});

it("collects first-login details one tile at a time and submits only after review", async () => {
  const user = userEvent.setup();
  const initialProfile = {
    patientId,
    status: "ACTIVE",
    preferredLanguage: null,
    displayName: null,
    profileComplete: false,
    demographics: null,
    updatedAt: "2026-11-03T10:00:00Z",
  };
  const fetchSpy = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ state: "AUTHENTICATED", profile: initialProfile }))
    .mockResolvedValueOnce(
      Response.json({
        state: "AUTHENTICATED",
        profile: { ...initialProfile, displayName: "Asha Demo", profileComplete: true },
      }),
    );
  vi.stubGlobal("fetch", fetchSpy);
  render(<ProfilePage />);

  expect(await screen.findByText("Step 1 of 10")).toBeVisible();
  expect(screen.getByRole("heading", { name: /what should we call you/i })).toBeVisible();
  expect(screen.queryByLabelText(/mobile number/i)).not.toBeInTheDocument();
  await user.type(screen.getByLabelText(/full name/i), "Asha Demo");
  await user.click(screen.getByRole("button", { name: /next/i }));

  await user.click(screen.getByRole("radio", { name: /english/i }));
  await user.click(screen.getByRole("button", { name: /next/i }));
  fireEvent.change(screen.getByLabelText(/date of birth/i), { target: { value: "2000-01-02" } });
  expect(screen.getByText(/years old/i)).toBeVisible();
  await user.click(screen.getByRole("button", { name: /next/i }));
  await user.click(screen.getByRole("radio", { name: /female/i }));
  await user.click(screen.getByRole("button", { name: /next/i }));
  await user.type(screen.getByLabelText(/height \(cm\)/i), "165");
  await user.click(screen.getByRole("button", { name: /next/i }));
  await user.type(screen.getByLabelText(/weight \(kg\)/i), "60");
  expect(screen.getByText(/bmi.*22\.0/i)).toBeVisible();
  await user.click(screen.getByRole("button", { name: /next/i }));

  await user.type(screen.getByLabelText(/mobile number/i), "+919876543210");
  await user.click(screen.getByRole("button", { name: /next/i }));
  await user.click(screen.getByRole("radio", { name: "B+" }));
  await user.click(screen.getByRole("button", { name: /next/i }));
  await user.type(screen.getByLabelText(/aadhaar number/i), "12345678901");
  await user.click(screen.getByRole("button", { name: /next/i }));
  expect(screen.getByRole("alert")).toHaveTextContent(/enter a 12-digit aadhaar number/i);
  await user.clear(screen.getByLabelText(/aadhaar number/i));
  await user.type(screen.getByLabelText(/aadhaar number/i), "123456789012");
  await user.click(screen.getByRole("button", { name: /next/i }));

  // Step 10: Pregnancy status (female only)
  expect(screen.getByRole("heading", { name: /pregnancy status/i })).toBeVisible();
  await user.click(screen.getByRole("button", { name: /skip/i }));

  expect(screen.getByText("Step 11 of 11")).toBeVisible();
  const reviewHeading = screen.getByRole("heading", { name: /review your details/i });
  expect(reviewHeading).toBeVisible();
  const review = reviewHeading.closest("form");
  expect(review).not.toBeNull();
  expect(review).toHaveTextContent("Asha Demo");
  expect(review).toHaveTextContent("English");
  expect(review).toHaveTextContent("2 January 2000");
  expect(review).toHaveTextContent("Female");
  expect(review).toHaveTextContent("165 cm");
  expect(review).toHaveTextContent("60 kg");
  expect(review).toHaveTextContent("+919876543210");
  expect(review).toHaveTextContent("B+");
  expect(review).toHaveTextContent("•••• •••• 9012");
  expect(review).not.toHaveTextContent("123456789012");
  expect(review).not.toHaveTextContent("DEMO-AADHAAR");
  expect(review).toHaveTextContent("Pregnancy statusNot provided");
  expect(review).not.toHaveTextContent("Gender identity");
  expect(review).not.toHaveTextContent("Location");
  expect(fetchSpy).toHaveBeenCalledTimes(1);
  expect(localStorage).toHaveLength(0);
  expect(sessionStorage).toHaveLength(0);
  await user.click(screen.getByRole("button", { name: /save and open dashboard/i }));

  expect(await screen.findByText(/profile is ready/i)).toBeVisible();
  expect(fetchSpy).toHaveBeenCalledTimes(2);
  expect(push).toHaveBeenCalledWith("/dashboard");
  const submitted = JSON.parse(String(fetchSpy.mock.calls[1]?.[1]?.body));
  expect(submitted).toMatchObject({
    displayName: "Asha Demo",
    preferredLanguage: "en",
    demographics: {
      mobileNumber: "+919876543210",
      bloodGroup: "B+",
      aadhaarNumber: "123456789012",
      genderIdentity: null,
      pregnancyStatus: null,
      locationContext: null,
    },
  });
}, 15_000);

it("skips pregnancy status step for non-female patients in the first-login wizard", async () => {
  const user = userEvent.setup();
  const initialProfile = {
    patientId,
    status: "ACTIVE",
    preferredLanguage: null,
    displayName: null,
    profileComplete: false,
    demographics: null,
    updatedAt: "2026-11-03T10:00:00Z",
  };
  const fetchSpy = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ state: "AUTHENTICATED", profile: initialProfile }))
    .mockResolvedValueOnce(
      Response.json({
        state: "AUTHENTICATED",
        profile: { ...initialProfile, displayName: "Rahul Demo", profileComplete: true },
      }),
    );
  vi.stubGlobal("fetch", fetchSpy);
  render(<ProfilePage />);

  expect(await screen.findByRole("heading", { name: /what should we call you/i })).toBeVisible();
  await user.type(screen.getByLabelText(/full name/i), "Rahul Demo");
  await user.click(screen.getByRole("button", { name: /next/i }));
  await user.click(screen.getByRole("radio", { name: /english/i }));
  await user.click(screen.getByRole("button", { name: /next/i }));
  fireEvent.change(screen.getByLabelText(/date of birth/i), { target: { value: "1995-05-15" } });
  await user.click(screen.getByRole("button", { name: /next/i }));
  await user.click(screen.getByRole("radio", { name: /^male\b/i }));
  await user.click(screen.getByRole("button", { name: /next/i }));
  await user.type(screen.getByLabelText(/height \(cm\)/i), "175");
  await user.click(screen.getByRole("button", { name: /next/i }));
  await user.type(screen.getByLabelText(/weight \(kg\)/i), "70");
  await user.click(screen.getByRole("button", { name: /next/i }));
  await user.type(screen.getByLabelText(/mobile number/i), "+919876543210");
  await user.click(screen.getByRole("button", { name: /next/i }));
  await user.click(screen.getByRole("radio", { name: "O+" }));
  await user.click(screen.getByRole("button", { name: /next/i }));
  await user.type(screen.getByLabelText(/aadhaar number/i), "987654321098");
  await user.click(screen.getByRole("button", { name: /next/i }));

  // Total steps for male is 10; goes straight to review
  expect(screen.getByText("Step 10 of 10")).toBeVisible();
  expect(screen.getByRole("heading", { name: /review your details/i })).toBeVisible();
  expect(screen.queryByText(/pregnancy status/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/gender identity/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/location/i)).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: /save and open dashboard/i }));
  expect(await screen.findByText(/profile is ready/i)).toBeVisible();
  expect(push).toHaveBeenCalledWith("/dashboard");
}, 15_000);

it("keeps the first-login wizard on review when the profile changed elsewhere", async () => {
  const user = userEvent.setup();
  const profile = {
    patientId,
    status: "ACTIVE",
    preferredLanguage: "en",
    displayName: "Asha Demo",
    profileComplete: false,
    demographics: {
      dateOfBirth: "2000-01-02",
      administrativeSex: "female",
      genderIdentity: null,
      pregnancyStatus: null,
      locationContext: null,
      heightCm: 165,
      weightKg: 60,
      bmi: 22,
      mobileNumber: "+919876543210",
      bloodGroup: "B+",
      aadhaarLastFour: "2301",
    },
    updatedAt: "2026-11-03T10:00:00Z",
  };
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({ state: "AUTHENTICATED", profile }))
      .mockResolvedValueOnce(
        Response.json({ error: { code: "PATIENT_PROFILE_FAILED" } }, { status: 409 }),
      ),
  );
  render(<ProfilePage />);
  await screen.findByText("Step 1 of 11");
  for (let step = 1; step < 11; step += 1) {
    if (screen.queryByLabelText(/aadhaar number/i)) {
      await user.type(screen.getByLabelText(/aadhaar number/i), "123456789012");
    }
    const next = screen.queryByRole("button", { name: "Next" });
    await user.click(next ?? screen.getByRole("button", { name: "Skip" }));
  }
  await user.click(screen.getByRole("button", { name: /save and open dashboard/i }));
  expect(await screen.findByText(/changed elsewhere/i)).toBeVisible();
  expect(screen.getByRole("heading", { name: /review your details/i })).toBeVisible();
  expect(push).not.toHaveBeenCalled();
}, 15_000);

it("does not render profile data for an anonymous visitor", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json({ state: "ANONYMOUS" }, { status: 401 })),
  );
  render(<ProfilePage />);
  expect(await screen.findByRole("link", { name: /sign in/i })).toHaveAttribute("href", "/login");
});

it("requires confirmation and password verification before permanently deleting the account", async () => {
  const user = userEvent.setup();
  const profile = {
    patientId,
    status: "ACTIVE",
    preferredLanguage: "en",
    displayName: "Asha Demo",
    profileComplete: true,
    demographics: {
      dateOfBirth: "2000-01-02",
      administrativeSex: "female",
      genderIdentity: null,
      pregnancyStatus: null,
      locationContext: null,
      heightCm: 165,
      weightKg: 60,
      bmi: 22,
      mobileNumber: "+919876543210",
      bloodGroup: "B+",
      aadhaarLastFour: "2301",
    },
    updatedAt: "2026-11-03T10:00:00Z",
  };
  const fetchSpy = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ state: "AUTHENTICATED", profile }))
    .mockResolvedValueOnce(
      Response.json(
        {
          error: {
            code: "INVALID_PASSWORD",
            message: "Incorrect password. Your account has not been deleted.",
          },
        },
        { status: 403 },
      ),
    )
    .mockResolvedValueOnce(Response.json({ state: "ANONYMOUS", deleted: true }));
  vi.stubGlobal("fetch", fetchSpy);

  render(<ProfilePage />);
  const trigger = await screen.findByRole("button", { name: /delete account/i });
  await user.click(trigger);

  const dialog = screen.getByRole("dialog");
  expect(within(dialog).getByText(/step 1 of 2/i)).toBeVisible();
  expect(
    within(dialog).getByRole("heading", { name: /delete your account permanently/i }),
  ).toBeVisible();
  expect(fetchSpy).toHaveBeenCalledTimes(1);

  await user.click(within(dialog).getByRole("button", { name: /continue to verification/i }));
  expect(within(dialog).getByText(/step 2 of 2/i)).toBeVisible();

  const submit = within(dialog).getByRole("button", { name: /permanently delete account/i });
  expect(submit).toBeDisabled();

  const passwordInput = within(dialog).getByLabelText(/current password/i);
  await user.type(passwordInput, "wrong-password-entry");
  expect(submit).toBeEnabled();
  await user.click(submit);

  expect(await within(dialog).findByRole("alert")).toHaveTextContent(/incorrect password/i);
  expect(passwordInput).toHaveValue("");
  expect(push).not.toHaveBeenCalled();

  await user.type(passwordInput, "correct horse battery staple");
  await user.click(submit);

  expect(fetchSpy).toHaveBeenCalledWith(
    "/api/account/delete",
    expect.objectContaining({ method: "POST" }),
  );
  expect(push).toHaveBeenCalledWith("/login?deleted=1");
});

it("supports ft/in height conversion, 10-digit mobile normalization, and decimal weight typing in setup", async () => {
  const user = userEvent.setup();
  const initialProfile = {
    patientId,
    status: "ACTIVE",
    preferredLanguage: null,
    displayName: null,
    profileComplete: false,
    demographics: null,
    updatedAt: "2026-11-03T10:00:00Z",
  };
  const fetchSpy = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ state: "AUTHENTICATED", profile: initialProfile }))
    .mockResolvedValueOnce(
      Response.json({
        state: "AUTHENTICATED",
        profile: { ...initialProfile, displayName: "Meera Nair", profileComplete: true },
      }),
    );
  vi.stubGlobal("fetch", fetchSpy);
  render(<ProfilePage />);

  await screen.findByText("Step 1 of 10");
  await user.type(screen.getByLabelText(/full name/i), "Meera Nair");
  await user.click(screen.getByRole("button", { name: /next/i }));
  await user.click(screen.getByRole("radio", { name: /english/i }));
  await user.click(screen.getByRole("button", { name: /next/i }));
  fireEvent.change(screen.getByLabelText(/date of birth/i), { target: { value: "1994-08-20" } });
  await user.click(screen.getByRole("button", { name: /next/i }));
  await user.click(screen.getByRole("radio", { name: /^male\b/i }));
  await user.click(screen.getByRole("button", { name: /next/i }));

  // Switch height input to ft/in mode and back to verify synced cm
  await user.click(screen.getByRole("button", { name: "ft · in" }));
  fireEvent.change(screen.getByLabelText(/height feet/i), { target: { value: "5" } });
  fireEvent.change(screen.getByLabelText(/height inches/i), { target: { value: "9" } });
  expect(screen.getByText(/= 175\.3 cm/i)).toBeVisible();
  await user.click(screen.getByRole("button", { name: /next/i }));

  // Decimal weight entry remains intact and renders balanced BMI badge + BMR preview
  await user.type(screen.getByLabelText(/weight \(kg\)/i), "68.5");
  expect(screen.getByLabelText(/weight \(kg\)/i)).toHaveValue(68.5);
  expect(screen.getByText(/est\. bmr/i)).toBeVisible();
  await user.click(screen.getByRole("button", { name: /next/i }));

  // Enter local 10-digit Indian number without +91 prefix
  await user.type(screen.getByLabelText(/mobile number/i), "98765 43210");
  expect(screen.getByText(/formatted as \+919876543210/i)).toBeVisible();
  await user.click(screen.getByRole("button", { name: /next/i }));

  await user.click(screen.getByRole("radio", { name: "AB+" }));
  await user.click(screen.getByRole("button", { name: /next/i }));
  await user.type(screen.getByLabelText(/aadhaar number/i), "1234 5678 9012");
  await user.click(screen.getByRole("button", { name: /next/i }));

  await user.click(screen.getByRole("button", { name: /save and open dashboard/i }));
  expect(push).toHaveBeenCalledWith("/dashboard");
  const submitted = JSON.parse(String(fetchSpy.mock.calls[1]?.[1]?.body));
  expect(submitted.demographics).toMatchObject({
    heightCm: 175.3,
    weightKg: 68.5,
    mobileNumber: "+919876543210",
    bloodGroup: "AB+",
    aadhaarNumber: "123456789012",
  });
}, 15_000);

it("validates fields inline and converts feet/inches and pregnancy quick tags in edit settings", async () => {
  const user = userEvent.setup();
  const baseProfile = {
    patientId,
    status: "ACTIVE",
    preferredLanguage: "en",
    displayName: "Asha Demo",
    profileComplete: true,
    demographics: {
      dateOfBirth: "2000-01-02",
      administrativeSex: "female",
      genderIdentity: null,
      pregnancyStatus: null,
      locationContext: null,
      heightCm: 165,
      weightKg: 60,
      bmi: 22,
      mobileNumber: "+919876543210",
      bloodGroup: "B+",
      aadhaarLastFour: "2301",
    },
    updatedAt: "2026-11-03T10:00:00Z",
  };
  const fetchSpy = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ state: "AUTHENTICATED", profile: baseProfile }))
    .mockResolvedValueOnce(
      Response.json({
        state: "AUTHENTICATED",
        profile: {
          ...baseProfile,
          demographics: {
            ...baseProfile.demographics,
            heightCm: 177.8,
            pregnancyStatus: "First trimester",
          },
          updatedAt: "2026-11-03T10:05:00Z",
        },
      }),
    );
  vi.stubGlobal("fetch", fetchSpy);

  render(<ProfilePage />);
  await user.click(await screen.findByRole("button", { name: /edit details/i }));

  // Live metabolic baseline preview & grouped sections
  expect(screen.getByText(/1 · identity & language/i)).toBeVisible();
  expect(screen.getByText(/2 · body measurements/i)).toBeVisible();
  expect(screen.getByText(/3 · contact & clinical reference/i)).toBeVisible();
  expect(screen.getByText(/4 · identity privacy/i)).toBeVisible();
  expect(screen.getByText(/bmr .* kcal · est\. tdee .* kcal/i)).toBeVisible();

  // Inline client validation prevents bad PATCH submission
  const weightInput = screen.getByLabelText(/weight \(kg\)/i);
  await user.clear(weightInput);
  await user.click(screen.getByRole("button", { name: /save details/i }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/valid weight between 1 and 700 kg/i);
  expect(fetchSpy).toHaveBeenCalledTimes(1);

  await user.type(weightInput, "60");
  await user.click(screen.getByRole("button", { name: "ft · in" }));
  fireEvent.change(screen.getByLabelText(/height feet/i), { target: { value: "5" } });
  fireEvent.change(screen.getByLabelText(/height inches/i), { target: { value: "10" } });
  await user.click(screen.getByRole("button", { name: "First trimester" }));

  await user.click(screen.getByRole("button", { name: /save details/i }));
  expect(await screen.findByText(/profile details have been updated/i)).toBeVisible();

  const submitted = JSON.parse(String(fetchSpy.mock.calls[1]?.[1]?.body));
  expect(submitted.demographics).toMatchObject({
    heightCm: 177.8,
    weightKg: 60,
    pregnancyStatus: "First trimester",
  });
});
