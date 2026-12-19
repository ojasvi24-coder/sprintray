"use client";
import Link from "next/link";
import { recallContactedAction } from "@/app/(app)/today-actions";
import { btnPrimary, btnSecondary } from "./ui";
import { useAction } from "./useAction";

export function RecallActions({ id, patientId, contacted }: { id: string; patientId: string; contacted: boolean }) {
  const { pending, error, run } = useAction();
  return (
    <div className="flex items-center gap-2">
      {!contacted && <button className={btnSecondary} disabled={pending} onClick={() => run(() => recallContactedAction(id))}>Mark contacted</button>}
      <Link className={btnPrimary} href={`/schedule/new?patient=${patientId}`}>Book visit</Link>
      {error && <span role="alert" className="text-sm text-danger">{error}</span>}
    </div>
  );
}
