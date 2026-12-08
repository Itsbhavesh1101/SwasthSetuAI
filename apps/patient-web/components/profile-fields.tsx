import type {
  BloodGroup,
  PatientProfile,
  PatientProfileSubmission,
} from "../lib/patient/contracts";

export const bloodGroupOptions: ReadonlyArray<{ label: string; value: BloodGroup }> = [
  { label: "A+", value: "A+" },
  { label: "A−", value: "A-" },
  { label: "B+", value: "B+" },
  { label: "B−", value: "B-" },
  { label: "AB+", value: "AB+" },
  { label: "AB−", value: "AB-" },
  { label: "O+", value: "O+" },
  { label: "O−", value: "O-" },
  { label: "Unknown", value: "UNKNOWN" },
];

export const pregnancyQuickOptions: ReadonlyArray<string> = [
  "Not pregnant",
  "Trying to conceive",
  "First trimester",
  "Second trimester",
  "Third trimester",
  "Postpartum / nursing",
];

export const countryDialOptions: ReadonlyArray<{ code: string; label: string; hint: string }> = [
  { code: "+91", label: "India (+91)", hint: "9876543210" },
  { code: "+1", label: "US / Canada (+1)", hint: "2025550143" },
  { code: "+44", label: "UK (+44)", hint: "7700900123" },
  { code: "+971", label: "UAE (+971)", hint: "501234567" },
  { code: "+65", label: "Singapore (+65)", hint: "81234567" },
];

export type ProfileDraft = {
  displayName: string;
  preferredLanguage: string;
  dateOfBirth: string;
  administrativeSex: string;
  heightCm: string;
  weightKg: string;
  mobileNumber: string;
  bloodGroup: BloodGroup | "";
  aadhaarNumber: string;
  pregnancyStatus: string;
  genderIdentity?: string;
  locationContext?: string;
};

export function profileDraft(profile: PatientProfile): ProfileDraft {
  const demographics = profile.demographics;
  return {
    displayName: profile.displayName ?? "",
    preferredLanguage: profile.preferredLanguage ?? "",
    dateOfBirth: demographics?.dateOfBirth ?? "",
    administrativeSex: demographics?.administrativeSex ?? "",
    heightCm:
      demographics?.heightCm !== null && demographics?.heightCm !== undefined
        ? String(demographics.heightCm)
        : "",
    weightKg:
      demographics?.weightKg !== null && demographics?.weightKg !== undefined
        ? String(demographics.weightKg)
        : "",
    mobileNumber: demographics?.mobileNumber ?? "",
    bloodGroup: demographics?.bloodGroup ?? "",
    aadhaarNumber: "",
    pregnancyStatus: demographics?.pregnancyStatus ?? "",
  };
}

export function maskedAadhaar(lastFour: string | null | undefined): string {
  if (!lastFour || !/^[0-9]{4}$/.test(lastFour)) return "";
  return `•••• •••• ${lastFour}`;
}

export function formatAadhaarGrouped(rawDigits: string): string {
  const digits = rawDigits.replace(/\D/g, "").slice(0, 12);
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ").trim();
}

export function normalizeMobileToE164(raw: string, defaultDialCode = "+91"): string {
  const stripped = raw.trim().replace(/[\s\-().]/g, "");
  if (!stripped) return "";
  if (stripped.startsWith("+")) return stripped;
  const digitsOnly = stripped.replace(/\D/g, "");
  if (!digitsOnly) return "";
  const trimmedZero = digitsOnly.replace(/^0+/, "");
  return `${defaultDialCode}${trimmedZero}`;
}

export function formatMobilePretty(e164: string | null | undefined): string {
  if (!e164) return "—";
  if (/^\+91[0-9]{10}$/.test(e164)) {
    return `+91 ${e164.slice(3, 8)} ${e164.slice(8)}`;
  }
  return e164;
}

export function cmToFeetInches(cmValue: string | number | null | undefined): {
  feet: number;
  inches: number;
  label: string;
} | null {
  const cm = typeof cmValue === "string" ? Number(cmValue) : cmValue;
  if (cm === null || cm === undefined || !Number.isFinite(cm) || cm < 30 || cm > 275) {
    return null;
  }
  const totalInches = Math.round(cm / 2.54);
  const feet = Math.floor(totalInches / 12);
  const inches = totalInches % 12;
  return { feet, inches, label: `${feet}'${inches}"` };
}

export function feetInchesToCm(feet: number, inches: number): number | null {
  if (!Number.isFinite(feet) || !Number.isFinite(inches) || feet < 0 || inches < 0) return null;
  const totalInches = feet * 12 + inches;
  if (totalInches <= 0) return null;
  return Number((totalInches * 2.54).toFixed(1));
}

