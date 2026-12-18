import { can } from "@/lib/permissions";
import type { Actor } from "./audit";
import { getDb } from "./db";
import { getTimeZone } from "./practice";

export interface DashboardStats {
  appointments: { today: number; byDay: { label: string; count: number }[] } | null;
  cases: { open: number; byState: { state: string; count: number }[] } | null;
  claims: { open: number; rejected: number } | null;
}

/** Counts for the home dashboard. Each block appears only when the role may read that data. */
export async function getDashboardStats(actor: Actor, now = new Date()): Promise<DashboardStats> {
  const db = getDb();
  const out: DashboardStats = { appointments: null, cases: null, claims: null };

  if (can(actor.role, "schedule.read")) {
    const tz = await getTimeZone();
    const key = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
    const label = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" });
    const rows = await db.appointment.findMany({
      where: { deletedAt: null, status: { notIn: ["CANCELLED", "MISSED"] }, startsAt: { gte: new Date(now.getTime() - 24 * 3600_000), lt: new Date(now.getTime() + 8 * 24 * 3600_000) } },
      select: { startsAt: true },
    });
    const counts = new Map<string, number>();
    for (const r of rows) counts.set(key.format(r.startsAt), (counts.get(key.format(r.startsAt)) ?? 0) + 1);
    const byDay = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(now.getTime() + i * 24 * 3600_000);
      return { label: i === 0 ? "Today" : label.format(d), count: counts.get(key.format(d)) ?? 0 };
    });
    out.appointments = { today: byDay[0].count, byDay };
  }

  if (can(actor.role, "case.read")) {
    const groups = await db.case.groupBy({ by: ["state"], where: { state: { notIn: ["delivered", "billed"] } }, _count: { _all: true } });
    const byState = groups.map((g) => ({ state: g.state.replace(/_/g, " "), count: g._count._all })).sort((a, b) => b.count - a.count);
    out.cases = { open: byState.reduce((n, g) => n + g.count, 0), byState };
  }

  if (can(actor.role, "billing.read")) {
    const groups = await db.claim.groupBy({ by: ["status"], _count: { _all: true } });
    const n = (s: string) => groups.find((g) => g.status === s)?._count._all ?? 0;
    out.claims = { open: groups.filter((g) => !["paid"].includes(g.status)).reduce((a, g) => a + g._count._all, 0), rejected: n("rejected") };
  }
  return out;
}
