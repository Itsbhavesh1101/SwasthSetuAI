"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import {
  CAFFEINE_DRINK_PRESETS,
  buildCaffeineClearanceCurve,
  calculateCaffeineIntake,
  compareCaffeineReference,
} from "../../lib/fitness/caffeine";
import type {
  CaffeineSensitivity,
  DietType,
  FitnessDayOverview,
  GlucoseUnit,
  GoalChoice,
  IntensityChoice,
} from "../../lib/fitness/contracts";
import { PRESSABLE } from "../../lib/ui/surfaces";
import { cn } from "../../lib/ui/utils";
import { CoffeeIcon, FlameIcon } from "../plate-icons";
import {
  ActionLink,
  ErrorState,
  LoadingState,
  PLATE_PRIMARY_BUTTON,
  PLATE_SECONDARY_BUTTON,
  PageHeader,
  StatusBanner,
} from "../ui-primitives";
import { FitnessSubnav } from "./fitness-subnav";

export function FitnessToolsView() {
  const router = useRouter();
  const [overview, setOverview] = useState<FitnessDayOverview | null>(null);
  const [anonymous, setAnonymous] = useState(false);
  const [failed, setFailed] = useState(false);

  // Target Form State
  const [goalChoice, setGoalChoice] = useState<GoalChoice>("maintain_health");
  const [dietPref, setDietPref] = useState<DietType>("balanced");
  const [intensity, setIntensity] = useState<IntensityChoice>("balanced");
  const [targetWeight, setTargetWeight] = useState("");
  const [customCal, setCustomCal] = useState("");
  const [waterGoal, setWaterGoal] = useState("2000");
  const [stepGoal, setStepGoal] = useState("10000");
  const [glucoseUnit, setGlucoseUnit] = useState<GlucoseUnit>("mg/dL");
  const [sensitivity, setSensitivity] = useState<CaffeineSensitivity>("normal");
  const [bedtimeHour, setBedtimeHour] = useState("23");
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");

  // Caffeine Calculator State (exact hundredths integer arithmetic)
  const [mgPerServing, setMgPerServing] = useState("95");
  const [servings, setServings] = useState("1");
  const [otherOccasionMg, setOtherOccasionMg] = useState("");
  const [otherTodayMg, setOtherTodayMg] = useState("");
  const [intakeHour, setIntakeHour] = useState("9");
  const [loggingCaffeine, setLoggingCaffeine] = useState(false);
  const [caffeineNotice, setCaffeineNotice] = useState("");

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const res = await fetch("/api/patient/fitness/overview", { cache: "no-store" });
      if (res.status === 401) {
        setAnonymous(true);
        return;
      }
      if (!res.ok) {
        setFailed(true);
        return;
      }
      const data = (await res.json()) as FitnessDayOverview;
      setOverview(data);
      setGoalChoice(data.profile.goal_choice);
      setDietPref(data.profile.diet_preference);
      setIntensity(data.profile.intensity_choice);
      setTargetWeight(
        data.profile.target_weight_kg !== null ? String(data.profile.target_weight_kg) : "",
      );
      setCustomCal(
        data.profile.custom_calorie_goal !== null ? String(data.profile.custom_calorie_goal) : "",
      );
      setWaterGoal(String(data.profile.water_goal_ml));
      setStepGoal(String(data.profile.step_goal));
      setGlucoseUnit(data.profile.glucose_unit);
      setSensitivity(data.profile.caffeine_sensitivity);
      setBedtimeHour(String(data.profile.bedtime_hour));
      if (data.wellness.caffeine_mg > 0) {
        setOtherTodayMg(String(data.wellness.caffeine_mg));
      }
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetch("/api/patient/fitness/overview", { cache: "no-store" })
      .then(async (res) => {
        if (!active) return;
        if (res.status === 401) {
          setAnonymous(true);
          return;
        }
        if (!res.ok) {
          setFailed(true);
          return;
        }
        const data = (await res.json()) as FitnessDayOverview;
        if (!active) return;
        setOverview(data);
        setGoalChoice(data.profile.goal_choice);
        setDietPref(data.profile.diet_preference);
        setIntensity(data.profile.intensity_choice);
        setTargetWeight(
          data.profile.target_weight_kg !== null ? String(data.profile.target_weight_kg) : "",
        );
        setCustomCal(
          data.profile.custom_calorie_goal !== null ? String(data.profile.custom_calorie_goal) : "",
        );
        setWaterGoal(String(data.profile.water_goal_ml));
        setStepGoal(String(data.profile.step_goal));
        setGlucoseUnit(data.profile.glucose_unit);
        setSensitivity(data.profile.caffeine_sensitivity);
        setBedtimeHour(String(data.profile.bedtime_hour));
        if (data.wellness.caffeine_mg > 0) {
          setOtherTodayMg(String(data.wellness.caffeine_mg));
        }
        setFailed(false);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  async function saveTargets(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setSaveMessage("");
    try {
      const res = await fetch("/api/patient/fitness/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          goal_choice: goalChoice,
          diet_preference: dietPref,
          intensity_choice: intensity,
          target_weight_kg: targetWeight.trim() ? Number(targetWeight) : null,
          custom_calorie_goal: customCal.trim() ? Number(customCal) : null,
          water_goal_ml: Number(waterGoal) || 2000,
          step_goal: Number(stepGoal) || 10000,
          glucose_unit: glucoseUnit,
          measurement_system: "metric",
          caffeine_sensitivity: sensitivity,
          bedtime_hour: Number(bedtimeHour) || 23,
        }),
      });
      if (!res.ok) {
        setSaveMessage("Check input bounds and save again.");
        return;
      }
      setSaveMessage("Metabolic targets updated.");
      await load();
    } catch {
      setSaveMessage("Could not save fitness targets.");
    } finally {
      setSaving(false);
    }
  }

  async function logCaffeineDrink(mg: number) {
    if (loggingCaffeine || mg <= 0) return;
    setLoggingCaffeine(true);
    setCaffeineNotice("");
    try {
      const res = await fetch("/api/patient/fitness/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entry_type: "food",
          title: `Caffeinated drink (${Math.round(mg)} mg caffeine)`,
          meal_type: "snack",
          calories: 40,
          protein_grams: 0,
          carbs_grams: 6,
          fat_grams: 1,
          fiber_grams: 0,
          metadata: { caffeine_mg: Math.round(mg) },
        }),
      });
      if (res.ok) {
        setCaffeineNotice(`Logged ${Math.round(mg)} mg caffeine intake to today's logbook.`);
        await load();
      }
    } finally {
      setLoggingCaffeine(false);
    }
  }

  if (anonymous) {
    return (
      <div className="page-stack page-stack--narrow">
        <PageHeader eyebrow="Fitness Tracker" title="Targets & Caffeine Calculator" />
        <StatusBanner title="Sign in required" tone="info">
          <ActionLink href="/login">Sign in</ActionLink>
        </StatusBanner>
      </div>
    );
  }
  if (failed) return <ErrorState onRetry={() => router.refresh()} />;
  if (!overview) return <LoadingState label="Calculating BMR, TDEE, and EFSA limits" />;

  const cafResult = calculateCaffeineIntake({
    mgPerServing,
    servings,
    otherOccasionMg,
    otherTodayMg,
  });
  const efsaCap = overview.metabolic.caffeine_limit?.limit_mg ?? 400;
  const clearance =
    cafResult.status === "ready"
      ? buildCaffeineClearanceCurve(cafResult.todayMg, Number(intakeHour) || 9)
      : [];

  return (
    <div className="page-stack plate-rise">
      <PageHeader
        actions={
          <Link className={PLATE_SECONDARY_BUTTON} href="/fitness">
            Back to Logbook
          </Link>
        }
        description="Configure your BMR/TDEE nutrition targets synced from your SwasthyaSetu Profile biometrics, and calculate personalized EFSA caffeine timing & half-life clearance."
        eyebrow="SwasthyaSetu · Targets & Calculators"
        title="Metabolic Targets & Caffeine Calculator"
      />

      <FitnessSubnav clinicalContext={overview.clinical_context} />

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Metabolic Targets Panel */}
        <section className="space-y-4 rounded-3xl bg-card p-5 shadow-xs ring-1 ring-border/60 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display-sn flex items-center gap-2 text-lg font-bold">
              <FlameIcon className="size-5 text-emerald-600 dark:text-emerald-400" />
              <span>BMR, TDEE & Daily Goals</span>
            </h2>
            <Link className="text-xs font-semibold text-primary underline" href="/profile">
              Edit biometrics
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {[
              ["BMI", overview.metabolic.bmi !== null ? `${overview.metabolic.bmi}` : "—"],
              [
                "BMR",
                overview.metabolic.bmr !== null
                  ? `${Math.round(overview.metabolic.bmr)} kcal`
                  : "—",
              ],
              [
                "TDEE",
                overview.metabolic.tdee !== null
                  ? `${Math.round(overview.metabolic.tdee)} kcal`
                  : "—",
              ],
              [
                "Target",
                overview.metabolic.goals ? `${overview.metabolic.goals.calories} kcal` : "—",
              ],
            ].map(([label, val]) => (
              <div className="rounded-2xl bg-muted/50 p-3" key={String(label)}>
                <span className="block font-mono text-[10px] font-medium tracking-wider text-muted-foreground uppercase">
                  {label}
                </span>
                <span className="font-display-sn mt-0.5 block text-lg font-bold tabular-nums">
                  {val}
                </span>
              </div>
            ))}
          </div>

          <form className="space-y-3" onSubmit={(e) => void saveTargets(e)}>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
                <span>Primary goal</span>
                <select
                  className="h-11 rounded-2xl border border-border bg-background px-3 text-sm font-medium text-foreground"
                  onChange={(e) => setGoalChoice(e.target.value as GoalChoice)}
                  value={goalChoice}
                >
                  <option value="maintain_health">Maintain health (TDEE)</option>
                  <option value="weight_loss">Weight loss (-500 kcal)</option>
                  <option value="build_muscle">Build muscle (+300 kcal)</option>
                  <option value="manage_spikes">Steady glucose (-300 kcal)</option>
                  <option value="heart_health">Heart health (-300 kcal)</option>
                </select>
              </label>

              <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
                <span>Macro diet ratio</span>
                <select
                  className="h-11 rounded-2xl border border-border bg-background px-3 text-sm font-medium text-foreground"
                  onChange={(e) => setDietPref(e.target.value as DietType)}
                  value={dietPref}
                >
                  <option value="balanced">Balanced (50C / 20P / 30F)</option>
                  <option value="mediterranean">Mediterranean (45C / 18P / 37F)</option>
                  <option value="low_carb">Low Carb (20C / 35P / 45F)</option>
                  <option value="keto">Keto (5C / 20P / 75F)</option>
                  <option value="dash">DASH (52C / 18P / 30F)</option>
                  <option value="vegetarian">Vegetarian (55C / 15P / 30F)</option>
                  <option value="vegan">Vegan (60C / 14P / 26F)</option>
                  <option value="paleo">Paleo (30C / 35P / 35F)</option>
                </select>
              </label>

              <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
                <span>Activity intensity</span>
                <select
                  className="h-11 rounded-2xl border border-border bg-background px-3 text-sm font-medium text-foreground"
                  onChange={(e) => setIntensity(e.target.value as IntensityChoice)}
                  value={intensity}
                >
                  <option value="gentle">Light / Sedentary</option>
                  <option value="balanced">Moderate Activity</option>
                  <option value="aggressive">Active / Athletic</option>
                </select>
              </label>

              <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
                <span>Custom calorie goal (optional)</span>
                <input
                  className="h-11 rounded-2xl border border-border bg-background px-3 text-sm font-medium text-foreground tabular-nums"
                  max={6000}
                  min={1200}
                  onChange={(e) => setCustomCal(e.target.value)}
                  placeholder="Auto from TDEE"
                  type="number"
                  value={customCal}
                />
              </label>

              <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
                <span>Target weight kg (optional)</span>
                <input
                  className="h-11 rounded-2xl border border-border bg-background px-3 text-sm font-medium text-foreground tabular-nums"
                  onChange={(e) => setTargetWeight(e.target.value)}
                  step="0.5"
                  type="number"
                  value={targetWeight}
                />
              </label>

              <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
                <span>Daily water goal (ml)</span>
                <input
                  className="h-11 rounded-2xl border border-border bg-background px-3 text-sm font-medium text-foreground tabular-nums"
                  max={8000}
                  min={500}
                  onChange={(e) => setWaterGoal(e.target.value)}
                  type="number"
                  value={waterGoal}
                />
              </label>

              <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
                <span>Daily step goal</span>
                <input
                  className="h-11 rounded-2xl border border-border bg-background px-3 text-sm font-medium text-foreground tabular-nums"
                  max={50000}
                  min={1000}
                  onChange={(e) => setStepGoal(e.target.value)}
                  type="number"
                  value={stepGoal}
                />
              </label>

              <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
                <span>Glucose unit</span>
                <select
                  className="h-11 rounded-2xl border border-border bg-background px-3 text-sm font-medium text-foreground"
                  onChange={(e) => setGlucoseUnit(e.target.value as GlucoseUnit)}
                  value={glucoseUnit}
                >
                  <option value="mg/dL">mg/dL</option>
                  <option value="mmol/L">mmol/L</option>
                </select>
              </label>

              <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
                <span>Caffeine sensitivity</span>
                <select
                  className="h-11 rounded-2xl border border-border bg-background px-3 text-sm font-medium text-foreground"
                  onChange={(e) => setSensitivity(e.target.value as CaffeineSensitivity)}
                  value={sensitivity}
                >
                  <option value="low">Low (1.0×)</option>
                  <option value="normal">Normal (0.75×)</option>
                  <option value="high">High (0.5×)</option>
                </select>
              </label>

              <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
                <span>Typical bedtime hour (0–23)</span>
                <input
                  className="h-11 rounded-2xl border border-border bg-background px-3 text-sm font-medium text-foreground tabular-nums"
                  max={23}
                  min={0}
                  onChange={(e) => setBedtimeHour(e.target.value)}
                  type="number"
                  value={bedtimeHour}
                />
              </label>
            </div>

            {saveMessage ? (
              <p className="rounded-2xl bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                {saveMessage}
              </p>
            ) : null}

            <button className={cn(PLATE_PRIMARY_BUTTON, "w-full")} disabled={saving} type="submit">
              {saving ? "Saving…" : "Save fitness targets"}
            </button>
          </form>
        </section>

        {/* Caffeine Calculator Panel */}
        <section className="space-y-4 rounded-3xl bg-card p-5 shadow-xs ring-1 ring-border/60 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display-sn flex items-center gap-2 text-lg font-bold">
              <CoffeeIcon className="size-5 text-amber-600 dark:text-amber-400" />
              <span>Plate Caffeine & Bedtime Calculator</span>
            </h2>
            <span className="rounded-full bg-amber-500/12 px-2.5 py-0.5 font-mono text-xs font-semibold text-amber-800 dark:text-amber-300">
              Limit: {efsaCap} mg
            </span>
          </div>

          {overview.metabolic.caffeine_limit ? (
            <div className="space-y-1 rounded-2xl bg-muted/45 p-3.5 text-xs text-muted-foreground">
              {overview.metabolic.caffeine_limit.reasons.map((r) => (
                <p className="m-0" key={r}>
                  • {r}
                </p>
              ))}
              <p className="m-0 font-semibold text-foreground">
                Recommended daily cutoff (6h before bedtime):{" "}
                {String(overview.metabolic.caffeine_limit.cutoff_hour).padStart(2, "0")}:00
              </p>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-muted-foreground">Drink presets</span>
            <div className="flex flex-wrap gap-1.5">
              {CAFFEINE_DRINK_PRESETS.map((drink) => (
                <button
                  className={cn(
                    "rounded-full border border-border bg-background px-3 py-1 text-xs font-medium hover:bg-muted",
                    PRESSABLE,
                  )}
                  key={drink.label}
                  onClick={() => setMgPerServing(drink.mgPerServing)}
                  type="button"
                >
                  {drink.label} ({drink.mgPerServing} mg)
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
              <span>mg per serving</span>
              <input
                className="h-10 rounded-xl border border-border bg-background px-3 text-sm font-medium text-foreground tabular-nums"
                onChange={(e) => setMgPerServing(e.target.value)}
                type="text"
                value={mgPerServing}
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
              <span>Servings</span>
              <input
                className="h-10 rounded-xl border border-border bg-background px-3 text-sm font-medium text-foreground tabular-nums"
                onChange={(e) => setServings(e.target.value)}
                type="text"
                value={servings}
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
              <span>Drink time (hour)</span>
              <input
                className="h-10 rounded-xl border border-border bg-background px-3 text-sm font-medium text-foreground tabular-nums"
                max={23}
                min={0}
                onChange={(e) => setIntakeHour(e.target.value)}
                type="number"
                value={intakeHour}
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
              <span>Other this sitting (mg)</span>
              <input
                className="h-10 rounded-xl border border-border bg-background px-3 text-sm font-medium text-foreground tabular-nums"
                onChange={(e) => setOtherOccasionMg(e.target.value)}
                placeholder="0"
                type="text"
                value={otherOccasionMg}
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
              <span>Earlier today (mg)</span>
              <input
                className="h-10 rounded-xl border border-border bg-background px-3 text-sm font-medium text-foreground tabular-nums"
                onChange={(e) => setOtherTodayMg(e.target.value)}
                placeholder="0"
                type="text"
                value={otherTodayMg}
              />
            </label>
          </div>

          {cafResult.status === "ready" ? (
            <div className="space-y-3 rounded-2xl border border-border/70 bg-background p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <span className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
                    Daily cumulative intake
                  </span>
                  <p className="font-display-sn text-2xl font-extrabold tabular-nums">
                    {cafResult.todayMg} mg
                    <span className="ml-2 text-xs font-semibold text-muted-foreground">
                      ({compareCaffeineReference(cafResult.todayMg, efsaCap)} your {efsaCap} mg
                      reference)
                    </span>
                  </p>
                </div>
                <button
                  className={cn(PLATE_SECONDARY_BUTTON, "h-9 px-3.5 text-xs")}
                  disabled={loggingCaffeine}
                  onClick={() => void logCaffeineDrink(cafResult.occasionMg)}
                  type="button"
                >
                  Log drink (+{Math.round(cafResult.occasionMg)} mg)
                </button>
              </div>

              {caffeineNotice ? (
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  {caffeineNotice}
                </p>
              ) : null}

              <div className="space-y-1.5 pt-1">
                <span className="block font-mono text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                  ~5h Half-Life Clearance Curve
                </span>
                <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
                  {clearance.map((pt) => (
                    <div className="rounded-xl bg-muted/55 p-2 text-center" key={pt.label}>
                      <span className="block font-mono text-[10px] text-muted-foreground">
                        {pt.label}
                      </span>
                      <span className="font-display-sn text-xs font-bold tabular-nums">
                        {pt.remainingMg} mg
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              Enter valid caffeine milligrams and servings to inspect daily clearance.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
