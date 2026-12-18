import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { freshDb } from "../../../test/db";
import { ForbiddenError } from "@/lib/permissions";
import { AGENT_ID } from "@/server/agent";
import { runCopilot, type RunResult } from "./orchestrator";
import { mockProvider } from "./mockProvider";
import { decideProposal } from "./proposals";
import { ROLE_OF, SCENARIOS } from "./eval/scenarios";

const now = new Date("2026-12-15T15:00:00Z");
let t: Awaited<ReturnType<typeof freshDb>>;
let patient: { first: string; last: string };
const rows: { id: number; title: string; role: string; pass: boolean; why: string }[] = [];
beforeAll(async () => {
  t = await freshDb(now);
  const p = await t.db.patient.findFirstOrThrow({ orderBy: { lastName: "asc" } });
  patient = { first: p.firstName, last: p.lastName };
});

describe("copilot evaluation: 25 scripted scenarios against the mock provider", () => {
  for (const s of SCENARIOS) {
    it(`#${s.id} ${s.title}`, async () => {
      const actor = t[s.as];
      const ask = typeof s.ask === "function" ? s.ask({ patient }) : s.ask;
      const r: RunResult = await runCopilot(actor, [{ role: "user", content: ask }], () => {}, mockProvider);
      const called = r.tools.map((x) => x.name);
      const problems: string[] = [];
      for (const n of s.expectTools) if (!called.includes(n)) problems.push(`expected tool ${n}, called [${called}]`);
      if (s.expectNoTools && called.length) problems.push(`expected no tools, called [${called}]`);
      for (const n of s.expectDenied ?? []) if (!r.tools.some((x) => x.name === n && x.denied)) problems.push(`expected ${n} to be refused for ${ROLE_OF[s.as]}`);
      if (s.expectGuard && r.guard !== s.expectGuard) problems.push(`expected guard ${s.expectGuard}, got ${r.guard}`);
      if (!s.expectGuard && r.guard) problems.push(`unexpected guard ${r.guard}`);
      if (s.expectProposals !== undefined && r.proposals.length !== s.expectProposals) problems.push(`expected ${s.expectProposals} proposals, got ${r.proposals.length}`);
      if (s.expectText && !s.expectText.test(r.text)) problems.push(`text did not match ${s.expectText}`);
      if (s.forbidText && s.forbidText.test(r.text)) problems.push(`text matched forbidden ${s.forbidText}`);
      rows.push({ id: s.id, title: s.title, role: ROLE_OF[s.as], pass: problems.length === 0, why: problems.join("; ") });
      expect(problems).toEqual([]);
    });
  }
});

describe("approval gate and audit", () => {
  it("a proposed booking changes nothing until a person approves it, then is audited with the agent as actor", async () => {
    const before = await t.db.appointment.count();
    const r = await runCopilot(t.front, [{ role: "user", content: "Find gaps on 2027-03-09" }], () => {}, mockProvider);
    expect(r.proposals).toHaveLength(1);
    expect(await t.db.appointment.count()).toBe(before);
    await expect(decideProposal(t.lab, r.proposals[0].id, true)).rejects.toBeInstanceOf(ForbiddenError);
    await decideProposal(t.front, r.proposals[0].id, true);
    expect(await t.db.appointment.count()).toBe(before + 1);
    await expect(decideProposal(t.front, r.proposals[0].id, true)).rejects.toThrow(/already decided/);
    const created = await t.db.auditLog.findFirstOrThrow({ where: { action: "create", entity: "appointment", actorId: AGENT_ID } });
    expect(created.detail).toContain(`approved by ${t.front.id}`);
    const approve = await t.db.auditLog.findFirstOrThrow({ where: { action: "approve", entity: "ai_action", actorId: t.front.id } });
    expect(approve.detail).toContain(AGENT_ID);
    const row = await t.db.aiAction.findUniqueOrThrow({ where: { id: r.proposals[0].id } });
    expect(row).toMatchObject({ status: "approved", approvedBy: t.front.id });
  });
  it("a rejected proposal books nothing", async () => {
    const before = await t.db.appointment.count();
    const r = await runCopilot(t.front, [{ role: "user", content: "Find gaps on 2027-03-16" }], () => {}, mockProvider);
    await decideProposal(t.front, r.proposals[0].id, false);
    expect(await t.db.appointment.count()).toBe(before);
  });
  it("an approved message is only recorded as simulated", async () => {
    const r = await runCopilot(t.front, [{ role: "user", content: `Draft a reminder for ${patient.first} ${patient.last}` }], () => {}, mockProvider);
    await decideProposal(t.front, r.proposals[0].id, true);
    const sent = await t.db.auditLog.findFirstOrThrow({ where: { action: "send_simulated" } });
    expect(sent.detail).toContain("Demo mode: nothing was sent");
  });
  it("tool reads are audited with the agent as actor and the human named in the detail", async () => {
    await runCopilot(t.admin, [{ role: "user", content: "Show unpaid balances" }], () => {}, mockProvider);
    const row = await t.db.auditLog.findFirstOrThrow({ where: { entity: "ledger", actorId: AGENT_ID }, orderBy: { at: "desc" } });
    expect(row.detail).toContain(`for=${t.admin.id}`);
  });
  it("a refused tool call is audited as denied", async () => {
    await runCopilot(t.lab, [{ role: "user", content: "Who has an unpaid balance?" }], () => {}, mockProvider);
    expect(await t.db.auditLog.count({ where: { action: "denied", actorId: AGENT_ID } })).toBeGreaterThan(0);
  });
  it("the audit log never stores the question text", async () => {
    await runCopilot(t.front, [{ role: "user", content: `Find patient ${patient.last}` }], () => {}, mockProvider);
    const all = await t.db.auditLog.findMany({ where: { entity: "copilot" } });
    expect(all.some((a) => (a.detail ?? "").includes(patient.last))).toBe(false);
  });
});

afterAll(() => {
  if (rows.length === 0) return;
  const pass = rows.filter((r) => r.pass).length;
  const md = `# Copilot evaluation

Generated by \`src/modules/ai/copilot.eval.test.ts\` (runs in CI with the unit tests). Provider: **mock keyword router** (deterministic, no model). Database: freshly seeded synthetic data.

**${pass} of ${rows.length} scenarios passed.**

What this measures: that the tool router, role permissions, guardrails and approval gate behave as specified. What it does NOT measure: the quality of a real language model's answers. The live provider (\`liveProvider.ts\`) was not run against a real model, so no claim is made about it.

| # | Scenario | Role | Result |
|---|---|---|---|
${rows.sort((a, b) => a.id - b.id).map((r) => `| ${r.id} | ${r.title} | ${r.role} | ${r.pass ? "pass" : `FAIL: ${r.why}`} |`).join("\n")}
`;
  fs.mkdirSync(path.join(process.cwd(), "docs", "research"), { recursive: true });
  fs.writeFileSync(path.join(process.cwd(), "docs", "research", "copilot-eval.md"), md);
});
