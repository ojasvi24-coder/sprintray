import { assertCan, can } from "@/lib/permissions";
import { usd } from "@/domain/money";
import { incompleteBody } from "@/modules/clinical/soap";
import { zonedParts } from "@/domain/time";
import { friendlyDate } from "@/domain/time";
import { claimStatus } from "@/domain/claimStatus";
import { audit, changes, type Actor } from "./audit";
import { listClaims } from "./claims";
import { getDb } from "./db";
import { isFresh, latestSnapshots, snapshotIssues } from "./eligibility";
import { getTimeZone } from "./practice";
import { id as idSchema, parse, ValidationError } from "./validate";

export type TodayAction = { kind: "link"; href: string; label: string } | { kind: "recall" | "sign"; id: string; label: string };
export interface TodayItem { key: string; title: string; detail: string; action: TodayAction; tone: "warn" | "error" | "info" }
export interface TodaySection { id: "insurance" | "claims" | "unscheduled" | "balances" | "recalls" | "notes"; title: string; empty: string; total: number; items: TodayItem[] }

const SHOW = 5;
const chart = (id: string, label = "Open chart"): TodayAction => ({ kind: "link", href: `/patients/${id}`, label });
const section = (s: Omit<TodaySection, "total" | "items">, all: TodayItem[]): TodaySection => ({ ...s, total: all.length, items: all.slice(0, SHOW) });
const named = { patient: { select: { firstName: true, lastName: true } } } as const;
const name = (r: { patient: { firstName: string; lastName: string } }) => `${r.patient.firstName} ${r.patient.lastName}`;

