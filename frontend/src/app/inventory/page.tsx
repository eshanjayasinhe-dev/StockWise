"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { confirmAction } from "@/lib/confirm";
import { AppShell } from "@/components/app-shell";
import { api, getMe, Product, User } from "@/lib/api";
import { ArrowDownUp, CircleAlert, Plus, Search, X } from "lucide-react";
import { useCurrency } from "@/components/currency-provider";
const emptyForm = { name: "", sku: "", category: "", price_lkr: "", quantity: "", minimum_quantity: "" };
type Category = { id: string; name: string; description: string; created_at: string };

export default function InventoryPage() {
  const { currency, formatCurrency, fromLkr, toLkr } = useCurrency();
  const money = { format: formatCurrency };
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modal, setModal] = useState<"add" | "edit" | "adjust" | null>(null);
  const [selected, setSelected] = useState<Product | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [delta, setDelta] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const canManage = user?.role === "owner" || user?.role === "manager";

  const refresh = useCallback(async () => {
    setLoading(true);
    try { setProducts(await api<Product[]>(`/api/products?search=${encodeURIComponent(search)}`)); setError(""); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not load inventory."); }
    finally { setLoading(false); }
  }, [search]);
  useEffect(() => { void getMe().then(setUser).catch(() => undefined); }, []);
  useEffect(() => { void api<Category[]>("/api/categories").then(setCategories).catch(() => undefined); }, []);
  useEffect(() => { const timer = setTimeout(() => { void refresh(); }, 250); return () => clearTimeout(timer); }, [refresh]);

  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState<{ key: "name" | "price_lkr" | "quantity"; dir: number }>({ key: "name", dir: 1 });
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState<Product | null>(null);
  const [moves, setMoves] = useState<{ type: string; delta: number; reason: string; created_at: string }[] | null>(null);
  const [moveError, setMoveError] = useState("");
  const filtered = products
    .filter((p) => (!category || p.category === category) && (!status || (status === "out" ? p.quantity === 0 : status === "low" ? p.quantity > 0 && p.quantity <= p.minimum_quantity : p.quantity > p.minimum_quantity)))
    .sort((a, b) => sort.dir * (sort.key === "name" ? a.name.localeCompare(b.name) : a[sort.key] - b[sort.key]));
  const pages = Math.max(1, Math.ceil(filtered.length / 10));
  const current = Math.min(page, pages);
  function openDetail(product: Product) {
    setDetail(product); setMoves(null); setMoveError("");
    api<NonNullable<typeof moves>>(`/api/inventory/${product.id}/movements`).then(setMoves).catch((err) => setMoveError(err.message));
  }
  const sortHead = (key: typeof sort.key, label: string) => <th className="px-5 py-3 font-semibold" aria-sort={sort.key === key ? (sort.dir > 0 ? "ascending" : "descending") : "none"}><button type="button" onClick={() => setSort({ key, dir: sort.key === key ? -sort.dir : 1 })}>{label} {sort.key === key ? (sort.dir > 0 ? "↑" : "↓") : "↕"}</button></th>;
  const lowCount = useMemo(() => products.filter((p) => p.quantity <= p.minimum_quantity).length, [products]);
  async function addProduct(event: FormEvent) {
    event.preventDefault(); setSaving(true); setError("");
    try {
      await api<Product>("/api/products", { method: "POST", body: JSON.stringify({ name: form.name, sku: form.sku, category: form.category || "Uncategorised", price_lkr: toLkr(Number(form.price_lkr)), quantity: Number(form.quantity), minimum_quantity: Number(form.minimum_quantity) }) });
      setModal(null); setForm(emptyForm); await refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Could not add the product."); }
    finally { setSaving(false); }
  }
  async function updateProduct(event: FormEvent) {
    event.preventDefault(); if (!selected) return; setSaving(true); setError("");
    try {
      await api<Product>(`/api/products/${selected.id}`, { method: "PATCH", body: JSON.stringify({ name: form.name, sku: form.sku, category: form.category || "Uncategorised", price_lkr: toLkr(Number(form.price_lkr)), minimum_quantity: Number(form.minimum_quantity) }) });
      setModal(null); setSelected(null); await refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Could not update the product."); }
    finally { setSaving(false); }
  }
  async function deleteProduct(product: Product) {
    if (!(await confirmAction(`Remove ${product.name} from active inventory? Its sales and movement history will be kept.`, "Remove product"))) return;
    try { await api<void>(`/api/products/${product.id}`, { method: "DELETE" }); await refresh(); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not remove the product."); }
  }
  async function adjustStock(event: FormEvent) {
    event.preventDefault(); if (!selected) return; setSaving(true); setError("");
    try {
      await api<Product>(`/api/inventory/${selected.id}/adjust`, { method: "POST", body: JSON.stringify({ delta: Number(delta), reason }) });
      setModal(null); setSelected(null); setDelta(""); setReason(""); await refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Could not update stock."); }
    finally { setSaving(false); }
  }

  return <AppShell title="Inventory" description="Products and current stock levels">
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap items-center gap-2 text-xs"><span className="rounded-full bg-white px-3 py-1.5 text-slate-600 ring-1 ring-[var(--line)]">{products.length} products</span><span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-amber-800"><CircleAlert size={13} /> {lowCount} low stock</span></div>{canManage && <button onClick={() => { setError(""); setModal("add"); }} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--teal)] px-4 text-sm font-semibold text-white hover:bg-teal-800"><Plus size={16} /> Add product</button>}</div>
    {error && !modal && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
    <section className="overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] p-4"><div><h2 className="text-sm font-semibold text-[var(--navy)]">Product inventory</h2><p className="mt-1 text-xs text-[var(--muted)]">Search by name, SKU or category.</p></div><label className="relative block w-full sm:w-72"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products…" className="h-9 w-full rounded-lg border border-[var(--line)] pl-9 pr-3 text-sm outline-none focus:border-[var(--teal)]" /></label></div>
      <div className="flex flex-wrap gap-2 border-b border-[var(--line)] px-4 py-3">
        <select aria-label="Filter by category" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }} className="h-9 rounded-lg border bg-white px-3 text-sm"><option value="">All categories</option>{[...new Set(products.map((p) => p.category))].sort().map((c) => <option key={c}>{c}</option>)}</select>
        <select aria-label="Filter by stock status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="h-9 rounded-lg border bg-white px-3 text-sm"><option value="">All stock levels</option><option value="ok">In stock</option><option value="low">Low stock</option><option value="out">Out of stock</option></select>
      </div>
      {loading ? <div className="space-y-3 p-5">{[0, 1, 2, 3].map((x) => <div key={x} className="h-12 animate-pulse rounded-lg bg-slate-100" />)}</div> : filtered.length ? <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr>{sortHead("name", "Product")}<th className="px-5 py-3 font-semibold">SKU</th><th className="px-5 py-3 font-semibold">Category</th>{sortHead("price_lkr", `Price (${currency})`)}{sortHead("quantity", "In stock")}<th className="px-5 py-3 font-semibold">Minimum</th><th className="px-5 py-3 text-right font-semibold">Action</th></tr></thead><tbody className="divide-y divide-[var(--line)]">{filtered.slice((current - 1) * 10, current * 10).map((product) => { const low = product.quantity <= product.minimum_quantity; return <tr key={product.id} className="hover:bg-slate-50/60"><td className="px-5 py-3.5 font-semibold text-[var(--navy)]"><button type="button" onClick={() => openDetail(product)} className="text-left hover:underline">{product.name}</button></td><td className="px-5 py-3.5 text-xs text-[var(--muted)]">{product.sku}</td><td className="px-5 py-3.5 text-slate-600">{product.category}</td><td className="px-5 py-3.5 text-slate-700">{money.format(product.price_lkr)}</td><td className="px-5 py-3.5"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${low ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-800"}`}>{product.quantity}{product.quantity === 0 ? " Out" : low ? " Low" : ""}</span><span className="gauge" aria-hidden="true"><i style={{ width: `${Math.min(100, (product.quantity / Math.max(1, product.minimum_quantity * 2)) * 100)}%`, background: low ? "var(--amber)" : "var(--emerald)" }} /></span></td><td className="px-5 py-3.5 text-slate-600">{product.minimum_quantity}</td><td className="px-5 py-3.5"><div className="flex justify-end gap-1.5">{canManage && <><button onClick={() => { setSelected(product); setForm({ name: product.name, sku: product.sku, category: product.category, price_lkr: String(fromLkr(product.price_lkr)), quantity: String(product.quantity), minimum_quantity: String(product.minimum_quantity) }); setError(""); setModal("edit"); }} className="h-8 rounded-lg border border-[var(--line)] px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Edit</button><button onClick={() => void deleteProduct(product)} className="h-8 rounded-lg border border-red-100 px-2.5 text-xs font-semibold text-red-700 hover:bg-red-50">Remove</button></>}<button onClick={() => { setSelected(product); setError(""); setModal("adjust"); }} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--line)] px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"><ArrowDownUp size={13} /> Adjust</button></div></td></tr>; })}</tbody></table></div> : <div className="px-5 py-14 text-center"><span className="mx-auto grid size-12 place-items-center rounded-2xl bg-slate-50 text-slate-400"><Search size={20} /></span><p className="mt-3 text-sm font-semibold text-[var(--navy)]">{search ? "No matching products" : "No products yet"}</p><p className="mt-1 text-xs text-[var(--muted)]">{search ? "Try another product name, SKU or category." : "Add a product to start tracking stock."}</p></div>}
      {filtered.length > 0 && <div className="flex items-center justify-between border-t border-[var(--line)] px-5 py-3 text-xs text-[var(--muted)]"><span>{filtered.length} matching, page {current} of {pages}</span><span className="flex gap-2"><button disabled={current === 1} onClick={() => setPage(current - 1)} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Previous</button><button disabled={current === pages} onClick={() => setPage(current + 1)} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Next</button></span></div>}
    </section>

    {detail && <div className="fixed inset-0 z-[60] flex justify-end bg-slate-950/40" role="dialog" aria-modal="true" aria-label={`${detail.name} details`} onClick={() => setDetail(null)} onKeyDown={(e) => { if (e.key === "Escape") setDetail(null); }}>
      <div className="h-full w-full max-w-sm bg-[var(--surface)] p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between gap-3"><h2 className="text-lg font-semibold">{detail.name}</h2><button autoFocus onClick={() => setDetail(null)} aria-label="Close details"><X size={18} /></button></div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">{[["SKU", detail.sku], ["Category", detail.category], ["Price", money.format(detail.price_lkr)], ["Stock value", money.format(detail.price_lkr * detail.quantity)], ["In stock", detail.quantity], ["Minimum", detail.minimum_quantity]].map(([k, v]) => <div key={k}><dt className="text-xs text-[var(--muted)]">{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl>
        <h3 className="mt-6 text-sm font-semibold">Stock history</h3>
        {moveError ? <p role="alert" className="mt-2 text-sm text-red-700">{moveError}</p> : !moves ? <div className="mt-2 h-20 animate-pulse rounded-lg bg-slate-100" /> : moves.length ? <ul className="mt-2 divide-y divide-[var(--line)]">{moves.map((m, n) => <li key={n} className="flex justify-between gap-3 py-2.5 text-xs"><span>{m.type.replaceAll("_", " ")}<span className="block text-[var(--muted)]">{new Date(m.created_at).toLocaleString()}</span></span><b className={m.delta > 0 ? "text-emerald-700" : "text-red-700"}>{m.delta > 0 ? "+" : ""}{m.delta}</b></li>)}</ul> : <p className="mt-2 text-sm text-[var(--muted)]">No movements recorded.</p>}
      </div></div>}
    {modal && <div className="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-slate-950/40 p-4" role="dialog" aria-modal="true" aria-labelledby="inventory-modal-title"><div className="my-auto w-full max-w-lg rounded-2xl bg-white shadow-2xl"><div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4"><div><h2 id="inventory-modal-title" className="text-base font-semibold text-[var(--navy)]">{modal === "add" ? "Add product" : modal === "edit" ? "Edit product" : "Adjust stock"}</h2><p className="mt-1 text-xs text-[var(--muted)]">{modal === "add" ? "Add the product details and starting quantity." : `${selected?.name} · current stock ${selected?.quantity}`}</p></div><button onClick={() => setModal(null)} aria-label="Close dialog" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X size={18} /></button></div>
      {modal !== "adjust" ? <form onSubmit={modal === "add" ? addProduct : updateProduct} className="space-y-4 p-5"><div className="grid gap-4 sm:grid-cols-2"><label className="text-xs font-semibold text-slate-600 sm:col-span-2">Product name<input required minLength={2} maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-normal outline-none focus:border-[var(--teal)]" /></label><label className="text-xs font-semibold text-slate-600">SKU<input required value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-normal outline-none focus:border-[var(--teal)]" /></label><label className="text-xs font-semibold text-slate-600">Category<select required value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-normal outline-none focus:border-[var(--teal)]"><option value="" disabled>Select category</option><option value="Uncategorised">Uncategorised</option>{categories.map((category) => <option key={category.id} value={category.name}>{category.name}</option>)}</select></label><label className="text-xs font-semibold text-slate-600">Price ({currency})<input required type="number" min="0" step="0.01" value={form.price_lkr} onChange={(e) => setForm({ ...form, price_lkr: e.target.value })} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-normal outline-none focus:border-[var(--teal)]" /></label>{modal === "add" && <label className="text-xs font-semibold text-slate-600">Starting stock<input required type="number" min="0" step="1" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-normal outline-none focus:border-[var(--teal)]" /></label>}<label className="text-xs font-semibold text-slate-600 sm:col-span-2">Minimum stock level<input required type="number" min="0" step="1" value={form.minimum_quantity} onChange={(e) => setForm({ ...form, minimum_quantity: e.target.value })} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-normal outline-none focus:border-[var(--teal)]" /></label></div>{categories.length === 0 && <p className="text-xs text-[var(--muted)]">No categories yet. Use Uncategorised or add a category from the Categories page.</p>}{error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}<div className="flex justify-end gap-2 pt-1"><button type="button" onClick={() => setModal(null)} className="h-9 rounded-lg border border-[var(--line)] px-3 text-xs font-semibold text-slate-600">Cancel</button><button disabled={saving} className="h-9 rounded-lg bg-[var(--teal)] px-4 text-xs font-semibold text-white disabled:opacity-60">{saving ? "Saving…" : modal === "add" ? "Save product" : "Save changes"}</button></div></form> : <form onSubmit={adjustStock} className="space-y-4 p-5"><label className="block text-xs font-semibold text-slate-600">Quantity change<input required type="number" step="1" value={delta} onChange={(e) => setDelta(e.target.value)} placeholder="Use a negative number to remove stock" className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-normal outline-none focus:border-[var(--teal)]" /></label><label className="block text-xs font-semibold text-slate-600">Reason<input required minLength={3} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: stock count correction" className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-normal outline-none focus:border-[var(--teal)]" /></label>{error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}<div className="flex justify-end gap-2 pt-1"><button type="button" onClick={() => setModal(null)} className="h-9 rounded-lg border border-[var(--line)] px-3 text-xs font-semibold text-slate-600">Cancel</button><button disabled={saving || Number(delta) === 0} className="h-9 rounded-lg bg-[var(--teal)] px-4 text-xs font-semibold text-white disabled:opacity-60">{saving ? "Saving…" : "Save adjustment"}</button></div></form>}</div></div>}
  </AppShell>;
}

