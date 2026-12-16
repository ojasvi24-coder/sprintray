// Scheduling rules as pure functions, shared by the server (authoritative) and the drag UI (instant feedback).
export interface Slot { id: string; operatoryId: string; providerId: string; startsAt: string; endsAt: string; status: string }

/** Cancelled, no-show and rescheduled appointments free their chair and provider. */
export const isActive = (s: string) => !["cancelled", "no_show", "rescheduled"].includes(s);
export const overlaps = (a: { startsAt: string; endsAt: string }, b: { startsAt: string; endsAt: string }) => a.startsAt < b.endsAt && b.startsAt < a.endsAt;

export interface Conflict { with: string; reason: "operatory" | "provider" }

/** First conflict for a candidate placement, or null. The candidate's own id is ignored so a move can overlap its old slot. */
export function findConflict(all: readonly Slot[], cand: Slot): Conflict | null {
  for (const o of all) {
    if (o.id === cand.id || !isActive(o.status) || !overlaps(o, cand)) continue;
    if (o.operatoryId === cand.operatoryId) return { with: o.id, reason: "operatory" };
    if (o.providerId === cand.providerId) return { with: o.id, reason: "provider" };
  }
  return null;
}

export const SNAP_MIN = 15;
export const snapMinutes = (min: number) => Math.round(min / SNAP_MIN) * SNAP_MIN;
