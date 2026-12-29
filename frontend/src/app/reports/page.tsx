"use client";

import { useState } from "react";
import { Analytics } from "@/components/analytics";
import { AppShell } from "@/components/app-shell";
import { PowerBIReport } from "@/components/powerbi-report";
import { apiBase, toLocalInput } from "@/lib/api";
import { BarChart3, Download, FileSpreadsheet, FileText } from "lucide-react";

export default function ReportsPage() {
  const now = new Date();
  const [kind, setKind] = useState("sales");
  const [format, setFormat] = useState("xlsx");
  const [startDate, setStartDate] = useState(toLocalInput(new Date(now.getFullYear(), now.getMonth(), 1)).slice(0, 10));
  const [endDate, setEndDate] = useState(toLocalInput(now).slice(0, 10));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function exportReport() {
    setBusy(true); setError("");
    const params = new URLSearchParams({ kind, format, start_date: startDate, end_date: endDate, tz_offset: String(-new Date().getTimezoneOffset()) });
    try {
      const response = await fetch(`${apiBase}/api/reports/export?${params}`, { credentials: "include" });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(typeof body.detail === "string" ? body.detail : "Report export failed.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a"); anchor.href = url; anchor.download = `stockwise-${kind}-report.${format}`; anchor.click();
      URL.revokeObjectURL(url);
    } catch (err) { setError(err instanceof Error ? err.message : "Report export failed."); }
    finally { setBusy(false); }
  }

  return <AppShell title="Reports & analytics" description="Business Intelligence and downloadable reports">
    <Analytics from={startDate} to={endDate} />
    <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6"><div className="flex items-start gap-3"><span className="rounded-xl bg-teal-50 p-2.5 text-[var(--teal)]"><BarChart3 size={19} /></span><div><h2 className="text-sm font-semibold text-[var(--navy)]">Power BI business dashboard</h2><p className="mt-1 text-xs leading-5 text-[var(--muted)]">Reports are embedded using a short-lived token issued by the backend. Access is restricted to owners and managers.</p></div></div><div className="mt-5"><PowerBIReport /></div></section>
    <section className="mt-5 rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6"><div className="flex items-center gap-3"><span className="rounded-xl bg-slate-100 p-2.5 text-slate-600"><FileSpreadsheet size={18} /></span><div><h2 className="text-sm font-semibold text-[var(--navy)]">Export a report</h2><p className="mt-1 text-xs text-[var(--muted)]">Download saved StockWise records as Excel or PDF.</p></div></div><div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><label className="text-xs font-semibold text-slate-600">Report type<select value={kind} onChange={(e) => setKind(e.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-normal"><option value="sales">Sales</option><option value="inventory">Inventory snapshot</option></select></label><label className="text-xs font-semibold text-slate-600">Format<select value={format} onChange={(e) => setFormat(e.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-normal"><option value="xlsx">Excel workbook</option><option value="pdf">PDF document</option></select></label><label className="text-xs font-semibold text-slate-600">From<input type="date" value={startDate} max={endDate} onChange={(e) => setStartDate(e.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-normal" /></label><label className="text-xs font-semibold text-slate-600">To<input type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-normal" /></label></div>{error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}<button onClick={() => void exportReport()} disabled={busy} className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--navy)] px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60">{format === "pdf" ? <FileText size={16} /> : <Download size={16} />}{busy ? "Preparing…" : `Export ${kind} report`}</button></section>
  </AppShell>;
}

