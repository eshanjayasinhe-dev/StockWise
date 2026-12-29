"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { RichText } from "@/components/rich-text";
import { api } from "@/lib/api";
import { Bot, MessageCircle, Send, Sparkles, UserRound } from "lucide-react";

type Message = { role: "user" | "assistant"; text: string };

export default function AssistantPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages, busy]);
  async function send(event: FormEvent) {
    event.preventDefault(); const text = question.trim(); if (!text || busy) return;
    setMessages((current) => [...current, { role: "user", text }]); setQuestion(""); setError(""); setBusy(true);
    try { const result = await api<{ answer: string }>("/api/assistant/ask", { method: "POST", body: JSON.stringify({ question: text }) }); setMessages((current) => [...current, { role: "assistant", text: result.answer }]); }
    catch (err) { setError(err instanceof Error ? err.message : "The assistant could not respond."); }
    finally { setBusy(false); }
  }
  return <AppShell title="AI assistant" description="Inventory guidance grounded in your saved business data">
    <section className="mx-auto flex min-h-[calc(100vh-190px)] max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-white"><div className="flex items-center gap-3 border-b border-[var(--line)] px-5 py-4"><span className="rounded-xl bg-teal-50 p-2.5 text-[var(--teal)]"><Sparkles size={18} /></span><div><h2 className="text-sm font-semibold text-[var(--navy)]">StockWise assistant</h2><p className="mt-1 text-xs text-[var(--muted)]">Advice and navigation help based on the records you can access.</p></div></div><div className="flex-1 space-y-4 overflow-y-auto bg-slate-50/50 p-4 sm:p-6">{messages.length === 0 && <div className="mx-auto max-w-md py-12 text-center"><span className="mx-auto grid size-12 place-items-center rounded-2xl bg-white text-[var(--teal)] shadow-sm"><MessageCircle size={20} /></span><h3 className="mt-4 text-sm font-semibold text-[var(--navy)]">What would you like to know?</h3><p className="mt-2 text-xs leading-5 text-[var(--muted)]">Ask about low-stock items, stock decisions, or how to use a StockWise page.</p><button onClick={() => setQuestion("Which products are currently at or below their minimum stock level?")} className="mt-5 rounded-xl border border-[var(--line)] bg-white px-3 py-2 text-left text-xs text-slate-600 hover:border-teal-200">Show products at low stock</button>{["What should I restock first?", "How do I record a sale?"].map((q) => <button key={q} onClick={() => setQuestion(q)} className="ml-2 mt-2 rounded-xl border border-[var(--line)] bg-white px-3 py-2 text-xs">{q}</button>)}</div>}{messages.map((message, index) => <div key={`${index}-${message.role}`} className={`flex gap-3 ${message.role === "user" ? "justify-end" : "justify-start"}`}>{message.role === "assistant" && <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-teal-50 text-[var(--teal)]"><Bot size={16} /></span>}<div className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-6 ${message.role === "user" ? "bg-[var(--navy)] text-white" : "border border-[var(--line)] bg-white text-slate-700"}`}><RichText text={message.text} /></div>{message.role === "user" && <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-slate-200 text-slate-600"><UserRound size={15} /></span>}</div>)}{busy && <div className="flex items-center gap-3 text-xs text-[var(--muted)]"><span className="grid size-8 place-items-center rounded-full bg-teal-50 text-[var(--teal)]"><Bot size={16} /></span>Checking your workspace data…</div>}{error && <p role="alert" className="ml-11 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">{error}</p>}<div ref={endRef} /></div><form onSubmit={send} className="flex items-end gap-3 border-t border-[var(--line)] bg-white p-4"><textarea value={question} onChange={(e) => setQuestion(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} rows={1} maxLength={2000} placeholder="Ask about inventory or StockWise…" className="max-h-32 min-h-11 flex-1 resize-y rounded-xl border border-[var(--line)] px-3.5 py-3 text-sm outline-none placeholder:text-slate-400 focus:border-[var(--teal)]" /><button disabled={busy || !question.trim()} aria-label="Send message" className="grid size-11 shrink-0 place-items-center rounded-xl bg-[var(--teal)] text-white hover:bg-teal-800 disabled:opacity-50"><Send size={16} /></button></form></section>
    <p className="mx-auto mt-3 max-w-4xl text-[11px] leading-5 text-[var(--muted)]">AI answers can be mistaken. Verify advice against your records before making business decisions.</p>
  </AppShell>;
}

