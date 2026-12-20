import { Compass } from "lucide-react";
import Link from "next/link";
import { btnPrimary, btnSecondary } from "@/components/ui";

/** One 404 card, used inside the app shell and on the public pages. */
export function NotFoundCard() {
  return (
    <main className="mx-auto grid min-h-[70vh] max-w-xl place-items-center p-6">
      <div className="rounded-md border border-line bg-surface p-8 text-center shadow-card">
        <Compass aria-hidden className="mx-auto size-10 text-link" />
        <h1 className="mt-3 text-2xl font-bold">That page could not be found</h1>
        <p className="mt-2 text-muted">The link may be old, or the record may have been removed. Your sidebar and search still work from here.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2"><Link className={btnPrimary} href="/">Go to Today</Link><Link className={btnSecondary} href="/patients">Find a patient</Link></div>
      </div>
    </main>
  );
}
