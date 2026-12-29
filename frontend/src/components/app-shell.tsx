"use client";

import { PropsWithChildren, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Activity, Bell, Boxes, ChartNoAxesCombined, ClipboardList, LayoutDashboard, LogOut, Menu, Package, Settings2, Users, X, Landmark, BellRing, ShoppingBasket, Tags, CircleAlert, Trash2 } from "lucide-react";

import { api, ApiError, getMe, logout, User } from "@/lib/api";
import { ThemeToggle } from "@/components/theme-provider";
import { AssistantWidget } from "@/components/assistant-widget";
import { CurrencySelector } from "@/components/currency-provider";

const navigation = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, section: "WORKSPACE" },
  { href: "/inventory", label: "Inventory", icon: Package, section: "WORKSPACE" },
  { href: "/sales", label: "Sales", icon: ClipboardList, section: "WORKSPACE" },
  { href: "/purchase-orders", label: "Purchase orders", icon: ShoppingBasket, section: "WORKSPACE", restricted: true },
  { href: "/notifications", label: "Notifications", icon: BellRing, section: "WORKSPACE" },
  { href: "/forecasting", label: "Forecasting", icon: ChartNoAxesCombined, section: "INSIGHTS", restricted: true },
  { href: "/recommendations", label: "Stock suggestions", icon: ShoppingBasket, section: "INSIGHTS", restricted: true },
  { href: "/reports", label: "Reports & analytics", icon: Activity, section: "INSIGHTS", restricted: true },
  { href: "/blockchain", label: "Activity ledger", icon: Landmark, section: "INSIGHTS", restricted: true },
  { href: "/users", label: "User accounts", icon: Users, section: "MANAGE", ownerOnly: true },
  { href: "/suppliers", label: "Suppliers", icon: Boxes, section: "MANAGE", restricted: true },
  { href: "/categories", label: "Categories", icon: Tags, section: "MANAGE", restricted: true },
];
type StockNotification = { id: string; product_id: string; product_name: string; quantity: number; minimum_quantity: number; read: boolean; created_at: string };
type NotificationToast = { count: number; productName: string; quantity: number; minimum: number };
const seenNotificationsKey = "stockwise-notification-popups";

let cachedUser: User | null = null;

