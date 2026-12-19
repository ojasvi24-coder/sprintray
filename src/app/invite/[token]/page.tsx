import Link from "next/link";
import { findInvitation } from "@/modules/org/signup";
import { roleLabel } from "@/lib/permissions";
import { AcceptForm } from "./AcceptForm";

export const metadata = { title: "Join your practice" };
export const dynamic = "force-dynamic";

export default async function Invite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const inv = await findInvitation(token);
  return (
    <main className="page-glow min-h-[70vh] mx-auto max-w-3xl p-6 sm:pt-16">
      <p className="flex items-center gap-2 font-semibold"><span aria-hidden className="grid size-8 place-items-center rounded-sm bg-primary text-sm font-bold text-white">S</span>SprintRay <span className="rounded-sm border border-line px-1.5 py-0.5 text-xs font-normal text-muted">Concept</span></p>
      {inv ? (
        <>
          <h1 className="text-3xl sm:text-4xl font-semibold mt-6">Join {inv.practice.name}</h1>
          <p className="text-muted mt-2">You were invited as <strong className="text-fg">{roleLabel(inv.role)}</strong>.</p>
          <AcceptForm token={token} email={inv.email} />
        </>
      ) : (
        <>
          <h1 className="text-3xl sm:text-4xl font-semibold mt-6">This invitation is not valid</h1>
          <p className="text-muted mt-2">It may have expired, been used already, or been withdrawn. Ask your practice administrator to send a new one.</p>
          <p className="mt-4"><Link className="underline" href="/login">Back to sign in</Link></p>
        </>
      )}
    </main>
  );
}
