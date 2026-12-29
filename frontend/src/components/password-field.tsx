"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { passwordRequirements } from "@/lib/password";

type PasswordFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  required?: boolean;
  placeholder?: string;
  compact?: boolean;
};

export function PasswordField({ label, value, onChange, autoComplete, required = false, placeholder, compact = false }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const inputId = `password-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return <label htmlFor={inputId} className={`block font-semibold text-slate-600 ${compact ? "text-xs" : "text-sm text-slate-700"}`}>
    {label}
    <span className="relative mt-1.5 block">
      <input id={inputId} required={required} minLength={autoComplete === "current-password" ? undefined : 10} maxLength={128} type={visible ? "text" : "password"} autoComplete={autoComplete} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className={`w-full rounded-lg border border-[var(--line)] pr-11 text-sm font-normal outline-none focus:border-[var(--teal)] focus:ring-4 focus:ring-teal-50 ${compact ? "h-10 px-3" : "h-11 rounded-xl px-3.5"}`} />
      <button type="button" onClick={() => setVisible((current) => !current)} aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`} aria-pressed={visible} className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-r-lg text-slate-400 hover:text-[var(--teal)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--teal)]">
        {visible ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </span>
  </label>;
}

export function PasswordRules({ value }: { value: string }) {
  if (!value) return <p className="mt-2 text-xs text-[var(--muted)]">Use at least 10 characters with uppercase and lowercase letters, a number, and a symbol.</p>;
  return <ul aria-label="Password requirements" className="mt-2 grid gap-x-3 gap-y-1 sm:grid-cols-2">
    {passwordRequirements.map((requirement) => {
      const passed = requirement.check(value);
      return <li key={requirement.id} className={`flex items-center gap-1.5 text-[11px] ${passed ? "text-emerald-700" : "text-slate-500"}`}><span aria-hidden="true" className={`grid size-3.5 place-items-center rounded-full text-[9px] font-bold ${passed ? "bg-emerald-100" : "bg-slate-100"}`}>{passed ? "✓" : "·"}</span>{requirement.label}</li>;
    })}
  </ul>;
}

