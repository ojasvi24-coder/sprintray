import { PortalChat } from "@/modules/portal/PortalChat";

export const metadata = { title: "Patient portal" };

export default function Portal() {
  return (
    <main className="page-glow mx-auto max-w-2xl p-4 sm:p-6 sm:pt-12">
      <p className="flex items-center gap-2 font-semibold"><span aria-hidden className="grid size-8 place-items-center rounded-sm bg-primary text-sm font-bold text-white">S</span>SprintRay <span className="rounded-sm border border-line px-1.5 py-0.5 text-xs font-normal text-muted">Concept</span></p>
      <h1 className="mt-6 text-3xl font-semibold sm:text-4xl">Patient portal</h1>
      <p className="mt-2 text-muted">Ask about office hours, directions and policies. Verify to see your own visits or send a request to the front desk. This is a demo practice with fictional patients.</p>
      <div className="mt-4 rounded-md border border-danger px-4 py-3 text-sm"><strong>Emergency?</strong> Call your local emergency number. This chat cannot assess symptoms or give medical advice.</div>
      <PortalChat />
    </main>
  );
}
