import { desc, eq, inArray } from "drizzle-orm";
import { createHash, randomUUID } from "node:crypto";
import { getDb, type Db } from "@/db/client";
import { aiActions, claimAttachments, claimLines, claims, patients, procedureHistory } from "@/db/schema";
import { audit, type Actor } from "@/auth/audit";
import { assertCan, can } from "@/auth/permissions";
import { clearinghouse } from "@/adapters/clearinghouse";
import { appealInput, appealOutput, APPEAL_PROMPT, llmProvider } from "@/adapters/llm";
import { blocking, scanClaim, type Attachment, type Issue } from "@/domain/claimRules";
import { getCdt } from "@/domain/cdt";
import { ValidationError } from "@/data/chart";

type Claim = typeof claims.$inferSelect;
export const CLAIM_PAGE = 50;

/** Lines, attachments and history for a set of claims in three queries, whatever the set size. */
async function related(db: Db, rows: Claim[]) {
  const ids = rows.map((c) => c.id), pids = [...new Set(rows.map((c) => c.patientId))];
  const lines = ids.length ? await db.select().from(claimLines).where(inArray(claimLines.claimId, ids)) : [];
  const files = ids.length ? await db.select().from(claimAttachments).where(inArray(claimAttachments.claimId, ids)) : [];
  const history = pids.length ? await db.select().from(procedureHistory).where(inArray(procedureHistory.patientId, pids)) : [];
  return (c: Claim) => {
    const l = lines.filter((x) => x.claimId === c.id), a = files.filter((x) => x.claimId === c.id);
    const open = c.status === "draft" || c.status === "rejected";
    const issues: Issue[] = open ? scanClaim({
      lines: l, narrative: c.narrative, attachments: a.map((x) => x.kind as Attachment),
      dateOfService: c.dateOfService ?? c.createdAt, history: history.filter((h) => h.patientId === c.patientId),
    }) : [];
    return { lines: l, attachments: a, issues, feeCents: l.reduce((s, x) => s + x.feeCents, 0) };
  };
}

export async function listClaims(actor: Actor, opts: { status?: Claim["status"]; page?: number } = {}) {
  assertCan(actor.role, "billing.read");
  const db = getDb();
  const page = Math.max(0, opts.page ?? 0);
  const rows = await db.select({ c: claims, f: patients.firstName, l: patients.lastName }).from(claims)
    .innerJoin(patients, eq(patients.id, claims.patientId))
    .where(opts.status ? eq(claims.status, opts.status) : undefined)
    .orderBy(desc(claims.createdAt)).limit(CLAIM_PAGE).offset(page * CLAIM_PAGE);
  const detail = await related(db, rows.map((r) => r.c));
  await audit(db, actor, "read", "claim_list", undefined, `n=${rows.length}`);
  return rows.map(({ c, f, l }) => {
    const d = detail(c);
    return { id: c.id, patient: `${f} ${l}`, carrier: c.carrier, status: c.status, dateOfService: (c.dateOfService ?? c.createdAt).slice(0, 10), rejectReason: c.rejectReason, feeCents: d.feeCents, blockers: blocking(d.issues).length };
  });
}

async function load(db: Db, id: string) {
  const [c] = await db.select().from(claims).where(eq(claims.id, id));
  if (!c) throw new ValidationError("Claim not found");
  return { claim: c, ...(await related(db, [c]))(c) };
}

export async function getClaim(actor: Actor, id: string) {
  assertCan(actor.role, "billing.read");
  const db = getDb();
  const [c] = await db.select().from(claims).where(eq(claims.id, id));
  if (!c) return null;
  const detail = (await related(db, [c]))(c);
  const [p] = await db.select({ id: patients.id, f: patients.firstName, l: patients.lastName }).from(patients).where(eq(patients.id, c.patientId));
  const suggestions = await db.select().from(aiActions).where(eq(aiActions.feature, `appeal:${id}`)).orderBy(desc(aiActions.at));
  await audit(db, actor, "read", "claim", id);
  return { claim: c, patient: { id: p.id, name: `${p.f} ${p.l}` }, ...detail, suggestion: suggestions.find((x) => x.status === "suggested") ?? null };
}

function assertOpen(c: Claim) {
  if (c.status !== "draft" && c.status !== "rejected") throw new ValidationError("This claim has already been sent.");
}

export async function saveNarrative(actor: Actor, id: string, narrative: string) {
  assertCan(actor.role, "billing.write");
  const db = getDb();
  const { claim } = await load(db, id);
  assertOpen(claim);
  await db.update(claims).set({ narrative: narrative.trim().slice(0, 2000) || null }).where(eq(claims.id, id));
  await audit(db, actor, "write", "claim", id, "narrative");
}

