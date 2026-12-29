"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Boxes, LoaderCircle } from "lucide-react";
import Link from "next/link";

import { login, register } from "@/lib/api";
import { isStrongPassword } from "@/lib/password";
import { PasswordField, PasswordRules } from "@/components/password-field";
import { ThemeToggle } from "@/components/theme-provider";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isRegister = mode === "register";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isRegister && !isStrongPassword(password)) {
      setError("Choose a password that meets all the requirements below.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (isRegister) await register(name, email, password);
      else await login(email, password);
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen bg-white lg:grid-cols-[1fr_0.9fr]">
      <section className="flex flex-col px-6 py-7 sm:px-10 lg:px-16">
        <div className="flex items-center justify-between"><Link href="/" className="flex w-fit items-center gap-3 font-semibold text-[var(--navy)]"><span className="grid size-9 place-items-center rounded-xl bg-[var(--brand)] text-white"><Boxes size={18} /></span>StockWise</Link><ThemeToggle compact /></div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-12">
          <Link href="/" className="mb-8 inline-flex w-fit items-center gap-2 text-sm text-[var(--muted)] hover:text-[var(--navy)]"><ArrowLeft size={15} /> Back to home</Link>
          <p className="text-sm font-semibold text-[var(--teal)]">Welcome to StockWise</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--navy)]">{isRegister ? "Create your account" : "Sign in to your workspace"}</h1>
          <p className="mt-3 text-sm leading-6 text-[var(--muted)]">{isRegister ? "Your workspace access is based on your assigned role. Owners manage team roles and permissions." : "Use the email and password associated with your account."}</p>
          <form onSubmit={submit} className="mt-8 space-y-5">
            {isRegister && <label className="block text-sm font-medium text-slate-700">Full name<input required minLength={2} maxLength={100} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[var(--line)] px-3.5 outline-none transition placeholder:text-slate-400 focus:border-[var(--teal)] focus:ring-4 focus:ring-teal-50" placeholder="Your name" /></label>}
            <label className="block text-sm font-medium text-slate-700">Email address<input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[var(--line)] px-3.5 outline-none transition placeholder:text-slate-400 focus:border-[var(--teal)] focus:ring-4 focus:ring-teal-50" placeholder="you@business.com" /></label>
            <div><PasswordField label="Password" value={password} onChange={setPassword} autoComplete={isRegister ? "new-password" : "current-password"} required placeholder={isRegister ? "Create a strong password" : "Enter your password"} />{isRegister && <PasswordRules value={password} />}</div>
            {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700">{error}</p>}
            <button disabled={busy} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--teal)] px-4 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:cursor-wait disabled:opacity-70">{busy ? <LoaderCircle className="animate-spin" size={17} /> : <>{isRegister ? "Create account" : "Sign in"}<ArrowRight size={16} /></>}</button>
          </form>
          <p className="mt-6 text-center text-sm text-[var(--muted)]">{isRegister ? "Already have an account?" : "New to StockWise?"} <Link className="font-semibold text-[var(--teal)] hover:underline" href={isRegister ? "/login" : "/register"}>{isRegister ? "Sign in" : "Create an account"}</Link></p>
        </div>
      </section>
      <aside className="relative hidden overflow-hidden bg-[var(--brand)] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-28 -top-20 size-96 rounded-full border border-white/10" /><div className="absolute -right-12 -top-4 size-64 rounded-full border border-white/10" />
        <div className="relative mt-28 max-w-lg"><div className="mb-6 inline-flex rounded-2xl bg-white/10 p-3 text-teal-200"><Boxes size={23} /></div><h2 className="text-4xl font-semibold leading-tight tracking-tight">A clearer view of your stock starts here.</h2><p className="mt-5 max-w-md leading-7 text-blue-100/75">Keep inventory movements visible, spot low stock sooner and make decisions with your business data.</p><div className="mt-10 max-w-sm space-y-4 rounded-2xl border border-white/10 bg-white/5 p-5" aria-hidden="true"><p className="text-xs text-blue-100/70">Example stock levels</p>{[["Rice 5 kg", 80], ["Cooking oil", 22], ["Tea 400 g", 58]].map(([name, v]) => <div key={name} className="text-sm">{name}<span className="gauge wide"><i style={{ width: `${v}%`, background: Number(v) < 30 ? "var(--amber)" : "#7ea6f5" }} /></span></div>)}</div></div>
        <p className="relative text-xs text-blue-100/60">StockWise · Smart Inventory Management System</p>
      </aside>
    </main>
  );
}