export function AppShell({ children, title, description }: PropsWithChildren<{ title: string; description?: string }>) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(cachedUser);
  const [unread, setUnread] = useState(0);
  const [collapsed, setCollapsed] = useState(() => typeof window !== "undefined" && window.localStorage.getItem("stockwise-nav") === "1");
  const [offline, setOffline] = useState(false);
  const [notificationToast, setNotificationToast] = useState<NotificationToast | null>(null);
  const [notificationRows, setNotificationRows] = useState<StockNotification[]>([]);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [notificationBusy, setNotificationBusy] = useState(false);
  const [notificationError, setNotificationError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [loading, setLoading] = useState(!cachedUser);
  const navigationRef = useRef<HTMLElement>(null);
  const notificationRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    getMe().then((me) => { cachedUser = me; if (active) setUser(me); }).catch((err) => { if (err instanceof ApiError && err.status === 401) { cachedUser = null; router.replace("/login"); } else if (active) setOffline(true); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [router]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    let checking = false;
    let seen: Set<string>;
    try { seen = new Set<string>(JSON.parse(window.sessionStorage.getItem(seenNotificationsKey) ?? "[]")); }
    catch { seen = new Set<string>(); }
    async function checkNotifications() {
      if (checking) return;
      checking = true;
      try {
        const rows = await api<StockNotification[]>("/api/notifications");
        if (!active) return;
        setNotificationRows(rows);
        const unreadRows = rows.filter((row) => !row.read);
        const fresh = unreadRows.filter((row) => !seen.has(`${row.id}:${row.quantity}:${row.minimum_quantity}`));
        setUnread(unreadRows.length);
        if (fresh.length) {
          const latest = fresh[0];
          setNotificationToast({ count: fresh.length, productName: latest.product_name || "Product", quantity: latest.quantity, minimum: latest.minimum_quantity });
        }
        unreadRows.forEach((row) => seen.add(`${row.id}:${row.quantity}:${row.minimum_quantity}`));
        window.sessionStorage.setItem(seenNotificationsKey, JSON.stringify([...seen].slice(-200)));
      } catch { /* The notifications page reports API errors directly. */ }
      finally { checking = false; }
    }
    void checkNotifications();
    const interval = window.setInterval(() => { void checkNotifications(); }, 12000);
    return () => { active = false; window.clearInterval(interval); };
  }, [user]);

  useEffect(() => {
    if (!notificationOpen) return;
    function closeOnOutside(event: PointerEvent) {
      if (event.target instanceof Node && !notificationRef.current?.contains(event.target)) setNotificationOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) { if (event.key === "Escape") setNotificationOpen(false); }
    document.addEventListener("pointerdown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => { document.removeEventListener("pointerdown", closeOnOutside); document.removeEventListener("keydown", closeOnEscape); };
  }, [notificationOpen]);

  useEffect(() => {
    if (!notificationToast) return;
    const timeout = window.setTimeout(() => setNotificationToast(null), 8000);
    return () => window.clearTimeout(timeout);
  }, [notificationToast]);

  useLayoutEffect(() => {
    if (loading || !user) return;
    const savedPosition = Number(window.sessionStorage.getItem("stockwise-sidebar-scroll") ?? 0);
    navigationRef.current?.scrollTo({ top: savedPosition });
  }, [loading, user]);

  async function signOut() {
    try { await logout(); } finally { cachedUser = null; router.replace("/login"); }
  }

  async function markAllNotificationsRead() {
    const unreadRows = notificationRows.filter((row) => !row.read);
    if (!unreadRows.length) return;
    setNotificationBusy(true); setNotificationError("");
    try {
      await Promise.all(unreadRows.map((row) => api<void>(`/api/notifications/${row.id}/read`, { method: "POST" })));
      setNotificationRows((rows) => rows.map((row) => ({ ...row, read: true })));
      setUnread(0);
    } catch (err) { setNotificationError(err instanceof Error ? err.message : "Could not mark notifications as read."); }
    finally { setNotificationBusy(false); }
  }

  async function clearHeaderNotifications() {
    if (!notificationRows.length) return;
    setNotificationBusy(true); setNotificationError("");
    try {
      await api<void>("/api/notifications", { method: "DELETE" });
      setNotificationRows([]); setUnread(0); setNotificationOpen(false); setNotificationToast(null);
    } catch (err) { setNotificationError(err instanceof Error ? err.message : "Could not clear notifications."); }
    finally { setNotificationBusy(false); }
  }

  async function openHeaderNotification(row: StockNotification) {
    if (!row.read) {
      try {
        await api<void>(`/api/notifications/${row.id}/read`, { method: "POST" });
        setNotificationRows((rows) => rows.map((item) => item.id === row.id ? { ...item, read: true } : item));
        setUnread((count) => Math.max(0, count - 1));
      } catch (err) { setNotificationError(err instanceof Error ? err.message : "Could not update notification."); }
    }
    setNotificationOpen(false);
    router.push("/inventory");
  }

  if (offline && !user) return <main className="grid min-h-screen place-items-center p-6 text-center"><div><p className="font-semibold">StockWise can’t reach the server</p><p className="mt-1 text-sm text-[var(--muted)]">Check that the API is running, then try again.</p><button onClick={() => window.location.reload()} className="mt-4 rounded-lg bg-[var(--teal)] px-4 py-2 text-sm font-semibold text-white">Try again</button></div></main>;
  if (loading || !user) return <main className="grid min-h-screen place-items-center text-sm text-[var(--muted)]">Loading your workspace…</main>;

  return (
    <div className="min-h-screen bg-[var(--canvas)]" data-collapsed={collapsed}>
      {menuOpen && <button aria-label="Close navigation" onClick={() => setMenuOpen(false)} className="fixed inset-0 z-40 bg-slate-950/30 lg:hidden" />}
      <aside className={`fixed inset-y-0 left-0 z-50 flex w-[260px] flex-col bg-[var(--brand)] px-4 py-5 text-white transition-transform lg:translate-x-0 ${menuOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex items-center justify-between px-2"><Link href="/dashboard" className="flex items-center gap-3 font-semibold"><span className="grid size-9 place-items-center rounded-xl bg-white/10"><Boxes size={19} /></span><span className="tracking-tight">StockWise</span></Link><button onClick={() => setMenuOpen(false)} className="rounded-lg p-2 text-white/60 hover:bg-white/10 lg:hidden" aria-label="Close menu"><X size={19} /></button></div>
        <nav ref={navigationRef} onScroll={(event) => window.sessionStorage.setItem("stockwise-sidebar-scroll", String(event.currentTarget.scrollTop))} className="mt-7 flex-1 space-y-6 overflow-y-auto">
          {["WORKSPACE", "INSIGHTS", "MANAGE"].map((section) => {
            const sectionItems = navigation.filter((item) => item.section === section && !(item.ownerOnly && user.role !== "owner") && !(item.restricted && user.role === "employee"));
            if (!sectionItems.length) return null;
            return <div key={section}><p className="mb-2 px-3 text-xs font-medium text-blue-100/50">{section.charAt(0) + section.slice(1).toLowerCase()}</p><div className="space-y-1">{sectionItems.map((item) => {
            if ((item.ownerOnly && user.role !== "owner") || (item.restricted && user.role === "employee")) return null;
            const active = pathname === item.href;
            return <Link key={item.href} href={item.href} title={item.label} scroll={false} onClick={() => { window.sessionStorage.setItem("stockwise-sidebar-scroll", String(navigationRef.current?.scrollTop ?? 0)); setMenuOpen(false); }} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm ${active ? "bg-[var(--teal)] font-semibold text-white shadow-md shadow-black/20" : "text-blue-50/75 hover:bg-white/10 hover:text-white"}`}><item.icon size={17} strokeWidth={active ? 2.2 : 1.8} /><span className="nav-label">{item.label}</span></Link>;
          })}</div></div>;
          })}
        </nav>
        <div className="border-t border-white/10 pt-4"><button onClick={signOut} title="Sign out" aria-label="Sign out" className="sidebar-signout flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-blue-50/70 transition hover:bg-white/10 hover:text-white"><LogOut size={17} /><span className="sidebar-signout-label">Sign out</span></button><Link href="/account" className="mt-3 flex items-center gap-3 rounded-xl bg-white/5 p-3 hover:bg-white/10"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-teal-100 text-xs font-bold text-[var(--navy)]">{user.name.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase()}</span><div className="min-w-0"><p className="truncate text-xs font-semibold">{user.name}</p><p className="mt-0.5 truncate text-[10px] capitalize text-blue-100/55">{user.role}</p></div><Settings2 size={16} className="ml-auto text-blue-100/50" /></Link></div>
      </aside>
      <div className="shell-body lg:pl-[260px]">
        <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between border-b border-[var(--line)] bg-white/90 px-5 backdrop-blur sm:px-8">
          <button className="rounded-lg p-2 text-[var(--navy)] hover:bg-slate-100 lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open navigation"><Menu size={20} /></button>
          <button className="hidden rounded-lg border border-[var(--line)] p-2 lg:block" aria-label="Toggle sidebar" aria-pressed={collapsed} onClick={() => { window.localStorage.setItem("stockwise-nav", collapsed ? "0" : "1"); setCollapsed(!collapsed); }}><Menu size={17} /></button>
          <div className="ml-3 mr-auto hidden sm:block"><p className="text-sm font-semibold text-[var(--navy)]">{title}</p>{description && <p className="mt-0.5 text-xs text-[var(--muted)]">{description}</p>}</div>
          <div className="ml-auto flex items-center gap-3"><CurrencySelector /><ThemeToggle compact /><div ref={notificationRef} className="relative"><button type="button" onClick={() => setNotificationOpen((open) => !open)} className="relative rounded-xl border border-[var(--line)] p-2.5 text-[var(--muted)] hover:bg-slate-50" aria-label={`Notifications (${unread} unread)`} aria-expanded={notificationOpen}><Bell size={17} />{unread > 0 && <span className="absolute -right-1.5 -top-1.5 min-w-4 rounded-full bg-[var(--amber)] px-1 text-[10px] font-bold leading-4 text-white">{unread > 9 ? "9+" : unread}</span>}</button>{notificationOpen && <section aria-label="Notifications" className="absolute right-0 z-50 mt-2 w-[min(380px,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] shadow-xl shadow-slate-950/15"><header className="flex items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-3"><div><h2 className="text-sm font-semibold text-[var(--navy)]">Notifications</h2><p className="mt-0.5 text-[10px] text-[var(--muted)]">{unread} unread · {notificationRows.length} recent</p></div><div className="flex items-center gap-2"><button type="button" disabled={notificationBusy || !unread} onClick={() => void markAllNotificationsRead()} className="text-[10px] font-semibold text-[var(--teal)] hover:underline disabled:opacity-40">Mark all read</button><button type="button" aria-label="Close notifications" onClick={() => setNotificationOpen(false)} className="rounded-md p-1 text-[var(--muted)] hover:bg-slate-100"><X size={14} /></button></div></header>{notificationError && <p role="alert" className="border-b border-[var(--line)] px-4 py-2 text-[11px] text-red-700">{notificationError}</p>}<div className="max-h-[min(60vh,360px)] overflow-y-auto">{notificationRows.length ? notificationRows.slice(0, 12).map((row) => <button key={row.id} type="button" onClick={() => void openHeaderNotification(row)} className={`flex w-full gap-3 border-b border-[var(--line)] px-4 py-3 text-left transition hover:bg-slate-50 ${row.read ? "" : "bg-amber-50/40"}`}><span className="mt-0.5 rounded-lg bg-amber-50 p-1.5 text-amber-700"><CircleAlert size={14} /></span><span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-2"><span className="truncate text-xs font-semibold text-[var(--navy)]">{row.product_name || "Product"} is at low stock</span>{!row.read && <i className="size-2 shrink-0 rounded-full bg-[var(--teal)]" />}</span><span className="mt-1 block text-[11px] text-[var(--muted)]">{row.quantity} remaining · minimum {row.minimum_quantity}</span><span className="mt-1 block text-[10px] text-[var(--muted)]">{new Date(row.created_at).toLocaleString()}</span></span></button>) : <div className="px-4 py-9 text-center"><BellRing size={19} className="mx-auto text-slate-400" /><p className="mt-2 text-xs font-semibold text-[var(--navy)]">You’re all caught up</p><p className="mt-1 text-[10px] text-[var(--muted)]">New stock alerts will appear here.</p></div>}</div><footer className="flex items-center justify-between border-t border-[var(--line)] px-4 py-2.5"><button type="button" disabled={notificationBusy || !notificationRows.length} onClick={() => void clearHeaderNotifications()} className="inline-flex items-center gap-1 text-[10px] font-semibold text-red-700 hover:underline disabled:opacity-40"><Trash2 size={12} />Clear all</button><Link href="/notifications" onClick={() => setNotificationOpen(false)} className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--teal)] hover:underline">View notification history</Link></footer></section>}</div><span className="hidden h-8 w-px bg-[var(--line)] sm:block" /><span className="hidden text-sm font-medium text-slate-700 md:inline">{user.name}</span></div>
        </header>
        <main key={pathname} className="page-enter mx-auto max-w-[1440px] px-5 py-7 sm:px-8 sm:py-9"><div className="mb-6 sm:hidden"><h1 className="text-xl font-semibold text-[var(--navy)]">{title}</h1>{description && <p className="mt-1 text-sm text-[var(--muted)]">{description}</p>}</div>{children}</main>
      </div>
      {pathname !== "/assistant" && <AssistantWidget userId={user.id} />}
      {notificationToast && <div role="status" aria-live="polite" className="fixed right-5 top-[82px] z-[65] w-[min(360px,calc(100vw-2.5rem))] rounded-2xl border border-amber-200 bg-[var(--surface)] p-4 shadow-xl shadow-slate-950/15 sm:right-6"><div className="flex items-start gap-3"><span className="mt-0.5 rounded-xl bg-amber-50 p-2 text-amber-700"><CircleAlert size={17}/></span><div className="min-w-0 flex-1"><p className="text-xs font-semibold text-[var(--navy)]">{notificationToast.count > 1 ? `${notificationToast.count} new low-stock alerts` : "Low-stock alert"}</p><p className="mt-1 text-xs leading-5 text-[var(--muted)]">{notificationToast.count > 1 ? "Open notifications to review the affected products." : `${notificationToast.productName}: ${notificationToast.quantity} in stock; minimum is ${notificationToast.minimum}.`}</p><Link href="/notifications" onClick={() => setNotificationToast(null)} className="mt-2 inline-flex text-xs font-semibold text-[var(--teal)] hover:underline">View notifications</Link></div><button onClick={() => setNotificationToast(null)} aria-label="Dismiss notification popup" className="grid size-7 shrink-0 place-items-center rounded-lg text-[var(--muted)] hover:bg-slate-100"><X size={15}/></button></div></div>}
    </div>
  );
}

