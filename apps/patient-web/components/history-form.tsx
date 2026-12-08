"use client";

import { FormEvent, useState } from "react";

import type { HistoryFactType, HistoryItem, HistoryPayload } from "../lib/history/contracts";
import { cn } from "../lib/ui/utils";
import { PLATE_PRIMARY_BUTTON, PLATE_SECONDARY_BUTTON } from "./ui-primitives";

const labels: Record<HistoryFactType, string> = {
  PROBLEM: "Condition",
  MEDICATION: "Medicine",
  ALLERGY: "Allergy",
  PROCEDURE: "Procedure",
  OBSERVATION: "Observation",
  INVESTIGATION: "Investigation or test",
};

const placeholders: Record<HistoryFactType, string> = {
  PROBLEM: "e.g. Migraine, Asthma, Hypertension",
  MEDICATION: "e.g. Paracetamol, Metformin, Cetirizine",
  ALLERGY: "e.g. Penicillin, Peanuts, Dust mite",
  PROCEDURE: "e.g. Appendectomy, Wisdom tooth extraction",
  OBSERVATION: "e.g. Blood Pressure, Fasting Glucose",
  INVESTIGATION: "e.g. Complete Blood Count, Chest X-Ray",
};

const FIELD =
  "w-full min-h-11 rounded-xl border border-input bg-background px-3.5 py-2 text-sm text-foreground shadow-xs transition-[color,box-shadow,border-color] outline-none placeholder:text-muted-foreground focus-visible:border-emerald-600 focus-visible:ring-[3px] focus-visible:ring-emerald-600/20 dark:bg-white/[0.04]";

function text(data: FormData, name: string) {
  const value = String(data.get(name) ?? "").trim();
  return value || undefined;
}

function instant(data: FormData, name: string) {
  const value = text(data, name);
  return value ? new Date(value).toISOString() : undefined;
}

function payload(data: FormData, factType: HistoryFactType): HistoryPayload {
  const result: HistoryPayload = { fact_type: factType };
  const add = (name: string, value: string | undefined) => {
    if (value !== undefined) result[name] = value;
  };
  if (factType === "PROBLEM") {
    add("label", text(data, "label"));
    add("status", text(data, "status"));
    add("onset", text(data, "onset"));
    add("resolution", text(data, "resolution"));
  } else if (factType === "MEDICATION") {
    add("name", text(data, "label"));
    add("status", text(data, "status"));
    add("dose", text(data, "dose"));
    add("dose_unit", text(data, "unit"));
    add("frequency", text(data, "frequency"));
    add("indication", text(data, "notes"));
  } else if (factType === "ALLERGY") {
    add("substance", text(data, "label"));
    add("status", text(data, "status"));
    add("reaction", text(data, "notes"));
    add("severity", text(data, "severity"));
  } else if (factType === "PROCEDURE") {
    add("name", text(data, "label"));
    add("performed_at", instant(data, "performedAt"));
    add("facility", text(data, "facility"));
    add("notes", text(data, "notes"));
  } else if (factType === "OBSERVATION") {
    add("observation_type", text(data, "label"));
    add("text_value", text(data, "observationValue"));
    add("unit", text(data, "unit"));
  } else {
    add("investigation_type", text(data, "label"));
    add("status", text(data, "status"));
    add("performed_at", instant(data, "performedAt"));
    add("result_summary", text(data, "notes"));
  }
  return result;
}

