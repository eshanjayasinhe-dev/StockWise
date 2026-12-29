"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { RichText } from "@/components/rich-text";
import { api } from "@/lib/api";
import { Bot, MessageCircle, Minimize2, Send, Sparkles, Trash2, X } from "lucide-react";

type Message = { role: "user" | "assistant"; text: string };
const historyKey = "stockwise-assistant-history";
const suggestions = [
  "Low-stock items?",
  "What should I restock?",
  "How do I record a sale?",
];

function readHistory(key: string): Message[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is Message => item && (item.role === "user" || item.role === "assistant") && typeof item.text === "string");
  } catch { return []; }
}

export function AssistantWidget({ userId }: { userId: string }) {
  const key = `${historyKey}:${userId}`;
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>(() => typeof window === "undefined" ? [] : readHistory(key));
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const widgetRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages, busy, open]);
  useEffect(() => { window.localStorage.setItem(key, JSON.stringify(messages)); }, [key, messages]);
  useEffect(() => {
    if (!open) return;
    function closeOnEscape(event: KeyboardEvent) { if (event.key === "Escape") setOpen(false); }
    function closeOnOutsidePointer(event: PointerEvent) {
      if (event.target instanceof Node && !widgetRef.current?.contains(event.target)) setOpen(false);
    }
    window.addEventListener("keydown", closeOnEscape);
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => { window.removeEventListener("keydown", closeOnEscape); document.removeEventListener("pointerdown", closeOnOutsidePointer); };
  }, [open]);

  async function send(event: FormEvent) {
    event.preventDefault();
    const text = question.trim();
    if (!text || busy) return;
    setMessages((current) => [...current, { role: "user", text }]);
    setQuestion(""); setError(""); setBusy(true);
    try {
      const result = await api<{ answer: string }>("/api/assistant/ask", { method: "POST", body: JSON.stringify({ question: text }) });
      setMessages((current) => [...current, { role: "assistant", text: result.answer }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The assistant could not respond.");
    } finally { setBusy(false); }
  }

  return <div ref={widgetRef} className="fixed bottom-5 right-5 z-[70] flex flex-col items-end gap-3 sm:bottom-6 sm:right-6">
    {open && <section id="assistant-widget" role="dialog" aria-modal="false" aria-labelledby="assistant-widget-title" className="flex h-[min(500px,calc(100dvh-6rem))] max-h-[65dvh] w-[min(340px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] shadow-2xl shadow-slate-950/20">
      <header className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3.5"><div className="flex min-w-0 items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-[var(--teal)]"><Sparkles size={18}/></span><div className="min-w-0"><h2 id="assistant-widget-title" className="truncate text-sm font-semibold text-[var(--navy)]">StockWise assistant</h2><p className="mt-0.5 truncate text-[11px] text-[var(--muted)]">Ask about stock or using the app</p></div></div><div className="flex shrink-0 items-center gap-1"><button type="button" onClick={() => { setMessages([]); setQuestion(""); setError(""); window.localStorage.removeItem(key); }} disabled={!messages.length || busy} aria-label="Delete chat history" title="Delete chat history" className="grid size-8 place-items-center rounded-lg text-[var(--muted)] hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"><Trash2 size={15}/></button><button onClick={() => setOpen(false)} aria-label="Close assistant" className="grid size-8 place-items-center rounded-lg text-[var(--muted)] hover:bg-slate-100"><Minimize2 size={16}/></button></div></header>
      <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/50 p-3.5">
        {messages.length === 0 && <div className="py-3 text-center"><span className="mx-auto grid size-9 place-items-center rounded-xl bg-[var(--surface)] text-[var(--teal)] shadow-sm"><MessageCircle size={17}/></span><h3 className="mt-2.5 text-sm font-semibold text-[var(--navy)]">How can I help?</h3><p className="mx-auto mt-1 max-w-[270px] text-xs leading-5 text-[var(--muted)]">Try one of these or write your own.</p><div className="mx-auto mt-3 flex max-w-[280px] flex-wrap justify-center gap-1.5">{suggestions.map((suggestion) => <button key={suggestion} onClick={() => setQuestion(suggestion)} className="rounded-full border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-[9px] leading-3 text-[var(--ink)] transition hover:border-[var(--teal)] hover:bg-teal-50">{suggestion}</button>)}</div></div>}
        {messages.map((message, index) => <div key={`${index}-${message.role}`} className={`flex gap-2 ${message.role === "user" ? "justify-end" : "justify-start"}`}>{message.role === "assistant" && <span className="mt-1 grid size-7 shrink-0 place-items-center rounded-full bg-teal-50 text-[var(--teal)]"><Bot size={14}/></span>}<p className={`max-w-[84%] rounded-2xl px-3 py-2.5 text-xs leading-5 ${message.role === "user" ? "bg-[var(--brand)] text-white" : "border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)]"}`}><RichText text={message.text} /></p></div>)}
        {busy && <div className="flex items-center gap-2 text-xs text-[var(--muted)]"><span className="grid size-7 place-items-center rounded-full bg-teal-50 text-[var(--teal)]"><Bot size={14}/></span>Thinking…</div>}
        {error && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-900">{error}</p>}
        <div ref={endRef}/>
      </div>
      <form onSubmit={send} className="flex items-end gap-2 border-t border-[var(--line)] bg-[var(--surface)] p-3"><textarea aria-label="Message the assistant" value={question} onChange={(event) => setQuestion(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} rows={1} maxLength={2000} placeholder="Type a message…" className="max-h-24 min-h-10 flex-1 resize-y rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--ink)] outline-none placeholder:text-slate-400 focus:border-[var(--teal)]"/><button disabled={busy || !question.trim()} aria-label="Send message" className="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--teal)] text-white hover:bg-teal-800 disabled:opacity-50"><Send size={15}/></button></form>
    </section>}
    <button onClick={() => setOpen((current) => !current)} aria-expanded={open} aria-controls="assistant-widget" aria-label={open ? "Close StockWise assistant" : "Open StockWise assistant"} title={open ? "Close chat" : "Ask StockWise"} className="grid size-11 place-items-center rounded-full bg-[var(--teal)] text-white shadow-lg shadow-teal-950/20 transition hover:-translate-y-0.5 hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--teal)]">{open ? <X size={18}/> : <MessageCircle size={19}/>}</button>
  </div>;
}
