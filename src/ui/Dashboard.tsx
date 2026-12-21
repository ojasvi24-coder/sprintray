"use client";
import { motion } from "framer-motion";
import { CalendarDays, ClipboardList, ReceiptText } from "lucide-react";
import Link from "next/link";
import dynamic from "next/dynamic";
import type { DashboardStats } from "@/server/dashboard";
import { Counter } from "./Counter";

const container = { hidden: {}, show: { transition: { staggerChildren: 0.06 } } };
const tile = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0, transition: { duration: 0.28, ease: [0.2, 0, 0, 1] as const } } };
const card = "rounded-md border border-line bg-surface p-5 shadow-card";
const WeekChart = dynamic(() => import("./WeekChart").then((m) => m.WeekChart), { ssr: false, loading: () => <div className="skeleton h-full" aria-hidden /> });

function Stat({ icon: Icon, label, value, note, href }: { icon: typeof CalendarDays; label: string; value: number; note?: string; href: string }) {
  return (
    <motion.div variants={tile}>
      <Link href={href} className={`${card} group block transition-all hover:-translate-y-0.5 hover:border-primary hover:shadow-pop`}>
        <div className="flex items-center justify-between text-sm text-muted"><span>{label}</span><Icon aria-hidden className="size-4" /></div>
        <p className="mt-2 text-[40px] font-semibold leading-none tracking-tight"><Counter value={value} /></p>
        {note && <p className="mt-2 text-sm text-muted">{note}</p>}
      </Link>
    </motion.div>
  );
}

/** Bento grid of live counts. Every number comes from the database for the signed-in role. */
export function Dashboard({ stats, tiles = true }: { stats: DashboardStats; tiles?: boolean }) {
  const { appointments: a, cases: c, claims: cl } = stats;
  if (!a && !c && !cl) return null;
  return (
    <motion.section aria-label="Practice at a glance" variants={container} initial="hidden" animate="show" className="mt-6 grid gap-4 md:grid-cols-6">
      {tiles && a && <div className="md:col-span-2"><Stat icon={CalendarDays} label="Appointments today" value={a.today} note="Excludes cancelled and missed" href="/schedule" /></div>}
      {tiles && c && <div className="md:col-span-2"><Stat icon={ClipboardList} label="Cases in production" value={c.open} note="Scan to delivery" href="/cases" /></div>}
      {tiles && cl && <div className="md:col-span-2"><Stat icon={ReceiptText} label="Open claims" value={cl.open} note={cl.rejected > 0 ? `${cl.rejected} rejected, needs a fix` : "None rejected"} href="/claims" /></div>}
      {a && (
        <motion.div variants={tile} className={`${card} md:col-span-3`}>
          <h2 className="font-medium">Appointments, next 7 days</h2>
          <div className="mt-3 h-48" role="img" aria-label={`Appointments per day: ${a.byDay.map((d) => `${d.label} ${d.count}`).join(", ")}`}>
            <WeekChart data={a.byDay} />
          </div>
        </motion.div>
      )}
      {c && (
        <motion.div variants={tile} className={`${card} md:col-span-3`}>
          <h2 className="font-medium">Cases by stage</h2>
          {c.byState.length === 0 ? <p className="mt-4 text-sm text-muted">No cases in production.</p> : (
            <ul className="mt-3 space-y-2">
              {c.byState.slice(0, 6).map((s) => (
                <li key={s.state} className="text-sm">
                  <div className="flex justify-between"><span className="capitalize">{s.state}</span><span className="text-muted">{s.count}</span></div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-overlay"><motion.div className="h-full rounded-full bg-primary" initial={{ width: 0 }} animate={{ width: `${(s.count / c.byState[0].count) * 100}%` }} transition={{ duration: 0.7, ease: [0.2, 0, 0, 1] }} /></div>
                </li>
              ))}
            </ul>
          )}
        </motion.div>
      )}
    </motion.section>
  );
}
