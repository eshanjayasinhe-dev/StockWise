"use client";

import { FormEvent, useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { api, getMe, User } from "@/lib/api";
import { KeyRound, Save, UserRound } from "lucide-react";
import { PasswordField, PasswordRules } from "@/components/password-field";
import { isStrongPassword } from "@/lib/password";

export default function AccountPage() {
  const [user, setUser] = useState<User | null>(null);
  const [name, setName] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { const timer = window.setTimeout(() => { void getMe().then((result) => { setUser(result); setName(result.name); }).catch((err) => setError(err instanceof Error ? err.message : "Could not load account.")); }, 0); return () => window.clearTimeout(timer); }, []);
  async function save(event: FormEvent) {
    event.preventDefault(); setError(""); setMessage("");
    if (newPassword && !isStrongPassword(newPassword)) { setError("Choose a new password that meets all the requirements below."); return; }
    if (newPassword && newPassword !== confirmPassword) { setError("New password and confirmation do not match."); return; }
    setBusy(true);
    try {
      const patch: { name?: string; current_password?: string; new_password?: string } = { name };
      if (newPassword) { patch.current_password = currentPassword; patch.new_password = newPassword; }
      const updated = await api<User>("/api/auth/me", { method: "PATCH", body: JSON.stringify(patch) });
      setUser(updated); setName(updated.name); setCurrentPassword(""); setNewPassword(""); setConfirmPassword(""); setMessage("Account details saved.");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save account details."); }
    finally { setBusy(false); }
  }
  return <AppShell title="My account" description="Update your name and password">
    <div className="mx-auto max-w-2xl space-y-5">{user && <div className="flex items-center gap-4 rounded-2xl bg-[var(--brand)] p-5 text-white"><span className="grid size-14 place-items-center rounded-full bg-white/15 text-xl font-semibold">{user.name.slice(0, 1).toUpperCase()}</span><div className="min-w-0"><p className="truncate text-lg font-semibold">{user.name}</p><p className="truncate text-sm text-blue-100/70">{user.email}</p></div><span className="ml-auto rounded-full bg-white/15 px-3 py-1 text-xs capitalize">{user.role}</span></div>}<section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6"><div className="flex items-center gap-3"><span className="rounded-xl bg-teal-50 p-2.5 text-[var(--teal)]"><UserRound size={18} /></span><div><h2 className="text-sm font-semibold text-[var(--navy)]">Profile information</h2><p className="mt-1 text-xs text-[var(--muted)]">Your account role is managed by the workspace owner.</p></div></div><form onSubmit={save} className="mt-5 space-y-4"><label className="block text-xs font-semibold text-slate-600">Full name<input required minLength={2} maxLength={100} value={name} onChange={(e) => setName(e.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-normal" /></label><label className="block text-xs font-semibold text-slate-600">Email address<input readOnly value={user?.email ?? ""} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] bg-slate-50 px-3 text-sm font-normal text-slate-500" /></label><label className="block text-xs font-semibold text-slate-600">Role<input readOnly value={user?.role ?? ""} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] bg-slate-50 px-3 text-sm font-normal capitalize text-slate-500" /></label>
      <div className="border-t border-[var(--line)] pt-5"><div className="mb-4 flex items-center gap-2 text-sm font-semibold text-[var(--navy)]"><KeyRound size={16} />Change password</div><div className="grid gap-4 sm:grid-cols-3"><PasswordField compact label="Current password" autoComplete="current-password" value={currentPassword} onChange={setCurrentPassword} /><div><PasswordField compact label="New password" autoComplete="new-password" value={newPassword} onChange={setNewPassword} /><PasswordRules value={newPassword} /></div><PasswordField compact label="Confirm password" autoComplete="new-password" value={confirmPassword} onChange={setConfirmPassword} /></div></div>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}{message && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-xs text-emerald-800">{message}</p>}<div className="flex justify-end"><button disabled={busy} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--teal)] px-4 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"><Save size={15} />{busy ? "Saving…" : "Save changes"}</button></div></form></section></div>
  </AppShell>;
}

