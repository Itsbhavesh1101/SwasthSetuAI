"use client";

import { useState } from "react";

import type {
  FitnessEntryType,
  FoodBreakdownItem,
  GlucoseUnit,
  MealType,
} from "../../lib/fitness/contracts";
import { PRESSABLE } from "../../lib/ui/surfaces";
import { cn } from "../../lib/ui/utils";
import { SparklesIcon, XIcon } from "../plate-icons";
import { PLATE_PRIMARY_BUTTON, PLATE_SECONDARY_BUTTON } from "../ui-primitives";

const ENTRY_TABS: Array<{ id: FitnessEntryType; label: string }> = [
  { id: "food", label: "Meal / Food" },
  { id: "exercise", label: "Exercise" },
  { id: "glucose", label: "Glucose" },
  { id: "vitals", label: "Vitals" },
  { id: "insulin", label: "Insulin" },
  { id: "meds", label: "Medicine" },
];

const FIELD_CLS =
  "h-11 rounded-2xl border border-border bg-background px-3.5 text-sm font-medium text-foreground focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:outline-none";

export function EntryDialog({
  open,
  localDate,
  glucoseUnit,
  onClose,
  onCreated,
}: Readonly<{
  open: boolean;
  localDate: string;
  glucoseUnit: GlucoseUnit;
  onClose: () => void;
  onCreated: () => Promise<void> | void;
}>) {
  const [entryType, setEntryType] = useState<FitnessEntryType>("food");
  const [title, setTitle] = useState("");
  const [mealType, setMealType] = useState<MealType>("lunch");
  const [calories, setCalories] = useState("");
  const [protein, setProtein] = useState("");
  const [carbs, setCarbs] = useState("");
  const [fat, setFat] = useState("");
  const [fiber, setFiber] = useState("");
  const [exerciseMinutes, setExerciseMinutes] = useState("30");
  const [glucoseVal, setGlucoseVal] = useState("");
  const [glucoseType, setGlucoseType] = useState("fasting");
  const [weightKg, setWeightKg] = useState("");
  const [bpSys, setBpSys] = useState("");
  const [bpDia, setBpDia] = useState("");
  const [a1cVal, setA1cVal] = useState("");
  const [insulinUnits, setInsulinUnits] = useState("");
  const [insulinType, setInsulinType] = useState("basal");
  const [medDosage, setMedDosage] = useState("");
  const [notes, setNotes] = useState("");
  const [syncToHistory, setSyncToHistory] = useState(true);
  const [estimating, setEstimating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!open) return null;

  async function estimateMeal() {
    if (!title.trim() || estimating) return;
    setEstimating(true);
    setError("");
    try {
      const res = await fetch("/api/patient/fitness/snap/estimate-item", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: title.trim() }),
      });
      if (res.ok) {
        const item = (await res.json()) as FoodBreakdownItem;
        setCalories(String(Math.round(item.calories)));
        setProtein(String(item.protein));
        setCarbs(String(item.carbs));
        setFat(String(item.fat));
        setFiber(String(item.fiber));
      }
    } catch {
      setError("Could not auto-estimate meal values.");
    } finally {
      setEstimating(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    const resolvedTitle =
      title.trim() ||
      (entryType === "glucose"
        ? `Blood Glucose (${glucoseType})`
        : entryType === "vitals"
          ? "Vitals Check"
          : entryType === "insulin"
            ? `Insulin (${insulinType})`
            : entryType === "exercise"
              ? "Workout Session"
              : "Health Log");

    setBusy(true);
    setError("");
    try {
      const payload: Record<string, unknown> = {
        local_date: localDate,
        entry_type: entryType,
        title: resolvedTitle,
        notes: notes.trim() || null,
        sync_to_history:
          syncToHistory &&
          (entryType === "vitals" || entryType === "glucose" || entryType === "meds"),
      };
      if (entryType === "food") {
        payload.meal_type = mealType;
        payload.calories = calories ? Number(calories) : 0;
        payload.protein_grams = protein ? Number(protein) : 0;
        payload.carbs_grams = carbs ? Number(carbs) : 0;
        payload.fat_grams = fat ? Number(fat) : 0;
        payload.fiber_grams = fiber ? Number(fiber) : 0;
      } else if (entryType === "exercise") {
        payload.exercise_type = resolvedTitle;
        payload.exercise_duration_minutes = exerciseMinutes ? Number(exerciseMinutes) : 30;
      } else if (entryType === "glucose") {
        payload.glucose_value = glucoseVal ? Number(glucoseVal) : null;
        payload.glucose_reading_type = glucoseType;
        payload.metadata = { glucose_unit: glucoseUnit };
      } else if (entryType === "vitals") {
        payload.weight_kg = weightKg ? Number(weightKg) : null;
        payload.bp_systolic = bpSys ? Number(bpSys) : null;
        payload.bp_diastolic = bpDia ? Number(bpDia) : null;
        payload.a1c_value = a1cVal ? Number(a1cVal) : null;
      } else if (entryType === "insulin") {
        payload.insulin_units = insulinUnits ? Number(insulinUnits) : null;
        payload.insulin_type = insulinType;
      } else if (entryType === "meds") {
        payload.medication_name = resolvedTitle;
        payload.medication_dosage = medDosage.trim() || null;
      }

      const res = await fetch("/api/patient/fitness/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        setError("Check entered numbers and try saving again.");
        return;
      }
      await onCreated();
      onClose();
    } catch {
      setError("Could not save log entry right now.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <button
        aria-label="Close entry dialog"
        className="fixed inset-0 bg-black/45 backdrop-blur-xs"
        onClick={onClose}
        type="button"
      />
      <div
        aria-label="Log to Fitness Tracker"
        aria-modal="true"
        className="relative z-10 max-h-[90svh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-card p-5 shadow-xl ring-1 ring-border/70 sm:rounded-3xl sm:p-6"
        role="dialog"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-display-sn text-xl font-extrabold tracking-tight text-foreground">
            Log to Fitness Tracker
          </h2>
          <button
            aria-label="Close modal"
            className={cn(
              "flex size-9 items-center justify-center rounded-full bg-muted text-muted-foreground hover:text-foreground",
              PRESSABLE,
            )}
            onClick={onClose}
            type="button"
          >
            <XIcon className="size-4" />
          </button>
        </div>

        <div className="mb-4 flex flex-wrap gap-1.5">
          {ENTRY_TABS.map((tab) => (
            <button
              aria-pressed={entryType === tab.id}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                PRESSABLE,
                entryType === tab.id
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-background text-muted-foreground hover:text-foreground",
              )}
              key={tab.id}
              onClick={() => setEntryType(tab.id)}
              type="button"
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form className="space-y-4" onSubmit={(e) => void submit(e)}>
          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-foreground" htmlFor="entry-title">
              {entryType === "food"
                ? "Meal or dish name"
                : entryType === "exercise"
                  ? "Activity (e.g., Brisk walk, Yoga, Strength)"
                  : entryType === "meds"
                    ? "Medication or supplement name"
                    : "Label (optional)"}
            </label>
            <div className="flex gap-2">
              <input
                className={cn(FIELD_CLS, "flex-1")}
                id="entry-title"
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  entryType === "food"
                    ? "e.g. 2 roti and dal tadka"
                    : entryType === "exercise"
                      ? "e.g. Morning run"
                      : "Enter description"
                }
                required={entryType === "food" || entryType === "exercise" || entryType === "meds"}
                type="text"
                value={title}
              />
              {entryType === "food" ? (
                <button
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-500/20 dark:text-emerald-300",
                    PRESSABLE,
                  )}
                  disabled={estimating || !title.trim()}
                  onClick={() => void estimateMeal()}
                  type="button"
                >
                  <SparklesIcon className="size-3.5" />
                  <span>{estimating ? "Est…" : "Estimate"}</span>
                </button>
              ) : null}
            </div>
          </div>

          {entryType === "food" ? (
            <div className="space-y-3">
              <label className="grid gap-1.5 text-sm font-semibold">
                <span>Meal time</span>
                <select
                  className={FIELD_CLS}
                  onChange={(e) => setMealType(e.target.value as MealType)}
                  value={mealType}
                >
                  <option value="breakfast">Breakfast</option>
                  <option value="lunch">Lunch</option>
                  <option value="dinner">Dinner</option>
                  <option value="snack">Snack</option>
                </select>
              </label>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
                  <span>Calories (kcal)</span>
                  <input
                    className={cn(FIELD_CLS, "tabular-nums")}
                    min={0}
                    onChange={(e) => setCalories(e.target.value)}
                    placeholder="350"
                    type="number"
                    value={calories}
                  />
                </label>
                <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
                  <span>Protein (g)</span>
                  <input
                    className={cn(FIELD_CLS, "tabular-nums")}
                    min={0}
                    onChange={(e) => setProtein(e.target.value)}
                    placeholder="18"
                    step="0.1"
                    type="number"
                    value={protein}
                  />
                </label>
                <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
                  <span>Carbs (g)</span>
                  <input
                    className={cn(FIELD_CLS, "tabular-nums")}
                    min={0}
                    onChange={(e) => setCarbs(e.target.value)}
                    placeholder="45"
                    step="0.1"
                    type="number"
                    value={carbs}
                  />
                </label>
                <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
                  <span>Fat (g)</span>
                  <input
                    className={cn(FIELD_CLS, "tabular-nums")}
                    min={0}
                    onChange={(e) => setFat(e.target.value)}
                    placeholder="10"
                    step="0.1"
                    type="number"
                    value={fat}
                  />
                </label>
                <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
                  <span>Fiber (g)</span>
                  <input
                    className={cn(FIELD_CLS, "tabular-nums")}
                    min={0}
                    onChange={(e) => setFiber(e.target.value)}
                    placeholder="6"
                    step="0.1"
                    type="number"
                    value={fiber}
                  />
                </label>
              </div>
            </div>
          ) : null}

          {entryType === "exercise" ? (
            <label className="grid gap-1.5 text-sm font-semibold">
              <span>Duration (minutes)</span>
              <input
                className={cn(FIELD_CLS, "tabular-nums")}
                max={1440}
                min={1}
                onChange={(e) => setExerciseMinutes(e.target.value)}
                required
                type="number"
                value={exerciseMinutes}
              />
            </label>
          ) : null}

          {entryType === "glucose" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1.5 text-sm font-semibold">
                <span>Reading ({glucoseUnit})</span>
                <input
                  className={cn(FIELD_CLS, "tabular-nums")}
                  max={1000}
                  min={10}
                  onChange={(e) => setGlucoseVal(e.target.value)}
                  required
                  step="0.1"
                  type="number"
                  value={glucoseVal}
                />
              </label>
              <label className="grid gap-1.5 text-sm font-semibold">
                <span>Context</span>
                <select
                  className={FIELD_CLS}
                  onChange={(e) => setGlucoseType(e.target.value)}
                  value={glucoseType}
                >
                  <option value="fasting">Fasting</option>
                  <option value="before-meal">Before meal</option>
                  <option value="post-meal">Post meal</option>
                  <option value="random">Random</option>
                </select>
              </label>
            </div>
          ) : null}

          {entryType === "vitals" ? (
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
                <span>Weight (kg)</span>
                <input
                  className={cn(FIELD_CLS, "tabular-nums")}
                  onChange={(e) => setWeightKg(e.target.value)}
                  step="0.1"
                  type="number"
                  value={weightKg}
                />
              </label>
              <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
                <span>HbA1c (%)</span>
                <input
                  className={cn(FIELD_CLS, "tabular-nums")}
                  onChange={(e) => setA1cVal(e.target.value)}
                  step="0.1"
                  type="number"
                  value={a1cVal}
                />
              </label>
              <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
                <span>Systolic BP (mmHg)</span>
                <input
                  className={cn(FIELD_CLS, "tabular-nums")}
                  onChange={(e) => setBpSys(e.target.value)}
                  type="number"
                  value={bpSys}
                />
              </label>
              <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
                <span>Diastolic BP (mmHg)</span>
                <input
                  className={cn(FIELD_CLS, "tabular-nums")}
                  onChange={(e) => setBpDia(e.target.value)}
                  type="number"
                  value={bpDia}
                />
              </label>
            </div>
          ) : null}

          {entryType === "insulin" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1.5 text-sm font-semibold">
                <span>Units</span>
                <input
                  className={cn(FIELD_CLS, "tabular-nums")}
                  onChange={(e) => setInsulinUnits(e.target.value)}
                  required
                  step="0.5"
                  type="number"
                  value={insulinUnits}
                />
              </label>
              <label className="grid gap-1.5 text-sm font-semibold">
                <span>Type</span>
                <select
                  className={FIELD_CLS}
                  onChange={(e) => setInsulinType(e.target.value)}
                  value={insulinType}
                >
                  <option value="basal">Basal</option>
                  <option value="bolus">Bolus</option>
                  <option value="mixed">Mixed</option>
                </select>
              </label>
            </div>
          ) : null}

          {entryType === "meds" ? (
            <label className="grid gap-1.5 text-sm font-semibold">
              <span>Dosage / Schedule</span>
              <input
                className={FIELD_CLS}
                onChange={(e) => setMedDosage(e.target.value)}
                placeholder="e.g. 500 mg once daily"
                type="text"
                value={medDosage}
              />
            </label>
          ) : null}

          {entryType === "vitals" || entryType === "glucose" || entryType === "meds" ? (
            <label className="flex items-center gap-2.5 rounded-2xl bg-emerald-500/[0.08] px-3.5 py-2.5 text-xs font-medium text-emerald-900 dark:text-emerald-200">
              <input
                checked={syncToHistory}
                className="size-4 accent-emerald-600"
                onChange={(e) => setSyncToHistory(e.target.checked)}
                type="checkbox"
              />
              <span>Also record into SwasthyaSetu Medical History & Timeline</span>
            </label>
          ) : null}

          <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
            <span>Notes (optional)</span>
            <input
              className={FIELD_CLS}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any observations or timing note"
              type="text"
              value={notes}
            />
          </label>

          {error ? (
            <p className="text-xs font-semibold text-rose-600" role="alert">
              {error}
            </p>
          ) : null}

          <div className="flex flex-wrap gap-2.5 pt-1">
            <button className={cn(PLATE_PRIMARY_BUTTON, "flex-1")} disabled={busy} type="submit">
              {busy ? "Saving…" : "Save entry"}
            </button>
            <button className={PLATE_SECONDARY_BUTTON} onClick={onClose} type="button">
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
