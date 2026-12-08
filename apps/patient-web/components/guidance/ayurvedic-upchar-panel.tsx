"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type {
  AyurvedicUpcharCard,
  AyurvedicUpcharListResponse,
  ClinicalContextSnapshot,
  SymptomSummary,
} from "../../lib/symptom-checker/contracts";
import { MINT_PILL, PAPER, PRESSABLE } from "../../lib/ui/surfaces";
import { cn } from "../../lib/ui/utils";
import { GuidanceForm, type GuidanceFormHandle } from "../guidance-form";
import { usePatientWorkspace } from "../patient-workspace-provider";
import {
  ArrowRightIcon,
  InfoIcon,
  SearchIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  SparklesIcon,
  StethoscopeIcon,
  XIcon,
} from "../plate-icons";
import { GuidanceSubnav } from "./guidance-subnav";

type LibraryLoad =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; data: AyurvedicUpcharListResponse }
  | { status: "anonymous" }
  | { status: "error" };

const PAGE_SIZE = 24;

const DOSHA_OPTIONS = [
  { value: "ALL", label: "All Doshas" },
  { value: "Vata", label: "Vata" },
  { value: "Pitta", label: "Pitta" },
  { value: "Kapha", label: "Kapha" },
] as const;

const SOURCE_LABELS: Record<string, string> = {
  curated: "Home Care",
  classical_pathology: "Conditions",
  classical_formulation: "Formulations",
  medicinal_herb: "Medicinal Herbs",
};

const QUICK_SEARCH_HINTS = ["Fever", "Acidity", "Dry cough", "Headache"] as const;

