"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

import type {
  BloodGroup,
  PatientDemographics,
  PatientProfile,
  PatientProfileState,
  PatientProfileSubmission,
} from "../lib/patient/contracts";
import { cn } from "../lib/ui/utils";
import { DeleteAccountSection } from "./delete-account-dialog";
import { usePatientWorkspace } from "./patient-workspace-provider";
import { FlameIcon, PencilIcon, ShieldCheckIcon } from "./plate-icons";
import {
  bloodGroupOptions,
  bmiBandInfo,
  calculatedAge,
  calculatedBmi,
  cmToFeetInches,
  feetInchesToCm,
  formatMobilePretty,
  formatProfileDate,
  maskedAadhaar,
  metabolicBaseline,
  normalizeMobileToE164,
  pregnancyQuickOptions,
} from "./profile-fields";
import { ProfileSetupWizard } from "./profile-setup-wizard";
import {
  ErrorState,
  LoadingState,
  PLATE_PRIMARY_BUTTON,
  PLATE_SECONDARY_BUTTON,
} from "./ui-primitives";

const emptyDemographics: PatientDemographics = {
  dateOfBirth: null,
  administrativeSex: null,
  genderIdentity: null,
  pregnancyStatus: null,
  locationContext: null,
  heightCm: null,
  weightKg: null,
  bmi: null,
  mobileNumber: null,
  bloodGroup: null,
  aadhaarLastFour: null,
};

const FIELD_INPUT =
  "min-h-11 w-full rounded-xl border border-input bg-background px-3.5 py-2 text-sm text-foreground outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20";

function optional(data: FormData, name: string) {
  const value = String(data.get(name) ?? "").trim();
  return value || null;
}

async function requestProfile() {
  const result = await fetch("/api/patient/profile", { cache: "no-store" });
  return { result, data: (await result.json()) as PatientProfileState };
}

