"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";

import {
  BODY_VIEWS,
  HEAD_SUB_ZONES,
  type BodyHotspot,
  type BodyPartCount,
  type SymptomSummary,
} from "../../lib/symptom-checker/contracts";
import { MINT_PILL, PAPER, PRESSABLE } from "../../lib/ui/surfaces";
import { cn } from "../../lib/ui/utils";
import { usePatientWorkspace } from "../patient-workspace-provider";
import { CheckIcon, PlusIcon, SearchIcon, XIcon } from "../plate-icons";

type PartLoadResult = {
  queryKey: string;
  items: SymptomSummary[];
  error: string | null;
};

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

const STAGE_W = 336;
const STAGE_H = 310;

type BodyCalloutAnchor = {
  part: string;
  ax: number;
  ay: number;
  side: "left" | "right";
  labelY: number;
  elbowX?: number;
};

const BODY_CALLOUTS: Record<
  "male-front" | "male-back" | "female-front" | "female-back",
  BodyCalloutAnchor[]
> = {
  "male-front": [
    { part: "Head", ax: 47.5, ay: 6.5, side: "right", labelY: 7 },
    { part: "Chest", ax: 53, ay: 22.5, side: "right", labelY: 22.5 },
    { part: "Upper Limb", ax: 30, ay: 27.5, side: "left", labelY: 27.5 },
    { part: "Abdomen", ax: 50, ay: 35, side: "right", labelY: 35 },
    { part: "Male Pelvis", ax: 47.5, ay: 45, side: "right", labelY: 56, elbowX: 196 },
    { part: "Lower Limb", ax: 39.5, ay: 60, side: "left", labelY: 60 },
  ],
  "male-back": [
    { part: "Neck", ax: 54.5, ay: 11, side: "left", labelY: 11 },
    { part: "Back", ax: 59, ay: 22, side: "right", labelY: 22 },
    { part: "Lower Back", ax: 58, ay: 34.5, side: "right", labelY: 34.5 },
    { part: "Pelvis", ax: 48.5, ay: 40.5, side: "left", labelY: 56, elbowX: 136 },
    { part: "Hip", ax: 59.5, ay: 44.5, side: "right", labelY: 59, elbowX: 204 },
  ],
  "female-front": [
    { part: "Head", ax: 44.5, ay: 6.5, side: "right", labelY: 7 },
    { part: "Chest", ax: 49.5, ay: 22, side: "right", labelY: 22 },
    { part: "Upper Limb", ax: 29.5, ay: 27.5, side: "left", labelY: 27.5 },
    { part: "Abdomen", ax: 47.5, ay: 34.5, side: "right", labelY: 34.5 },
    { part: "Female Pelvis", ax: 44.5, ay: 44.5, side: "right", labelY: 56, elbowX: 188 },
    { part: "Lower Limb", ax: 38.5, ay: 60, side: "left", labelY: 60 },
  ],
  "female-back": [
    { part: "Neck", ax: 53.5, ay: 11, side: "left", labelY: 11 },
    { part: "Back", ax: 58, ay: 22, side: "right", labelY: 22 },
    { part: "Lower Back", ax: 57, ay: 34.5, side: "right", labelY: 34.5 },
    { part: "Pelvis", ax: 47.5, ay: 40.5, side: "left", labelY: 56, elbowX: 136 },
    { part: "Hip", ax: 59, ay: 44.5, side: "right", labelY: 59, elbowX: 204 },
  ],
};

