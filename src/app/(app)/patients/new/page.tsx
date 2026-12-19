import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { can } from "@/lib/permissions";
import { requireActor } from "@/server/session";
import { NewPatientForm } from "./NewPatientForm";

export const metadata = { title: "New patient" };
export const dynamic = "force-dynamic";

export default async function NewPatient() {
  const actor = await requireActor();
  if (!can(actor.role, "patient.demographics.write")) redirect("/patients");
  return (
    <main className="mx-auto max-w-3xl p-4 md:p-6 space-y-4">
      <PageHeader title="New patient" sub="Name and birth date are enough to start. You can add insurance and history from the chart." />
      <NewPatientForm />
    </main>
  );
}
