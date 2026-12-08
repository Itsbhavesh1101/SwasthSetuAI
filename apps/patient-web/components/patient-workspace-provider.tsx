"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import type { AccountState } from "../lib/account/contracts";
import type { DocumentState } from "../lib/documents/contracts";
import type { FitnessDayOverview } from "../lib/fitness/contracts";
import type { GuidanceState } from "../lib/guidance/contracts";
import type { HistoryState } from "../lib/history/contracts";
import type { PatientProfileState } from "../lib/patient/contracts";
import type {
  AyurvedicUpcharListResponse,
  BootstrapPayload,
  SymptomSummary,
} from "../lib/symptom-checker/contracts";
import type { TimelineState } from "../lib/timeline/contracts";
import { ONBOARDING_TOUR_STEPS, type OnboardingTourStep } from "./onboarding-tour-steps";

class WorkspaceCacheStore {
  private readonly map = new Map<string, unknown>();

  get<T>(key: string): T | undefined {
    return this.map.get(key) as T | undefined;
  }

  set<T>(key: string, value: T): void {
    this.map.set(key, value);
  }

  has(key: string): boolean {
    return this.map.has(key);
  }

  invalidate(...prefixes: string[]): void {
    if (prefixes.length === 0) return;
    for (const key of Array.from(this.map.keys())) {
      if (prefixes.some((prefix) => key.startsWith(prefix))) {
        this.map.delete(key);
      }
    }
  }

  clear(): void {
    this.map.clear();
  }
}

export type PatientWorkspaceContextValue = {
  account: AccountState | undefined;
  refreshAccount: () => Promise<AccountState | undefined>;
  clearWorkspace: () => void;
  getCached: <T>(key: string) => T | undefined;
  setCached: <T>(key: string, value: T) => void;
  invalidateCached: (...prefixes: string[]) => void;
  tourVisible: boolean;
  tourStepIndex: number;
  activeTourStep: OnboardingTourStep | null;
  activeTourHref: string | null;
  startTour: (stepIndex?: number) => void;
  goToTourStep: (stepIndex: number) => void;
  closeTour: (markComplete?: boolean) => void;
};

const PatientWorkspaceContext = createContext<PatientWorkspaceContextValue | null>(null);

const AUTH_ROUTES = new Set(["/", "/login", "/register"]);

