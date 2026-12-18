"use client";
import { btnPrimary } from "@/components/ui";
import { useAction } from "@/components/useAction";
import { useToast } from "@/ui/toast";
import { simulateSendAction } from "./actions";

export function SendButton({ patientId, templateId, name }: { patientId: string; templateId: string; name: string }) {
  const { pending, error, run } = useAction();
  const toast = useToast();
  return (
    <>
      <button className={btnPrimary} disabled={pending} onClick={() => run(async () => { const r = await simulateSendAction(patientId, templateId); if (r.ok) toast("info", `Simulated send to ${name}. Demo mode: nothing was sent.`); return r; })}>
        {pending ? "Working" : "Send (simulated)"}
      </button>
      {error && <span role="alert" className="ml-2 text-sm text-danger">{error}</span>}
    </>
  );
}
