"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";

import type {
  BootstrapPayload,
  DiseaseContextPayload,
  DiseaseMatch,
  SymptomAnalysisResponse,
  SymptomSummary,
} from "../../lib/symptom-checker/contracts";
import { MINT_PILL, PAPER, PRESSABLE } from "../../lib/ui/surfaces";
import { cn } from "../../lib/ui/utils";
import { usePatientWorkspace } from "../patient-workspace-provider";
import {
  ActivityIcon,
  ArrowRightIcon,
  CheckIcon,
  HeartPulseIcon,
  InfoIcon,
  SearchIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  SparklesIcon,
  StethoscopeIcon,
  XIcon,
} from "../plate-icons";
import {
  ErrorState,
  LoadingState,
  Panel,
  PLATE_PRIMARY_BUTTON,
  PLATE_SECONDARY_BUTTON,
} from "../ui-primitives";
import { BodyMapSelector } from "./body-map-selector";
import { ExplainGraphView } from "./explain-graph";
import { GuidanceSubnav } from "./guidance-subnav";

type BootstrapLoad =
  | { status: "loading" }
  | { status: "anonymous" }
  | { status: "error" }
  | { status: "ready"; data: BootstrapPayload };

const MAX_SYMPTOMS = 20;

const URGENCY_BADGE: Record<DiseaseMatch["urgency"], { label: string; classes: string }> = {
  critical: {
    label: "Emergency",
    classes: "border-rose-600/40 bg-rose-600/15 text-rose-800 dark:text-rose-200",
  },
  urgent: {
    label: "Urgent care",
    classes: "border-rose-500/35 bg-rose-500/12 text-rose-800 dark:text-rose-200",
  },
  prompt: {
    label: "Prompt visit",
    classes: "border-amber-500/35 bg-amber-500/12 text-amber-900 dark:text-amber-200",
  },
  routine: {
    label: "Self-care / OPD",
    classes: "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200",
  },
};

