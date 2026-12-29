"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { api } from "@/lib/api";

type EmbedInfo = { report_id: string; embed_url: string; embed_token: string; expiration?: string };
const PowerBIEmbedClient = dynamic(() => import("@/components/powerbi-embed-client"), { ssr: false });

export function PowerBIReport() {
  const [info, setInfo] = useState<EmbedInfo | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void api<EmbedInfo>("/api/reports/powerbi/embed").then(setInfo).catch((err) => setError(err instanceof Error ? err.message : "Power BI is unavailable.")).finally(() => setLoading(false));
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  if (loading) return <div className="grid h-64 place-items-center text-sm text-[var(--muted)]">Connecting to Power BI…</div>;
  if (!info) return <div className="rounded-xl border border-dashed border-[var(--line)] bg-slate-50 px-5 py-10 text-center"><p className="text-sm font-semibold text-[var(--navy)]">Power BI report is not available</p><p className="mx-auto mt-2 max-w-lg text-xs leading-5 text-[var(--muted)]">{error || "Configure the Power BI service principal, workspace and report in the backend environment."}</p></div>;

  return <div className="min-h-[560px] overflow-hidden rounded-xl border border-[var(--line)]"><PowerBIEmbedClient info={info} /></div>;
}

