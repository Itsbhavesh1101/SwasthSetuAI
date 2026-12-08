"use client";

import Link from "next/link";
import { FormEvent, type RefObject, useEffect, useImperativeHandle, useRef, useState } from "react";

import type { GuidanceResult, GuidanceState } from "../lib/guidance/contracts";
import { MINT_PILL, PRESSABLE } from "../lib/ui/surfaces";
import { cn } from "../lib/ui/utils";
import { usePatientWorkspace } from "./patient-workspace-provider";
import {
  ArrowUpIcon,
  CheckIcon,
  CopyIcon,
  HeartPulseIcon,
  InfoIcon,
  PrinterIcon,
  ShieldCheckIcon,
  SparklesIcon,
} from "./plate-icons";
import {
  ErrorState,
  LoadingState,
  Panel,
  PLATE_PRIMARY_BUTTON,
  PLATE_SECONDARY_BUTTON,
} from "./ui-primitives";

const STARTER_QUESTIONS = [
  "Soothing tea for dry cough",
  "Foods to avoid during acidity",
  "Warm water vs steam for sinus pressure",
  "Gentle bloating relief after meals",
] as const;

function formatGuidanceShareText(questionText: string, result: GuidanceResult): string {
  const lines = ["SwasthyaSetu · Grounded Wellness Note"];
  if (questionText.trim()) {
    lines.push(`Question: ${questionText.trim()}`);
  }
  if (result.answer) {
    lines.push("", result.answer);
  }
  if (result.citations.length > 0) {
    lines.push("", "Sources:");
    for (const citation of result.citations) {
      lines.push(`- ${citation.title}: ${citation.url}`);
    }
  }
  if (result.retrievedAt) {
    lines.push("", `Retrieved: ${new Date(result.retrievedAt).toLocaleString()}`);
  }
  lines.push(
    "",
    "Note: Educational information only — not a diagnosis or prescription. Check with a clinician if you have conditions, allergies, pregnancy, or take daily medicines.",
  );
  return lines.join("\n");
}

export type GuidanceFormHandle = {
  prefillQuestion: (text: string) => void;
};

