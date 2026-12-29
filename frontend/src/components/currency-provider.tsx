"use client";

import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronDown } from "lucide-react";
import { api, ApiError, getMe } from "@/lib/api";

type Currency = "LKR" | "USD" | "EUR" | "GBP" | "INR" | "AUD" | "CAD" | "JPY" | "SGD" | "AED" | "NZD" | "CHF" | "CNY" | "MYR" | "THB" | "PHP" | "IDR" | "KRW" | "HKD" | "BDT" | "PKR" | "QAR" | "SAR";
type Rates = { base: "LKR"; date: string | null; rates: Partial<Record<Currency, number>>; source: string; stale?: boolean };
type CurrencyContextValue = {
  currency: Currency;
  formatCurrency: (amountLkr: number, maximumFractionDigits?: number) => string;
  fromLkr: (amountLkr: number) => number;
  toLkr: (displayAmount: number) => number;
  setCurrency: (next: Currency) => Promise<boolean>;
  canChange: boolean;
  rateDate: string | null;
  supported: Currency[];
  loading: boolean;
  error: string;
};

const CURRENCY_OPTIONS: { code: Currency; name: string }[] = [
  { code: "LKR", name: "Sri Lankan Rupee" }, { code: "USD", name: "US Dollar" }, { code: "EUR", name: "Euro" },
  { code: "GBP", name: "British Pound" }, { code: "INR", name: "Indian Rupee" }, { code: "AUD", name: "Australian Dollar" },
  { code: "CAD", name: "Canadian Dollar" }, { code: "JPY", name: "Japanese Yen" }, { code: "SGD", name: "Singapore Dollar" },
  { code: "AED", name: "UAE Dirham" }, { code: "NZD", name: "New Zealand Dollar" }, { code: "CHF", name: "Swiss Franc" },
  { code: "CNY", name: "Chinese Yuan" }, { code: "MYR", name: "Malaysian Ringgit" }, { code: "THB", name: "Thai Baht" },
  { code: "PHP", name: "Philippine Peso" }, { code: "IDR", name: "Indonesian Rupiah" }, { code: "KRW", name: "South Korean Won" },
  { code: "HKD", name: "Hong Kong Dollar" }, { code: "BDT", name: "Bangladeshi Taka" }, { code: "PKR", name: "Pakistani Rupee" },
  { code: "QAR", name: "Qatari Riyal" }, { code: "SAR", name: "Saudi Riyal" },
];
const localeFor: Partial<Record<Currency, string>> = { LKR: "en-LK", USD: "en-US", EUR: "en-IE", GBP: "en-GB", INR: "en-IN", AUD: "en-AU", CAD: "en-CA", JPY: "ja-JP", SGD: "en-SG", AED: "en-AE", NZD: "en-NZ", CHF: "de-CH", CNY: "zh-CN", MYR: "ms-MY", THB: "th-TH", PHP: "en-PH", IDR: "id-ID", KRW: "ko-KR", HKD: "zh-HK", BDT: "bn-BD", PKR: "ur-PK", QAR: "ar-QA", SAR: "ar-SA" };

const CurrencyContext = createContext<CurrencyContextValue | null>(null);

