"use client";
import { useActionState, useState } from "react";
import { btnPrimary, btnSecondary } from "@/components/ui";
import { ROLES, roleLabel } from "@/lib/permissions";
import { inviteAction, type InviteState } from "./actions";

export function InviteForm() {
  const [state, action, pending] = useActionState<InviteState, FormData>(inviteAction, { error: null, link: null });
  const [copied, setCopied] = useState(false);
  const field = "block min-h-11 rounded-sm border border-line bg-raised px-3";
  return (
    <div>
      <form action={action} className="flex flex-wrap items-end gap-3">
        <label className="text-sm">Email<input name="email" type="email" required className={`${field} w-64 block`} /></label>
        <label className="text-sm">Role<select name="role" defaultValue="FRONT_DESK" className={`${field} block`}>{ROLES.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}</select></label>
        <button disabled={pending} className={btnPrimary}>{pending ? "Creating..." : "Create invitation link"}</button>
      </form>
      {state.error && <p role="alert" className="mt-3 text-sm text-danger">{state.error}</p>}
      {state.link && (
        <div className="mt-3 rounded-sm border border-line bg-raised p-3 text-sm" role="status">
          <p>Send this link to the new team member. It works once and expires in 7 days. It is shown only now.</p>
          <p className="mt-2 break-all font-mono text-xs" data-testid="invite-link">{state.link}</p>
          <button type="button" className={`${btnSecondary} mt-2`} onClick={async () => { await navigator.clipboard.writeText(state.link!); setCopied(true); }}>{copied ? "Copied" : "Copy link"}</button>
          <p className="mt-2 text-xs text-muted">This system does not send email yet, so you share the link yourself.</p>
        </div>
      )}
    </div>
  );
}
