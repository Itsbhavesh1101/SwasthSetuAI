"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import type { PatientProfile, PatientProfileState } from "../lib/patient/contracts";
import { DAYLIGHT, useDayPart } from "../lib/ui/day-part";
import { AUTH_FIELD, PRESSABLE } from "../lib/ui/surfaces";
import { cn } from "../lib/ui/utils";
import { usePatientWorkspace } from "./patient-workspace-provider";
import {
  AppLogoIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  ShieldCheckIcon,
} from "./plate-icons";
import { MeasurementRuler } from "./ui/measurement-ruler";
import { PaperGrain } from "./ui/paper-grain";
import {
  bloodGroupOptions,
  bmiBandInfo,
  calculatedAge,
  calculatedBmi,
  cmToFeetInches,
  countryDialOptions,
  feetInchesToCm,
  formatAadhaarGrouped,
  formatProfileDate,
  maskedAadhaar,
  metabolicBaseline,
  normalizeMobileToE164,
  pregnancyQuickOptions,
  profileDraft,
  profileSubmission,
  type ProfileDraft,
} from "./profile-fields";

export type WizardStepKey =
  | "name"
  | "language"
  | "dob"
  | "sex"
  | "height"
  | "weight"
  | "mobile"
  | "bloodGroup"
  | "aadhaar"
  | "pregnancy"
  | "review";

const supportedSexValues = new Set(["female", "male", "intersex", "other"]);

function getWizardSteps(administrativeSex: string): WizardStepKey[] {
  const steps: WizardStepKey[] = [
    "name",
    "language",
    "dob",
    "sex",
    "height",
    "weight",
    "mobile",
    "bloodGroup",
    "aadhaar",
  ];
  if (administrativeSex === "female") {
    steps.push("pregnancy");
  }
  steps.push("review");
  return steps;
}

const stepTitles: Record<WizardStepKey, string> = {
  name: "What should we call you?",
  language: "Which language do you prefer?",
  dob: "When were you born?",
  sex: "What sex is recorded for healthcare?",
  height: "What is your height?",
  weight: "What is your weight?",
  mobile: "What is your mobile number?",
  bloodGroup: "What is your blood group?",
  aadhaar: "What is your Aadhaar number?",
  pregnancy: "Would you like to add pregnancy status?",
  review: "Review your details",
};

const stepMeta: Record<WizardStepKey, { kicker: string; subtitle: string }> = {
  name: {
    kicker: "Personal identity",
    subtitle: "Shown on your private health space and any medical notes you export.",
  },
  language: {
    kicker: "Language & tone",
    subtitle: "Sets your preferred interface and health guidance language.",
  },
  dob: {
    kicker: "Age & life stage",
    subtitle: "Calibrates age-specific symptom checks and nutrition targets.",
  },
  sex: {
    kicker: "Clinical baseline",
    subtitle: "Used only for biological reference ranges such as BMR and screening cues.",
  },
  height: {
    kicker: "Body measurement",
    subtitle: "Slide the ruler or type your height in centimetres or feet & inches.",
  },
  weight: {
    kicker: "Body measurement",
    subtitle: "Pairs with height to estimate your daily metabolic baseline.",
  },
  mobile: {
    kicker: "Emergency contact",
    subtitle: "Stored in your private profile only—never used for marketing or OTP spam.",
  },
  bloodGroup: {
    kicker: "Health card readiness",
    subtitle: "Quick reference for your personal health summary. Choose Unknown if unsure.",
  },
  aadhaar: {
    kicker: "Privacy-first masking",
    subtitle:
      "Only the final 4 digits are retained as a masked reference—the 12 digits are discarded.",
  },
  pregnancy: {
    kicker: "Maternal safety filter",
    subtitle: "Helps highlight pregnancy cautions across home remedies and daily caffeine caps.",
  },
  review: {
    kicker: "Final confirmation",
    subtitle: "Confirm everything looks accurate before saving your private profile.",
  },
};