export function CurrencyProvider({ children }: PropsWithChildren) {
  const pathname = usePathname();
  const [role, setRole] = useState("");
  const [currency, setCurrencyState] = useState<Currency>("LKR");
  const [rates, setRates] = useState<Rates>({ base: "LKR", date: null, rates: { LKR: 1 }, source: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const canChange = role === "owner";

  useEffect(() => {
    let active = true;
    getMe()
      .then((user) => { setRole(user.role); return Promise.all([api<{ currency: Currency }>("/api/workspace"), api<Rates>("/api/currency/rates")]); })
      .then(([workspace, latest]) => {
        if (!active) return;
        setRates(latest);
        setCurrencyState(latest.rates[workspace.currency] ? workspace.currency : "LKR");
      })
      .catch((err) => { if (active && !(err instanceof ApiError && err.status === 401)) setError(err instanceof Error ? err.message : "Could not load exchange rates."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [pathname]);

  useEffect(() => {
    if (loading || !role) return;
    const interval = window.setInterval(() => {
      void api<{ currency: Currency }>("/api/workspace")
        .then((workspace) => { if (rates.rates[workspace.currency]) setCurrencyState(workspace.currency); })
        .catch(() => undefined);
    }, 30000);
    return () => window.clearInterval(interval);
  }, [loading, rates.rates, role]);

  useEffect(() => {
    if (loading || !role) return;
    const interval = window.setInterval(() => {
      void api<Rates>("/api/currency/rates").then(setRates).catch(() => undefined);
    }, 30 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [loading, role]);

  const setCurrency = useCallback(async (next: Currency) => {
    if (!canChange || !rates.rates[next]) return false;
    setError("");
    try {
      await api<{ currency: Currency }>("/api/workspace/currency", { method: "PATCH", body: JSON.stringify({ currency: next }) });
      setCurrencyState(next);
      return true;
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save the workspace currency."); return false; }
  }, [canChange, rates.rates]);

  const value = useMemo<CurrencyContextValue>(() => {
    const rate = rates.rates[currency] ?? 1;
    return {
      currency,
      formatCurrency: (amountLkr, maximumFractionDigits = 2) => new Intl.NumberFormat(localeFor[currency] ?? "en", { style: "currency", currency, maximumFractionDigits }).format((Number(amountLkr) || 0) * rate),
      fromLkr: (amountLkr) => (Number(amountLkr) || 0) * rate,
      toLkr: (displayAmount) => (Number(displayAmount) || 0) / rate,
      setCurrency, canChange, rateDate: rates.date, supported: Object.keys(rates.rates) as Currency[], loading, error,
    };
  }, [canChange, currency, error, loading, rates.date, rates.rates, setCurrency]);

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency() {
  const value = useContext(CurrencyContext);
  if (!value) throw new Error("useCurrency must be used within CurrencyProvider.");
  return value;
}

export function CurrencySelector() {
  const { currency, setCurrency, canChange, rateDate, supported, loading, error } = useCurrency();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const options = CURRENCY_OPTIONS.filter(({ code }) => supported.includes(code));

  useEffect(() => {
    if (!open) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) setOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  if (!canChange) return <span className="rounded-lg border border-[var(--line)] px-2.5 py-2 text-xs font-semibold text-[var(--muted)]" title={rateDate ? `Reference rates dated ${rateDate}` : "Workspace display currency"}>{currency}</span>;
  return <div ref={containerRef} className="relative">
    <button type="button" aria-label="Workspace display currency" aria-haspopup="listbox" aria-expanded={open} title={error || (rateDate ? `Reference rates dated ${rateDate}` : "Workspace display currency")} disabled={loading || saving} onClick={() => setOpen((current) => !current)} className="inline-flex h-9 min-w-[76px] items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 text-xs font-semibold text-[var(--navy)] shadow-sm transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--teal)] disabled:cursor-wait disabled:opacity-60">
      <span>{currency}</span><ChevronDown size={14} className={`text-[var(--muted)] transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
    </button>
    <AnimatePresence>
      {open && <motion.div role="listbox" aria-label="Choose display currency" initial={{ opacity: 0, y: -5, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4, scale: 0.98 }} transition={{ duration: 0.16, ease: "easeOut" }} className="absolute right-0 z-[70] mt-2 max-h-[min(60vh,360px)] w-56 origin-top-right overflow-y-auto rounded-xl border border-[var(--line)] bg-[var(--surface)] p-1.5 shadow-xl shadow-slate-950/15">
        {options.map(({ code, name }) => <button key={code} type="button" role="option" aria-selected={code === currency} onClick={async () => { if (code === currency) { setOpen(false); return; } setSaving(true); const saved = await setCurrency(code); setSaving(false); if (saved) setOpen(false); }} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors duration-150 ${code === currency ? "bg-teal-50 text-[var(--teal)]" : "text-[var(--navy)] hover:bg-slate-50"}`}>
          <span className="w-10 shrink-0 text-xs font-bold">{code}</span><span className="min-w-0 flex-1 truncate text-xs">{name}</span>{code === currency && <Check size={14} className="shrink-0" />}
        </button>)}
      </motion.div>}
    </AnimatePresence>
  </div>;
}
