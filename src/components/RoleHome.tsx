import { redirect } from "next/navigation";
import { overdueDays } from "@/domain/overdue";
import { getTimeZone } from "@/server/practice";
import { OverdueBadge } from "./ui";
import { can } from "@/lib/permissions";
import { listCases } from "@/server/cases";
import { requireActor } from "@/server/session";
import { getDb } from "@/server/db";
import { getDashboardStats } from "@/server/dashboard";
import { getToday } from "@/server/today";
import { Dashboard } from "@/ui/Dashboard";
import { TodayBoard } from "./TodayBoard";
import { demoMode } from "@/lib/demo";
import { ResetDemo } from "./ResetDemo";
import { HeroArt } from "./HeroArt";
import { getBriefing } from "@/server/briefing";
import { TodayBriefing } from "./TodayBriefing";
import { EmptyState, PageHeader } from "./ui";

const COPY = {
  "/dentist": { title: "Your chair, your cases", sub: "What needs you next." },
  "/front-desk": { title: "Today", sub: "Clear these before the patients arrive." },
  "/lab": { title: "Print queue", sub: "What to print next, what is curing, what is ready." },
  "/manager": { title: "Practice health", sub: "Money at risk and work waiting." },
};

export async function RoleHome({ home }: { home: keyof typeof COPY }) {
  const actor = await requireActor();
  if (actor.homePath !== home) redirect(actor.homePath);
  // A newly created practice finishes setup before anything else.
  if (actor.role === "ADMIN" && (await getDb().practice.findFirst({ select: { onboardedAt: true } }))?.onboardedAt === null) redirect("/setup");
  const lab = !can(actor.role, "patient.read");
  const [sections, stats, briefing] = await Promise.all([lab ? Promise.resolve([]) : getToday(actor), getDashboardStats(actor), getBriefing(actor)]);
  const tz = await getTimeZone();
  const open = lab ? (await listCases(actor)).filter((c) => !["delivered", "billed"].includes(c.state)) : [];
  return (
    <main className="mx-auto max-w-6xl p-4 sm:p-6">
      <div className="flex items-center gap-4"><div className="min-w-0 flex-1"><PageHeader title={COPY[home].title} sub={COPY[home].sub} /></div><HeroArt className="hero-tooth hidden w-44 shrink-0 sm:block" /></div>
      <TodayBriefing b={briefing} />
      <Dashboard stats={stats} tiles={false} />
      {!lab && <TodayBoard sections={sections} canVerify={can(actor.role, "eligibility.verify")} canSign={can(actor.role, "clinical.write")} />}
      {lab && (
        <ul className="mt-6 divide-y divide-line rounded-md border border-line bg-raised">
          {open.map((c) => (
            <li key={c.id}><a href={`/cases/${c.id}`} className="flex justify-between gap-3 px-4 min-h-14 items-center hover:bg-overlay"><span className="capitalize">{c.indication.replace(/_/g, " ")} for {c.patient}</span><span className="flex items-center gap-2"><OverdueBadge days={overdueDays(c.dueAt, c.state, tz)} /><span className="text-sm text-progress capitalize">{c.state.replace(/_/g, " ")}</span></span></a></li>
          ))}
          {open.length === 0 && <li className="p-4"><EmptyState>No cases in production.</EmptyState></li>}
        </ul>
      )}
      {demoMode() && can(actor.role, "team.manage") && <ResetDemo />}
    </main>
  );
}
