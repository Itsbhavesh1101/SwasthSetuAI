"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import type { FitnessEntry, MealType } from "../../lib/fitness/contracts";
import { PRESSABLE } from "../../lib/ui/surfaces";
import { cn } from "../../lib/ui/utils";
import { ArrowLeftIcon, TrashIcon } from "../plate-icons";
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

const MEAL_SLOTS: MealType[] = ["breakfast", "lunch", "dinner", "snack"];

export function FitnessEntryDetail({ entryId }: Readonly<{ entryId: string }>) {
  const router = useRouter();
  const [entry, setEntry] = useState<FitnessEntry | null>(null);
  const [anonymous, setAnonymous] = useState(false);
  const [failed, setFailed] = useState(false);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [mealType, setMealType] = useState<MealType>("lunch");
  const [calories, setCalories] = useState("");
  const [protein, setProtein] = useState("");
  const [carbs, setCarbs] = useState("");
  const [fat, setFat] = useState("");
  const [fiber, setFiber] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    void fetch(`/api/patient/fitness/entries/${encodeURIComponent(entryId)}`, {
      cache: "no-store",
    })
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
        const loaded = (await res.json()) as FitnessEntry;
        setEntry(loaded);
        setTitle(loaded.title);
        setNotes(loaded.notes ?? "");
        if (loaded.meal_type) setMealType(loaded.meal_type);
        setCalories(loaded.calories !== null ? String(loaded.calories) : "");
        setProtein(loaded.protein_grams !== null ? String(loaded.protein_grams) : "");
        setCarbs(loaded.carbs_grams !== null ? String(loaded.carbs_grams) : "");
        setFat(loaded.fat_grams !== null ? String(loaded.fat_grams) : "");
        setFiber(loaded.fiber_grams !== null ? String(loaded.fiber_grams) : "");
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [entryId]);

  if (anonymous) {
    return (
      <div className="page-stack page-stack--narrow">
        <PageHeader eyebrow="Fitness Tracker" title="Sign in required" />
        <StatusBanner title="Private fitness record" tone="info">
          <ActionLink href="/login">Sign in</ActionLink>
        </StatusBanner>
      </div>
    );
  }
  if (failed) return <ErrorState onRetry={() => router.refresh()} />;
  if (!entry) return <LoadingState label="Loading entry details" />;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!entry || busy) return;
    setBusy(true);
    setMessage("");
    try {
      const payload: Record<string, unknown> = {
        title: title.trim() || entry.title,
        notes: notes.trim() || null,
      };
      if (entry.entry_type === "food") {
        payload.meal_type = mealType;
        payload.calories = calories ? Number(calories) : 0;
        payload.protein_grams = protein ? Number(protein) : 0;
        payload.carbs_grams = carbs ? Number(carbs) : 0;
        payload.fat_grams = fat ? Number(fat) : 0;
        payload.fiber_grams = fiber ? Number(fiber) : 0;
      }
      const res = await fetch(`/api/patient/fitness/entries/${encodeURIComponent(entryId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        setMessage("Could not update entry.");
        return;
      }
      setEntry((await res.json()) as FitnessEntry);
      setMessage("Changes saved to logbook.");
    } catch {
      setMessage("Could not update entry.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/patient/fitness/entries/${encodeURIComponent(entryId)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        router.push("/fitness");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-stack page-stack--narrow plate-rise">
      <PageHeader
        actions={
          <div className="flex flex-wrap gap-2">
            <Link className={cn(PLATE_SECONDARY_BUTTON, "gap-1.5")} href="/fitness">
              <ArrowLeftIcon className="size-4" />
              <span>Back to Logbook</span>
            </Link>
            <button
              className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/[0.08] px-4 text-sm font-semibold text-rose-700 hover:bg-rose-500/[0.15] dark:text-rose-300"
              disabled={busy}
              onClick={() => void remove()}
              type="button"
            >
              <TrashIcon className="size-4" />
              <span>Delete</span>
            </button>
          </div>
        }
        eyebrow={`Fitness entry · ${entry.entry_type.replace("_", " ")}`}
        title={entry.title}
      />

      <FitnessSubnav />

      {entry.photo_id ? (
        <div className="overflow-hidden rounded-3xl bg-card shadow-xs ring-1 ring-border/70">
          <Image
            alt={entry.title}
            className="max-h-80 w-full object-cover"
            height={320}
            src={`/api/patient/fitness/photos/${entry.photo_id}`}
            unoptimized
            width={640}
          />
        </div>
      ) : null}

      {entry.entry_type === "food" ? (
        <section
          aria-label="Nutrition facts"
          className="rounded-3xl border-2 border-foreground bg-card p-5 shadow-xs sm:p-6"
        >
          <h2 className="font-display-sn border-b-4 border-foreground pb-2 text-2xl font-extrabold tracking-tight">
            Nutrition Facts
          </h2>
          <div className="flex items-baseline justify-between border-b-2 border-foreground py-2.5">
            <span className="text-sm font-bold">Calories</span>
            <span className="font-display-sn text-3xl font-extrabold tabular-nums">
              {Math.round(Number(calories || 0))} kcal
            </span>
          </div>
          <dl className="divide-y divide-border text-sm">
            {[
              ["Protein", `${protein || 0} g`],
              ["Total Carbohydrate", `${carbs || 0} g`],
              ["Dietary Fiber", `${fiber || 0} g`],
              ["Total Fat", `${fat || 0} g`],
            ].map(([label, val]) => (
              <div className="flex items-center justify-between py-2" key={label}>
                <dt className="font-semibold text-foreground">{label}</dt>
                <dd className="font-mono font-bold tabular-nums">{val}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      <form
        className="space-y-4 rounded-3xl bg-card p-5 shadow-xs ring-1 ring-border/70 sm:p-6"
        onSubmit={(e) => void save(e)}
      >
        <label className="grid gap-1.5 text-sm font-semibold">
          <span>Title</span>
          <input
            className="h-11 rounded-2xl border border-border bg-background px-3.5 text-sm font-medium focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:outline-none"
            onChange={(e) => setTitle(e.target.value)}
            required
            type="text"
            value={title}
          />
        </label>

        {entry.entry_type === "food" ? (
          <>
            <div className="space-y-2">
              <span className="block text-sm font-semibold">Meal slot</span>
              <div className="grid grid-cols-4 gap-2">
                {MEAL_SLOTS.map((slot) => (
                  <button
                    aria-pressed={mealType === slot}
                    className={cn(
                      "rounded-2xl border py-2 text-xs font-semibold capitalize",
                      PRESSABLE,
                      mealType === slot
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-border bg-background text-muted-foreground hover:text-foreground",
                    )}
                    key={slot}
                    onClick={() => setMealType(slot)}
                    type="button"
                  >
                    {slot}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {[
                ["Calories", calories, setCalories],
                ["Protein (g)", protein, setProtein],
                ["Carbs (g)", carbs, setCarbs],
                ["Fat (g)", fat, setFat],
                ["Fiber (g)", fiber, setFiber],
              ].map(([label, val, setter]) => (
                <label
                  className="grid gap-1 text-xs font-semibold text-muted-foreground"
                  key={String(label)}
                >
                  <span>{String(label)}</span>
                  <input
                    className="h-11 rounded-2xl border border-border bg-background px-3 text-sm font-medium text-foreground tabular-nums"
                    min={0}
                    onChange={(e) => (setter as (v: string) => void)(e.target.value)}
                    step="0.1"
                    type="number"
                    value={String(val)}
                  />
                </label>
              ))}
            </div>
          </>
        ) : null}

        <label className="grid gap-1.5 text-sm font-semibold">
          <span>Notes</span>
          <textarea
            className="min-h-24 rounded-2xl border border-border bg-background p-3.5 text-sm font-medium focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:outline-none"
            onChange={(e) => setNotes(e.target.value)}
            value={notes}
          />
        </label>

        {message ? (
          <p className="rounded-2xl bg-emerald-500/10 px-4 py-2.5 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
            {message}
          </p>
        ) : null}

        <button className={PLATE_PRIMARY_BUTTON} disabled={busy} type="submit">
          {busy ? "Saving…" : "Save changes"}
        </button>
      </form>
    </div>
  );
}