/** The next best actions for this role. A fixed number of queries, however long the lists are. */
export async function getToday(actor: Actor, now = new Date()): Promise<TodaySection[]> {
  assertCan(actor.role, "patient.read");
  const db = getDb();
  const out: TodaySection[] = [];

  if (can(actor.role, "patient.insurance.read")) {
    const tz = await getTimeZone();
    const appts = await db.appointment.findMany({
      where: { deletedAt: null, startsAt: { gte: now, lt: new Date(now.getTime() + 48 * 3600_000) }, status: { notIn: ["CANCELLED", "MISSED", "COMPLETED"] } },
      orderBy: { startsAt: "asc" }, include: named,
    });
    const snaps = await latestSnapshots(db, [...new Set(appts.map((r) => r.patientId))]);
    const done = new Set<string>(), problems: TodayItem[] = [], unchecked: TodayItem[] = [];
    for (const a of appts) {
      const pid = a.patientId;
      if (done.has(pid)) continue;
      done.add(pid);
      const s = snaps.get(pid);
      const when = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "numeric", minute: "2-digit" }).format(a.startsAt);
      if (!isFresh(s, now)) unchecked.push({ key: pid, title: name(a), detail: `${a.kind}, ${when}. Insurance not verified.`, action: chart(pid), tone: "info" });
      else if (s!.status !== "verified") problems.push({ key: pid, title: name(a), detail: `${a.kind}, ${when}. ${snapshotIssues(s!).join(". ")}.`, action: chart(pid), tone: s!.status === "failed" ? "error" : "warn" });
    }
    out.push(section({ id: "insurance", title: "Insurance for the next 48 hours", empty: "Everyone booked is verified." }, [...problems, ...unchecked]));
  }

  if (can(actor.role, "billing.read")) {
    // Asked for by status, so an old denial is not pushed off the page by newer claims.
    const open = [...(await listClaims(actor, { status: "rejected" })), ...(await listClaims(actor, { status: "draft" }))];
    out.push(section({ id: "claims", title: "Denied and unsent claims", empty: "No denied or unsent claims." }, open.map((c) => ({
      key: c.id, title: c.patient, tone: c.status === "rejected" ? "error" : "warn",
      detail: c.status === "rejected" ? `Denied by ${c.carrier}: ${c.rejectReason ?? "no reason given"}` : `${usd(c.feeCents)} to ${c.carrier}. ${claimStatus(c.status, c.blockers).label}.`,
      action: { kind: "link", href: `/claims/${c.id}`, label: c.status === "rejected" ? "Appeal" : "Review" },
    }))));
  }

  const items = await db.treatmentItem.findMany({
    where: { deletedAt: null, status: { in: ["proposed", "accepted"] }, patient: { appointments: { none: { deletedAt: null, startsAt: { gte: now }, status: { notIn: ["CANCELLED", "MISSED"] } } } } },
    include: named,
  });
  const byPatient = new Map<string, { name: string; fee: number; n: number }>();
  for (const i of items) {
    const cur = byPatient.get(i.patientId) ?? { name: name(i), fee: 0, n: 0 };
    byPatient.set(i.patientId, { name: cur.name, fee: cur.fee + i.feeCents, n: cur.n + 1 });
  }
  out.push(section({ id: "unscheduled", title: "Unscheduled treatment", empty: "All planned treatment has a visit booked." },
    [...byPatient].sort((a, b) => b[1].fee - a[1].fee).map(([pid, v]) => ({
      key: pid, title: v.name, tone: "warn", action: chart(pid),
      detail: `${v.n} planned procedure${v.n > 1 ? "s" : ""}${can(actor.role, "billing.read") ? `, ${usd(v.fee)}` : ""}. No visit booked.`,
    }))));

  if (can(actor.role, "billing.read")) {
    const sums = await db.ledgerEntry.groupBy({ by: ["patientId"], _sum: { amountCents: true }, having: { amountCents: { _sum: { gt: 0 } } }, orderBy: { _sum: { amountCents: "desc" } } });
    const people = new Map((await db.patient.findMany({ where: { id: { in: sums.map((s) => s.patientId) } } })).map((p) => [p.id, `${p.firstName} ${p.lastName}`]));
    out.push(section({ id: "balances", title: "Open balances", empty: "No open balances." },
      sums.map((r) => ({ key: r.patientId, title: people.get(r.patientId) ?? "", detail: `${usd(r._sum.amountCents ?? 0)} outstanding.`, tone: "info", action: chart(r.patientId) }))));
  }

  if (can(actor.role, "schedule.write")) {
    const rows = await db.recall.findMany({ where: { status: "due", dueDate: { lte: zonedParts(now, await getTimeZone()).date } }, orderBy: { dueDate: "asc" }, include: named });
    out.push(section({ id: "recalls", title: "Overdue recalls", empty: "No overdue recalls." },
      rows.map((r) => ({ key: r.patientId, title: name(r), detail: `${r.kind}, due ${friendlyDate(r.dueDate)}.`, tone: "warn", action: { kind: "recall", id: r.id, label: "Mark contacted" } }))));
  }

  if (can(actor.role, "notes.read")) {
    const rows = await db.clinicalNote.findMany({ where: { signedAt: null }, orderBy: { createdAt: "asc" }, include: named });
    out.push(section({ id: "notes", title: "Unsigned notes", empty: "Every note is signed." },
      rows.map((n) => ({ key: n.patientId, title: name(n), detail: n.body, tone: "info", action: { kind: "sign", id: n.id, label: "Sign note" } }))));
  }

  const seen = new Set(out.flatMap((s) => s.items.map((i) => (s.id === "claims" ? `claim:${i.key}` : i.key))));
  await audit(db, actor, "read", "today_board", undefined, `shown=${[...seen].join(",")}`);
  return out;
}

export async function markRecallContacted(actor: Actor, recallId: string) {
  assertCan(actor.role, "schedule.write");
  const db = getDb();
  const before = await db.recall.findUnique({ where: { id: parse(idSchema, recallId) } });
  if (!before) throw new ValidationError("Recall not found");
  await db.recall.update({ where: { id: before.id }, data: { status: "contacted" } });
  await audit(db, actor, "update", "recall", before.id, undefined, changes({ status: before.status }, { status: "contacted" }));
}

export async function signNote(actor: Actor, noteId: string) {
  assertCan(actor.role, "clinical.write");
  const db = getDb();
  const signedAt = new Date();
  const note = await db.clinicalNote.findFirst({ where: { id: parse(idSchema, noteId), signedAt: null } });
  if (note) {
    const missing = incompleteBody(note.body);
    if (missing.length) throw new ValidationError(`Complete these sections before signing: ${missing.join(", ")}.`);
  }
  const done = await db.clinicalNote.updateMany({ where: { id: parse(idSchema, noteId), signedAt: null }, data: { signedAt, signedBy: actor.id } });
  if (!done.count) throw new ValidationError("That note is already signed or no longer exists.");
  await audit(db, actor, "update", "clinical_note", noteId, "signed", changes({ signedAt: null, signedBy: null }, { signedAt, signedBy: actor.id }));
}
