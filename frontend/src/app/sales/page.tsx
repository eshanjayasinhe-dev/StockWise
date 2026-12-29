"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { api, getMe, toLocalInput, Product, Sale, User } from "@/lib/api";
import { ClipboardList, Plus, X } from "lucide-react";
import { useCurrency } from "@/components/currency-provider";

export default function SalesPage() {
  const { formatCurrency } = useCurrency();
  const [sales, setSales] = useState<Sale[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Sale | null>(null);
  const [editQuantity, setEditQuantity] = useState("");
  const [editDate, setEditDate] = useState("");
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [soldAt, setSoldAt] = useState(() => toLocalInput(new Date()));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [saleRows, productRows] = await Promise.all([api<Sale[]>("/api/sales?limit=500"), api<Product[]>("/api/products")]);
      setSales(saleRows); setProducts(productRows); setError("");
      setProductId((current) => current || productRows[0]?.id || "");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not load sales."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => { void refresh(); }, 0); return () => window.clearTimeout(timer); }, [refresh]);
  useEffect(() => { const timer = window.setTimeout(() => { void getMe().then(setUser).catch(() => undefined); }, 0); return () => window.clearTimeout(timer); }, []);

  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("new");
  const [page, setPage] = useState(1);
  const found = sales.filter((s) => s.product_name.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => sort === "total" ? b.total_lkr - a.total_lkr : (sort === "old" ? 1 : -1) * (Date.parse(a.sold_at) - Date.parse(b.sold_at)));
  const pages = Math.max(1, Math.ceil(found.length / 10));
  const current = Math.min(page, pages);
  async function submitSale(event: FormEvent) {
    event.preventDefault(); setSaving(true); setError("");
    try {
      await api<Sale>("/api/sales", { method: "POST", body: JSON.stringify({ product_id: productId, quantity: Number(quantity), sold_at: new Date(soldAt).toISOString() }) });
      setModal(false); setQuantity("1"); await refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Could not record sale."); }
    finally { setSaving(false); }
  }
  async function updateSale(event: FormEvent) {
    event.preventDefault(); if (!editing) return; setSaving(true); setError("");
    try {
      await api<Sale>(`/api/sales/${editing.id}`, { method: "PATCH", body: JSON.stringify({ quantity: Number(editQuantity), sold_at: new Date(editDate).toISOString() }) });
      setEditing(null); await refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Could not update the sale."); }
    finally { setSaving(false); }
  }

  return <AppShell title="Sales" description="Record transactions and review sales history">
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div className="text-xs text-[var(--muted)]">{sales.length} recorded {sales.length === 1 ? "transaction" : "transactions"}</div><button onClick={() => { setError(""); setSoldAt(toLocalInput(new Date())); setModal(true); }} disabled={!products.length} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--teal)] px-4 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"><Plus size={16} /> Record sale</button></div>
    {error && !modal && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
    <section className="overflow-hidden rounded-2xl border border-[var(--line)] bg-white"><div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4"><div><h2 className="text-sm font-semibold text-[var(--navy)]">Sales history</h2><p className="mt-1 text-xs text-[var(--muted)]">Completed transactions</p></div><span className="rounded-xl bg-teal-50 p-2.5 text-[var(--teal)]"><ClipboardList size={18} /></span></div>
      <div className="flex flex-wrap gap-2 border-b border-[var(--line)] px-4 py-3"><input aria-label="Search sales by product" placeholder="Search by product" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} className="h-9 min-w-0 flex-1 rounded-lg border px-3 text-sm" /><select aria-label="Sort sales" value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }} className="h-9 rounded-lg border bg-white px-3 text-sm"><option value="new">Newest first</option><option value="old">Oldest first</option><option value="total">Highest total</option></select></div>
      {loading ? <div className="space-y-3 p-5">{[0, 1, 2].map((n) => <div key={n} className="h-12 animate-pulse rounded-lg bg-slate-100" />)}</div> : sales.length ? <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3 font-semibold">Product</th><th className="px-5 py-3 font-semibold">Quantity</th><th className="px-5 py-3 font-semibold">Unit price</th><th className="px-5 py-3 font-semibold">Total</th><th className="px-5 py-3 font-semibold">Date</th>{(user?.role === "owner" || user?.role === "manager") && <th className="px-5 py-3 text-right font-semibold">Action</th>}</tr></thead><tbody className="divide-y divide-[var(--line)]">{found.slice((current - 1) * 10, current * 10).map((sale) => <tr key={sale.id} className="hover:bg-slate-50/50"><td className="px-5 py-3.5 font-semibold text-[var(--navy)]">{sale.product_name}</td><td className="px-5 py-3.5 text-slate-600">{sale.quantity}</td><td className="px-5 py-3.5 text-slate-600">{formatCurrency(sale.unit_price_lkr)}</td><td className="px-5 py-3.5 font-semibold text-slate-700">{formatCurrency(sale.total_lkr)}</td><td className="px-5 py-3.5 text-xs text-[var(--muted)]">{new Date(sale.sold_at).toLocaleString()}</td>{(user?.role === "owner" || user?.role === "manager") && <td className="px-5 py-3.5 text-right"><button onClick={() => { setEditing(sale); setEditQuantity(String(sale.quantity)); setEditDate(toLocalInput(new Date(sale.sold_at))); setError(""); }} className="h-8 rounded-lg border border-[var(--line)] px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Edit record</button></td>}</tr>)}</tbody></table></div> : <div className="px-5 py-14 text-center"><span className="mx-auto grid size-12 place-items-center rounded-2xl bg-slate-50 text-slate-400"><ClipboardList size={20} /></span><p className="mt-3 text-sm font-semibold text-[var(--navy)]">No sales recorded</p><p className="mt-1 text-xs text-[var(--muted)]">Save a transaction to update stock and build your sales history.</p></div>}
      {sales.length > 0 && <div className="flex items-center justify-between border-t border-[var(--line)] px-5 py-3 text-xs text-[var(--muted)]"><span>{found.length} matching, page {current} of {pages}</span><span className="flex gap-2"><button disabled={current === 1} onClick={() => setPage(current - 1)} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Previous</button><button disabled={current === pages} onClick={() => setPage(current + 1)} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Next</button></span></div>}
    </section>

    {modal && <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/40 p-4" role="dialog" aria-modal="true" aria-labelledby="sale-modal-title"><form onSubmit={submitSale} className="w-full max-w-md rounded-2xl bg-white shadow-2xl"><div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4"><div><h2 id="sale-modal-title" className="text-base font-semibold text-[var(--navy)]">Record sale</h2><p className="mt-1 text-xs text-[var(--muted)]">Stock will be reduced when saved.</p></div><button type="button" onClick={() => setModal(false)} aria-label="Close dialog" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X size={18} /></button></div><div className="space-y-4 p-5"><label className="block text-xs font-semibold text-slate-600">Product<select required value={productId} onChange={(e) => setProductId(e.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-normal outline-none focus:border-[var(--teal)]"><option value="" disabled>Select a product</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.quantity} available</option>)}</select></label><label className="block text-xs font-semibold text-slate-600">Quantity sold<input required type="number" min="1" step="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-normal outline-none focus:border-[var(--teal)]" /></label><label className="block text-xs font-semibold text-slate-600">Sale date and time<input required type="datetime-local" value={soldAt} onChange={(e) => setSoldAt(e.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-normal outline-none focus:border-[var(--teal)]" /></label>{error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}<div className="flex justify-end gap-2 pt-1"><button type="button" onClick={() => setModal(false)} className="h-9 rounded-lg border border-[var(--line)] px-3 text-xs font-semibold text-slate-600">Cancel</button><button disabled={saving || !productId} className="h-9 rounded-lg bg-[var(--teal)] px-4 text-xs font-semibold text-white disabled:opacity-60">{saving ? "Saving…" : "Submit sale"}</button></div></div></form></div>}
    {editing && <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/40 p-4" role="dialog" aria-modal="true" aria-labelledby="edit-sale-title"><form onSubmit={updateSale} className="w-full max-w-md rounded-2xl bg-white shadow-2xl"><div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4"><div><h2 id="edit-sale-title" className="text-base font-semibold text-[var(--navy)]">Correct sale record</h2><p className="mt-1 text-xs text-[var(--muted)]">Stock and movement history will be adjusted.</p></div><button type="button" onClick={() => setEditing(null)} aria-label="Close dialog" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X size={18} /></button></div><div className="space-y-4 p-5"><label className="block text-xs font-semibold text-slate-600">Quantity<input required type="number" min="1" step="1" value={editQuantity} onChange={(e) => setEditQuantity(e.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-normal" /></label><label className="block text-xs font-semibold text-slate-600">Sale date and time<input required type="datetime-local" value={editDate} onChange={(e) => setEditDate(e.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-normal" /></label>{error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}<div className="flex justify-end gap-2"><button type="button" onClick={() => setEditing(null)} className="h-9 rounded-lg border border-[var(--line)] px-3 text-xs font-semibold text-slate-600">Cancel</button><button disabled={saving} className="h-9 rounded-lg bg-[var(--teal)] px-4 text-xs font-semibold text-white disabled:opacity-60">{saving ? "Saving…" : "Save correction"}</button></div></div></form></div>}
  </AppShell>;
}

