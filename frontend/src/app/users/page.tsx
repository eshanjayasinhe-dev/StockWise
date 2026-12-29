"use client";

import { FormEvent, useEffect, useState } from "react";
import { confirmAction } from "@/lib/confirm";
import { AppShell } from "@/components/app-shell";
import { api, getMe, User } from "@/lib/api";
import { CircleUserRound, Plus, UserCog, UserX, X } from "lucide-react";
import { PasswordField, PasswordRules } from "@/components/password-field";
import { isStrongPassword } from "@/lib/password";

type ManagedUser = User & { active: boolean };

export default function UsersPage() {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [actor, setActor] = useState<User | null>(null);
  const [modal, setModal] = useState(false);
  const [name, setName] = useState(""); const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [role, setRole] = useState("employee");
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  async function refresh() { try { setUsers(await api<ManagedUser[]>("/api/users")); setError(""); } catch (err) { setError(err instanceof Error ? err.message : "Could not load accounts."); } }
  useEffect(() => { const timer = window.setTimeout(() => { void getMe().then(setActor).catch(() => undefined); void refresh(); }, 0); return () => window.clearTimeout(timer); }, []);
  async function create(event: FormEvent) {
    event.preventDefault(); setError("");
    if (!isStrongPassword(password)) { setError("Choose a temporary password that meets all the requirements below."); return; }
    setBusy(true);
    try { await api<ManagedUser>("/api/users", { method: "POST", body: JSON.stringify({ name, email, password, role }) }); setModal(false); setName(""); setEmail(""); setPassword(""); await refresh(); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not create account."); }
    finally { setBusy(false); }
  }
  async function patch(user: ManagedUser, changes: Partial<ManagedUser>) {
    setError("");
    try { await api<ManagedUser>(`/api/users/${user.id}`, { method: "PATCH", body: JSON.stringify(changes) }); await refresh(); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not update account."); }
  }
  const canManage = actor?.role === "owner" || actor?.role === "manager";

  return <AppShell title="User accounts" description="Manage access to the business workspace">
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-[var(--muted)]">Owner and manager accounts have protected permissions.</p>{canManage && <button onClick={() => { setError(""); setModal(true); }} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--teal)] px-4 text-sm font-semibold text-white hover:bg-teal-800"><Plus size={16} /> Add user</button>}</div>
    {error && !modal && <p role="alert" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{error}</p>}
    <section className="overflow-hidden rounded-2xl border border-[var(--line)] bg-white"><div className="flex items-center gap-3 border-b border-[var(--line)] px-5 py-4"><span className="rounded-xl bg-teal-50 p-2.5 text-[var(--teal)]"><UserCog size={18} /></span><div><h2 className="text-sm font-semibold text-[var(--navy)]">Team accounts</h2><p className="mt-1 text-xs text-[var(--muted)]">{users.length} non-owner accounts</p></div></div>{users.length ? <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm"><thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3 font-semibold">User</th><th className="px-5 py-3 font-semibold">Role</th><th className="px-5 py-3 font-semibold">Status</th><th className="px-5 py-3 text-right font-semibold">Actions</th></tr></thead><tbody className="divide-y divide-[var(--line)]">{users.map((item) => { const managerCanEdit = actor?.role === "owner" || (actor?.role === "manager" && item.role === "employee"); return <tr key={item.id}><td className="px-5 py-3.5"><div className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-full bg-slate-100 text-xs font-bold text-[var(--navy)]">{item.name.slice(0, 1).toUpperCase()}</span><div><p className="font-semibold text-slate-700">{item.name}</p><p className="mt-0.5 text-xs text-[var(--muted)]">{item.email}</p></div></div></td><td className="px-5 py-3.5">{actor?.role === "owner" && managerCanEdit ? <select value={item.role} onChange={(e) => void patch(item, { role: e.target.value as ManagedUser["role"] })} className="rounded-lg border border-[var(--line)] bg-white px-2.5 py-1.5 text-xs capitalize"><option value="employee">Employee</option><option value="manager">Manager</option></select> : <span className="text-xs capitalize text-slate-600">{item.role}</span>}</td><td className="px-5 py-3.5"><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${item.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{item.active ? "Active" : "Inactive"}</span></td><td className="px-5 py-3.5 text-right">{managerCanEdit && <button onClick={async () => { if (!item.active || (await confirmAction(`Deactivate ${item.name}? They will lose access.`, "Deactivate"))) void patch(item, { active: !item.active }); }} className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold ${item.active ? "border-red-100 text-red-700 hover:bg-red-50" : "border-emerald-100 text-emerald-700 hover:bg-emerald-50"}`}><UserX size={13} />{item.active ? "Deactivate" : "Reactivate"}</button>}</td></tr>; })}</tbody></table></div> : <div className="px-5 py-12 text-center"><CircleUserRound size={22} className="mx-auto text-slate-400" /><p className="mt-3 text-sm font-semibold text-[var(--navy)]">No additional accounts</p><p className="mt-1 text-xs text-[var(--muted)]">Add an employee or manager account to this workspace.</p></div>}</section>
    {modal && <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/40 p-4" role="dialog" aria-modal="true" aria-labelledby="user-modal-title"><form onSubmit={create} className="w-full max-w-md rounded-2xl bg-white shadow-2xl"><div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4"><div><h2 id="user-modal-title" className="text-base font-semibold text-[var(--navy)]">Add team account</h2><p className="mt-1 text-xs text-[var(--muted)]">Accounts are created in this workspace.</p></div><button type="button" onClick={() => setModal(false)} aria-label="Close dialog" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X size={18} /></button></div><div className="space-y-4 p-5"><label className="block text-xs font-semibold text-slate-600">Name<input required minLength={2} value={name} onChange={(e) => setName(e.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-normal" /></label><label className="block text-xs font-semibold text-slate-600">Email<input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-normal" /></label><div><PasswordField compact required label="Temporary password" autoComplete="new-password" value={password} onChange={setPassword} /><PasswordRules value={password} /></div>{actor?.role === "owner" && <label className="block text-xs font-semibold text-slate-600">Role<select value={role} onChange={(e) => setRole(e.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-normal"><option value="employee">Employee</option><option value="manager">Manager</option></select></label>}{error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}<div className="flex justify-end gap-2 pt-1"><button type="button" onClick={() => setModal(false)} className="h-9 rounded-lg border border-[var(--line)] px-3 text-xs font-semibold text-slate-600">Cancel</button><button disabled={busy} className="h-9 rounded-lg bg-[var(--teal)] px-4 text-xs font-semibold text-white disabled:opacity-60">{busy ? "Creating…" : "Create account"}</button></div></div></form></div>}
  </AppShell>;
}

