import { z } from "zod";
import { addDays, formatTime, isWeekend, zonedParts, zonedToUtc } from "@/domain/time";
import { usd } from "@/domain/money";
import { can, type Permission } from "@/lib/permissions";
import { audit, type Actor } from "@/server/audit";
import { getDb } from "@/server/db";
import { searchPatients } from "@/server/patients";
import { getTimeZone } from "@/server/practice";
import { loadKnowledge } from "./knowledge";
import { createProposal, type Proposal } from "./proposals";
import { agentActor } from "@/server/agent";

export interface Citation { label: string; href?: string }
export interface ToolOutcome { data: unknown; citations: Citation[]; proposal?: Proposal }
export interface ToolDef {
  name: string; description: string; kind: "read" | "write"; permission: Permission | null; input: z.ZodType<Record<string, unknown>>;
  run(actor: Actor, input: Record<string, unknown>): Promise<ToolOutcome>;
}

const day = z.string().regex(/^(today|tomorrow|\d{4}-\d{2}-\d{2})$/).default("today");
async function resolveDay(d: string) {
  const tz = await getTimeZone();
  const today = zonedParts(new Date(), tz).date;
  const date = d === "today" ? today : d === "tomorrow" ? addDays(today, 1) : d;
  return { tz, date, start: zonedToUtc(date, 0, tz), end: zonedToUtc(addDays(date, 1), 0, tz) };
}
const patientLink = (id: string, label: string): Citation => ({ label, href: `/patients/${id}` });