async function safeFetchJson<T>(url: string): Promise<T | null> {
  if (typeof fetch !== "function") return null;
  try {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export function PatientWorkspaceProvider({
  children,
  pathname,
}: Readonly<{ children: ReactNode; pathname: string }>) {
  const router = useRouter();
  const [store] = useState(() => new WorkspaceCacheStore());
  const [account, setAccount] = useState<AccountState | undefined>(undefined);
  const [tourState, setTourState] = useState<{
    open: boolean;
    stepIndex: number;
    manual: boolean;
  }>({ open: false, stepIndex: 0, manual: false });
  const warmedRef = useRef(false);
  const prevPathnameRef = useRef(pathname);
  const tourCheckedPatientRef = useRef<string | null>(null);

  const getCached = useCallback(<T,>(key: string): T | undefined => store.get<T>(key), [store]);

  const setCached = useCallback(
    <T,>(key: string, value: T): void => {
      store.set(key, value);
    },
    [store],
  );

  const invalidateCached = useCallback(
    (...prefixes: string[]): void => {
      store.invalidate(...prefixes);
    },
    [store],
  );

  const clearWorkspace = useCallback(() => {
    store.clear();
    warmedRef.current = false;
    tourCheckedPatientRef.current = null;
    setTourState({ open: false, stepIndex: 0, manual: false });
    setAccount({ state: "ANONYMOUS" });
  }, [store]);

  const goToTourStep = useCallback(
    (stepIndex: number) => {
      const clamped = Math.max(0, Math.min(stepIndex, ONBOARDING_TOUR_STEPS.length - 1));
      const target = ONBOARDING_TOUR_STEPS[clamped];
      setTourState({ open: true, stepIndex: clamped, manual: true });
      if (target && pathname !== target.href) {
        router.push(target.href);
      }
    },
    [pathname, router],
  );

  const startTour = useCallback(
    (stepIndex = 0) => {
      goToTourStep(stepIndex);
    },
    [goToTourStep],
  );

  const closeTour = useCallback(
    (markComplete = true) => {
      setTourState({ open: false, stepIndex: 0, manual: false });
      if (account?.state === "AUTHENTICATED" && account.patientId) {
        tourCheckedPatientRef.current = account.patientId;
      }
      if (markComplete && typeof fetch === "function") {
        void fetch("/api/account/tour", { method: "POST" }).catch(() => undefined);
      }
    },
    [account],
  );

  const refreshAccount = useCallback(async (): Promise<AccountState | undefined> => {
    if (typeof fetch !== "function") return undefined;
    try {
      const response = await fetch("/api/account/me", { cache: "no-store" });
      const data = (await response.json()) as AccountState;
      setAccount(data);
      if (data.state !== "AUTHENTICATED") {
        store.clear();
        warmedRef.current = false;
      }
      return data;
    } catch {
      const fallback: AccountState = { state: "ANONYMOUS" };
      setAccount(fallback);
      return fallback;
    }
  }, [store]);

  // Single initial account check inside PatientShell + re-check when navigating out of auth pages.
  useEffect(() => {
    const prevPath = prevPathnameRef.current;
    prevPathnameRef.current = pathname;
    if (AUTH_ROUTES.has(pathname)) {
      return;
    }
    const enteringWorkspaceFromAuth = AUTH_ROUTES.has(prevPath) && !AUTH_ROUTES.has(pathname);
    const awaitingProfileCompletion =
      account?.state === "AUTHENTICATED" &&
      !account.profileComplete &&
      prevPath === "/profile" &&
      pathname !== "/profile";
    if (account === undefined || enteringWorkspaceFromAuth || awaitingProfileCompletion) {
      if (enteringWorkspaceFromAuth) {
        store.clear();
        warmedRef.current = false;
      }
      void refreshAccount();
    }
  }, [account, pathname, refreshAccount, store]);

  // Warm frequently switched workspace tabs gently once authenticated so first tab switches never flash.
  useEffect(() => {
    if (account?.state !== "AUTHENTICATED" || warmedRef.current || AUTH_ROUTES.has(pathname)) {
      return;
    }
    const timer = window.setTimeout(() => {
      if (warmedRef.current) return;
      warmedRef.current = true;
      void Promise.allSettled([
        !store.has("history")
          ? safeFetchJson<HistoryState>("/api/patient/history").then((data) => {
              if (data?.state === "AUTHENTICATED") store.set("history", data.items);
            })
          : Promise.resolve(),
        !store.has("documents")
          ? safeFetchJson<DocumentState>("/api/patient/documents").then((data) => {
              if (data?.state === "AUTHENTICATED") store.set("documents", data.items);
            })
          : Promise.resolve(),
        !store.has("profile")
          ? safeFetchJson<PatientProfileState>("/api/patient/profile").then((data) => {
              if (data?.state === "AUTHENTICATED") store.set("profile", data.profile);
            })
          : Promise.resolve(),
        !store.has("timeline")
          ? safeFetchJson<TimelineState>("/api/patient/timeline").then((data) => {
              if (data?.state === "AUTHENTICATED") {
                store.set("timeline", { items: data.items, nextCursor: data.nextCursor });
              }
            })
          : Promise.resolve(),
        !store.has("fitness:overview:today")
          ? safeFetchJson<FitnessDayOverview>("/api/patient/fitness/overview").then((data) => {
              if (data && typeof data.local_date === "string") {
                store.set("fitness:overview:today", data);
              }
            })
          : Promise.resolve(),
        !store.has("guidance:consent")
          ? safeFetchJson<GuidanceState>("/api/guidance/consent").then((data) => {
              if (data) store.set("guidance:consent", data);
            })
          : Promise.resolve(),
        !store.has("ayurvedic:overview")
          ? safeFetchJson<AyurvedicUpcharListResponse>(
              "/api/patient/symptom-checker/ayurvedic-upchar?limit=1&offset=0",
            ).then((data) => {
              if (data) {
                store.set("ayurvedic:overview", {
                  clinical_context: data.clinical_context,
                  total_count: data.total_count ?? null,
                });
              }
            })
          : Promise.resolve(),
        !store.has("ayurvedic:list:default")
          ? safeFetchJson<AyurvedicUpcharListResponse>(
              "/api/patient/symptom-checker/ayurvedic-upchar?limit=24&offset=0",
            ).then((data) => {
              if (data) store.set("ayurvedic:list:default", data);
            })
          : Promise.resolve(),
        !store.has("symptom:bootstrap")
          ? safeFetchJson<BootstrapPayload>("/api/patient/symptom-checker/bootstrap").then(
              (data) => {
                if (data) store.set("symptom:bootstrap", data);
              },
            )
          : Promise.resolve(),
        !store.has("symptom:part:Head")
          ? safeFetchJson<SymptomSummary[]>(
              "/api/patient/symptom-checker/symptoms?part=Head&limit=120",
            ).then((data) => {
              if (Array.isArray(data)) store.set("symptom:part:Head", data);
            })
          : Promise.resolve(),
      ]);
    }, 60);

    return () => window.clearTimeout(timer);
  }, [account?.state, pathname, store]);

  // Auto-open the guided website tour on first login once profile setup is complete at /dashboard.
  useEffect(() => {
    if (
      account?.state !== "AUTHENTICATED" ||
      !account.profileComplete ||
      !account.patientId ||
      pathname !== "/dashboard" ||
      tourCheckedPatientRef.current === account.patientId ||
      typeof fetch !== "function"
    ) {
      return;
    }
    let cancelled = false;
    const targetPatientId = account.patientId;
    tourCheckedPatientRef.current = targetPatientId;
    void fetch("/api/account/tour", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as { seen?: unknown; authenticated?: unknown };
      })
      .then((data) => {
        if (!cancelled && data?.authenticated === true && data.seen === false) {
          setTourState({ open: true, stepIndex: 0, manual: false });
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [account, pathname]);

  const tourVisible =
    !AUTH_ROUTES.has(pathname) &&
    account?.state === "AUTHENTICATED" &&
    tourState.open &&
    (tourState.manual || tourState.stepIndex > 0 || pathname === "/dashboard");
  const activeTourStep = tourVisible ? (ONBOARDING_TOUR_STEPS[tourState.stepIndex] ?? null) : null;
  const activeTourHref = activeTourStep?.href ?? null;

  const value = useMemo<PatientWorkspaceContextValue>(
    () => ({
      account,
      refreshAccount,
      clearWorkspace,
      getCached,
      setCached,
      invalidateCached,
      tourVisible,
      tourStepIndex: tourState.stepIndex,
      activeTourStep,
      activeTourHref,
      startTour,
      goToTourStep,
      closeTour,
    }),
    [
      account,
      refreshAccount,
      clearWorkspace,
      getCached,
      setCached,
      invalidateCached,
      tourVisible,
      tourState.stepIndex,
      activeTourStep,
      activeTourHref,
      startTour,
      goToTourStep,
      closeTour,
    ],
  );

  return (
    <PatientWorkspaceContext.Provider value={value}>{children}</PatientWorkspaceContext.Provider>
  );
}

export function usePatientWorkspace(): PatientWorkspaceContextValue | null {
  return useContext(PatientWorkspaceContext);
}
