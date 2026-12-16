import { and, asc, eq, gte, inArray, isNull, lt, lte, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { appointments, clinicalNotes, claims, ledgerEntries, patients, recalls, treatmentItems } from "@/db/schema";
import { audit, type Actor } from "@/auth/audit";
import { assertCan, can } from "@/auth/permissions";
import { isFresh, latestSnapshots, snapshotIssues } from "@/data/eligibility";
import { listClaims } from "@/data/claims";
import { ValidationError } from "@/data/chart";
import { isActive } from "@/domain/schedule";
import { usd } from "@/domain/money";

export type TodayAction = { kind: "link"; href: string; label: string } | { kind: "recall" | "sign"; id: string; label: string };
export interface TodayItem { key: string; title: string; detail: string; action: TodayAction; tone: "warn" | "error" | "info" }
export interface TodaySection { id: "insurance" | "claims" | "unscheduled" | "balances" | "recalls" | "notes"; title: string; empty: string; total: number; items: TodayItem[] }

const SHOW = 5;
const chart = (id: string, label = "Open chart"): TodayAction => ({ kind: "link", href: `/patients/${id}`, label });
const section = (s: Omit<TodaySection, "total" | "items">, all: TodayItem[]): TodaySection => ({ ...s, total: all.length, items: all.slice(0, SHOW) });

/** The next best actions for this role. A fixed number of queries, however long the lists are. */
export async function getToday(actor: Actor, now = new Date()): Promise<TodaySection[]> {
  assertCan(actor.role, "patient.read");
  const db = getDb();
  const out: TodaySection[] = [];
  const seen = new Set<string>();
  const name = (r: { f: string; l: string }) => `${r.f} ${r.l}`;
  const nowIso = now.toISOString();

  if (can(actor.role, "patient.insurance.read")) {
    const to = new Date(now.getTime() + 48 * 3600_000).toISOString();
    const appts = (await db.select({ a: appointments, f: patients.firstName, l: patients.lastName }).from(appointments)
      .innerJoin(patients, eq(patients.id, appointments.patientId)).where(and(gte(appointments.startsAt, nowIso), lt(appointments.startsAt, to))).orderBy(asc(appointments.startsAt)))
      .filter((r) => isActive(r.a.status) && r.a.status !== "completed");
    const snaps = await latestSnapshots(db, [...new Set(appts.map((r) => r.a.patientId))]);
    const done = new Set<string>(), problems: TodayItem[] = [], unchecked: TodayItem[] = [];
    for (const r of appts) {
      const pid = r.a.patientId;
      if (done.has(pid)) continue;
      done.add(pid);
      const s = snaps.get(pid);
      const when = new Date(r.a.startsAt).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" });
      if (!isFresh(s, now)) unchecked.push({ key: pid, title: name(r), detail: `${r.a.kind}, ${when}. Insurance not verified.`, action: chart(pid), tone: "info" });
      else if (s!.status !== "verified") problems.push({ key: pid, title: name(r), detail: `${r.a.kind}, ${when}. ${snapshotIssues(s!).join(". ")}.`, action: chart(pid), tone: s!.status === "failed" ? "error" : "warn" });
    }
    out.push(section({ id: "insurance", title: "Insurance for the next 48 hours", empty: "Everyone booked is verified." }, [...problems, ...unchecked]));
  }

  if (can(actor.role, "billing.read")) {
    // Asked for by status, so an old denial is not pushed off the page by newer claims.
    const open = [...(await listClaims(actor, { status: "rejected" })), ...(await listClaims(actor, { status: "draft" }))];
    out.push(section({ id: "claims", title: "Denied and unsent claims", empty: "No denied or unsent claims." }, open.map((c) => ({
      key: c.id, title: c.patient, tone: c.status === "rejected" ? "error" : "warn",
      detail: c.status === "rejected" ? `Denied by ${c.carrier}: ${c.rejectReason ?? "no reason given"}` : `${usd(c.feeCents)} to ${c.carrier}. ${c.blockers ? `${c.blockers} to fix before sending.` : "Ready to send."}`,
      action: { kind: "link", href: `/claims/${c.id}`, label: c.status === "rejected" ? "Appeal" : "Review" },
    }))));
  }

  const items = await db.select({ i: treatmentItems, f: patients.firstName, l: patients.lastName }).from(treatmentItems)
    .innerJoin(patients, eq(patients.id, treatmentItems.patientId)).where(inArray(treatmentItems.status, ["proposed", "accepted"]));
  const booked = new Set((await db.select({ pid: appointments.patientId, status: appointments.status }).from(appointments).where(gte(appointments.startsAt, nowIso))).filter((a) => isActive(a.status)).map((a) => a.pid));
  const byPatient = new Map<string, { name: string; fee: number; n: number }>();
  for (const r of items) {
    if (booked.has(r.i.patientId)) continue;
    const cur = byPatient.get(r.i.patientId) ?? { name: name(r), fee: 0, n: 0 };
    byPatient.set(r.i.patientId, { name: cur.name, fee: cur.fee + r.i.feeCents, n: cur.n + 1 });
  }
  out.push(section({ id: "unscheduled", title: "Unscheduled treatment", empty: "All planned treatment has a visit booked." },
    [...byPatient].sort((a, b) => b[1].fee - a[1].fee).map(([pid, v]) => ({
      key: pid, title: v.name, tone: "warn", action: chart(pid),
      detail: `${v.n} planned procedure${v.n > 1 ? "s" : ""}${can(actor.role, "billing.read") ? `, ${usd(v.fee)}` : ""}. No visit booked.`,
    }))));

  if (can(actor.role, "billing.read")) {
    const total = sql<number>`sum(${ledgerEntries.amountCents})`;
    const rows = await db.select({ pid: ledgerEntries.patientId, f: patients.firstName, l: patients.lastName, total }).from(ledgerEntries)
      .innerJoin(patients, eq(patients.id, ledgerEntries.patientId)).groupBy(ledgerEntries.patientId).having(sql`sum(${ledgerEntries.amountCents}) > 0`).orderBy(sql`${total} desc`);
    out.push(section({ id: "balances", title: "Open balances", empty: "No open balances." },
      rows.map((r) => ({ key: r.pid, title: name(r), detail: `${usd(r.total)} outstanding.`, tone: "info", action: chart(r.pid) }))));
  }

  if (can(actor.role, "schedule.write")) {
    const rows = await db.select({ r: recalls, f: patients.firstName, l: patients.lastName }).from(recalls)
      .innerJoin(patients, eq(patients.id, recalls.patientId)).where(and(eq(recalls.status, "due"), lte(recalls.dueDate, nowIso.slice(0, 10)))).orderBy(asc(recalls.dueDate));
    out.push(section({ id: "recalls", title: "Overdue recalls", empty: "No overdue recalls." },
      rows.map((r) => ({ key: r.r.patientId, title: name(r), detail: `${r.r.kind}, due ${r.r.dueDate}.`, tone: "warn", action: { kind: "recall", id: r.r.id, label: "Mark contacted" } }))));
  }

  if (can(actor.role, "patient.medical.read")) {
    const rows = await db.select({ n: clinicalNotes, f: patients.firstName, l: patients.lastName }).from(clinicalNotes)
      .innerJoin(patients, eq(patients.id, clinicalNotes.patientId)).where(isNull(clinicalNotes.signedAt)).orderBy(asc(clinicalNotes.createdAt));
    out.push(section({ id: "notes", title: "Unsigned notes", empty: "Every note is signed." },
      rows.map((r) => ({ key: r.n.patientId, title: name(r), detail: r.n.body, tone: "info", action: { kind: "sign", id: r.n.id, label: "Sign note" } }))));
  }

  for (const s of out) for (const i of s.items) seen.add(s.id === "claims" ? `claim:${i.key}` : i.key);
  await audit(db, actor, "read", "today_board", undefined, `shown=${[...seen].join(",")}`);
  return out;
}

export async function markRecallContacted(actor: Actor, id: string) {
  assertCan(actor.role, "schedule.write");
  const db = getDb();
  await db.update(recalls).set({ status: "contacted" }).where(eq(recalls.id, id));
  await audit(db, actor, "write", "recall", id, "contacted");
}

export async function signNote(actor: Actor, id: string) {
  assertCan(actor.role, "chart.write");
  const db = getDb();
  const [n] = await db.select().from(clinicalNotes).where(eq(clinicalNotes.id, id));
  if (!n || n.signedAt) throw new ValidationError("That note is already signed or no longer exists.");
  await db.update(clinicalNotes).set({ signedAt: new Date().toISOString(), signedBy: actor.id }).where(eq(clinicalNotes.id, id));
  await audit(db, actor, "write", "clinical_note", id, "signed");
}

/** Claim status counts for the manager header. Aggregate only, no patient data. */
export async function deniedCount(actor: Actor) {
  assertCan(actor.role, "billing.read");
  return (await getDb().select({ id: claims.id }).from(claims).where(eq(claims.status, "rejected"))).length;
}
