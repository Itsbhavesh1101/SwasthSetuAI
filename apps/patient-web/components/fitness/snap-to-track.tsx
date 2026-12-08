"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ChangeEvent, useEffect, useState } from "react";

import type {
  FitnessDayOverview,
  FoodBreakdownItem,
  MealType,
  SnapMealAnalysis,
} from "../../lib/fitness/contracts";
import { PRESSABLE } from "../../lib/ui/surfaces";
import { cn } from "../../lib/ui/utils";
import { CameraIcon, CheckIcon, PlusIcon, SparklesIcon, TrashIcon } from "../plate-icons";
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

const QUICK_PRESETS = [
  "2 whole wheat roti, dal tadka, and curd",
  "Steamed idli with sambar and chai",
  "Vegetable poha and boiled eggs",
  "Grilled paneer cubes and fresh sprouts salad",
  "Grilled chicken breast, brown rice, and salad",
] as const;

export function SnapToTrack() {
  const router = useRouter();
  const [overview, setOverview] = useState<FitnessDayOverview | null>(null);
  const [anonymous, setAnonymous] = useState(false);
  const [failed, setFailed] = useState(false);

  const [description, setDescription] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [photoId, setPhotoId] = useState<string | null>(null);
  const [useAi, setUseAi] = useState(false);

  const [analysis, setAnalysis] = useState<SnapMealAnalysis | null>(null);
  const [items, setItems] = useState<FoodBreakdownItem[]>([]);
  const [mealName, setMealName] = useState("");
  const [mealType, setMealType] = useState<MealType>("lunch");
  const [newItemText, setNewItemText] = useState("");
  const [busy, setBusy] = useState(false);
  const [consentBusy, setConsentBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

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
        setOverview(data);
        setUseAi(data.ai_consent_active && data.ai_configured);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  function onFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setPhotoId(null);
    // CSP enforces `img-src 'self' data:` — use FileReader data URL instead of blob URL
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPreviewUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  async function toggleAiConsent(grant: boolean) {
    if (consentBusy) return;
    setConsentBusy(true);
    setError("");
    try {
      const res = await fetch("/api/patient/fitness/consent", {
        method: grant ? "POST" : "DELETE",
      });
      if (!res.ok) {
        setError("Could not update external AI consent setting.");
        return;
      }
      const data = (await res.json()) as { active: boolean };
      setOverview((prev) => (prev ? { ...prev, ai_consent_active: data.active } : prev));
      setUseAi(data.active && Boolean(overview?.ai_configured));
    } catch {
      setError("Could not update external AI consent setting.");
    } finally {
      setConsentBusy(false);
    }
  }

  async function runAnalysis() {
    if (busy || (!description.trim() && !selectedFile)) return;
    setBusy(true);
    setError("");
    try {
      let uploadedPhotoId = photoId;
      if (selectedFile && !uploadedPhotoId) {
        const form = new FormData();
        form.append("file", selectedFile);
        const upRes = await fetch("/api/patient/fitness/photos", {
          method: "POST",
          body: form,
        });
        if (!upRes.ok) {
          setError("Could not upload photo. Ensure it is JPEG, PNG, or WebP under 5 MiB.");
          setBusy(false);
          return;
        }
        const upJson = (await upRes.json()) as { photo_id: string };
        uploadedPhotoId = upJson.photo_id;
        setPhotoId(uploadedPhotoId);
      }

      const res = await fetch("/api/patient/fitness/snap/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: description.trim(),
          photo_id: uploadedPhotoId,
          use_ai: useAi && Boolean(overview?.ai_consent_active),
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        setError(body.error?.message || "Could not estimate meal nutrition right now.");
        return;
      }
      const result = (await res.json()) as SnapMealAnalysis;
      setAnalysis(result);
      setItems(result.items);
      setMealName(result.meal_name);
      if (result.meal_type) setMealType(result.meal_type);
    } catch {
      setError("Could not estimate meal nutrition right now.");
    } finally {
      setBusy(false);
    }
  }

  async function addEstimatedItem() {
    if (!newItemText.trim()) return;
    setError("");
    try {
      const res = await fetch("/api/patient/fitness/snap/estimate-item", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: newItemText.trim() }),
      });
      if (res.ok) {
        const estimated = (await res.json()) as FoodBreakdownItem;
        setItems((prev) => [...prev, estimated]);
        setNewItemText("");
      }
    } catch {
      setError("Could not estimate item.");
    }
  }

  async function saveMeal() {
    if (saving || items.length === 0) return;
    setSaving(true);
    setError("");
    const totals = items.reduce(
      (acc, cur) => ({
        calories: acc.calories + cur.calories,
        protein: acc.protein + cur.protein,
        carbs: acc.carbs + cur.carbs,
        fat: acc.fat + cur.fat,
        fiber: acc.fiber + cur.fiber,
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 },
    );

    try {
      const res = await fetch("/api/patient/fitness/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entry_type: "food",
          title: mealName.trim() || "Scanned Meal",
          meal_type: mealType,
          photo_id: photoId,
          calories: Math.round(totals.calories),
          protein_grams: Number(totals.protein.toFixed(1)),
          carbs_grams: Number(totals.carbs.toFixed(1)),
          fat_grams: Number(totals.fat.toFixed(1)),
          fiber_grams: Number(totals.fiber.toFixed(1)),
          metadata: {
            snap_source: analysis?.source ?? "deterministic_catalog",
            items,
          },
        }),
      });
      if (!res.ok) {
        setError("Could not save meal to logbook.");
        return;
      }
      router.push("/fitness");
    } catch {
      setError("Could not save meal to logbook.");
    } finally {
      setSaving(false);
    }
  }

  if (anonymous) {
    return (
      <div className="page-stack page-stack--narrow">
        <PageHeader eyebrow="Fitness Tracker" title="Scan & log a meal" />
        <StatusBanner title="Sign in required" tone="info">
          <ActionLink href="/login">Sign in</ActionLink>
        </StatusBanner>
      </div>
    );
  }
  if (failed) return <ErrorState onRetry={() => router.refresh()} />;
  if (!overview) return <LoadingState label="Preparing Snap Meal scanner" />;

  const sumCalories = Math.round(items.reduce((s, x) => s + x.calories, 0));
  const sumProtein = Math.round(items.reduce((s, x) => s + x.protein, 0));
  const sumCarbs = Math.round(items.reduce((s, x) => s + x.carbs, 0));
  const sumFat = Math.round(items.reduce((s, x) => s + x.fat, 0));

  return (
    <div className="page-stack plate-rise">
      <PageHeader
        actions={
          <Link className={PLATE_SECONDARY_BUTTON} href="/fitness">
            Back to Logbook
          </Link>
        }
        description="Upload a meal photo or describe what you ate to inspect an item-by-item nutrition estimate and save directly to today's Fitness Logbook."
        eyebrow="SwasthyaSetu · Snap to Track"
        title="Scan & Analyze Meal"
      />

      <FitnessSubnav clinicalContext={overview.clinical_context} />

      {/* Explicit Consent Banner for Optional Gemini Vision Analysis */}
      <section className="rounded-3xl border border-border/70 bg-card p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-1">
            <p className="font-mono text-[11px] font-semibold tracking-wider text-emerald-700 uppercase dark:text-emerald-300">
              AI Photo Recognition Privacy ({overview.notice_version})
            </p>
            <p className="text-sm font-medium text-foreground">
              {overview.ai_consent_active
                ? "External AI vision analysis is enabled for your account. Offline catalog matching remains available anytime."
                : "Offline food catalog lookup is active by default (zero external calls). Enable optional consent below to allow Gemini photo inspection when configured."}
            </p>
          </div>
          {overview.ai_consent_active ? (
            <button
              className={PLATE_SECONDARY_BUTTON}
              disabled={consentBusy}
              onClick={() => void toggleAiConsent(false)}
              type="button"
            >
              Withdraw AI permission
            </button>
          ) : (
            <button
              className={PLATE_PRIMARY_BUTTON}
              disabled={consentBusy}
              onClick={() => void toggleAiConsent(true)}
              type="button"
            >
              <CheckIcon className="size-4" />
              <span>Enable meal photo AI</span>
            </button>
          )}
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Upload & Describe Card */}
        <section className="space-y-4 rounded-3xl bg-card p-5 shadow-xs ring-1 ring-border/60 sm:p-6">
          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-border bg-muted/35 p-6 text-center transition-colors hover:bg-muted/60">
            <input
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={onFileSelect}
              type="file"
            />
            {previewUrl ? (
              <Image
                alt="Selected meal preview"
                className="max-h-56 w-full rounded-2xl object-cover"
                height={224}
                src={previewUrl}
                unoptimized
                width={448}
              />
            ) : (
              <>
                <span className="flex size-12 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                  <CameraIcon className="size-6" />
                </span>
                <span className="font-display-sn text-base font-bold text-foreground">
                  Upload meal photo (JPEG, PNG, WebP)
                </span>
                <span className="text-xs text-muted-foreground">
                  Up to 5 MiB · Stored privately under your account
                </span>
              </>
            )}
          </label>

          <label className="grid gap-1.5 text-sm font-semibold">
            <span>Meal description (helps offline matching & AI accuracy)</span>
            <textarea
              className="min-h-24 rounded-2xl border border-border bg-background p-3.5 text-sm font-medium focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:outline-none"
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. 2 whole wheat roti, 1 bowl dal tadka, and plain curd"
              value={description}
            />
          </label>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-muted-foreground">
              Quick meal presets
            </span>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PRESETS.map((preset) => (
                <button
                  className={cn(
                    "rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-foreground/85 hover:bg-muted",
                    PRESSABLE,
                  )}
                  key={preset}
                  onClick={() => setDescription(preset)}
                  type="button"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {overview.ai_consent_active ? (
            <label className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <input
                checked={useAi}
                className="size-4 accent-emerald-600"
                disabled={!overview.ai_configured}
                onChange={(e) => setUseAi(e.target.checked)}
                type="checkbox"
              />
              <span>
                Use Gemini Vision when analyzing photo
                {!overview.ai_configured ? " (offline key not set — uses local catalog)" : ""}
              </span>
            </label>
          ) : null}

          {error ? (
            <p
              className="rounded-2xl bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300"
              role="alert"
            >
              {error}
            </p>
          ) : null}

          <button
            className={cn(PLATE_PRIMARY_BUTTON, "w-full gap-2")}
            disabled={busy || (!description.trim() && !selectedFile)}
            onClick={() => void runAnalysis()}
            type="button"
          >
            <SparklesIcon className="size-4" />
            <span>{busy ? "Analyzing meal…" : "Estimate nutrition"}</span>
          </button>
        </section>

        {/* Reviewed Items & Save Card */}
        <section className="space-y-4 rounded-3xl bg-card p-5 shadow-xs ring-1 ring-border/60 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display-sn text-lg font-bold">Nutrition Breakdown</h2>
            {analysis ? (
              <span className="rounded-full bg-emerald-500/12 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                {analysis.source === "gemini_vision" ? "Gemini Vision" : "Local Nutrition Catalog"}
              </span>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
              <span>Meal name</span>
              <input
                className="h-10 rounded-xl border border-border bg-background px-3 text-sm font-semibold text-foreground"
                onChange={(e) => setMealName(e.target.value)}
                placeholder="Meal title"
                type="text"
                value={mealName}
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
              <span>Meal slot</span>
              <select
                className="h-10 rounded-xl border border-border bg-background px-3 text-sm font-semibold text-foreground"
                onChange={(e) => setMealType(e.target.value as MealType)}
                value={mealType}
              >
                <option value="breakfast">Breakfast</option>
                <option value="lunch">Lunch</option>
                <option value="dinner">Dinner</option>
                <option value="snack">Snack</option>
              </select>
            </label>
          </div>

          {items.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              Analyze a meal description or photo on the left, then adjust ingredients before
              saving.
            </p>
          ) : (
            <ul className="space-y-2">
              {items.map((item, idx) => (
                <li
                  className="flex items-center justify-between gap-3 rounded-2xl bg-muted/45 px-3.5 py-2.5"
                  key={`${item.name}-${idx}`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{item.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.portion ?? "1 serving"} · {Math.round(item.calories)} kcal · P{" "}
                      {item.protein}g · C {item.carbs}g · F {item.fat}g
                    </p>
                  </div>
                  <button
                    aria-label={`Remove ${item.name}`}
                    className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-rose-600"
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                    type="button"
                  >
                    <TrashIcon className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="flex gap-2">
            <input
              aria-label="Add another ingredient or item"
              className="h-10 flex-1 rounded-xl border border-border bg-background px-3 text-sm"
              onChange={(e) => setNewItemText(e.target.value)}
              placeholder="Add item (e.g. 1 banana, 2 boiled eggs)"
              type="text"
              value={newItemText}
            />
            <button
              className={cn(PLATE_SECONDARY_BUTTON, "h-10 gap-1 px-3.5 text-xs")}
              disabled={!newItemText.trim()}
              onClick={() => void addEstimatedItem()}
              type="button"
            >
              <PlusIcon className="size-3.5" />
              <span>Add item</span>
            </button>
          </div>

          {items.length > 0 ? (
            <div className="rounded-2xl bg-emerald-500/[0.08] p-4">
              <p className="font-display-sn text-lg font-extrabold text-foreground tabular-nums">
                Total: {sumCalories} kcal
              </p>
              <p className="text-xs font-medium text-muted-foreground tabular-nums">
                Protein {sumProtein} g · Carbs {sumCarbs} g · Fat {sumFat} g
              </p>
              <button
                className={cn(PLATE_PRIMARY_BUTTON, "mt-3 w-full")}
                disabled={saving}
                onClick={() => void saveMeal()}
                type="button"
              >
                {saving ? "Saving to Logbook…" : "Save meal to Logbook"}
              </button>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
