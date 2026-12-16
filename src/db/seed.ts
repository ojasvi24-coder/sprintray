import fs from "node:fs";
import { migrate } from "drizzle-orm/libsql/migrator";
import type { Db } from "./client";
import * as s from "./schema";
import { seedDemoScenarios } from "./seedDemo";
import { CASE_STATES, transition, type CaseEvent, type CaseSnapshot } from "@/domain/caseMachine";
import { estimate, getCdt, type CdtCodeNumber } from "@/domain/cdt";
import {
  KIT_FOR_INDICATION, MATERIAL_FOR_INDICATION, PRINT_MINUTES, WASH_MINUTES, CURE_MINUTES, QC_MINUTES,
  RESIN_COST_CENTS_PER_ML, RESIN_ML_PER_UNIT,
} from "@/domain/config";

// Deterministic RNG so the demo is reproducible.
function rng(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const MIN = 60_000;
const iso = (d: Date | number) => new Date(d).toISOString();

interface Extract { patients: { syntheaId: string; first: string; last: string; birth: string; sex: string; city: string; state: string; payer: string;
  conditions: { label: string; since: string }[]; medications: { label: string; since: string }[]; allergies: { label: string; since: string }[] }[] }

export async function runMigrations(db: Db) { await migrate(db, { migrationsFolder: "drizzle" }); }

export async function seed(db: Db, opts: { now?: Date } = {}) {
  const r = rng(20261215);
  const pickOf = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
  const now = opts.now ?? new Date();
  const dayStart = new Date(now); dayStart.setHours(0, 0, 0, 0);
  const at = (dayOffset: number, h: number, m = 0) => { const d = new Date(dayStart); d.setDate(d.getDate() + dayOffset); d.setHours(h, m, 0, 0); return d; };

  const extract: Extract = JSON.parse(fs.readFileSync("data/seed/synthea-extract.json", "utf-8"));
  const imaging: { id: string; kind: "pano" | "intraoral"; src: string; dataset: string; license: string; url: string }[] =
    JSON.parse(fs.readFileSync("src/data/imaging.json", "utf-8"));
  // Scan meshes: ProsthoObjects3D (CC BY 4.0), decimated by scripts/ingest_meshes.py.
  const meshDoc: { dataset: string; license: string; url: string; meshes: { id: string; src: string; annotations: { quadrant: string; tooth: number }[] }[] } =
    JSON.parse(fs.readFileSync("src/data/meshes.json", "utf-8"));

  // Staff (fictional)
  await db.insert(s.users).values([
    { id: "u_dentist", name: "Dr. Priya Raman", role: "dentist", homePath: "/dentist" },
    { id: "u_front", name: "Sam Okafor", role: "front_desk", homePath: "/front-desk" },
    { id: "u_lab", name: "Dana Whitfield", role: "lab_tech", homePath: "/lab" },
    { id: "u_manager", name: "Jordan Lee", role: "manager", homePath: "/manager" },
  ]);
  await db.insert(s.providers).values([
    { id: "pr_raman", name: "Dr. Priya Raman", kind: "dentist" }, { id: "pr_chen", name: "Dr. Marcus Chen", kind: "dentist" },
    { id: "pr_hyg", name: "Alex Rivera, RDH", kind: "hygienist" }, { id: "pr_park", name: "Dr. Elena Park", kind: "dentist" },
  ]);
  await db.insert(s.operatories).values([1, 2, 3, 4].map((n) => ({ id: `op_${n}`, name: `Op ${n}` })));

  // Imaging assets, attached to patients at random (UI must say "sample image", see /privacy)
  await db.insert(s.imagingAssets).values(imaging.map((i) => ({ id: `img_${i.id}`, kind: i.kind, src: i.src, dataset: i.dataset, license: i.license, sourceUrl: i.url })));
  await db.insert(s.imagingAssets).values(meshDoc.meshes.map((m) => ({ id: m.id, kind: "mesh" as const, src: m.src, dataset: meshDoc.dataset, license: meshDoc.license, sourceUrl: meshDoc.url })));
  // Hero tooth is FDI 36 = lower left first molar = quadrant LL, tooth 6 in the dataset's notation.
  const heroMesh = meshDoc.meshes.find((m) => m.annotations.some((a) => a.quadrant === "LL" && a.tooth === 6)) ?? meshDoc.meshes[0];
  const panos = imaging.filter((i) => i.kind === "pano");

  // Patients from the public Synthea sample
  const carrierTerms: Record<string, { basic: number; major: number; max: number }> = {
    Aetna: { basic: 0.8, major: 0.5, max: 150000 }, Anthem: { basic: 0.8, major: 0.5, max: 150000 }, "Blue Cross Blue Shield": { basic: 0.8, major: 0.5, max: 200000 },
    "Cigna Health": { basic: 0.8, major: 0.5, max: 150000 }, Humana: { basic: 0.7, major: 0.5, max: 100000 }, UnitedHealthcare: { basic: 0.8, major: 0.5, max: 150000 },
    Medicaid: { basic: 1, major: 0.2, max: 100000 }, Medicare: { basic: 0, major: 0, max: 0 }, "Dual Eligible": { basic: 0.5, major: 0.2, max: 50000 }, "No insurance": { basic: 0, major: 0, max: 0 },
  };
  const pid = (i: number) => `pt_${String(i + 1).padStart(2, "0")}`;
  for (const [i, p] of extract.patients.entries()) {
    const img = panos.length ? panos[Math.floor(r() * panos.length)] : undefined;
    await db.insert(s.patients).values({ id: pid(i), firstName: p.first, lastName: p.last, birthDate: p.birth, sex: p.sex, city: p.city, state: p.state, syntheaId: p.syntheaId, imagingAssetId: img ? `img_${img.id}` : null });
    const t = carrierTerms[p.payer] ?? carrierTerms["No insurance"];
    await db.insert(s.insurancePolicies).values({ id: `ins_${i + 1}`, patientId: pid(i), carrier: p.payer, memberId: `M${String(100000 + Math.floor(r() * 899999))}`, annualMax: t.max, usedYtd: Math.floor(r() * t.max * 0.4), coverageBasic: t.basic, coverageMajor: t.major });
    const items = [...p.conditions.map((c) => ({ kind: "condition" as const, ...c })), ...p.medications.map((c) => ({ kind: "medication" as const, ...c })), ...p.allergies.map((c) => ({ kind: "allergy" as const, ...c }))];
    for (const [j, it] of items.entries()) await db.insert(s.medicalItems).values({ id: `mh_${i + 1}_${j}`, patientId: pid(i), kind: it.kind, label: it.label, since: it.since });
  }
  const adultIdx = extract.patients.map((p, i) => ({ p, i })).filter(({ p }) => 2026 - Number(p.birth.slice(0, 4)) >= 18).map(({ i }) => i);
  const heroIdx = adultIdx[0];

  // Resin inventory
  const mats = [...new Set(Object.values(MATERIAL_FOR_INDICATION))];
  await db.insert(s.resinLots).values(mats.map((m, i) => ({ id: `lot_${i}`, material: m, lotNo: `L${26}${String(i + 1).padStart(3, "0")}`, expires: iso(at(200 + i * 10, 0)).slice(0, 10) })));
  await db.insert(s.resinTanks).values(mats.map((m, i) => ({ id: `tank_${i}`, rfid: `RF-${1000 + i}`, material: m, lotId: `lot_${i}`, capacityMl: 1000, remainingMl: Math.round(250 + r() * 650) })));
  const tankFor = (m: string) => `tank_${mats.indexOf(m)}`, lotFor = (m: string) => `lot_${mats.indexOf(m)}`;

  // Cases in every stage. Hero case first: today, 10:00 crown, stage "planned" (the demo starts from chair).
  const indications = ["crown", "crown", "crown", "night_guard", "surgical_guide", "retainer", "aligner_model", "denture", "hybrid_denture"] as const;
  const codeFor: Record<string, CdtCodeNumber> = { crown: "D2740", night_guard: "D9944", surgical_guide: "D6190", retainer: "D8680", denture: "D5110", hybrid_denture: "D5110", aligner_model: "D8680" };
  const stagePlan: (typeof CASE_STATES[number])[] = ["planned", "scan_received", "design_ready", "design_approved", "queued", "queued", "printing", "washing", "curing", "qc", "delivered", "billed", "billed", "delivered"];
  const path: CaseEvent[] = [{ type: "SCAN_RECEIVED" }, { type: "DESIGN_READY" }, { type: "DESIGN_APPROVED" }, { type: "QUEUED" }, { type: "PRINT_STARTED" }, { type: "PRINT_DONE" }, { type: "WASH_DONE" }, { type: "CURE_DONE" }, { type: "DELIVERED" }, { type: "BILLED" }];
  let jobN = 0;
  for (const [k, target] of stagePlan.entries()) {
    const patientIdx = k === 0 ? heroIdx : adultIdx[(k + 1) % adultIdx.length];
    const ind = k === 0 ? "crown" : indications[k % indications.length];
    const code = codeFor[ind], def = getCdt(code);
    const caseId = `case_${String(k + 1).padStart(2, "0")}`, tiId = `ti_case_${k + 1}`;
    const created = at(-Math.floor(r() * 12) - (k === 0 ? 0 : 0), 8, 30);
    if (k === 0) created.setTime(at(0, 8, 0).getTime());
    const pickedTooth = pickOf(["36", "46", "16", "26", "14", "24"]);
    const tooth = ind === "crown" ? (k === 0 ? "36" : pickedTooth) : null;
    const meshId = k === 0 ? heroMesh.id : meshDoc.meshes[k % meshDoc.meshes.length].id;
    const ins = (await db.query.insurancePolicies.findFirst({ where: (t, { eq }) => eq(t.patientId, pid(patientIdx)) }))!;
    const insuranceCents = estimate(code, ins).insuranceCents;
    await db.insert(s.treatmentItems).values({ id: tiId, patientId: pid(patientIdx), phase: 1, tooth, cdtCode: code, label: def.label, feeCents: def.feeCents, insuranceCents, status: k === 0 ? "accepted" : "in_case" });
    const sameDay = ind === "crown" && k < 6;
    let snap: CaseSnapshot = { state: "planned", reprintCount: 0 };
    const events: { type: string; from: string; to: string; reason?: string; at: Date }[] = [];
    let clock = created.getTime();
    const stepTo = target;
    for (const e of path) {
      if (snap.state === stepTo) break;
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
    const readyAt = new Date(Math.min(clock, now.getTime()) + (["queued", "printing", "washing", "curing", "qc"].includes(snap.state) ? (pm + WASH_MINUTES + CURE_MINUTES + QC_MINUTES) * MIN : 0));
    const material = MATERIAL_FOR_INDICATION[ind];
    let jobId: string | null = null;
    if (["printing", "washing", "curing", "qc", "delivered", "billed"].includes(snap.state)) {
      jobId = `job_${++jobN}`;
      const ml = RESIN_ML_PER_UNIT[ind];
      await db.insert(s.printJobs).values({ id: jobId, kit: KIT_FOR_INDICATION[ind], material, status: snap.state === "printing" ? "printing" : "done", estStart: iso(clock - pm * MIN), estReady: iso(readyAt), tankId: tankFor(material), resinMl: ml });
      await db.insert(s.materialUses).values({ id: `mu_${jobN}`, printJobId: jobId, caseId, patientId: pid(patientIdx), lotId: lotFor(material), ml, costCents: Math.round(ml * RESIN_COST_CENTS_PER_ML), at: iso(clock) });
    }
    await db.insert(s.cases).values({ id: caseId, patientId: pid(patientIdx), treatmentItemId: tiId, indication: ind, kit: KIT_FOR_INDICATION[ind], material, state: snap.state, reprintCount: snap.reprintCount, dueAt: iso(k === 0 ? at(0, 11, 30) : readyAt), sameDay: k === 0 ? true : sameDay, printJobId: jobId, meshAssetId: meshId, createdAt: iso(created) });
    await db.insert(s.caseEvents).values({ id: `ce_${caseId}_c`, caseId, type: "CREATED", fromState: null, toState: "planned", actor: "Dr. Priya Raman", reason: "From treatment plan", at: iso(created) });
    for (const [n, ev] of events.entries()) await db.insert(s.caseEvents).values({ id: `ce_${caseId}_${n}`, caseId, type: ev.type, fromState: ev.from, toState: ev.to, actor: ev.type.startsWith("PRINT") || ev.type.endsWith("_DONE") ? "printer_sim" : "u_dentist", reason: ev.reason ?? null, at: iso(ev.at) });
    if (["delivered", "billed"].includes(snap.state)) {
      const cid = `clm_${k + 1}`, matCost = Math.round(RESIN_ML_PER_UNIT[ind] * RESIN_COST_CENTS_PER_ML);
      const status = snap.state === "delivered" ? "draft" : (["submitted", "accepted", "paid", "rejected"] as const)[k % 4];
      await db.insert(s.claims).values({ id: cid, patientId: pid(patientIdx), caseId, carrier: ins.carrier, status, narrative: null, createdAt: iso(clock), rejectReason: status === "rejected" ? "Missing pre-op radiograph reference" : null });
      await db.insert(s.claimLines).values({ id: `cl_${cid}`, claimId: cid, cdtCode: code, tooth, feeCents: def.feeCents, materialCostCents: matCost });
      await db.insert(s.ledgerEntries).values({ id: `le_${cid}_c`, patientId: pid(patientIdx), kind: "charge", amountCents: def.feeCents, memo: `${code} ${def.label}`, at: iso(clock), claimId: cid });
      if (status === "paid") await db.insert(s.ledgerEntries).values({ id: `le_${cid}_p`, patientId: pid(patientIdx), kind: "insurance_payment", amountCents: -insuranceCents, memo: `${ins.carrier} payment`, at: iso(clock + 86400000), claimId: cid });
    }
    if (k === 0) await db.insert(s.toothConditions).values({ id: "tc_hero", patientId: pid(patientIdx), tooth: tooth!, kind: "existing", condition: "Fractured cusp, existing large restoration", recordedAt: iso(at(0, 9, 40)) });
  }

  // A month of appointments around today, with deliberate mess.
  const kinds = [["Comprehensive exam", 60, "D0150"], ["Cleaning", 60, "D1110"], ["Filling", 45, "D2391"], ["Crown prep and seat", 90, "D2740"], ["Night guard delivery", 30, "D9944"], ["Retainer fitting", 30, "D8680"]] as const;
  let ap = 0;
  const statusFor = (dayOff: number) => { const x = r(); if (dayOff > 0) return x < 0.08 ? "cancelled" : "scheduled"; if (dayOff === 0) return x < 0.3 ? "completed" : x < 0.4 ? "checked_in" : "scheduled"; return x < 0.1 ? "no_show" : x < 0.17 ? "cancelled" : x < 0.22 ? "rescheduled" : "completed"; };
  for (let off = -21; off <= 7; off++) {
    const d = at(off, 0); if ([0, 6].includes(d.getDay())) continue;
    for (let o = 1; o <= 4; o++) {
      let h = 8 * 60;
      while (h < 16.5 * 60) {
        if (r() < 0.25) { h += 30; continue; }
        // One provider per operatory so a provider can never be double-booked. Op 3 is the hygiene room.
        const pool = o === 3 ? kinds.filter((k) => ["Cleaning", "Comprehensive exam"].includes(k[0])) : kinds.filter((k) => !["Cleaning"].includes(k[0]));
        const [kind, dur, code] = pickOf(pool);
        const start = at(off, 0); start.setMinutes(h);
        const p = pickOf(extract.patients.map((_, i) => i).filter((i) => adultIdx.includes(i)));
        await db.insert(s.appointments).values({ id: `ap_${++ap}`, patientId: pid(p), providerId: ["pr_raman", "pr_chen", "pr_hyg", "pr_park"][o - 1], operatoryId: `op_${o}`, startsAt: iso(start), endsAt: iso(start.getTime() + dur * MIN), kind, status: statusFor(off), note: code });
        h += dur + 15;
      }
    }
  }
  // Hero appointment: today 10:00, Op 1, Dr. Raman. Remove any overlap in Op 1 and with Dr. Raman first.
  const hs = at(0, 10), he = new Date(hs.getTime() + 90 * MIN);
  const clash = await db.query.appointments.findMany();
  for (const a of clash) if ((a.operatoryId === "op_1" || a.providerId === "pr_raman") && a.startsAt < iso(he) && a.endsAt > iso(hs)) await db.delete(s.appointments).where((await import("drizzle-orm")).eq(s.appointments.id, a.id));
  await db.insert(s.appointments).values({ id: "ap_hero", patientId: pid(heroIdx), providerId: "pr_raman", operatoryId: "op_1", startsAt: iso(hs), endsAt: iso(he), kind: "Same-day crown", status: "checked_in", caseId: "case_01", note: "D2740" });
  // Generated existing conditions so every chart has history (not clinical data; the demo notice says so).
  const existing = ["Filling", "Crown", "Root canal", "Caries", "Missing", "Implant"] as const;
  const allTeeth = [18,17,16,15,14,13,12,11,21,22,23,24,25,26,27,28,38,37,36,35,34,33,32,31,41,42,43,44,45,46,47,48].map(String);
  for (const i of adultIdx) {
    const n = Math.floor(r() * 5);
    const used = new Set<string>(i === heroIdx ? ["36"] : []);
    for (let j = 0; j < n; j++) {
      const t = pickOf(allTeeth); if (used.has(t)) continue; used.add(t);
      await db.insert(s.toothConditions).values({ id: `tc_${pid(i)}_${t}`, patientId: pid(i), tooth: t, kind: "existing", condition: pickOf(existing), recordedAt: iso(at(-30 - Math.floor(r() * 300), 10, 0)) });
    }
  }
  // Scenario patients are picked from the end of the adult list, away from the hero.
  await seedDemoScenarios(db, now, adultIdx.slice(-7).map(pid));
  return { patients: extract.patients.length, hero: pid(heroIdx), heroCase: "case_01" };
}
