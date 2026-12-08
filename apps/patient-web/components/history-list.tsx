"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import type { HistoryFactType, HistoryItem, HistoryState } from "../lib/history/contracts";
import { MINT_PILL } from "../lib/ui/surfaces";
import { cn } from "../lib/ui/utils";
import { HistoryForm } from "./history-form";
import { usePatientWorkspace } from "./patient-workspace-provider";
import {
  ActivityIcon,
  BookOpenIcon,
  HeartPulseIcon,
  MicroscopeIcon,
  PillIcon,
  PlusIcon,
  SearchIcon,
  ShieldAlertIcon,
  StethoscopeIcon,
  XIcon,
} from "./plate-icons";
import {
  ErrorState,
  LoadingState,
  Panel,
  PLATE_PRIMARY_BUTTON,
  PLATE_SECONDARY_BUTTON,
} from "./ui-primitives";

const CATEGORY_STYLE: Record<
  HistoryFactType,
  { Icon: typeof StethoscopeIcon; tile: string; accent: string }
> = {
  PROBLEM: {
    Icon: StethoscopeIcon,
    tile: "bg-emerald-100 dark:bg-emerald-500/15",
    accent: "text-emerald-600 dark:text-emerald-300",
  },
  MEDICATION: {
    Icon: PillIcon,
    tile: "bg-amber-100 dark:bg-amber-500/15",
    accent: "text-amber-600 dark:text-amber-300",
  },
  ALLERGY: {
    Icon: ShieldAlertIcon,
    tile: "bg-rose-100 dark:bg-rose-500/15",
    accent: "text-rose-500 dark:text-rose-300",
  },
  PROCEDURE: {
    Icon: HeartPulseIcon,
    tile: "bg-indigo-100 dark:bg-indigo-500/15",
    accent: "text-indigo-600 dark:text-indigo-300",
  },
  OBSERVATION: {
    Icon: ActivityIcon,
    tile: "bg-sky-100 dark:bg-sky-500/15",
    accent: "text-sky-600 dark:text-sky-300",
  },
  INVESTIGATION: {
    Icon: MicroscopeIcon,
    tile: "bg-teal-100 dark:bg-teal-500/15",
    accent: "text-teal-600 dark:text-teal-300",
  },
};

const FACT_TYPE_LABELS: Record<HistoryFactType, string> = {
  PROBLEM: "Condition",
  MEDICATION: "Medicine",
  ALLERGY: "Allergy",
  PROCEDURE: "Procedure",
  OBSERVATION: "Observation",
  INVESTIGATION: "Lab or test",
};

