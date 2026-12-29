"use client";

import { useEffect, useState } from "react";
import { StatStrip } from "@/components/visuals";
import { AppShell } from "@/components/app-shell";
import { api } from "@/lib/api";
import { confirmAction } from "@/lib/confirm";
import { BellRing, Check, CircleAlert, Trash2 } from "lucide-react";

type Notification = { id: string; product_id: string; product_name?: string; type: string; quantity: number; minimum_quantity: number; read: boolean; created_at: string };

export default function NotificationsPage() {
  const [rows, setRows] = useState<Notification[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [clearing, setClearing] = useState(false);

  async function refresh() {
    try {
      const [notifications, products] = await Promise.all([api<Notification[]>("/api/notifications"), api<{ id: string; name: string }[]>("/api/products")]);
      setRows(notifications); setNames(Object.fromEntries(products.map((product) => [product.id, product.name]))); setError("");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not load notifications."); }
  }
  useEffect(() => { const timer = window.setTimeout(() => { void refresh(); }, 0); return () => window.clearTimeout(timer); }, []);

  async function markRead(row: Notification) {
    setError("");
    try { await api(`/api/notifications/${row.id}/read`, { method: "POST" }); await refresh(); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not update notification."); }
  }
  async function clearAll() {
    if (!rows.length || !await confirmAction("Clear all notifications from this workspace?", "Clear all")) return;
    setClearing(true); setError("");
    try { await api<void>("/api/notifications", { method: "DELETE" }); setRows([]); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not clear notifications."); }
    finally { setClearing(false); }
  }

  return <AppShell title="Notifications" description="Stock alerts from recent inventory activity">
    <StatStrip items={[["Unread", rows.filter((row) => !row.read).length], ["Read", rows.filter((row) => row.read).length], ["Total alerts", rows.length]]} />
    {error && <p role="alert" className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{error}</p>}
    <section className="overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-4"><div className="flex items-center gap-3"><span className="rounded-xl bg-amber-50 p-2.5 text-amber-700"><BellRing size={18} /></span><div><h2 className="text-sm font-semibold text-[var(--navy)]">Inventory alerts</h2><p className="mt-1 text-xs text-[var(--muted)]">{rows.filter((row) => !row.read).length} unread notifications</p></div></div><button disabled={!rows.length || clearing} onClick={() => void clearAll()} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-red-100 px-2.5 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"><Trash2 size={14}/>{clearing ? "Clearing…" : "Clear all"}</button></div>
      {rows.length ? <div className="divide-y divide-[var(--line)]">{rows.map((row) => <article key={row.id} className={`flex flex-wrap items-center justify-between gap-3 px-5 py-4 ${row.read ? "bg-white" : "bg-amber-50/35"}`}><div className="flex items-start gap-3"><span className="mt-0.5 rounded-lg bg-amber-50 p-2 text-amber-700"><CircleAlert size={16} /></span><div><p className="text-sm font-semibold text-[var(--navy)]">{names[row.product_id] ?? row.product_name ?? "Product"} is at low stock</p><p className="mt-1 text-xs text-[var(--muted)]">Current quantity {row.quantity}; minimum level {row.minimum_quantity} · {new Date(row.created_at).toLocaleString()}</p></div></div>{!row.read && <button onClick={() => void markRead(row)} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"><Check size={13} /> Mark read</button>}</article>)}</div> : !error && <div className="px-5 py-14 text-center"><BellRing size={21} className="mx-auto text-slate-400" /><p className="mt-3 text-sm font-semibold text-[var(--navy)]">You’re all caught up</p><p className="mt-1 text-xs text-[var(--muted)]">Low-stock notifications will appear after saved stock changes.</p></div>}
    </section>
  </AppShell>;
}
