"use client";

import { useEffect, useState } from "react";
import { StatStrip } from "@/components/visuals";
import { AppShell } from "@/components/app-shell";
import { api } from "@/lib/api";
import { Boxes, PackageCheck } from "lucide-react";

type Recommendation = { id: string; product_name: string; forecast_demand: number; current_quantity: number; recommended_quantity: number; horizon_days: number; created_at: string };

export default function RecommendationsPage() {
  const [rows, setRows] = useState<Recommendation[]>([]);
  const [error, setError] = useState("");
  useEffect(() => { const timer = window.setTimeout(() => { void api<Recommendation[]>("/api/recommendations").then(setRows).catch((err) => setError(err instanceof Error ? err.message : "Could not load recommendations.")); }, 0); return () => window.clearTimeout(timer); }, []);
  return <AppShell title="Stock recommendations" description="Suggested quantities based on selected forecasts">
    <StatStrip items={[["Saved suggestions", rows.length], ["Units suggested", rows.reduce((t, r) => t + r.recommended_quantity, 0)], ["Need restock", rows.filter((r) => r.recommended_quantity > 0).length]]} />
    {error && <p role="alert" className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{error}</p>}
    {rows.length ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{rows.map((row) => <article key={row.id} className="rounded-2xl border border-[var(--line)] bg-white p-5"><div className="flex items-start justify-between"><span className="rounded-xl bg-teal-50 p-2.5 text-[var(--teal)]"><PackageCheck size={18} /></span><span className="text-[11px] text-[var(--muted)]">{new Date(row.created_at).toLocaleDateString()}</span></div><h2 className="mt-4 text-sm font-semibold text-[var(--navy)]">{row.product_name}</h2><p className="mt-1 text-xs text-[var(--muted)]">Forecast horizon: {row.horizon_days} days</p><p className="mt-5 text-3xl font-semibold text-[var(--navy)]">{row.recommended_quantity.toLocaleString()} <span className="text-sm font-medium text-[var(--muted)]">units</span></p><div className="mt-4 grid grid-cols-2 gap-3 border-t border-[var(--line)] pt-4 text-xs"><div><p className="text-[var(--muted)]">Forecast demand</p><p className="mt-1 font-semibold text-slate-700">{row.forecast_demand.toLocaleString()}</p></div><div><p className="text-[var(--muted)]">Stock at calculation</p><p className="mt-1 font-semibold text-slate-700">{row.current_quantity.toLocaleString()}</p></div></div><p className="mt-4 text-[11px] leading-5 text-[var(--muted)]">Quantity only. Review the forecast and your purchasing context before acting.</p></article>)}</div> : !error && <div className="rounded-2xl border border-dashed border-[var(--line)] bg-white px-6 py-14 text-center"><span className="mx-auto grid size-12 place-items-center rounded-2xl bg-slate-50 text-slate-400"><Boxes size={19} /></span><h2 className="mt-3 text-sm font-semibold text-[var(--navy)]">No saved recommendations</h2><p className="mt-1 text-xs text-[var(--muted)]">Generate a forecast and save its stock recommendation.</p></div>}
  </AppShell>;
}