function validationMessage(stepKey: WizardStepKey, draft: ProfileDraft): string {
  if (stepKey === "name" && (!draft.displayName.trim() || draft.displayName.trim().length > 120))
    return "Enter your full name.";
  if (stepKey === "language" && !["en", "hi"].includes(draft.preferredLanguage))
    return "Choose your preferred language.";
  if (
    stepKey === "dob" &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(draft.dateOfBirth) || calculatedAge(draft.dateOfBirth) === null)
  )
    return "Enter a valid date of birth.";
  if (stepKey === "sex" && !supportedSexValues.has(draft.administrativeSex))
    return "Choose the sex recorded for healthcare.";
  if (
    stepKey === "height" &&
    (!draft.heightCm.trim() || !(Number(draft.heightCm) >= 30 && Number(draft.heightCm) <= 275))
  )
    return "Enter a height between 30 and 275 cm.";
  if (
    stepKey === "weight" &&
    (!draft.weightKg.trim() || !(Number(draft.weightKg) >= 1 && Number(draft.weightKg) <= 700))
  )
    return "Enter a weight between 1 and 700 kg.";
  if (stepKey === "mobile" && !/^\+[1-9][0-9]{6,14}$/.test(draft.mobileNumber))
    return "Enter a valid 10-digit mobile number or international format (e.g. +919876543210).";
  if (
    stepKey === "bloodGroup" &&
    !bloodGroupOptions.some(({ value }) => value === draft.bloodGroup)
  )
    return "Choose your blood group or Unknown.";
  if (stepKey === "aadhaar" && !/^[0-9]{12}$/.test(draft.aadhaarNumber))
    return "Enter a 12-digit Aadhaar number.";
  if (stepKey === "pregnancy" && draft.pregnancyStatus.trim().length > 256)
    return "Pregnancy status must be 256 characters or fewer.";
  return "";
}

function summaryValue(value: string, fallback = "Not provided") {
  return value.trim() || fallback;
}

