// Synthetic demo data only. Patients come from the public Synthea sample; staff are invented.
import fs from "node:fs";
import bcrypt from "bcryptjs";
import { CASE_STATES, transition, type CaseEvent, type CaseSnapshot } from "@/domain/caseMachine";
import { PROCEDURES, estimate, getProcedure, type ProcedureCode } from "@/domain/procedures";
import {
  KIT_FOR_INDICATION, MATERIAL_FOR_INDICATION, PRINT_MINUTES, WASH_MINUTES, CURE_MINUTES, QC_MINUTES,
  RESIN_COST_CENTS_PER_ML, RESIN_ML_PER_UNIT,
} from "@/domain/config";
import { pipelineStatus } from "@/domain/pipeline";
import { addDays, DEFAULT_TZ, zonedParts, zonedToUtc } from "@/domain/time";
import { DEMO_PASSWORD, DEMO_USERS } from "@/lib/demo";
import type { AppointmentStatus } from "@/generated/prisma/enums";
import type { Db } from "./db";
import { generatePatients } from "./seedGenerated";
import meshDoc from "@/data/meshes.json";
import { FIXTURE_DATASET, FIXTURE_LICENSE, FIXTURE_NAMES, FIXTURE_SOURCE, fixtureKey, fixtureSrc } from "@/lib/mesh-fixtures";