export function SymptomPredictor({
  initialQuery = "",
  initialSymptom = "",
}: Readonly<{ initialQuery?: string; initialSymptom?: string }> = {}) {
  const workspace = usePatientWorkspace();
  const initialBootstrap = workspace?.getCached<BootstrapPayload>("symptom:bootstrap");
  const [bootState, setBootState] = useState<BootstrapLoad>(() =>
    initialBootstrap ? { status: "ready", data: initialBootstrap } : { status: "loading" },
  );
  const [sex, setSex] = useState<"male" | "female">(() =>
    initialBootstrap?.sex === "female" ? "female" : "male",
  );
  const [age, setAge] = useState<number>(() =>
    initialBootstrap && Number.isFinite(initialBootstrap.age) ? initialBootstrap.age : 28,
  );
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>(() =>
    initialSymptom.trim() ? [initialSymptom.trim()] : [],
  );
  const [freeText, setFreeText] = useState(() => initialQuery.trim());
  const [useAi, setUseAi] = useState(false);

  const [searchQuery, setSearchQuery] = useState(() => initialQuery.trim());
  const [searchResults, setSearchResults] = useState<SymptomSummary[]>([]);
  const [searching, setSearching] = useState(false);

  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<SymptomAnalysisResponse | null>(null);

  const [savingHistory, setSavingHistory] = useState(false);
  const [savedFactId, setSavedFactId] = useState<string | null>(null);

  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [diseaseContext, setDiseaseContext] = useState<DiseaseContextPayload | null>(null);
  const [activeEncyclopediaTab, setActiveEncyclopediaTab] = useState<
    "overview" | "diagnose" | "care" | "complications"
  >("overview");
  const [consentBusy, setConsentBusy] = useState(false);

  const resultsRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/patient/symptom-checker/bootstrap", { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) {
          if (!cancelled) setBootState({ status: "anonymous" });
          return;
        }
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = (await response.json()) as BootstrapPayload;
        if (!cancelled) {
          workspace?.setCached("symptom:bootstrap", data);
          setBootState({ status: "ready", data });
          setSex(data.sex === "female" ? "female" : "male");
          if (Number.isFinite(data.age)) setAge(data.age);
        }
      })
      .catch(() => {
        if (!cancelled) setBootState({ status: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [workspace]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setSearching(true);
      void fetch(`/api/patient/symptom-checker/symptoms?q=${encodeURIComponent(q)}`, {
        cache: "no-store",
      })
        .then(async (res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const rows = (await res.json()) as SymptomSummary[];
          if (!cancelled) setSearchResults(rows);
        })
        .catch(() => {
          if (!cancelled) setSearchResults([]);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery]);

  useEffect(() => {
    if (!diseaseContext && !modalLoading) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setDiseaseContext(null);
        setModalError(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [diseaseContext, modalLoading]);

  async function runAnalyze(symptomsToRun: string[], textToRun: string, scrollToResult = true) {
    if (symptomsToRun.length === 0 && !textToRun.trim()) {
      setAnalyzeError("Select at least one symptom or describe what you feel.");
      return;
    }
    setAnalyzing(true);
    setAnalyzeError(null);
    setSavedFactId(null);
    try {
      const response = await fetch("/api/patient/symptom-checker/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symptoms: symptomsToRun,
          free_text: textToRun,
          sex,
          age: Math.min(120, Math.max(0, Number.isFinite(age) ? age : 28)),
          use_ai: useAi && aiConsentActive,
          save_log: true,
        }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Symptom analysis unavailable right now.");
      }
      const data = (await response.json()) as SymptomAnalysisResponse;
      setAnalysis(data);
      if (data.selected_symptoms.length > 0) {
        setSelectedSymptoms(data.selected_symptoms.slice(0, MAX_SYMPTOMS));
      }
      if (scrollToResult) {
        window.setTimeout(() => {
          resultsRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
        }, 60);
      }
    } catch (error) {
      setAnalyzeError(
        error instanceof Error ? error.message : "Symptom analysis could not complete right now.",
      );
    } finally {
      setAnalyzing(false);
    }
  }

  function toggleSymptom(name: string) {
    setSelectedSymptoms((prev) => {
      if (prev.includes(name)) return prev.filter((s) => s !== name);
      if (prev.length >= MAX_SYMPTOMS) return prev;
      return [...prev, name];
    });
  }

  async function toggleRefineRelatedSymptom(name: string) {
    const next = selectedSymptoms.includes(name)
      ? selectedSymptoms.filter((s) => s !== name)
      : selectedSymptoms.length >= MAX_SYMPTOMS
        ? selectedSymptoms
        : [...selectedSymptoms, name];
    setSelectedSymptoms(next);
    if (next.length > 0) {
      await runAnalyze(next, freeText, false);
    }
  }

  async function openDiseaseModal(diseaseId: number) {
    setModalLoading(true);
    setModalError(null);
    setActiveEncyclopediaTab("overview");
    try {
      const qs = new URLSearchParams({
        symptoms: selectedSymptoms.join(","),
        sex,
        age: String(age),
        per: "3",
      });
      const response = await fetch(
        `/api/patient/symptom-checker/diseases/${diseaseId}/context?${qs.toString()}`,
        { cache: "no-store" },
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = (await response.json()) as DiseaseContextPayload;
      setDiseaseContext(payload);
    } catch {
      setModalError("Could not load disease reasoning details right now.");
    } finally {
      setModalLoading(false);
    }
  }

  async function saveAnalysisToHistory() {
    if (!analysis?.assessment_id || savingHistory || savedFactId) return;
    setSavingHistory(true);
    try {
      const response = await fetch(
        `/api/patient/symptom-checker/assessments/${analysis.assessment_id}/save-to-history`,
        { method: "POST" },
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = (await response.json()) as { fact_id: string };
      setSavedFactId(data.fact_id);
    } catch {
      setAnalyzeError("Could not save self-check note to Medical History.");
    } finally {
      setSavingHistory(false);
    }
  }

  async function updateAiConsent(method: "POST" | "DELETE") {
    if (consentBusy || bootState.status !== "ready") return;
    setConsentBusy(true);
    try {
      const response = await fetch("/api/patient/symptom-checker/consent", {
        method,
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const nextActive = method === "POST";
      setUseAi(nextActive);
      setBootState((prev) =>
        prev.status === "ready"
          ? {
              status: "ready",
              data: { ...prev.data, ai_consent_active: nextActive },
            }
          : prev,
      );
    } catch {
      setAnalyzeError("Could not update symptom analysis preference.");
    } finally {
      setConsentBusy(false);
    }
  }

  if (bootState.status === "loading") {
    return (
      <div className="space-y-4">
        <GuidanceSubnav />
        <LoadingState label="Loading body map and symptom checker…" />
      </div>
    );
  }

  if (bootState.status === "error") {
    return (
      <div className="space-y-4">
        <GuidanceSubnav />
        <ErrorState onRetry={() => window.location.reload()} />
      </div>
    );
  }

  if (bootState.status === "anonymous") {
    return (
      <div className="space-y-4">
        <GuidanceSubnav />
        <Panel>
          <h2>Sign in to use Doctor Symptom Prediction</h2>
          <p>
            This self-check tool uses your private SwasthyaSetu profile context safely inside your
            account.
          </p>
          <Link className={cn(PLATE_PRIMARY_BUTTON, "w-fit")} href="/login">
            Sign in <span aria-hidden="true">&rarr;</span>
          </Link>
        </Panel>
      </div>
    );
  }

  const bootstrap = bootState.data;
  const aiConsentActive = bootstrap.ai_consent_active;
  const displayedSearchResults = searchQuery.trim() ? searchResults : [];

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runAnalyze(selectedSymptoms, freeText, true);
  }

  return (
    <div className="page-stack plate-rise space-y-6">
      <GuidanceSubnav clinicalContext={bootstrap.clinical_context} />

      {/* Summary banner */}
      <section
        className={cn(
          "flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-emerald-500/20 bg-emerald-500/[0.06] px-5 py-4 dark:bg-emerald-400/[0.07]",
        )}
      >
        <div className="flex items-start gap-3.5">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-xs">
            <StethoscopeIcon className="size-5" />
          </span>
          <div className="space-y-1">
            <h2 className="font-display-sn m-0 text-lg font-bold text-foreground">
              Doctor Symptom Self-Check
            </h2>
            <p className="m-0 text-xs leading-relaxed text-muted-foreground sm:text-sm">
              Tap where it hurts or type symptoms in English, Hindi, or Hinglish to see how your
              symptoms match each condition.
            </p>
            <p className="m-0 text-[11px] text-muted-foreground/85">
              Covers {bootstrap.disease_count.toLocaleString()} conditions &middot;{" "}
              {bootstrap.symptom_count.toLocaleString()} symptoms
            </p>
          </div>
        </div>
      </section>

      {/* Step 1 + Quick Search */}
      <form className="space-y-6" onSubmit={handleFormSubmit}>
        <section
          className={cn(
            "grid gap-5 rounded-3xl border border-border/80 p-5 shadow-xs lg:grid-cols-[18rem_minmax(0,1fr)]",
            PAPER,
          )}
        >
          {/* Step 1: Sex & Age */}
          <div className="space-y-3 border-b border-border/60 pb-4 lg:border-r lg:border-b-0 lg:pr-5 lg:pb-0">
            <div className="space-y-0.5">
              <span className="font-mono text-[10px] font-semibold tracking-wider text-emerald-700 uppercase dark:text-emerald-400">
                Step 1 · Profile Scope
              </span>
              <h3 className="font-display-sn m-0 text-base font-bold text-foreground">
                Biological sex &amp; age
              </h3>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                aria-pressed={sex === "male"}
                className={cn(
                  "rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors",
                  PRESSABLE,
                  sex === "male"
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-border bg-background/80 text-foreground hover:bg-muted",
                )}
                onClick={() => setSex("male")}
                type="button"
              >
                Male
              </button>
              <button
                aria-pressed={sex === "female"}
                className={cn(
                  "rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors",
                  PRESSABLE,
                  sex === "female"
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-border bg-background/80 text-foreground hover:bg-muted",
                )}
                onClick={() => setSex("female")}
                type="button"
              >
                Female
              </button>
            </div>

            <div className="space-y-2">
              <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
                <span>Age (years)</span>
                <input
                  className="h-10 w-28 rounded-xl border border-input bg-background px-3 text-sm font-semibold text-foreground outline-none focus-visible:border-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-600/20"
                  max={120}
                  min={0}
                  onChange={(e) => {
                    const parsed = Number.parseInt(e.target.value, 10);
                    setAge(Number.isFinite(parsed) ? Math.min(120, Math.max(0, parsed)) : 28);
                  }}
                  type="number"
                  value={age}
                />
              </label>

              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: "Child (0-12)", value: 8 },
                  { label: "Adult (18-59)", value: 28 },
                  { label: "Senior (60+)", value: 65 },
                ].map((preset) => (
                  <button
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                      PRESSABLE,
                      age === preset.value
                        ? "border-emerald-600 bg-emerald-600/15 text-emerald-800 dark:text-emerald-200"
                        : "border-border bg-background/70 text-muted-foreground hover:text-foreground",
                    )}
                    key={preset.label}
                    onClick={() => setAge(preset.value)}
                    type="button"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Step 2 header + instant bilingual symptom search */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-0.5">
                <span className="font-mono text-[10px] font-semibold tracking-wider text-emerald-700 uppercase dark:text-emerald-400">
                  Step 2 · Symptom Search &amp; Free-Text Note
                </span>
                <h3 className="font-display-sn m-0 text-base font-bold text-foreground">
                  Search symptoms (English, Hindi &amp; Hinglish supported)
                </h3>
              </div>
              <span className={cn("rounded-full px-2.5 py-0.5 font-mono text-[11px]", MINT_PILL)}>
                {selectedSymptoms.length} / {MAX_SYMPTOMS} selected
              </span>
            </div>

            <div className="relative">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                aria-label="Search symptoms"
                className="h-11 w-full rounded-2xl border border-input bg-background pr-10 pl-10 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-600/20"
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Type fever, bukhar, khansi, stomach pain, rash, dizziness…"
                type="search"
                value={searchQuery}
              />
              {searchQuery ? (
                <button
                  aria-label="Clear symptom search"
                  className="absolute top-1/2 right-3 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    setSearchQuery("");
                    setSearchResults([]);
                  }}
                  type="button"
                >
                  <XIcon className="size-3.5" />
                </button>
              ) : null}
            </div>

            {searchQuery.trim() ? (
              <div className="rounded-2xl border border-border bg-card/90 p-2 shadow-sm">
                {searching ? (
                  <p className="m-0 px-2 py-2 text-xs text-muted-foreground">
                    Searching symptom catalog…
                  </p>
                ) : displayedSearchResults.length === 0 ? (
                  <p className="m-0 px-2 py-2 text-xs text-muted-foreground">
                    No direct catalog match for &ldquo;{searchQuery.trim()}&rdquo;. You can still
                    describe it in the note box below.
                  </p>
                ) : (
                  <ul className="m-0 grid max-h-56 list-none gap-1.5 overflow-y-auto p-0 sm:grid-cols-2">
                    {displayedSearchResults.slice(0, 12).map((sym) => {
                      const picked = selectedSymptoms.includes(sym.name);
                      return (
                        <li key={sym.id}>
                          <button
                            className={cn(
                              "flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors",
                              PRESSABLE,
                              picked
                                ? "border-emerald-600 bg-emerald-600/12 text-foreground"
                                : "border-border/70 bg-background/70 hover:bg-muted",
                            )}
                            onClick={() => toggleSymptom(sym.name)}
                            type="button"
                          >
                            <span className="min-w-0">
                              <strong className="block truncate font-semibold text-foreground">
                                {sym.name}
                              </strong>
                              <span className="block truncate text-[11px] text-muted-foreground">
                                {sym.parts.join(", ")}
                                {sym.aliases.length > 0
                                  ? ` · ${sym.aliases.slice(0, 2).join(", ")}`
                                  : ""}
                              </span>
                            </span>
                            <span className="shrink-0 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                              {picked ? "✓ Added" : "+ Add"}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ) : null}

            {/* Optional free-text + consent-gated AI extraction */}
            <div className="grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_auto]">
              <input
                aria-label="Describe symptoms in plain words"
                className="h-11 rounded-2xl border border-input bg-background px-4 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-600/20"
                maxLength={1000}
                onChange={(e) => setFreeText(e.target.value)}
                placeholder="Optional note: e.g. mild bukhar since 2 days with headache and eyes paining…"
                type="text"
                value={freeText}
              />

              {bootstrap.ai_configured ? (
                aiConsentActive ? (
                  <label className="inline-flex items-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.08] px-3 py-2 text-xs font-medium text-emerald-900 dark:text-emerald-200">
                    <input
                      checked={useAi}
                      className="size-4 accent-emerald-600"
                      onChange={(e) => setUseAi(e.target.checked)}
                      type="checkbox"
                    />
                    <span>Enhance free-text parse with Gemini</span>
                    <button
                      className="ml-1 underline decoration-dotted hover:text-foreground"
                      disabled={consentBusy}
                      onClick={() => void updateAiConsent("DELETE")}
                      type="button"
                    >
                      Revoke
                    </button>
                  </label>
                ) : (
                  <button
                    className={cn(
                      "rounded-2xl border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-muted",
                      PRESSABLE,
                    )}
                    disabled={consentBusy}
                    onClick={() => void updateAiConsent("POST")}
                    title="Optional: opt in to let Gemini extract symptom names from your free-text note"
                    type="button"
                  >
                    {consentBusy ? "Saving…" : "Enable optional Gemini parser"}
                  </button>
                )
              ) : null}
            </div>
          </div>
        </section>

        {/* Interactive Front/Back Anatomical Body Map */}
        <BodyMapSelector
          maxSelected={MAX_SYMPTOMS}
          onToggleSymptom={toggleSymptom}
          parts={bootstrap.parts}
          selectedSymptoms={selectedSymptoms}
          sex={sex}
        />

        {/* Sticky Selected Symptoms & Analyze Action Bar */}
        <section
          className={cn(
            "space-y-3 rounded-3xl border border-border/80 p-4 shadow-xs sm:p-5",
            PAPER,
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display-sn m-0 text-sm font-bold text-foreground">
              Selected symptoms ({selectedSymptoms.length})
            </h3>
            {selectedSymptoms.length > 0 ? (
              <button
                className="text-xs font-semibold text-rose-700 hover:underline dark:text-rose-300"
                onClick={() => {
                  setSelectedSymptoms([]);
                  setAnalysis(null);
                  setSavedFactId(null);
                }}
                type="button"
              >
                Clear all
              </button>
            ) : null}
          </div>

          {selectedSymptoms.length === 0 ? (
            <p className="m-0 text-xs text-muted-foreground">
              Pick symptoms from the body diagram, search above, or enter a plain-language note.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {selectedSymptoms.map((sym) => (
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600/30 bg-emerald-600/12 px-3 py-1 text-xs font-semibold text-emerald-950 dark:text-emerald-100"
                  key={sym}
                >
                  <span>{sym}</span>
                  <button
                    aria-label={`Remove ${sym}`}
                    className="rounded-full p-0.5 text-emerald-800 hover:bg-emerald-600/20 dark:text-emerald-200"
                    onClick={() => toggleSymptom(sym)}
                    type="button"
                  >
                    <XIcon className="size-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {analyzeError ? (
            <div
              className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-800 dark:text-rose-200"
              role="alert"
            >
              {analyzeError}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              className={PLATE_PRIMARY_BUTTON}
              disabled={analyzing || (selectedSymptoms.length === 0 && !freeText.trim())}
              type="submit"
            >
              <ActivityIcon className="size-4" />
              <span>
                {analyzing ? "Ranking possible conditions…" : "Analyze Symptoms & Rank Conditions"}
              </span>
            </button>

            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <ShieldCheckIcon className="size-4 text-emerald-600" />
              <span>Educational differential check — not a clinical diagnosis</span>
            </span>
          </div>
        </section>
      </form>

      {/* Step 3: Ranked Differentials + Safety Triage + Co-occurring Suggestions */}
      {analysis ? (
        <section aria-live="polite" className="space-y-5" ref={resultsRef}>
          {analysis.red_flag ? (
            <div
              className={cn(
                "rounded-3xl border p-5 shadow-xs",
                analysis.red_flag.severity === "prompt"
                  ? "border-amber-500/40 bg-amber-500/12 text-amber-950 dark:text-amber-100"
                  : "border-rose-600/45 bg-rose-600/12 text-rose-950 dark:text-rose-100",
              )}
              role="alert"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <span
                    className={cn(
                      "flex size-11 shrink-0 items-center justify-center rounded-2xl text-white",
                      analysis.red_flag.severity === "prompt" ? "bg-amber-600" : "bg-rose-600",
                    )}
                  >
                    <ShieldAlertIcon className="size-5" />
                  </span>
                  <div className="space-y-1">
                    <span className="font-mono text-[10px] font-bold tracking-wider uppercase">
                      Safety Triage · {analysis.red_flag.severity} priority
                    </span>
                    <h3 className="font-display-sn m-0 text-lg font-bold">
                      {analysis.red_flag.headline}
                    </h3>
                    <p className="m-0 text-sm leading-relaxed">{analysis.red_flag.explanation}</p>
                    <p className="m-0 text-sm font-semibold">
                      Next step: {analysis.red_flag.recommended_action}
                    </p>
                  </div>
                </div>
                <Link
                  className={cn(
                    "inline-flex items-center gap-2 rounded-full bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-rose-700",
                    PRESSABLE,
                  )}
                  href="/urgent-help"
                >
                  <span>Open Urgent Help</span>
                  <ArrowRightIcon className="size-3.5" />
                </Link>
              </div>
            </div>
          ) : null}

          <div
            className={cn(
              "space-y-4 rounded-3xl border border-border/80 p-5 shadow-xs sm:p-6",
              PAPER,
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3">
              <div>
                <span className="font-mono text-[10px] font-semibold tracking-wider text-emerald-700 uppercase dark:text-emerald-400">
                  Step 3 · Differential Ranking
                </span>
                <h2 className="font-display-sn m-0 text-xl font-bold text-foreground">
                  Top matching conditions ({analysis.diseases.length})
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {analysis.assessment_id ? (
                  savedFactId ? (
                    <Link
                      className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600/35 bg-emerald-600/12 px-3.5 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200"
                      href="/history"
                    >
                      <CheckIcon className="size-3.5" />
                      <span>Saved to Medical History</span>
                    </Link>
                  ) : (
                    <button
                      className={PLATE_SECONDARY_BUTTON}
                      disabled={savingHistory}
                      onClick={() => void saveAnalysisToHistory()}
                      type="button"
                    >
                      {savingHistory ? "Saving…" : "Save Check to Health History"}
                    </button>
                  )
                ) : null}
              </div>
            </div>

            {analysis.resolved_aliases.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">Matched phrases:</span>
                {analysis.resolved_aliases.map(([raw, mapped]) => (
                  <span
                    className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-emerald-800 dark:text-emerald-200"
                    key={`${raw}-${mapped}`}
                  >
                    &ldquo;{raw}&rdquo; &rarr; {mapped}
                  </span>
                ))}
              </div>
            ) : null}

            {/* Co-occurring related symptoms refinement pills */}
            {analysis.related_symptoms.length > 0 ? (
              <div className="space-y-2 rounded-2xl border border-border/70 bg-background/70 p-3.5">
                <p className="m-0 text-xs font-semibold text-foreground">
                  Also commonly checked with these symptoms — click to add and sharpen results:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {analysis.related_symptoms.map((rel) => (
                    <button
                      className={cn(
                        "rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-foreground transition-colors hover:border-emerald-500 hover:bg-emerald-500/10",
                        PRESSABLE,
                      )}
                      key={rel.name}
                      onClick={() => void toggleRefineRelatedSymptom(rel.name)}
                      type="button"
                    >
                      + {rel.name} ({rel.count})
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {analysis.diseases.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                No cataloged condition matched that combination cleanly. Try adding 1–2 additional
                symptoms from the body map or search bar.
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {analysis.diseases.map((match, index) => {
                  const badge = URGENCY_BADGE[match.urgency] ?? URGENCY_BADGE.routine;
                  const pct = Math.min(100, Math.round(match.score * 100));
                  return (
                    <article
                      className="flex flex-col justify-between gap-3 rounded-2xl border border-border/85 bg-card p-4 shadow-xs transition-shadow hover:shadow-md"
                      key={match.id}
                    >
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-md bg-foreground/10 px-2 py-0.5 font-mono text-[11px] font-bold text-foreground">
                                #{index + 1}
                              </span>
                              <span
                                className={cn(
                                  "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                                  badge.classes,
                                )}
                              >
                                {badge.label}
                              </span>
                            </div>
                            <h3 className="font-display-sn m-0 text-lg font-bold text-foreground">
                              {match.name}
                            </h3>
                          </div>

                          <div className="text-right font-mono text-xs">
                            <span className="block font-bold text-emerald-700 dark:text-emerald-300">
                              Matched {match.matched}/{match.total_symptoms}
                            </span>
                            <span className="text-[11px] text-muted-foreground">
                              {pct}% symptom overlap
                            </span>
                          </div>
                        </div>

                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-emerald-600 transition-all"
                            style={{ width: `${Math.max(8, pct)}%` }}
                          />
                        </div>

                        <p className="m-0 text-xs leading-relaxed text-muted-foreground">
                          {match.intro}
                        </p>

                        <div className="flex flex-wrap gap-1.5">
                          {match.matched_symptoms.map((sym) => (
                            <span
                              className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200"
                              key={sym}
                            >
                              ✓ {sym}
                            </span>
                          ))}
                          {match.departments.slice(0, 2).map((dept) => (
                            <span
                              className={cn("rounded-full px-2 py-0.5 text-[11px]", MINT_PILL)}
                              key={dept}
                            >
                              {dept}
                            </span>
                          ))}
                        </div>

                        {match.ayurvedic_note ? (
                          <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.06] px-3 py-2 text-xs text-foreground/90">
                            <strong className="text-amber-900 dark:text-amber-300">
                              Ayurvedic supportive note:{" "}
                            </strong>
                            {match.ayurvedic_note}
                          </div>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
                        <button
                          className={PLATE_PRIMARY_BUTTON}
                          onClick={() => void openDiseaseModal(match.id)}
                          type="button"
                        >
                          <span>Inspect Reasoning &amp; Encyclopedia</span>
                          <ArrowRightIcon className="size-3.5" />
                        </button>

                        <Link
                          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
                          href={`/guidance/ayurvedic?theme=${encodeURIComponent(match.name)}`}
                        >
                          <SparklesIcon className="size-3.5" />
                          <span>Ayurvedic Upchar</span>
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      ) : null}

      {/* Recent Self-Check Strip */}
      {bootstrap.recent_assessments.length > 0 ? (
        <section
          className={cn("space-y-3 rounded-3xl border border-border/80 p-5 shadow-xs", PAPER)}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display-sn m-0 text-sm font-bold text-foreground">
              Recent symptom checks
            </h3>
            <span className="text-xs text-muted-foreground">
              Click any recent check to reload its symptoms
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {bootstrap.recent_assessments.map((entry) => (
              <button
                className={cn(
                  "rounded-2xl border border-border bg-background/80 px-3.5 py-2 text-left text-xs transition-colors hover:border-emerald-500/50 hover:bg-muted",
                  PRESSABLE,
                )}
                key={entry.assessment_id}
                onClick={() => {
                  setSelectedSymptoms(entry.selected_symptoms.slice(0, MAX_SYMPTOMS));
                  void runAnalyze(entry.selected_symptoms, "", true);
                }}
                type="button"
              >
                <strong className="block font-semibold text-foreground">
                  {entry.top_disease_name ?? "Symptom check"}
                </strong>
                <span className="text-[11px] text-muted-foreground">
                  {entry.selected_symptoms.slice(0, 3).join(", ")}
                  {entry.selected_symptoms.length > 3
                    ? ` +${entry.selected_symptoms.length - 3}`
                    : ""}
                </span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {/* Non-diagnostic safety footer */}
      <footer className="flex items-start gap-2.5 rounded-2xl border border-border/70 bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
        <InfoIcon className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
        <p className="m-0 leading-relaxed">
          Educational information, not a medical diagnosis or prescription. Scores reflect symptom
          overlap against SwasthyaSetu&apos;s integrated Doctor knowledge base. Always seek
          in-person evaluation for persistent, worsening, or red-flag symptoms.
        </p>
      </footer>

      {/* Disease Encyclopedia & Bipartite Graph Modal */}
      {modalLoading || modalError || diseaseContext ? (
        <div
          aria-label={diseaseContext?.disease.name ?? "Condition encyclopedia"}
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setDiseaseContext(null);
              setModalError(null);
            }
          }}
          role="dialog"
        >
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-3xl border border-border bg-card p-5 shadow-2xl sm:p-6">
            <div className="flex items-start justify-between gap-4 border-b border-border/70 pb-4">
              <div className="space-y-1">
                <span className="font-mono text-[10px] font-semibold tracking-wider text-emerald-700 uppercase dark:text-emerald-400">
                  Doctor Reasoning &amp; Encyclopedia
                </span>
                <h2 className="font-display-sn m-0 text-2xl font-bold text-foreground">
                  {diseaseContext?.disease.name ?? "Loading condition details…"}
                </h2>
                {diseaseContext ? (
                  <div className="flex flex-wrap gap-1.5 pt-1 text-xs text-muted-foreground">
                    <span>Parts: {diseaseContext.disease.parts.join(", ")}</span>
                    <span>&middot;</span>
                    <span>Departments: {diseaseContext.disease.departments.join(", ")}</span>
                  </div>
                ) : null}
              </div>

              <button
                aria-label="Close condition details"
                className="rounded-full border border-border p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                onClick={() => {
                  setDiseaseContext(null);
                  setModalError(null);
                }}
                type="button"
              >
                <XIcon className="size-4" />
              </button>
            </div>

            {modalLoading ? (
              <div className="py-12">
                <LoadingState label="Building symptom-disease reasoning graph…" />
              </div>
            ) : modalError ? (
              <div className="py-6">
                <p className="text-sm text-rose-700 dark:text-rose-300">{modalError}</p>
              </div>
            ) : diseaseContext ? (
              <div className="mt-5 space-y-5">
                {/* Visual symptom-to-condition match breakdown */}
                <section className="space-y-2">
                  <h3 className="font-display-sn m-0 text-base font-bold text-foreground">
                    How Your Symptoms Match This Condition
                  </h3>
                  <ExplainGraphView
                    explain={diseaseContext.explain}
                    onInspectSymptom={(symName) => {
                      if (!selectedSymptoms.includes(symName)) {
                        toggleSymptom(symName);
                      }
                    }}
                    targetDiseaseName={diseaseContext.disease.name}
                  />
                </section>

                {/* Encyclopedia tabs */}
                <div className="flex flex-wrap gap-2 border-b border-border/70 pb-3">
                  {(
                    [
                      ["overview", "Overview & Cause"],
                      ["diagnose", "Diagnosis & Workup"],
                      ["care", "Care & Prevention"],
                      ["complications", "Complications & Ayurveda"],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      className={cn(
                        "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                        PRESSABLE,
                        activeEncyclopediaTab === key
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-border bg-background text-muted-foreground hover:text-foreground",
                      )}
                      key={key}
                      onClick={() => setActiveEncyclopediaTab(key)}
                      type="button"
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {activeEncyclopediaTab === "overview" ? (
                  <div className="grid gap-3 text-sm leading-relaxed sm:grid-cols-2">
                    <div className="rounded-2xl border border-border/70 bg-background/70 p-4">
                      <h4 className="m-0 mb-1.5 text-xs font-bold tracking-wide text-emerald-700 uppercase dark:text-emerald-300">
                        Overview
                      </h4>
                      <p className="m-0 text-foreground/90">{diseaseContext.disease.intro}</p>
                    </div>
                    <div className="rounded-2xl border border-border/70 bg-background/70 p-4">
                      <h4 className="m-0 mb-1.5 text-xs font-bold tracking-wide text-emerald-700 uppercase dark:text-emerald-300">
                        Common Causes &amp; Presentation
                      </h4>
                      <p className="m-0 text-foreground/90">{diseaseContext.disease.cause}</p>
                      <p className="mt-2 mb-0 text-xs text-muted-foreground">
                        Typical cluster: {diseaseContext.disease.symptom_summary}
                      </p>
                    </div>
                  </div>
                ) : activeEncyclopediaTab === "diagnose" ? (
                  <div className="rounded-2xl border border-border/70 bg-background/70 p-4 text-sm leading-relaxed">
                    <h4 className="m-0 mb-1.5 text-xs font-bold tracking-wide text-emerald-700 uppercase dark:text-emerald-300">
                      How Doctors Evaluate This
                    </h4>
                    <p className="m-0 text-foreground/90">{diseaseContext.disease.diagnose}</p>
                  </div>
                ) : activeEncyclopediaTab === "care" ? (
                  <div className="grid gap-3 text-sm leading-relaxed sm:grid-cols-2">
                    <div className="rounded-2xl border border-border/70 bg-background/70 p-4">
                      <h4 className="m-0 mb-1.5 text-xs font-bold tracking-wide text-emerald-700 uppercase dark:text-emerald-300">
                        Medical Care Pathways
                      </h4>
                      <p className="m-0 text-foreground/90">{diseaseContext.disease.cure}</p>
                    </div>
                    <div className="rounded-2xl border border-border/70 bg-background/70 p-4">
                      <h4 className="m-0 mb-1.5 text-xs font-bold tracking-wide text-emerald-700 uppercase dark:text-emerald-300">
                        Prevention Habits
                      </h4>
                      <p className="m-0 text-foreground/90">{diseaseContext.disease.prevent}</p>
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-3 text-sm leading-relaxed sm:grid-cols-2">
                    <div className="rounded-2xl border border-border/70 bg-background/70 p-4">
                      <h4 className="m-0 mb-1.5 text-xs font-bold tracking-wide text-rose-700 uppercase dark:text-rose-300">
                        Warning Signs &amp; Complications
                      </h4>
                      <p className="m-0 text-foreground/90">
                        {diseaseContext.disease.complication}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] p-4">
                      <h4 className="m-0 mb-1.5 text-xs font-bold tracking-wide text-amber-800 uppercase dark:text-amber-300">
                        Supportive Ayurvedic Perspective
                      </h4>
                      <p className="m-0 text-foreground/90">
                        {diseaseContext.disease.ayurvedic_note}
                      </p>
                    </div>
                  </div>
                )}

                {/* Linked symptom chips */}
                <div className="space-y-2 border-t border-border/60 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="m-0 text-xs font-bold tracking-wide text-muted-foreground uppercase">
                      Associated symptoms (click to add/remove in your check)
                    </h4>
                    <Link
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
                      href={`/guidance/ayurvedic?theme=${encodeURIComponent(
                        diseaseContext.disease.name,
                      )}`}
                    >
                      <HeartPulseIcon className="size-3.5" />
                      <span>Explore Ayurvedic Upchar for support &rarr;</span>
                    </Link>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {diseaseContext.disease.symptom_list.map((symName) => {
                      const active = selectedSymptoms.includes(symName);
                      return (
                        <button
                          className={cn(
                            "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                            PRESSABLE,
                            active
                              ? "border-emerald-600 bg-emerald-600 text-white"
                              : "border-border bg-background text-foreground hover:bg-muted",
                          )}
                          key={symName}
                          onClick={() => toggleSymptom(symName)}
                          type="button"
                        >
                          {active ? `✓ ${symName}` : `+ ${symName}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
