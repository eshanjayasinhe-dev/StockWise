import { Activity, ArrowRight, Boxes, ChartNoAxesCombined, CircleHelp, PackageSearch, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { ThemeToggle } from "@/components/theme-provider";

const highlights = [
  { icon: Boxes, title: "Inventory clarity", copy: "See stock quantities and low-stock items in one place." },
  { icon: ChartNoAxesCombined, title: "Useful business insight", copy: "Bring sales, stock and forecasting into a clear workflow." },
  { icon: ShieldCheck, title: "Traceable changes", copy: "Keep important inventory activity verifiable." },
];

export default function HomePage() {
  return (
    <main className="min-h-screen px-5 py-8 sm:px-8 lg:px-12">
      <header className="mx-auto flex max-w-7xl items-center justify-between">
        <Link href="/" className="flex items-center gap-3 font-semibold text-[var(--navy)]" aria-label="StockWise home">
          <span className="grid size-10 place-items-center rounded-xl bg-[var(--brand)] text-white"><Activity size={21} /></span>
          <span className="text-lg tracking-tight">StockWise</span>
        </Link>
        <div className="flex items-center gap-4"><a href="#overview" className="hidden text-sm font-medium text-[var(--muted)] hover:text-[var(--navy)] sm:block">How it works</a><ThemeToggle /></div>
      </header>

      <section className="mx-auto grid max-w-7xl items-center gap-12 py-20 lg:grid-cols-[1.05fr_0.95fr] lg:py-28">
        <div>
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-teal-100 bg-white px-3 py-1.5 text-xs font-semibold text-[var(--teal)]">
            <span className="size-2 rounded-full bg-[var(--emerald)]" /> Stock management, made clearer
          </div>
          <h1 className="max-w-2xl text-5xl font-semibold leading-[1.08] tracking-[-0.045em] text-[var(--navy)] sm:text-6xl">
            Know what you have. Plan what comes next.
          </h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-[var(--muted)] sm:text-lg">
            StockWise brings products, sales and inventory insights together so small businesses can make informed stock decisions.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <a href="/login" className="inline-flex h-12 items-center gap-2 rounded-xl bg-[var(--teal)] px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--teal)]">
              Sign in <ArrowRight size={17} />
            </a>
            <a href="/register" className="inline-flex h-12 items-center rounded-xl border border-[var(--line)] bg-white px-5 text-sm font-semibold text-[var(--navy)] transition hover:border-slate-300 hover:bg-slate-50">Create an account</a>
          </div>
          <p className="mt-4 text-xs text-[var(--muted)]">Your inventory data stays in your business workspace.</p>
        </div>

        <div className="relative rounded-[28px] border border-[var(--line)] bg-white p-5 shadow-[0_24px_70px_-45px_rgba(23,50,77,0.45)] sm:p-7">
          <div className="flex items-center justify-between border-b border-[var(--line)] pb-5">
            <div><p className="text-xs font-medium text-[var(--muted)]">Example, not your data</p><h2 className="mt-1 text-lg font-semibold text-[var(--navy)]">Your inventory overview</h2></div>
            <span className="rounded-lg bg-teal-50 p-2.5 text-[var(--teal)]"><PackageSearch size={20} /></span>
          </div>
          <div className="grid grid-cols-2 gap-3 py-5">
            {["Products", "Stock status", "Sales", "Forecasts"].map((label) => <div key={label} className="rounded-2xl border border-[var(--line)] bg-slate-50/70 p-4"><p className="text-xs text-[var(--muted)]">{label}</p><div className="mt-3 flex h-10 items-end gap-1" aria-hidden="true">{[40, 65, 50, 80, 60, 95].map((v, n) => <i key={n} className="bar flex-1 rounded-t bg-[var(--teal)]" style={{ height: `${v}%`, opacity: 0.45 + n / 12 }} />)}</div></div>)}
          </div>
          <div className="flex items-start gap-3 rounded-2xl bg-[var(--surface-muted)] p-4">
            <span className="mt-0.5 rounded-lg bg-white p-2 text-[var(--teal)]"><CircleHelp size={17} /></span>
            <div><p className="text-sm font-semibold text-[var(--navy)]">Designed around real stock activity</p><p className="mt-1 text-xs leading-5 text-[var(--muted)]">Sales and stock changes feed alerts, reports and demand planning.</p></div>
          </div>
        </div>
      </section>

      <section id="overview" className="mx-auto max-w-7xl border-t border-[var(--line)] py-10">
        <div className="grid gap-4 md:grid-cols-3">
          {highlights.map(({ icon: Icon, title, copy }) => <article key={title} className="rounded-2xl border border-[var(--line)] bg-white p-5"><span className="inline-flex rounded-xl bg-teal-50 p-2.5 text-[var(--teal)]"><Icon size={19} /></span><h3 className="mt-4 text-sm font-semibold text-[var(--navy)]">{title}</h3><p className="mt-2 text-sm leading-6 text-[var(--muted)]">{copy}</p></article>)}
        </div>
      </section>
      <footer className="mx-auto max-w-7xl border-t border-[var(--line)] py-6 text-xs text-[var(--muted)]">StockWise · Smart Inventory Management System</footer>
    </main>
  );
}

