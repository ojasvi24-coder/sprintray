import Link from "next/link";
import { AlertTriangle, CheckCircle2, CircleDot, Info, XCircle } from "lucide-react";

export type Tone = "ok" | "warn" | "error" | "info" | "muted";

export const btn = "min-h-11 px-4 rounded-sm text-sm inline-flex items-center justify-center gap-2 transition-colors duration-150 disabled:opacity-50";
export const btnPrimary = `${btn} bg-primary text-white font-medium shadow-card hover:bg-primary-hover active:brightness-95`;
export const btnSecondary = `${btn} bg-overlay hover:bg-line`;

const TONES: Record<Tone, { cls: string; Icon: typeof Info }> = {
  ok: { cls: "border-done text-done", Icon: CheckCircle2 },
  warn: { cls: "border-warn text-warn", Icon: AlertTriangle },
  error: { cls: "border-danger text-danger", Icon: XCircle },
  info: { cls: "border-progress text-progress", Icon: Info },
  muted: { cls: "border-line text-muted", Icon: CircleDot },
};

/** Status is always color plus icon plus label. */
export function Badge({ tone = "muted", children }: { tone?: Tone; children: React.ReactNode }) {
  const { cls, Icon } = TONES[tone];
  return <span className={`inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-xs ${cls}`}><Icon aria-hidden className="size-3 shrink-0" />{children}</span>;
}

/** Shown on a case that is past its due date and not yet delivered. */
export function OverdueBadge({ days }: { days: number }) {
  return days > 0 ? <Badge tone="error">Overdue by {days} {days === 1 ? "day" : "days"}</Badge> : null;
}

export function DemoBadge() { return <Badge tone="info">Demo mode</Badge>; }

export function Card({ title, aside, children, className = "" }: { title?: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-md border border-line bg-surface p-4 shadow-card ${className}`}>
      {(title || aside) && <div className="flex flex-wrap items-center justify-between gap-2 mb-2"><h2 className="font-medium">{title}</h2>{aside}</div>}
      {children}
    </section>
  );
}

/** Page hero: glass panel over a soft moving glow, with optional stat chips. Same header on every page. */
export function PageHeader({ title, sub, children, stats }: { title: string; sub?: string; children?: React.ReactNode; stats?: { label: string; value: React.ReactNode }[] }) {
  return (
    <header className="hero page-in relative overflow-hidden rounded-lg border border-line px-4 py-4 sm:px-6 sm:py-5">
      <span aria-hidden className="hero-orb" />
      <div className="relative flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl sm:text-[32px] font-semibold leading-tight">{title}</h1>{sub && <p className="text-muted mt-1 max-w-2xl">{sub}</p>}</div>
        {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
      </div>
      {stats && stats.length > 0 && (
        <dl className="relative mt-3 flex flex-wrap gap-2">
          {stats.map((x) => <div key={x.label} className="rounded-full border border-line bg-surface/70 px-3 py-1 text-sm"><dt className="inline text-muted">{x.label}: </dt><dd className="inline font-medium">{x.value}</dd></div>)}
        </dl>
      )}
    </header>
  );
}

export function EmptyState({ children, href, action }: { children: React.ReactNode; href?: string; action?: string }) {
  return (
    <div className="glass rounded-md border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
      <svg aria-hidden viewBox="0 0 48 48" className="float mx-auto mb-2 size-12 text-muted" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M24 8c-6-4-14-2-15 6-1 6 2 9 3 15 1 6 3 10 5 10 3 0 2-7 4-7s1 7 4 7c2 0 4-4 5-10 1-6 4-9 3-15-1-8-9-10-15-6z" /></svg>
      <p>{children}</p>
      {href && action && <Link href={href} className={`${btnSecondary} mt-3 text-fg`}>{action}</Link>}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <main className="mx-auto max-w-5xl p-6" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-9 w-64" />
      <div className="skeleton h-4 w-96 max-w-full mt-3" />
      <div className="mt-6 grid gap-3">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-20" />)}</div>
    </main>
  );
}

/** Marks anything an AI produced. Required on every AI output. A person must accept it before it changes a record. */
export function AiChip({ kind = "template" }: { kind?: "ai" | "template" | "demo" | "estimate" }) {
  const text = { ai: "AI draft", template: "Template", demo: "Demo", estimate: "Estimate" }[kind];
  return <span className="inline-flex items-center gap-1 rounded-sm border border-line bg-overlay px-1.5 py-0.5 text-xs font-medium text-fg"><span aria-hidden className="size-1.5 rounded-full bg-primary" />{text}</span>;
}