const MIN = 60_000;
const TARGET_PATIENTS = 200;
const HISTORY_DAYS = 365;
// Deterministic RNG so the demo is reproducible.
function rng(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

interface Item { label: string; since: string }
interface Extract { patients: { syntheaId: string; first: string; last: string; birth: string; sex: string; city: string; state: string; payer: string; conditions: Item[]; medications: Item[]; allergies: Item[] }[] }

const DURATIONS: Record<string, number> = { "SR-301": 45, "SR-401": 90, "SR-901": 30, "SR-801": 30 };
const KINDS: [kind: string, minutes: number, code: ProcedureCode][] = [
  ["Comprehensive exam", 60, "SR-102"], ["Cleaning", 60, "SR-201"], ["Filling", 45, "SR-301"],
  ["Crown prep and seat", 90, "SR-401"], ["Night guard delivery", 30, "SR-901"], ["Retainer fitting", 30, "SR-801"],
];
/** Today's book: 26 visits, the same every day, so the schedule is never empty. [op, hour, minute, kind index] */
const TODAY: [number, number, number, number][] = [
  [1, 8, 30, 4], [1, 9, 15, 5], [1, 10, 0, 3], [1, 12, 45, 2], [1, 13, 45, 4], [1, 14, 30, 0], [1, 15, 45, 2],
  [2, 8, 0, 5], [2, 8, 45, 3], [2, 10, 30, 2], [2, 11, 30, 4], [2, 12, 15, 2], [2, 13, 45, 5], [2, 14, 30, 3],
  [3, 8, 30, 1], [3, 9, 45, 0], [3, 11, 0, 1], [3, 12, 15, 1], [3, 14, 0, 0], [3, 15, 15, 1],
  [4, 8, 0, 0], [4, 10, 45, 4], [4, 11, 30, 5], [4, 12, 45, 3], [4, 14, 30, 2], [4, 15, 30, 4],
];

/** Keeps sample coverage believable: Medicare and dual eligibility from age 65, Medicaid for children and adults under 65 only when it is not a young adult on Medicare. */
export function plausiblePayer(payer: string, birth: string, today: string, commercial: readonly string[], r: () => number): string {
  const age = Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${birth}T00:00:00Z`)) / (365.2425 * 864e5));
  if ((payer === "Medicare" || payer === "Dual Eligible") && age < 65) return r() < 0.6 ? commercial[Math.floor(r() * commercial.length)] : "No insurance";
  if (payer !== "Medicare" && payer !== "Dual Eligible" && age >= 65 && payer !== "No insurance" && r() < 0.5) return "Medicare";
  return payer;
}

export async function isSeeded(db: Db) { return (await db.practice.count()) > 0; }

export async function wipe(db: Db) {
  const tables = await db.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = current_schema() AND tablename <> '_prisma_migrations'`;
  await db.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
}

export async function seed(db: Db, opts: { now?: Date } = {}) {
  const r = rng(20261215);
  const pickOf = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
  const now = opts.now ?? new Date();
  const tz = DEFAULT_TZ;
  const today = zonedParts(now, tz).date;
  const at = (dayOffset: number, h: number, m = 0) => zonedToUtc(addDays(today, dayOffset), h * 60 + m, tz);
  const dateOnly = (offset: number) => addDays(today, offset);

  const extract: Extract = JSON.parse(fs.readFileSync("data/seed/synthea-extract.json", "utf-8"));
  const imaging: { id: string; kind: string; src: string; dataset: string; license: string; url: string }[] = JSON.parse(fs.readFileSync("src/data/imaging.json", "utf-8"));

  const practiceId = (await db.practice.create({ data: { name: "Maple Street Dental (fictional)", timeZone: tz, onboardedAt: now } })).id;

  // Staff (fictional)
  const users: Record<string, string> = {};
  for (const u of DEMO_USERS) {
    const row = await db.user.create({ data: { practiceId, email: u.email, passwordHash: await bcrypt.hash(DEMO_PASSWORD, 10), name: u.name, role: u.role, homePath: u.homePath } });
    users[u.key] = row.id;
  }
  const providerIds: string[] = [];
  for (const p of [
    { name: "Dr. Priya Raman", kind: "dentist", userId: users.dentist }, { name: "Dr. Marcus Chen", kind: "dentist" },
    { name: "Alex Rivera, RDH", kind: "hygienist", userId: users.hygienist }, { name: "Dr. Elena Park", kind: "dentist" },
  ]) providerIds.push((await db.provider.create({ data: { practiceId, ...p } })).id);
  const opIds: string[] = [];
  for (const n of [1, 2, 3, 4]) opIds.push((await db.operatory.create({ data: { practiceId, name: `Op ${n}`, sortOrder: n } })).id);

  const typeIds = new Map<string, string>();
  for (const c of PROCEDURES) {
    const row = await db.procedureType.create({ data: { code: c.code, name: c.label, defaultDurationMin: DURATIONS[c.code] ?? 60, fee: c.feeCents } });
    typeIds.set(c.code, row.id);
  }

  // Imaging assets, attached to patients at random (UI must say "sample image", see /privacy)
  const assets = await db.imagingAsset.createManyAndReturn({
    data: [
      ...imaging.map((i) => ({ key: i.id, kind: i.kind, src: i.src, dataset: i.dataset, license: i.license, sourceUrl: i.url })),
      // Scan meshes: 8 public ProsthoObjects3D scans (CC BY 4.0, real patients) in public/meshes, plus generated fixtures (src/lib/mesh-fixtures) used by tests and upload checks.
      ...meshDoc.meshes.map((m) => ({ key: m.id, kind: "mesh", src: m.src, dataset: meshDoc.dataset, license: meshDoc.license, sourceUrl: meshDoc.url })),
      ...FIXTURE_NAMES.map((n) => ({ key: fixtureKey(n), kind: "mesh", src: fixtureSrc(n), dataset: FIXTURE_DATASET, license: FIXTURE_LICENSE, sourceUrl: FIXTURE_SOURCE })),
    ],
  });
  const assetId = new Map(assets.map((a) => [a.key, a.id]));
  const panos = imaging.filter((i) => i.kind === "pano");

  // Patients from the public Synthea sample
  const carriers: Record<string, { basic: number; major: number; max: number }> = {
    Aetna: { basic: 0.8, major: 0.5, max: 150000 }, Anthem: { basic: 0.8, major: 0.5, max: 150000 }, "Blue Cross Blue Shield": { basic: 0.8, major: 0.5, max: 200000 },
    "Cigna Health": { basic: 0.8, major: 0.5, max: 150000 }, Humana: { basic: 0.7, major: 0.5, max: 100000 }, UnitedHealthcare: { basic: 0.8, major: 0.5, max: 150000 },
    Medicaid: { basic: 1, major: 0.2, max: 100000 }, Medicare: { basic: 0, major: 0, max: 0 }, "Dual Eligible": { basic: 0.5, major: 0.2, max: 50000 }, "No insurance": { basic: 0, major: 0, max: 0 },
  };
  const patientIds: string[] = [];
  const commercial = ["Aetna", "Anthem", "Blue Cross Blue Shield", "Cigna Health", "Humana", "UnitedHealthcare"];
  // Own stream, so fixing payers never shifts the schedule layout the rest of the seed draws from `r`.
  const payerRng = rng(20261216);
  for (const p of extract.patients) {
    p.payer = plausiblePayer(p.payer, p.birth, today, commercial, payerRng);
    const img = panos.length ? panos[Math.floor(r() * panos.length)] : undefined;
    const t = carriers[p.payer] ?? carriers["No insurance"];
    const medical = [...p.conditions.map((c) => ({ kind: "condition", ...c })), ...p.medications.map((c) => ({ kind: "medication", ...c })), ...p.allergies.map((c) => ({ kind: "allergy", ...c }))];
    const row = await db.patient.create({
      data: {
        practiceId, firstName: p.first, lastName: p.last, birthDate: p.birth, sex: p.sex, city: p.city, state: p.state, syntheaId: p.syntheaId,
        imagingAssetId: img ? assetId.get(img.id) : null,
        policies: { create: { carrier: p.payer, memberId: `M${String(100000 + Math.floor(r() * 899999))}`, annualMax: t.max, usedYtd: Math.floor(r() * t.max * 0.4), coverageBasic: t.basic, coverageMajor: t.major } },
        medical: { create: medical.map((m) => ({ kind: m.kind, label: m.label, since: m.since })) },
      },
    });
    patientIds.push(row.id);
  }
  const adults = patientIds.filter((_, i) => 2026 - Number(extract.patients[i].birth.slice(0, 4)) >= 18);
  const hero = adults[0];
  // Scenario patients are picked from the end of the adult list, away from the hero.
  const [maxedOut, shield, unscheduled, denied, owing, recallA, recallB] = adults.slice(-7);
  // Invented patients fill the practice out to about 200. They use their own random stream so the
  // Synthea-based scenarios above stay exactly as they were.
  const used = new Set(extract.patients.map((p) => `${p.first} ${p.last}`));
  const extra = await generatePatients(db, practiceId, TARGET_PATIENTS - patientIds.length, rng(7_001), used);
  patientIds.push(...extra.ids);
  const flaky = new Set(extra.adults.filter((_, i) => i % 9 === 0)); // a few habitual no-shows, so the risk list has signal
  const bookable = [...adults.filter((id) => id !== unscheduled), ...extra.adults];

  // Appointments: three weeks back to one week ahead on weekdays, with deliberate mess. Today is fixed.
  const appointment = (patientId: string, op: number, startsAt: Date, minutes: number, kind: string, code: string, status: AppointmentStatus) => ({
    practiceId, patientId, providerId: providerIds[op - 1], operatoryId: opIds[op - 1], procedureTypeId: typeIds.get(code),
    startsAt, endsAt: new Date(startsAt.getTime() + minutes * MIN), kind, status,
  });
  const book: ReturnType<typeof appointment>[] = [];
  const statusFor = (dayOff: number, patientId: string): AppointmentStatus => {
    const x = r();
    if (dayOff > 0) return x < 0.08 ? "CANCELLED" : x < 0.4 ? "CONFIRMED" : "SCHEDULED";
    const miss = flaky.has(patientId) ? 0.35 : 0.06;
    return x < miss ? "MISSED" : x < miss + 0.12 ? "CANCELLED" : "COMPLETED";
  };
  for (let off = -HISTORY_DAYS; off <= 7; off++) {
    if (off === 0 || [0, 6].includes(new Date(`${dateOnly(off)}T12:00:00Z`).getUTCDay())) continue;
    for (let o = 1; o <= 4; o++) {
      let h = 8 * 60;
      while (h < 16.5 * 60) {
        // The last three weeks are busy; older history is thinner so the seed stays quick.
        if (r() < (off < -21 ? 0.7 : 0.25)) { h += 30; continue; }
        // One provider per operatory so a provider can never be double-booked. Op 3 is the hygiene room.
        const pool = o === 3 ? KINDS.filter((k) => ["Cleaning", "Comprehensive exam"].includes(k[0])) : KINDS.filter((k) => k[0] !== "Cleaning");
        const [kind, dur, code] = pickOf(pool);
        const pid = pickOf(bookable);
        book.push(appointment(pid, o, at(off, 0, h), dur, kind, code, statusFor(off, pid)));
        h += dur + 15;
      }
    }
  }
  const others = bookable.filter((id) => id !== hero);
  let slot = 0;
  for (const [op, h, m, k] of TODAY) {
    const [kind, dur, code] = KINDS[k];
    const isHero = op === 1 && h === 10;
    const status: AppointmentStatus = isHero ? "CHECKED_IN" : h < 9 ? "COMPLETED" : h === 9 ? "IN_PROGRESS" : h < 12 ? "CONFIRMED" : "SCHEDULED";
    book.push(appointment(isHero ? hero : others[slot++ % others.length], op, at(0, h, m), dur, isHero ? "Same-day crown" : kind, code, status));
  }
  // Tomorrow's scenario chairs. Drop whatever the generator put in those slots first, so nothing double-books.
  const scenarios = [appointment(maxedOut, 2, at(1, 9), 90, "Crown prep and seat", "SR-401", "SCHEDULED"), appointment(shield, 1, at(1, 11), 45, "Filling", "SR-301", "SCHEDULED")];
  const clear = book.filter((a) => !scenarios.some((s) => (a.operatoryId === s.operatoryId || a.providerId === s.providerId) && a.startsAt < s.endsAt && a.endsAt > s.startsAt));
  const appts = await db.appointment.createManyAndReturn({ data: [...clear, ...scenarios] });
  const heroAppt = appts.find((a) => a.patientId === hero && a.kind === "Same-day crown")!;

  // Resin inventory
  const mats = [...new Set(Object.values(MATERIAL_FOR_INDICATION))];
  const lots = new Map<string, string>(), tanks = new Map<string, string>();
  for (const [i, material] of mats.entries()) {
    const lot = await db.resinLot.create({ data: { practiceId, material, lotNo: `L26${String(i + 1).padStart(3, "0")}`, expires: dateOnly(200 + i * 10) } });
    lots.set(material, lot.id);
    tanks.set(material, (await db.resinTank.create({ data: { practiceId, rfid: `RF-${1000 + i}`, material, lotId: lot.id, capacityMl: 1000, remainingMl: Math.round(250 + r() * 650) } })).id);
  }

  // Cases in every stage. Hero case first: today, crown, stage "planned" (the demo starts from the chair).
  const indications = ["crown", "crown", "crown", "night_guard", "surgical_guide", "retainer", "aligner_model", "denture", "hybrid_denture"] as const;
  const codeFor: Record<string, ProcedureCode> = { crown: "SR-401", night_guard: "SR-901", surgical_guide: "SR-504", retainer: "SR-801", denture: "SR-701", hybrid_denture: "SR-701", aligner_model: "SR-801" };
  const stagePlan: (typeof CASE_STATES)[number][] = ["planned", "scan_received", "design_ready", "design_approved", "queued", "queued", "printing", "washing", "curing", "qc", "delivered", "billed", "billed", "delivered"];
  const path: CaseEvent[] = [{ type: "SCAN_RECEIVED" }, { type: "DESIGN_READY" }, { type: "DESIGN_APPROVED" }, { type: "QUEUED" }, { type: "PRINT_STARTED" }, { type: "PRINT_DONE" }, { type: "WASH_DONE" }, { type: "CURE_DONE" }, { type: "DELIVERED" }, { type: "BILLED" }];
  let heroCaseId = "";
  for (const [k, target] of stagePlan.entries()) {
    const patientId = k === 0 ? hero : adults[(k + 1) % adults.length];
    const ind = k === 0 ? "crown" : indications[k % indications.length];
    const code = codeFor[ind], def = getProcedure(code);
    let created = at(-Math.floor(r() * 12), 8, 30);
    if (k === 0) created = at(0, 8);
    const pickedTooth = pickOf(["36", "46", "16", "26", "14", "24"]);
    const tooth = ind === "crown" ? (k === 0 ? "36" : pickedTooth) : null;
    const heroMesh = meshDoc.meshes.find((m) => m.annotations.some((a) => a.quadrant === "LL" && a.tooth === 6)) ?? meshDoc.meshes[0];
    const meshKey = k === 0 ? heroMesh.id : meshDoc.meshes[k % meshDoc.meshes.length].id;
    const policy = await db.insurancePolicy.findFirstOrThrow({ where: { patientId } });
    const insuranceCents = estimate(code, policy).insuranceCents;
    const item = await db.treatmentItem.create({ data: { patientId, procedureTypeId: typeIds.get(code)!, phase: 1, tooth, procedureCode: code, label: def.label, feeCents: def.feeCents, insuranceCents, status: k === 0 ? "accepted" : "in_case" } });

    let snap: CaseSnapshot = { state: "planned", reprintCount: 0 };
    const events: { type: string; from: string; to: string; reason?: string; at: Date }[] = [];
    let clock = created.getTime();
    for (const e of path) {
      if (snap.state === target) break;
      // Messy data: one case fails its first print (platform adhesion fault), requeues, and prints again.
      if (e.type === "PRINT_STARTED" && k === 6) {
        const st = transition(snap, e); events.push({ type: "PRINT_STARTED", from: snap.state, to: st.state, at: new Date(clock += 6 * MIN) });
        const f = transition(st, { type: "PRINT_FAILED", reason: "Platform adhesion fault, reprinting" });
        events.push({ type: "PRINT_FAILED", from: st.state, to: f.state, reason: "Platform adhesion fault, reprinting", at: new Date(clock += 14 * MIN) }); snap = f;
      }
      const nx = transition(snap, e); clock += (6 + Math.floor(r() * 25)) * MIN;
      events.push({ type: e.type, from: snap.state, to: nx.state, at: new Date(clock) }); snap = nx;
    }
    const pm = PRINT_MINUTES[ind];
    // Cases still in production are due in the next few days. Two are a day or two late, so the overdue badge has something believable to show.
    const dueFor = (state: string, idx: number, ready: Date) => ["delivered", "billed"].includes(state) ? ready : new Date(idx === 5 ? now.getTime() - 2 * 86_400_000 : idx === 11 ? now.getTime() - 86_400_000 : Math.max(ready.getTime(), now.getTime() + (1 + (idx % 4)) * 86_400_000));
    const readyAt = new Date(Math.min(clock, now.getTime()) + (["queued", "printing", "washing", "curing", "qc"].includes(snap.state) ? (pm + WASH_MINUTES + CURE_MINUTES + QC_MINUTES) * MIN : 0));
    const material = MATERIAL_FOR_INDICATION[ind], ml = RESIN_ML_PER_UNIT[ind];
    const printed = ["printing", "washing", "curing", "qc", "delivered", "billed"].includes(snap.state);
    const job = printed ? await db.printJob.create({ data: { practiceId, kit: KIT_FOR_INDICATION[ind], material, status: snap.state === "printing" ? "printing" : "done", estStart: new Date(clock - pm * MIN), estReady: readyAt, tankId: tanks.get(material), resinMl: ml } }) : null;
    const nextVisit = appts.filter((a) => a.patientId === patientId && a.startsAt >= at(0, 0) && a.status !== "CANCELLED").sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())[0];
    const row = await db.case.create({
      data: {
        practiceId, patientId, treatmentItemId: item.id,
        appointmentId: k === 0 ? heroAppt.id : ["delivered", "billed"].includes(snap.state) ? null : nextVisit?.id ?? null,
        type: ind, kit: KIT_FOR_INDICATION[ind], material, state: snap.state, status: pipelineStatus(snap.state), reprintCount: snap.reprintCount,
        dueAt: k === 0 ? at(0, 11, 30) : dueFor(snap.state, k, readyAt), sameDay: k === 0 || (ind === "crown" && k < 6), printJobId: job?.id, meshAssetId: assetId.get(meshKey), createdAt: created,
        events: {
          create: [
            { type: "CREATED", toState: "planned", actor: "Dr. Priya Raman", reason: "From treatment plan", at: created },
            ...events.map((ev) => ({ type: ev.type, fromState: ev.from, toState: ev.to, actor: ev.type.startsWith("PRINT") || ev.type.endsWith("_DONE") ? "printer_sim" : "Dr. Priya Raman", reason: ev.reason ?? null, at: ev.at })),
          ],
        },
      },
    });
    if (k === 0) heroCaseId = row.id;
    if (job) await db.materialUse.create({ data: { printJobId: job.id, caseId: row.id, patientId, lotId: lots.get(material)!, ml, costCents: Math.round(ml * RESIN_COST_CENTS_PER_ML), at: new Date(clock) } });
    if (["delivered", "billed"].includes(snap.state)) {
      const status = snap.state === "delivered" ? ("draft" as const) : (["submitted", "accepted", "paid", "rejected"] as const)[k % 4];
      const claim = await db.claim.create({
        data: {
          patientId, caseId: row.id, carrier: policy.carrier, status, createdAt: new Date(clock), rejectReason: status === "rejected" ? "Missing pre-op radiograph reference" : null,
          lines: { create: { procedureCode: code, tooth, feeCents: def.feeCents, materialCostCents: Math.round(ml * RESIN_COST_CENTS_PER_ML) } },
        },
      });
      await db.ledgerEntry.create({ data: { patientId, kind: "charge", amountCents: def.feeCents, memo: `${code} ${def.label}`, at: new Date(clock), claimId: claim.id } });
      if (status === "paid") {
        await db.ledgerEntry.create({ data: { patientId, kind: "insurance_payment", amountCents: -insuranceCents, memo: `${policy.carrier} payment`, at: new Date(clock + 86_400_000), claimId: claim.id } });
        // The same story everywhere: benefit used goes up by what was paid and the plan line shows the real amount.
        await db.insurancePolicy.update({ where: { id: policy.id }, data: { usedYtd: Math.min(policy.annualMax, policy.usedYtd + insuranceCents) } });
        await db.treatmentItem.update({ where: { id: item.id }, data: { status: "completed", insuranceCents } });
      }
    }
    if (k === 0) await db.toothCondition.create({ data: { patientId, tooth: tooth!, kind: "existing", condition: "Fractured cusp, existing large restoration", recordedAt: at(0, 9, 40) } });
  }

  // Generated existing conditions so every chart has history (not clinical data; the demo notice says so).
  const existing = ["Filling", "Crown", "Root canal", "Caries", "Missing", "Implant"] as const;
  const allTeeth = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28, 38, 37, 36, 35, 34, 33, 32, 31, 41, 42, 43, 44, 45, 46, 47, 48].map(String);
  const conditions: { patientId: string; tooth: string; kind: string; condition: string; recordedAt: Date }[] = [];
  for (const patientId of adults) {
    const n = Math.floor(r() * 5);
    const used = new Set<string>(patientId === hero ? ["36"] : []);
    for (let j = 0; j < n; j++) {
      const tooth = pickOf(allTeeth); if (used.has(tooth)) continue; used.add(tooth);
      conditions.push({ patientId, tooth, kind: "existing", condition: pickOf(existing), recordedAt: at(-30 - Math.floor(r() * 300), 10) });
    }
  }
  await db.toothCondition.createMany({ data: conditions });

  // Clearly fictional scenarios, so specific screens have something real to show.
  const setPolicy = (patientId: string, carrier: string, annualMax: number, usedYtd: number) =>
    db.insurancePolicy.updateMany({ where: { patientId }, data: { carrier, annualMax, usedYtd, coverageBasic: 0.8, coverageMajor: 0.5 } });
  await setPolicy(maxedOut, "Aetna", 150000, 150000);
  await setPolicy(shield, "Humana", 150000, 20000);
  await setPolicy(unscheduled, "Anthem", 150000, 60000);
  await setPolicy(denied, "Cigna Health", 150000, 40000);

  const plan = async (patientId: string, code: ProcedureCode, tooth: string, status: "proposed" | "accepted") => {
    const def = getProcedure(code);
    // An accepted item that is produced in a case has its case, as it does when accepted in the app.
    const ind = def.indication;
    const item = await db.treatmentItem.create({ data: { patientId, procedureTypeId: typeIds.get(code)!, phase: 1, tooth, procedureCode: code, label: def.label, feeCents: def.feeCents, insuranceCents: estimate(code, null).insuranceCents, status: status === "accepted" && ind ? "in_case" : status } });
    if (status === "accepted" && ind) {
      const c = await db.case.create({ data: { practiceId, patientId, treatmentItemId: item.id, type: ind, kit: KIT_FOR_INDICATION[ind], material: MATERIAL_FOR_INDICATION[ind], state: "planned", reprintCount: 0, dueAt: new Date(now.getTime() + 3 * 24 * 3600_000), sameDay: false, createdAt: now } });
      await db.caseEvent.create({ data: { caseId: c.id, type: "CREATED", toState: "planned", actor: "Seed", reason: "From treatment plan", at: now } });
    }
  };
  await plan(maxedOut, "SR-401", "26", "accepted");
  await plan(unscheduled, "SR-401", "16", "accepted");
  await plan(unscheduled, "SR-301", "14", "proposed");

  const claim = (patientId: string, code: ProcedureCode, tooth: string, status: "draft" | "rejected", offset: number, rejectReason: string | null) =>
    db.claim.create({
      data: {
        patientId, carrier: status === "draft" ? "Humana" : "Cigna Health", status, createdAt: at(offset, 9), dateOfService: dateOnly(offset),
        submittedAt: status === "rejected" ? at(offset + 1, 9) : null, rejectReason, lines: { create: { procedureCode: code, tooth, feeCents: getProcedure(code).feeCents } },
      },
    });
  // Missing X-ray, missing narrative, and a crown on the same tooth three years ago.
  const shieldClaim = await claim(shield, "SR-401", "46", "draft", -2, null);
  const deniedClaim = await claim(denied, "SR-401", "36", "rejected", -21, "Missing pre-op radiograph reference");
  // One claim that was sent and is waiting for the carrier, and one that was paid, with the same numbers on the ledger, the policy and the plan line.
  const sentClaim = await db.claim.create({ data: { patientId: recallA, carrier: "Cigna Health", status: "submitted", createdAt: at(-9, 9), dateOfService: dateOnly(-9), submittedAt: at(-8, 9), narrative: "Fractured cusp on the lower left first molar with a large failing restoration. Crown needed to protect the remaining tooth. Fictional demo narrative.", narrativeSignedBy: "Dr. Priya Raman", narrativeSignedAt: at(-9, 15), payload: JSON.stringify({ mode: "demo", reference: "DEMO-SENT-1" }), lines: { create: { procedureCode: "SR-401", tooth: "36", feeCents: getProcedure("SR-401").feeCents } } } });
  await db.claimAttachment.create({ data: { claimId: sentClaim.id, kind: "xray", ref: "demo-sample-radiograph", at: at(-9, 15) } });
  await db.ledgerEntry.create({ data: { patientId: recallA, claimId: sentClaim.id, kind: "charge", amountCents: getProcedure("SR-401").feeCents, memo: "SR-401 tooth 36", at: at(-8, 9) } });
  const paidFee = getProcedure("SR-301").feeCents, paidIns = estimate("SR-301", null).insuranceCents;
  const paidItem = await db.treatmentItem.create({ data: { patientId: recallB, procedureTypeId: typeIds.get("SR-301")!, phase: 1, tooth: "26", procedureCode: "SR-301", label: getProcedure("SR-301").label, feeCents: paidFee, insuranceCents: paidIns, status: "completed" } });
  const paidClaim = await db.claim.create({ data: { patientId: recallB, carrier: "Cigna Health", status: "paid", createdAt: at(-30, 9), dateOfService: dateOnly(-30), submittedAt: at(-29, 9), payload: JSON.stringify({ mode: "demo", reference: "DEMO-PAID-1" }), lines: { create: { procedureCode: "SR-301", tooth: "26", surfaces: "O", feeCents: paidFee } } } });
  await db.ledgerEntry.createMany({ data: [
    { patientId: recallB, claimId: paidClaim.id, kind: "charge", amountCents: paidFee, memo: "SR-301 tooth 26", at: at(-29, 9) },
    { patientId: recallB, claimId: paidClaim.id, kind: "insurance_payment", amountCents: -paidIns, memo: "Cigna Health payment", at: at(-12, 9) },
  ] });
  await db.insurancePolicy.updateMany({ where: { patientId: recallB }, data: { usedYtd: { increment: paidIns } } });
  void paidItem;
  await db.procedureHistory.createMany({
    data: [
      { patientId: shield, procedureCode: "SR-401", tooth: "46", performedAt: dateOnly(-365 * 3) },
      { patientId: maxedOut, procedureCode: "SR-201", performedAt: dateOnly(-200) },
      { patientId: maxedOut, procedureCode: "SR-201", performedAt: dateOnly(-40) },
    ],
  });
  await db.recall.createMany({
    data: [
      { patientId: recallA, kind: "Cleaning and exam", dueDate: dateOnly(-45), status: "due" },
      { patientId: recallB, kind: "Cleaning and exam", dueDate: dateOnly(-12), status: "due" },
      { patientId: denied, kind: "Periodic exam", dueDate: dateOnly(-90), status: "due" },
    ],
  });
  await db.clinicalNote.createMany({
    data: [
      { patientId: maxedOut, author: "Dr. Priya Raman", createdAt: at(-1, 16), body: "Fictional demo note. Fractured filling on 26 reviewed. Crown discussed, patient agreed." },
      { patientId: owing, author: "Dr. Priya Raman", createdAt: at(-2, 15), body: "Fictional demo note. Periodic exam, no new findings. Home care reviewed." },
    ],
  });
  await db.ledgerEntry.createMany({
    data: [
      { patientId: owing, kind: "charge", amountCents: 21000, memo: "SR-301 Filling", at: at(-40, 9) },
      { patientId: owing, kind: "insurance_payment", amountCents: -12800, memo: "Insurance payment", at: at(-20, 9) },
    ],
  });

  // Twelve months of money: every completed visit in the past is charged, insured patients get an
  // insurance payment and the rest is paid by the patient. Visits from the last ten days stay unpaid.
  const feeByType = new Map(PROCEDURES.map((c) => [typeIds.get(c.code)!, c]));
  const policies = new Map((await db.insurancePolicy.findMany({ select: { patientId: true, coverageBasic: true } })).map((p) => [p.patientId, p.coverageBasic]));
  const ledger: { patientId: string; kind: string; amountCents: number; memo: string; at: Date }[] = [];
  const cutoff = at(-10, 0).getTime();
  for (const a of appts) {
    const code = a.procedureTypeId ? feeByType.get(a.procedureTypeId) : undefined;
    if (!code || a.status !== "COMPLETED" || a.startsAt.getTime() >= at(0, 0).getTime() || a.patientId === owing) continue;
    ledger.push({ patientId: a.patientId, kind: "charge", amountCents: code.feeCents, memo: `${code.code} ${code.label}`, at: a.startsAt });
    if (a.startsAt.getTime() >= cutoff) continue;
    const ins = Math.round(code.feeCents * (policies.get(a.patientId) ?? 0) * 0.9);
    if (ins > 0) ledger.push({ patientId: a.patientId, kind: "insurance_payment", amountCents: -ins, memo: "Insurance payment", at: new Date(a.startsAt.getTime() + 21 * 86_400_000) });
    ledger.push({ patientId: a.patientId, kind: "patient_payment", amountCents: -(code.feeCents - ins), memo: "Patient payment", at: new Date(a.startsAt.getTime() + 28 * 86_400_000) });
  }
  // Open balances across every age bucket. Each of these patients gets a short, hand-shaped history instead of the generated one, so a
  // payment cannot quietly settle an old charge and make the balance look newer than it is. Totals come from the same ledger.
  const openSet = extra.adults.filter((_, i) => i % 5 === 2).slice(0, 40);
  const openIds = new Set(openSet);
  const kept = ledger.filter((l) => !openIds.has(l.patientId));
  const AGE_BANDS: [number, number][] = [[34, 58], [62, 88], [96, 210], [6, 28]]; // 31-60, 61-90, 90+, 0-30
  const FEES = [42_000, 62_000, 88_000, 120_000, 155_000, 210_000];
  const openRows: typeof ledger = [];
  openSet.forEach((patientId, i) => {
    const [lo, hi] = AGE_BANDS[i % 4];
    const age = lo + Math.floor(r() * (hi - lo + 1));
    const fee = FEES[i % FEES.length], cov = policies.get(patientId) ?? 0;
    const when = at(-age, 10);
    openRows.push({ patientId, kind: "charge", amountCents: fee, memo: i % 2 ? "SR-301 Filling" : "SR-401 Crown prep and seat", at: when });
    const ins = Math.round(fee * cov * 0.8);
    if (ins > 0 && age > 24 && i % 3 !== 0) openRows.push({ patientId, kind: "insurance_payment", amountCents: -ins, memo: "Insurance payment", at: new Date(when.getTime() + 20 * 86_400_000) });
    if (age > 70 && i % 3 === 0) openRows.push({ patientId, kind: "patient_payment", amountCents: -Math.round(fee * 0.15), memo: "Patient payment by card", at: new Date(when.getTime() + 45 * 86_400_000) });
  });
  const all = [...kept, ...openRows];
  for (let i = 0; i < all.length; i += 2000) await db.ledgerEntry.createMany({ data: all.slice(i, i + 2000) });

  // More recalls and plans so the recall list and treatment queues have depth.
  const extraRecalls = extra.adults.filter((_, i) => i % 6 === 0).map((patientId, i) => ({ patientId, kind: i % 3 === 0 ? "Periodic exam" : "Cleaning and exam", dueDate: dateOnly(-5 - ((i * 7) % 110)), status: "due" }));
  await db.recall.createMany({ data: extraRecalls });
  const extraPlans = extra.adults.filter((_, i) => i % 5 === 1).map((patientId, i) => {
    const code = (["SR-301", "SR-401", "SR-301"] as const)[i % 3]; const def = getProcedure(code);
    return { patientId, procedureTypeId: typeIds.get(code)!, phase: 1, tooth: ["14", "26", "36", "46", "24"][i % 5], procedureCode: code, label: def.label, feeCents: def.feeCents, insuranceCents: estimate(code, null).insuranceCents, status: "proposed" };
  });
  await db.treatmentItem.createMany({ data: extraPlans });

  // Patient portal requests for the inbox: a realistic mix, some open, one answered, one handled. Fictional text only.
  const portalWho = extra.adults.filter((_, i) => i % 7 === 3).slice(0, 6);
  const portal: { kind: string; who: string | null; name?: string; note: string; when: Date; reply?: string; handled?: boolean }[] = [
    { kind: "reschedule", who: portalWho[0], note: "Hi, I need to move my cleaning next week to a Thursday morning if possible. My work schedule changed.", when: at(0, 7, 40) },
    { kind: "refill_question", who: portalWho[1], note: "Do I need an appointment before the office can renew my prescription mouth rinse? I am almost out.", when: at(0, 6, 15) },
    { kind: "billing_question", who: portalWho[2], note: "My statement shows a balance after insurance paid. Can someone explain what the remaining amount is for?", when: at(-1, 16, 20) },
    { kind: "new_patient_form", who: null, name: "Marisol Ibarra (new patient)", note: "I filled in the new patient form online. Insurance is Delta Dental and I have no known allergies. Please confirm you received it and tell me what to bring.", when: at(-1, 12, 5) },
    { kind: "reschedule", who: portalWho[3], note: "Can we swap my crown visit from Tuesday to a Friday afternoon? I can do any time after 1.", when: at(-1, 9, 30) },
    { kind: "billing_question", who: portalWho[4], note: "Is it possible to split my share of the crown into two payments?", when: at(-2, 14, 10), reply: "Yes, we can split it into two payments one month apart. I added a note to your account. Call us if you want to set a date.", handled: true },
    { kind: "refill_question", who: portalWho[5], note: "I lost my night guard case. Can I pick up a new one when I come in next week?", when: at(-3, 11, 0), handled: true },
  ];
  for (const q of portal) {
    const input = { kind: q.kind, patientId: q.who, name: q.name ?? null, note: q.note, reply: q.reply ?? null, repliedBy: q.reply ? "Front desk (demo)" : null };
    await db.aiAction.create({ data: { practiceId, feature: "portal.request", mode: "portal", inputHash: `seed-${q.kind}-${q.when.getTime()}`, input: JSON.stringify(input), output: q.note.slice(0, 120), status: q.handled ? "approved" : "suggested", at: q.when, decidedAt: q.handled ? new Date(q.when.getTime() + 3_600_000) : null } });
  }

  return {
    patients: patientIds.length, users, operatoryIds: opIds, providerIds, heroPatientId: hero, heroCaseId, heroAppointmentId: heroAppt.id,
    shieldClaimId: shieldClaim.id, deniedClaimId: deniedClaim.id, scenario: { maxedOut, shield, unscheduled, denied, owing, recallA, recallB },
  };
}
