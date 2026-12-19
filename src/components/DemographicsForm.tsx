"use client";
import { useState } from "react";
import { updateDemographicsAction } from "@/app/(app)/patients/[id]/actions";
import { btnPrimary } from "./ui";
import { useAction } from "./useAction";

interface Props {
  patientId: string; firstName: string; lastName: string; city: string | null; state: string | null;
  phone: string | null; email: string | null; address1: string | null; postalCode: string | null; guardianName: string | null; guardianPhone: string | null;
}

/** Name and address fields only. Who may save is decided on the server; this form is shown to roles that can. */
export function DemographicsForm({ patientId, firstName, lastName, city, state, phone, email, address1, postalCode, guardianName, guardianPhone }: Props) {
  const { pending, error, run } = useAction();
  const [saved, setSaved] = useState(false);
  const field = "mt-1 block w-full min-h-11 rounded-sm border border-line bg-raised px-3";
  return (
    <details className="mt-3 rounded-md border border-line bg-surface">
      <summary className="min-h-11 px-4 inline-flex items-center cursor-pointer text-sm font-medium">Edit contact details and guardian</summary>
      <form
        className="grid gap-3 p-4 pt-0 sm:grid-cols-2"
        action={(data) => run(async () => {
          setSaved(false);
          const text = (k: string) => String(data.get(k) ?? "").trim();
          const r = await updateDemographicsAction(patientId, { firstName: text("firstName"), lastName: text("lastName"), city: text("city") || null, state: text("state") || null, phone: text("phone") || null, email: text("email") || null, address1: text("address1") || null, postalCode: text("postalCode") || null, guardianName: text("guardianName") || null, guardianPhone: text("guardianPhone") || null });
          if (r.ok) setSaved(true);
          return r;
        })}
      >
        <label className="text-sm">First name<input name="firstName" defaultValue={firstName} required maxLength={80} className={field} /></label>
        <label className="text-sm">Last name<input name="lastName" defaultValue={lastName} required maxLength={80} className={field} /></label>
        <label className="text-sm">City<input name="city" defaultValue={city ?? ""} maxLength={80} className={field} /></label>
        <label className="text-sm">State<input name="state" defaultValue={state ?? ""} maxLength={80} className={field} /></label>
        <label className="text-sm">Phone<input name="phone" type="tel" defaultValue={phone ?? ""} maxLength={30} autoComplete="off" className={field} /></label>
        <label className="text-sm">Email<input name="email" type="email" defaultValue={email ?? ""} maxLength={120} autoComplete="off" className={field} /></label>
        <label className="text-sm sm:col-span-2">Street address<input name="address1" defaultValue={address1 ?? ""} maxLength={120} autoComplete="off" className={field} /></label>
        <label className="text-sm">Postal code<input name="postalCode" defaultValue={postalCode ?? ""} maxLength={12} autoComplete="off" className={field} /></label>
        <span aria-hidden className="hidden sm:block" />
        <label className="text-sm">Guardian name (for a minor)<input name="guardianName" defaultValue={guardianName ?? ""} maxLength={80} autoComplete="off" className={field} /></label>
        <label className="text-sm">Guardian phone<input name="guardianPhone" type="tel" defaultValue={guardianPhone ?? ""} maxLength={30} autoComplete="off" className={field} /></label>
        <div className="sm:col-span-2 flex items-center gap-3">
          <button className={btnPrimary} disabled={pending}>{pending ? "Saving" : "Save"}</button>
          {saved && !error && <p role="status" className="text-sm text-done">Saved. The change is in the audit log.</p>}
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        </div>
      </form>
    </details>
  );
}
