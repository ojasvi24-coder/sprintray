import { sqliteTable, text, integer, real, index } from "drizzle-orm/sqlite-core";

const id = () => text("id").primaryKey();
const practice = () => text("practice_id").notNull().default("demo"); // multi-practice from day one (single value in demo)

export const users = sqliteTable("users", {
  id: id(), practiceId: practice(), name: text("name").notNull(),
  role: text("role", { enum: ["dentist", "front_desk", "lab_tech", "manager"] }).notNull(),
  homePath: text("home_path").notNull(),
});

export const patients = sqliteTable("patients", {
  id: id(), practiceId: practice(), firstName: text("first_name").notNull(), lastName: text("last_name").notNull(),
  birthDate: text("birth_date").notNull(), sex: text("sex").notNull(), city: text("city"), state: text("state"),
  syntheaId: text("synthea_id"), // provenance: row id in the public Synthea sample
  imagingAssetId: text("imaging_asset_id"),
}, (t) => [index("patients_name_idx").on(t.lastName, t.firstName)]);

export const insurancePolicies = sqliteTable("insurance_policies", {
  id: id(), patientId: text("patient_id").notNull(), carrier: text("carrier").notNull(), memberId: text("member_id").notNull(),
  annualMax: integer("annual_max_cents").notNull(), usedYtd: integer("used_ytd_cents").notNull().default(0),
  coverageBasic: real("coverage_basic").notNull(), coverageMajor: real("coverage_major").notNull(),
});

export const medicalItems = sqliteTable("medical_items", {
  id: id(), patientId: text("patient_id").notNull(), kind: text("kind", { enum: ["condition", "medication", "allergy"] }).notNull(),
  label: text("label").notNull(), since: text("since"),
});

export const providers = sqliteTable("providers", {
  id: id(), practiceId: practice(), name: text("name").notNull(), kind: text("kind", { enum: ["dentist", "hygienist", "assistant"] }).notNull(),
});
export const operatories = sqliteTable("operatories", { id: id(), practiceId: practice(), name: text("name").notNull() });

export const appointments = sqliteTable("appointments", {
  id: id(), practiceId: practice(), patientId: text("patient_id").notNull(), providerId: text("provider_id").notNull(),
  operatoryId: text("operatory_id").notNull(), startsAt: text("starts_at").notNull(), endsAt: text("ends_at").notNull(),
  kind: text("kind").notNull(), status: text("status", { enum: ["scheduled", "checked_in", "in_progress", "completed", "no_show", "cancelled", "rescheduled"] }).notNull(),
  caseId: text("case_id"), note: text("note"),
}, (t) => [index("appt_start_idx").on(t.startsAt)]);

export const toothConditions = sqliteTable("tooth_conditions", {
  id: id(), patientId: text("patient_id").notNull(), tooth: text("tooth").notNull(), // FDI notation
  kind: text("kind", { enum: ["existing", "planned"] }).notNull(), condition: text("condition").notNull(), recordedAt: text("recorded_at").notNull(),
});

export const treatmentItems = sqliteTable("treatment_items", {
  id: id(), patientId: text("patient_id").notNull(), phase: integer("phase").notNull().default(1), tooth: text("tooth"),
  cdtCode: text("cdt_code").notNull(), label: text("label").notNull(), feeCents: integer("fee_cents").notNull(),
  insuranceCents: integer("insurance_cents").notNull().default(0), status: text("status", { enum: ["proposed", "accepted", "in_case", "completed"] }).notNull(),
});

export const cases = sqliteTable("cases", {
  id: id(), practiceId: practice(), patientId: text("patient_id").notNull(), treatmentItemId: text("treatment_item_id"),
  indication: text("indication").notNull(), kit: text("kit", { enum: ["standard", "arch", "duo"] }).notNull(), material: text("material").notNull(),
  state: text("state").notNull(), reprintCount: integer("reprint_count").notNull().default(0), dueAt: text("due_at"),
  sameDay: integer("same_day", { mode: "boolean" }).notNull().default(false), printJobId: text("print_job_id"), meshAssetId: text("mesh_asset_id"),
  createdAt: text("created_at").notNull(),
}, (t) => [index("cases_state_idx").on(t.state)]);

export const caseEvents = sqliteTable("case_events", {
  id: id(), caseId: text("case_id").notNull(), type: text("type").notNull(), fromState: text("from_state"), toState: text("to_state"),
  actor: text("actor").notNull(), reason: text("reason"), at: text("at").notNull(),
}, (t) => [index("case_events_case_idx").on(t.caseId)]);

export const printJobs = sqliteTable("print_jobs", {
  id: id(), practiceId: practice(), kit: text("kit").notNull(), material: text("material").notNull(), status: text("status").notNull(),
  estStart: text("est_start"), estReady: text("est_ready"), tankId: text("tank_id"), resinMl: real("resin_ml"),
});

export const resinLots = sqliteTable("resin_lots", { id: id(), material: text("material").notNull(), lotNo: text("lot_no").notNull(), expires: text("expires").notNull() });
export const resinTanks = sqliteTable("resin_tanks", {
  id: id(), rfid: text("rfid").notNull(), material: text("material").notNull(), lotId: text("lot_id").notNull(),
  capacityMl: real("capacity_ml").notNull(), remainingMl: real("remaining_ml").notNull(),
});
export const materialUses = sqliteTable("material_uses", {
  id: id(), printJobId: text("print_job_id").notNull(), caseId: text("case_id").notNull(), patientId: text("patient_id").notNull(),
  lotId: text("lot_id").notNull(), ml: real("ml").notNull(), costCents: integer("cost_cents").notNull(), at: text("at").notNull(),
});

