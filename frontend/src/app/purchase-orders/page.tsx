"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { api, Product } from "@/lib/api";
import { CalendarDays, ClipboardList, PackageCheck, Plus, Truck, X } from "lucide-react";
import { useCurrency } from "@/components/currency-provider";

type Supplier = { id: string; name: string; lead_time_days: number; active: boolean };
type PurchaseOrderItem = { product_id: string; product_name: string; sku: string; quantity: number; received_quantity: number; unit_cost_lkr: number };
type PurchaseOrder = { id: string; order_number: string; supplier_id: string; supplier_name: string; items: PurchaseOrderItem[]; total_lkr: number; status: "ordered" | "partially_received" | "received" | "cancelled"; expected_date: string | null; notes: string; created_at: string; updated_at: string; received_at: string | null };
type DraftLine = { product_id: string; quantity: number; unit_cost_lkr: number };

const statusLabel: Record<PurchaseOrder["status"], string> = { ordered: "Ordered", partially_received: "Partially received", received: "Received", cancelled: "Cancelled" };

export default function PurchaseOrdersPage() {
  const { currency, formatCurrency, toLkr } = useCurrency();
  const money = { format: formatCurrency };
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [modal, setModal] = useState(false);
  const [receiving, setReceiving] = useState<PurchaseOrder | null>(null);
  const [supplierId, setSupplierId] = useState("");
  const [expectedDate, setExpectedDate] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([{ product_id: "", quantity: 1, unit_cost_lkr: 0 }]);
  const [receiveQty, setReceiveQty] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function refresh() {
    try {
      const [orderRows, supplierRows, productRows] = await Promise.all([
        api<PurchaseOrder[]>("/api/purchase-orders"), api<Supplier[]>("/api/suppliers"), api<Product[]>("/api/products"),
      ]);
      setOrders(orderRows); setSuppliers(supplierRows); setProducts(productRows); setError("");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not load purchase orders."); }
  }
  useEffect(() => { const timer = window.setTimeout(() => { void refresh(); }, 0); return () => window.clearTimeout(timer); }, []);

  const activeSuppliers = suppliers.filter((supplier) => supplier.active);
  const totalOpen = orders.filter((order) => order.status !== "received" && order.status !== "cancelled").length;
  const openSpend = orders.filter((order) => order.status !== "received" && order.status !== "cancelled").reduce((sum, order) => sum + order.items.reduce((orderSum, item) => orderSum + Math.max(0, item.quantity - item.received_quantity) * item.unit_cost_lkr, 0), 0);
  const draftTotal = useMemo(() => lines.reduce((sum, line) => sum + (Number(line.quantity) || 0) * (Number(line.unit_cost_lkr) || 0), 0), [lines]);

  function startCreate() {
    setError(""); setSupplierId(activeSuppliers[0]?.id ?? ""); setExpectedDate(""); setNotes("");
    setLines([{ product_id: products[0]?.id ?? "", quantity: 1, unit_cost_lkr: 0 }]); setModal(true);
  }

  async function createOrder(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      await api<PurchaseOrder>("/api/purchase-orders", {
        method: "POST",
        body: JSON.stringify({ supplier_id: supplierId, items: lines.map((line) => ({ ...line, unit_cost_lkr: toLkr(line.unit_cost_lkr) })), expected_date: expectedDate || null, notes }),
      });
      setModal(false); await refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Could not create purchase order."); }
    finally { setBusy(false); }
  }

  function startReceive(order: PurchaseOrder) {
    setError("");
    if (order.status === "cancelled") { setError("Cancelled purchase orders cannot be received."); return; }
    if (order.items.some((item) => !products.some((product) => product.id === item.product_id))) { setError("This older order refers to products that are not available in the current inventory."); return; }
    setReceiving(order);
    setReceiveQty(Object.fromEntries(order.items.map((item) => [item.product_id, item.quantity - item.received_quantity])));
  }

  async function submitReceipt(event: FormEvent) {
    event.preventDefault(); if (!receiving) return;
    const receivedItems = receiving.items.map((item) => ({ product_id: item.product_id, quantity_received: Number(receiveQty[item.product_id]) || 0 })).filter((item) => item.quantity_received > 0);
    if (!receivedItems.length) { setError("Enter at least one quantity received."); return; }
    setBusy(true); setError("");
    try {
      await api<PurchaseOrder>(`/api/purchase-orders/${receiving.id}/receive`, { method: "POST", body: JSON.stringify({ items: receivedItems }) });
      setReceiving(null); await refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Could not receive these items."); }
    finally { setBusy(false); }
  }

  return <AppShell title="Purchase orders" description="Order stock from suppliers and record incoming deliveries">
    {error && !modal && !receiving && <p role="alert" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{error}</p>}
    <div className="mb-5 grid gap-3 sm:grid-cols-3"><article className="rounded-2xl border border-[var(--line)] bg-white p-4"><p className="text-xs text-[var(--muted)]">Orders</p><p className="mt-2 text-2xl font-bold text-[var(--navy)]">{orders.length}</p></article><article className="rounded-2xl border border-[var(--line)] bg-white p-4"><p className="text-xs text-[var(--muted)]">Open orders</p><p className="mt-2 text-2xl font-bold text-[var(--navy)]">{totalOpen}</p></article><article className="rounded-2xl border border-[var(--line)] bg-white p-4"><p className="text-xs text-[var(--muted)]">Open order value</p><p className="mt-2 text-2xl font-bold text-[var(--navy)]">{money.format(openSpend)}</p></article></div>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-[var(--muted)]">Receiving an order adds the delivered quantities to inventory and records each stock movement.</p><button onClick={startCreate} disabled={!activeSuppliers.length || !products.length} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--teal)] px-4 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"><Plus size={16} /> New purchase order</button></div>
    {!activeSuppliers.length && <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Add an active supplier before creating an order. <Link href="/suppliers" className="font-semibold underline">Manage suppliers</Link></p>}
    {!products.length && <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Add active inventory products before creating an order. <Link href="/inventory" className="font-semibold underline">Open inventory</Link></p>}
    {error && !modal && receiving && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
    {orders.length ? <div className="space-y-4">{orders.map((order) => <article key={order.id} className="overflow-hidden rounded-2xl border border-[var(--line)] bg-white"><div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--line)] px-5 py-4"><div className="flex min-w-0 items-start gap-3"><span className="rounded-xl bg-teal-50 p-2.5 text-[var(--teal)]"><ClipboardList size={18} /></span><div><h2 className="text-sm font-semibold text-[var(--navy)]">{order.order_number}</h2><p className="mt-1 text-xs text-[var(--muted)]">{order.supplier_name} · placed {new Date(order.created_at).toLocaleDateString()}</p></div></div><div className="flex items-center gap-2"><span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${order.status === "received" ? "bg-emerald-50 text-emerald-700" : order.status === "partially_received" ? "bg-amber-50 text-amber-800" : "bg-blue-50 text-blue-700"}`}>{statusLabel[order.status]}</span>{order.status !== "received" && <button onClick={() => startReceive(order)} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--line)] px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"><PackageCheck size={14} /> Receive</button>}</div></div><div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-xs"><thead className="bg-slate-50 text-[var(--muted)]"><tr><th className="px-5 py-2.5 font-medium">Product</th><th className="px-5 py-2.5 text-right font-medium">Ordered</th><th className="px-5 py-2.5 text-right font-medium">Received</th><th className="px-5 py-2.5 text-right font-medium">Unit cost</th><th className="px-5 py-2.5 text-right font-medium">Line total</th></tr></thead><tbody className="divide-y divide-[var(--line)]">{order.items.map((item) => <tr key={item.product_id}><td className="px-5 py-3"><span className="font-semibold text-[var(--navy)]">{item.product_name}</span><span className="ml-2 text-[10px] text-[var(--muted)]">{item.sku}</span></td><td className="px-5 py-3 text-right">{item.quantity}</td><td className="px-5 py-3 text-right">{item.received_quantity} / {item.quantity}</td><td className="px-5 py-3 text-right">{money.format(item.unit_cost_lkr)}</td><td className="px-5 py-3 text-right font-semibold">{money.format(item.unit_cost_lkr * item.quantity)}</td></tr>)}</tbody></table></div><footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] px-5 py-3 text-xs"><div className="flex items-center gap-4 text-[var(--muted)]">{order.expected_date && <span className="inline-flex items-center gap-1"><CalendarDays size={13} />Expected {new Date(`${order.expected_date}T00:00:00`).toLocaleDateString()}</span>}{order.notes && <span className="max-w-md truncate">{order.notes}</span>}</div><span className="font-semibold text-[var(--navy)]">Total {money.format(order.total_lkr)}</span></footer></article>)}</div> : <section className="rounded-2xl border border-dashed border-[var(--line)] bg-white px-6 py-14 text-center"><Truck size={22} className="mx-auto text-slate-400" /><h2 className="mt-3 text-sm font-semibold text-[var(--navy)]">No purchase orders yet</h2><p className="mt-1 text-xs text-[var(--muted)]">Create an order to track the stock you expect from suppliers.</p></section>}
    {modal && <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/40 p-4" role="dialog" aria-modal="true" aria-labelledby="po-modal-title"><form onSubmit={createOrder} className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl"><div className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--line)] bg-white px-5 py-4"><div><h2 id="po-modal-title" className="text-base font-semibold text-[var(--navy)]">New purchase order</h2><p className="mt-1 text-xs text-[var(--muted)]">Add the supplier and expected items</p></div><button type="button" onClick={() => setModal(false)} aria-label="Close dialog" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X size={18} /></button></div><div className="space-y-4 p-5"><div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-slate-600">Supplier<select required value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-normal">{activeSuppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name} · {supplier.lead_time_days} day lead</option>)}</select></label><label className="text-xs font-semibold text-slate-600">Expected delivery date<input type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-normal" /></label></div><div className="space-y-2"><div className="flex items-center justify-between"><h3 className="text-xs font-semibold text-slate-700">Order items</h3><button type="button" onClick={() => setLines((current) => [...current, { product_id: "", quantity: 1, unit_cost_lkr: 0 }])} className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--teal)]"><Plus size={13} /> Add item</button></div>{lines.map((line, index) => <div key={index} className="grid gap-2 rounded-xl border border-[var(--line)] p-3 sm:grid-cols-[minmax(0,1fr)_100px_140px_32px] sm:items-end"><label className="text-[10px] font-semibold text-slate-500">Product<select required value={line.product_id} onChange={(e) => setLines((current) => current.map((item, i) => i === index ? { ...item, product_id: e.target.value } : item))} className="mt-1 h-9 w-full rounded-lg border border-[var(--line)] bg-white px-2 text-xs font-normal"><option value="" disabled>Select product</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}</select></label><label className="text-[10px] font-semibold text-slate-500">Quantity<input required type="number" min={1} max={100000} step={1} value={line.quantity} onChange={(e) => setLines((current) => current.map((item, i) => i === index ? { ...item, quantity: Number(e.target.value) } : item))} className="mt-1 h-9 w-full rounded-lg border border-[var(--line)] px-2 text-xs font-normal" /></label><label className="text-[10px] font-semibold text-slate-500">Unit cost ({currency})<input required type="number" min={0} step="0.01" value={line.unit_cost_lkr} onChange={(e) => setLines((current) => current.map((item, i) => i === index ? { ...item, unit_cost_lkr: Number(e.target.value) } : item))} className="mt-1 h-9 w-full rounded-lg border border-[var(--line)] px-2 text-xs font-normal" /></label><button type="button" disabled={lines.length === 1} onClick={() => setLines((current) => current.filter((_, i) => i !== index))} aria-label="Remove item" className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-700 disabled:opacity-30"><X size={15} /></button></div>)}</div><label className="block text-xs font-semibold text-slate-600">Notes<textarea maxLength={1000} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="mt-1.5 w-full rounded-lg border border-[var(--line)] px-3 py-2 text-sm font-normal" /></label>{error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}<div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-4"><p className="text-sm font-semibold text-[var(--navy)]">Estimated order total: {money.format(toLkr(draftTotal))}</p><div className="flex gap-2"><button type="button" onClick={() => setModal(false)} className="h-9 rounded-lg border border-[var(--line)] px-3 text-xs font-semibold text-slate-600">Cancel</button><button disabled={busy || !activeSuppliers.length || !products.length || lines.some((line) => !line.product_id || line.quantity < 1)} className="h-9 rounded-lg bg-[var(--teal)] px-4 text-xs font-semibold text-white disabled:opacity-60">{busy ? "Saving…" : "Create order"}</button></div></div></div></form></div>}
    {receiving && <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/40 p-4" role="dialog" aria-modal="true" aria-labelledby="receive-modal-title"><form onSubmit={submitReceipt} className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl"><div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4"><div><h2 id="receive-modal-title" className="text-base font-semibold text-[var(--navy)]">Receive {receiving.order_number}</h2><p className="mt-1 text-xs text-[var(--muted)]">Enter quantities delivered now. Leave unavailable items at zero.</p></div><button type="button" onClick={() => setReceiving(null)} aria-label="Close dialog" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X size={18} /></button></div><div className="space-y-3 p-5">{receiving.items.map((item) => { const remaining = item.quantity - item.received_quantity; return <label key={item.product_id} className="grid grid-cols-[minmax(0,1fr)_100px] items-center gap-3 rounded-xl border border-[var(--line)] p-3 text-xs"><span className="min-w-0"><span className="block truncate font-semibold text-[var(--navy)]">{item.product_name}</span><span className="mt-1 block text-[var(--muted)]">{item.received_quantity} received · {remaining} remaining</span></span><input aria-label={`Quantity received for ${item.product_name}`} type="number" min={0} max={remaining} step={1} value={receiveQty[item.product_id] ?? 0} onChange={(e) => setReceiveQty((current) => ({ ...current, [item.product_id]: Number(e.target.value) }))} className="h-9 w-full rounded-lg border border-[var(--line)] px-2 text-right text-sm" /></label>; })}{error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}<div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setReceiving(null)} className="h-9 rounded-lg border border-[var(--line)] px-3 text-xs font-semibold text-slate-600">Cancel</button><button disabled={busy || !Object.values(receiveQty).some((qty) => qty > 0)} className="h-9 rounded-lg bg-[var(--teal)] px-4 text-xs font-semibold text-white disabled:opacity-60">{busy ? "Recording…" : "Record receipt"}</button></div></div></form></div>}
  </AppShell>;
}
