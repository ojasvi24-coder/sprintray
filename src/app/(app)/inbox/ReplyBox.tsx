"use client";
import { useState } from "react";
import { btnPrimary } from "@/components/ui";
import { useAction } from "@/components/useAction";
import { replyAction } from "./actions";

/** A reply box for one request. The reply is saved on the request; the demo sends no message. */
export function ReplyBox({ id }: { id: string }) {
  const { pending, error, run } = useAction();
  const [text, setText] = useState("");
  return (
    <form className="mt-3" onSubmit={(e) => { e.preventDefault(); run(() => replyAction(id, text)); }}>
      <label htmlFor={`reply-${id}`} className="text-sm text-muted">Reply to the patient</label>
      <textarea id={`reply-${id}`} value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={1000} className="mt-1 w-full rounded-sm border border-line bg-raised p-3 text-sm" placeholder="Write a short, plain reply" />
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <button className={btnPrimary} disabled={pending || text.trim().length < 2}>{pending ? "Saving" : "Save reply and close"}</button>
        <span className="text-xs text-muted">Saved on the request. The demo does not send email or text.</span>
      </div>
      {error && <p role="alert" className="mt-1 text-sm text-danger">{error}</p>}
    </form>
  );
}
