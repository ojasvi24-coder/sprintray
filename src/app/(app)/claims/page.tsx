import Link from "next/link";
import { claimStatus } from "@/domain/claimStatus";
import { friendlyDate } from "@/domain/time";
import { requireActor } from "@/server/session";
import { listClaims, CLAIM_PAGE } from "@/server/claims";
import { Badge, DemoBadge, EmptyState, PageHeader, btnSecondary, type Tone } from "@/components/ui";
import { usd } from "@/domain/money";

export const dynamic = "force-dynamic";

const FILTERS = [["", "All"], ["draft", "Drafts"], ["rejected", "Denied"], ["submitted", "Sent"], ["paid", "Paid"]] as const;
const TONE: Record<string, Tone> = { draft: "muted", submitted: "info", accepted: "info", rejected: "error", paid: "ok" };
const LABEL: Record<string, string> = { draft: "Draft", submitted: "Sent", accepted: "Accepted", rejected: "Denied", paid: "Paid" };

export default async function ClaimsPage({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  const actor = await requireActor();
  const sp = await searchParams;
  const status = FILTERS.find(([v]) => v && v === sp.status)?.[0] || undefined;
  const page = Math.max(0, Number(sp.page) || 0);
  const rows = await listClaims(actor, { status, page });
  return (
    <main className="mx-auto max-w-5xl p-6">
      <PageHeader title="Claims" sub="Claim Shield checks every draft and denial before it can be sent."><DemoBadge /></PageHeader>
      <nav aria-label="Filter claims" className="mt-4 flex flex-wrap gap-2">
        {FILTERS.map(([v, label]) => (
          <Link key={label} href={v ? `/claims?status=${v}` : "/claims"} aria-current={(status ?? "") === v ? "page" : undefined} className={`${btnSecondary} ${(status ?? "") === v ? "font-medium ring-1 ring-link" : ""}`}>{label}</Link>
        ))}
      </nav>
      <ul className="mt-4 divide-y divide-line rounded-md border border-line bg-raised">
        {rows.map((c) => (
          <li key={c.id}>
            <Link href={`/claims/${c.id}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 min-h-14 hover:bg-overlay">
              <span><span className="font-medium">{c.patient}</span><span className="text-sm text-muted ml-3">{c.carrier}, service {friendlyDate(c.dateOfService)}</span>{c.rejectReason && c.status === "rejected" && <span className="block text-sm text-danger">{c.rejectReason}</span>}</span>
              <span className="flex items-center gap-2"><span>{usd(c.feeCents)}</span><Badge tone={claimStatus(c.status, c.blockers).tone}>{claimStatus(c.status, c.blockers).label}</Badge></span>
            </Link>
          </li>
        ))}
      </ul>
      {rows.length === 0 && <div className="mt-4"><EmptyState href="/claims" action="Show all claims">No claims in this view. Delivering a case drafts its claim automatically.</EmptyState></div>}
      <div className="mt-3 flex gap-2">
        {page > 0 && <Link className={btnSecondary} href={`/claims?${status ? `status=${status}&` : ""}page=${page - 1}`}>Newer</Link>}
        {rows.length === CLAIM_PAGE && <Link className={btnSecondary} href={`/claims?${status ? `status=${status}&` : ""}page=${page + 1}`}>Older</Link>}
      </div>
    </main>
  );
}