export function AyurvedicUpcharWorkspace({
  showLibraryByDefault = true,
  initialTheme: initialThemeProp = "",
}: Readonly<{ showLibraryByDefault?: boolean; initialTheme?: string }>) {
  const workspace = usePatientWorkspace();
  const [fallbackUrlTheme] = useState(() =>
    !initialThemeProp && typeof window !== "undefined"
      ? (new URLSearchParams(window.location.search).get("theme") ??
        new URLSearchParams(window.location.search).get("q") ??
        "")
      : "",
  );
  const initialTheme = initialThemeProp || fallbackUrlTheme;
  const [libraryOpen] = useState(showLibraryByDefault);
  const [loadState, setLoadState] = useState<LibraryLoad>(() => {
    if (!showLibraryByDefault || initialTheme.trim()) return { status: "idle" };
    const cached = workspace?.getCached<AyurvedicUpcharListResponse>("ayurvedic:list:default");
    return cached ? { status: "ready", data: cached } : { status: "idle" };
  });
  const [overviewContext, setOverviewContext] = useState<ClinicalContextSnapshot | null>(
    () =>
      workspace?.getCached<{
        clinical_context: ClinicalContextSnapshot;
        total_count: number | null;
      }>("ayurvedic:overview")?.clinical_context ?? null,
  );
  const [overviewTotal, setOverviewTotal] = useState<number | null>(
    () =>
      workspace?.getCached<{
        clinical_context: ClinicalContextSnapshot;
        total_count: number | null;
      }>("ayurvedic:overview")?.total_count ?? null,
  );
  const [unifiedQuery, setUnifiedQuery] = useState("");
  const [debouncedUnifiedQuery, setDebouncedUnifiedQuery] = useState("");
  const [unifiedLoading, setUnifiedLoading] = useState(false);
  const [unifiedResults, setUnifiedResults] = useState<{
    query: string;
    symptoms: SymptomSummary[];
    guides: AyurvedicUpcharCard[];
    guidesTotal: number;
  }>({
    query: "",
    symptoms: [],
    guides: [],
    guidesTotal: 0,
  });
  const [searchTerm, setSearchTerm] = useState(initialTheme);
  const [debouncedQuery, setDebouncedQuery] = useState(initialTheme);
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [selectedSourceType, setSelectedSourceType] = useState<string>("ALL");
  const [selectedDosha, setSelectedDosha] = useState<string>("ALL");
  const [hideFlagged, setHideFlagged] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [activeGuide, setActiveGuide] = useState<AyurvedicUpcharCard | null>(null);

  const guidanceFormRef = useRef<GuidanceFormHandle | null>(null);
  const qaAnchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (showLibraryByDefault || unifiedQuery === debouncedUnifiedQuery) return;
    const delay = unifiedQuery.trim() ? 200 : 0;
    const timer = window.setTimeout(() => {
      setDebouncedUnifiedQuery(unifiedQuery);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [debouncedUnifiedQuery, showLibraryByDefault, unifiedQuery]);

  useEffect(() => {
    const trimmed = debouncedUnifiedQuery.trim();
    if (showLibraryByDefault || trimmed.length < 2) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setUnifiedLoading(true);
      void Promise.allSettled([
        fetch(`/api/patient/symptom-checker/symptoms?q=${encodeURIComponent(trimmed)}&limit=5`, {
          cache: "no-store",
        }).then(async (res) => (res.ok ? ((await res.json()) as SymptomSummary[]) : [])),
        fetch(
          `/api/patient/symptom-checker/ayurvedic-upchar?q=${encodeURIComponent(trimmed)}&limit=4&offset=0`,
          { cache: "no-store" },
        ).then(async (res) =>
          res.ok ? ((await res.json()) as AyurvedicUpcharListResponse) : null,
        ),
      ])
        .then(([symRes, upcharRes]) => {
          if (cancelled) return;
          const symptoms =
            symRes.status === "fulfilled" && Array.isArray(symRes.value) ? symRes.value : [];
          const guidesPayload = upcharRes.status === "fulfilled" ? upcharRes.value : null;
          setUnifiedResults({
            query: trimmed,
            symptoms,
            guides: guidesPayload?.items ?? [],
            guidesTotal: guidesPayload?.total_count ?? guidesPayload?.items.length ?? 0,
          });
        })
        .finally(() => {
          if (!cancelled) setUnifiedLoading(false);
        });
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [debouncedUnifiedQuery, showLibraryByDefault]);

  useEffect(() => {
    if (searchTerm === debouncedQuery) return;
    const delay = searchTerm.trim() ? 200 : 0;
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchTerm);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [debouncedQuery, searchTerm]);

  useEffect(() => {
    if (!activeGuide) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setActiveGuide(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeGuide]);

  function buildQueryUrl(offsetValue: number): string {
    const params = new URLSearchParams();
    params.set("limit", String(PAGE_SIZE));
    params.set("offset", String(offsetValue));
    if (debouncedQuery.trim()) params.set("q", debouncedQuery.trim());
    if (selectedCategory !== "ALL") params.set("category", selectedCategory);
    if (selectedSourceType !== "ALL") params.set("source_type", selectedSourceType);
    if (selectedDosha !== "ALL") params.set("dosha", selectedDosha);
    return `/api/patient/symptom-checker/ayurvedic-upchar?${params.toString()}`;
  }

  useEffect(() => {
    let cancelled = false;
    if (!libraryOpen) {
      void fetch("/api/patient/symptom-checker/ayurvedic-upchar?limit=1&offset=0", {
        cache: "no-store",
      })
        .then(async (response) => {
          if (!response.ok) return;
          const payload = (await response.json()) as AyurvedicUpcharListResponse;
          if (!cancelled) {
            setOverviewContext(payload.clinical_context);
            if (typeof payload.total_count === "number") {
              setOverviewTotal(payload.total_count);
            }
            workspace?.setCached("ayurvedic:overview", {
              clinical_context: payload.clinical_context,
              total_count: payload.total_count ?? null,
            });
          }
        })
        .catch(() => undefined);
      return () => {
        cancelled = true;
      };
    }

    const params = new URLSearchParams();
    params.set("limit", String(PAGE_SIZE));
    params.set("offset", "0");
    if (debouncedQuery.trim()) params.set("q", debouncedQuery.trim());
    if (selectedCategory !== "ALL") params.set("category", selectedCategory);
    if (selectedSourceType !== "ALL") params.set("source_type", selectedSourceType);
    if (selectedDosha !== "ALL") params.set("dosha", selectedDosha);

    const isDefaultQuery =
      !debouncedQuery.trim() &&
      selectedCategory === "ALL" &&
      selectedSourceType === "ALL" &&
      selectedDosha === "ALL";

    void fetch(`/api/patient/symptom-checker/ayurvedic-upchar?${params.toString()}`, {
      cache: "no-store",
    })
      .then(async (response) => {
        if (response.status === 401) {
          if (!cancelled) setLoadState({ status: "anonymous" });
          return;
        }
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload = (await response.json()) as AyurvedicUpcharListResponse;
        if (!cancelled) {
          if (isDefaultQuery) {
            workspace?.setCached("ayurvedic:list:default", payload);
          }
          setLoadState({ status: "ready", data: payload });
        }
      })
      .catch(() => {
        if (!cancelled) setLoadState({ status: "error" });
      });

    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, libraryOpen, selectedCategory, selectedDosha, selectedSourceType, workspace]);

  async function handleLoadMore() {
    if (loadState.status !== "ready" || loadingMore) return;
    setLoadingMore(true);
    try {
      const response = await fetch(buildQueryUrl(loadState.data.items.length), {
        cache: "no-store",
      });
      if (!response.ok) return;
      const nextPayload = (await response.json()) as AyurvedicUpcharListResponse;
      setLoadState((prev) => {
        if (prev.status !== "ready") return prev;
        const existingIds = new Set(prev.data.items.map((item) => item.guide_id));
        const appended = nextPayload.items.filter((item) => !existingIds.has(item.guide_id));
        return {
          status: "ready",
          data: {
            ...nextPayload,
            items: [...prev.data.items, ...appended],
          },
        };
      });
    } finally {
      setLoadingMore(false);
    }
  }

  const clinicalContext: ClinicalContextSnapshot | null =
    loadState.status === "ready" ? loadState.data.clinical_context : overviewContext;
  const allItems: AyurvedicUpcharCard[] = useMemo(
    () => (loadState.status === "ready" ? loadState.data.items : []),
    [loadState],
  );
  const serverPaginated =
    loadState.status === "ready" && typeof loadState.data.total_count === "number";

  const categories = useMemo(() => {
    if (loadState.status === "ready" && Array.isArray(loadState.data.categories)) {
      return loadState.data.categories;
    }
    const counts = new Map<string, number>();
    for (const item of allItems) {
      counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([label, count]) => ({ label, count }));
  }, [allItems, loadState]);

  const sourceTypes = useMemo(() => {
    if (loadState.status === "ready" && Array.isArray(loadState.data.source_types)) {
      return loadState.data.source_types;
    }
    return [];
  }, [loadState]);

  const baseItems = useMemo(() => {
    if (serverPaginated) return allItems;
    const q = searchTerm.trim().toLowerCase();
    return allItems.filter((item) => {
      if (selectedCategory !== "ALL" && item.category !== selectedCategory) {
        return false;
      }
      if (selectedSourceType !== "ALL" && (item.source_type ?? "curated") !== selectedSourceType) {
        return false;
      }
      if (
        selectedDosha !== "ALL" &&
        !item.dosha_focus.toLowerCase().includes(selectedDosha.toLowerCase())
      ) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        item.title,
        item.sanskrit_name,
        item.dosha_focus,
        item.category,
        item.summary,
        item.classical_reference ?? "",
        ...item.target_themes,
        ...item.upchar_steps,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [allItems, searchTerm, selectedCategory, selectedDosha, selectedSourceType, serverPaginated]);

  const displayedItems = useMemo(
    () => (hideFlagged ? baseItems.filter((item) => item.caution_flags.length === 0) : baseItems),
    [baseItems, hideFlagged],
  );
  const hiddenFlaggedCount = hideFlagged
    ? Math.max(0, baseItems.length - displayedItems.length)
    : 0;

  const hasClinicalProfile = Boolean(
    clinicalContext &&
    (clinicalContext.allergies.length > 0 ||
      clinicalContext.conditions.length > 0 ||
      clinicalContext.medications.length > 0 ||
      (clinicalContext.pregnancy_status &&
        !["no", "not pregnant", "none"].includes(
          clinicalContext.pregnancy_status.trim().toLowerCase(),
        ))),
  );
  const showFlagToggle =
    hasClinicalProfile || baseItems.some((item) => item.caution_flags.length > 0);

  const totalCount =
    loadState.status === "ready" && typeof loadState.data.total_count === "number"
      ? loadState.data.total_count
      : baseItems.length;
  const hasMore =
    loadState.status === "ready" && typeof loadState.data.has_more === "boolean"
      ? loadState.data.has_more && allItems.length < totalCount
      : false;

  function handleAskGeminiFromGuide(promptText: string) {
    guidanceFormRef.current?.prefillQuestion(promptText);
    qaAnchorRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }

  const trimmedUnified = unifiedQuery.trim();
  const hasUnifiedQuery = !showLibraryByDefault && trimmedUnified.length >= 2;
  const activeUnifiedSymptoms =
    hasUnifiedQuery && unifiedResults.query === debouncedUnifiedQuery.trim()
      ? unifiedResults.symptoms
      : [];
  const activeUnifiedGuides =
    hasUnifiedQuery && unifiedResults.query === debouncedUnifiedQuery.trim()
      ? unifiedResults.guides
      : [];
  const activeUnifiedGuidesTotal =
    hasUnifiedQuery && unifiedResults.query === debouncedUnifiedQuery.trim()
      ? unifiedResults.guidesTotal
      : 0;
  const isUnifiedSearching =
    hasUnifiedQuery &&
    (unifiedLoading ||
      unifiedResults.query !== trimmedUnified ||
      unifiedQuery !== debouncedUnifiedQuery);

  return (
    <div className="page-stack plate-rise space-y-6">
      <GuidanceSubnav clinicalContext={clinicalContext} />

      {/* Unified Quick Search Entry on /guidance Overview */}
      {!showLibraryByDefault ? (
        <section
          aria-label="Unified symptom and remedy search"
          className={cn(
            "guidance-print-hide space-y-3.5 rounded-3xl border border-emerald-500/25 p-5 shadow-xs sm:p-6 print:hidden",
            PAPER,
          )}
        >
          <div className="space-y-1">
            <span className="font-mono text-[10px] font-semibold tracking-wider text-emerald-700 uppercase dark:text-emerald-300">
              Quick Find · Symptoms &amp; Remedies
            </span>
            <h2 className="font-display-sn m-0 text-lg font-bold text-foreground sm:text-xl">
              Not sure which section to open? Search in one place
            </h2>
          </div>

          <form
            className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
            onSubmit={(event) => {
              event.preventDefault();
              setDebouncedUnifiedQuery(unifiedQuery);
            }}
          >
            <div className="relative flex-1">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                aria-label="Describe what's bothering you"
                className="h-11 w-full rounded-2xl border border-input bg-background pr-4 pl-10 text-sm text-foreground shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-emerald-600 focus-visible:ring-[3px] focus-visible:ring-emerald-600/20"
                maxLength={120}
                onChange={(event) => setUnifiedQuery(event.currentTarget.value)}
                placeholder="Describe what's bothering you… (e.g. fever, sar dard, acidity, cough)"
                type="search"
                value={unifiedQuery}
              />
            </div>
            <button
              className={cn(
                "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 sm:text-sm",
                PRESSABLE,
              )}
              type="submit"
            >
              <SearchIcon className="size-4" />
              <span>Find guidance</span>
            </button>
          </form>

          {!hasUnifiedQuery ? (
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <span>Try:</span>
              {QUICK_SEARCH_HINTS.map((hint) => (
                <button
                  className={cn(
                    "cursor-pointer rounded-full border border-border/80 bg-card px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-emerald-500/40 hover:bg-emerald-500/10",
                    PRESSABLE,
                  )}
                  key={hint}
                  onClick={() => {
                    setUnifiedQuery(hint);
                    setDebouncedUnifiedQuery(hint);
                  }}
                  type="button"
                >
                  {hint}
                </button>
              ))}
            </div>
          ) : (
            <div className="grid gap-3 pt-1 md:grid-cols-2">
              {/* Disease Prediction symptom jumps */}
              <div className="space-y-2.5 rounded-2xl border border-emerald-500/20 bg-card/90 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-semibold tracking-wider text-emerald-700 uppercase dark:text-emerald-300">
                    Disease Prediction · Symptoms
                  </span>
                  <Link
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
                    href={`/guidance/disease-prediction?q=${encodeURIComponent(trimmedUnified)}`}
                  >
                    <span>Check in predictor</span>
                    <ArrowRightIcon className="size-3" />
                  </Link>
                </div>

                {isUnifiedSearching ? (
                  <p className="m-0 text-xs text-muted-foreground">Checking symptoms…</p>
                ) : activeUnifiedSymptoms.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {activeUnifiedSymptoms.map((sym) => (
                      <Link
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border border-emerald-600/25 bg-emerald-500/[0.08] px-3 py-1 text-xs font-semibold text-foreground hover:border-emerald-600 hover:bg-emerald-500/15",
                          PRESSABLE,
                        )}
                        href={`/guidance/disease-prediction?symptom=${encodeURIComponent(sym.name)}`}
                        key={sym.id}
                      >
                        <span>{sym.name}</span>
                        {sym.parts.length > 0 ? (
                          <span className="text-[10px] font-normal text-muted-foreground">
                            ({sym.parts[0]})
                          </span>
                        ) : null}
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="m-0 text-xs text-muted-foreground">
                    No exact symptom title match — open Disease Prediction with &ldquo;
                    {trimmedUnified}&rdquo; as a note to run full text analysis.
                  </p>
                )}
              </div>

              {/* Ayurvedic Upchar remedy jumps */}
              <div className="space-y-2.5 rounded-2xl border border-amber-500/20 bg-card/90 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-semibold tracking-wider text-amber-800 uppercase dark:text-amber-300">
                    Ayurvedic Upchar · Remedies (
                    {isUnifiedSearching ? "…" : activeUnifiedGuidesTotal.toLocaleString()})
                  </span>
                  <Link
                    className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 hover:underline dark:text-amber-300"
                    href={`/guidance/ayurvedic?theme=${encodeURIComponent(trimmedUnified)}`}
                  >
                    <span>See all remedies</span>
                    <ArrowRightIcon className="size-3" />
                  </Link>
                </div>

                {isUnifiedSearching ? (
                  <p className="m-0 text-xs text-muted-foreground">Searching Upchar library…</p>
                ) : activeUnifiedGuides.length > 0 ? (
                  <ul className="m-0 grid list-none gap-1.5 p-0">
                    {activeUnifiedGuides.map((guide) => (
                      <li key={guide.guide_id}>
                        <Link
                          className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-background/80 px-3 py-1.5 text-xs transition-colors hover:border-amber-500/50 hover:bg-amber-500/[0.06]"
                          href={`/guidance/ayurvedic?theme=${encodeURIComponent(guide.title)}`}
                        >
                          <span className="min-w-0 truncate font-semibold text-foreground">
                            {guide.title}
                          </span>
                          <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                            {guide.caution_flags.length > 0 ? "Safety note · " : ""}
                            View &rarr;
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="m-0 text-xs text-muted-foreground">
                    No direct guide title matched — ask Gemini below for general wellness reading.
                  </p>
                )}
              </div>
            </div>
          )}
        </section>
      ) : null}

      {/* Overview hub quick switcher when viewing /guidance */}
      {!showLibraryByDefault ? (
        <section className="guidance-print-hide grid gap-4 md:grid-cols-2 print:hidden">
          <div
            className={cn(
              "flex flex-col justify-between gap-4 rounded-3xl border border-emerald-500/25 bg-emerald-500/[0.06] p-5 shadow-xs dark:bg-emerald-400/[0.07]",
            )}
          >
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <span className="flex size-10 items-center justify-center rounded-2xl bg-emerald-600 text-white">
                  <StethoscopeIcon className="size-5" />
                </span>
                <div>
                  <span className="font-mono text-[10px] font-semibold tracking-wider text-emerald-700 uppercase dark:text-emerald-300">
                    Section 1 · Symptom Self-Check
                  </span>
                  <h2 className="font-display-sn m-0 text-lg font-bold text-foreground">
                    Disease prediction by symptoms
                  </h2>
                </div>
              </div>
              <p className="m-0 text-sm leading-relaxed text-muted-foreground">
                Tap where it hurts or type symptoms in English, Hindi, or Hinglish to see matching
                conditions, how your symptoms connect, and urgent warning signs.
              </p>
            </div>
            <Link
              className={cn(
                "inline-flex w-fit items-center gap-2 rounded-full bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700",
                PRESSABLE,
              )}
              href="/guidance/disease-prediction"
            >
              <span>Open Disease Prediction</span>
              <ArrowRightIcon className="size-3.5" />
            </Link>
          </div>

          <div
            className={cn(
              "flex flex-col justify-between gap-4 rounded-3xl border border-amber-500/25 bg-amber-500/[0.06] p-5 shadow-xs dark:bg-amber-400/[0.07]",
            )}
          >
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <span className="flex size-10 items-center justify-center rounded-2xl bg-amber-600 text-white">
                  <SparklesIcon className="size-5" />
                </span>
                <div>
                  <span className="font-mono text-[10px] font-semibold tracking-wider text-amber-800 uppercase dark:text-amber-300">
                    Section 2 · Classical Care &amp; Home Remedies
                  </span>
                  <h2 className="font-display-sn m-0 text-lg font-bold text-foreground">
                    Ayurvedic Upchar &amp; Grounded Q&amp;A
                  </h2>
                </div>
              </div>
              <p className="m-0 text-sm leading-relaxed text-muted-foreground">
                Browse {overviewTotal !== null ? `${overviewTotal.toLocaleString()} ` : ""}curated
                household Upchar protocols, classical Ayurvedic condition guides, and herbal
                monographs checked against your allergies and conditions.
              </p>
            </div>
            <Link
              className={cn(
                "inline-flex w-fit items-center gap-2 rounded-full border border-amber-600/35 bg-card px-4 py-2 text-xs font-semibold text-foreground hover:bg-amber-500/10",
                PRESSABLE,
              )}
              href="/guidance/ayurvedic"
            >
              <span>Open Ayurvedic Upchar</span>
              <ArrowRightIcon className="size-3.5" />
            </Link>
          </div>
        </section>
      ) : null}

      {/* Classical Ayurvedic Upchar Library */}
      {libraryOpen ? (
        <section
          className={cn(
            "guidance-print-hide space-y-4 rounded-3xl border border-border/80 p-5 shadow-xs sm:p-6 print:hidden",
            PAPER,
          )}
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-3">
            <div className="space-y-1">
              <span className="font-mono text-[10px] font-semibold tracking-wider text-amber-800 uppercase dark:text-amber-300">
                Classical Ayurvedic Upchar Library
              </span>
              <h2 className="font-display-sn m-0 text-xl font-bold text-foreground">
                Traditional home-care rituals with personalized safety cautions
              </h2>
            </div>

            {loadState.status === "ready" ? (
              <span className={cn("rounded-full px-3 py-1 font-mono text-[11px]", MINT_PILL)}>
                Showing {displayedItems.length} of {totalCount.toLocaleString()}
                {hiddenFlaggedCount > 0 ? ` · ${hiddenFlaggedCount} flagged hidden` : ""}
              </span>
            ) : null}
          </div>

          {loadState.status === "idle" || loadState.status === "loading" ? (
            <p className="py-6 text-sm text-muted-foreground">
              Loading Ayurvedic Upchar library and checking your clinical safety profile…
            </p>
          ) : loadState.status === "anonymous" ? (
            <div className="rounded-2xl border border-border bg-background/70 p-4 text-sm text-muted-foreground">
              Sign in to view personalized allergy, condition, and pregnancy cautions across our
              Ayurvedic Upchar library.{" "}
              <Link className="font-semibold text-emerald-700 underline" href="/login">
                Sign in &rarr;
              </Link>
            </div>
          ) : loadState.status === "error" ? (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-800 dark:text-rose-200">
              Could not load the Classical Ayurvedic Upchar library right now. You can still ask
              questions in the Gemini composer below.
            </div>
          ) : (
            <div className="space-y-3">
              {/* Single-row Search + Topic + Dosha Dropdowns */}
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    aria-label="Filter Ayurvedic Upchar guides"
                    className="h-10 w-full rounded-2xl border border-input bg-background pr-4 pl-10 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-600/20"
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search symptoms, herbs, Sanskrit names, or Dosha (e.g. fever, tulsi, kapha)…"
                    type="search"
                    value={searchTerm}
                  />
                </div>

                {categories.length > 0 ? (
                  <select
                    aria-label="Filter Ayurvedic Upchar by topic"
                    className="h-10 rounded-2xl border border-input bg-background px-3.5 text-xs font-semibold text-foreground outline-none focus-visible:border-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-600/20 sm:w-56"
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    value={selectedCategory}
                  >
                    <option value="ALL">All topics</option>
                    {categories.map((category) => (
                      <option key={category.label} value={category.label}>
                        {category.label} ({category.count})
                      </option>
                    ))}
                  </select>
                ) : null}

                <select
                  aria-label="Filter Ayurvedic Upchar by Dosha"
                  className="h-10 rounded-2xl border border-input bg-background px-3.5 text-xs font-semibold text-foreground outline-none focus-visible:border-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-600/20 sm:w-40"
                  onChange={(e) => setSelectedDosha(e.target.value)}
                  value={selectedDosha}
                >
                  {DOSHA_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Single-row scrollable source tabs + profile flag filter toggle */}
              {sourceTypes.length > 1 || showFlagToggle ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {sourceTypes.length > 1 ? (
                    <div
                      aria-label="Filter by Upchar source tier"
                      className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5"
                    >
                      <button
                        aria-pressed={selectedSourceType === "ALL"}
                        className={cn(
                          "shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                          PRESSABLE,
                          selectedSourceType === "ALL"
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-border bg-background text-muted-foreground hover:text-foreground",
                        )}
                        onClick={() => setSelectedSourceType("ALL")}
                        type="button"
                      >
                        All sources (
                        {sourceTypes.reduce((sum, entry) => sum + entry.count, 0).toLocaleString()})
                      </button>
                      {sourceTypes.map((facet) => (
                        <button
                          aria-pressed={selectedSourceType === facet.label}
                          className={cn(
                            "shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                            PRESSABLE,
                            selectedSourceType === facet.label
                              ? "border-emerald-600 bg-emerald-600 text-white"
                              : "border-border bg-background text-muted-foreground hover:text-foreground",
                          )}
                          key={facet.label}
                          onClick={() => setSelectedSourceType(facet.label)}
                          type="button"
                        >
                          {SOURCE_LABELS[facet.label] ?? facet.label} (
                          {facet.count.toLocaleString()})
                        </button>
                      ))}
                    </div>
                  ) : null}

                  {showFlagToggle ? (
                    <button
                      aria-pressed={hideFlagged}
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                        PRESSABLE,
                        hideFlagged
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-rose-500/35 bg-rose-500/[0.08] text-rose-900 hover:bg-rose-500/15 dark:text-rose-200",
                      )}
                      onClick={() => setHideFlagged((prev) => !prev)}
                      type="button"
                    >
                      {hideFlagged ? (
                        <ShieldCheckIcon className="size-3.5 shrink-0" />
                      ) : (
                        <ShieldAlertIcon className="size-3.5 shrink-0" />
                      )}
                      <span>Hide guides flagged for my profile</span>
                      {hideFlagged && hiddenFlaggedCount > 0 ? (
                        <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] leading-none">
                          {hiddenFlaggedCount}
                        </span>
                      ) : null}
                    </button>
                  ) : null}
                </div>
              ) : null}

              {displayedItems.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                  {hideFlagged && hiddenFlaggedCount > 0 ? (
                    <div className="space-y-3">
                      <p className="m-0">
                        All {hiddenFlaggedCount} matching guides on this view carry a safety caution
                        for your clinical profile.
                      </p>
                      <div className="flex flex-wrap justify-center gap-2">
                        <button
                          className="font-semibold text-emerald-700 underline"
                          onClick={() => setHideFlagged(false)}
                          type="button"
                        >
                          Show flagged guides
                        </button>
                        {hasMore ? (
                          <button
                            className="font-semibold text-emerald-700 underline"
                            disabled={loadingMore}
                            onClick={() => void handleLoadMore()}
                            type="button"
                          >
                            {loadingMore ? "Loading…" : "Load more guides"}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ) : (
                    <>
                      No Upchar protocol matched &ldquo;{searchTerm}&rdquo;.{" "}
                      <button
                        className="font-semibold text-emerald-700 underline"
                        onClick={() => {
                          setSearchTerm("");
                          setDebouncedQuery("");
                          setSelectedCategory("ALL");
                          setSelectedSourceType("ALL");
                          setSelectedDosha("ALL");
                          setHideFlagged(false);
                        }}
                        type="button"
                      >
                        Reset filter
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <>
                  <div className="grid gap-4 lg:grid-cols-2">
                    {displayedItems.map((guide) => (
                      <article
                        className="flex flex-col justify-between gap-3 rounded-2xl border border-border/80 bg-card p-4 shadow-xs"
                        key={guide.guide_id}
                      >
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5 pb-1">
                                <span className="rounded-full bg-amber-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                                  {guide.dosha_focus}
                                </span>
                                <span
                                  className={cn(
                                    "rounded-full px-2.5 py-0.5 text-[11px]",
                                    MINT_PILL,
                                  )}
                                >
                                  {guide.category}
                                </span>
                                {guide.safety_tier === "classical_reference_consult" ? (
                                  <span className="rounded-full border border-border bg-background px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                                    Doctor review before dosing
                                  </span>
                                ) : null}
                              </div>
                              <h3 className="font-display-sn m-0 text-lg font-bold text-foreground">
                                {guide.title}
                              </h3>
                              <p className="m-0 font-serif text-xs italic text-muted-foreground">
                                {guide.sanskrit_name}
                              </p>
                            </div>
                          </div>

                          <p className="m-0 text-xs leading-relaxed text-muted-foreground">
                            {guide.summary}
                          </p>

                          {guide.classical_reference ? (
                            <p className="m-0 text-[11px] text-muted-foreground/85">
                              Ref: {guide.classical_reference}
                            </p>
                          ) : null}

                          {/* Automated Safety Caution Flags */}
                          {guide.caution_flags.length > 0 ? (
                            <div className="space-y-1 rounded-xl border border-rose-500/30 bg-rose-500/[0.08] px-3 py-2.5 text-xs text-rose-900 dark:text-rose-200">
                              <div className="flex items-center gap-1.5 font-bold">
                                <ShieldAlertIcon className="size-3.5 shrink-0" />
                                <span>Safety Notice</span>
                              </div>
                              <ul className="m-0 list-disc space-y-0.5 pl-4">
                                {guide.caution_flags.map((flag) => (
                                  <li key={flag}>{flag}</li>
                                ))}
                              </ul>
                            </div>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
                          <span className="text-[11px] text-muted-foreground">
                            For: {guide.target_themes.slice(0, 3).join(", ")}
                          </span>
                          <button
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700",
                              PRESSABLE,
                            )}
                            onClick={() => setActiveGuide(guide)}
                            type="button"
                          >
                            <span>View solution</span>
                            <ArrowRightIcon className="size-3.5" />
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>

                  {hasMore ? (
                    <div className="flex justify-center pt-2">
                      <button
                        className={cn(
                          "inline-flex items-center gap-2 rounded-full border border-emerald-600/40 bg-emerald-500/10 px-5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-500/20 disabled:opacity-60 dark:text-emerald-200",
                          PRESSABLE,
                        )}
                        disabled={loadingMore}
                        onClick={() => void handleLoadMore()}
                        type="button"
                      >
                        <span>
                          {loadingMore
                            ? "Loading more guides…"
                            : `Load more guides (${(totalCount - displayedItems.length).toLocaleString()} remaining)`}
                        </span>
                      </button>
                    </div>
                  ) : null}
                </>
              )}

              <div className="flex items-start gap-2 rounded-2xl border border-border/70 bg-muted/40 px-4 py-2.5 text-xs text-muted-foreground">
                <InfoIcon className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-300" />
                <p className="m-0">
                  Supportive Ayurvedic wellness routines — never delay prescribed medicines or
                  urgent medical care.
                </p>
              </div>
            </div>
          )}
        </section>
      ) : null}

      {/* Grounded Gemini Q&A Section */}
      <div className="scroll-mt-20" ref={qaAnchorRef}>
        <GuidanceForm promptHandleRef={guidanceFormRef} />
      </div>

      {/* Main Ayurvedic Solution Modal */}
      {activeGuide && typeof document !== "undefined"
        ? createPortal(
            <div
              aria-label={activeGuide.title}
              aria-modal="true"
              className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
              onClick={(event) => {
                if (event.target === event.currentTarget) {
                  setActiveGuide(null);
                }
              }}
              role="dialog"
            >
              <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-border bg-card p-5 shadow-2xl sm:p-6">
                <div className="flex items-start justify-between gap-4 border-b border-border/70 pb-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-amber-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                        {activeGuide.dosha_focus}
                      </span>
                      <span className={cn("rounded-full px-2.5 py-0.5 text-[11px]", MINT_PILL)}>
                        {activeGuide.category}
                      </span>
                    </div>
                    <h2 className="font-display-sn m-0 text-xl font-bold text-foreground sm:text-2xl">
                      {activeGuide.title}
                    </h2>
                    <p className="m-0 font-serif text-xs italic text-muted-foreground">
                      {activeGuide.sanskrit_name}
                    </p>
                  </div>

                  <button
                    aria-label="Close Ayurvedic solution"
                    className="rounded-full border border-border p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                    onClick={() => setActiveGuide(null)}
                    type="button"
                  >
                    <XIcon className="size-4" />
                  </button>
                </div>

                <div className="mt-4 space-y-4">
                  <p className="m-0 text-sm leading-relaxed text-muted-foreground">
                    {activeGuide.summary}
                  </p>

                  {activeGuide.caution_flags.length > 0 ? (
                    <div className="space-y-1 rounded-2xl border border-rose-500/30 bg-rose-500/[0.08] px-4 py-3 text-xs text-rose-900 dark:text-rose-200">
                      <div className="flex items-center gap-1.5 font-bold">
                        <ShieldAlertIcon className="size-4 shrink-0" />
                        <span>Personalized Safety Notice</span>
                      </div>
                      <ul className="m-0 list-disc space-y-0.5 pl-4">
                        {activeGuide.caution_flags.map((flag) => (
                          <li key={flag}>{flag}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  <div className="grid gap-3 text-xs md:grid-cols-3">
                    <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.04] p-3.5">
                      <strong className="mb-2 block text-xs font-bold tracking-wide text-emerald-700 uppercase dark:text-emerald-300">
                        Upchar Steps
                      </strong>
                      <ul className="m-0 list-disc space-y-1.5 pl-4 leading-relaxed text-foreground/90">
                        {activeGuide.upchar_steps.map((step) => (
                          <li key={step}>{step}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.04] p-3.5">
                      <strong className="mb-2 block text-xs font-bold tracking-wide text-amber-800 uppercase dark:text-amber-300">
                        Ahara (Diet)
                      </strong>
                      <ul className="m-0 list-disc space-y-1.5 pl-4 leading-relaxed text-foreground/90">
                        {activeGuide.ahara_diet.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-2xl border border-sky-500/20 bg-sky-500/[0.04] p-3.5">
                      <strong className="mb-2 block text-xs font-bold tracking-wide text-sky-800 uppercase dark:text-sky-300">
                        Vihara (Lifestyle)
                      </strong>
                      <ul className="m-0 list-disc space-y-1.5 pl-4 leading-relaxed text-foreground/90">
                        {activeGuide.vihara_lifestyle.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-muted-foreground">
                      Helps with:
                    </span>
                    {activeGuide.target_themes.map((theme) => (
                      <span
                        className={cn("rounded-full px-2.5 py-0.5 text-[11px]", MINT_PILL)}
                        key={theme}
                      >
                        {theme}
                      </span>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    {activeGuide.source_name || activeGuide.classical_reference ? (
                      <span>
                        Source:{" "}
                        {[activeGuide.source_name, activeGuide.classical_reference]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    ) : null}
                    {activeGuide.safety_tier === "classical_reference_consult" ? (
                      <span className="rounded-full bg-amber-500/12 px-2.5 py-0.5 font-semibold text-amber-900 dark:text-amber-200">
                        Classical reference — confirm dose with a BAMS / clinician
                      </span>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
                    <p className="m-0 text-[11px] text-muted-foreground">
                      Supportive wellness routine only — never replace prescribed treatment.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        className={cn(
                          "rounded-full border border-border px-3.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted",
                          PRESSABLE,
                        )}
                        onClick={() => setActiveGuide(null)}
                        type="button"
                      >
                        Close
                      </button>
                      <button
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700",
                          PRESSABLE,
                        )}
                        onClick={() => {
                          const prompt = activeGuide.prompt_suggestion;
                          setActiveGuide(null);
                          handleAskGeminiFromGuide(prompt);
                        }}
                        type="button"
                      >
                        <SparklesIcon className="size-3.5" />
                        <span>Ask Gemini with safety grounding</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
