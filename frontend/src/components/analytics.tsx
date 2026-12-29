"use client";

import { useEffect, useMemo, useState } from "react";
import { api, Product, Sale, toLocalInput } from "@/lib/api";
import { Activity, ArrowDownRight, ArrowUpRight, Boxes, CircleDollarSign, PackageCheck, ShoppingCart } from "lucide-react";
import { useCurrency } from "@/components/currency-provider";
const dayLabel = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });

function Metric({ title, value, caption, icon: Icon, tone = "teal" }: { title: string; value: string; caption: string; icon: typeof Activity; tone?: "teal" | "blue" | "amber" | "violet" }) {
  const tones = { teal: "bg-teal-50 text-teal-700", blue: "bg-blue-50 text-blue-700", amber: "bg-amber-50 text-amber-700", violet: "bg-violet-50 text-violet-700" };
  return <article className="rounded-2xl border border-[var(--line)] bg-white p-4 sm:p-5"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-medium text-[var(--muted)]">{title}</p><p className="mt-2 text-xl font-bold tracking-tight text-[var(--navy)] sm:text-2xl">{value}</p></div><span className={`rounded-xl p-2.5 ${tones[tone]}`}><Icon size={18} /></span></div><p className="mt-2 text-[11px] text-[var(--muted)]">{caption}</p></article>;
}

