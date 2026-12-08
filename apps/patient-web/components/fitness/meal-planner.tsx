"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import type {
  DietType,
  FitnessDayOverview,
  FitnessGroceryItem,
  FitnessMealPlan,
} from "../../lib/fitness/contracts";
import { MINT_PILL, PRESSABLE } from "../../lib/ui/surfaces";
import { cn } from "../../lib/ui/utils";
import { CheckIcon, PrinterIcon, SparklesIcon, UtensilsIcon } from "../plate-icons";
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

const DIETS: Array<{ value: DietType; label: string }> = [
  { value: "balanced", label: "Standard Balanced" },
  { value: "mediterranean", label: "Mediterranean" },
  { value: "low_carb", label: "Low Carb" },
  { value: "keto", label: "Ketogenic" },
  { value: "dash", label: "DASH Heart-Friendly" },
  { value: "vegetarian", label: "Vegetarian" },
  { value: "vegan", label: "Vegan" },
  { value: "paleo", label: "Paleo" },
];

export function MealPlannerView() {
  const [overview, setOverview] = useState<FitnessDayOverview | null>(null);
  const [plans, setPlans] = useState<FitnessMealPlan[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState(1);
  const [viewMode, setViewMode] = useState<"meals" | "groceries">("meals");
  const [groceryGroupBy, setGroceryGroupBy] = useState<"category" | "day">("category");

  const [dietType, setDietType] = useState<DietType>("balanced");
  const [calories, setCalories] = useState("2000");
  const [durationDays, setDurationDays] = useState("3");
  const [planName, setPlanName] = useState("");
  const [useAi, setUseAi] = useState(false);

  const [anonymous, setAnonymous] = useState(false);
  const [failed, setFailed] = useState(false);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const [ovRes, plansRes] = await Promise.all([
        fetch("/api/patient/fitness/overview", { cache: "no-store" }),
        fetch("/api/patient/fitness/meal-plans", { cache: "no-store" }),
      ]);
      if (ovRes.status === 401 || plansRes.status === 401) {
        setAnonymous(true);
        return;
      }
      if (!ovRes.ok || !plansRes.ok) {
        setFailed(true);
        return;
      }
      const ov = (await ovRes.json()) as FitnessDayOverview;
      const list = (await plansRes.json()) as { items: FitnessMealPlan[] };
      setOverview(ov);
      setPlans(list.items);
      setDietType(ov.profile.diet_preference);
      if (ov.metabolic.goals?.calories) {
        setCalories(String(ov.metabolic.goals.calories));
      }
      if (!selectedPlanId && list.items[0]) {
        setSelectedPlanId(list.items[0].plan_id);
      }
    } catch {
      setFailed(true);
    }
  }, [selectedPlanId]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      fetch("/api/patient/fitness/overview", { cache: "no-store" }),
      fetch("/api/patient/fitness/meal-plans", { cache: "no-store" }),
    ])
      .then(async ([ovRes, plansRes]) => {
        if (!active) return;
        if (ovRes.status === 401 || plansRes.status === 401) {
          setAnonymous(true);
          return;
        }
        if (!ovRes.ok || !plansRes.ok) {
          setFailed(true);
          return;
        }
        const ov = (await ovRes.json()) as FitnessDayOverview;
        const list = (await plansRes.json()) as { items: FitnessMealPlan[] };
        if (!active) return;
        setOverview(ov);
        setPlans(list.items);
        setDietType(ov.profile.diet_preference);
        if (ov.metabolic.goals?.calories) {
          setCalories(String(ov.metabolic.goals.calories));
        }
        setSelectedPlanId((current) => current ?? list.items[0]?.plan_id ?? null);
        setFailed(false);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const activePlan = useMemo(
    () => plans.find((p) => p.plan_id === selectedPlanId) ?? plans[0] ?? null,
    [plans, selectedPlanId],
  );

  async function generatePlan(event: React.FormEvent) {
    event.preventDefault();
    if (creating) return;
    setCreating(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/patient/fitness/meal-plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: planName.trim() || null,
          diet_type: dietType,
          target_daily_calories: Number(calories) || 2000,
          duration_days: Number(durationDays) || 3,
          use_ai: useAi && Boolean(overview?.ai_consent_active),
        }),
      });
      if (!res.ok) {
        const payload = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        setError(payload.error?.message || "Could not create meal plan.");
        return;
      }
      const created = (await res.json()) as FitnessMealPlan;
      setPlans((prev) => [created, ...prev]);
      setSelectedPlanId(created.plan_id);
      setSelectedDay(1);
      setPlanName("");
      setNotice("Meal plan and categorized grocery list created.");
    } catch {
      setError("Could not create meal plan.");
    } finally {
      setCreating(false);
    }
  }

  async function logMeal(planId: string, mealId: string) {
    setNotice("");
    setError("");
    try {
      const res = await fetch(
        `/api/patient/fitness/meal-plans/${encodeURIComponent(planId)}/meals/${encodeURIComponent(mealId)}/log`,
        { method: "POST" },
      );
      if (!res.ok) {
        setError("Could not log this meal right now.");
        return;
      }
      setNotice("Meal added to today's Fitness Logbook.");
    } catch {
      setError("Could not log this meal right now.");
    }
  }

  async function toggleGrocery(item: FitnessGroceryItem) {
    const next = !item.is_checked;
    setPlans((prev) =>
      prev.map((p) =>
        p.plan_id !== item.meal_plan_id
          ? p
          : {
              ...p,
              grocery_items: p.grocery_items.map((g) =>
                g.item_id === item.item_id ? { ...g, is_checked: next } : g,
              ),
            },
      ),
    );
    await fetch(`/api/patient/fitness/grocery-items/${encodeURIComponent(item.item_id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_checked: next }),
    });
  }

  if (anonymous) {
    return (
      <div className="page-stack page-stack--narrow">
        <PageHeader eyebrow="Fitness Tracker" title="Meal Plans & Groceries" />
        <StatusBanner title="Sign in required" tone="info">
          <ActionLink href="/login">Sign in</ActionLink>
        </StatusBanner>
      </div>
    );
  }
  if (failed) return <ErrorState onRetry={() => void load()} />;
  if (!overview) return <LoadingState label="Loading meal plans and nutrition profile" />;

  const dayMeals = activePlan ? activePlan.meals.filter((m) => m.day_number === selectedDay) : [];

  const groupedGroceries = (() => {
    if (!activePlan) return [] as Array<[string, FitnessGroceryItem[]]>;
    const map = new Map<string, FitnessGroceryItem[]>();
    for (const item of activePlan.grocery_items) {
      if (groceryGroupBy === "category") {
        const list = map.get(item.category) ?? [];
        list.push(item);
        map.set(item.category, list);
      } else {
        for (const d of item.days) {
          const key = `Day ${d}`;
          const list = map.get(key) ?? [];
          list.push(item);
          map.set(key, list);
        }
      }
    }
    return Array.from(map.entries());
  })();

  return (
    <div className="page-stack plate-rise">
      <PageHeader
        actions={
          <div className="flex flex-wrap gap-2">
            <Link className={PLATE_SECONDARY_BUTTON} href="/fitness">
              Back to Logbook
            </Link>
            {activePlan && viewMode === "groceries" ? (
              <button
                className={cn(PLATE_SECONDARY_BUTTON, "gap-1.5")}
                onClick={() => window.print()}
                type="button"
              >
                <PrinterIcon className="size-4" />
                <span>Print list</span>
              </button>
            ) : null}
          </div>
        }
        description="Build multi-day meal plans synced to your calorie goal and SwasthyaSetu allergies, then manage your weekly grocery checklist."
        eyebrow="SwasthyaSetu · Meal Planner"
        title="Meal Plans & Grocery List"
      />

      <FitnessSubnav clinicalContext={overview.clinical_context} />

      {/* Generator Card */}
      <form
        className="space-y-4 rounded-3xl bg-card p-5 shadow-xs ring-1 ring-border/60 sm:p-6"
        onSubmit={(e) => void generatePlan(e)}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display-sn text-lg font-bold">Generate a Personalized Plan</h2>
          <span className="font-mono text-xs text-muted-foreground">
            Allergies from History automatically filtered
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="grid gap-1.5 text-xs font-semibold text-muted-foreground">
            <span>Diet preference</span>
            <select
              className="h-11 rounded-2xl border border-border bg-background px-3 text-sm font-medium text-foreground"
              onChange={(e) => setDietType(e.target.value as DietType)}
              value={dietType}
            >
              {DIETS.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-muted-foreground">
            <span>Daily calories (kcal)</span>
            <input
              className="h-11 rounded-2xl border border-border bg-background px-3 text-sm font-medium text-foreground tabular-nums"
              max={5000}
              min={1200}
              onChange={(e) => setCalories(e.target.value)}
              type="number"
              value={calories}
            />
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-muted-foreground">
            <span>Duration</span>
            <select
              className="h-11 rounded-2xl border border-border bg-background px-3 text-sm font-medium text-foreground"
              onChange={(e) => setDurationDays(e.target.value)}
              value={durationDays}
            >
              {[1, 2, 3, 5, 7].map((d) => (
                <option key={d} value={d}>
                  {d} {d === 1 ? "day" : "days"}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-muted-foreground">
            <span>Plan name (optional)</span>
            <input
              className="h-11 rounded-2xl border border-border bg-background px-3 text-sm font-medium text-foreground"
              onChange={(e) => setPlanName(e.target.value)}
              placeholder="e.g. Steady Week"
              type="text"
              value={planName}
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {overview.ai_consent_active && overview.ai_configured ? (
            <label className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <input
                checked={useAi}
                className="size-4 accent-emerald-600"
                onChange={(e) => setUseAi(e.target.checked)}
                type="checkbox"
              />
              <span>
                Generate custom meals with Gemini (fallback to verified catalog if offline)
              </span>
            </label>
          ) : (
            <span className="text-xs text-muted-foreground">
              Uses verified Plate Indian & global recipe library calibrated to your calorie goal.
            </span>
          )}

          <button className={cn(PLATE_PRIMARY_BUTTON, "gap-2")} disabled={creating} type="submit">
            <SparklesIcon className="size-4" />
            <span>{creating ? "Generating plan…" : "Create meal plan"}</span>
          </button>
        </div>

        {notice ? (
          <p className="rounded-2xl bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
            {notice}
          </p>
        ) : null}
        {error ? (
          <p
            className="rounded-2xl bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300"
            role="alert"
          >
            {error}
          </p>
        ) : null}
      </form>

      {activePlan ? (
        <section className="space-y-4">
          {/* Plan Switcher & Meals/Grocery Switch */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {plans.map((p) => (
                <button
                  className={cn(
                    "rounded-full border px-3.5 py-1.5 text-xs font-semibold",
                    PRESSABLE,
                    p.plan_id === activePlan.plan_id
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-card text-foreground hover:bg-muted",
                  )}
                  key={p.plan_id}
                  onClick={() => {
                    setSelectedPlanId(p.plan_id);
                    setSelectedDay(1);
                  }}
                  type="button"
                >
                  {p.name}
                </button>
              ))}
            </div>

            <div className="flex rounded-full border border-border bg-card p-1">
              <button
                className={cn(
                  "rounded-full px-3.5 py-1 text-xs font-semibold",
                  viewMode === "meals" ? "bg-emerald-600 text-white" : "text-muted-foreground",
                )}
                onClick={() => setViewMode("meals")}
                type="button"
              >
                Meals ({activePlan.meals.length})
              </button>
              <button
                className={cn(
                  "rounded-full px-3.5 py-1 text-xs font-semibold",
                  viewMode === "groceries" ? "bg-emerald-600 text-white" : "text-muted-foreground",
                )}
                onClick={() => setViewMode("groceries")}
                type="button"
              >
                Grocery List ({activePlan.grocery_items.filter((i) => i.is_checked).length}/
                {activePlan.grocery_items.length})
              </button>
            </div>
          </div>

          {viewMode === "meals" ? (
            <>
              <div className="flex flex-wrap gap-2">
                {Array.from({ length: activePlan.duration_days }, (_, i) => i + 1).map((day) => (
                  <button
                    className={cn(
                      "rounded-2xl border px-4 py-2 text-xs font-bold tabular-nums",
                      PRESSABLE,
                      selectedDay === day
                        ? "border-emerald-600 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200"
                        : "border-border bg-card text-muted-foreground hover:text-foreground",
                    )}
                    key={day}
                    onClick={() => setSelectedDay(day)}
                    type="button"
                  >
                    Day {day}
                  </button>
                ))}
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                {dayMeals.map((meal) => (
                  <article
                    className="flex flex-col justify-between gap-4 rounded-3xl bg-card p-5 shadow-xs ring-1 ring-border/60"
                    key={meal.meal_id}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-0.5 font-mono text-[11px] uppercase",
                            MINT_PILL,
                          )}
                        >
                          {meal.meal_type} · {meal.prep_minutes} min
                        </span>
                        <span className="font-display-sn text-base font-extrabold tabular-nums">
                          {meal.calories} kcal
                        </span>
                      </div>
                      <h3 className="font-display-sn text-lg font-bold text-foreground">
                        {meal.name}
                      </h3>
                      <p className="text-sm text-muted-foreground">{meal.description}</p>
                      <p className="font-mono text-xs text-muted-foreground tabular-nums">
                        P {meal.protein_grams}g · C {meal.carbs_grams}g · F {meal.fat_grams}g
                      </p>
                      <ul className="space-y-1 text-xs text-foreground/85">
                        {meal.ingredients.map((ing, i) => (
                          <li key={`${ing.name}-${i}`}>
                            • {ing.name} ({ing.quantity})
                          </li>
                        ))}
                      </ul>
                      <p className="rounded-2xl bg-muted/45 p-3 text-xs leading-relaxed text-muted-foreground">
                        {meal.instructions}
                      </p>
                    </div>

                    <button
                      className={cn(PLATE_SECONDARY_BUTTON, "w-full justify-center gap-2 text-xs")}
                      onClick={() => void logMeal(activePlan.plan_id, meal.meal_id)}
                      type="button"
                    >
                      <UtensilsIcon className="size-3.5" />
                      <span>Log this meal to today</span>
                    </button>
                  </article>
                ))}
              </div>
            </>
          ) : (
            <section className="space-y-4 rounded-3xl bg-card p-5 shadow-xs ring-1 ring-border/60 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display-sn text-lg font-bold">Shopping Checklist</h2>
                <div className="flex gap-1.5">
                  {(["category", "day"] as const).map((group) => (
                    <button
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs font-semibold capitalize",
                        groceryGroupBy === group
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-border bg-background text-muted-foreground",
                      )}
                      key={group}
                      onClick={() => setGroceryGroupBy(group)}
                      type="button"
                    >
                      By {group}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                {groupedGroceries.map(([groupName, groupItems]) => (
                  <div className="space-y-2" key={groupName}>
                    <h3 className="font-mono text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                      {groupName}
                    </h3>
                    <ul className="space-y-1.5">
                      {groupItems.map((item) => (
                        <li key={`${groupName}-${item.item_id}`}>
                          <button
                            aria-pressed={item.is_checked}
                            className="flex w-full items-center gap-3 rounded-2xl border border-border/70 bg-background px-3.5 py-2.5 text-left transition-colors hover:bg-muted/50"
                            onClick={() => void toggleGrocery(item)}
                            type="button"
                          >
                            <span
                              className={cn(
                                "flex size-5 shrink-0 items-center justify-center rounded-md border",
                                item.is_checked
                                  ? "border-emerald-600 bg-emerald-600 text-white"
                                  : "border-border",
                              )}
                            >
                              {item.is_checked ? <CheckIcon className="size-3.5" /> : null}
                            </span>
                            <span
                              className={cn(
                                "flex-1 text-sm font-medium",
                                item.is_checked && "text-muted-foreground line-through",
                              )}
                            >
                              {item.name}
                            </span>
                            <span className="font-mono text-xs text-muted-foreground">
                              {item.quantity}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}
        </section>
      ) : (
        <div className="rounded-3xl border border-dashed border-border bg-card/70 p-8 text-center">
          <p className="font-display-sn text-base font-bold text-foreground">
            No meal plans created yet
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Select your diet style and daily calorie target above to build your first meal plan and
            grocery checklist.
          </p>
        </div>
      )}
    </div>
  );
}
