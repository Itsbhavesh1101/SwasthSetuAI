export const CAFFEINE_REFERENCES_MG = { occasion: 200, daily: 400 } as const;

export const CAFFEINE_INPUT_FIELDS = [
  "mgPerServing",
  "servings",
  "otherOccasionMg",
  "otherTodayMg",
] as const;

type CaffeineField = (typeof CAFFEINE_INPUT_FIELDS)[number];

export type CaffeineIntakeInputs = Record<CaffeineField, string>;

export type CaffeineIntakeResult =
  | { status: "empty" }
  | { status: "invalid"; fields: CaffeineField[] }
  | { status: "overflow" }
  | { status: "ready"; occasionMg: number; todayMg: number };

export const CAFFEINE_DRINK_PRESETS = [
  { label: "Filter Coffee", mgPerServing: "95", subtitle: "240 ml mug" },
  { label: "Masala Chai", mgPerServing: "45", subtitle: "180 ml cup" },
  { label: "Single Espresso", mgPerServing: "64", subtitle: "30 ml shot" },
  { label: "Double Latte", mgPerServing: "128", subtitle: "350 ml glass" },
  { label: "Green Tea", mgPerServing: "29", subtitle: "240 ml cup" },
  { label: "Cold Brew", mgPerServing: "185", subtitle: "350 ml tall" },
  { label: "Energy Drink", mgPerServing: "80", subtitle: "250 ml can" },
  { label: "Dark Chocolate", mgPerServing: "23", subtitle: "30 g square" },
] as const;

const INPUT_SCALE = 100;
const TOTAL_SCALE = INPUT_SCALE * INPUT_SCALE;

/** Convert decimals into integer hundredths so blank stays distinct from zero. */
function readHundredths(value: string): number | null | undefined {
  const decimal = value.trim().replace(",", ".");
  if (decimal === "") return undefined;
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(decimal)) return null;
  const [whole, fraction = ""] = decimal.split(".");
  const hundredths = Number(whole) * INPUT_SCALE + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(hundredths) ? hundredths : null;
}

export function calculateCaffeineIntake(inputs: CaffeineIntakeInputs): CaffeineIntakeResult {
  const amounts = {
    mgPerServing: readHundredths(inputs.mgPerServing),
    servings: readHundredths(inputs.servings),
    otherOccasionMg: readHundredths(inputs.otherOccasionMg),
    otherTodayMg: readHundredths(inputs.otherTodayMg),
  };
  const { mgPerServing, servings, otherOccasionMg, otherTodayMg } = amounts;
  const fields = CAFFEINE_INPUT_FIELDS.filter((field) => amounts[field] === null);
  if (fields.length > 0) return { status: "invalid", fields };
  if (mgPerServing == null || servings == null) return { status: "empty" };
  const occasion = mgPerServing * servings + (otherOccasionMg ?? 0) * INPUT_SCALE;
  const today = occasion + (otherTodayMg ?? 0) * INPUT_SCALE;
  if (!Number.isSafeInteger(occasion) || !Number.isSafeInteger(today)) {
    return { status: "overflow" };
  }
  return {
    status: "ready",
    occasionMg: occasion / TOTAL_SCALE,
    todayMg: today / TOTAL_SCALE,
  };
}

export function compareCaffeineReference(amountMg: number, referenceMg: number) {
  if (amountMg === referenceMg) return "at";
  return amountMg < referenceMg ? "below" : "above";
}

/** Model 5-hour biological half-life clearance curve from consumption hour to bedtime window. */
export function buildCaffeineClearanceCurve(
  totalMg: number,
  intakeHour = 9,
  halfLifeHours = 5,
): Array<{ hour: number; label: string; remainingMg: number }> {
  const points: Array<{ hour: number; label: string; remainingMg: number }> = [];
  for (let offset = 0; offset <= 14; offset += 2) {
    const hour = (intakeHour + offset) % 24;
    const remainingMg = Math.round(totalMg * Math.pow(0.5, offset / halfLifeHours));
    points.push({
      hour,
      label: `${String(hour).padStart(2, "0")}:00`,
      remainingMg,
    });
  }
  return points;
}
