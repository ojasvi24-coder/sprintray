import { requireActor } from "@/server/session";
import { can } from "@/lib/permissions";
import { getScheduleWindow } from "@/server/schedule";
import Link from "next/link";
import { btnPrimary, btnSecondary, PageHeader } from "@/components/ui";
import { ScheduleBoard } from "@/components/ScheduleBoard";
import { GapFiller } from "@/components/GapFiller";
import { getGapFill, openOffers } from "@/modules/ai/gapFiller";

export const dynamic = "force-dynamic";

export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const { day } = await searchParams;
  const actor = await requireActor();
  const data = await getScheduleWindow(actor);
  const canFill = can(actor.role, "schedule.write");
  const [gaps, offers] = canFill ? await Promise.all([getGapFill(actor), openOffers(actor)]) : [null, []];
  return (
    <main className="mx-auto max-w-7xl p-4 md:p-6">
      <PageHeader title="Schedule" sub="Day and week views on the practice clock. Drag a visit to move it."><Link href="/schedule/recalls" className={btnSecondary}>Recall list</Link>{can(actor.role, "schedule.write") && <Link href="/schedule/new" className={btnPrimary}>Book a visit</Link>}</PageHeader>
      <p className="text-muted mt-1">Drag an appointment to move it. Space on a focused appointment, then arrow keys, then Enter works too.</p>
      <ScheduleBoard {...data} initialDay={day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : undefined} canWrite={can(actor.role, "schedule.write")} />
      {gaps && <GapFiller data={gaps} open={offers} />}
    </main>
  );
}
