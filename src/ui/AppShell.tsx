"use client";
import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { BarChart3, Bell, CalendarDays, Sparkles, ChevronsLeft, ChevronsRight, ClipboardList, Compass, Hourglass, Home, Inbox, Menu, MessageSquare, ReceiptText, ScrollText, Tag, UserCog, Users, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { ActivityPing } from "@/components/ActivityPing";
import { Tour, openTour } from "@/components/Tour";
import { logout, switchRole } from "@/app/login/actions";
import { CommandPalette } from "@/components/CommandPalette";
import { Shortcuts } from "@/components/Shortcuts";
import { ThemeToggle } from "@/components/ThemeToggle";
import { NAV_GROUPS, type NavItem } from "@/domain/nav";
import type { SwitchOption } from "@/server/demoAccounts";
import { CopilotPanel } from "@/modules/ai/CopilotPanel";
import { roleLabel, type Role } from "@/lib/permissions";
import { PageTransition } from "./PageTransition";
import { ToastProvider } from "./toast";

const ICONS: Record<string, LucideIcon> = { today: Home, patients: Users, schedule: CalendarDays, cases: ClipboardList, claims: ReceiptText, audit: ScrollText, inbox: Inbox, insights: BarChart3, comms: MessageSquare, team: UserCog, fees: Tag, start: Compass, aging: Hourglass };
interface Note { id: string; title: string; detail: string; href: string }

function Wordmark({ compact, glyph = true }: { compact: boolean; glyph?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 min-w-0">
      <span aria-hidden className={`${glyph ? "grid" : "hidden"} size-8 shrink-0 place-items-center rounded-sm bg-primary text-sm font-bold text-white`}>S</span>
      {!compact && <span className="font-semibold tracking-tight">SprintRay</span>}
      <span className="rounded-sm border border-line px-1.5 py-0.5 text-xs text-muted">Concept</span>
    </span>
  );
}

function Notifications() {
  const [data, setData] = useState<{ total: number; items: Note[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [seen, setSeen] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem("sp_seen_notes") ?? "[]"); } catch { return []; } });
  const markSeen = (items: Note[]) => { const ids = items.map((n) => n.id); setSeen(ids); try { localStorage.setItem("sp_seen_notes", JSON.stringify(ids)); } catch { /* storage unavailable */ } };
  const unread = !data || data.items.every((n) => seen.includes(n.id)) ? 0 : Math.max(1, data.total - data.items.filter((n) => seen.includes(n.id)).length);
  const badge = unread > 9 ? "9+" : String(unread);
  const load = () => fetch("/api/v1/notifications").then((r) => (r.ok ? r.json() : Promise.reject())).then((d: { total: number; items: Note[] }) => { setData(d); setFailed(false); return d; }).catch(() => { setFailed(true); return null; });
  useEffect(() => { void load(); }, []);
  return (
    <Dropdown.Root onOpenChange={(o) => { if (o) void load().then((d) => { if (d) markSeen(d.items); }); }}>
      <Dropdown.Trigger aria-label={data && unread > 0 ? `Notifications, ${badge} unread` : "Notifications"} className="relative grid size-11 place-items-center rounded-sm bg-overlay hover:bg-line transition-colors">
        <Bell aria-hidden className="size-4" />
        {unread > 0 && <span aria-hidden className="absolute right-1.5 top-1.5 min-w-4 rounded-full bg-primary px-1 text-center text-[10px] font-bold leading-4 text-white">{badge}</span>}
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content align="end" sideOffset={8} className="z-50 w-80 max-w-[calc(100vw-1rem)] rounded-md border border-line bg-raised p-1 shadow-pop">
          <p className="px-3 py-2 text-sm font-medium">Needs attention{data ? ` (${data.total})` : ""}</p>
          {failed && <p className="px-3 py-2 text-sm text-danger">Could not load. Try again.</p>}
          {data?.items.length === 0 && <p className="px-3 py-4 text-sm text-muted">Nothing needs attention right now.</p>}
          {data?.items.map((n) => (
            <Dropdown.Item key={n.id} asChild><Link href={n.href} className="block rounded-sm px-3 py-2 text-sm outline-none data-[highlighted]:bg-overlay"><span className="block font-medium">{n.title}</span><span className="block text-muted">{n.detail}</span></Link></Dropdown.Item>
          ))}
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}

