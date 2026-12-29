"use client";

import { FormEvent, useEffect, useState } from "react";
import { ForecastChart } from "@/components/visuals";
import { AppShell } from "@/components/app-shell";
import { api, Product } from "@/lib/api";
import { Activity, ChartNoAxesCombined, CircleAlert, Sparkles } from "lucide-react";

type Point = { date: string; quantity: number };
type Model = { model: string; mae?: number; rmse?: number; available: boolean; message?: string };
type Forecast = { id: string; product_id: string; product_name: string; horizon_days: number; current_quantity: number; selected_model: string | null; recommended_quantity: number; history: Point[]; forecast: Point[]; comparisons: Model[] };

export default function ForecastingPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [productId, setProductId] = useState("");
  const [horizon, setHorizon] = useState("30");
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => { const timer = window.setTimeout(() => { void api<Product[]>("/api/products").then((rows) => { setProducts(rows); setProductId(rows[0]?.id ?? ""); }).catch((err) => setError(err instanceof Error ? err.message : "Could not load products.")); }, 0); return () => window.clearTimeout(timer); }, []);

  async function generate(event: FormEvent) {
    event.preventDefault(); if (!productId) return; setLoading(true); setError(""); setForecast(null); setSaved(false);
    try { setForecast(await api<Forecast>("/api/forecasts", { method: "POST", body: JSON.stringify({ product_id: productId, horizon_days: Number(horizon) }) })); }
    catch (err) { setError(err instanceof Error ? err.message : "Forecast could not be generated."); }
    finally { setLoading(false); }
  }
  async function saveRecommendation() {
    if (!forecast) return;
    try { await api(`/api/recommendations/${forecast.id}`, { method: "POST" }); setSaved(true); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not save recommendation."); }
  }

  return <AppShell title="Demand forecasting" description="Compare models using saved sales history">
    <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6"><div className="flex items-start gap-3"><span className="rounded-xl bg-teal-50 p-2.5 text-[var(--teal)]"><ChartNoAxesCombined size={19} /></span><div><h2 className="text-sm font-semibold text-[var(--navy)]">Generate a product demand forecast</h2><p className="mt-1 text-xs leading-5 text-[var(--muted)]">ARIMA, Prophet and LSTM are compared on a time-ordered holdout period. The lowest MAE model supplies the displayed forecast.</p></div></div><form onSubmit={generate} className="mt-5 grid gap-3 sm:grid-cols-[1fr_200px_auto]"><label className="text-xs font-semibold text-slate-600">Product<select required value={productId} onChange={(e) => setProductId(e.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-normal"><option value="" disabled>Select a product</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}</select></label><label className="text-xs font-semibold text-slate-600">Forecast horizon<select value={horizon} onChange={(e) => setHorizon(e.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-normal"><option value="14">Next 14 days</option><option value="30">Next 30 days</option><option value="60">Next 60 days</option><option value="90">Next 90 days</option></select></label><button disabled={loading || !productId} className="mt-auto inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[var(--teal)] px-4 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"><Sparkles size={15} />{loading ? "Comparing…" : "Generate forecast"}</button></form>
      {error && <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"><CircleAlert size={16} className="mt-0.5 shrink-0" />{error}</p>}
    </section>
    {forecast && <><section className="mt-5 rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-base font-semibold text-[var(--navy)]">{forecast.product_name}</h2><p className="mt-1 text-xs text-[var(--muted)]">Historical sales and predicted daily demand · {forecast.horizon_days} days</p></div><span className="rounded-full bg-teal-50 px-3 py-1.5 text-xs font-semibold text-[var(--teal)]">Selected model: {forecast.selected_model}</span></div><ForecastChart history={forecast.history} future={forecast.forecast} /><div className="mt-2 flex items-center gap-5 text-xs text-[var(--muted)]"><span className="inline-flex items-center gap-2"><i className="h-0.5 w-5 bg-[var(--navy)]" /> Historical</span><span className="inline-flex items-center gap-2"><i className="h-0.5 w-5 border-t-2 border-dashed border-[var(--teal)]" /> Forecast</span></div></section>
      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_0.8fr]"><section className="overflow-hidden rounded-2xl border border-[var(--line)] bg-white"><div className="border-b border-[var(--line)] px-5 py-4"><h2 className="text-sm font-semibold text-[var(--navy)]">Model evaluation</h2><p className="mt-1 text-xs text-[var(--muted)]">Metrics are calculated against held-out historical observations.</p></div><div className="overflow-x-auto"><table className="w-full min-w-[440px] text-left text-sm"><thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3 font-semibold">Model</th><th className="px-5 py-3 font-semibold">MAE</th><th className="px-5 py-3 font-semibold">RMSE</th><th className="px-5 py-3 font-semibold">Status</th></tr></thead><tbody className="divide-y divide-[var(--line)]">{forecast.comparisons.map((model) => <tr key={model.model}><td className="px-5 py-3 font-semibold text-slate-700">{model.model}</td><td className="px-5 py-3 text-slate-600">{model.available ? <>{model.mae?.toFixed(2)}<span className="gauge" aria-hidden="true"><i style={{ width: `${((model.mae ?? 0) / Math.max(0.001, ...forecast.comparisons.map((c) => c.mae ?? 0))) * 100}%`, background: model.model === forecast.selected_model ? "var(--emerald)" : "var(--muted)" }} /></span></> : "—"}</td><td className="px-5 py-3 text-slate-600">{model.available ? model.rmse?.toFixed(2) : "—"}</td><td className="px-5 py-3 text-xs">{model.available ? <span className="text-emerald-700">Evaluated</span> : <span className="text-amber-700" title={model.message}>Unavailable</span>}</td></tr>)}</tbody></table></div></section><section className="rounded-2xl border border-[var(--line)] bg-white p-5"><h2 className="text-sm font-semibold text-[var(--navy)]">Stock recommendation</h2><p className="mt-1 text-xs text-[var(--muted)]">Forecast-period demand minus current quantity.</p><p className="mt-5 text-3xl font-semibold tracking-tight text-[var(--navy)]">{forecast.recommended_quantity.toLocaleString()} <span className="text-sm font-medium text-[var(--muted)]">units</span></p><p className="mt-2 text-xs leading-5 text-[var(--muted)]">Current stock: {forecast.current_quantity.toLocaleString()} units. This is a quantity suggestion only; it does not place an order or include supplier lead times.</p><button onClick={() => void saveRecommendation()} disabled={saved} className="mt-5 h-9 rounded-lg border border-[var(--line)] px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:text-emerald-700">{saved ? "Recommendation saved" : "Save recommendation"}</button></section></div></>}
    <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-5 text-slate-600"><Activity size={14} className="mr-2 inline" />Forecast quality depends on accurate historical sales. The service requires at least 35 daily observations before comparing models.</div>
  </AppShell>;
}

