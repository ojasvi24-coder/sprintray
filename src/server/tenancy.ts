import { AsyncLocalStorage } from "node:async_hooks";
import { Prisma } from "@/generated/prisma/client";

// Every query made through getDb() is limited to one practice. The practice comes from, in order:
//   1. an explicit scope set with runWithPractice (jobs, the patient portal, tests),
//   2. runUnscoped, for the few system tasks that must see all practices (sign-in lookup, sign-up),
//   3. the signed-in user's session.
// With none of these, a query on practice data throws. Under NODE_ENV=test it is allowed, so unit tests
// can call server functions directly; the isolation tests run inside runWithPractice.

type Scope = { practiceId: string } | { unscoped: true };
// One instance for the whole process: the production build can bundle this module more than once (auth and pages), and each copy would otherwise get its own store.
const g = globalThis as unknown as { __tenancyStore?: AsyncLocalStorage<Scope> };
const store = (g.__tenancyStore ??= new AsyncLocalStorage<Scope>());

// Prisma queries are lazy: they start when awaited. Awaiting inside the scope keeps them inside it.
export const runWithPractice = <T>(practiceId: string, fn: () => PromiseLike<T>): Promise<T> => store.run({ practiceId }, async () => await fn());
export const runUnscoped = <T>(fn: () => PromiseLike<T>): Promise<T> => store.run({ unscoped: true }, async () => await fn());

const legacyPractice = new Map<string, string>();
async function sessionPractice(): Promise<string | null> {
  try {
    const { auth } = await import("@/auth"); // loaded lazily: auth itself uses the database
    const user = (await auth())?.user;
    if (user?.practiceId) return user.practiceId;
    // A session created before practices were added has no practice in it. Look it up once per user.
    if (user?.id) {
      const known = legacyPractice.get(user.id);
      if (known) return known;
      const { getDb } = await import("./db");
      const row = await runUnscoped(() => getDb().user.findUnique({ where: { id: user.id }, select: { practiceId: true } }));
      if (row) { legacyPractice.set(user.id, row.practiceId); return row.practiceId; }
    }
    return null;
  } catch { return null; } // not inside a request
}

type Where = Record<string, unknown>;
const direct = (p: string): Where => ({ practiceId: p });
const viaPatient = (p: string): Where => ({ patient: { practiceId: p } });
const viaCase = (p: string): Where => ({ case: { practiceId: p } });
const viaClaim = (p: string): Where => ({ claim: { patient: { practiceId: p } } });

/** How each model is tied to a practice. Models not listed (ProcedureType) are shared reference data. */
export const SCOPE: Record<string, (practiceId: string) => Where> = {
  User: direct, Provider: direct, Operatory: direct, Patient: direct, Appointment: direct, Case: direct,
  PrintJob: direct, ResinLot: direct, ResinTank: direct, AiAction: direct, AuditLog: direct, Event: direct, Invitation: direct,
  InsurancePolicy: viaPatient, MedicalItem: viaPatient, ToothCondition: viaPatient, TreatmentItem: viaPatient, Claim: viaPatient,
  LedgerEntry: viaPatient, BenefitSnapshot: viaPatient, ProcedureHistory: viaPatient, ClinicalNote: viaPatient, Recall: viaPatient, PerioReading: viaPatient,
  CaseEvent: viaCase, MaterialUse: viaCase, ClaimLine: viaClaim, ClaimAttachment: viaClaim,
  ImagingAsset: (p) => ({ OR: [{ practiceId: null }, { practiceId: p }] }), // sample images are shared
  Practice: (p) => ({ id: p }),
};
/** Models whose rows carry their own practiceId, stamped on create. */
const STAMPED = new Set(["User", "Provider", "Operatory", "Patient", "Appointment", "Case", "PrintJob", "ResinLot", "ResinTank", "AiAction", "AuditLog", "Event", "Invitation", "ImagingAsset"]);

const FILTERED = new Set(["findFirst", "findFirstOrThrow", "findMany", "findUnique", "findUniqueOrThrow", "count", "aggregate", "groupBy", "update", "updateMany", "updateManyAndReturn", "delete", "deleteMany", "upsert"]);

const toArray = (v: unknown): unknown[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

export function scopeArgs(model: string, operation: string, args: Record<string, unknown>, practiceId: string): Record<string, unknown> {
  const scope = SCOPE[model];
  if (!scope) return args;
  const out = { ...args };
  if (FILTERED.has(operation)) {
    const where = (out.where ?? {}) as Where;
    // AND keeps a unique field at the top level, which update and findUnique require.
    out.where = { ...where, AND: [...toArray(where.AND), scope(practiceId)] };
  }
  if (STAMPED.has(model)) {
    const stamp = (d: unknown) => (d && typeof d === "object" && !("practice" in d) && !("practiceId" in (d as object)) ? { ...(d as object), practiceId } : d);
    if (operation === "create") out.data = stamp(out.data);
    else if (operation === "createMany" || operation === "createManyAndReturn") out.data = Array.isArray(out.data) ? out.data.map(stamp) : stamp(out.data);
    else if (operation === "upsert") out.create = stamp(out.create);
  }
  return out;
}

export const tenancy = Prisma.defineExtension({
  name: "tenancy",
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }) {
        if (!SCOPE[model]) return query(args);
        const explicit = store.getStore();
        if (explicit && "unscoped" in explicit) return query(args);
        if (!explicit && process.env.NODE_ENV === "test") return query(args); // unit tests call server code without a session
        const practiceId = explicit?.practiceId ?? (await sessionPractice());
        if (!practiceId) {
          throw new Error(`No practice in scope for ${model}.${operation}. Sign in, or run the code inside runWithPractice.`);
        }
        return query(scopeArgs(model, operation, args as Record<string, unknown>, practiceId));
      },
    },
  },
});
