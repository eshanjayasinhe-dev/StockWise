"use client";

import { createContext, PropsWithChildren, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

type Theme = "light" | "dark";
const ThemeContext = createContext<{ theme: Theme; toggleTheme: () => void }>({ theme: "light", toggleTheme: () => undefined });

function subscribeTheme(callback: () => void) {
  window.addEventListener("stockwise-theme-change", callback);
  return () => window.removeEventListener("stockwise-theme-change", callback);
}

function readTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

export function ThemeProvider({ children }: PropsWithChildren) {
  const theme = useSyncExternalStore(subscribeTheme, readTheme, (): Theme => "light");
  useEffect(() => {
    const saved = window.localStorage.getItem("stockwise-theme");
    const initial: Theme = saved === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = initial;
    window.dispatchEvent(new Event("stockwise-theme-change"));
  }, []);
  const value = useMemo(() => ({
    theme,
    toggleTheme: () => {
      const next: Theme = theme === "light" ? "dark" : "light";
      document.documentElement.dataset.theme = next;
      window.localStorage.setItem("stockwise-theme", next);
      window.dispatchEvent(new Event("stockwise-theme-change"));
    },
  }), [theme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, toggleTheme } = useContext(ThemeContext);
  const dark = theme === "dark";
  return <button type="button" onClick={toggleTheme} aria-label={`Switch to ${dark ? "light" : "dark"} mode`} title={`Switch to ${dark ? "light" : "dark"} mode`} className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] font-medium text-[var(--ink)] transition hover:border-[var(--teal)] ${compact ? "size-9 text-lg" : "h-9 px-3 text-xs"}`}>
    {dark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}{!compact && <span>{dark ? "Dark" : "Light"}</span>}
  </button>;
}