export const TOOLS: ToolDef[] = [
  {
    name: "search_patients", description: "Find patients by part of a first or last name.", kind: "read", permission: "patient.read",
    input: z.object({ query: z.string().min(1).max(60) }),
    async run(actor, i) {
      const rows = await searchPatients(actor, String(i.query), 8);
      return { data: { patients: rows.map((r) => ({ id: r.id, name: `${r.firstName} ${r.lastName}` })) }, citations: rows.map((r) => patientLink(r.id, `${r.firstName} ${r.lastName}`)) };
    },
  },
  {
    name: "todays_schedule", description: "List appointments on a day (today, tomorrow or YYYY-MM-DD).", kind: "read", permission: "schedule.read",
    input: z.object({ day }),
    async run(actor, i) {
      const { tz, date, start, end } = await resolveDay(String(i.day ?? "today"));
      const db = getDb();
      const rows = await db.appointment.findMany({ where: { deletedAt: null, startsAt: { gte: start, lt: end }, status: { notIn: ["CANCELLED", "MISSED"] } }, orderBy: { startsAt: "asc" }, include: { patient: { select: { id: true, firstName: true, lastName: true } }, operatory: { select: { name: true } } } });
      await audit(db, agentActor(actor), "read", "schedule", undefined, `day=${date} n=${rows.length} for=${actor.id}`);
      return { data: { date, count: rows.length, appointments: rows.slice(0, 40).map((a) => ({ time: formatTime(a.startsAt, tz), patient: `${a.patient.firstName} ${a.patient.lastName}`, patientId: a.patient.id, kind: a.kind, room: a.operatory.name })) }, citations: [{ label: "Open the schedule", href: "/schedule" }] };
    },
  },
  {
    name: "open_treatment_plans", description: "Treatment items that are proposed or accepted but not yet done.", kind: "read", permission: "chart.read",
    input: z.object({ patientId: z.string().optional() }),
    async run(actor, i) {
      const db = getDb();
      const rows = await db.treatmentItem.findMany({ where: { deletedAt: null, status: { in: ["proposed", "accepted"] }, ...(i.patientId ? { patientId: String(i.patientId) } : {}) }, orderBy: { feeCents: "desc" }, take: 12, include: { patient: { select: { id: true, firstName: true, lastName: true } } } });
      await audit(db, agentActor(actor), "read", "treatment_plans", undefined, `n=${rows.length} for=${actor.id}`);
      return { data: { items: rows.map((r) => ({ patient: `${r.patient.firstName} ${r.patient.lastName}`, patientId: r.patient.id, item: r.label, tooth: r.tooth, status: r.status, fee: usd(r.feeCents) })) }, citations: rows.map((r) => patientLink(r.patient.id, `${r.patient.firstName} ${r.patient.lastName}`)) };
    },
  },
  {
    name: "unpaid_balances", description: "Patients who owe money, largest first.", kind: "read", permission: "billing.read",
    input: z.object({ limit: z.number().int().min(1).max(20).default(8) }),
    async run(actor, i) {
      const db = getDb();
      const groups = await db.ledgerEntry.groupBy({ by: ["patientId"], _sum: { amountCents: true } });
      const owing = groups.filter((g) => (g._sum.amountCents ?? 0) > 0).sort((a, b) => (b._sum.amountCents ?? 0) - (a._sum.amountCents ?? 0)).slice(0, Number(i.limit ?? 8));
      const people = await db.patient.findMany({ where: { id: { in: owing.map((o) => o.patientId) } }, select: { id: true, firstName: true, lastName: true } });
      await audit(db, agentActor(actor), "read", "ledger", undefined, `n=${owing.length} for=${actor.id}`);
      const rows = owing.map((o) => { const p = people.find((x) => x.id === o.patientId)!; return { patient: `${p.firstName} ${p.lastName}`, patientId: p.id, owes: usd(o._sum.amountCents ?? 0) }; });
      return { data: { balances: rows }, citations: rows.map((r) => patientLink(r.patientId, r.patient)) };
    },
  },
  {
    name: "cases_and_printers", description: "Cases in production by stage, and print jobs with their status.", kind: "read", permission: "case.read",
    input: z.object({}),
    async run(actor) {
      const db = getDb();
      const [cases, jobs] = await Promise.all([
        db.case.findMany({ where: { state: { notIn: ["delivered", "billed"] } }, orderBy: { dueAt: "asc" }, take: 12, include: { patient: { select: { firstName: true, lastName: true } } } }),
        db.printJob.findMany({ where: { status: { notIn: ["done", "cancelled"] } }, take: 8 }),
      ]);
      await audit(db, agentActor(actor), "read", "case_list", undefined, `n=${cases.length} for=${actor.id}`);
      return { data: { cases: cases.map((c) => ({ id: c.id, what: c.type.replace(/_/g, " "), patient: `${c.patient.firstName} ${c.patient.lastName}`, stage: c.state.replace(/_/g, " "), sameDay: c.sameDay })), printJobs: jobs.map((j) => ({ kit: j.kit, material: j.material, status: j.status })), note: "Printer and scanner events are simulated in this demo." }, citations: cases.slice(0, 6).map((c) => ({ label: `${c.type.replace(/_/g, " ")} case`, href: `/cases/${c.id}` })) };
    },
  },
  {
    name: "find_schedule_gaps", description: "Free time in each room on a day, with recall patients who could fill it.", kind: "read", permission: "schedule.read",
    input: z.object({ day, minMinutes: z.number().int().min(15).max(180).default(45) }),
    async run(actor, i) {
      const { tz, date, start, end } = await resolveDay(String(i.day ?? "tomorrow"));
      if (isWeekend(date)) return { data: { date, closed: true, gaps: [], suggestions: [] }, citations: [] };
      const db = getDb();
      const min = Number(i.minMinutes ?? 45);
      const [ops, appts] = await Promise.all([
        db.operatory.findMany({ orderBy: { sortOrder: "asc" } }),
        db.appointment.findMany({ where: { deletedAt: null, startsAt: { gte: start, lt: end }, status: { notIn: ["CANCELLED", "MISSED"] } }, orderBy: { startsAt: "asc" } }),
      ]);
      const allProviders = await db.appointment.groupBy({ by: ["operatoryId", "providerId"], _count: true });
      const providerFor = (opId: string) => allProviders.filter((g) => g.operatoryId === opId).sort((a, b) => b._count - a._count)[0]?.providerId;
      const gaps: { operatoryId: string; room: string; providerId: string; startsAt: string; from: string; to: string; minutes: number }[] = [];
      for (const op of ops) {
        const pid = providerFor(op.id); if (!pid) continue;
        let cursor = zonedToUtc(date, 8 * 60, tz).getTime(); const close = zonedToUtc(date, 17 * 60, tz).getTime();
        for (const a of appts.filter((x) => x.operatoryId === op.id || x.providerId === pid)) {
          if (a.startsAt.getTime() - cursor >= min * 60_000) gaps.push({ operatoryId: op.id, room: op.name, providerId: pid, startsAt: new Date(cursor).toISOString(), from: formatTime(new Date(cursor), tz), to: formatTime(a.startsAt, tz), minutes: Math.round((a.startsAt.getTime() - cursor) / 60_000) });
          cursor = Math.max(cursor, a.endsAt.getTime());
        }
        if (close - cursor >= min * 60_000) gaps.push({ operatoryId: op.id, room: op.name, providerId: pid, startsAt: new Date(cursor).toISOString(), from: formatTime(new Date(cursor), tz), to: formatTime(new Date(close), tz), minutes: Math.round((close - cursor) / 60_000) });
      }
      const recalls = can(actor.role, "patient.read") ? await db.recall.findMany({ where: { status: "due" }, orderBy: { dueDate: "asc" }, take: 6, include: { patient: { select: { id: true, firstName: true, lastName: true } } } }) : [];
      const busy = new Set(appts.map((a) => a.patientId));
      const free = recalls.filter((r) => !busy.has(r.patientId));
      const picked = gaps.slice(0, 6);
      await audit(db, agentActor(actor), "read", "schedule", undefined, `gaps day=${date} n=${picked.length} for=${actor.id}`);
      return {
        data: { date, gaps: picked, suggestions: free.map((r) => ({ patientId: r.patient.id, patient: `${r.patient.firstName} ${r.patient.lastName}`, reason: `${r.kind}, due ${r.dueDate}` })) },
        citations: [{ label: "Open the schedule", href: "/schedule" }, ...free.map((r) => patientLink(r.patient.id, `${r.patient.firstName} ${r.patient.lastName}`))],
      };
    },
  },
  {
    name: "unsigned_notes", description: "Clinical notes that are written but not yet signed, oldest first.", kind: "read", permission: "notes.read",
    input: z.object({ limit: z.number().int().min(1).max(20).default(8) }),
    async run(actor, i) {
      const db = getDb();
      const rows = await db.clinicalNote.findMany({ where: { signedAt: null }, orderBy: { createdAt: "asc" }, take: Number(i.limit ?? 8), include: { patient: { select: { id: true, firstName: true, lastName: true } } } });
      await audit(db, agentActor(actor), "read", "clinical_note", undefined, `unsigned n=${rows.length} for=${actor.id}`);
      const tz = await getTimeZone();
      const notes = rows.map((r) => ({ patient: `${r.patient.firstName} ${r.patient.lastName}`, patientId: r.patient.id, author: r.author, written: zonedParts(r.createdAt, tz).date }));
      return { data: { notes }, citations: notes.map((n) => patientLink(n.patientId, n.patient)) };
    },
  },
  {
    name: "denied_claims", description: "Insurance claims the payer rejected, with the stated reason.", kind: "read", permission: "billing.read",
    input: z.object({ limit: z.number().int().min(1).max(20).default(8) }),
    async run(actor, i) {
      const db = getDb();
      const rows = await db.claim.findMany({ where: { status: "rejected" }, orderBy: { createdAt: "desc" }, take: Number(i.limit ?? 8), include: { patient: { select: { id: true, firstName: true, lastName: true } } } });
      await audit(db, agentActor(actor), "read", "claim", undefined, `rejected n=${rows.length} for=${actor.id}`);
      const claims = rows.map((r) => ({ id: r.id, patient: `${r.patient.firstName} ${r.patient.lastName}`, patientId: r.patient.id, carrier: r.carrier, reason: r.rejectReason ?? "No reason recorded" }));
      return { data: { claims }, citations: claims.map((c) => ({ label: `${c.patient}, claim`, href: `/claims/${c.id}` })) };
    },
  },
  {
    name: "due_recalls", description: "Patients whose recall (cleaning or exam) is due and not yet scheduled, most overdue first.", kind: "read", permission: "schedule.read",
    input: z.object({ limit: z.number().int().min(1).max(20).default(8) }),
    async run(actor, i) {
      const db = getDb();
      const rows = await db.recall.findMany({ where: { status: { in: ["due", "contacted"] } }, orderBy: { dueDate: "asc" }, take: Number(i.limit ?? 8), include: { patient: { select: { id: true, firstName: true, lastName: true } } } });
      await audit(db, agentActor(actor), "read", "recall", undefined, `n=${rows.length} for=${actor.id}`);
      const recalls = rows.map((r) => ({ patient: `${r.patient.firstName} ${r.patient.lastName}`, patientId: r.patient.id, kind: r.kind, due: r.dueDate, status: r.status }));
      return { data: { recalls }, citations: recalls.map((r) => patientLink(r.patientId, r.patient)) };
    },
  },
  {
    name: "summarize_case_timeline", description: "The event history of one case, in order.", kind: "read", permission: "case.read",
    input: z.object({ caseId: z.string().min(1) }),
    async run(actor, i) {
      const db = getDb();
      const c = await db.case.findUnique({ where: { id: String(i.caseId) }, include: { patient: { select: { firstName: true, lastName: true } }, events: { orderBy: { at: "asc" } } } });
      if (!c) return { data: { error: "Case not found" }, citations: [] };
      await audit(db, agentActor(actor), "read", "case", c.id, `timeline for=${actor.id}`);
      return { data: { case: `${c.type.replace(/_/g, " ")} for ${c.patient.firstName} ${c.patient.lastName}`, stage: c.state.replace(/_/g, " "), reprints: c.reprintCount, events: c.events.map((e) => ({ at: e.at.toISOString().slice(0, 16).replace("T", " "), event: e.type.replace(/_/g, " ").toLowerCase(), to: e.toState?.replace(/_/g, " ") ?? null, reason: e.reason })) }, citations: [{ label: "Open the case", href: `/cases/${c.id}` }] };
    },
  },
  {
    name: "practice_policy", description: "Answer a practice policy question from the knowledge base documents.", kind: "read", permission: null,
    input: z.object({ question: z.string().min(2).max(300) }),
    async run(_actor, i) {
      const hits = loadKnowledge().search(String(i.question), 3);
      return { data: { passages: hits.map((h) => ({ source: h.title, text: h.text })), found: hits.length > 0 }, citations: hits.map((h) => ({ label: h.title, href: `/kb/${h.doc}` })) };
    },
  },
  {
    name: "propose_booking", description: "Propose booking a patient into a free slot. A person must approve it before anything is booked.", kind: "write", permission: "schedule.write",
    input: z.object({ patientId: z.string().min(1), operatoryId: z.string().min(1), providerId: z.string().min(1), startsAt: z.iso.datetime(), minutes: z.number().int().min(15).max(240).default(60), kind: z.string().min(2).max(60).default("Cleaning and exam") }),
    async run(actor, i) {
      const db = getDb();
      const p = await db.patient.findFirst({ where: { id: String(i.patientId), deletedAt: null }, select: { id: true, firstName: true, lastName: true } });
      if (!p) return { data: { error: "Patient not found" }, citations: [] };
      const tz = await getTimeZone();
      const when = new Date(String(i.startsAt));
      const summary = `Book ${p.firstName} ${p.lastName} for ${String(i.kind)} on ${new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(when)} (${Number(i.minutes)} min)`;
      const proposal = await createProposal(actor, { type: "book_appointment", summary, payload: { patientId: p.id, operatoryId: String(i.operatoryId), providerId: String(i.providerId), startsAt: when.toISOString(), minutes: Number(i.minutes), kind: String(i.kind) } });
      return { data: { proposed: summary, status: "waiting for approval" }, citations: [patientLink(p.id, `${p.firstName} ${p.lastName}`)], proposal };
    },
  },
  {
    name: "draft_patient_message", description: "Draft a text or email to a patient. It is simulated and only 'sent' after a person approves.", kind: "write", permission: "patient.demographics.write",
    input: z.object({ patientId: z.string().min(1), purpose: z.enum(["reminder", "recall", "balance", "custom"]).default("reminder"), note: z.string().max(300).optional() }),
    async run(actor, i) {
      const db = getDb();
      const p = await db.patient.findFirst({ where: { id: String(i.patientId), deletedAt: null }, select: { id: true, firstName: true, lastName: true } });
      if (!p) return { data: { error: "Patient not found" }, citations: [] };
      const body = messageBody(String(i.purpose), p.firstName, i.note ? String(i.note) : undefined);
      const proposal = await createProposal(actor, { type: "send_message", summary: `Send ${String(i.purpose)} message to ${p.firstName} ${p.lastName} (simulated)`, payload: { patientId: p.id, channel: "sms", body } });
      return { data: { draft: body, status: "waiting for approval" }, citations: [patientLink(p.id, `${p.firstName} ${p.lastName}`)], proposal };
    },
  },
];