export function formatProfileDate(value: string | null | undefined): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}

function nullable(value: string | undefined | null) {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed || null;
}

export function profileSubmission(
  profile: PatientProfile,
  draft: ProfileDraft,
): PatientProfileSubmission {
  const cleanAadhaar = draft.aadhaarNumber.replace(/\D/g, "");
  return {
    expectedUpdatedAt: profile.updatedAt,
    displayName: draft.displayName.trim(),
    preferredLanguage: nullable(draft.preferredLanguage),
    demographics: {
      dateOfBirth: nullable(draft.dateOfBirth),
      administrativeSex: nullable(draft.administrativeSex),
      genderIdentity: null,
      pregnancyStatus:
        draft.administrativeSex === "female" ? nullable(draft.pregnancyStatus) : null,
      locationContext: null,
      heightCm: Number(draft.heightCm),
      weightKg: Number(draft.weightKg),
      mobileNumber: nullable(draft.mobileNumber),
      bloodGroup: draft.bloodGroup || null,
      aadhaarNumber: cleanAadhaar || null,
    },
  };
}

export function calculatedAge(dateOfBirth: string, today = new Date()) {
  const birthDate = /^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)
    ? new Date(`${dateOfBirth}T00:00:00Z`)
    : null;
  if (!birthDate || Number.isNaN(birthDate.getTime())) return null;
  const [y, m, d] = dateOfBirth.split("-").map(Number);
  if (
    birthDate.getUTCFullYear() !== y ||
    birthDate.getUTCMonth() + 1 !== m ||
    birthDate.getUTCDate() !== d
  ) {
    return null;
  }
  const age =
    today.getUTCFullYear() -
    birthDate.getUTCFullYear() -
    (today.getUTCMonth() < birthDate.getUTCMonth() ||
    (today.getUTCMonth() === birthDate.getUTCMonth() && today.getUTCDate() < birthDate.getUTCDate())
      ? 1
      : 0);
  return age >= 0 && age <= 125 ? age : null;
}

export function calculatedBmi(heightCm: string | number | null, weightKg: string | number | null) {
  const height = typeof heightCm === "number" ? heightCm : Number(heightCm ?? "");
  const weight = typeof weightKg === "number" ? weightKg : Number(weightKg ?? "");
  return height >= 30 && height <= 275 && weight >= 1 && weight <= 700
    ? weight / (height / 100) ** 2
    : null;
}

export function bmiBandInfo(bmi: number | null): {
  label: string;
  toneClass: string;
  markerPercent: number;
} | null {
  if (bmi === null || !Number.isFinite(bmi)) return null;
  const clamped = Math.min(Math.max(bmi, 12), 40);
  const markerPercent = Math.round(((clamped - 12) / 28) * 100);
  if (bmi < 18.5) {
    return {
      label: "Below standard range",
      toneClass: "bg-sky-500/12 text-sky-800 dark:text-sky-300",
      markerPercent,
    };
  }
  if (bmi < 25) {
    return {
      label: "Balanced range",
      toneClass: "bg-emerald-500/12 text-emerald-800 dark:text-emerald-300",
      markerPercent,
    };
  }
  if (bmi < 30) {
    return {
      label: "Above standard range",
      toneClass: "bg-amber-500/12 text-amber-800 dark:text-amber-300",
      markerPercent,
    };
  }
  return {
    label: "Elevated range",
    toneClass: "bg-rose-500/12 text-rose-800 dark:text-rose-300",
    markerPercent,
  };
}

export function metabolicBaseline(params: {
  weightKg: number | string | null | undefined;
  heightCm: number | string | null | undefined;
  dateOfBirth: string | null | undefined;
  administrativeSex: string | null | undefined;
  pregnancyStatus?: string | null | undefined;
}) {
  const weight =
    typeof params.weightKg === "number" ? params.weightKg : Number(params.weightKg ?? "");
  const height =
    typeof params.heightCm === "number" ? params.heightCm : Number(params.heightCm ?? "");
  const age = calculatedAge(params.dateOfBirth ?? "");
  const validBody =
    Number.isFinite(weight) &&
    weight >= 1 &&
    weight <= 700 &&
    Number.isFinite(height) &&
    height >= 30 &&
    height <= 275;
  const bmr =
    validBody && age !== null
      ? Math.round(
          10 * weight + 6.25 * height - 5 * age + (params.administrativeSex === "male" ? 5 : -161),
        )
      : null;
  const tdee = bmr !== null ? Math.round(bmr * 1.55) : null;
  const caffeineCap = params.pregnancyStatus?.trim()
    ? 200
    : validBody
      ? Math.min(400, Math.max(100, Math.round(weight * 3)))
      : 400;
  return { bmr, tdee, caffeineCap, age };
}