export function HistoryForm({
  correction,
  initialFactType,
  onCancel,
  onSaved,
}: Readonly<{
  correction?: HistoryItem;
  initialFactType?: HistoryFactType;
  onCancel?: () => void;
  onSaved: (message: string) => void;
}>) {
  const [factType, setFactType] = useState<HistoryFactType>(
    correction?.factType ?? initialFactType ?? "PROBLEM",
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    setBusy(true);
    setMessage("");
    const body = payload(new FormData(form), factType);
    const url = correction
      ? `/api/patient/history/${correction.factId}/supersede`
      : "/api/patient/history";
    try {
      const result = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!result.ok) {
        setMessage(
          result.status === 409
            ? "This entry changed. Reload your history and try again."
            : "The entry could not be saved. Check the details and try again.",
        );
        return;
      }
      form.reset();
      const savedText = correction
        ? "The corrected entry has been saved."
        : "The entry has been added.";
      setMessage(savedText);
      onSaved(savedText);
    } catch {
      setMessage("The entry could not be saved. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const needsStatus = ["PROBLEM", "MEDICATION", "ALLERGY", "INVESTIGATION"].includes(factType);
  return (
    <form
      className="history-form panel space-y-5 rounded-3xl bg-card p-5 shadow-xs ring-1 ring-border/70 sm:p-6"
      onSubmit={submit}
    >
      <div className="space-y-1">
        <p className="font-mono text-[11px] font-medium tracking-[0.12em] text-emerald-700 uppercase dark:text-emerald-400">
          {correction ? "Update an entry" : "Add to your history"}
        </p>
        <h2 className="font-display-sn text-xl font-bold tracking-tight text-foreground">
          {correction ? `Update “${correction.label}”` : "Record health information"}
        </h2>
        <p className="m-0 text-sm text-muted-foreground">
          Enter information you know. You can update it later without losing older notes.
        </p>
      </div>
      <div className="form-grid grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm font-semibold text-foreground">
          <span>Category</span>
          <select
            className={FIELD}
            disabled={Boolean(correction)}
            name="factType"
            onChange={(event) => setFactType(event.target.value as HistoryFactType)}
            value={factType}
          >
            {Object.entries(labels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-semibold text-foreground">
          <span>{labels[factType]} name</span>
          <input
            className={FIELD}
            defaultValue={correction?.label ?? ""}
            maxLength={256}
            name="label"
            placeholder={placeholders[factType]}
            required
          />
        </label>
        {needsStatus ? (
          <label className="grid gap-1.5 text-sm font-semibold text-foreground">
            <span>Status</span>
            {factType === "PROBLEM" || factType === "MEDICATION" ? (
              <select
                className={FIELD}
                defaultValue={correction?.status ?? "ACTIVE"}
                name="status"
                required
              >
                <option value="ACTIVE">Active</option>
                <option value="HISTORICAL">Historical</option>
                {factType === "PROBLEM" ? (
                  <option value="RESOLVED">Resolved</option>
                ) : (
                  <option value="STOPPED">Stopped</option>
                )}
                <option value="UNKNOWN">Unknown</option>
              </select>
            ) : (
              <input
                className={FIELD}
                defaultValue={correction?.status ?? "ACTIVE"}
                maxLength={64}
                name="status"
                required
              />
            )}
          </label>
        ) : null}
        {factType === "PROBLEM" ? (
          <>
            <label className="grid gap-1.5 text-sm font-semibold text-foreground">
              <span>Started on (optional)</span>
              <input className={FIELD} name="onset" type="date" />
            </label>
            <label className="grid gap-1.5 text-sm font-semibold text-foreground">
              <span>Resolved on (optional)</span>
              <input className={FIELD} name="resolution" type="date" />
            </label>
          </>
        ) : null}
        {factType === "MEDICATION" ? (
          <>
            <label className="grid gap-1.5 text-sm font-semibold text-foreground">
              <span>Dose (optional)</span>
              <input className={FIELD} inputMode="decimal" name="dose" />
            </label>
            <label className="grid gap-1.5 text-sm font-semibold text-foreground">
              <span>Dose unit (optional)</span>
              <input className={FIELD} maxLength={128} name="unit" />
            </label>
            <label className="grid gap-1.5 text-sm font-semibold text-foreground">
              <span>How often (optional)</span>
              <input className={FIELD} maxLength={128} name="frequency" />
            </label>
          </>
        ) : null}
        {factType === "ALLERGY" ? (
          <label className="grid gap-1.5 text-sm font-semibold text-foreground">
            <span>Severity (optional)</span>
            <input className={FIELD} maxLength={128} name="severity" />
          </label>
        ) : null}
        {factType === "PROCEDURE" || factType === "INVESTIGATION" ? (
          <label className="grid gap-1.5 text-sm font-semibold text-foreground">
            <span>When (optional)</span>
            <input className={FIELD} name="performedAt" type="datetime-local" />
          </label>
        ) : null}
        {factType === "PROCEDURE" ? (
          <label className="grid gap-1.5 text-sm font-semibold text-foreground">
            <span>Facility (optional)</span>
            <input className={FIELD} maxLength={256} name="facility" />
          </label>
        ) : null}
        {factType === "OBSERVATION" ? (
          <>
            <label className="grid gap-1.5 text-sm font-semibold text-foreground">
              <span>Value</span>
              <input className={FIELD} maxLength={2000} name="observationValue" required />
            </label>
            <label className="grid gap-1.5 text-sm font-semibold text-foreground">
              <span>Unit (optional)</span>
              <input className={FIELD} maxLength={128} name="unit" />
            </label>
          </>
        ) : null}
        {!["PROBLEM", "OBSERVATION"].includes(factType) ? (
          <label className="grid gap-1.5 text-sm font-semibold text-foreground sm:col-span-2">
            <span>
              {factType === "ALLERGY" ? "Reaction" : factType === "MEDICATION" ? "Reason" : "Notes"}{" "}
              (optional)
            </span>
            <textarea className={FIELD} maxLength={2000} name="notes" rows={3} />
          </label>
        ) : null}
      </div>
      {message ? (
        <p
          aria-live="polite"
          className="form-message rounded-2xl bg-emerald-500/10 px-4 py-3 text-sm font-semibold text-emerald-800 dark:text-emerald-300"
        >
          {message}
        </p>
      ) : null}
      <div className="inline-actions">
        <button
          className={cn("button button--primary", PLATE_PRIMARY_BUTTON)}
          disabled={busy}
          type="submit"
        >
          {busy ? "Saving…" : correction ? "Save correction" : "Add entry"}
        </button>
        {onCancel ? (
          <button
            className={cn("button button--secondary", PLATE_SECONDARY_BUTTON)}
            onClick={onCancel}
            type="button"
          >
            Cancel
          </button>
        ) : null}
      </div>
    </form>
  );
}
