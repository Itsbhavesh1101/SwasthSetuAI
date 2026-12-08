"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import type { AccountState } from "../lib/account/contracts";
import { intakeRequest } from "../lib/intake/client";
import { ConsentState, onboardingRequest } from "../lib/onboarding/client";
import { cn } from "../lib/ui/utils";
import { usePatientWorkspace } from "./patient-workspace-provider";
import { LoadingState, Panel, PLATE_PRIMARY_BUTTON } from "./ui-primitives";

type State = "LOADING" | "ANONYMOUS" | "CONSENT_REQUIRED" | "READY" | "UNAVAILABLE";

export function AccountIntakeReadiness() {
  const router = useRouter();
  const workspace = usePatientWorkspace();
  const cachedConsent = workspace?.getCached<ConsentState>("onboarding:consent");
  const [state, setState] = useState<State>(() => {
    if (workspace?.account?.state === "ANONYMOUS") return "ANONYMOUS";
    if (workspace?.account?.state === "AUTHENTICATED" && cachedConsent) {
      return cachedConsent.state === "GRANTED" ? "READY" : "CONSENT_REQUIRED";
    }
    return "LOADING";
  });
  const [busy, setBusy] = useState(false);

  const fetchReadiness = useCallback(async (): Promise<State> => {
    try {
      let resolvedAccount = workspace?.account;
      if (!workspace) {
        const accountResponse = await fetch("/api/account/me", { cache: "no-store" });
        resolvedAccount = (await accountResponse.json()) as AccountState;
      } else if (!resolvedAccount) {
        return "LOADING";
      }
      if (resolvedAccount.state !== "AUTHENTICATED") {
        return "ANONYMOUS";
      }
      const consent = await onboardingRequest<ConsentState>("/api/onboarding/consent");
      if (!consent.ok || !consent.value) return "UNAVAILABLE";
      workspace?.setCached("onboarding:consent", consent.value);
      return consent.value.state === "GRANTED" ? "READY" : "CONSENT_REQUIRED";
    } catch {
      return "UNAVAILABLE";
    }
  }, [workspace]);

  useEffect(() => {
    let active = true;
    void fetchReadiness().then((next) => {
      if (active) setState(next);
    });
    return () => {
      active = false;
    };
  }, [fetchReadiness]);

  if (state === "LOADING") return <LoadingState label="Checking your intake readiness." />;
  if (state === "ANONYMOUS")
    return (
      <Panel>
        <h2>Sign in to start your health journey</h2>
        <Link
          className={cn("action-link action-link--primary", PLATE_PRIMARY_BUTTON, "w-fit")}
          href="/login"
        >
          Sign in <span aria-hidden="true">→</span>
        </Link>
      </Panel>
    );
  if (state === "CONSENT_REQUIRED")
    return (
      <Panel>
        <h2>Review intake permission</h2>
        <p>
          Allow this private account session to save the answers you choose to provide as a
          structured intake draft. This does not confirm a diagnosis.
        </p>
        <div>
          <button
            className={cn("button button--primary", PLATE_PRIMARY_BUTTON)}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const response = await onboardingRequest<ConsentState>("/api/onboarding/consent", {
                method: "POST",
              });
              setBusy(false);
              if (response.ok && response.value) {
                workspace?.setCached("onboarding:consent", response.value);
              }
              setState(
                response.ok && response.value?.state === "GRANTED" ? "READY" : "UNAVAILABLE",
              );
            }}
            type="button"
          >
            {busy ? "Saving…" : "Allow structured intake"}
          </button>
        </div>
      </Panel>
    );
  if (state === "UNAVAILABLE")
    return (
      <Panel>
        <h2>Intake is temporarily unavailable</h2>
        <div>
          <button
            className={cn("button button--primary", PLATE_PRIMARY_BUTTON)}
            onClick={() => void fetchReadiness().then(setState)}
            type="button"
          >
            Try again
          </button>
        </div>
      </Panel>
    );
  return (
    <Panel>
      <h2>Your account is ready</h2>
      <p>Start or resume your structured, patient-provided intake draft.</p>
      <div>
        <button
          className={cn("button button--primary", PLATE_PRIMARY_BUTTON)}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const result = await intakeRequest("/api/intake/start", { method: "POST" });
            if (result.ok) return router.push(`/intake/${result.value.intake_id}`);
            setBusy(false);
            if (
              ["AUTHENTICATION_REQUIRED", "SESSION_EXPIRED", "SESSION_UNAVAILABLE"].includes(
                result.error.code,
              )
            )
              return router.push("/login");
            setState("UNAVAILABLE");
          }}
          type="button"
        >
          {busy ? "Starting intake…" : "Start or resume intake"}
        </button>
      </div>
    </Panel>
  );
}