export function ProfileSetupWizard({ profile }: Readonly<{ profile: PatientProfile }>) {
  const router = useRouter();
  const workspace = usePatientWorkspace();
  const [draft, setDraft] = useState(() => profileDraft(profile));
  const [heightUnit, setHeightUnit] = useState<"cm" | "ftin">("cm");
  const [dialCode, setDialCode] = useState("+91");
  const [rawMobile, setRawMobile] = useState(() => profile.demographics?.mobileNumber ?? "");
  const [step, setStep] = useState(0);
  const [isBack, setIsBack] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const dayPart = useDayPart();
  const heading = useRef<HTMLHeadingElement>(null);
  const age = calculatedAge(draft.dateOfBirth);
  const bmi = calculatedBmi(draft.heightCm, draft.weightKg);

  const steps = getWizardSteps(draft.administrativeSex);
  const totalSteps = steps.length;
  const currentStepKey = steps[Math.min(step, totalSteps - 1)] ?? "name";
  const currentMeta = stepMeta[currentStepKey];

  useEffect(() => {
    document.body.classList.add("profile-setup-active");
    return () => document.body.classList.remove("profile-setup-active");
  }, []);

  useEffect(() => {
    heading.current?.focus();
  }, [step]);

  function update<K extends keyof ProfileDraft>(key: K, value: ProfileDraft[K]) {
    setDraft((current) => {
      const next = { ...current, [key]: value };
      if (key === "administrativeSex" && value !== "female") {
        next.pregnancyStatus = "";
      }
      return next;
    });
    setError("");
  }

  function advance() {
    const validation = validationMessage(currentStepKey, draft);
    if (validation) {
      setError(validation);
      return;
    }
    setError("");
    setIsBack(false);
    setStep((current) => Math.min(current + 1, totalSteps - 1));
  }

  function skip() {
    if (currentStepKey === "pregnancy") {
      update("pregnancyStatus", "");
    }
    setIsBack(false);
    setStep((current) => Math.min(current + 1, totalSteps - 1));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step < totalSteps - 1) {
      advance();
      return;
    }
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await fetch("/api/patient/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profileSubmission(profile, draft)),
      });
      const response = (await result.json()) as PatientProfileState;
      if (!result.ok || response.state !== "AUTHENTICATED") {
        setError(
          result.status === 409
            ? "Your profile changed elsewhere. Reload the page before trying again."
            : "Your details could not be saved. Please try again.",
        );
        return;
      }
      workspace?.setCached("profile", response.profile);
      workspace?.invalidateCached("symptom:bootstrap", "ayurvedic:");
      await workspace?.refreshAccount();
      setMessage("Your profile is ready. Opening your dashboard.");
      router.push("/dashboard");
    } catch {
      setError("Your details could not be saved. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const title = stepTitles[currentStepKey];

  return (
    <section
      aria-label="First-time profile setup"
      className="profile-wizard-shell relative isolate mx-auto grid w-full max-w-[40rem] grid-cols-1 gap-5 px-2 py-4 sm:py-8"
    >
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none fixed inset-x-0 top-0 -z-10 h-[30rem] bg-radial-[at_22%_-10%] to-transparent to-70%",
          DAYLIGHT[dayPart],
        )}
      />
      <PaperGrain className="fixed -z-10" />

      <header className="flex h-11 items-center gap-4">
        {step > 0 ? (
          <button
            aria-label="Go to previous question"
            className={cn(
              "flex size-11 cursor-pointer items-center justify-center rounded-full bg-foreground/[0.055] text-foreground transition-[scale,background-color] duration-150 ease-out hover:bg-foreground/10 active:scale-90 dark:bg-white/[0.08]",
              PRESSABLE,
            )}
            onClick={() => {
              setError("");
              setIsBack(true);
              setStep((current) => Math.max(0, current - 1));
            }}
            type="button"
          >
            <ArrowLeftIcon className="size-5" />
          </button>
        ) : (
          <span className="flex size-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800">
            <AppLogoIcon className="size-5" />
          </span>
        )}
        <div aria-live="polite" className="wizard-progress ml-auto flex flex-col items-end gap-1.5">
          <span className="font-mono text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
            Step {step + 1} of {totalSteps}
          </span>
          <span aria-hidden="true" className="wizard-progress-track w-36 sm:w-44">
            <span style={{ width: `${((step + 1) / totalSteps) * 100}%` }} />
          </span>
        </div>
      </header>

      <form className="profile-wizard-card" noValidate onSubmit={submit}>
        <header
          className={cn(
            "wizard-heading min-w-0 space-y-2",
            isBack ? "plate-step-prev" : "plate-step-next",
          )}
          key={`head-${step}`}
        >
          <p className="card-kicker font-mono text-[11px] font-medium tracking-[0.12em] text-emerald-700 uppercase dark:text-emerald-400">
            {currentMeta.kicker}
          </p>
          <h2
            className="font-display-sn text-[1.75rem] leading-[1.1] font-extrabold tracking-[-0.03em] text-balance text-foreground focus:outline-none sm:text-[2.15rem]"
            ref={heading}
            tabIndex={-1}
          >
            {title}
          </h2>
          <p className="m-0 text-sm text-muted-foreground">{currentMeta.subtitle}</p>
        </header>

        <div
          className={cn("wizard-field min-w-0", isBack ? "plate-step-prev" : "plate-step-next")}
          key={`field-${step}`}
        >
          {renderStep({
            stepKey: currentStepKey,
            draft,
            update,
            age,
            bmi,
            heightUnit,
            setHeightUnit,
            dialCode,
            setDialCode: (nextCode) => {
              setDialCode(nextCode);
              if (rawMobile && !rawMobile.trim().startsWith("+")) {
                update("mobileNumber", normalizeMobileToE164(rawMobile, nextCode));
              }
            },
            rawMobile,
            onMobileChange: (value) => {
              setRawMobile(value);
              update("mobileNumber", normalizeMobileToE164(value, dialCode));
            },
            jumpToStep: (targetKey) => {
              const targetIndex = steps.indexOf(targetKey);
              if (targetIndex >= 0) {
                setIsBack(targetIndex < step);
                setStep(targetIndex);
              }
            },
          })}
        </div>

        {error ? (
          <p
            className="form-summary rounded-2xl bg-rose-600/10 px-4 py-3 text-sm font-medium text-rose-700 dark:text-rose-300"
            role="alert"
          >
            {error}
          </p>
        ) : null}
        {message ? (
          <p
            aria-live="polite"
            className="form-message rounded-2xl bg-emerald-600/10 px-4 py-3 text-sm font-semibold text-emerald-800 dark:text-emerald-300"
          >
            {message}
          </p>
        ) : null}

        <div className="wizard-actions flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
          {step > 0 ? (
            <button
              className={cn(
                "button button--secondary inline-flex h-12 cursor-pointer items-center justify-center rounded-full border border-border bg-background px-6 text-sm font-semibold text-foreground transition-[scale,background-color] duration-150 hover:bg-muted active:scale-[0.97]",
                PRESSABLE,
              )}
              onClick={() => {
                setError("");
                setIsBack(true);
                setStep((current) => Math.max(0, current - 1));
              }}
              type="button"
            >
              Back
            </button>
          ) : (
            <span />
          )}
          <div className="wizard-actions-next flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
            {currentStepKey === "pregnancy" ? (
              <button
                className={cn(
                  "button button--quiet inline-flex h-12 cursor-pointer items-center justify-center rounded-full px-5 text-sm font-semibold text-muted-foreground transition-colors hover:bg-foreground/[0.05] hover:text-foreground",
                  PRESSABLE,
                )}
                onClick={skip}
                type="button"
              >
                Skip
              </button>
            ) : null}
            <button
              className={cn(
                "button button--primary font-display-sn inline-flex h-13 cursor-pointer items-center justify-center gap-2 rounded-full bg-foreground px-7 text-base font-bold text-background shadow-[0_12px_24px_-12px_rgb(0_0_0/0.45)] transition-[scale,opacity] duration-150 ease-out hover:opacity-92 active:scale-[0.97] disabled:opacity-60",
                PRESSABLE,
              )}
              disabled={busy}
              type="submit"
            >
              <span>
                {step === totalSteps - 1 ? (busy ? "Saving…" : "Save and open dashboard") : "Next"}
              </span>
              <ArrowRightIcon className="size-4.5" />
            </button>
          </div>
        </div>
      </form>
      <p className="wizard-privacy-note m-0 text-center text-xs text-muted-foreground">
        Nothing is saved until you confirm the review step.
      </p>
    </section>
  );
}