export function BodyMapSelector({
  sex,
  parts,
  selectedSymptoms,
  onToggleSymptom,
  maxSelected = 20,
}: Readonly<{
  sex: "male" | "female";
  parts: BodyPartCount[];
  selectedSymptoms: string[];
  onToggleSymptom: (name: string) => void;
  maxSelected?: number;
}>) {
  const workspace = usePatientWorkspace();
  const [side, setSide] = useState<"front" | "back">("front");
  const [activePart, setActivePart] = useState<string | null>("Head");
  const [showHeadZones, setShowHeadZones] = useState(false);
  const [hoveredZone, setHoveredZone] = useState<string | null>(null);
  const [activeInitial, setActiveInitial] = useState<string>("ALL");
  const [regionFilter, setRegionFilter] = useState<string>("");
  const [showAllRegions, setShowAllRegions] = useState(false);
  const [showAlphabet, setShowAlphabet] = useState(false);
  const [loadedPart, setLoadedPart] = useState<PartLoadResult | null>(() => {
    const cachedHead = workspace?.getCached<SymptomSummary[]>("symptom:part:Head");
    return cachedHead ? { queryKey: "Head|ALL|", items: cachedHead, error: null } : null;
  });

  const view = BODY_VIEWS[sex][side];
  const trimmedRegionFilter = regionFilter.trim();
  const currentQueryKey = `${activePart ?? ""}|${activeInitial}|${trimmedRegionFilter}`;
  const loadingPart = activePart !== null && loadedPart?.queryKey !== currentQueryKey;
  const activeItems = useMemo(
    () => (activePart && loadedPart?.queryKey === currentQueryKey ? loadedPart.items : []),
    [activePart, currentQueryKey, loadedPart],
  );
  const loadError =
    activePart && loadedPart?.queryKey === currentQueryKey ? loadedPart.error : null;

  useEffect(() => {
    if (!activePart) return;
    let cancelled = false;
    const keySnapshot = currentQueryKey;
    const params = new URLSearchParams({ part: activePart, limit: "120" });
    if (activeInitial !== "ALL") params.set("initial", activeInitial);
    if (trimmedRegionFilter) params.set("q", trimmedRegionFilter);

    const runFetch = () => {
      void fetch(`/api/patient/symptom-checker/symptoms?${params.toString()}`, {
        cache: "no-store",
      })
        .then(async (response) => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const items = (await response.json()) as SymptomSummary[];
          if (!cancelled) {
            if (activeInitial === "ALL" && !trimmedRegionFilter) {
              workspace?.setCached(`symptom:part:${activePart}`, items);
            }
            setLoadedPart({ queryKey: keySnapshot, items, error: null });
          }
        })
        .catch(() => {
          if (!cancelled) {
            setLoadedPart({
              queryKey: keySnapshot,
              items: [],
              error: "Could not load body-region symptoms right now.",
            });
          }
        });
    };

    if (trimmedRegionFilter) {
      const timer = window.setTimeout(runFetch, 160);
      return () => {
        cancelled = true;
        window.clearTimeout(timer);
      };
    }
    runFetch();
    return () => {
      cancelled = true;
    };
  }, [activeInitial, activePart, currentQueryKey, trimmedRegionFilter, workspace]);

  const totalRegionCount = useMemo(() => {
    if (!activePart) return activeItems.length;
    return parts.find((entry) => entry.part === activePart)?.count ?? activeItems.length;
  }, [activeItems.length, activePart, parts]);

  const filteredItems = activeItems;

  function openPart(part: string, preserveHeadZones = false) {
    setActivePart(part);
    setActiveInitial("ALL");
    setRegionFilter("");
    if (!preserveHeadZones) {
      setShowHeadZones(false);
    }
  }

  function handleZoneClick(zone: BodyHotspot) {
    if (zone.part === "Head") {
      setShowHeadZones((open) => !open);
      openPart("Head", true);
      return;
    }
    openPart(zone.part);
  }

  const atLimit = selectedSymptoms.length >= maxSelected;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(20rem,23.5rem)_minmax(0,1fr)]">
      {/* Left column: Doctor interactive anatomical body map */}
      <div
        className={cn(
          "flex flex-col gap-3 rounded-3xl border border-border/80 p-4 shadow-xs",
          PAPER,
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-display-sn text-sm font-bold text-foreground">
              Tap where it hurts
            </span>
            <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-semibold", MINT_PILL)}>
              {sex === "female" ? "Female" : "Male"} view
            </span>
          </div>

          <div
            aria-label="Body map orientation"
            className="inline-flex rounded-full border border-border bg-background/80 p-0.5 text-xs font-semibold"
            role="group"
          >
            <button
              aria-pressed={side === "front"}
              className={cn(
                "rounded-full px-3 py-1 transition-colors",
                PRESSABLE,
                side === "front"
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:text-foreground",
              )}
              onClick={() => {
                setSide("front");
                setShowHeadZones(false);
              }}
              type="button"
            >
              Front
            </button>
            <button
              aria-pressed={side === "back"}
              className={cn(
                "rounded-full px-3 py-1 transition-colors",
                PRESSABLE,
                side === "back"
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:text-foreground",
              )}
              onClick={() => {
                setSide("back");
                setShowHeadZones(false);
              }}
              type="button"
            >
              Back
            </button>
          </div>
        </div>

        <div className="relative flex justify-center overflow-hidden rounded-2xl border border-border/60 bg-gradient-to-b from-emerald-50/60 via-background to-amber-50/40 px-2 py-3 dark:from-emerald-950/20 dark:via-neutral-900/60 dark:to-neutral-900/80">
          {(() => {
            const figW = (view.width / view.height) * STAGE_H;
            const figLeft = (STAGE_W - figW) / 2;
            const callouts = BODY_CALLOUTS[`${sex}-${side}`];

            return (
              <div
                className="relative w-full max-w-[336px] select-none"
                style={{
                  aspectRatio: `${STAGE_W} / ${STAGE_H}`,
                }}
              >
                {/* Centered clean figure container with exact anatomical hotboxes */}
                <div
                  className="relative mx-auto h-full"
                  style={{
                    width: `${(figW / STAGE_W) * 100}%`,
                  }}
                >
                  <Image
                    alt={`${sex} anatomical body map (${side} view)`}
                    className="pointer-events-none block h-full w-full"
                    height={view.height * 2}
                    priority={false}
                    src={view.src}
                    unoptimized
                    width={view.width * 2}
                  />

                  {view.zones.map((zone) => {
                    const isSelectedZone = activePart !== null && zone.parts.includes(activePart);
                    const isHoveredZone = hoveredZone === zone.part;
                    return (
                      <button
                        aria-label={`Inspect ${zone.part} symptoms`}
                        className={cn(
                          "absolute cursor-pointer rounded-md border-0 transition-colors focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:outline-none",
                          isSelectedZone
                            ? "bg-emerald-500/20 ring-2 ring-emerald-600/75"
                            : isHoveredZone
                              ? "bg-emerald-500/15"
                              : "bg-transparent hover:bg-emerald-500/15",
                        )}
                        key={`${sex}-${side}-${zone.part}`}
                        onClick={() => handleZoneClick(zone)}
                        onMouseEnter={() => setHoveredZone(zone.part)}
                        onMouseLeave={() => setHoveredZone(null)}
                        style={{
                          left: `${zone.x}%`,
                          top: `${zone.y}%`,
                          width: `${zone.w}%`,
                          height: `${zone.h}%`,
                        }}
                        title={zone.part}
                        type="button"
                      />
                    );
                  })}
                </div>

                {/* Vector SVG leader lines + target dots in crisp English HUD overlay */}
                <svg
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  viewBox={`0 0 ${STAGE_W} ${STAGE_H}`}
                >
                  {callouts.map((c) => {
                    const zone = view.zones.find((z) => z.part === c.part);
                    const isActive =
                      (zone && activePart !== null && zone.parts.includes(activePart)) ||
                      hoveredZone === c.part;
                    const dotX = figLeft + (c.ax / 100) * figW;
                    const dotY = (c.ay / 100) * STAGE_H;
                    const endY = (c.labelY / 100) * STAGE_H;
                    const endX = c.side === "left" ? 18 : STAGE_W - 18;
                    const points =
                      c.elbowX !== undefined
                        ? `${dotX},${dotY} ${c.elbowX},${dotY} ${c.elbowX + (c.side === "left" ? -14 : 14)},${endY} ${endX},${endY}`
                        : `${dotX},${dotY} ${endX},${endY}`;

                    return (
                      <g key={`svg-${c.part}`}>
                        <polyline
                          fill="none"
                          points={points}
                          stroke={isActive ? "#059669" : "#10b981"}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeOpacity={isActive ? 0.95 : 0.65}
                          strokeWidth={isActive ? 1.8 : 1.3}
                        />
                        <circle
                          cx={dotX}
                          cy={dotY}
                          fill={isActive ? "#059669" : "#10b981"}
                          fillOpacity={isActive ? 0.25 : 0.16}
                          r={isActive ? 7.5 : 6}
                          stroke={isActive ? "#059669" : "#10b981"}
                          strokeOpacity={isActive ? 0.95 : 0.7}
                          strokeWidth={1.25}
                        />
                        <circle
                          cx={dotX}
                          cy={dotY}
                          fill={isActive ? "#059669" : "#047857"}
                          r={isActive ? 3 : 2.3}
                        />
                      </g>
                    );
                  })}
                </svg>

                {/* Clickable English region pill badges aligned to SVG leader ends */}
                {callouts.map((c) => {
                  const zone = view.zones.find((z) => z.part === c.part);
                  if (!zone) return null;
                  const isSelected = activePart !== null && zone.parts.includes(activePart);
                  const isHovered = hoveredZone === zone.part;

                  return (
                    <button
                      aria-pressed={isSelected}
                      className={cn(
                        "absolute z-10 -translate-y-1/2 cursor-pointer rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-tight whitespace-nowrap shadow-xs transition-all focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:outline-none",
                        c.side === "left" ? "left-0" : "right-0",
                        isSelected
                          ? "border-emerald-600 bg-emerald-600 text-white shadow-sm"
                          : isHovered
                            ? "border-emerald-600 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-200"
                            : "border-emerald-600/35 bg-card/95 text-foreground hover:border-emerald-600 hover:bg-emerald-50/80 dark:hover:bg-emerald-950/50",
                      )}
                      key={`pill-${sex}-${side}-${c.part}`}
                      onClick={() => handleZoneClick(zone)}
                      onMouseEnter={() => setHoveredZone(zone.part)}
                      onMouseLeave={() => setHoveredZone(null)}
                      style={{ top: `${c.labelY}%` }}
                      type="button"
                    >
                      {c.part}
                    </button>
                  );
                })}
              </div>
            );
          })()}

          {/* Head sub-zones overlay (Eyes / Nose / Mouth / Teeth / Ears / Brow) */}
          {side === "front" && showHeadZones ? (
            <div
              aria-label="Head & Face sub-regions"
              className="absolute top-3 right-3 z-20 flex w-36 flex-col gap-1 rounded-2xl border border-border bg-card/95 p-2 shadow-lg backdrop-blur-md"
              role="region"
            >
              <div className="flex items-center justify-between px-1 pb-1">
                <span className="font-mono text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                  Head &amp; Face
                </span>
                <button
                  aria-label="Close head sub-regions"
                  className="rounded-md p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                  onClick={() => setShowHeadZones(false)}
                  type="button"
                >
                  <XIcon className="size-3.5" />
                </button>
              </div>
              <button
                className={cn(
                  "rounded-lg px-2 py-1 text-left text-xs font-medium transition-colors",
                  activePart === "Head"
                    ? "bg-emerald-600 text-white"
                    : "text-foreground hover:bg-muted",
                )}
                onClick={() => openPart("Head", true)}
                type="button"
              >
                All Head
              </button>
              {HEAD_SUB_ZONES.map((sub) => (
                <button
                  className={cn(
                    "rounded-lg px-2 py-1 text-left text-xs font-medium transition-colors",
                    activePart === sub
                      ? "bg-emerald-600 text-white"
                      : "text-foreground hover:bg-muted",
                  )}
                  key={sub}
                  onClick={() => openPart(sub, true)}
                  type="button"
                >
                  {sub}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <p className="m-0 min-h-4 text-center text-xs text-muted-foreground">
          {hoveredZone ? (
            <>
              Hovering: <strong className="text-foreground">{hoveredZone}</strong> — tap to view
              symptoms
            </>
          ) : (
            "Tap a body area above or open General & Systemic."
          )}
        </p>

        {/* General & Systemic shortcut + collapsible list of all body regions */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(showAllRegions
            ? parts
            : parts.filter((entry) => entry.part === "General & Systemic")
          ).map((entry) => {
            const active = activePart === entry.part;
            return (
              <button
                aria-pressed={active}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors",
                  PRESSABLE,
                  active
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-border bg-background/80 text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
                key={entry.part}
                onClick={() => openPart(entry.part)}
                type="button"
              >
                {entry.part} ({entry.count})
              </button>
            );
          })}
          {parts.length > 1 ? (
            <button
              aria-expanded={showAllRegions}
              className={cn(
                "rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors",
                PRESSABLE,
                showAllRegions
                  ? "border-emerald-600/40 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
                  : "border-border bg-background/80 text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
              onClick={() => setShowAllRegions((open) => !open)}
              type="button"
            >
              {showAllRegions ? "Hide extra regions" : `All regions (${parts.length})`}
            </button>
          ) : null}
        </div>
      </div>

      {/* Right column: Part symptom picker + collapsible A-Z jump */}
      <div
        className={cn(
          "flex flex-col gap-3 rounded-3xl border border-border/80 p-4 shadow-xs sm:p-5",
          PAPER,
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
          <div>
            <p className="m-0 font-mono text-[10px] font-semibold tracking-wider text-emerald-700 uppercase dark:text-emerald-400">
              Symptoms for this area
            </p>
            <h3 className="font-display-sn m-0 text-lg font-bold text-foreground">
              {activePart ? `${activePart} symptoms` : "Choose a body area"}
            </h3>
          </div>
          {activePart ? (
            <span className={cn("rounded-full px-2.5 py-0.5 font-mono text-[11px]", MINT_PILL)}>
              Showing {filteredItems.length} of {totalRegionCount.toLocaleString()}
            </span>
          ) : null}
        </div>

        {/* In-region filter box + compact A-Z jump toggle */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                aria-label={`Filter symptoms in ${activePart ?? "selected region"}`}
                className="h-9 w-full rounded-xl border border-input bg-background pr-8 pl-8 text-xs text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-600/20"
                onChange={(e) => setRegionFilter(e.target.value)}
                placeholder={`Filter inside ${activePart ?? "area"}…`}
                type="search"
                value={regionFilter}
              />
            </div>
            <button
              aria-expanded={showAlphabet}
              className={cn(
                "h-9 shrink-0 rounded-xl border px-3 text-xs font-semibold transition-colors",
                PRESSABLE,
                showAlphabet || activeInitial !== "ALL"
                  ? "border-emerald-600 bg-emerald-600 text-white"
                  : "border-border bg-background/80 text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
              onClick={() => setShowAlphabet((open) => !open)}
              type="button"
            >
              {activeInitial !== "ALL" ? `A–Z: ${activeInitial}` : "A–Z jump"}
            </button>
          </div>

          {showAlphabet ? (
            <div aria-label="Filter region symptoms by letter" className="flex flex-wrap gap-1">
              <button
                className={cn(
                  "rounded-lg border px-2 py-0.5 text-[11px] font-semibold",
                  PRESSABLE,
                  activeInitial === "ALL"
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-border bg-background/70 text-muted-foreground hover:text-foreground",
                )}
                onClick={() => setActiveInitial("ALL")}
                type="button"
              >
                All
              </button>
              {ALPHABET.map((letter) => (
                <button
                  className={cn(
                    "rounded-lg border px-1.5 py-0.5 text-[11px] font-semibold",
                    PRESSABLE,
                    activeInitial === letter
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : "border-border bg-background/70 text-muted-foreground hover:text-foreground",
                  )}
                  key={letter}
                  onClick={() => setActiveInitial(letter)}
                  type="button"
                >
                  {letter}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {loadingPart ? (
          <div className="flex min-h-48 items-center justify-center rounded-2xl border border-dashed border-border text-sm text-muted-foreground">
            Loading symptoms for {activePart}…
          </div>
        ) : loadError ? (
          <div className="rounded-2xl border border-rose-500/25 bg-rose-500/10 p-4 text-sm text-rose-800 dark:text-rose-200">
            {loadError}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex min-h-40 items-center justify-center rounded-2xl border border-dashed border-border p-4 text-sm text-muted-foreground">
            No cataloged symptoms matched this filter. Try the search box above or switch region.
          </div>
        ) : (
          <div className="grid max-h-[340px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
            {filteredItems.map((sym) => {
              const selected = selectedSymptoms.includes(sym.name);
              const disabled = !selected && atLimit;
              return (
                <button
                  aria-pressed={selected}
                  className={cn(
                    "group flex items-start justify-between gap-2 rounded-2xl border p-3 text-left transition-all",
                    PRESSABLE,
                    selected
                      ? "border-emerald-600 bg-emerald-600/[0.11] shadow-xs dark:bg-emerald-500/15"
                      : "border-border/80 bg-background/70 hover:border-emerald-500/40 hover:bg-muted/60",
                    disabled && "cursor-not-allowed opacity-50",
                  )}
                  disabled={disabled}
                  key={sym.id}
                  onClick={() => onToggleSymptom(sym.name)}
                  type="button"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="truncate text-sm font-semibold text-foreground">{sym.name}</div>
                    {sym.aliases.length > 0 ? (
                      <div className="truncate text-[11px] text-emerald-700 dark:text-emerald-300">
                        {sym.aliases.slice(0, 2).join(" · ")}
                      </div>
                    ) : null}
                    <p className="m-0 line-clamp-2 text-xs leading-snug text-muted-foreground">
                      {sym.intro}
                    </p>
                  </div>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border transition-colors",
                      selected
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-border bg-card text-muted-foreground group-hover:border-emerald-500 group-hover:text-emerald-600",
                    )}
                  >
                    {selected ? (
                      <CheckIcon className="size-3.5" />
                    ) : (
                      <PlusIcon className="size-3.5" />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