export function GuidanceForm({
  promptHandleRef,
}: Readonly<{ promptHandleRef?: RefObject<GuidanceFormHandle | null> }> = {}) {
  const workspace = usePatientWorkspace();
  const [consent, setConsent] = useState<GuidanceState | undefined>(() =>
    workspace?.getCached<GuidanceState>("guidance:consent"),
  );
  const [question, setQuestion] = useState(() =>
    typeof window !== "undefined"
      ? (new URLSearchParams(window.location.search).get("q") ?? "").slice(0, 1000)
      : "",
  );
  const [answeredQuestion, setAnsweredQuestion] = useState("");
  const [result, setResult] = useState<GuidanceResult>();
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const copyResetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyResetTimerRef.current !== null) {
        window.clearTimeout(copyResetTimerRef.current);
      }
    };
  }, []);

  useImperativeHandle(
    promptHandleRef,
    () => ({
      prefillQuestion(text: string) {
        setQuestion(text.slice(0, 1000));
        setResult(undefined);
        setCopyState("idle");
      },
    }),
    [],
  );

  useEffect(() => {
    void fetch("/api/guidance/consent", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok && response.status !== 401) throw new Error();
        const data = (await response.json()) as GuidanceState;
        workspace?.setCached("guidance:consent", data);
        setConsent(data);
      })
      .catch(() => setFailed(true));
  }, [workspace]);

  async function updateConsent(method: "POST" | "DELETE") {
    if (busy) return;
    setBusy(true);
    try {
      const response = await fetch("/api/guidance/consent", { method });
      if (!response.ok) throw new Error();
      const nextConsent: GuidanceState = {
        state: "AUTHENTICATED",
        active: method === "POST",
        noticeVersion: "external-ai-v1",
        scope: ["ayurvedic_guidance"],
      };
      workspace?.setCached("guidance:consent", nextConsent);
      setConsent(nextConsent);
      setResult(undefined);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submittedQuestion = question.trim();
    if (busy || !submittedQuestion) return;
    setBusy(true);
    setResult(undefined);
    setCopyState("idle");
    setAnsweredQuestion(submittedQuestion);
    try {
      const response = await fetch("/api/guidance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
      });
      if (!response.ok) throw new Error();
      setResult((await response.json()) as GuidanceResult);
    } catch {
      setResult({ outcome: "UNAVAILABLE", citations: [] });
    } finally {
      setBusy(false);
    }
  }

  function applyStarterQuestion(starter: string) {
    setQuestion(starter);
    setResult(undefined);
    setCopyState("idle");
    textareaRef.current?.focus();
  }

  async function handleCopyAnswer() {
    if (result?.outcome !== "ANSWERED") return;
    const shareText = formatGuidanceShareText(answeredQuestion, result);
    if (copyResetTimerRef.current !== null) {
      window.clearTimeout(copyResetTimerRef.current);
    }
    try {
      if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
        throw new Error("clipboard unavailable");
      }
      await navigator.clipboard.writeText(shareText);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
    copyResetTimerRef.current = window.setTimeout(() => {
      setCopyState("idle");
      copyResetTimerRef.current = null;
    }, 2600);
  }

  function handlePrintAnswer() {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  }

  if (failed) return <ErrorState onRetry={() => window.location.reload()} />;
  if (!consent) return <LoadingState label="Checking your guidance preference." />;
  if (consent.state === "ANONYMOUS")
    return (
      <Panel>
        <h2>Sign in to ask a wellness question</h2>
        <p>This feature is available only inside your private patient account.</p>
        <Link
          className={cn("action-link action-link--primary", PLATE_PRIMARY_BUTTON, "w-fit")}
          href="/login"
        >
          Sign in <span aria-hidden="true">→</span>
        </Link>
      </Panel>
    );

  if (!consent.active)
    return (
      <section className="plate-rise flex flex-col gap-3 rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.04] px-4 py-3.5 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:px-5 dark:bg-emerald-400/[0.06]">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
          >
            <HeartPulseIcon className="size-4.5" />
          </span>
          <div className="space-y-0.5">
            <h2 className="font-display-sn m-0 text-base font-bold tracking-tight text-foreground">
              Choose whether to use Google Gemini
            </h2>
            <p className="m-0 text-xs leading-relaxed text-muted-foreground">
              Only the exact question you type will be sent to Google&apos;s Gemini service for
              Google Search grounding. Your name, email, history, and documents are not sent, and
              you can withdraw permission at any time.
            </p>
          </div>
        </div>
        <button
          className={cn(
            "button button--primary shrink-0 self-start sm:self-center",
            PLATE_PRIMARY_BUTTON,
          )}
          disabled={busy}
          onClick={() => void updateConsent("POST")}
          type="button"
        >
          {busy ? "Saving…" : "I agree and continue"}
        </button>
      </section>
    );

  return (
    <div className="page-stack plate-rise">
      {/* Plate ChatInput-inspired composer card */}
      <form
        className="panel guidance-form guidance-print-hide space-y-4 rounded-[1.75rem] bg-card p-5 shadow-xs ring-1 ring-border/70 sm:p-6 print:hidden"
        onSubmit={submit}
      >
        <div className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800">
            <SparklesIcon className="size-5" />
          </span>
          <h2 className="font-display-sn m-0 text-xl font-bold tracking-tight text-foreground">
            Ask a general wellness question
          </h2>
        </div>

        <div className="space-y-1.5">
          <p className="m-0 font-mono text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
            Starter ideas
          </p>
          <div
            aria-label="Starter wellness questions"
            className="flex flex-wrap gap-2"
            role="group"
          >
            {STARTER_QUESTIONS.map((starter) => {
              const selected = question.trim() === starter;
              return (
                <button
                  aria-pressed={selected}
                  className={cn(
                    "cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium transition-[background-color,color,border-color,scale] duration-150",
                    PRESSABLE,
                    selected
                      ? "bg-emerald-600 text-white shadow-xs ring-1 ring-emerald-700/20"
                      : "bg-muted/70 text-foreground ring-1 ring-border/70 hover:bg-emerald-500/10 hover:text-emerald-800 hover:ring-emerald-500/30 dark:bg-white/[0.06] dark:hover:text-emerald-300",
                  )}
                  key={starter}
                  onClick={() => applyStarterQuestion(starter)}
                  type="button"
                >
                  {starter}
                </button>
              );
            })}
          </div>
        </div>

        <label className="grid gap-2 text-sm font-semibold text-foreground">
          <span>Your question</span>
          <textarea
            className="w-full min-h-32 resize-y rounded-2xl border border-input bg-background px-4 py-3 text-base leading-relaxed text-foreground shadow-xs outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground focus-visible:border-emerald-600 focus-visible:ring-[3px] focus-visible:ring-emerald-600/20 dark:bg-white/[0.04]"
            maxLength={1000}
            onChange={(event) => setQuestion(event.currentTarget.value)}
            placeholder="e.g. What are safe ginger tea or warm water habits for mild seasonal discomfort?"
            ref={textareaRef}
            required
            rows={5}
            value={question}
          />
        </label>

        {question.trim() ? (
          <div className="question-preview rounded-2xl border-l-4 border-emerald-500 bg-emerald-500/[0.06] px-4 py-3 text-sm">
            <strong className="block font-mono text-[11px] font-medium tracking-wider text-emerald-800 uppercase dark:text-emerald-300">
              Text that will be sent
            </strong>
            <p className="mt-1 mb-0 text-foreground">{question}</p>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            className={cn("button button--primary", PLATE_PRIMARY_BUTTON)}
            disabled={busy}
            type="submit"
          >
            <ArrowUpIcon className="size-4" />
            <span>{busy ? "Searching official sources…" : "Get grounded information"}</span>
          </button>
        </div>
      </form>

      {result?.outcome === "ANSWERED" ? (
        <section
          aria-live="polite"
          className="panel guidance-result plate-rise space-y-4 rounded-3xl bg-card p-5 shadow-xs ring-1 ring-border/70 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display-sn m-0 text-xl font-bold tracking-tight text-foreground">
                Grounded wellness information
              </h2>
              <span className="rounded-full bg-emerald-100 px-3 py-1 font-mono text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                Source-backed
              </span>
            </div>

            <div className="guidance-print-hide flex flex-wrap items-center gap-2 print:hidden">
              <button
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                  PRESSABLE,
                  copyState === "copied"
                    ? "border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500/60 dark:bg-emerald-950/60 dark:text-emerald-200"
                    : "border-border bg-background text-foreground hover:bg-muted",
                )}
                onClick={() => void handleCopyAnswer()}
                type="button"
              >
                {copyState === "copied" ? (
                  <>
                    <CheckIcon className="size-3.5" strokeWidth={2.5} />
                    <span>Copied note</span>
                  </>
                ) : (
                  <>
                    <CopyIcon className="size-3.5" />
                    <span>Copy answer</span>
                  </>
                )}
              </button>
              <button
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted",
                  PRESSABLE,
                )}
                onClick={handlePrintAnswer}
                type="button"
              >
                <PrinterIcon className="size-3.5" />
                <span>Print / Save PDF</span>
              </button>
            </div>
          </div>

          {copyState === "copied" ? (
            <p
              className="guidance-print-hide m-0 text-xs font-medium text-emerald-700 dark:text-emerald-300 print:hidden"
              role="status"
            >
              Answer copied for sharing with family or clinicians.
            </p>
          ) : copyState === "failed" ? (
            <p
              className="guidance-print-hide m-0 text-xs font-medium text-amber-800 dark:text-amber-300 print:hidden"
              role="status"
            >
              Clipboard access is unavailable here — use Print / Save PDF or select text to copy.
            </p>
          ) : null}

          {answeredQuestion ? (
            <div className="hidden rounded-xl border border-border/70 px-3.5 py-2.5 text-sm print:block">
              <p className="m-0 font-mono text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                SwasthyaSetu · Grounded Wellness Note
              </p>
              <p className="mt-1 mb-0 font-semibold text-foreground">
                Question: {answeredQuestion}
              </p>
            </div>
          ) : null}

          <p className="safety-note m-0 flex items-center gap-2 rounded-2xl bg-amber-500/10 px-4 py-2.5 text-sm font-semibold text-amber-900 dark:text-amber-200">
            <InfoIcon className="size-4 shrink-0 text-amber-600 dark:text-amber-300" />
            <span>Educational information, not a diagnosis or prescription.</span>
          </p>

          <p className="m-0 text-[15px] leading-relaxed whitespace-pre-line text-foreground">
            {result.answer}
          </p>

          <div className="space-y-2 border-t border-border/60 pt-4">
            <h3 className="font-mono text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              Sources
            </h3>
            <ul className="flex flex-wrap gap-2 p-0 list-none">
              {result.citations.map((citation) => (
                <li className="inline-flex flex-wrap items-baseline gap-1.5" key={citation.url}>
                  <a
                    className={cn(
                      "inline-flex items-center rounded-full px-3.5 py-1.5 text-xs transition-colors hover:bg-emerald-200/80 dark:hover:bg-emerald-900/70",
                      MINT_PILL,
                    )}
                    href={citation.url}
                    rel="noreferrer"
                    target="_blank"
                  >
                    {citation.title}
                  </a>
                  <span className="hidden text-xs text-muted-foreground print:inline">
                    ({citation.url})
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <small className="block font-mono text-xs text-muted-foreground">
            Retrieved {new Date(result.retrievedAt!).toLocaleString()}
          </small>

          <p className="m-0 rounded-2xl bg-muted/50 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
            Herbs and household products can interact with health conditions or medicines. Seek
            qualified care for persistent, worsening, severe, pregnancy-related, paediatric, or
            medication-related concerns.
          </p>
        </section>
      ) : result ? (
        <Panel>
          <h2>Guidance is not available for this question</h2>
          <p>
            No remedy or model text has been displayed. Try a low-risk general wellness question.
          </p>
        </Panel>
      ) : null}

      <section className="panel guidance-print-hide flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-card p-5 shadow-xs ring-1 ring-border/70 print:hidden">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
            <ShieldCheckIcon className="size-4.5" />
          </span>
          <div className="space-y-0.5">
            <h2 className="font-display-sn m-0 text-base font-bold text-foreground">
              External AI permission
            </h2>
            <p className="m-0 text-xs text-muted-foreground">
              Permission is active only for this grounded guidance feature.
            </p>
          </div>
        </div>
        <button
          className={cn("button button--secondary", PLATE_SECONDARY_BUTTON)}
          disabled={busy}
          onClick={() => void updateConsent("DELETE")}
          type="button"
        >
          Withdraw permission
        </button>
      </section>

      <div className="guidance-print-hide flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-emerald-500/[0.06] px-4 py-3 text-xs ring-1 ring-emerald-500/20 print:hidden">
        <span className="text-muted-foreground">
          Tracking meals, hydration, sleep, or personalized calorie goals alongside wellness
          routines?
        </span>
        <Link
          className="font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
          href="/fitness"
        >
          Open Fitness Tracker &rarr;
        </Link>
      </div>
    </div>
  );
}
