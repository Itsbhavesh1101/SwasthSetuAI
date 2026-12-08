"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import type { EngineeringDemoResult } from "../../lib/demo/contracts";
import { cn } from "../../lib/ui/utils";
import { PLATE_PRIMARY_BUTTON, PLATE_SECONDARY_BUTTON } from "../ui-primitives";

export function EngineeringResult({ intakeId }: Readonly<{ intakeId: string }>) {
  const [result, setResult] = useState<EngineeringDemoResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void fetch(`/api/engineering-demo/intakes/${encodeURIComponent(intakeId)}/result`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("unavailable");
        return (await response.json()) as EngineeringDemoResult;
      })
      .then(setResult)
      .catch((reason: unknown) => {
        if (!(reason instanceof DOMException && reason.name === "AbortError"))
          setError("The synthetic preview is unavailable. Your intake draft remains saved.");
      });
    return () => controller.abort();
  }, [intakeId]);

  if (error)
    return (
      <section
        className="state-panel space-y-2 rounded-3xl bg-card p-6 shadow-xs ring-1 ring-border/70"
        role="alert"
      >
        <div className="space-y-3">
          <h1 className="font-display-sn text-2xl font-bold">Preview unavailable</h1>
          <p className="text-sm text-muted-foreground">{error}</p>
          <Link
            className={cn("action-link action-link--primary", PLATE_PRIMARY_BUTTON, "w-fit")}
            href={`/intake/${intakeId}/review`}
          >
            Return to intake
          </Link>
        </div>
      </section>
    );
  if (!result) return <p role="status">Building the offline synthetic preview…</p>;
  if (result.status === "ABSTAINED")
    return (
      <div className="page-stack page-stack--narrow plate-rise">
        <header className="page-header space-y-2">
          <p className="eyebrow font-mono text-[11px] font-medium tracking-[0.12em] text-emerald-700 uppercase dark:text-emerald-400">
            Engineering-only demo
          </p>
          <h1 className="font-display-sn text-3xl font-extrabold tracking-tight">
            No fixture matched
          </h1>
          <p className="text-sm text-muted-foreground">{result.notice}</p>
        </header>
        <Link
          className={cn("action-link action-link--primary", PLATE_PRIMARY_BUTTON, "w-fit")}
          href={`/intake/${intakeId}/review`}
        >
          Return to intake
        </Link>
      </div>
    );
  return (
    <div className="page-stack page-stack--narrow plate-rise">
      <header className="page-header space-y-2">
        <p className="eyebrow font-mono text-[11px] font-medium tracking-[0.12em] text-emerald-700 uppercase dark:text-emerald-400">
          P8–P10 offline synthetic path
        </p>
        <h1 className="font-display-sn text-3xl font-extrabold tracking-tight">
          Synthetic result preview
        </h1>
        <p className="text-sm text-muted-foreground">{result.notice}</p>
      </header>
      <section
        aria-labelledby="extraction-heading"
        className="content-card space-y-3 rounded-3xl bg-card p-6 shadow-xs ring-1 ring-border/70"
      >
        <h2 className="font-display-sn text-lg font-bold" id="extraction-heading">
          Deterministic extraction
        </h2>
        <dl className="review-list">
          <div>
            <dt>Fixture label</dt>
            <dd>Synthetic pain</dd>
          </div>
          <div>
            <dt>Verification</dt>
            <dd>AI extracted, unconfirmed</dd>
          </div>
        </dl>
      </section>
      <section
        aria-labelledby="safety-heading"
        className="content-card space-y-3 rounded-3xl bg-card p-6 shadow-xs ring-1 ring-border/70"
      >
        <h2 className="font-display-sn text-lg font-bold" id="safety-heading">
          Synthetic safety mechanics
        </h2>
        <p className="text-sm text-muted-foreground">
          <strong>Not a medical assessment.</strong> These are engineering tokens only.
        </p>
        <dl className="review-list">
          <div>
            <dt>Route token</dt>
            <dd>
              <code className="font-mono text-xs">{result.safety_decision?.route}</code>
            </dd>
          </div>
          <div>
            <dt>Self-care blocked</dt>
            <dd>{result.safety_decision?.blocks_self_care ? "Yes" : "No"}</dd>
          </div>
        </dl>
      </section>
      <section
        aria-labelledby="summary-heading"
        className="content-card space-y-3 rounded-3xl bg-card p-6 shadow-xs ring-1 ring-border/70"
      >
        <h2 className="font-display-sn text-lg font-bold" id="summary-heading">
          Source-backed draft
        </h2>
        <p className="text-sm text-muted-foreground">
          Patient-reported source &middot; unverified &middot; clinician review required before any
          use.
        </p>
        {result.summary_sections.map((section) => (
          <p className="text-sm text-foreground" key={section.section_id}>
            <strong>{section.section_id.replaceAll("_", " ")}:</strong> Synthetic pain
          </p>
        ))}
      </section>
      <Link
        className={cn("action-link action-link--secondary", PLATE_SECONDARY_BUTTON, "w-fit")}
        href={`/intake/${intakeId}/review`}
      >
        Return to intake
      </Link>
    </div>
  );
}
