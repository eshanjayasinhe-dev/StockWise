"use client";

import { FormEvent, useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { api } from "@/lib/api";
import { Boxes, Building2, Clock3, Mail, MapPin, Phone, Plus, UserRound, X } from "lucide-react";

type Supplier = {
  id: string; name: string; contact_name: string; email: string | null; phone: string;
  lead_time_days: number; address: string; notes: string; active: boolean; created_at: string;
};
type SupplierForm = Omit<Supplier, "id" | "active" | "created_at">;
const emptyForm: SupplierForm = { name: "", contact_name: "", email: "", phone: "", lead_time_days: 7, address: "", notes: "" };

export default function SuppliersPage() {
  const [rows, setRows] = useState<Supplier[]>([]);
  const [form, setForm] = useState<SupplierForm>(emptyForm);
  const [modal, setModal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [savingId, setSavingId] = useState("");
  const [error, setError] = useState("");

  async function refresh() {
    try { setRows(await api<Supplier[]>("/api/suppliers")); setError(""); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not load suppliers."); }
  }
  useEffect(() => { const timer = window.setTimeout(() => { void refresh(); }, 0); return () => window.clearTimeout(timer); }, []);

  async function create(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      await api<Supplier>("/api/suppliers", { method: "POST", body: JSON.stringify({ ...form, email: form.email || null }) });
      setForm(emptyForm); setModal(false); await refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save supplier."); }
    finally { setBusy(false); }
  }

  async function toggleActive(supplier: Supplier) {
    setSavingId(supplier.id); setError("");
    try { await api<Supplier>(`/api/suppliers/${supplier.id}`, { method: "PATCH", body: JSON.stringify({ active: !supplier.active }) }); await refresh(); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not update supplier."); }
    finally { setSavingId(""); }
  }

  const active = rows.filter((row) => row.active).length;
  return <AppShell title="Suppliers" description="Manage supplier contacts and delivery lead times">
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-[var(--muted)]">{active} active suppliers · inactive suppliers remain on historical orders</p><button onClick={() => { setError(""); setModal(true); }} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--teal)] px-4 text-sm font-semibold text-white hover:bg-teal-800"><Plus size={16} /> Add supplier</button></div>
    {error && !modal && <p role="alert" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{error}</p>}
    {rows.length ? <div className="grid gap-4 lg:grid-cols-2">{rows.map((supplier) => <article key={supplier.id} className={`rounded-2xl border border-[var(--line)] bg-white p-5 ${supplier.active ? "" : "opacity-75"}`}><div className="flex items-start justify-between gap-4"><div className="flex min-w-0 items-start gap-3"><span className="rounded-xl bg-teal-50 p-2.5 text-[var(--teal)]"><Building2 size={18} /></span><div className="min-w-0"><h2 className="truncate text-sm font-semibold text-[var(--navy)]">{supplier.name}</h2><span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${supplier.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{supplier.active ? "Active" : "Inactive"}</span></div></div><button disabled={savingId === supplier.id} onClick={() => void toggleActive(supplier)} className="rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50">{savingId === supplier.id ? "Saving…" : supplier.active ? "Deactivate" : "Reactivate"}</button></div><div className="mt-4 grid gap-x-4 gap-y-2 border-t border-[var(--line)] pt-4 text-xs text-[var(--muted)] sm:grid-cols-2"><p className="flex items-center gap-2"><UserRound size={13} />{supplier.contact_name || "No contact name"}</p><p className="flex items-center gap-2"><Clock3 size={13} />{supplier.lead_time_days} day lead time</p><p className="flex min-w-0 items-center gap-2"><Mail size={13} /><span className="truncate">{supplier.email || "No email"}</span></p><p className="flex items-center gap-2"><Phone size={13} />{supplier.phone || "No phone"}</p>{supplier.address && <p className="flex items-start gap-2 sm:col-span-2"><MapPin size={13} className="mt-0.5 shrink-0" />{supplier.address}</p>}{supplier.notes && <p className="sm:col-span-2">{supplier.notes}</p>}</div></article>)}</div> : !error && <section className="rounded-2xl border border-dashed border-[var(--line)] bg-white px-6 py-14 text-center"><Boxes size={22} className="mx-auto text-slate-400" /><h2 className="mt-3 text-sm font-semibold text-[var(--navy)]">No suppliers yet</h2><p className="mt-1 text-xs text-[var(--muted)]">Add supplier contacts before creating purchase orders.</p></section>}
    {modal && <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/40 p-4" role="dialog" aria-modal="true" aria-labelledby="supplier-modal-title"><form onSubmit={create} className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl"><div className="sticky top-0 flex items-center justify-between border-b border-[var(--line)] bg-white px-5 py-4"><div><h2 id="supplier-modal-title" className="text-base font-semibold text-[var(--navy)]">Add supplier</h2><p className="mt-1 text-xs text-[var(--muted)]">Contact details and expected delivery time</p></div><button type="button" onClick={() => setModal(false)} aria-label="Close dialog" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X size={18} /></button></div><div className="grid gap-4 p-5 sm:grid-cols-2"><label className="text-xs font-semibold text-slate-600 sm:col-span-2">Supplier name<input required minLength={2} maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-normal" /></label><label className="text-xs font-semibold text-slate-600">Contact name<input maxLength={120} value={form.contact_name} onChange={(e) => setForm({ ...form, contact_name: e.target.value })} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-normal" /></label><label className="text-xs font-semibold text-slate-600">Lead time (days)<input type="number" required min={0} max={365} value={form.lead_time_days} onChange={(e) => setForm({ ...form, lead_time_days: Number(e.target.value) })} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-normal" /></label><label className="text-xs font-semibold text-slate-600">Email<input type="email" value={form.email ?? ""} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-normal" /></label><label className="text-xs font-semibold text-slate-600">Phone<input type="tel" inputMode="tel" autoComplete="tel" placeholder="077 123 4567 or +94 77 123 4567" maxLength={24} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-normal" /></label><label className="text-xs font-semibold text-slate-600 sm:col-span-2">Address<input maxLength={500} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-normal" /></label><label className="text-xs font-semibold text-slate-600 sm:col-span-2">Notes<textarea maxLength={1000} rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="mt-1.5 w-full rounded-lg border border-[var(--line)] px-3 py-2 text-sm font-normal" /></label>{error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-700 sm:col-span-2">{error}</p>}<div className="flex justify-end gap-2 sm:col-span-2"><button type="button" onClick={() => setModal(false)} className="h-9 rounded-lg border border-[var(--line)] px-3 text-xs font-semibold text-slate-600">Cancel</button><button disabled={busy} className="h-9 rounded-lg bg-[var(--teal)] px-4 text-xs font-semibold text-white disabled:opacity-60">{busy ? "Saving…" : "Save supplier"}</button></div></div></form></div>}
  </AppShell>;
}
