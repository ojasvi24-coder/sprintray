"use client";
import Link from "next/link";
import { btnPrimary, btnSecondary } from "@/components/ui";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-xl p-6">
      <h1 className="text-2xl font-bold">This screen could not load</h1>
      <p className="text-muted mt-2">Your role may not include it, or something failed. Nothing was changed.</p>
      <div className="mt-4 flex gap-2"><button className={btnPrimary} onClick={reset}>Try again</button><Link className={btnSecondary} href="/">Go home</Link></div>
    </main>
  );
}