function Panel({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6"><div><h2 className="text-sm font-semibold text-[var(--navy)]">{title}</h2><p className="mt-1 text-xs text-[var(--muted)]">{subtitle}</p></div>{children}</section>;
}

export function Analytics({ from, to }: { from: string; to: string }) {
  const { formatCurrency } = useCurrency();
  const money = { format: (amount: number) => formatCurrency(amount, 0) };
  const [data, setData] = useState<[Sale[], Product[]] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { Promise.all([api<Sale[]>("/api/sales?limit=500"), api<Product[]>("/api/products")]).then(setData).catch((err) => setError(err.message)); }, []);

  const view = useMemo(() => {
    if (!data) return null;
    const [allSales, products] = data;
    const inRange = allSales.filter((sale) => { const day = toLocalInput(new Date(sale.sold_at)).slice(0, 10); return day >= from && day <= to; });
    const total = inRange.reduce((sum, sale) => sum + sale.total_lkr, 0);
    const units = inRange.reduce((sum, sale) => sum + sale.quantity, 0);
    const daily = new Map<string, { revenue: number; count: number }>();
    for (const sale of inRange) { const day = toLocalInput(new Date(sale.sold_at)).slice(0, 10); const item = daily.get(day) ?? { revenue: 0, count: 0 }; item.revenue += sale.total_lkr; item.count += 1; daily.set(day, item); }
    const productSales = new Map<string, { revenue: number; units: number }>();
    const categorySales = new Map<string, number>();
    for (const sale of inRange) {
      const item = productSales.get(sale.product_name) ?? { revenue: 0, units: 0 }; item.revenue += sale.total_lkr; item.units += sale.quantity; productSales.set(sale.product_name, item);
      const category = products.find((product) => product.id === sale.product_id)?.category || "Uncategorised";
      categorySales.set(category, (categorySales.get(category) ?? 0) + sale.total_lkr);
    }
    const inventoryValue = products.reduce((sum, product) => sum + product.price_lkr * product.quantity, 0);
    const low = products.filter((product) => product.quantity > 0 && product.quantity <= product.minimum_quantity).length;
    const out = products.filter((product) => product.quantity <= 0).length;
    const healthy = Math.max(0, products.length - low - out);
    const days = from && to ? Math.max(1, Math.round((new Date(`${to}T00:00:00`).getTime() - new Date(`${from}T00:00:00`).getTime()) / 86400000) + 1) : 14;
    const bucketDays = days <= 31 ? 1 : days <= 180 ? 7 : 30;
    const dailyRows = Array.from({ length: Math.ceil(days / bucketDays) }, (_, bucketIndex) => {
      const firstOffset = bucketIndex * bucketDays;
      const lastOffset = Math.min(days - 1, firstOffset + bucketDays - 1);
      const first = new Date(`${from}T00:00:00`); first.setDate(first.getDate() + firstOffset);
      const last = new Date(`${from}T00:00:00`); last.setDate(last.getDate() + lastOffset);
      const startDate = toLocalInput(first).slice(0, 10);
      const endDate = toLocalInput(last).slice(0, 10);
      let revenue = 0; let count = 0;
      for (let offset = firstOffset; offset <= lastOffset; offset += 1) {
        const date = new Date(`${from}T00:00:00`); date.setDate(date.getDate() + offset);
        const day = daily.get(toLocalInput(date).slice(0, 10));
        revenue += day?.revenue ?? 0; count += day?.count ?? 0;
      }
      return { date: startDate, endDate, label: startDate === endDate ? dayLabel(startDate) : `${dayLabel(startDate)} – ${dayLabel(endDate)}`, revenue, count };
    });
    const periodUnit = bucketDays === 1 ? "day" : bucketDays === 7 ? "week" : "30-day period";
    return { allSales, products, inRange, total, units, dailyRows, periodUnit, productSales, categorySales, inventoryValue, low, out, healthy };
  }, [data, from, to]);

  if (error) return <p role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">Could not load business intelligence data: {error}</p>;
  if (!view) return <div className="mb-5 h-64 animate-pulse rounded-2xl bg-slate-200" />;

  const maxRevenue = Math.max(1, ...view.dailyRows.map((row) => row.revenue));
  const topProducts = [...view.productSales.entries()].sort((a, b) => b[1].revenue - a[1].revenue).slice(0, 5);
  const topCategories = [...view.categorySales.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const stockTotal = Math.max(1, view.products.length);
  const avgSale = view.inRange.length ? view.total / view.inRange.length : 0;

  return <div className="mb-5 space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-2"><div><p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">Business intelligence</p><h2 className="mt-1 text-lg font-bold text-[var(--navy)]">Store performance overview</h2></div><p className="text-xs text-[var(--muted)]">{from} – {to}{view.allSales.length === 500 && <span> · latest 500 sales loaded</span>}</p></div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Metric title="Sales revenue" value={money.format(view.total)} caption={`${view.inRange.length} transactions in selected period`} icon={CircleDollarSign} />
      <Metric title="Units sold" value={view.units.toLocaleString()} caption={`Average sale ${money.format(avgSale)}`} icon={ShoppingCart} tone="blue" />
      <Metric title="Inventory value" value={money.format(view.inventoryValue)} caption={`${view.products.length} active products at current prices`} icon={Boxes} tone="violet" />
      <Metric title="Needs attention" value={`${view.low + view.out} products`} caption={`${view.low} low stock · ${view.out} out of stock`} icon={PackageCheck} tone="amber" />
    </div>
    <div className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
      <Panel title="Revenue trend" subtitle={`${view.periodUnit[0].toUpperCase()}${view.periodUnit.slice(1)} sales across the selected date range`}>
        <div className="mt-5 flex h-48 items-end gap-1.5 border-b border-l border-[var(--line)] px-2 pb-1 sm:gap-2">
          {view.dailyRows.map((row) => <div key={row.date} className="group relative flex h-full min-w-0 flex-1 items-end justify-center" title={`${row.label}: ${money.format(row.revenue)}`}><span className="pointer-events-none absolute bottom-full z-10 mb-2 hidden whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-[10px] text-white group-hover:block">{row.label} · {money.format(row.revenue)}</span><i className="w-full max-w-8 rounded-t-md bg-[var(--teal)] transition-opacity group-hover:opacity-70" style={{ height: `${Math.max(3, row.revenue / maxRevenue * 100)}%` }} /></div>)}
        </div>
        <div className="mt-2 flex justify-between text-[10px] text-[var(--muted)]"><span>{view.dailyRows[0]?.label ?? from}</span><span>{view.dailyRows.at(-1)?.label ?? to}</span></div>
      </Panel>
      <Panel title="Inventory health" subtitle="Active products grouped by current stock status">
        <div className="mt-5 flex h-3 overflow-hidden rounded-full bg-slate-100"><i className="bg-emerald-500" style={{ width: `${view.healthy / stockTotal * 100}%` }} /><i className="bg-amber-400" style={{ width: `${view.low / stockTotal * 100}%` }} /><i className="bg-rose-500" style={{ width: `${view.out / stockTotal * 100}%` }} /></div>
        <div className="mt-5 space-y-3 text-xs">{[["Healthy", view.healthy, "bg-emerald-500"], ["Low stock", view.low, "bg-amber-400"], ["Out of stock", view.out, "bg-rose-500"]].map(([label, count, color]) => <div key={String(label)} className="flex items-center justify-between"><span className="flex items-center gap-2 text-[var(--muted)]"><i className={`h-2.5 w-2.5 rounded-full ${color}`} />{label}</span><b className="text-[var(--navy)]">{count} <span className="font-normal text-[var(--muted)]">({Math.round(Number(count) / stockTotal * 100)}%)</span></b></div>)}</div>
        <div className="mt-5 rounded-xl bg-slate-50 p-3 text-xs text-slate-600"><Activity size={14} className="mr-1.5 inline text-[var(--teal)]" />Stock value on hand: <b className="text-[var(--navy)]">{money.format(view.inventoryValue)}</b></div>
      </Panel>
    </div>
    <div className="grid gap-5 lg:grid-cols-2">
      <Panel title="Best performing products" subtitle="Highest revenue in the selected period">
        {topProducts.length ? <div className="mt-4 space-y-4">{topProducts.map(([name, stats], index) => <div key={name}><div className="mb-1.5 flex items-center justify-between gap-3 text-xs"><span className="min-w-0 truncate font-medium text-[var(--navy)]"><span className="mr-2 text-[var(--muted)]">0{index + 1}</span>{name}</span><span className="shrink-0 font-semibold">{money.format(stats.revenue)}</span></div><div className="h-1.5 rounded-full bg-slate-100"><i className="block h-full rounded-full bg-[var(--teal)]" style={{ width: `${stats.revenue / Math.max(1, topProducts[0][1].revenue) * 100}%` }} /></div><p className="mt-1 text-[10px] text-[var(--muted)]">{stats.units} units sold</p></div>)}</div> : <p className="mt-5 text-sm text-[var(--muted)]">No sales in this period.</p>}
      </Panel>
      <Panel title="Revenue by category" subtitle="Category contribution to selected period sales">
        {topCategories.length ? <div className="mt-4 space-y-3">{topCategories.map(([name, value]) => <div key={name} className="flex items-center gap-3 text-xs"><span className="w-24 truncate text-[var(--muted)]">{name}</span><div className="h-2 flex-1 rounded-full bg-slate-100"><i className="block h-full rounded-full bg-blue-500" style={{ width: `${value / Math.max(1, topCategories[0][1]) * 100}%` }} /></div><b className="w-24 text-right">{money.format(value)}</b></div>)}</div> : <p className="mt-5 text-sm text-[var(--muted)]">No sales in this period.</p>}
      </Panel>
    </div>
    <div className="overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] px-5 py-4"><div><h2 className="text-sm font-semibold text-[var(--navy)]">Sales detail by {view.periodUnit}</h2><p className="mt-1 text-xs text-[var(--muted)]">Revenue and transaction count across the full selected period</p></div><span className="inline-flex items-center gap-1 text-[11px] text-[var(--muted)]"><ArrowUpRight size={13} className="text-[var(--teal)]" />{view.inRange.length} total transactions</span></div>
      <div className="max-h-64 overflow-auto"><table className="w-full min-w-[420px] text-left text-xs"><thead className="sticky top-0 bg-slate-50 text-[var(--muted)]"><tr><th className="px-5 py-2.5 font-medium">Period</th><th className="px-5 py-2.5 text-right font-medium">Transactions</th><th className="px-5 py-2.5 text-right font-medium">Revenue</th><th className="px-5 py-2.5 text-right font-medium">Change</th></tr></thead><tbody className="divide-y divide-[var(--line)]">{view.dailyRows.slice().reverse().map((row, i, rows) => { const prior = rows[i + 1]?.revenue ?? 0; const delta = prior ? (row.revenue - prior) / prior * 100 : 0; return <tr key={row.date}><td className="px-5 py-2.5 font-medium text-[var(--navy)]">{row.label}</td><td className="px-5 py-2.5 text-right">{row.count}</td><td className="px-5 py-2.5 text-right font-semibold">{money.format(row.revenue)}</td><td className="px-5 py-2.5 text-right">{prior ? <span className={`inline-flex items-center gap-0.5 ${delta >= 0 ? "text-emerald-700" : "text-rose-700"}`}>{delta >= 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}{Math.abs(delta).toFixed(0)}%</span> : <span className="text-[var(--muted)]">—</span>}</td></tr>; })}</tbody></table></div>
    </div>
  </div>;
}