export function messageBody(purpose: string, first: string, note?: string): string {
  const base: Record<string, string> = {
    reminder: `Hi ${first}, this is a reminder of your upcoming visit. Reply or call (555) 010-0100 to change it.`,
    recall: `Hi ${first}, it is time to schedule your cleaning and exam. Call (555) 010-0100 or reply with a day that works for you.`,
    balance: `Hi ${first}, our records show a balance on your account. You can pay at the front desk or call (555) 010-0100 with questions.`,
    custom: `Hi ${first}, `,
  };
  return `${base[purpose] ?? base.custom}${note ? ` ${note}` : ""}`;
}

export const toolByName = (n: string) => TOOLS.find((t) => t.name === n);
export const toolsFor = (actor: Actor) => TOOLS.filter((t) => t.permission === null || can(actor.role, t.permission));

/** Runs one tool with a permission check and input validation. A refusal is data, never a throw. */
export async function callTool(actor: Actor, name: string, raw: unknown): Promise<ToolOutcome & { denied?: boolean; error?: string }> {
  const tool = toolByName(name);
  if (!tool) return { data: { error: `Unknown tool ${name}` }, citations: [], error: "unknown_tool" };
  if (tool.permission && !can(actor.role, tool.permission)) {
    await audit(getDb(), agentActor(actor), "denied", "copilot_tool", undefined, `tool=${name} perm=${tool.permission} for=${actor.id}`);
    return { data: { error: "forbidden", message: "This role is not allowed to do that." }, citations: [], denied: true };
  }
  const parsed = tool.input.safeParse(raw ?? {});
  if (!parsed.success) return { data: { error: "invalid_input", message: parsed.error.issues.map((x) => x.message).join("; ") }, citations: [], error: "invalid_input" };
  return tool.run(actor, parsed.data);
}
