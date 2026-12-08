"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ConsentState, onboardingRequest } from "../lib/onboarding/client";
import { cn } from "../lib/ui/utils";
import { CheckIcon, InfoIcon, TriangleAlertIcon } from "./plate-icons";
import { LoadingState, PLATE_PRIMARY_BUTTON, PLATE_SECONDARY_BUTTON } from "./ui-primitives";

type ViewState = "LOADING" | "ERROR" | ConsentState["state"];
type ErrorContext = "STATUS" | "GRANT" | "WITHDRAW";

async function resolveConsentState(): Promise<ViewState> {
  const result = await onboardingRequest<ConsentState>("/api/onboarding/consent");
  return result.ok && result.value ? result.value.state : "ERROR";
}

export function ConsentJourney() {
  const router = useRouter();
  const [state, setState] = useState<ViewState>("LOADING");
  const [agreed, setAgreed] = useState(false);
  const [pending, setPending] = useState(false);
  const [errorContext, setErrorContext] = useState<ErrorContext>("STATUS");

  useEffect(() => {
    let active = true;
    void resolveConsentState().then((nextState) => {
      if (active) setState(nextState);
    });
    return () => {
      active = false;
    };
  }, []);

  async function refresh() {
    setErrorContext("STATUS");
    setState(await resolveConsentState());
  }

  async function grant() {
    if (!agreed || pending) return;
    setPending(true);
    const result = await onboardingRequest<ConsentState>("/api/onboarding/consent", {
      method: "POST",
    });
    if (result.ok && result.value?.state === "GRANTED") {
      setState("GRANTED");
      router.push("/encounter");
      return;
    }
    setPending(false);
    setErrorContext("GRANT");
    setState("ERROR");
  }

  async function withdraw() {
    if (pending) return;
    setPending(true);
    const result = await onboardingRequest<ConsentState>("/api/onboarding/consent/revoke", {
      method: "POST",
    });
    setPending(false);
    if (result.ok && result.value?.state === "REVOKED") {
      setState("REVOKED");
    } else {
      setErrorContext("WITHDRAW");
      setState("ERROR");
    }
  }

  if (state === "LOADING") return <LoadingState label="Checking your session consent" />;

  if (state === "SESSION_UNAVAILABLE") {
    return (
      <section
        aria-labelledby="consent-session-title"
        className="state-panel flex flex-row items-start gap-4 rounded-3xl bg-card p-6 shadow-xs ring-1 ring-border/70"
      >
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
        >
          <InfoIcon className="size-5" />
        </span>
        <div className="space-y-3">
          <div className="space-y-1">
            <h2 className="font-display-sn text-lg font-bold" id="consent-session-title">
              Start a private session first
            </h2>
            <p className="text-sm text-muted-foreground">
              Your temporary session is not available. Choose a language to begin again.
            </p>
          </div>
          <Link
            className={cn("action-link action-link--primary", PLATE_PRIMARY_BUTTON)}
            href="/language"
          >
            Choose language
          </Link>
        </div>
      </section>
    );
  }

  if (state === "ERROR") {
    return (
      <section
        aria-labelledby="consent-error-title"
        className="state-panel flex flex-row items-start gap-4 rounded-3xl bg-rose-500/[0.06] p-6 ring-1 ring-rose-500/20"
        role="alert"
      >
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-rose-600 text-white"
        >
          <TriangleAlertIcon className="size-5" />
        </span>
        <div className="space-y-3">
          <div className="space-y-1">
            <h2 className="font-display-sn text-lg font-bold" id="consent-error-title">
              Consent status is temporarily unavailable
            </h2>
            <p className="text-sm text-muted-foreground">
              {errorContext === "WITHDRAW"
                ? "We could not confirm that all active grants were withdrawn. Some consent records may have changed. Please check again."
                : "We could not confirm the requested consent state. Please try again."}
            </p>
          </div>
          <button
            className={cn("button button--primary", PLATE_PRIMARY_BUTTON)}
            onClick={() => {
              setState("LOADING");
              void refresh();
            }}
            type="button"
          >
            Try again
          </button>
        </div>
      </section>
    );
  }

  if (state === "GRANTED") {
    return (
      <section
        aria-labelledby="consent-active-title"
        className="state-panel flex flex-row items-start gap-4 rounded-3xl bg-emerald-500/[0.07] p-6 ring-1 ring-emerald-500/20"
      >
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white"
        >
          <CheckIcon className="size-5" />
        </span>
        <div className="space-y-3">
          <div className="space-y-1">
            <h2 className="font-display-sn text-lg font-bold" id="consent-active-title">
              Consent is active for this session
            </h2>
            <p className="text-sm text-muted-foreground">
              You may continue. Clinical intake is not available in this phase.
            </p>
          </div>
          <div className="inline-actions">
            <Link
              className={cn("action-link action-link--primary", PLATE_PRIMARY_BUTTON)}
              href="/encounter"
            >
              Continue
            </Link>
            <button
              className={cn("button button--secondary", PLATE_SECONDARY_BUTTON)}
              disabled={pending}
              onClick={() => void withdraw()}
              type="button"
            >
              {pending ? "Withdrawing…" : "Withdraw this consent"}
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (state === "REVOKED" || state === "EXPIRED") {
    return (
      <section
        aria-labelledby="consent-inactive-title"
        className="state-panel flex flex-row items-start gap-4 rounded-3xl bg-card p-6 shadow-xs ring-1 ring-border/70"
      >
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-muted text-muted-foreground"
        >
          <InfoIcon className="size-5" />
        </span>
        <div className="space-y-3">
          <div className="space-y-1">
            <h2 className="font-display-sn text-lg font-bold" id="consent-inactive-title">
              {state === "REVOKED" ? "Consent has been withdrawn" : "Consent is no longer active"}
            </h2>
            <p className="text-sm text-muted-foreground">
              You can review the notice and choose again for this session.
            </p>
          </div>
          <button
            className={cn("button button--secondary", PLATE_SECONDARY_BUTTON)}
            onClick={() => setState("NOT_GRANTED")}
            type="button"
          >
            Review consent
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="consent-stack grid gap-4">
      <section
        aria-labelledby="consent-notice-title"
        className="panel notice-panel space-y-3 rounded-3xl bg-card p-6 shadow-xs ring-1 ring-border/70"
      >
        <p className="font-mono text-[11px] font-medium tracking-[0.12em] text-emerald-700 uppercase dark:text-emerald-400">
          Project notice &middot; privacy-v1
        </p>
        <h2 className="font-display-sn text-xl font-bold tracking-tight" id="consent-notice-title">
          Use of this temporary session
        </h2>
        <p className="text-[15px] leading-relaxed text-muted-foreground">
          This temporary pseudonymous session requests consent for general product use and future
          clinical-intake processing. No name is required.
        </p>
        <p className="text-[15px] font-semibold text-foreground">
          <strong>SwasthyaSetu is not an emergency service.</strong>
        </p>
        <p className="text-[15px] leading-relaxed text-muted-foreground">
          This consent does not include referral sharing, research use, ABDM exchange, caregiver
          access, or separate external-AI processing.
        </p>
        <p className="governance-note border-t border-border pt-3 text-xs text-muted-foreground">
          A final jurisdiction-specific privacy notice remains subject to governance approval.
        </p>
      </section>
      <label className="agreement-control">
        <input
          checked={agreed}
          onChange={(event) => setAgreed(event.target.checked)}
          type="checkbox"
        />
        <span>I understand and agree to this use for this session.</span>
      </label>
      <button
        className={cn("button button--primary", PLATE_PRIMARY_BUTTON, "w-fit")}
        disabled={!agreed || pending}
        onClick={() => void grant()}
        type="button"
      >
        {pending ? "Recording consent…" : "Agree and continue"}
      </button>
    </div>
  );
}