export function ProfileForm() {
  const workspace = usePatientWorkspace();
  const initialCachedProfile = workspace?.getCached<PatientProfile>("profile");
  const [profile, setProfile] = useState<PatientProfile | undefined>(initialCachedProfile);
  const [anonymous, setAnonymous] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [heightUnit, setHeightUnit] = useState<"cm" | "ftin">("cm");

  const [dateOfBirth, setDateOfBirth] = useState(
    () => initialCachedProfile?.demographics?.dateOfBirth ?? "",
  );
  const [heightCm, setHeightCm] = useState(() =>
    initialCachedProfile?.demographics?.heightCm !== null &&
    initialCachedProfile?.demographics?.heightCm !== undefined
      ? String(initialCachedProfile.demographics.heightCm)
      : "",
  );
  const [weightKg, setWeightKg] = useState(() =>
    initialCachedProfile?.demographics?.weightKg !== null &&
    initialCachedProfile?.demographics?.weightKg !== undefined
      ? String(initialCachedProfile.demographics.weightKg)
      : "",
  );
  const [selectedSex, setSelectedSex] = useState(
    () => initialCachedProfile?.demographics?.administrativeSex ?? "",
  );
  const [mobileInput, setMobileInput] = useState(
    () => initialCachedProfile?.demographics?.mobileNumber ?? "",
  );
  const [pregnancyStatusInput, setPregnancyStatusInput] = useState(
    () => initialCachedProfile?.demographics?.pregnancyStatus ?? "",
  );

  function syncProfileState(loadedProfile: PatientProfile) {
    setProfile(loadedProfile);
    workspace?.setCached("profile", loadedProfile);
    setDateOfBirth(loadedProfile.demographics?.dateOfBirth ?? "");
    setHeightCm(
      loadedProfile.demographics?.heightCm !== null &&
        loadedProfile.demographics?.heightCm !== undefined
        ? String(loadedProfile.demographics.heightCm)
        : "",
    );
    setWeightKg(
      loadedProfile.demographics?.weightKg !== null &&
        loadedProfile.demographics?.weightKg !== undefined
        ? String(loadedProfile.demographics.weightKg)
        : "",
    );
    setSelectedSex(loadedProfile.demographics?.administrativeSex ?? "");
    setMobileInput(loadedProfile.demographics?.mobileNumber ?? "");
    setPregnancyStatusInput(loadedProfile.demographics?.pregnancyStatus ?? "");
  }

  async function load() {
    try {
      const { result, data } = await requestProfile();
      if (result.status === 401 || data.state === "ANONYMOUS") {
        setAnonymous(true);
        return;
      }
      if (!result.ok || data.state !== "AUTHENTICATED") throw new Error("profile unavailable");
      syncProfileState(data.profile);
    } catch {
      setFailed(true);
    }
  }

  useEffect(() => {
    let active = true;
    void requestProfile()
      .then(({ result, data }) => {
        if (!active) return;
        if (result.status === 401 || data.state === "ANONYMOUS") {
          setAnonymous(true);
        } else if (!result.ok || data.state !== "AUTHENTICATED") {
          setFailed(true);
        } else {
          setProfile(data.profile);
          workspace?.setCached("profile", data.profile);
          setDateOfBirth(data.profile.demographics?.dateOfBirth ?? "");
          setHeightCm(
            data.profile.demographics?.heightCm !== null &&
              data.profile.demographics?.heightCm !== undefined
              ? String(data.profile.demographics.heightCm)
              : "",
          );
          setWeightKg(
            data.profile.demographics?.weightKg !== null &&
              data.profile.demographics?.weightKg !== undefined
              ? String(data.profile.demographics.weightKg)
              : "",
          );
          setSelectedSex(data.profile.demographics?.administrativeSex ?? "");
          setMobileInput(data.profile.demographics?.mobileNumber ?? "");
          setPregnancyStatusInput(data.profile.demographics?.pregnancyStatus ?? "");
        }
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [workspace]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile || busy) return;
    const data = new FormData(event.currentTarget);
    const displayName = String(data.get("displayName") ?? "").trim();
    const preferredLanguage = optional(data, "preferredLanguage");
    const dobValue = optional(data, "dateOfBirth");
    const administrativeSex = optional(data, "administrativeSex");
    const numericHeight = Number(heightCm);
    const numericWeight = Number(weightKg);
    const rawMobile = String(data.get("mobileNumber") ?? mobileInput).trim();
    const normalizedMobile = normalizeMobileToE164(rawMobile);
    const bloodGroupValue = optional(data, "bloodGroup") as BloodGroup | null;
    const rawAadhaar = String(data.get("aadhaarNumber") ?? "").trim();
    const cleanAadhaar = rawAadhaar.replace(/\D/g, "");

    if (!displayName || displayName.length > 120) {
      setErrorMessage("Enter your full name (up to 120 characters).");
      return;
    }
    if (!dobValue || calculatedAge(dobValue) === null) {
      setErrorMessage("Enter a valid date of birth.");
      return;
    }
    if (!administrativeSex) {
      setErrorMessage("Choose the sex recorded for healthcare.");
      return;
    }
    if (
      !heightCm.trim() ||
      !Number.isFinite(numericHeight) ||
      numericHeight < 30 ||
      numericHeight > 275
    ) {
      setErrorMessage("Enter a valid height between 30 and 275 cm.");
      return;
    }
    if (
      !weightKg.trim() ||
      !Number.isFinite(numericWeight) ||
      numericWeight < 1 ||
      numericWeight > 700
    ) {
      setErrorMessage("Enter a valid weight between 1 and 700 kg.");
      return;
    }
    if (!/^\+[1-9][0-9]{6,14}$/.test(normalizedMobile)) {
      setErrorMessage(
        "Enter a valid 10-digit mobile number or international format (e.g. +919876543210).",
      );
      return;
    }
    if (!bloodGroupValue) {
      setErrorMessage("Choose your blood group or Unknown.");
      return;
    }
    if (rawAadhaar && !/^[0-9]{12}$/.test(cleanAadhaar)) {
      setErrorMessage("If replacing your Aadhaar number, enter all 12 digits.");
      return;
    }

    const payload: PatientProfileSubmission = {
      expectedUpdatedAt: profile.updatedAt,
      preferredLanguage,
      displayName,
      demographics: {
        dateOfBirth: dobValue,
        administrativeSex,
        genderIdentity: null,
        pregnancyStatus:
          administrativeSex === "female" ? pregnancyStatusInput.trim() || null : null,
        locationContext: null,
        heightCm: numericHeight,
        weightKg: numericWeight,
        mobileNumber: normalizedMobile,
        bloodGroup: bloodGroupValue,
        aadhaarNumber: cleanAadhaar || null,
      },
    };
    setBusy(true);
    setMessage("");
    setErrorMessage("");
    try {
      const result = await fetch("/api/patient/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const response = (await result.json()) as PatientProfileState;
      if (!result.ok || response.state !== "AUTHENTICATED") {
        setErrorMessage(
          result.status === 409
            ? "Your profile changed elsewhere. Reload the page before trying again."
            : "Your details could not be saved. Please try again.",
        );
        if (result.status !== 409) void load();
        return;
      }
      syncProfileState(response.profile);
      workspace?.invalidateCached("symptom:bootstrap", "ayurvedic:");
      void workspace?.refreshAccount();
      setIsEditing(false);
      setMessage("Your profile details have been updated.");
    } catch {
      setErrorMessage("Your details could not be saved. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (anonymous)
    return (
      <section className="panel space-y-4 rounded-3xl bg-card p-6 shadow-xs ring-1 ring-border/70">
        <div className="space-y-1">
          <h2 className="font-display-sn text-xl font-bold">Sign in to edit your profile</h2>
          <p className="text-sm text-muted-foreground">
            Your personal details are protected by your patient account.
          </p>
        </div>
        <Link
          className={cn("action-link action-link--primary", PLATE_PRIMARY_BUTTON, "w-fit")}
          href="/login"
        >
          Sign in <span aria-hidden="true">→</span>
        </Link>
      </section>
    );

  if (failed)
    return (
      <ErrorState
        onRetry={() => {
          setFailed(false);
          void load();
        }}
      />
    );

  if (!profile) return <LoadingState label="Loading your personal details." />;
  if (!profile.profileComplete) return <ProfileSetupWizard profile={profile} />;

  const demographics = profile.demographics ?? emptyDemographics;
  const bmi = calculatedBmi(heightCm, weightKg);
  const bmiBand = bmiBandInfo(bmi);
  const age = calculatedAge(dateOfBirth);
  const editFtIn = cmToFeetInches(heightCm);
  const editBaseline = metabolicBaseline({
    weightKg,
    heightCm,
    dateOfBirth,
    administrativeSex: selectedSex,
    pregnancyStatus: selectedSex === "female" ? pregnancyStatusInput : null,
  });

  if (!isEditing) {
    const lockedAge = calculatedAge(demographics.dateOfBirth ?? "");
    const lockedHeightFtIn = cmToFeetInches(demographics.heightCm);
    const lockedBmiNumeric =
      demographics.bmi !== null && demographics.bmi !== undefined
        ? Number(demographics.bmi)
        : calculatedBmi(demographics.heightCm, demographics.weightKg);
    const lockedBmi = lockedBmiNumeric !== null ? lockedBmiNumeric.toFixed(1) : null;
    const lockedBand = bmiBandInfo(lockedBmiNumeric);
    const {
      bmr: lockedBmr,
      tdee: lockedTdee,
      caffeineCap: lockedCaffeineCap,
    } = metabolicBaseline({
      weightKg: demographics.weightKg,
      heightCm: demographics.heightCm,
      dateOfBirth: demographics.dateOfBirth,
      administrativeSex: demographics.administrativeSex,
      pregnancyStatus: demographics.pregnancyStatus,
    });

    return (
      <article className="panel profile-view plate-rise space-y-6 rounded-3xl bg-card p-5 shadow-xs ring-1 ring-border/70 sm:p-6">
        <div className="profile-view-header flex flex-wrap items-start justify-between gap-4 border-b border-border/70 pb-5">
          <div className="space-y-1">
            <p className="font-mono text-[11px] font-medium tracking-[0.12em] text-emerald-700 uppercase dark:text-emerald-400">
              Patient profile
            </p>
            <h2 className="font-display-sn text-2xl font-extrabold tracking-tight text-foreground">
              {profile.displayName || "Personal details"}
            </h2>
            <p className="profile-subtitle m-0 text-sm text-muted-foreground">
              Your basic health profile details are saved and locked.
            </p>
          </div>
          <button
            className={cn(
              "button button--secondary edit-profile-button cursor-pointer",
              PLATE_SECONDARY_BUTTON,
            )}
            onClick={() => {
              syncProfileState(profile);
              setIsEditing(true);
              setMessage("");
              setErrorMessage("");
            }}
            type="button"
          >
            <PencilIcon className="size-4 text-muted-foreground" />
            <span>Edit details</span>
          </button>
        </div>

        {/* Highlights Strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl bg-muted/50 p-4 ring-1 ring-border/50">
            <span className="block font-mono text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
              Age
            </span>
            <span className="font-display-sn mt-1 block text-xl font-bold tracking-tight text-foreground tabular-nums">
              {lockedAge !== null ? `${lockedAge} yrs` : "—"}
            </span>
          </div>
          <div className="rounded-2xl bg-muted/50 p-4 ring-1 ring-border/50">
            <span className="block font-mono text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
              Height
            </span>
            <span className="font-display-sn mt-1 block text-xl font-bold tracking-tight text-foreground tabular-nums">
              {demographics.heightCm ? `${demographics.heightCm} cm` : "—"}
            </span>
            {lockedHeightFtIn ? (
              <span className="mt-0.5 block font-mono text-[11px] font-medium text-muted-foreground">
                {lockedHeightFtIn.feet} ft {lockedHeightFtIn.inches} in
              </span>
            ) : null}
          </div>
          <div className="rounded-2xl bg-muted/50 p-4 ring-1 ring-border/50">
            <span className="block font-mono text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
              Weight
            </span>
            <span className="font-display-sn mt-1 block text-xl font-bold tracking-tight text-foreground tabular-nums">
              {demographics.weightKg ? `${demographics.weightKg} kg` : "—"}
            </span>
          </div>
          <div className="rounded-2xl bg-emerald-500/[0.08] p-4 ring-1 ring-emerald-500/20">
            <span className="block font-mono text-[11px] font-medium tracking-wider text-emerald-700 uppercase dark:text-emerald-300">
              BMI (calc)
            </span>
            <span className="font-display-sn mt-1 block text-xl font-bold tracking-tight text-foreground tabular-nums">
              {lockedBmi ?? "—"}
            </span>
            {lockedBand ? (
              <span className="mt-0.5 block text-[11px] font-medium text-emerald-800/80 dark:text-emerald-200/80">
                {lockedBand.label}
              </span>
            ) : null}
          </div>
        </div>

        {/* Full Locked Details Bento */}
        <div className="profile-detail-grid grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="profile-detail-item flex flex-col gap-1 rounded-2xl bg-background p-4 ring-1 ring-border/70">
            <span className="profile-detail-label font-mono text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
              Full name
            </span>
            <span className="profile-detail-value text-[15px] font-semibold text-foreground">
              {profile.displayName || "—"}
            </span>
          </div>

          <div className="profile-detail-item flex flex-col gap-1 rounded-2xl bg-background p-4 ring-1 ring-border/70">
            <span className="profile-detail-label font-mono text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
              Preferred language
            </span>
            <span className="profile-detail-value text-[15px] font-semibold text-foreground">
              {profile.preferredLanguage === "hi"
                ? "हिन्दी (Hindi)"
                : profile.preferredLanguage === "en"
                  ? "English"
                  : "No preference"}
            </span>
          </div>

          <div className="profile-detail-item flex flex-col gap-1 rounded-2xl bg-background p-4 ring-1 ring-border/70">
            <span className="profile-detail-label font-mono text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
              Date of birth
            </span>
            <span className="profile-detail-value text-[15px] font-semibold text-foreground">
              {formatProfileDate(demographics.dateOfBirth)}
              {lockedAge !== null ? ` (${lockedAge} years old)` : ""}
            </span>
          </div>

          <div className="profile-detail-item flex flex-col gap-1 rounded-2xl bg-background p-4 ring-1 ring-border/70">
            <span className="profile-detail-label font-mono text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
              Sex recorded for healthcare
            </span>
            <span className="profile-detail-value text-[15px] font-semibold text-foreground">
              {demographics.administrativeSex
                ? demographics.administrativeSex.charAt(0).toUpperCase() +
                  demographics.administrativeSex.slice(1)
                : "—"}
            </span>
          </div>

          <div className="profile-detail-item flex flex-col gap-1 rounded-2xl bg-background p-4 ring-1 ring-border/70">
            <span className="profile-detail-label font-mono text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
              Height
            </span>
            <span className="profile-detail-value text-[15px] font-semibold text-foreground">
              {demographics.heightCm
                ? `${demographics.heightCm} cm${lockedHeightFtIn ? ` (${lockedHeightFtIn.label})` : ""}`
                : "—"}
            </span>
          </div>

          <div className="profile-detail-item flex flex-col gap-1 rounded-2xl bg-background p-4 ring-1 ring-border/70">
            <span className="profile-detail-label font-mono text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
              Weight
            </span>
            <span className="profile-detail-value text-[15px] font-semibold text-foreground">
              {demographics.weightKg ? `${demographics.weightKg} kg` : "—"}
            </span>
          </div>

          <div className="profile-detail-item flex flex-col gap-1 rounded-2xl bg-background p-4 ring-1 ring-border/70">
            <span className="profile-detail-label font-mono text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
              BMI (calculated)
            </span>
            <span className="profile-detail-value text-[15px] font-semibold text-foreground">
              {lockedBmi ?? "—"}
            </span>
          </div>

          <div className="profile-detail-item flex flex-col gap-1 rounded-2xl bg-background p-4 ring-1 ring-border/70">
            <span className="profile-detail-label font-mono text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
              Mobile number
            </span>
            <span className="profile-detail-value font-mono text-[15px] font-semibold text-foreground">
              {formatMobilePretty(demographics.mobileNumber)}
            </span>
          </div>

          <div className="profile-detail-item flex flex-col gap-1 rounded-2xl bg-background p-4 ring-1 ring-border/70">
            <span className="profile-detail-label font-mono text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
              Blood group
            </span>
            <span className="profile-detail-value text-[15px] font-semibold text-foreground">
              {demographics.bloodGroup ? (
                <span className="inline-flex rounded-full bg-rose-500/10 px-2.5 py-0.5 text-sm font-bold text-rose-700 dark:text-rose-300">
                  {demographics.bloodGroup}
                </span>
              ) : (
                "—"
              )}
            </span>
          </div>

          <div className="profile-detail-item flex flex-col gap-1 rounded-2xl bg-background p-4 ring-1 ring-border/70">
            <span className="profile-detail-label font-mono text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
              Aadhaar number
            </span>
            <span className="profile-detail-value font-mono text-[15px] font-semibold tracking-wider text-foreground">
              {maskedAadhaar(demographics.aadhaarLastFour) || "Not provided"}
            </span>
          </div>

          {demographics.administrativeSex === "female" && demographics.pregnancyStatus ? (
            <div className="profile-detail-item flex flex-col gap-1 rounded-2xl bg-background p-4 ring-1 ring-border/70 sm:col-span-2">
              <span className="profile-detail-label font-mono text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
                Pregnancy status
              </span>
              <span className="profile-detail-value text-[15px] font-semibold text-foreground">
                {demographics.pregnancyStatus}
              </span>
            </div>
          ) : null}
        </div>

        {/* Linked SwasthyaSetu Fitness & Metabolic Targets Card */}
        <section
          aria-labelledby="profile-fitness-heading"
          className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-emerald-500/[0.06] p-4 ring-1 ring-emerald-500/20"
        >
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-600/10 text-emerald-700 dark:text-emerald-300">
              <FlameIcon className="size-5" />
            </span>
            <div className="space-y-1">
              <h3
                className="font-display-sn m-0 text-sm font-bold text-foreground"
                id="profile-fitness-heading"
              >
                SwasthyaSetu Fitness &amp; Metabolic Baseline
              </h3>
              <p className="m-0 font-mono text-xs text-muted-foreground tabular-nums">
                {lockedBmr !== null && lockedTdee !== null
                  ? `BMR ${lockedBmr} kcal · Baseline TDEE ${lockedTdee} kcal · EFSA Caffeine cap ${lockedCaffeineCap} mg/day`
                  : "Add height, weight, and date of birth to personalize your daily BMR, TDEE, and EFSA caffeine limits."}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              className={cn(
                "button button--secondary min-h-9 px-3.5 py-1.5 text-xs",
                PLATE_SECONDARY_BUTTON,
              )}
              href="/fitness"
            >
              Open Fitness Tracker
            </Link>
            <Link
              className={cn(
                "button button--primary min-h-9 px-3.5 py-1.5 text-xs",
                PLATE_PRIMARY_BUTTON,
              )}
              href="/fitness/tools"
            >
              Configure targets →
            </Link>
          </div>
        </section>

        <DeleteAccountSection />

        {message ? (
          <p
            aria-live="polite"
            className="form-message rounded-2xl bg-emerald-500/10 px-4 py-3 text-sm font-semibold text-emerald-800 dark:text-emerald-300"
          >
            {message}
          </p>
        ) : null}
      </article>
    );
  }

  return (
    <form
      className="profile-form panel plate-rise space-y-6 rounded-3xl bg-card p-5 shadow-xs ring-1 ring-border/70 sm:p-6"
      noValidate
      onSubmit={submit}
    >
      <header className="form-heading profile-edit-header flex items-start justify-between gap-4 border-b border-border/70 pb-4">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-mono text-[11px] font-medium tracking-[0.12em] text-emerald-700 uppercase dark:text-emerald-400">
            Profile settings
          </p>
          <h2 className="font-display-sn text-2xl font-bold tracking-tight text-foreground">
            Edit your personal details
          </h2>
          <p className="m-0 text-sm text-muted-foreground">
            Keep your identity, measurements, and contact details up to date across SwasthyaSetu.
          </p>
        </div>
        <button
          className={cn("button button--secondary shrink-0 cursor-pointer", PLATE_SECONDARY_BUTTON)}
          onClick={() => {
            setIsEditing(false);
            setMessage("");
            setErrorMessage("");
          }}
          type="button"
        >
          Cancel
        </button>
      </header>

      {/* 1. Identity & Language */}
      <section className="space-y-4 rounded-2xl border border-border/70 bg-background/60 p-4 sm:p-5">
        <div className="border-b border-border/60 pb-2.5">
          <p className="m-0 font-mono text-[10px] font-semibold tracking-wider text-emerald-700 uppercase dark:text-emerald-400">
            1 · Identity &amp; Language
          </p>
          <h3 className="mt-0.5 text-sm font-bold text-foreground">
            Personal identity &amp; baseline
          </h3>
        </div>
        <div className="form-grid grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-semibold text-foreground">
            <span>Full name</span>
            <input
              autoComplete="name"
              className={FIELD_INPUT}
              defaultValue={profile.displayName ?? ""}
              maxLength={120}
              name="displayName"
              required
            />
          </label>
          <label className="grid gap-1.5 text-sm font-semibold text-foreground">
            <span>Preferred language</span>
            <select
              className={FIELD_INPUT}
              defaultValue={profile.preferredLanguage ?? ""}
              name="preferredLanguage"
            >
              <option value="">No preference</option>
              <option value="en">English</option>
              <option value="hi">हिन्दी (Hindi)</option>
            </select>
          </label>
          <label className="grid gap-1.5 text-sm font-semibold text-foreground">
            <span>Date of birth</span>
            <input
              className={FIELD_INPUT}
              max={new Date().toISOString().slice(0, 10)}
              name="dateOfBirth"
              onChange={(event) => setDateOfBirth(event.target.value)}
              required
              type="date"
              value={dateOfBirth}
            />
          </label>
          <label className="grid gap-1.5 text-sm font-semibold text-foreground">
            <span>Age (calculated)</span>
            <output className="calculated-field flex min-h-11 items-center rounded-xl bg-muted/60 px-3.5 py-2 font-mono text-sm font-semibold text-foreground ring-1 ring-border/60">
              {age === null || age < 0 ? "—" : `${age} years`}
            </output>
          </label>
          <label className="grid gap-1.5 text-sm font-semibold text-foreground sm:col-span-2">
            <span>Sex recorded for healthcare</span>
            <select
              className={FIELD_INPUT}
              name="administrativeSex"
              onChange={(event) => setSelectedSex(event.target.value)}
              required
              value={selectedSex}
            >
              <option disabled value="">
                Select an option
              </option>
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="intersex">Intersex</option>
              <option value="other">Other</option>
            </select>
          </label>
        </div>
      </section>

      {/* 2. Body Measurements & Metabolic Context */}
      <section className="space-y-4 rounded-2xl border border-border/70 bg-background/60 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2.5">
          <div>
            <p className="m-0 font-mono text-[10px] font-semibold tracking-wider text-emerald-700 uppercase dark:text-emerald-400">
              2 · Body Measurements
            </p>
            <h3 className="mt-0.5 text-sm font-bold text-foreground">
              Height, weight &amp; live metabolic context
            </h3>
          </div>
          <div
            aria-label="Height unit"
            className="inline-flex rounded-full bg-muted/70 p-0.5 ring-1 ring-border/70"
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

        <div className="form-grid grid grid-cols-1 gap-4 sm:grid-cols-2">
          {heightUnit === "cm" ? (
            <label className="grid gap-1.5 text-sm font-semibold text-foreground">
              <span>Height (cm)</span>
              <input
                className={FIELD_INPUT}
                inputMode="decimal"
                max={275}
                min={30}
                name="heightCm"
                onChange={(event) => setHeightCm(event.target.value)}
                required
                step="0.1"
                type="number"
                value={heightCm}
              />
              <small className="text-xs font-normal text-muted-foreground">
                {editFtIn
                  ? `Equivalent to ${editFtIn.feet} ft ${editFtIn.inches} in`
                  : "Range: 30–275 cm"}
              </small>
            </label>
          ) : (
            <div className="grid gap-1.5 text-sm font-semibold text-foreground">
              <span>Height (ft · in)</span>
              <input name="heightCm" type="hidden" value={heightCm} />
              <div className="grid grid-cols-2 gap-2">
                <label className="flex items-center gap-1.5">
                  <input
                    aria-label="Height feet"
                    className={FIELD_INPUT}
                    max={8}
                    min={1}
                    onChange={(event) => {
                      const f = Math.min(8, Math.max(1, Number(event.target.value) || 0));
                      const cm = feetInchesToCm(f, editFtIn?.inches ?? 0);
                      if (cm !== null) setHeightCm(String(cm));
                    }}
                    type="number"
                    value={editFtIn ? editFtIn.feet : ""}
                  />
                  <span className="font-mono text-xs text-muted-foreground">ft</span>
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    aria-label="Height inches"
                    className={FIELD_INPUT}
                    max={11}
                    min={0}
                    onChange={(event) => {
                      const inc = Math.min(11, Math.max(0, Number(event.target.value) || 0));
                      const cm = feetInchesToCm(editFtIn?.feet ?? 5, inc);
                      if (cm !== null) setHeightCm(String(cm));
                    }}
                    type="number"
                    value={editFtIn ? editFtIn.inches : ""}
                  />
                  <span className="font-mono text-xs text-muted-foreground">in</span>
                </label>
              </div>
              <small className="text-xs font-normal text-muted-foreground">
                {heightCm ? `Synced to ${heightCm} cm` : "Enter feet and inches"}
              </small>
            </div>
          )}

          <label className="grid gap-1.5 text-sm font-semibold text-foreground">
            <span>Weight (kg)</span>
            <input
              className={FIELD_INPUT}
              inputMode="decimal"
              max={700}
              min={1}
              name="weightKg"
              onChange={(event) => setWeightKg(event.target.value)}
              required
              step="0.1"
              type="number"
              value={weightKg}
            />
            <small className="text-xs font-normal text-muted-foreground">Range: 1–700 kg</small>
          </label>

          <label className="grid gap-1.5 text-sm font-semibold text-foreground">
            <span>BMI (calculated)</span>
            <output className="calculated-field flex min-h-11 items-center justify-between gap-2 rounded-xl bg-emerald-500/10 px-3.5 py-2 font-mono text-sm font-semibold text-emerald-800 ring-1 ring-emerald-500/25 dark:text-emerald-300">
              <span>{bmi === null ? "—" : bmi.toFixed(1)}</span>
              {bmiBand ? (
                <span className="font-sans text-xs font-medium opacity-85">{bmiBand.label}</span>
              ) : null}
            </output>
            <small className="text-xs font-normal text-muted-foreground">
              For profile context only; this is not a diagnosis.
            </small>
          </label>

          <div className="grid gap-1.5 text-sm font-semibold text-foreground">
            <span>Live metabolic baseline</span>
            <div className="flex min-h-11 items-center rounded-xl bg-muted/60 px-3.5 py-2 font-mono text-xs font-medium text-muted-foreground ring-1 ring-border/60">
              {editBaseline.bmr !== null && editBaseline.tdee !== null
                ? `BMR ${editBaseline.bmr} kcal · Est. TDEE ${editBaseline.tdee} kcal`
                : "Enter age, height & weight to preview"}
            </div>
            <small className="text-xs font-normal text-muted-foreground">
              Updates Fitness Tracker goals automatically on save.
            </small>
          </div>
        </div>
      </section>

      {/* 3. Contact, Blood Group & Maternal Context */}
      <section className="space-y-4 rounded-2xl border border-border/70 bg-background/60 p-4 sm:p-5">
        <div className="border-b border-border/60 pb-2.5">
          <p className="m-0 font-mono text-[10px] font-semibold tracking-wider text-emerald-700 uppercase dark:text-emerald-400">
            3 · Contact &amp; Clinical Reference
          </p>
          <h3 className="mt-0.5 text-sm font-bold text-foreground">
            Contact details, blood group &amp; safety filters
          </h3>
        </div>
        <div className="form-grid grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-semibold text-foreground">
            <span>Mobile number</span>
            <input
              autoComplete="tel"
              className={cn(FIELD_INPUT, "font-mono")}
              inputMode="tel"
              maxLength={20}
              name="mobileNumber"
              onChange={(event) => setMobileInput(event.target.value)}
              placeholder="+919876543210 or 9876543210"
              required
              type="tel"
              value={mobileInput}
            />
            <small className="text-xs font-normal text-muted-foreground">
              10-digit Indian numbers are saved with +91 automatically. Not used for OTP.
            </small>
          </label>
          <label className="grid gap-1.5 text-sm font-semibold text-foreground">
            <span>Blood group</span>
            <select
              className={FIELD_INPUT}
              defaultValue={demographics.bloodGroup ?? ""}
              name="bloodGroup"
              required
            >
              <option disabled value="">
                Choose a blood group
              </option>
              {bloodGroupOptions.map(({ label, value }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <small className="text-xs font-normal text-muted-foreground">
              Self-reported only. Do not rely on this for emergency decisions.
            </small>
          </label>
          {selectedSex === "female" ? (
            <div className="grid gap-2 sm:col-span-2">
              <div className="flex flex-wrap gap-1.5">
                {pregnancyQuickOptions.map((option) => {
                  const active = pregnancyStatusInput.trim().toLowerCase() === option.toLowerCase();
                  return (
                    <button
                      aria-pressed={active}
                      className={cn(
                        "cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                        active
                          ? "bg-foreground text-background"
                          : "bg-muted text-foreground hover:bg-muted/80",
                      )}
                      key={option}
                      onClick={() => setPregnancyStatusInput(active ? "" : option)}
                      type="button"
                    >
                      {option}
                    </button>
                  );
                })}
              </div>
              <label className="grid gap-1.5 text-sm font-semibold text-foreground">
                <span>Pregnancy status (optional)</span>
                <input
                  className={FIELD_INPUT}
                  maxLength={256}
                  name="pregnancyStatus"
                  onChange={(event) => setPregnancyStatusInput(event.target.value)}
                  placeholder="Optional maternal note or select a quick tag above"
                  value={pregnancyStatusInput}
                />
              </label>
            </div>
          ) : null}
        </div>
      </section>

      {/* 4. Identity Privacy */}
      <section className="space-y-3 rounded-2xl border border-border/70 bg-background/60 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2.5">
          <div>
            <p className="m-0 font-mono text-[10px] font-semibold tracking-wider text-emerald-700 uppercase dark:text-emerald-400">
              4 · Identity Privacy
            </p>
            <h3 className="mt-0.5 text-sm font-bold text-foreground">Masked Aadhaar reference</h3>
          </div>
          {demographics.aadhaarLastFour ? (
            <span className="shrink-0 whitespace-nowrap rounded-full bg-emerald-500/12 px-3 py-1 font-mono text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              Current: {maskedAadhaar(demographics.aadhaarLastFour)}
            </span>
          ) : null}
        </div>
        <label className="grid gap-1.5 text-sm font-semibold text-foreground">
          <span>Replace Aadhaar number (optional)</span>
          <input
            autoComplete="off"
            className={cn(FIELD_INPUT, "font-mono")}
            inputMode="numeric"
            maxLength={14}
            name="aadhaarNumber"
            placeholder="Enter 12 digits to update"
            type="text"
          />
          <small className="flex items-center gap-1.5 text-xs font-normal text-muted-foreground">
            <ShieldCheckIcon className="size-3.5 shrink-0 text-emerald-700 dark:text-emerald-300" />
            <span>Only the final 4 digits are stored locally as a masked reference.</span>
          </small>
        </label>
      </section>

      {errorMessage ? (
        <p
          className="form-summary rounded-2xl bg-rose-600/10 px-4 py-3 text-sm font-medium text-rose-700 dark:text-rose-300"
          role="alert"
        >
          {errorMessage}
        </p>
      ) : null}

      {message ? (
        <p
          aria-live="polite"
          className="form-message rounded-2xl bg-emerald-500/10 px-4 py-3 text-sm font-semibold text-emerald-800 dark:text-emerald-300"
        >
          {message}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-3 pt-1">
        <button
          className={cn("button button--primary cursor-pointer", PLATE_PRIMARY_BUTTON)}
          disabled={busy}
          type="submit"
        >
          {busy ? "Saving…" : "Save details"}
        </button>
        <button
          className={cn("button button--secondary cursor-pointer", PLATE_SECONDARY_BUTTON)}
          onClick={() => {
            setIsEditing(false);
            setMessage("");
            setErrorMessage("");
          }}
          type="button"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
