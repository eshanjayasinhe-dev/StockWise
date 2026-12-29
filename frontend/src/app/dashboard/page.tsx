"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Boxes, CircleAlert, Clock3, Banknote, PackageCheck, RefreshCw } from "lucide-react";

import { CountUp } from "@/components/visuals";
import { AppShell } from "@/components/app-shell";
import { api, Dashboard } from "@/lib/api";
import { motion, useReducedMotion } from "motion/react";
import { useCurrency } from "@/components/currency-provider";

export default function DashboardPage() {
  const { formatCurrency } = useCurrency();
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const reduceMotion = useReducedMotion();
  const refresh = useCallback(async () => {
    setLoading(true);
    try { setData(await api<Dashboard>(`/api/dashboard?tz_offset=${-new Date().getTimezoneOffset()}`)); setError(""); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not load dashboard."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => { void refresh(); }, 0); return () => window.clearTimeout(timer); }, [refresh]);

  const cards = data ? [
    { label: "Products", value: data.total_products.toLocaleString(), icon: Boxes, tone: "teal", note: "Active product records" },
    { label: "Units in stock", value: data.total_units.toLocaleString(), icon: PackageCheck, tone: "green", note: "Across active products" },
    { label: "Low-stock items", value: data.low_stock_products.toLocaleString(), icon: CircleAlert, tone: "amber", note: "At or below minimum" },
    { label: "Inventory value", value: formatCurrency(data.inventory_value_lkr ?? 0, 0), icon: Banknote, tone: "navy", note: "Selling price × units in stock" },
    { label: "Out of stock", value: (data.out_of_stock_products ?? 0).toLocaleString(), icon: CircleAlert, tone: "amber", note: "No units left" },
    ...(data.sales_visible ? [{ label: "Sales this month", value: formatCurrency(data.sales_total_lkr_month ?? 0, 0), icon: Banknote, tone: "navy", note: `${data.sales_count_month ?? 0} recorded transactions` }] : []),
  ] : [];

  return <AppShell title="Dashboard" description="Your business at a glance">
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm text-[var(--muted)]">Here’s what is happening in your inventory.</p></div><button onClick={() => void refresh()} className="inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--line)] bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"><RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh data</button></div>
    {error && <div role="alert" className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{error} Check that the API is running and MongoDB is configured.</div>}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {(loading && !data ? Array.from({ length: 6 }, (_, i) => ({ label: `Loading ${i + 1}`, value: "", icon: Boxes, tone: "navy", note: "" })) : cards).map((card, index) => {
        const Icon = card.icon;
        const colors: Record<string, string> = { teal: "bg-teal-50 text-[var(--teal)]", green: "bg-emerald-50 text-[var(--emerald)]", amber: "bg-amber-50 text-amber-700", navy: "bg-slate-100 text-[var(--navy)]" };
        return <motion.article key={`${card.label}-${index}`} initial={reduceMotion ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.24, delay: index * 0.035 }} className="rounded-2xl border border-[var(--line)] bg-white p-5 shadow-[0_3px_14px_-12px_rgba(15,23,42,.3)]"><div className="flex items-center justify-between"><span className="text-sm font-medium text-[var(--muted)]">{card.label}</span><span className={`rounded-xl p-2.5 ${colors[card.tone]}`}><Icon size={18} /></span></div><p className={`mt-5 text-3xl font-semibold tracking-tight text-[var(--navy)] ${loading && !data ? "h-9 w-28 animate-pulse rounded bg-slate-100 text-transparent" : ""}`}><CountUp value={card.value || "0"} /></p><p className="mt-2 text-xs text-[var(--muted)]">{card.note}</p></motion.article>;
      })}
    </div>
      {data?.sales_visible && data.sales_daily?.length > 0 && <section className="mt-6 rounded-2xl border border-[var(--line)] bg-white p-5">
      <h2 className="text-sm font-semibold text-[var(--navy)]">Sales, last 14 days</h2>
      <div className="mt-4 flex h-44 items-end gap-1.5 sm:gap-3">{data.sales_daily.map((day) => <div key={day.date} title={`${day.date}: ${formatCurrency(day.total_lkr)}`} className="flex h-full flex-1 flex-col items-center justify-end gap-2"><div className="bar w-full max-w-10 rounded-t-md bg-[var(--teal)] hover:opacity-80" style={{ height: `${Math.max(1, (day.total_lkr / Math.max(1, ...data.sales_daily.map((d) => d.total_lkr))) * 85)}%` }} /><span className="text-[10px] text-[var(--muted)]">{Number(day.date.slice(8))}</span></div>)}</div>
    </section>}
    <div className={`mt-6 grid gap-5 ${data?.sales_visible ? "xl:grid-cols-[1.45fr_0.75fr]" : "xl:grid-cols-1"}`}>
      {data?.sales_visible && <section className="overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
        <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4"><div><h2 className="text-sm font-semibold text-[var(--navy)]">Recent sales</h2><p className="mt-1 text-xs text-[var(--muted)]">Latest recorded transactions</p></div><Clock3 size={17} className="text-[var(--muted)]" /></div>
        {data?.recent_sales.length ? <div className="overflow-x-auto"><table className="w-full min-w-[520px] text-left text-sm"><thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3 font-semibold">Product</th><th className="px-5 py-3 font-semibold">Quantity</th><th className="px-5 py-3 font-semibold">Amount</th><th className="px-5 py-3 font-semibold">Date</th></tr></thead><tbody className="divide-y divide-[var(--line)]">{data.recent_sales.map((sale) => <tr key={sale.id}><td className="px-5 py-3.5 font-medium text-slate-700">{sale.product_name}</td><td className="px-5 py-3.5 text-slate-600">{sale.quantity}</td><td className="px-5 py-3.5 font-medium text-slate-700">{formatCurrency(sale.total_lkr)}</td><td className="px-5 py-3.5 text-xs text-[var(--muted)]">{new Date(sale.sold_at).toLocaleDateString()}</td></tr>)}</tbody></table></div> : <div className="px-5 py-12 text-center"><div className="mx-auto grid size-11 place-items-center rounded-xl bg-slate-50 text-slate-400"><Clock3 size={19} /></div><p className="mt-3 text-sm font-medium text-slate-700">No sales recorded yet</p><p className="mt-1 text-xs text-[var(--muted)]">Recorded sales will appear here.</p></div>}
      </section>}
      <section className="rounded-2xl border border-[var(--line)] bg-white p-5"><div className="flex items-center justify-between"><div><h2 className="text-sm font-semibold text-[var(--navy)]">Stock watch</h2><p className="mt-1 text-xs text-[var(--muted)]">Items to review</p></div><CircleAlert size={17} className="text-amber-600" /></div><div className="mt-5 rounded-xl bg-slate-50 p-4"><div className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-lg bg-white text-amber-600"><ArrowDownRight size={18} /></span><div><p className="text-sm font-semibold text-[var(--navy)]">{data?.low_stock_products ?? 0} products at low stock</p><p className="mt-1 text-xs text-[var(--muted)]">Review quantities against minimum levels.</p></div></div></div>{data?.sales_visible && <div className="mt-3 rounded-xl border border-[var(--line)] p-4"><div className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-lg bg-teal-50 text-[var(--teal)]"><ArrowUpRight size={18} /></span><div><p className="text-sm font-semibold text-[var(--navy)]">Sales this month</p><p className="mt-1 text-xs text-[var(--muted)]">{data.sales_count_month ?? 0} transactions recorded</p></div></div></div>}<p className="mt-4 text-[11px] leading-5 text-[var(--muted)]">Dashboard totals are calculated from your saved product and stock records.</p></section>
    </div>
  </AppShell>;
}

