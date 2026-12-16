import { redirect } from "next/navigation";
import { getActor } from "@/auth/session";
import { can, type Role } from "@/auth/permissions";
import { getToday } from "@/data/today";
import { listCases } from "@/data/cases";
import { TodayBoard } from "./TodayBoard";
import { EmptyState, PageHeader } from "./ui";

const COPY: Record<Role, { title: string; sub: string }> = {
  dentist: { title: "Your chair, your cases", sub: "What needs you next." },
  front_desk: { title: "Today", sub: "Clear these before the patients arrive." },
  lab_tech: { title: "Print queue", sub: "What to print next, what is curing, what is ready." },
  manager: { title: "Practice health", sub: "Money at risk and work waiting." },
};

export async function RoleHome({ role }: { role: Role }) {
  const actor = await getActor();
  if (!actor) redirect("/login");
  if (actor.role !== role) redirect(actor.homePath);
  const lab = role === "lab_tech";
  const sections = lab ? [] : await getToday(actor);
  const open = lab ? (await listCases(actor)).filter((c) => !["delivered", "billed"].includes(c.state)) : [];
  return (
    <main className="mx-auto max-w-6xl p-6">
      <PageHeader title={COPY[role].title} sub={COPY[role].sub} />
      {!lab && <TodayBoard sections={sections} canVerify={can(role, "eligibility.verify")} canSign={can(role, "chart.write")} />}
      {lab && (
        <ul className="mt-6 divide-y divide-line rounded-md border border-line bg-raised">
          {open.map((c) => (
            <li key={c.id}><a href={`/cases/${c.id}`} className="flex justify-between gap-3 px-4 min-h-14 items-center hover:bg-overlay"><span className="capitalize">{c.indication.replace(/_/g, " ")} for {c.patient}</span><span className="text-sm text-progress capitalize">{c.state.replace(/_/g, " ")}</span></a></li>
          ))}
          {open.length === 0 && <li className="p-4"><EmptyState>No cases in production.</EmptyState></li>}
        </ul>
      )}
    </main>
  );
}
