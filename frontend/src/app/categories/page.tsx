"use client";

import { FormEvent, useEffect, useState } from "react";
import { confirmAction } from "@/lib/confirm";
import { AppShell } from "@/components/app-shell";
import { api } from "@/lib/api";
import { FolderTree, Plus, Save, Trash2 } from "lucide-react";

type Category = { id: string; name: string; description: string; created_at: string };

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function refresh() {
    try { setCategories(await api<Category[]>("/api/categories")); setError(""); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not load categories."); }
  }
  useEffect(() => { const timer = window.setTimeout(() => { void refresh(); }, 0); return () => window.clearTimeout(timer); }, []);
  async function create(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try { await api<Category>("/api/categories", { method: "POST", body: JSON.stringify({ name, description }) }); setName(""); setDescription(""); await refresh(); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not create category."); }
    finally { setBusy(false); }
  }
  async function update(item: Category, changes: Partial<Category>) {
    setError("");
    try { await api<Category>(`/api/categories/${item.id}`, { method: "PATCH", body: JSON.stringify(changes) }); await refresh(); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not update category."); }
  }
  async function remove(item: Category) {
    if (!(await confirmAction(`Delete the ${item.name} category?`, "Delete category"))) return;
    setError("");
    try { await api<void>(`/api/categories/${item.id}`, { method: "DELETE" }); await refresh(); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not delete category."); }
  }
  return <AppShell title="Categories" description="Keep your products grouped with clear, reusable categories">
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <section className="overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
        <div className="flex items-center gap-3 border-b border-[var(--line)] px-5 py-4"><span className="rounded-xl bg-teal-50 p-2.5 text-[var(--teal)]"><FolderTree size={18} /></span><div><h2 className="text-sm font-semibold text-[var(--navy)]">Product categories</h2><p className="mt-1 text-xs text-[var(--muted)]">{categories.length} categories in this workspace</p></div></div>
        {error && <p role="alert" className="m-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{error}</p>}
        {categories.length ? <div className="divide-y divide-[var(--line)]">{categories.map((item) => { const legacy = item.id.startsWith("legacy-"); return <CategoryRow key={item.id} category={item} legacy={legacy} onSave={update} onDelete={remove} />; })}</div> : <div className="px-5 py-12 text-center"><FolderTree size={22} className="mx-auto text-slate-400"/><p className="mt-3 text-sm font-semibold text-[var(--navy)]">No categories yet</p><p className="mt-1 text-xs text-[var(--muted)]">Create one to organize your inventory.</p></div>}
      </section>
      <form onSubmit={create} className="h-fit rounded-2xl border border-[var(--line)] bg-white p-5"><h2 className="text-sm font-semibold text-[var(--navy)]">Add a category</h2><p className="mt-1 text-xs text-[var(--muted)]">New categories are available in product forms.</p><label className="mt-5 block text-xs font-semibold text-slate-600">Name<input required minLength={2} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} placeholder="For example: Pantry" className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-normal outline-none focus:border-[var(--teal)]" /></label><label className="mt-4 block text-xs font-semibold text-slate-600">Description <span className="font-normal text-slate-400">(optional)</span><textarea maxLength={240} value={description} onChange={(event) => setDescription(event.target.value)} rows={3} placeholder="What belongs in this category?" className="mt-1.5 w-full resize-y rounded-lg border border-[var(--line)] px-3 py-2 text-sm font-normal outline-none focus:border-[var(--teal)]" /></label><button disabled={busy} className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[var(--teal)] px-4 text-sm font-semibold text-white disabled:opacity-60"><Plus size={16} />{busy ? "Adding…" : "Add category"}</button></form>
    </div>
  </AppShell>;
}

function CategoryRow({ category, legacy, onSave, onDelete }: { category: Category; legacy: boolean; onSave: (category: Category, changes: Partial<Category>) => Promise<void>; onDelete: (category: Category) => Promise<void> }) {
  const [name, setName] = useState(category.name);
  const [description, setDescription] = useState(category.description);
  const [busy, setBusy] = useState(false);
  return <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center"><div className="grid size-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-xs font-bold text-[var(--navy)]">{category.name.slice(0, 1).toUpperCase()}</div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><input disabled={legacy} aria-label="Category name" value={name} onChange={(event) => setName(event.target.value)} className="h-9 min-w-32 rounded-lg border border-transparent px-2 text-sm font-semibold text-[var(--navy)] outline-none focus:border-[var(--line)] disabled:cursor-default"/><span className="text-[11px] text-[var(--muted)]">{legacy ? "Existing product category" : "Editable"}</span></div>{legacy ? <p className="px-2 text-xs text-[var(--muted)]">Currently used on existing products. Add it above to manage it.</p> : <input aria-label="Category description" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Add a short description" className="mt-1 h-7 w-full rounded-lg border border-transparent px-2 text-xs text-slate-600 outline-none focus:border-[var(--line)]"/>}</div>{!legacy && <div className="flex justify-end gap-2"><button disabled={busy || !name.trim()} onClick={async () => { setBusy(true); await onSave(category, { name: name.trim(), description }); setBusy(false); }} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--line)] px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"><Save size={13}/>Save</button><button disabled={busy} onClick={async () => { setBusy(true); await onDelete(category); setBusy(false); }} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-100 px-2.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"><Trash2 size={13}/>Delete</button></div>}</div>;
}
