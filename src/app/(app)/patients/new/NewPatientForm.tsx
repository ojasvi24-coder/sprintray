"use client";
import { useActionState } from "react";
import { btnPrimary } from "@/components/ui";
import { createPatientAction, type FormState } from "./actions";

export function NewPatientForm() {
  const [s, action, pending] = useActionState<FormState, FormData>(createPatientAction, { error: null });
  const field = "mt-1 block w-full min-h-11 rounded-sm border border-line bg-raised px-3";
  return (
    <form action={action} className="space-y-3 max-w-md">
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm">First name<input name="firstName" required maxLength={60} autoComplete="off" className={field} /></label>
        <label className="block text-sm">Last name<input name="lastName" required maxLength={60} autoComplete="off" className={field} /></label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm">Date of birth<input name="birthDate" type="date" required className={field} /></label>
        <label className="block text-sm">Sex<select name="sex" required defaultValue="" className={field}><option value="" disabled>Choose</option><option value="F">Female</option><option value="M">Male</option><option value="O">Other</option></select></label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm">City<input name="city" maxLength={60} className={field} /></label>
        <label className="block text-sm">State<input name="state" maxLength={30} className={field} /></label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm">Phone<input name="phone" type="tel" maxLength={30} autoComplete="off" className={field} /></label>
        <label className="block text-sm">Email<input name="email" type="email" maxLength={120} autoComplete="off" className={field} /></label>
      </div>
      <label className="block text-sm">Street address<input name="address1" maxLength={120} autoComplete="off" className={field} /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm">Guardian name (for a minor)<input name="guardianName" maxLength={80} autoComplete="off" className={field} /></label>
        <label className="block text-sm">Guardian phone<input name="guardianPhone" type="tel" maxLength={30} autoComplete="off" className={field} /></label>
      </div>
      {s.error && <p role="alert" className="text-sm text-danger">{s.error}</p>}
      <button disabled={pending} className={btnPrimary}>{pending ? "Saving..." : "Add patient"}</button>
    </form>
  );
}