type RenderStepArgs = {
  stepKey: WizardStepKey;
  draft: ProfileDraft;
  update: <K extends keyof ProfileDraft>(key: K, value: ProfileDraft[K]) => void;
  age: number | null;
  bmi: number | null;
  heightUnit: "cm" | "ftin";
  setHeightUnit: (unit: "cm" | "ftin") => void;
  dialCode: string;
  setDialCode: (code: string) => void;
  rawMobile: string;
  onMobileChange: (value: string) => void;
  jumpToStep: (stepKey: WizardStepKey) => void;
};

function renderStep({
  stepKey,
  draft,
  update,
  age,
  bmi,
  heightUnit,
  setHeightUnit,
  dialCode,
  setDialCode,
  rawMobile,
  onMobileChange,
  jumpToStep,
}: RenderStepArgs) {
  if (stepKey === "name")
    return (
      <div className="grid min-w-0 grid-cols-1 gap-2">
        <label className="grid gap-2 text-sm font-semibold text-muted-foreground">
          <span>Full name</span>
          <input
            autoComplete="name"
            className={AUTH_FIELD}
            maxLength={120}
            onChange={(event) => update("displayName", event.target.value)}
            placeholder="e.g. Aarav Sharma"
            value={draft.displayName}
          />
        </label>
        <small className="text-xs text-muted-foreground">
          Enter your preferred full name as you want it shown on clinic summaries.
        </small>
      </div>
    );

  if (stepKey === "language")
    return (
      <div
        aria-label="Preferred language"
        className="grid min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-2"
        role="radiogroup"
      >
        {[
          { value: "en", label: "English", hint: "Default interface & reports" },
          { value: "hi", label: "हिन्दी (Hindi)", hint: "प्राथमिक भाषा और मार्गदर्शन" },
        ].map((option) => {
          const active = draft.preferredLanguage === option.value;
          return (
            <button
              aria-checked={active}
              aria-label={option.label}
              className={cn(
                "flex cursor-pointer items-center justify-between gap-3 rounded-2xl p-4 text-left transition-all duration-150",
                active
                  ? "bg-emerald-500/[0.14] ring-2 ring-emerald-600/60 dark:bg-emerald-400/[0.16]"
                  : "bg-foreground/[0.045] hover:bg-foreground/[0.07] dark:bg-white/[0.06]",
                PRESSABLE,
              )}
              key={option.value}
              onClick={() => update("preferredLanguage", option.value)}
              role="radio"
              type="button"
            >
              <span className="min-w-0">
                <span className="block text-base font-bold text-foreground">{option.label}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{option.hint}</span>
              </span>
              <span
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-full border",
                  active
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-foreground/20 bg-transparent text-transparent",
                )}
              >
                <CheckIcon className="size-3.5" />
              </span>
            </button>
          );
        })}
      </div>
    );

  if (stepKey === "dob")
    return (
      <div className="grid min-w-0 grid-cols-1 gap-2.5">
        <label className="grid gap-2 text-sm font-semibold text-muted-foreground">
          <span>Date of birth</span>
          <input
            className={AUTH_FIELD}
            max={new Date().toISOString().slice(0, 10)}
            onChange={(event) => update("dateOfBirth", event.target.value)}
            type="date"
            value={draft.dateOfBirth}
          />
        </label>
        {age === null ? (
          <small className="text-xs text-muted-foreground">
            Required to keep age-calibrated ranges accurate.
          </small>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-emerald-500/12 px-3 py-1 font-mono text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              {age} years old
            </span>
            <span className="text-xs text-muted-foreground">
              Born {formatProfileDate(draft.dateOfBirth)}
            </span>
          </div>
        )}
      </div>
    );

  if (stepKey === "sex")
    return (
      <div
        aria-label="Sex recorded for healthcare"
        className="grid min-w-0 grid-cols-2 gap-2.5 sm:grid-cols-4"
        role="radiogroup"
      >
        {[
          { value: "female", label: "Female", note: "Includes maternal filters" },
          { value: "male", label: "Male", note: "Standard baseline" },
          { value: "intersex", label: "Intersex", note: "Neutral baseline" },
          { value: "other", label: "Other", note: "Neutral baseline" },
        ].map((option) => {
          const active = draft.administrativeSex === option.value;
          return (
            <button
              aria-checked={active}
              aria-label={option.label}
              className={cn(
                "flex min-h-14 cursor-pointer flex-col items-start justify-center rounded-2xl px-4 py-3 text-left transition-all duration-150",
                active
                  ? "bg-foreground text-background shadow-sm"
                  : "bg-foreground/[0.045] text-foreground hover:bg-foreground/[0.08] dark:bg-white/[0.07]",
                PRESSABLE,
              )}
              key={option.value}
              onClick={() => update("administrativeSex", option.value)}
              role="radio"
              type="button"
            >
              <span className="text-sm font-bold">{option.label}</span>
              <span
                className={cn(
                  "text-[11px]",
                  active ? "text-background/75" : "text-muted-foreground",
                )}
              >
                {option.note}
              </span>
            </button>
          );
        })}
      </div>
    );

  if (stepKey === "height") {
    const parsedHeight = Number(draft.heightCm);
    const validHeight =
      draft.heightCm.trim() !== "" && Number.isFinite(parsedHeight) ? parsedHeight : null;
    const ftIn = cmToFeetInches(validHeight);
    const currentFeet = ftIn?.feet ?? 5;
    const currentInches = ftIn?.inches ?? 5;

    return (
      <div className="grid min-w-0 grid-cols-1 gap-3">
        <div className="min-w-0 rounded-[1.75rem] bg-foreground/[0.045] px-5 pt-4 pb-3.5 dark:bg-white/[0.06]">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
            <span className="text-[0.9375rem] font-semibold text-muted-foreground">
              {heightUnit === "cm" ? (
                <label htmlFor="wizard-height-cm">Height (cm)</label>
              ) : (
                "Height (ft · in)"
              )}
            </span>
            <div
              aria-label="Height unit"
              className="inline-flex rounded-full bg-background/80 p-0.5 ring-1 ring-border/70"
              role="group"
            >
              <button
                aria-pressed={heightUnit === "cm"}
                className={cn(
                  "cursor-pointer rounded-full px-3 py-1 font-mono text-xs font-semibold transition-colors",
                  heightUnit === "cm"
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:text-foreground",
                )}
                onClick={() => setHeightUnit("cm")}
                type="button"
              >
                cm
              </button>
              <button
                aria-pressed={heightUnit === "ftin"}
                className={cn(
                  "cursor-pointer rounded-full px-3 py-1 font-mono text-xs font-semibold transition-colors",
                  heightUnit === "ftin"
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:text-foreground",
                )}
                onClick={() => setHeightUnit("ftin")}
                type="button"
              >
                ft · in
              </button>
            </div>
          </div>

          {heightUnit === "cm" ? (
            <div className="flex items-end justify-between gap-4">
              <span className="font-mono text-xs text-muted-foreground">
                {ftIn ? `≈ ${ftIn.feet} ft ${ftIn.inches} in` : "Range: 30–275 cm"}
              </span>
              <div className="flex min-w-0 items-baseline justify-end gap-1.5">
                <input
                  aria-label="Height (cm)"
                  className="wizard-dial-input font-display-sn min-w-0 w-28 rounded-xl bg-transparent px-2.5 py-0.5 text-right text-[2.25rem] leading-none font-extrabold tracking-[-0.03em] text-foreground tabular-nums caret-emerald-600 transition-colors outline-none placeholder:text-foreground/25 hover:bg-foreground/[0.05] focus-visible:bg-foreground/[0.05] dark:hover:bg-white/[0.07]"
                  id="wizard-height-cm"
                  inputMode="decimal"
                  max={275}
                  min={30}
                  onChange={(event) => update("heightCm", event.target.value)}
                  placeholder="–"
                  step="0.1"
                  type="number"
                  value={draft.heightCm}
                />
                <span className="text-[1.0625rem] font-semibold text-muted-foreground">cm</span>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <span className="font-mono text-xs text-muted-foreground">
                {validHeight !== null ? `= ${validHeight} cm` : "Select feet & inches"}
              </span>
              <div className="flex items-baseline gap-3">
                <label className="flex items-baseline gap-1">
                  <input
                    aria-label="Height feet"
                    className="wizard-dial-input font-display-sn w-16 rounded-xl bg-background/80 px-2 py-1 text-right text-[1.85rem] leading-none font-extrabold text-foreground tabular-nums ring-1 ring-border/70 outline-none focus:ring-2 focus:ring-emerald-600"
                    max={8}
                    min={1}
                    onChange={(event) => {
                      const f = Math.min(8, Math.max(1, Number(event.target.value) || 0));
                      const cm = feetInchesToCm(f, currentInches);
                      if (cm !== null) update("heightCm", String(cm));
                    }}
                    type="number"
                    value={validHeight !== null ? currentFeet : ""}
                  />
                  <span className="text-sm font-semibold text-muted-foreground">ft</span>
                </label>
                <label className="flex items-baseline gap-1">
                  <input
                    aria-label="Height inches"
                    className="wizard-dial-input font-display-sn w-16 rounded-xl bg-background/80 px-2 py-1 text-right text-[1.85rem] leading-none font-extrabold text-foreground tabular-nums ring-1 ring-border/70 outline-none focus:ring-2 focus:ring-emerald-600"
                    max={11}
                    min={0}
                    onChange={(event) => {
                      const inc = Math.min(11, Math.max(0, Number(event.target.value) || 0));
                      const cm = feetInchesToCm(currentFeet, inc);
                      if (cm !== null) update("heightCm", String(cm));
                    }}
                    type="number"
                    value={validHeight !== null ? currentInches : ""}
                  />
                  <span className="text-sm font-semibold text-muted-foreground">in</span>
                </label>
              </div>
            </div>
          )}

          <div className="mt-3 min-w-0">
            <MeasurementRuler
              decreaseLabel="Decrease by 1 cm"
              increaseLabel="Increase by 1 cm"
              max={230}
              min={100}
              onChange={(value) => update("heightCm", String(value))}
              start={165}
              step={1}
              value={validHeight}
            />
          </div>
        </div>
      </div>
    );
  }

  if (stepKey === "weight") {
    const parsedWeight = Number(draft.weightKg);
    const validWeight =
      draft.weightKg.trim() !== "" && Number.isFinite(parsedWeight) ? parsedWeight : null;
    const band = bmiBandInfo(bmi);
    const { bmr } = metabolicBaseline({
      weightKg: draft.weightKg,
      heightCm: draft.heightCm,
      dateOfBirth: draft.dateOfBirth,
      administrativeSex: draft.administrativeSex,
    });

    return (
      <div className="grid min-w-0 grid-cols-1 gap-3">
        <div className="min-w-0 rounded-[1.75rem] bg-foreground/[0.045] px-5 pt-4 pb-3.5 dark:bg-white/[0.06]">
          <div className="flex items-end justify-between gap-4">
            <label
              className="pb-1 text-[0.9375rem] font-semibold text-muted-foreground"
              htmlFor="wizard-weight-kg"
            >
              Weight (kg)
            </label>
            <div className="flex min-w-0 items-baseline justify-end gap-1.5">
              <input
                aria-label="Weight (kg)"
                className="wizard-dial-input font-display-sn min-w-0 w-28 rounded-xl bg-transparent px-2.5 py-0.5 text-right text-[2.25rem] leading-none font-extrabold tracking-[-0.03em] text-foreground tabular-nums caret-emerald-600 transition-colors outline-none placeholder:text-foreground/25 hover:bg-foreground/[0.05] focus-visible:bg-foreground/[0.05] dark:hover:bg-white/[0.07]"
                id="wizard-weight-kg"
                inputMode="decimal"
                max={700}
                min={1}
                onChange={(event) => update("weightKg", event.target.value)}
                placeholder="–"
                step="0.1"
                type="number"
                value={draft.weightKg}
              />
              <span className="text-[1.0625rem] font-semibold text-muted-foreground">kg</span>
            </div>
          </div>
          <div className="mt-3 min-w-0">
            <MeasurementRuler
              decreaseLabel="Decrease by 0.5 kg"
              increaseLabel="Increase by 0.5 kg"
              max={200}
              min={30}
              onChange={(value) => update("weightKg", String(value))}
              start={65}
              step={0.5}
              value={validWeight}
            />
          </div>
        </div>

        {bmi !== null && band ? (
          <div className="grid min-w-0 grid-cols-1 gap-2 rounded-2xl border border-border/70 bg-background/70 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={cn("rounded-full px-3 py-1 text-xs font-semibold", band.toneClass)}>
                BMI {bmi.toFixed(1)} · {band.label}
              </span>
              {bmr !== null ? (
                <span className="font-mono text-xs text-muted-foreground">
                  Est. BMR {bmr} kcal/day
                </span>
              ) : null}
            </div>
            <div
              aria-hidden="true"
              className="relative h-2 w-full overflow-hidden rounded-full bg-muted"
            >
              <div className="grid h-full w-full grid-cols-4">
                <span className="bg-sky-400/55" />
                <span className="bg-emerald-500/65" />
                <span className="bg-amber-400/65" />
                <span className="bg-rose-500/60" />
              </div>
              <span
                className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-foreground shadow-sm transition-all"
                style={{ left: `${band.markerPercent}%` }}
              />
            </div>
            <small className="text-xs text-muted-foreground">
              For profile context only—not a diagnosis.
            </small>
          </div>
        ) : null}
      </div>
    );
  }

  if (stepKey === "mobile")
    return (
      <div className="grid min-w-0 grid-cols-1 gap-2.5">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(8.5rem,auto)_minmax(0,1fr)]">
          <label className="grid gap-1.5 text-sm font-semibold text-muted-foreground">
            <span className="text-xs">Country code</span>
            <select
              aria-label="Country dialing code"
              className={AUTH_FIELD}
              onChange={(event) => setDialCode(event.target.value)}
              value={dialCode}
            >
              {countryDialOptions.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 text-sm font-semibold text-muted-foreground">
            <span className="text-xs">Mobile number</span>
            <input
              aria-label="Mobile number"
              autoComplete="tel"
              className={cn(AUTH_FIELD, "font-mono")}
              inputMode="tel"
              maxLength={20}
              onChange={(event) => onMobileChange(event.target.value)}
              placeholder="9876543210 or +919876543210"
              type="tel"
              value={rawMobile}
            />
          </label>
        </div>
        <small className="text-xs font-normal text-muted-foreground">
          {draft.mobileNumber
            ? `Formatted as ${draft.mobileNumber} · Not used for login or OTP.`
            : "Enter your 10-digit number (spaces are fine). We never use this for login or OTP."}
        </small>
      </div>
    );

  if (stepKey === "bloodGroup")
    return (
      <div className="grid min-w-0 grid-cols-1 gap-3">
        <div
          aria-label="Blood group"
          className="grid grid-cols-3 gap-2 sm:grid-cols-4"
          role="radiogroup"
        >
          {bloodGroupOptions.map(({ label, value }) => {
            const active = draft.bloodGroup === value;
            const isUnknown = value === "UNKNOWN";
            return (
              <button
                aria-checked={active}
                className={cn(
                  "flex min-h-12 cursor-pointer items-center justify-center rounded-2xl px-3.5 text-sm font-bold transition-[background-color,color,scale] duration-150 active:scale-95",
                  isUnknown && "col-span-3 sm:col-span-4",
                  active
                    ? "bg-foreground text-background shadow-xs"
                    : "bg-foreground/[0.055] text-foreground hover:bg-foreground/10 dark:bg-white/[0.08]",
                  PRESSABLE,
                )}
                key={value}
                onClick={() => update("bloodGroup", value)}
                role="radio"
                type="button"
              >
                {isUnknown ? "Unknown — I don't know my blood group yet" : label}
              </button>
            );
          })}
        </div>
        <small className="text-xs font-normal text-muted-foreground">
          Self-reported only. Do not rely on this for transfusion or emergency decisions.
        </small>
      </div>
    );

  if (stepKey === "aadhaar")
    return (
      <div className="grid min-w-0 grid-cols-1 gap-3">
        <label className="grid gap-2 text-sm font-semibold text-muted-foreground">
          <span>Aadhaar number</span>
          <input
            aria-label="Aadhaar number"
            autoComplete="off"
            className={cn(AUTH_FIELD, "font-mono tracking-wider")}
            inputMode="numeric"
            maxLength={14}
            onChange={(event) => {
              const digitsOnly = event.target.value.replace(/\D/g, "").slice(0, 12);
              update("aadhaarNumber", digitsOnly);
            }}
            placeholder="1234 5678 9012"
            type="text"
            value={formatAadhaarGrouped(draft.aadhaarNumber)}
          />
        </label>
        <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.06] p-3 text-xs text-muted-foreground">
          <ShieldCheckIcon className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
          <p className="m-0 leading-relaxed">
            {draft.aadhaarNumber.length >= 4
              ? `Will be masked on your record as ${maskedAadhaar(draft.aadhaarNumber.slice(-4))}. `
              : ""}
            Enter your 12-digit number (spaces accepted). Only the last 4 digits are saved to
            display a masked reference.
          </p>
        </div>
      </div>
    );

  if (stepKey === "pregnancy")
    return (
      <div className="grid min-w-0 grid-cols-1 gap-3">
        <div className="flex flex-wrap gap-2">
          {pregnancyQuickOptions.map((option) => {
            const active = draft.pregnancyStatus.trim().toLowerCase() === option.toLowerCase();
            return (
              <button
                aria-pressed={active}
                className={cn(
                  "cursor-pointer rounded-full px-3.5 py-2 text-xs font-semibold transition-colors",
                  active
                    ? "bg-foreground text-background"
                    : "bg-foreground/[0.055] text-foreground hover:bg-foreground/10 dark:bg-white/[0.08]",
                  PRESSABLE,
                )}
                key={option}
                onClick={() => update("pregnancyStatus", active ? "" : option)}
                type="button"
              >
                {option}
              </button>
            );
          })}
        </div>
        <label className="grid gap-1.5 text-sm font-semibold text-muted-foreground">
          <span>Or enter a custom note (optional)</span>
          <input
            aria-label="Pregnancy status"
            className={AUTH_FIELD}
            maxLength={256}
            onChange={(event) => update("pregnancyStatus", event.target.value)}
            placeholder="e.g. Second trimester, postpartum, or leave blank"
            value={draft.pregnancyStatus}
          />
        </label>
      </div>
    );

  const heightFtIn = cmToFeetInches(draft.heightCm);
  const { bmr, tdee } = metabolicBaseline({
    weightKg: draft.weightKg,
    heightCm: draft.heightCm,
    dateOfBirth: draft.dateOfBirth,
    administrativeSex: draft.administrativeSex,
    pregnancyStatus: draft.pregnancyStatus,
  });

  const sections: Array<{
    title: string;
    items: Array<{ label: string; value: string; key: WizardStepKey; mono?: boolean }>;
  }> = [
    {
      title: "Identity & language",
      items: [
        { label: "Full name", value: draft.displayName, key: "name" },
        {
          label: "Preferred language",
          value: draft.preferredLanguage === "hi" ? "हिन्दी (Hindi)" : "English",
          key: "language",
        },
        {
          label: "Date of birth",
          value:
            age !== null
              ? `${formatProfileDate(draft.dateOfBirth)} (${age} yrs)`
              : formatProfileDate(draft.dateOfBirth),
          key: "dob",
        },
        {
          label: "Sex recorded for healthcare",
          value: draft.administrativeSex
            ? draft.administrativeSex[0]?.toUpperCase() + draft.administrativeSex.slice(1)
            : "—",
          key: "sex",
        },
      ],
    },
    {
      title: "Body measurements & baseline",
      items: [
        {
          label: "Height",
          value: heightFtIn ? `${draft.heightCm} cm (${heightFtIn.label})` : `${draft.heightCm} cm`,
          key: "height",
        },
        { label: "Weight", value: `${draft.weightKg} kg`, key: "weight" },
      ],
    },
    {
      title: "Contact, blood group & privacy",
      items: [
        { label: "Mobile number", value: draft.mobileNumber, key: "mobile", mono: true },
        { label: "Blood group", value: draft.bloodGroup, key: "bloodGroup" },
        {
          label: "Aadhaar number",
          value: maskedAadhaar(draft.aadhaarNumber.slice(-4)) || "Not provided",
          key: "aadhaar",
          mono: true,
        },
        ...(draft.administrativeSex === "female"
          ? [
              {
                label: "Pregnancy status",
                value: summaryValue(draft.pregnancyStatus),
                key: "pregnancy" as const,
              },
            ]
          : []),
      ],
    },
  ];

  return (
    <div className="wizard-review grid min-w-0 grid-cols-1 gap-4">
      {bmi !== null ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.06] px-4 py-3 text-xs">
          <span className="font-semibold text-emerald-900 dark:text-emerald-200">
            BMI {bmi.toFixed(1)}
            {bmr !== null && tdee !== null ? ` · BMR ${bmr} kcal · Est. TDEE ${tdee} kcal` : ""}
          </span>
          <span className="text-muted-foreground">Context only, not clinical advice</span>
        </div>
      ) : null}

      {sections.map((section) => (
        <section
          className="rounded-2xl border border-border/70 bg-background/60 px-4 py-1"
          key={section.title}
        >
          <p className="m-0 border-b border-border/60 py-2 font-mono text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
            {section.title}
          </p>
          <dl className="m-0 divide-y divide-border/60">
            {section.items.map((item) => (
              <div
                className="grid grid-cols-[minmax(0,0.85fr)_minmax(0,1.25fr)_auto] items-center gap-3 py-2.5"
                key={item.label}
              >
                <dt className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  {item.label}
                </dt>
                <dd
                  className={cn(
                    "m-0 min-w-0 text-sm font-medium break-words text-foreground",
                    item.mono && "font-mono",
                  )}
                >
                  {item.value}
                </dd>
                <button
                  className="cursor-pointer rounded-full px-2.5 py-1 text-xs font-semibold text-emerald-700 underline underline-offset-4 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/50"
                  onClick={() => jumpToStep(item.key)}
                  type="button"
                >
                  Edit
                </button>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
