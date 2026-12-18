"use client";
import { btnSecondary } from "@/components/ui";
import { useAction } from "@/components/useAction";
import { markHandledAction } from "./actions";

export function HandleButton({ id }: { id: string }) {
  const { pending, error, run } = useAction();
  return <><button className={btnSecondary} disabled={pending} onClick={() => run(() => markHandledAction(id))}>{pending ? "Working" : "Mark handled"}</button>{error && <span role="alert" className="ml-2 text-sm text-danger">{error}</span>}</>;
}
