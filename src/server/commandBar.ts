import { z } from "zod";
import { assertCan, can } from "@/lib/permissions";
import type { When } from "@/domain/commandParse";
import { formatTime, zonedParts } from "@/domain/time";
import { nearestSlots, businessDaysFrom, slotsOn, type FreeSlot } from "./availability";
import { audit, type Actor } from "./audit";
import { bookAppointment } from "./booking";
import { getDb } from "./db";
import { getTimeZone } from "./practice";
import { searchPatients } from "./patients";
import { parse } from "./validate";

export interface Option { operatoryId: string; providerId: string; startsAt: string; minutes: number; label: string; room: string; provider: string }
export interface PersonRow { id: string; name: string; born: string }
export type Plan =
  | { status: "forbidden" }
  | { status: "need_name" }
  | { status: "no_patient"; name: string }
  | { status: "ambiguous"; people: PersonRow[] }
  | { status: "ok"; patient: PersonRow; kind: string; option: Option; others: Option[]; note: string | null }
  | { status: "none"; patient: PersonRow; kind: string; minutes: number; reason: string; others: Option[] };

const dayLabel = (date: string) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" }).format(new Date(`${date}T12:00:00Z`));
const option = (s: FreeSlot, minutes: number, tz: string): Option => ({ operatoryId: s.operatoryId, providerId: s.providerId, startsAt: s.startsAt, minutes, room: s.room, provider: s.provider, label: `${dayLabel(zonedParts(s.startsAt, tz).date)}, ${formatTime(s.startsAt, tz)}` });

/** People whose first or last name starts with every typed word. */
export async function findPeople(actor: Actor, name: string): Promise<PersonRow[]> {
  const words = name.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const longest = [...words].sort((a, b) => b.length - a.length)[0];
  const rows = await searchPatients(actor, longest, 40);
  return rows
    .filter((r) => words.every((w) => r.firstName.toLowerCase().startsWith(w) || r.lastName.toLowerCase().startsWith(w)))
    .map((r) => ({ id: r.id, name: `${r.firstName} ${r.lastName}`, born: String(r.birthDate).slice(0, 10) }));
}

const whenSchema = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(), part: z.enum(["morning", "afternoon"]).nullable(), minute: z.number().int().min(0).max(1439).nullable() });
const planInput = z.object({ name: z.string().max(60), patientId: z.string().max(40).optional(), when: whenSchema, visit: z.object({ kind: z.string().min(2).max(60), minutes: z.number().int().min(15).max(240) }) });

/**
 * Finds who and when for a typed "book" command. It books nothing. The slot comes from the same availability code the booking
 * form uses (chair and provider both free for the whole visit). If the request does not fit, it says why and offers the nearest.
 */
export async function planBooking(actor: Actor, raw: unknown): Promise<Plan> {
  if (!can(actor.role, "schedule.write")) return { status: "forbidden" };
  const i = parse(planInput, raw);
  const db = getDb(), tz = await getTimeZone();
  let patient: PersonRow | undefined;
  if (i.patientId) {
    assertCan(actor.role, "patient.read");
    const p = await db.patient.findFirst({ where: { id: i.patientId, deletedAt: null }, select: { id: true, firstName: true, lastName: true, birthDate: true } });
    if (p) patient = { id: p.id, name: `${p.firstName} ${p.lastName}`, born: String(p.birthDate).slice(0, 10) };
  } else {
    if (!i.name.trim()) return { status: "need_name" };
    const people = await findPeople(actor, i.name);
    if (people.length === 0) return { status: "no_patient", name: i.name };
    if (people.length > 1) return { status: "ambiguous", people: people.slice(0, 6) };
    patient = people[0];
  }
  if (!patient) return { status: "no_patient", name: i.name };
  const today = zonedParts(new Date(), tz).date;
  const wish = { minutes: i.visit.minutes, part: i.when.part, minute: i.when.minute };
  const dates = i.when.date ? [i.when.date] : businessDaysFrom(today, 10);
  for (const d of dates) {
    const slots = await slotsOn(db, d, wish);
    if (slots.length) {
      const [first, ...rest] = slots;
      return { status: "ok", patient, kind: i.visit.kind, option: option(first, i.visit.minutes, tz), others: rest.slice(0, 3).map((s) => option(s, i.visit.minutes, tz)), note: null };
    }
  }
  const from = i.when.date ?? today;
  const near = await nearestSlots(db, from < today ? today : from, wish, 3);
  const what = `${i.visit.minutes} minutes`;
  const where = i.when.date ? `on ${dayLabel(i.when.date)}` : "in the next two weeks";
  const at = i.when.minute != null ? ` at ${formatTime(new Date(Date.UTC(2000, 0, 1, 0, i.when.minute)), "UTC")}` : i.when.part ? ` in the ${i.when.part}` : "";
  await audit(db, actor, "read", "command_bar", undefined, "booking: no slot fits");
  return { status: "none", patient, kind: i.visit.kind, minutes: i.visit.minutes, reason: `No chair and provider are both free for ${what} ${where}${at}.`, others: near.map((s) => option(s, i.visit.minutes, tz)) };
}

const confirmInput = z.object({ patientId: z.string().min(1).max(40), operatoryId: z.string().min(1).max(40), providerId: z.string().min(1).max(40), startsAt: z.iso.datetime(), minutes: z.number().int().min(15).max(240), kind: z.string().min(2).max(60) });

/** The person pressed Approve. bookAppointment checks the conflict again, because time passes between the card and the click. */
export async function confirmBooking(actor: Actor, raw: unknown) {
  const i = parse(confirmInput, raw);
  const r = await bookAppointment(actor, i);
  return { id: r.id, startsAt: r.startsAt, date: zonedParts(r.startsAt, await getTimeZone()).date };
}

export type Resolved =
  | { kind: "none" }
  | { kind: "book"; plan: Plan; when: When; visit: { kind: string; minutes: number } }
  | { kind: "chart"; name: string; people: PersonRow[] }
  | { kind: "link"; summary: string; href: string }
  | { kind: "denied"; summary: string }
  | { kind: "go"; label: string; href: string };

/** Reads what was typed and works out the card to show. Reads only; nothing here changes a record. */
export async function resolveCommand(actor: Actor & { homePath?: string }, text: string): Promise<Resolved> {
  const { parseCommand } = await import("@/domain/commandParse");
  const { navFor } = await import("@/domain/nav");
  const tz = await getTimeZone();
  const today = zonedParts(new Date(), tz).date;
  const pages = navFor(actor.role, actor.homePath ?? "/").map((n) => ({ label: n.label, href: n.href }));
  const p = parseCommand(String(text).slice(0, 200), today, pages);
  if (!p) return { kind: "none" };
  if (p.kind === "book") return { kind: "book", plan: await planBooking(actor, { name: p.name, when: p.when, visit: p.visit }), when: p.when, visit: p.visit };
  if (p.kind === "chart") { if (!can(actor.role, "patient.read")) return { kind: "denied", summary: "Open a patient chart" }; return { kind: "chart", name: p.name, people: (await findPeople(actor, p.name)).slice(0, 6) }; }
  if (p.kind === "go") { const hit = pages.find((x) => x.label.toLowerCase() === p.target || x.label.toLowerCase().includes(p.target))!; return { kind: "go", label: hit.label, href: hit.href }; }
  const need = p.needs === "billing" ? "billing.read" : p.needs === "case" ? "case.read" : null;
  if (need && !can(actor.role, need)) return { kind: "denied", summary: p.summary };
  return { kind: "link", summary: p.summary, href: p.href };
}
