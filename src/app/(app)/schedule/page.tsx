import { requireActor } from "@/server/session";
import { can } from "@/lib/permissions";
import { getScheduleWindow } from "@/server/schedule";
import Link from "next/link";
import { btnPrimary, btnSecondary } from "@/components/ui";
import { ScheduleBoard } from "@/components/ScheduleBoard";

export const dynamic = "force-dynamic";

export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const { day } = await searchParams;
  const actor = await requireActor();
  const data = await getScheduleWindow(actor);
  return (
    <main className="mx-auto max-w-7xl p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-[32px] font-bold leading-tight">Schedule</h1><div className="flex gap-2"><Link href="/schedule/recalls" className={btnSecondary}>Recall list</Link>{can(actor.role, "schedule.write") && <Link href="/schedule/new" className={btnPrimary}>Book a visit</Link>}</div></div>
      <p className="text-muted mt-1">Drag an appointment to move it. Space on a focused appointment, then arrow keys, then Enter works too.</p>
      <ScheduleBoard {...data} initialDay={day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : undefined} canWrite={can(actor.role, "schedule.write")} />
    </main>
  );
}