export function HistoryList() {
  const workspace = usePatientWorkspace();
  const [items, setItems] = useState<HistoryItem[] | undefined>(() =>
    workspace?.getCached<HistoryItem[]>("history"),
  );
  const [anonymous, setAnonymous] = useState(false);
  const [failed, setFailed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [correction, setCorrection] = useState<HistoryItem>();
  const [revision, setRevision] = useState(0);
  const [savedNotice, setSavedNotice] = useState("");

  const [activeCategory, setActiveCategory] = useState<"ALL" | HistoryFactType | "TESTS">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [showPrevious, setShowPrevious] = useState(false);
  const [targetFactType, setTargetFactType] = useState<HistoryFactType>("PROBLEM");

  useEffect(() => {
    if (!drawerOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setDrawerOpen(false);
        setCorrection(undefined);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [drawerOpen]);

  useEffect(() => {
    let active = true;
    void fetch("/api/patient/history", { cache: "no-store" })
      .then(async (result) => ({ result, data: (await result.json()) as HistoryState }))
      .then(({ result, data }) => {
        if (!active) return;
        if (result.status === 401 || data.state === "ANONYMOUS") setAnonymous(true);
        else if (!result.ok || data.state !== "AUTHENTICATED") setFailed(true);
        else {
          setItems(data.items);
          workspace?.setCached("history", data.items);
          if (revision > 0) {
            workspace?.invalidateCached("timeline", "ayurvedic:", "symptom:bootstrap");
          }
        }
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [revision, workspace]);

  if (anonymous)
    return (
      <Panel>
        <h2>Sign in to view your medical history</h2>
        <p>Your entries are protected by your patient account.</p>
        <Link
          className={cn("action-link action-link--primary", PLATE_PRIMARY_BUTTON, "w-fit")}
          href="/login"
        >
          Sign in <span aria-hidden="true">→</span>
        </Link>
      </Panel>
    );
  if (failed)
    return (
      <ErrorState
        onRetry={() => {
          setFailed(false);
          setRevision((value) => value + 1);
        }}
      />
    );
  if (!items) return <LoadingState label="Loading your medical history." />;

  const conditionsCount = items.filter(
    (i) => i.factType === "PROBLEM" && i.verificationState !== "SUPERSEDED",
  ).length;
  const medicationsCount = items.filter(
    (i) => i.factType === "MEDICATION" && i.verificationState !== "SUPERSEDED",
  ).length;
  const allergiesCount = items.filter(
    (i) => i.factType === "ALLERGY" && i.verificationState !== "SUPERSEDED",
  ).length;
  const proceduresCount = items.filter(
    (i) => i.factType === "PROCEDURE" && i.verificationState !== "SUPERSEDED",
  ).length;
  const testsCount = items.filter(
    (i) =>
      (i.factType === "INVESTIGATION" || i.factType === "OBSERVATION") &&
      i.verificationState !== "SUPERSEDED",
  ).length;

  const filteredItems = items.filter((item) => {
    if (activeCategory === "TESTS") {
      if (item.factType !== "INVESTIGATION" && item.factType !== "OBSERVATION") return false;
    } else if (activeCategory !== "ALL") {
      if (item.factType !== activeCategory) return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const matchLabel = item.label.toLowerCase().includes(q);
      const matchType = item.factType.toLowerCase().includes(q);
      const matchStatus = (item.status ?? "").toLowerCase().includes(q);
      if (!matchLabel && !matchType && !matchStatus) return false;
    }
    if (!showPrevious && item.verificationState === "SUPERSEDED") {
      return false;
    }
    return true;
  });

  function selectCategory(category: "ALL" | HistoryFactType | "TESTS") {
    setActiveCategory(category);
    if (category !== "ALL" && category !== "TESTS") {
      setTargetFactType(category);
    } else if (category === "TESTS") {
      setTargetFactType("INVESTIGATION");
    }
  }

  function openNewEntry(type?: HistoryFactType) {
    setCorrection(undefined);
    if (type) setTargetFactType(type);
    setSavedNotice("");
    setDrawerOpen(true);
  }

  function openCorrection(item: HistoryItem) {
    setCorrection(item);
    setSavedNotice("");
    setDrawerOpen(true);
  }

  function closeDrawer() {
    setDrawerOpen(false);
    setCorrection(undefined);
  }

  return (
    <div className="page-stack plate-rise">
      {savedNotice ? (
        <div
          aria-live="polite"
          className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm font-semibold text-emerald-800 dark:text-emerald-200"
          role="status"
        >
          <span>{savedNotice}</span>
          <button
            aria-label="Dismiss notice"
            className="text-xs font-medium underline hover:no-underline"
            onClick={() => setSavedNotice("")}
            type="button"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {items.length > 0 ? (
        <div
          aria-label="Medical history summary"
          className="history-stats-grid grid grid-cols-2 gap-3 sm:grid-cols-4"
        >
          {[
            {
              category: "PROBLEM" as const,
              active: activeCategory === "PROBLEM",
              count: conditionsCount,
              label: "Conditions",
              Icon: StethoscopeIcon,
              tile: "bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",
            },
            {
              category: "MEDICATION" as const,
              active: activeCategory === "MEDICATION",
              count: medicationsCount,
              label: "Medicines",
              Icon: PillIcon,
              tile: "bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
            },
            {
              category: "ALLERGY" as const,
              active: activeCategory === "ALLERGY",
              count: allergiesCount,
              label: "Allergies",
              Icon: ShieldAlertIcon,
              tile: "bg-rose-100 text-rose-500 dark:bg-rose-500/15 dark:text-rose-300",
            },
            {
              category: "PROCEDURE" as const,
              active: activeCategory === "PROCEDURE" || activeCategory === "TESTS",
              count: proceduresCount + testsCount,
              label: "Procedures & Tests",
              Icon: HeartPulseIcon,
              tile: "bg-indigo-100 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300",
            },
          ].map(({ category, active, count, label, Icon, tile }) => (
            <button
              className={cn(
                "history-stat-card flex cursor-pointer flex-col justify-between gap-3 rounded-3xl bg-card p-4 text-left shadow-xs ring-1 transition-[transform,box-shadow,ring-color] duration-150 hover:-translate-y-0.5 active:scale-[0.98]",
                active
                  ? "history-stat-card--active ring-2 ring-emerald-600 dark:ring-emerald-400"
                  : "ring-border/70",
              )}
              key={label}
              onClick={() => selectCategory(category)}
              type="button"
            >
              <span className={cn("flex size-10 items-center justify-center rounded-2xl", tile)}>
                <Icon className="size-5" />
              </span>
              <div>
                <span className="history-stat-number font-display-sn block text-2xl font-bold tracking-tight text-foreground tabular-nums">
                  {count}
                </span>
                <span className="history-stat-label block text-xs font-medium text-muted-foreground">
                  {label}
                </span>
              </div>
            </button>
          ))}
        </div>
      ) : null}

      <section
        aria-labelledby="history-list-title"
        className="panel space-y-5 rounded-3xl bg-card p-5 shadow-xs ring-1 ring-border/70 sm:p-6"
      >
        <div className="space-y-1">
          <p className="font-mono text-[11px] font-medium tracking-[0.12em] text-emerald-700 uppercase dark:text-emerald-400">
            Longitudinal record
          </p>
          <div className="history-header-actions flex flex-wrap items-center justify-between gap-3">
            <h2
              className="font-display-sn text-xl font-bold tracking-tight text-foreground"
              id="history-list-title"
            >
              Your entries
            </h2>
            <div className="inline-actions flex flex-wrap items-center gap-3">
              <Link
                className="text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
                href="/fitness"
              >
                Daily vitals in Fitness Tracker &rarr;
              </Link>
              <button
                className={cn(
                  "button button--primary inline-flex min-h-9 items-center gap-1.5",
                  PLATE_PRIMARY_BUTTON,
                )}
                onClick={() => openNewEntry()}
                type="button"
              >
                <PlusIcon className="size-4" />
                <span>Add entry</span>
              </button>
            </div>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-3xl bg-muted/40 px-6 py-10 text-center ring-1 ring-border/50">
            <span className="flex size-14 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <BookOpenIcon className="size-7" />
            </span>
            <p className="m-0 max-w-sm text-sm text-muted-foreground">
              No history entries yet. Add your first condition, medicine, allergy, or test result.
            </p>
            <button
              className={cn("inline-flex items-center gap-1.5", PLATE_PRIMARY_BUTTON)}
              onClick={() => openNewEntry()}
              type="button"
            >
              <PlusIcon className="size-4" />
              <span>Add first entry</span>
            </button>
          </div>
        ) : (
          <>
            <div
              aria-label="Filter entries by type"
              className="no-scrollbar category-tabs flex flex-wrap gap-2"
              role="toolbar"
            >
              {[
                { id: "ALL" as const, label: "All", count: items.length },
                { id: "PROBLEM" as const, label: "Conditions", count: conditionsCount },
                { id: "MEDICATION" as const, label: "Medicines", count: medicationsCount },
                { id: "ALLERGY" as const, label: "Allergies", count: allergiesCount },
                { id: "PROCEDURE" as const, label: "Procedures", count: proceduresCount },
                { id: "TESTS" as const, label: "Tests & Observations", count: testsCount },
              ].map((tab) => {
                const active = activeCategory === tab.id;
                return (
                  <button
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all duration-150",
                      active
                        ? "category-tab--active border-emerald-600 bg-emerald-600 text-white shadow-xs"
                        : "category-tab border-border bg-background text-muted-foreground hover:border-foreground/20 hover:bg-muted hover:text-foreground",
                    )}
                    key={tab.id}
                    onClick={() => selectCategory(tab.id)}
                    type="button"
                  >
                    <span>{tab.label}</span>{" "}
                    <span
                      className={cn(
                        "category-tab-count rounded-full px-1.5 py-0.5 font-mono text-[11px]",
                        active ? "bg-white/20 text-white" : MINT_PILL,
                      )}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="history-filter-bar flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[200px]">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  aria-label="Search entries"
                  className="history-search-input min-h-10 w-full rounded-full border border-input bg-background pr-4 pl-10 text-sm text-foreground outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground focus-visible:border-emerald-600 focus-visible:ring-[3px] focus-visible:ring-emerald-600/20"
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search entries by name or keyword…"
                  type="search"
                  value={searchQuery}
                />
              </div>
              <label className="history-filter-toggle inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-muted-foreground select-none">
                <input
                  checked={showPrevious}
                  className="accent-emerald-600"
                  onChange={(e) => setShowPrevious(e.target.checked)}
                  type="checkbox"
                />
                <span>Include updated history</span>
              </label>
            </div>

            {filteredItems.length === 0 ? (
              <p className="text-sm text-muted-foreground">No entries match the selected filter.</p>
            ) : (
              <ul className="history-list grid gap-3 p-0 list-none">
                {filteredItems.map((item) => {
                  const style = CATEGORY_STYLE[item.factType];
                  const Icon = style.Icon;
                  const superseded = item.verificationState === "SUPERSEDED";
                  const statusUpper = item.status?.toUpperCase() ?? "";

                  return (
                    <li
                      className={cn(
                        "flex flex-wrap items-center justify-between gap-4 rounded-3xl p-4 ring-1 transition-colors sm:flex-nowrap",
                        superseded
                          ? "history-item--previous bg-muted/35 opacity-75 ring-border/50"
                          : "history-item bg-background ring-border/70 hover:ring-emerald-500/40",
                      )}
                      key={item.factId}
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-3.5">
                        <span
                          aria-hidden="true"
                          className={cn(
                            "flex size-12 shrink-0 items-center justify-center rounded-2xl",
                            style.tile,
                          )}
                        >
                          <Icon className={cn("size-6", style.accent)} />
                        </span>
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="m-0 font-mono text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
                            {FACT_TYPE_LABELS[item.factType] ?? item.factType.replaceAll("_", " ")}
                          </p>
                          <h3 className="m-0 text-base font-semibold tracking-tight text-foreground break-words">
                            {item.label}
                          </h3>
                          <div className="badge-row flex flex-wrap gap-1.5 pt-0.5">
                            {item.status ? (
                              <span
                                className={cn(
                                  "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                                  statusUpper === "ACTIVE"
                                    ? "badge--active bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                                    : statusUpper === "RESOLVED"
                                      ? "badge--resolved bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300"
                                      : statusUpper === "STOPPED"
                                        ? "badge--stopped bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                                        : "badge--historical bg-muted text-muted-foreground",
                                )}
                              >
                                {item.status}
                              </span>
                            ) : null}
                            <span
                              className={cn(
                                "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                                superseded
                                  ? "badge--superseded bg-muted text-muted-foreground"
                                  : "badge--confirmed bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300",
                              )}
                            >
                              {superseded ? "Updated history" : "Added by you"}
                            </span>
                          </div>
                          <p className="m-0 text-xs text-muted-foreground">
                            {item.status ? `Status: ${item.status.toLowerCase()}. ` : ""}
                            {superseded
                              ? "Older version kept for your timeline."
                              : "Saved to your record."}
                          </p>
                        </div>
                      </div>
                      {!superseded ? (
                        <button
                          className={cn(
                            "button button--secondary shrink-0",
                            PLATE_SECONDARY_BUTTON,
                          )}
                          onClick={() => openCorrection(item)}
                          type="button"
                        >
                          Correct entry
                        </button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </section>

      {drawerOpen && typeof document !== "undefined"
        ? createPortal(
            <div
              aria-label={correction ? `Update ${correction.label}` : "Add history entry"}
              aria-modal="true"
              className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
              onClick={(event) => {
                if (event.target === event.currentTarget) {
                  closeDrawer();
                }
              }}
              role="dialog"
            >
              <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl shadow-2xl">
                <button
                  aria-label="Close entry form"
                  className="absolute top-4 right-4 z-10 rounded-full border border-border bg-card p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                  onClick={closeDrawer}
                  type="button"
                >
                  <XIcon className="size-4" />
                </button>
                {correction ? (
                  <HistoryForm
                    correction={correction}
                    key={correction.factId}
                    onCancel={closeDrawer}
                    onSaved={(notice) => {
                      closeDrawer();
                      setSavedNotice(notice);
                      setRevision((value) => value + 1);
                    }}
                  />
                ) : (
                  <HistoryForm
                    initialFactType={targetFactType}
                    key={`new-history-entry-${targetFactType}`}
                    onCancel={closeDrawer}
                    onSaved={(notice) => {
                      closeDrawer();
                      setSavedNotice(notice);
                      setRevision((value) => value + 1);
                    }}
                  />
                )}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
