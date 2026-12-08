"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useSyncExternalStore,
  type ReactNode,
} from "react";

export type Appearance = "light" | "dark" | "system";

interface AppearanceContextValue {
  appearance: Appearance;
  setAppearance: (mode: Appearance) => void;
}

const AppearanceContext = createContext<AppearanceContextValue>({
  appearance: "light",
  setAppearance: () => undefined,
});

const appearanceListeners = new Set<() => void>();
let inMemoryAppearance: Appearance = "light";

function subscribeAppearance(callback: () => void): () => void {
  appearanceListeners.add(callback);
  return () => {
    appearanceListeners.delete(callback);
  };
}

function readAppearance(): Appearance {
  return inMemoryAppearance;
}

function prefersDark(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function applyAppearance(mode: Appearance, suppressTransitions = false) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (suppressTransitions) {
    root.classList.add("theme-switching");
  }
  const isDark = mode === "dark" || (mode === "system" && prefersDark());
  root.classList.toggle("dark", isDark);
  root.style.colorScheme = isDark ? "dark" : "light";
  if (suppressTransitions) {
    // Force one synchronous style recalc so all theme tokens swap in the same paint frame.
    void root.offsetHeight;
    window.requestAnimationFrame(() => {
      root.classList.remove("theme-switching");
    });
  }
}

export function AppearanceProvider({ children }: Readonly<{ children: ReactNode }>) {
  const appearance = useSyncExternalStore<Appearance>(
    subscribeAppearance,
    readAppearance,
    () => "light",
  );

  const setAppearance = useCallback((mode: Appearance) => {
    inMemoryAppearance = mode;
    applyAppearance(mode, true);
    appearanceListeners.forEach((listener) => listener());
  }, []);

  useEffect(() => {
    applyAppearance(appearance, false);
    if (appearance !== "system" || typeof window === "undefined" || !window.matchMedia) {
      return;
    }
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => applyAppearance("system", true);
    query.addEventListener("change", listener);
    return () => query.removeEventListener("change", listener);
  }, [appearance]);

  return (
    <AppearanceContext.Provider value={{ appearance, setAppearance }}>
      {children}
    </AppearanceContext.Provider>
  );
}

export function useAppearance() {
  return useContext(AppearanceContext);
}
