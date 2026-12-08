"use client";

import { useState } from "react";

import type { DailyWellness } from "../../lib/fitness/contracts";
import { PRESSABLE } from "../../lib/ui/surfaces";
import { cn } from "../../lib/ui/utils";
import { DropletIcon, XIcon } from "../plate-icons";
import { PLATE_PRIMARY_BUTTON, PLATE_SECONDARY_BUTTON } from "../ui-primitives";

const SLEEP_QUALITY_LABELS = [
  { value: 1, label: "Poor" },
  { value: 2, label: "Fair" },
  { value: 3, label: "Good" },
] as const;

const STRESS_LABELS = [
  { value: 1, label: "Calm" },
  { value: 2, label: "Moderate" },
  { value: 3, label: "High" },
] as const;

function ModalFrame({
  open,
  title,
  description,
  onClose,
  children,
}: Readonly<{
  open: boolean;
  title: string;
  description: string;
  onClose: () => void;
  children: React.ReactNode;
}>) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <button
        aria-label={`Close ${title}`}
        className="fixed inset-0 bg-black/45 backdrop-blur-xs"
        onClick={onClose}
        type="button"
      />
      <div
        aria-label={title}
        aria-modal="true"
        className="relative z-10 w-full max-w-lg rounded-t-3xl bg-card p-5 shadow-xl ring-1 ring-border/70 sm:rounded-3xl sm:p-6"
        role="dialog"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display-sn text-xl font-extrabold tracking-tight text-foreground">
              {title}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          </div>
          <button
            aria-label="Close modal"
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground hover:text-foreground",
              PRESSABLE,
            )}
            onClick={onClose}
            type="button"
          >
            <XIcon className="size-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function WaterSheet({
  open,
  localDate,
  wellness,
  onClose,
  onLogged,
}: Readonly<{
  open: boolean;
  localDate: string;
  wellness: DailyWellness;
  onClose: () => void;
  onLogged: () => Promise<void> | void;
}>) {
  const [customMl, setCustomMl] = useState("250");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function addWater(amountMl: number) {
    if (!Number.isFinite(amountMl) || amountMl < 50 || amountMl > 5000 || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/patient/fitness/entries/water", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ local_date: localDate, water_ml: Math.round(amountMl) }),
      });
      if (!res.ok) {
        setError("Could not save water intake right now.");
        return;
      }
      await onLogged();
      onClose();
    } catch {
      setError("Could not save water intake right now.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModalFrame
      description={`Logged so far: ${wellness.water_ml} ml of ${wellness.water_goal_ml} ml goal.`}
      onClose={onClose}
      open={open}
      title="Pour water"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2.5">
          {[
            { label: "Cup", ml: 250 },
            { label: "Bottle", ml: 500 },
            { label: "Flask", ml: 750 },
          ].map((preset) => (
            <button
              className={cn(
                "flex flex-col items-center gap-1 rounded-2xl border border-sky-500/25 bg-sky-500/[0.07] p-3.5 text-center transition-colors hover:bg-sky-500/[0.14] dark:text-sky-200",
                PRESSABLE,
              )}
              disabled={busy}
              key={preset.ml}
              onClick={() => void addWater(preset.ml)}
              type="button"
            >
              <DropletIcon className="size-5 text-sky-600 dark:text-sky-400" />
              <span className="font-display-sn text-base font-bold tabular-nums">
                +{preset.ml} ml
              </span>
              <span className="text-xs text-muted-foreground">{preset.label}</span>
            </button>
          ))}
        </div>

        <form
          className="flex items-end gap-2.5 pt-1"
          onSubmit={(event) => {
            event.preventDefault();
            void addWater(Number(customMl));
          }}
        >
          <label className="grid flex-1 gap-1.5 text-xs font-semibold text-muted-foreground">
            <span>Custom volume (ml)</span>
            <input
              className="h-11 rounded-2xl border border-border bg-background px-3.5 text-sm font-medium text-foreground tabular-nums focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:outline-none"
              max={5000}
              min={50}
              onChange={(e) => setCustomMl(e.target.value)}
              type="number"
              value={customMl}
            />
          </label>
          <button className={cn(PLATE_PRIMARY_BUTTON, "h-11 px-5")} disabled={busy} type="submit">
            {busy ? "Saving…" : "Add"}
          </button>
        </form>
        {error ? (
          <p className="text-xs font-semibold text-rose-600" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </ModalFrame>
  );
}

export function CheckInSheet({
  open,
  localDate,
  wellness,
  onClose,
  onSaved,
}: Readonly<{
  open: boolean;
  localDate: string;
  wellness: DailyWellness;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}>) {
  const [sleepHours, setSleepHours] = useState(
    wellness.sleep_hours !== null ? String(wellness.sleep_hours) : "7.5",
  );
  const [sleepQuality, setSleepQuality] = useState<number>(wellness.sleep_quality ?? 3);
  const [stressLevel, setStressLevel] = useState<number>(wellness.stress_level ?? 1);
  const [steps, setSteps] = useState(wellness.steps > 0 ? String(wellness.steps) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/patient/fitness/entries/check-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          local_date: localDate,
          sleep_hours: sleepHours.trim() ? Number(sleepHours) : null,
          sleep_quality: sleepQuality,
          stress_level: stressLevel,
          steps: steps.trim() ? Number(steps) : null,
        }),
      });
      if (!res.ok) {
        setError("Could not save wellness check-in.");
        return;
      }
      await onSaved();
      onClose();
    } catch {
      setError("Could not save wellness check-in.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModalFrame
      description="Record sleep duration, sleep quality, daily stress, and step count."
      onClose={onClose}
      open={open}
      title="Daily wellness check-in"
    >
      <form className="space-y-4" onSubmit={(e) => void save(e)}>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-semibold text-foreground">
            <span>Sleep (hours)</span>
            <input
              className="h-11 rounded-2xl border border-border bg-background px-3.5 text-sm font-medium tabular-nums focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:outline-none"
              max={24}
              min={0}
              onChange={(e) => setSleepHours(e.target.value)}
              step="0.5"
              type="number"
              value={sleepHours}
            />
          </label>
          <label className="grid gap-1.5 text-sm font-semibold text-foreground">
            <span>Steps today (optional)</span>
            <input
              className="h-11 rounded-2xl border border-border bg-background px-3.5 text-sm font-medium tabular-nums focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:outline-none"
              max={200000}
              min={0}
              onChange={(e) => setSteps(e.target.value)}
              placeholder={`Goal ${wellness.step_goal}`}
              type="number"
              value={steps}
            />
          </label>
        </div>

        <div className="space-y-2">
          <span className="block text-sm font-semibold text-foreground">Sleep quality</span>
          <div className="grid grid-cols-3 gap-2">
            {SLEEP_QUALITY_LABELS.map((opt) => (
              <button
                aria-pressed={sleepQuality === opt.value}
                className={cn(
                  "rounded-2xl border py-2.5 text-sm font-semibold transition-colors",
                  PRESSABLE,
                  sleepQuality === opt.value
                    ? "border-violet-600 bg-violet-600 text-white"
                    : "border-border bg-background text-foreground hover:bg-muted",
                )}
                key={opt.value}
                onClick={() => setSleepQuality(opt.value)}
                type="button"
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <span className="block text-sm font-semibold text-foreground">Stress level</span>
          <div className="grid grid-cols-3 gap-2">
            {STRESS_LABELS.map((opt) => (
              <button
                aria-pressed={stressLevel === opt.value}
                className={cn(
                  "rounded-2xl border py-2.5 text-sm font-semibold transition-colors",
                  PRESSABLE,
                  stressLevel === opt.value
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-border bg-background text-foreground hover:bg-muted",
                )}
                key={opt.value}
                onClick={() => setStressLevel(opt.value)}
                type="button"
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {error ? (
          <p className="text-xs font-semibold text-rose-600" role="alert">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2.5 pt-1">
          <button className={cn(PLATE_PRIMARY_BUTTON, "flex-1")} disabled={busy} type="submit">
            {busy ? "Saving…" : "Save check-in"}
          </button>
          <button className={PLATE_SECONDARY_BUTTON} onClick={onClose} type="button">
            Cancel
          </button>
        </div>
      </form>
    </ModalFrame>
  );
}