function UserMenu({ name, role, demo, options }: { name: string; role: Role; demo: boolean; options: SwitchOption[] }) {
  const item = "w-full min-h-11 px-3 text-left text-sm rounded-sm outline-none data-[highlighted]:bg-overlay cursor-pointer flex flex-col justify-center";
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<unknown>) => startTransition(async () => { await fn(); });
  const path = usePathname();
  // Optimistic header: the new name and role show at once while the sign-in finishes. If it fails the old ones come back.
  const [next, setNext] = useState<SwitchOption | null>(null);
  const shownName = next?.name ?? name, shownRole = next?.role ?? role;
  const initials = shownName.replace(/^Dr\.\s*/, "").split(/[\s,]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("");
  return (
    <Dropdown.Root>
      <Dropdown.Trigger aria-busy={!!next} className="flex min-h-11 items-center gap-2 rounded-sm bg-overlay pl-1.5 pr-1.5 lg:pr-3 hover:bg-line transition-colors">
        <span aria-hidden className={`grid size-8 place-items-center rounded-full bg-primary text-xs font-semibold text-white ${next ? "animate-pulse" : ""}`}>{initials}</span><span className="sr-only lg:hidden">Account menu, {shownName}</span>
        <span className="hidden text-left text-sm leading-tight lg:block"><span className="block font-medium">{shownName}</span><span className="block text-xs text-muted">{next ? "Switching role..." : roleLabel(shownRole)}</span></span>
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content align="end" sideOffset={8} className="z-50 w-64 rounded-md border border-line bg-raised p-1 shadow-pop">
          <div className="px-3 py-2"><p className="text-sm font-medium">{name}</p><p className="text-xs text-muted">Signed in as {roleLabel(role)}</p></div>
          <Dropdown.Separator className="my-1 h-px bg-line" />
          <Dropdown.Item asChild><button className={`${item} sm:hidden`} onClick={() => document.querySelector<HTMLButtonElement>("[data-theme-toggle]")?.click()}>Switch light or dark theme</button></Dropdown.Item>
          <Dropdown.Item asChild><button className={item} onClick={() => openTour()}>Take the product tour</button></Dropdown.Item>
          {demo && <p className="px-3 pt-1 text-xs text-muted">Demo mode: switch role</p>}
          {demo && options.map((u) => (
            <Dropdown.Item key={u.key} asChild onSelect={() => { setNext(u); run(async () => { const fd = new FormData(); fd.set("option", u.key); fd.set("from", path); try { await switchRole(fd); } catch (err) { if (!String((err as { digest?: string })?.digest ?? "").startsWith("NEXT_REDIRECT")) setNext(null); throw err; } }); }}>
              <button className={item} disabled={pending} data-switch-role={u.role}>{u.label}<span className="block text-xs text-muted">{u.name}</span></button>
            </Dropdown.Item>
          ))}
          {demo && <Dropdown.Separator className="my-1 h-px bg-line" />}
          <Dropdown.Item asChild onSelect={(e) => { e.preventDefault(); run(() => logout()); }}><button className={item} disabled={pending}>{pending ? "Working..." : "Sign out"}</button></Dropdown.Item>
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}

function NavLinks({ nav, collapsed, onNavigate }: { nav: NavItem[]; collapsed: boolean; onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex-1 overflow-y-auto px-2 pb-4">
      {NAV_GROUPS.map((g) => {
        const items = nav.filter((n) => n.group === g);
        if (items.length === 0) return null;
        return (
          <div key={g} className="mt-4 first:mt-0">
            {!collapsed && <p className="px-3 pb-1 text-xs font-medium uppercase tracking-wider text-muted">{g}</p>}
            {collapsed && <div className="mx-3 my-2 h-px bg-line" />}
            <ul className="space-y-0.5">
              {items.map((l) => {
                const on = path === l.href || path.startsWith(l.href + "/");
                const Icon = ICONS[l.id] ?? Home;
                return (
                  <li key={l.id}>
                    <Link href={l.href} onClick={onNavigate} aria-current={on ? "page" : undefined} title={collapsed ? l.label : undefined}
                      className={`flex min-h-11 items-center gap-3 rounded-sm px-3 text-sm transition-colors ${collapsed ? "justify-center" : ""} ${on ? "bg-primary/15 font-medium text-fg" : "text-muted hover:bg-overlay hover:text-fg"}`}>
                      <Icon aria-hidden className={`size-4 shrink-0 ${on ? "text-link" : ""}`} />
                      {collapsed ? <span className="sr-only">{l.label}</span> : l.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

export function AppShell(props: { name: string; role: Role; homePath: string; theme: "dark" | "light"; demo: boolean; switchOptions: SwitchOption[]; nav: NavItem[]; collapsedInitial: boolean; copilotOn: boolean; copilotMode?: "mock" | "live"; children: React.ReactNode }) {
  const { name, role, homePath, theme, demo, nav, children } = props;
  const [collapsed, setCollapsed] = useState(props.collapsedInitial);
  const [drawer, setDrawer] = useState(false);
  const [keys, setKeys] = useState(false);
  const [copilot, setCopilot] = useState(false);
  const openKeys = useMemo(() => () => setKeys(true), []);
  const toggle = () => { const next = !collapsed; setCollapsed(next); document.cookie = `sp_nav=${next ? "collapsed" : "open"}; path=/; max-age=31536000; samesite=lax`; };

  return (
    <MotionConfig reducedMotion="user">
    <ToastProvider>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[70] focus:rounded-sm focus:bg-primary focus:px-3 focus:py-2 focus:text-white">Skip to content</a>
      <div className="flex min-h-[calc(100vh-3.5rem)]">
        <div aria-hidden data-sidebar={collapsed ? "collapsed" : "open"} className={`hidden shrink-0 transition-[width] duration-200 lg:block ${collapsed ? "w-[72px]" : "w-60"}`} />
        {/* Fixed, not sticky: a sticky sidebar is pushed up by the footer when the page is scrolled to the end. */}
        <aside className={`fixed left-0 top-0 z-20 hidden h-dvh flex-col border-r border-line bg-surface transition-[width] duration-200 lg:flex ${collapsed ? "w-[72px]" : "w-60"}`}>
          <div className="flex h-16 items-center px-4"><Link href={homePath}><Wordmark compact={collapsed} /></Link></div>
          <NavLinks nav={nav} collapsed={collapsed} />
          <button onClick={toggle} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-pressed={collapsed} className="m-2 flex min-h-11 items-center gap-3 rounded-sm px-3 text-sm text-muted hover:bg-overlay hover:text-fg">
            {collapsed ? <ChevronsRight aria-hidden className="mx-auto size-4" /> : <><ChevronsLeft aria-hidden className="size-4" />Collapse</>}
          </button>
        </aside>

        <AnimatePresence>
          {drawer && (
            <>
              <motion.div className="fixed inset-0 z-40 bg-black/60 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDrawer(false)} />
              <motion.aside role="dialog" aria-modal="true" aria-label="Navigation" className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-surface shadow-modal lg:hidden"
                initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}>
                <div className="flex h-16 items-center justify-between px-4"><Wordmark compact={false} /><button aria-label="Close navigation" className="grid size-11 place-items-center rounded-sm hover:bg-overlay" onClick={() => setDrawer(false)}><X aria-hidden className="size-4" /></button></div>
                <NavLinks nav={nav} collapsed={false} onNavigate={() => setDrawer(false)} />
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        <div className="page-glow flex min-w-0 flex-1 flex-col">
          <header className="glass sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-line px-3 sm:px-5">
            <button aria-label="Open navigation" className="grid size-11 place-items-center rounded-sm hover:bg-overlay lg:hidden" onClick={() => setDrawer(true)}><Menu aria-hidden className="size-5" /></button>
            <Link href={homePath} className="lg:hidden"><Wordmark compact={false} glyph={false} /></Link>
            <div className="ml-auto flex items-center gap-2">
              <CommandPalette nav={nav} onShortcuts={openKeys} copilotOn={props.copilotOn} />
              {props.copilotOn && <button data-copilot-toggle onClick={() => setCopilot((o) => !o)} aria-pressed={copilot} className="flex min-h-11 items-center gap-2 rounded-sm bg-overlay px-3 text-sm hover:bg-line transition-colors"><Sparkles aria-hidden className="size-4 text-link" /><span className="hidden lg:inline">Copilot</span><span className="sr-only lg:hidden">Copilot</span></button>}
              <Notifications />
              <span className="hidden sm:block"><ThemeToggle initial={theme} /></span>
              <UserMenu name={name} role={role} demo={demo} options={props.switchOptions} />
            </div>
          </header>
          <div id="main" tabIndex={-1} className="flex-1 outline-none"><PageTransition>{children}</PageTransition></div>
        </div>
      </div>
      {copilot && <CopilotPanel onClose={() => setCopilot(false)} initialMode={props.copilotMode} />}
      <Shortcuts nav={nav} open={keys} setOpen={setKeys} />
      <Tour />
      <ActivityPing />
    </ToastProvider>
    </MotionConfig>
  );
}