export async function attachRecord(actor: Actor, id: string, kind: Attachment) {
  assertCan(actor.role, "billing.write");
  if (kind !== "xray" && kind !== "perio_chart") throw new ValidationError("Unknown attachment type");
  const db = getDb();
  const { claim, attachments } = await load(db, id);
  assertOpen(claim);
  if (attachments.some((a) => a.kind === kind)) return;
  const [p] = await db.select().from(patients).where(eq(patients.id, claim.patientId));
  const ref = kind === "xray" ? p.imagingAssetId ?? "demo-sample-radiograph" : "demo-sample-perio-chart";
  await db.insert(claimAttachments).values({ id: `ca_${randomUUID().slice(0, 8)}`, claimId: id, kind, ref, at: new Date().toISOString() });
  await audit(db, actor, "write", "claim", id, `attach=${kind}`);
}

export async function setSurfaces(actor: Actor, id: string, lineId: string, surfaces: string) {
  assertCan(actor.role, "billing.write");
  const value = surfaces.trim().toUpperCase();
  if (!/^[MODBL]{0,5}$/.test(value)) throw new ValidationError("Surfaces are letters from M, O, D, B, L.");
  const db = getDb();
  const { claim, lines } = await load(db, id);
  assertOpen(claim);
  if (!lines.some((l) => l.id === lineId)) throw new ValidationError("Unknown claim line");
  await db.update(claimLines).set({ surfaces: value }).where(eq(claimLines.id, lineId));
  await audit(db, actor, "write", "claim", id, `surfaces=${value}`);
}

/** Claim Shield is enforced here, on the server, so no screen can send a blocked claim. */
export async function submitClaim(actor: Actor, id: string) {
  assertCan(actor.role, "billing.write");
  const db = getDb();
  const { claim, lines, attachments, issues } = await load(db, id);
  assertOpen(claim);
  const stop = blocking(issues);
  if (stop.length) throw new ValidationError(`Claim Shield found ${stop.length} problem${stop.length > 1 ? "s" : ""}. Open claim ${id} to fix them.`);
  const r = await clearinghouse.submit({ claimId: id, carrier: claim.carrier, lines, narrative: claim.narrative, attachments: attachments.map((a) => a.kind) });
  const now = new Date().toISOString();
  await db.update(claims).set({ status: r.accepted ? "submitted" : "rejected", submittedAt: now, rejectReason: r.reason, payload: JSON.stringify({ mode: clearinghouse.mode, reference: r.reference }) }).where(eq(claims.id, id));
  if (r.accepted) for (const l of lines) await db.insert(procedureHistory).values({ id: `ph_${randomUUID().slice(0, 8)}`, patientId: claim.patientId, cdtCode: l.cdtCode, tooth: l.tooth, performedAt: claim.dateOfService ?? claim.createdAt });
  await audit(db, actor, "write", "claim", id, `submit ${clearinghouse.mode} ${r.reference} accepted=${r.accepted}`);
  return r;
}

export async function draftAppeal(actor: Actor, id: string) {
  assertCan(actor.role, "billing.write");
  const db = getDb();
  const { claim, lines, attachments } = await load(db, id);
  if (claim.status !== "rejected") throw new ValidationError("Appeals are for denied claims.");
  const input = appealInput.parse({
    carrier: claim.carrier, claimId: id, dateOfService: (claim.dateOfService ?? claim.createdAt).slice(0, 10), denialReason: claim.rejectReason ?? "Not given",
    lines: lines.map((l) => ({ cdtCode: l.cdtCode, label: getCdt(l.cdtCode).label, tooth: l.tooth })), narrative: claim.narrative, attachments: attachments.map((a) => a.kind),
  });
  const output = appealOutput.parse(await llmProvider.draftAppeal(input));
  const actionId = `ai_${randomUUID().slice(0, 8)}`;
  const json = JSON.stringify(input);
  await db.insert(aiActions).values({
    id: actionId, feature: `appeal:${id}`, mode: llmProvider.mode === "mock" ? "mock" : "live", inputHash: createHash("sha256").update(json).digest("hex"),
    input: json, promptVersion: APPEAL_PROMPT.version, output: JSON.stringify(output), status: "suggested", at: new Date().toISOString(),
  });
  await audit(db, actor, "write", "ai_action", actionId, `appeal claim=${id} ${APPEAL_PROMPT.version}`);
  return actionId;
}

/** A person accepts or rejects every suggestion; only an accepted letter is saved on the claim. */
export async function decideAppeal(actor: Actor, actionId: string, accept: boolean) {
  assertCan(actor.role, "billing.write");
  const db = getDb();
  const [a] = await db.select().from(aiActions).where(eq(aiActions.id, actionId));
  if (!a || a.status !== "suggested" || !a.feature.startsWith("appeal:")) throw new ValidationError("That suggestion is no longer open.");
  await db.update(aiActions).set({ status: accept ? "approved" : "rejected", approvedBy: can(actor.role, "billing.write") ? actor.id : null, decidedAt: new Date().toISOString() }).where(eq(aiActions.id, actionId));
  if (accept) await db.update(claims).set({ appealDraft: appealOutput.parse(JSON.parse(a.output)).letter }).where(eq(claims.id, a.feature.slice(7)));
  await audit(db, actor, "write", "ai_action", actionId, accept ? "approved" : "rejected");
}