export const claims = sqliteTable("claims", {
  id: id(), patientId: text("patient_id").notNull(), caseId: text("case_id"), carrier: text("carrier").notNull(),
  status: text("status", { enum: ["draft", "submitted", "accepted", "rejected", "paid"] }).notNull(), narrative: text("narrative"),
  payload: text("payload"), createdAt: text("created_at").notNull(), rejectReason: text("reject_reason"),
  dateOfService: text("date_of_service"), submittedAt: text("submitted_at"), appealDraft: text("appeal_draft"),
});

export const claimAttachments = sqliteTable("claim_attachments", {
  id: id(), claimId: text("claim_id").notNull(), kind: text("kind", { enum: ["xray", "perio_chart"] }).notNull(),
  ref: text("ref").notNull(), at: text("at").notNull(),
}, (t) => [index("claim_attachments_claim_idx").on(t.claimId)]);

// Versioned: a new row per verification, never updated, so an old estimate can be explained later.
export const benefitSnapshots = sqliteTable("benefit_snapshots", {
  id: id(), patientId: text("patient_id").notNull(), version: integer("version").notNull(), verifiedAt: text("verified_at").notNull(),
  mode: text("mode", { enum: ["demo", "live"] }).notNull(), status: text("status", { enum: ["verified", "attention", "failed"] }).notNull(),
  active: integer("active", { mode: "boolean" }).notNull(), annualMax: integer("annual_max_cents").notNull(), remaining: integer("remaining_cents").notNull(),
  deductible: integer("deductible_cents").notNull(), deductibleMet: integer("deductible_met_cents").notNull(),
  waitingMajorUntil: text("waiting_major_until"), issues: text("issues").notNull(), // JSON string[]
}, (t) => [index("benefit_patient_idx").on(t.patientId, t.version)]);

export const procedureHistory = sqliteTable("procedure_history", {
  id: id(), patientId: text("patient_id").notNull(), cdtCode: text("cdt_code").notNull(), tooth: text("tooth"), performedAt: text("performed_at").notNull(),
}, (t) => [index("procedure_history_patient_idx").on(t.patientId)]);

export const clinicalNotes = sqliteTable("clinical_notes", {
  id: id(), patientId: text("patient_id").notNull(), body: text("body").notNull(), author: text("author").notNull(),
  createdAt: text("created_at").notNull(), signedAt: text("signed_at"), signedBy: text("signed_by"),
});

export const recalls = sqliteTable("recalls", {
  id: id(), patientId: text("patient_id").notNull(), kind: text("kind").notNull(), dueDate: text("due_date").notNull(),
  status: text("status", { enum: ["due", "contacted", "scheduled"] }).notNull(),
}, (t) => [index("recalls_due_idx").on(t.status, t.dueDate)]);
export const claimLines = sqliteTable("claim_lines", {
  id: id(), claimId: text("claim_id").notNull(), cdtCode: text("cdt_code").notNull(), tooth: text("tooth"), feeCents: integer("fee_cents").notNull(),
  materialCostCents: integer("material_cost_cents").notNull().default(0),
  surfaces: text("surfaces"),
});
export const ledgerEntries = sqliteTable("ledger_entries", {
  id: id(), patientId: text("patient_id").notNull(), kind: text("kind", { enum: ["charge", "insurance_payment", "patient_payment", "adjustment"] }).notNull(),
  amountCents: integer("amount_cents").notNull(), memo: text("memo").notNull(), at: text("at").notNull(), claimId: text("claim_id"),
});

export const imagingAssets = sqliteTable("imaging_assets", {
  id: id(), kind: text("kind", { enum: ["pano", "intraoral", "mesh"] }).notNull(), src: text("src").notNull(), dataset: text("dataset").notNull(),
  license: text("license").notNull(), sourceUrl: text("source_url").notNull(), patientId: text("patient_id"),
});

export const aiActions = sqliteTable("ai_actions", {
  id: id(), feature: text("feature").notNull(), mode: text("mode", { enum: ["live", "mock"] }).notNull(), inputHash: text("input_hash").notNull(),
  output: text("output").notNull(), confidence: real("confidence"), status: text("status", { enum: ["suggested", "approved", "rejected"] }).notNull(),
  approvedBy: text("approved_by"), at: text("at").notNull(),
  input: text("input"), promptVersion: text("prompt_version"), decidedAt: text("decided_at"),
});

export const auditLog = sqliteTable("audit_log", {
  id: integer("id").primaryKey({ autoIncrement: true }), at: text("at").notNull(), actorId: text("actor_id").notNull(), role: text("role").notNull(),
  action: text("action").notNull(), entity: text("entity").notNull(), entityId: text("entity_id"), detail: text("detail"),
}, (t) => [index("audit_entity_idx").on(t.entity, t.entityId)]);

// Event feed used for live updates (SSE locally, polling on serverless). See ARCHITECTURE.md.
export const events = sqliteTable("events", {
  seq: integer("seq").primaryKey({ autoIncrement: true }), at: text("at").notNull(), topic: text("topic").notNull(), payload: text("payload").notNull(),
});
