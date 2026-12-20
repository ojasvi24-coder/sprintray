"use client";
import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { btnPrimary, btnSecondary } from "@/components/ui";

/** Something failed while building this screen. Say so plainly, promise that nothing changed, and offer the one next move. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto max-w-xl p-6">
      <div role="alert" className="rounded-md border border-line bg-surface p-6 text-center shadow-card">
        <TriangleAlert aria-hidden className="mx-auto size-10 text-warn" />
        <h1 className="mt-3 text-2xl font-bold">This screen could not load</h1>
        <p className="mt-2 text-muted">Your role may not include it, or something failed on our side. Nothing was changed.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2"><button className={btnPrimary} onClick={reset}>Try again</button><Link className={btnSecondary} href="/">Go to Today</Link></div>
        {error.digest && <p className="mt-4 text-xs text-muted">Reference {error.digest}</p>}
      </div>
    </main>
  );
}
